"""Compare packaged Windows startup using disposable WebView2 profiles."""
import argparse
import contextlib
import csv
import ctypes as ct
from ctypes import wintypes as wt
import http.server
import json
import os
from pathlib import Path
import queue
import shutil
import statistics
import subprocess
import tempfile
import threading
import time

import browsing
import profiles
import rendering
import windows_app
from startup import seed_session
from windows_sampler import WindowsRun

PROBE = """<script>
(() => {
 const violations = [];
 document.addEventListener('securitypolicyviolation', e => violations.push(e.effectiveDirective));
 const observer = new MutationObserver(() => {
   const input = document.querySelector("input[name=home-search]");
   if (!input) return;
   observer.disconnect();
   const mount = performance.now();
   requestAnimationFrame(() => requestAnimationFrame(() => {
     const paint = performance.now();
     if (document.querySelectorAll("[data-tab-id]").length === 1) input.focus();
     const focused = document.activeElement === input;
     setTimeout(async () => {
       const report = data => window.__TAURI_INTERNALS__.invoke('startup_report', {data});
       const check = await report({
         navigation:performance.timeOrigin, mount, paint, focused, violations,
         tabs:document.querySelectorAll("[data-tab-id]").length
       });
       if (!check) return;
       const script = document.createElement('script');
       script.textContent = "window.inlineProbe = true";
       document.head.appendChild(script);
       const wasm = await WebAssembly.compile(new Uint8Array([0,97,115,109,1,0,0,0])).then(() => true, () => false);
       const image = new Image();
       image.src = "/micro-icon.png";
       await image.decode();
       await new Promise(resolve => setTimeout(resolve, 800));
       await report({policy:true, violations, inline:!!window.inlineProbe, wasm,
         styles:document.styleSheets.length, image:image.naturalWidth,
         petStyle:!!document.getElementById("masko-player-style")?.sheet,
         video:!!document.querySelector(".masko-player video")});
     }, 250);
   }));
 });
 observer.observe(document,{childList:true,subtree:true});
})();
</script>"""
SITE = b"""<!doctype html><title>Test page</title><h1>Local page</h1>
<script>
requestAnimationFrame(() => requestAnimationFrame(() => {
  navigator.sendBeacon('/page', JSON.stringify({
    navigation:performance.timeOrigin, paint:performance.now(), focused:!document.hidden
  }));
}));
</script>"""
SCENARIOS = ("fresh", "site", "clean", "forced", "240-tabs")
REOPENS = {"clean", "forced", "clean-site", "forced-site"}


def instrument(native):
    # Only edit the disposable copy. No loopback allowance in the shell CSP.
    lib = native/"src/lib.rs"
    source = lib.read_text(encoding="utf-8")
    handler = "tauri::generate_handler!["
    if source.count(handler) != 1:
        raise RuntimeError("Check the fixture command registration")
    source = source.replace(handler, handler+"startup_report,")
    source += """
static SHELL_CREATION: std::sync::OnceLock<(f64, f64)> = std::sync::OnceLock::new();

#[tauri::command]
fn startup_report(webview: tauri::Webview, mut data: serde_json::Value) -> bool {
    if webview.label() != "main" || !data.is_object() { return false; }
    let Some(folder) = std::env::var_os("UI_PROFILE") else { return false; };
    let now = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap();
    data["received"] = (now.as_secs_f64()*1000.0).into();
    data["creation"] = serde_json::json!(SHELL_CREATION.get());
    let file = if data.get("policy").is_some() { "policy.json" } else { "timing.json" };
    std::fs::write(std::path::PathBuf::from(folder).join(file), data.to_string()).unwrap();
    std::env::var_os("MICRO_CHECK_POLICY").is_some()
}
"""
    lib.write_text(source, encoding="utf-8")
    profiles_rs = native/"src/engine/profiles.rs"
    code = profiles_rs.read_text(encoding="utf-8")
    start = "let shell = window\n        .add_child(builder,"
    end = "let _ = shell.with_webview(move |native| {"
    if code.count(start) != 1 or code.count(end) != 1:
        raise RuntimeError("Check the shell WebView2 creation markers")
    code = code.replace(start, """
    let wall = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap();
    let started = std::time::Instant::now();
    """+start).replace(end, end+"""
        let _ = crate::SHELL_CREATION.set((wall.as_secs_f64()*1000.0, started.elapsed().as_secs_f64()*1000.0));
    """)
    profiles_rs.write_text(code, encoding="utf-8")


class Timing(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.server.site is browsing.PAGE and self.path == "/begin":
            self.server.begin.wait(timeout=45)
            self.send_response(204)
            self.end_headers()
            return
        if self.path != "/test-page" and not (
            self.server.site is browsing.PAGE and self.path in {"/test-page?1", "/test-page?2", "/test-page?3"}
        ):
            return self.send_error(404)
        self.server.site_requested = time.time() * 1000
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(self.server.site)

    def do_POST(self):
        if self.path != "/page":
            return self.send_error(404)
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()
        self.server.reports.put((data, time.perf_counter()))


def read_report(path):
    deadline = time.monotonic() + 12
    while time.monotonic() < deadline:
        try:
            return json.loads(path.read_bytes())
        except (FileNotFoundError, json.JSONDecodeError):
            time.sleep(0.05)
    raise TimeoutError(f"Missing release fixture report: {path.name}")


def request_close(app):
    pid = ct.windll.kernel32.GetProcessId(wt.HANDLE(app.process))
    if not pid:
        raise ct.WinError()
    desktop = windows_app.Desktop()
    window, = desktop.windows(pid, popup=False)
    if not desktop.api.PostMessageW(window, 0x0010, 0, 0):  # WM_CLOSE
        raise ct.WinError()


def close_window(app):
    request_close(app)
    if not app.wait_for_exit(10):
        raise TimeoutError("Profile still in use after closing the window")


def check_policy(exe, root):
    folder = root/"policy"
    folder.mkdir()
    settings = {"pet": {"enabled": True, "character": "Maple", "motion": True}}
    (folder/"shell-data.json").write_text(json.dumps({
        "settings": json.dumps(settings), "tasks": '{"tasks":[],"lists":[]}'
    }))
    env = dict(os.environ, APPDATA=str(folder), LOCALAPPDATA=str(folder),
               UI_PROFILE=str(folder), MICRO_CHECK_POLICY="1")
    env.pop("WEBVIEW2_USER_DATA_FOLDER", None)
    app = WindowsRun([str(shutil.copy2(exe, root/"ui_check.exe"))], env)
    try:
        startup = read_report(folder/"timing.json")
        result = read_report(folder/"policy.json")
        print("Packaged shell", result, flush=True)
        if startup["violations"] or result["inline"] or result["violations"] != ["script-src-elem"]:
            raise RuntimeError("Expected only the deliberate inline script to be blocked")
        if not result["wasm"] or not result["image"] or not result["styles"]:
            raise RuntimeError("A required local asset type failed to load")
        close_window(app)
    finally:
        app.close()


def launch(server, exe, folder, scenario, process_cpu=False, surface_trace=False, darken_pages=False):
    folder.mkdir(exist_ok=scenario in REOPENS)
    if darken_pages:
        (folder/"shell-data.json").write_text(json.dumps({
            "settings": json.dumps({"theme": "dark", "darkenPages": True}),
            "tasks": '{"tasks":[],"lists":[]}'
        }))
    if scenario == "240-tabs":
        seed_session(folder)
    site = scenario in ("site", "clean-site", "forced-site", "rendering", "browsing")
    server.site = {"rendering": rendering.PAGE, "browsing": browsing.PAGE}.get(scenario, SITE)
    server.begin = threading.Event()
    if site:
        tab = {"id": 1, "title": "Test page", "url": "http://127.0.0.1:17843/test-page"}
        tabs = [tab]
        if scenario == "browsing":
            tabs = [dict(id=i, title=f"Reading {i}", url=f"{tab['url']}#{i}") for i in (1, 2)]
        (folder/"browser-session.json").write_text(json.dumps({
            "next_id": len(tabs)+1, "active_id": 1, "tabs": tabs
        }))
    env = dict(os.environ, APPDATA=str(folder), LOCALAPPDATA=str(folder), UI_PROFILE=str(folder))
    env.pop("WEBVIEW2_USER_DATA_FOLDER", None)
    env.pop("MICRO_CHECK_POLICY", None)
    intervals = {} if surface_trace else None
    if surface_trace:
        trace = folder / "compositor.json"
        env["WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS"] = subprocess.list2cmdline([
            "--trace-startup=cc,viz,gpu,devtools.timeline", "--trace-startup-duration=30",
            "--trace-startup-format=json", f"--trace-startup-file={trace.as_posix()}",
        ])
    timing = folder/"timing.json"
    timing.unlink(missing_ok=True)
    server.reports = queue.Queue()
    server.site_requested = None
    start = time.perf_counter()
    epoch = time.time() * 1000
    app = WindowsRun([str(exe)], env)
    try:
        time.sleep(max(0, start + 3 - time.perf_counter()))
        samples = {"startup": {}}
        ticks, _ = app.stats(process_cpu=samples["startup"] if process_cpu else None)
        elapsed = time.perf_counter() - start
        times = (ct.c_uint64 * 4)()
        if not ct.windll.kernel32.GetProcessTimes(
            wt.HANDLE(app.process), *[ct.byref(times, n*8) for n in range(4)]
        ):
            raise ct.WinError()
        if site:
            data, received = server.reports.get(timeout=20)
            report_ms = (received-start)*1000
        else:
            data = read_report(timing)
            if data["violations"]:
                raise RuntimeError(f"Unexpected shell CSP violations: {data['violations']}")
            report_ms = data["received"] - epoch
        # The probe only tries to focus a single blank tab. The full strip
        # may already be mounted at frame two on a restored session.
        if scenario == "240-tabs":
            valid = data["tabs"] == 240
        else:
            valid = data["focused"] and (site or data["tabs"] == 1)
        if not valid:
            raise RuntimeError(f"Unexpected {scenario} state: {data}")
        navigation = data["navigation"] - epoch
        row = {
            "ready_ms": navigation + data["paint"], "family_cpu_ms": ticks / 10000,
            "host_cpu_ms": (times[2]+times[3]) / 10000, "navigation_ms": navigation,
            "render_ms": data["paint"], "sample_ms": elapsed * 1000,
            "report_delay_ms": report_ms - navigation - data["paint"],
            "site_request_ms": server.site_requested - data["navigation"] if site else None,
            "pre_webview_ms": None if site else data["creation"][0] - epoch,
            "webview_ms": None if site else data["creation"][1],
            "mount_ms": data.get("mount"),
        }
        if scenario == "rendering":
            row.update(rendering.exercise(app, server, samples, intervals))
        if scenario == "browsing":
            row.update(browsing.exercise(app, server, samples, intervals))
        if process_cpu:
            row.update(rendering.process_costs(samples))
        shutdown = time.perf_counter()
        if surface_trace:
            # Closing the window flushes the trace. A tracing helper can
            # outlive the host, so wait for the JSON before closing the job.
            request_close(app)
            events = rendering.read_trace(trace)
        elif scenario in ("clean", "clean-site"):
            close_window(app)
    finally:
        server.begin.set()
        app.close()
    row["shutdown_ms"] = (time.perf_counter()-shutdown) * 1000
    if surface_trace:
        # Keep work counts for comparison without mixing traced CPU or
        # timing data into the uninstrumented release measurements.
        row = {key: value for key, value in row.items() if key.endswith(("_frames", "_events"))}
        row.update(rendering.trace_counts(events, intervals))
        trace.unlink()
    return {key: round(value, 2) if value is not None else None for key, value in row.items()}


def compare(args, root):
    builds = {}
    for name, binary in [("before", args.before), ("after", args.after)]:
        if binary:
            (root/name).mkdir()
            builds[name] = shutil.copy2(binary, root/name/"ui_check.exe")
    with http.server.ThreadingHTTPServer(("127.0.0.1", 17843), Timing) as server, \
            args.csv.open("w", newline="") as output, contextlib.ExitStack() as cleanup:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        cleanup.callback(server.shutdown)
        writer = None
        for scenario in args.scenarios:
            samples = {key: [] for key in builds}
            for i in range(args.runs + 1):
                order = list(builds) if i % 2 == 0 else list(reversed(builds))
                for key in order:
                    folder = root/key/scenario
                    if scenario not in REOPENS:
                        folder = folder.with_name(f"{scenario}-{i}")
                    row = launch(server, builds[key], folder, scenario, args.process_cpu, args.surface_trace, args.darken_pages)
                    if i == 0:  # Exclude warmup. Prime clean and forced profiles.
                        continue
                    if writer is None:
                        writer = csv.DictWriter(output, ["run", "scenario", "build", *row])
                        writer.writeheader()
                    writer.writerow(dict(run=i, scenario=scenario, build=key, **row))
                    output.flush()
                    samples[key].append(row)
            for key, rows in samples.items():
                print(scenario, key, {k: round(statistics.median(r[k] for r in rows), 1)
                                      for k in rows[0] if rows[0][k] is not None}, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--build", type=Path, help="Save a release fixture from the current dist")
    parser.add_argument("--check-policy", type=Path, help="Check CSP in a release fixture")
    parser.add_argument("--before", type=Path)
    parser.add_argument("--after", type=Path)
    parser.add_argument("--csv", type=Path, default=Path("release-startup.csv"))
    parser.add_argument("--runs", type=int, default=8)
    parser.add_argument("--darken-pages", action="store_true", help="Enable dark mode and automatic page darkening")
    parser.add_argument("--process-cpu", action="store_true", help="Sample WebView2 browser and GPU CPU time")
    parser.add_argument("--surface-trace", action="store_true", help="Count compositor events in a separate diagnostic run")
    special = {"rendering", "browsing"}
    parser.add_argument("--scenarios", nargs="+", choices=sorted(set(SCENARIOS) | REOPENS | special), default=SCENARIOS)
    args = parser.parse_args()
    if args.surface_trace and (args.process_cpu or not special.intersection(args.scenarios)):
        parser.error("Use --surface-trace separately with rendering or browsing")
    if special.intersection(args.scenarios) and len(args.scenarios) != 1:
        parser.error("Run rendering and browsing separately for their extra CSV fields")
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        if args.build:
            profiles.build(root, release_probe=PROBE, instrument=instrument)
            shutil.copy2(root/"ui_check.exe", args.build)
        elif args.check_policy:
            check_policy(args.check_policy, root)
        elif args.before and args.runs > 0:
            compare(args, root)
        else:
            parser.error("Use --build, --check-policy or --before with a positive run count")
