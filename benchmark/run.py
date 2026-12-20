#!/usr/bin/env python3
"""Run a repeatable, local browser benchmark on Windows or Linux without third-party packages."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import platform
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from statistics import mean, median
from urllib.parse import unquote, urlsplit


ROOT = Path(__file__).resolve().parent
RESULTS = ROOT / ("results/windows" if sys.platform == "win32" else "results")
SAMPLE_SECONDS = 0.2
HOLD_SECONDS = 5.4
TIMEOUT_SECONDS = 75
WINDOWS = sys.platform == "win32"
if WINDOWS:
    import windows_sampler

CPU_TICKS_PER_SECOND = 10_000_000 if WINDOWS else os.sysconf("SC_CLK_TCK")
CPU_COUNT = os.cpu_count() or 1


@dataclass(frozen=True)
class Browser:
    id: str
    name: str
    engine: str
    commands: tuple[str, ...]
    family: str


BROWSERS = (
    Browser("chrome", "Google Chrome", "Chromium", ("google-chrome-stable", "google-chrome", "chrome"), "chromium"),
    Browser("chromium", "Chromium", "Chromium", ("chromium", "chromium-browser"), "chromium"),
    Browser("edge", "Microsoft Edge", "Chromium", ("microsoft-edge-stable", "microsoft-edge"), "chromium"),
    Browser("brave", "Brave", "Chromium", ("brave-browser", "brave"), "chromium"),
    Browser("vivaldi", "Vivaldi", "Chromium", ("vivaldi-stable", "vivaldi"), "chromium"),
    Browser("opera", "Opera", "Chromium", ("opera",), "chromium"),
    Browser("ungoogled", "Ungoogled Chromium", "Chromium", ("ungoogled-chromium",), "chromium"),
    Browser("sidekick", "Sidekick", "Chromium", ("sidekick-browser", "sidekick"), "chromium"),
    Browser("arc", "Arc", "Chromium", ("arc-browser", "arc"), "chromium"),
    Browser("firefox", "Mozilla Firefox", "Gecko", ("firefox",), "firefox"),
    Browser("firefox-developer", "Firefox Developer Edition", "Gecko", ("firefox-developer-edition", "firefox-developer"), "firefox"),
    Browser("librewolf", "LibreWolf", "Gecko", ("librewolf",), "firefox"),
    Browser("waterfox", "Waterfox", "Gecko", ("waterfox",), "firefox"),
    Browser("floorp", "Floorp", "Gecko", ("floorp",), "firefox"),
    Browser("zen", "Zen Browser", "Gecko", ("zen-browser", "zen"), "firefox"),
    Browser("mullvad", "Mullvad Browser", "Gecko", ("mullvad-browser",), "firefox"),
    Browser("tor", "Tor Browser", "Gecko", ("tor-browser", "torbrowser-launcher"), "firefox"),
    Browser("palemoon", "Pale Moon", "Goanna", ("palemoon",), "firefox"),
    Browser("micro", "Micro", "WebView2" if WINDOWS else "WebKitGTK", (), "micro"),
)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def log_message(self, _format, *_args):
        pass

    def do_POST(self):
        path = urlsplit(self.path).path
        token = unquote(path.removeprefix("/result/"))
        length = int(self.headers.get("Content-Length", "0"))
        try:
            payload = json.loads(self.rfile.read(length))
            if token and isinstance(payload, dict):
                self.server.results[token] = payload
                self.send_response(204)
                self.end_headers()
                return
        except (ValueError, json.JSONDecodeError):
            pass
        self.send_error(400)


class Server(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self):
        super().__init__(("127.0.0.1", 0), Handler)
        self.results = {}


def resolve_browsers():
    found = {}
    for browser in BROWSERS:
        for command in browser.commands:
            executable = shutil.which(command)
            if executable:
                found[browser.id] = (browser, executable)
                break
    if WINDOWS:
        catalog = {item.id: item for item in BROWSERS}
        for browser_id, path in windows_sampler.discover():
            found.setdefault(browser_id, (catalog[browser_id], path))
    for candidate in (
        ROOT.parent / "src-tauri/target/debug/micro",
        ROOT.parent / "src-tauri/target/release/micro",
    ):
        if WINDOWS:
            candidate = candidate.with_suffix(".exe")
        if candidate.is_file() and os.access(candidate, os.X_OK):
            browser = next(item for item in BROWSERS if item.id == "micro")
            found[browser.id] = (browser, str(candidate))
            break
    return found


def browser_version(browser, executable):
    if browser.family == "micro":
        cargo_toml = ROOT.parent / "src-tauri/Cargo.toml"
        version = next(
            (line.split("=", 1)[1].strip().strip('"') for line in cargo_toml.read_text().splitlines() if line.startswith("version =")),
            "unknown",
        )
        if WINDOWS:
            return f"Micro {version} · WebView2"
        webkit = subprocess.run(
            ["pkg-config", "--modversion", "webkit2gtk-4.1"],
            capture_output=True,
            text=True,
            check=False,
        )
        webkit_version = webkit.stdout.strip() or "unknown WebKitGTK"
        return f"Micro {version} · WebKitGTK {webkit_version}"
    if WINDOWS:
        # Browser --version can launch a regular window on Windows.
        return "version unavailable"
    try:
        result = subprocess.run(
            [executable, "--version"],
            capture_output=True,
            text=True,
            timeout=8,
            check=False,
        )
        return (result.stdout or result.stderr).strip().splitlines()[0][:160]
    except (OSError, subprocess.TimeoutExpired, IndexError):
        return "version unavailable"


def process_stats(pid, profile):
    """Return known browser family PIDs, CPU ticks, and summed RSS from /proc."""
    proc_root = Path("/proc")
    processes = {}
    for entry in proc_root.iterdir():
        if not entry.name.isdigit():
            continue
        try:
            raw = (entry / "stat").read_text()
            end = raw.rfind(")")
            fields = raw[end + 2 :].split()
            parent = int(fields[1])
            cpu_ticks = int(fields[11]) + int(fields[12])
            processes[int(entry.name)] = (parent, cpu_ticks)
        except (OSError, ValueError, IndexError):
            continue

    known = {pid}
    changed = True
    while changed:
        changed = False
        for child, (parent, _ticks) in processes.items():
            if parent in known and child not in known:
                known.add(child)
                changed = True

    # Chromium and Firefox put their isolated profile path on child command lines.
    profile = str(profile)
    for current in tuple(processes):
        try:
            command_line = (proc_root / str(current) / "cmdline").read_bytes().decode(errors="ignore")
        except OSError:
            continue
        if profile in command_line:
            known.add(current)

    cpu_ticks = 0
    rss_kb = 0
    for current in known:
        if current not in processes:
            continue
        cpu_ticks += processes[current][1]
        try:
            status = (proc_root / str(current) / "status").read_text()
            rss_line = next(line for line in status.splitlines() if line.startswith("VmRSS:"))
            rss_kb += int(rss_line.split()[1])
        except (OSError, StopIteration, ValueError, IndexError):
            pass
    return known, cpu_ticks, rss_kb


def command_for(browser, executable, profile, url):
    if browser.family == "micro":
        return [executable, "--benchmark-url", url]
    if browser.family == "chromium":
        return [
            executable,
            "--headless=new",
            *([] if WINDOWS else ["--no-sandbox"]),
            "--disable-gpu",
            "--disable-extensions",
            "--disable-background-networking",
            "--disable-default-apps",
            "--no-first-run",
            f"--user-data-dir={profile}",
            url,
        ]
    return [
        executable,
        "--headless",
        "--no-remote",
        "--profile",
        str(profile),
        url,
    ]


def run_once(server, browser, executable, repeat):
    profile = Path(tempfile.mkdtemp(prefix=f"micro-bench-{browser.id}-"))
    token = f"{browser.id}-{repeat}-{uuid.uuid4().hex}"
    server.results.pop(token, None)
    url = f"http://127.0.0.1:{server.server_port}/workload.html?run={token}"
    command = command_for(browser, executable, profile, url)
    env = os.environ.copy()
    if browser.family == "firefox":
        env["MOZ_HEADLESS"] = "1"
    elif browser.family == "micro":
        if WINDOWS:
            env["WEBVIEW2_USER_DATA_FOLDER"] = str(profile / "WebView2")
            env["MICRO_BENCHMARK_PROFILE"] = str(profile)
        for key in ("XDG_DATA_HOME", "XDG_CACHE_HOME", "XDG_CONFIG_HOME"):
            directory = profile / key.removeprefix("XDG_").lower()
            directory.mkdir(parents=True, exist_ok=True)
            env[key] = str(directory)

    samples = []
    last_ticks = None
    last_time = None
    process = None
    try:
        process = windows_sampler.WindowsRun(command, env) if WINDOWS else subprocess.Popen(
            command,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            start_new_session=True,
            env=env,
        )
        started = time.monotonic()
        result_received_at = None
        while time.monotonic() - started < TIMEOUT_SECONDS:
            now = time.monotonic()
            if WINDOWS:
                ticks, rss_kb = process.stats()
            else:
                _pids, ticks, rss_kb = process_stats(process.pid, profile)
            if last_ticks is not None and last_time is not None and now > last_time:
                elapsed = now - last_time
                cpu_delta = max(0, ticks - last_ticks) / CPU_TICKS_PER_SECOND
                core_percent = cpu_delta / elapsed * 100
                samples.append({
                    "cpuCorePercent": core_percent,
                    "cpuSystemPercent": core_percent / CPU_COUNT,
                    "rssMb": rss_kb / 1024,
                })
            last_ticks, last_time = ticks, now

            if token in server.results and result_received_at is None:
                result_received_at = now
            if result_received_at is not None and now - result_received_at >= HOLD_SECONDS:
                break
            if process.poll() is not None and token not in server.results:
                break
            time.sleep(SAMPLE_SECONDS)

        if token not in server.results:
            raise RuntimeError("browser did not return benchmark data before timeout")
        if not samples:
            raise RuntimeError("not enough process samples to measure CPU and memory")
        return {
            "page": server.results[token],
            "cpuCorePercent": mean(sample["cpuCorePercent"] for sample in samples),
            "cpuSystemPercent": mean(sample["cpuSystemPercent"] for sample in samples),
            "cpuCorePeakPercent": max(sample["cpuCorePercent"] for sample in samples),
            "rssAverageMb": mean(sample["rssMb"] for sample in samples),
            "rssPeakMb": max(sample["rssMb"] for sample in samples),
            "processSamples": len(samples),
        }
    finally:
        if WINDOWS and process:
            process.close()
        elif process and process.poll() is None:
            try:
                os.killpg(process.pid, signal.SIGTERM)
                process.wait(timeout=3)
            except (ProcessLookupError, subprocess.TimeoutExpired):
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
        shutil.rmtree(profile, ignore_errors=True)


def spread(values):
    """Keep outliers visible alongside a robust estimate of typical variation."""
    center = median(values)
    return {
        "min": min(values), "max": max(values),
        "mad": round(median(abs(v - center) for v in values), 2),
    }


def combine_runs(runs):
    page_keys = ("loadToScriptMs", "jsMs", "jsOpsPerSecond", "domMs", "domNodesPerSecond", "navigationLoadMs", "heapMb")
    combined = {}
    for key in page_keys:
        values = [run["page"].get(key) for run in runs if run["page"].get(key) is not None]
        combined[key] = round(median(values), 2) if values else None
    for key in ("cpuCorePercent", "cpuSystemPercent", "cpuCorePeakPercent", "rssAverageMb", "rssPeakMb"):
        combined[key] = round(median(run[key] for run in runs), 2)
    combined["runs"] = len(runs)
    combined["variation"] = {
        "pageReadyMs": spread([r["page"]["loadToScriptMs"] for r in runs]),
        "rssPeakMb": spread([r["rssPeakMb"] for r in runs]),
        "cpuCorePercent": spread([r["cpuCorePercent"] for r in runs]),
    }
    return combined


def machine_info():
    memory_total = windows_sampler.ram_mb() if WINDOWS else None
    processor = platform.processor() or "unknown"
    try:
        for line in Path("/proc/cpuinfo").read_text().splitlines():
            if line.startswith("model name"):
                processor = line.split(":", 1)[1].strip()
                break
    except OSError:
        pass
    try:
        for line in Path("/proc/meminfo").read_text().splitlines():
            if line.startswith("MemTotal:"):
                memory_total = round(int(line.split()[1]) / 1024, 1)
                break
    except OSError:
        pass
    return {
        "platform": platform.platform(),
        "processor": processor,
        "cpuLogicalCores": CPU_COUNT,
        "ramTotalMb": memory_total,
    }


def format_value(value, suffix=""):
    return "—" if value is None else f"{value:,.2f}{suffix}"


def write_report(data):
    RESULTS.mkdir(parents=True, exist_ok=True)
    (RESULTS / "latest.json").write_text(json.dumps(data, indent=2) + "\n")

    lines = [
        "# Latest browser benchmark",
        "",
        f"Run time: {data['timestamp']} UTC<br>",
        f"Machine: {data['machine']['processor']} · {data['machine']['cpuLogicalCores']} logical CPUs · {format_value(data['machine']['ramTotalMb'], ' MB')} RAM<br>",
        f"OS: {data['machine']['platform']}",
        "",
        f"Measured launches per browser: {data['method']['runs']}. Excluded warmups: {data['method'].get('warmups', 0)}.",
        "",
        "## Measured browsers",
        "",
        "| Browser | Engine | Mode | Version | Page ready (ms) | Page load (ms) | JS ops/s | DOM nodes/s | CPU avg (% of one core) | CPU peak (% of one core) | RAM avg (MB) | RAM peak (MB) |",
        "| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |",
    ]
    if data["results"]:
        for result in data["results"]:
            lines.append(
                f"| {result['name']} | {result['engine']} | {result['mode']} | {result['version']} | "
                f"{format_value(result['pageReadyMs'])} | {format_value(result['navigationLoadMs'])} | "
                f"{format_value(result['jsOpsPerSecond'])} | "
                f"{format_value(result['domNodesPerSecond'])} | {format_value(result['cpuCorePercent'])} | "
                f"{format_value(result['cpuCorePeakPercent'])} | {format_value(result['rssAverageMb'])} | "
                f"{format_value(result['rssPeakMb'])} |"
            )
    else:
        lines.append("| No supported browser was detected | — | — | — | — | — | — | — | — | — | — | — |")
    if any("variation" in item for item in data["results"]):
        lines.extend(["", "## Run variation", "",
                      "Ranges include every measured launch. MAD is the median absolute deviation from the median. Smaller values mean more consistent results.", "",
                      "| Browser | Ready range (ms) | Ready MAD (ms) | Peak RAM range (MB) | Peak RAM MAD (MB) |",
                      "| --- | --- | ---: | --- | ---: |"])
        for item in data["results"]:
            if "variation" not in item:
                continue
            ready = item["variation"]["pageReadyMs"]
            ram = item["variation"]["rssPeakMb"]
            lines.append(f"| {item['name']} | {ready['min']:.2f} to {ready['max']:.2f} | {ready['mad']:.2f} | "
                         f"{ram['min']:.2f} to {ram['max']:.2f} | {ram['mad']:.2f} |")
    lines.extend([
        "",
        "## Browser availability",
        "",
        "| Browser | Engine | Status |",
        "| --- | --- | --- |",
    ])
    for browser in data["catalog"]:
        lines.append(f"| {browser['name']} | {browser['engine']} | {browser['status']} |")
    lines.extend([
        "",
        "## Reading these results",
        "",
        "This is a local synthetic benchmark, not a general ranking of browser quality. All runs use the same local page and workload. Chrome and Firefox run headless; Micro runs in a native Tauri window and loads the page in its native child webview. Page-ready time is measured when the page's benchmark script begins; page-load time is taken after the browser fires its load event. JavaScript and DOM throughput come from the page itself. CPU and RAM are sampled from the browser process family while it runs; CPU is reported as a percentage of one logical core, so 100% means one core was fully busy. Results are medians across the run count shown in the JSON file.",
        "",
        "Only browsers installed on this machine are measured. A dash means no value was exposed by that browser or no supported browser was detected. Install more browsers and rerun the command to extend the measured set. Headless results do not represent GPU acceleration, extensions, open tabs, or normal browsing habits; the Micro native-window result is not directly comparable to headless figures.",
        "",
    ])
    (RESULTS / "latest.md").write_text("\n".join(lines), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runs", type=int, default=5, help="fresh-profile launches per browser (default: 5)")
    parser.add_argument("--warmups", type=int, default=1, help="excluded launches per browser (default: 1)")
    parser.add_argument("--browser", action="append", help="benchmark only this browser id; can be repeated")
    parser.add_argument("--list", action="store_true", help="list the browser catalog and installed commands")
    parser.add_argument("--report-only", action="store_true", help="regenerate the Markdown report from the latest JSON results")
    args = parser.parse_args()
    if args.warmups < 0:
        parser.error("--warmups cannot be negative")
    if args.runs < 1:
        parser.error("--runs must be at least 1")
    if not WINDOWS and not sys.platform.startswith("linux"):
        parser.error("this sampler currently supports Linux and Windows")
    if args.report_only:
        latest = RESULTS / "latest.json"
        if not latest.exists():
            parser.error("no previous results found; run the benchmark first")
        data = json.loads(latest.read_text())
        for result in data.get("results", []):
            result.setdefault("pageLoadMs", result.get("navigationLoadMs"))
            result.setdefault("mode", "native window" if result.get("id") == "micro" else "headless")
        write_report(data)
        latest.write_text(json.dumps(data, indent=2) + "\n")
        print(f"Regenerated {RESULTS / 'latest.md'} from {latest}")
        return

    installed = resolve_browsers()
    if args.list:
        for browser in BROWSERS:
            match = installed.get(browser.id)
            status = match[1] if match else "not installed"
            print(f"{browser.id:18} {browser.name:28} {browser.engine:10} {status}")
        return

    selected = [browser for browser in BROWSERS if browser.id in installed]
    if args.browser:
        unknown = set(args.browser) - {browser.id for browser in BROWSERS}
        if unknown:
            parser.error("unknown browser id(s): " + ", ".join(sorted(unknown)))
        selected = [browser for browser in selected if browser.id in args.browser]

    catalog = []
    for browser in BROWSERS:
        match = installed.get(browser.id)
        catalog.append({
            "id": browser.id,
            "name": browser.name,
            "engine": browser.engine,
            "status": "installed; measured" if browser in selected else ("installed; skipped by filter" if match else "not installed"),
        })

    if args.browser and not selected:
        parser.error("none of the requested browsers are installed")
    server = Server()
    threading.Thread(target=server.serve_forever, daemon=True).start()
    results = []
    try:
        for browser in selected:
            _spec, executable = installed[browser.id]
            version = browser_version(browser, executable)
            print(f"Benchmarking {browser.name} ({version})…", flush=True)
            runs = []
            for warmup in range(args.warmups):
                print(f"  warmup {warmup+1}/{args.warmups} (excluded)", flush=True)
                run_once(server, browser, executable, -(warmup+1))
            for repeat in range(1, args.runs + 1):
                print(f"  run {repeat}/{args.runs}", flush=True)
                runs.append(run_once(server, browser, executable, repeat))
            metrics = combine_runs(runs)
            results.append({
                "id": browser.id,
                "name": browser.name,
                "engine": browser.engine,
                "mode": "native window" if browser.family == "micro" else "headless",
                "version": version,
                "pageReadyMs": metrics["loadToScriptMs"],
                "pageLoadMs": metrics["navigationLoadMs"],
                "javascriptMs": metrics["jsMs"],
                "jsOpsPerSecond": metrics["jsOpsPerSecond"],
                "domMs": metrics["domMs"],
                "domNodesPerSecond": metrics["domNodesPerSecond"],
                "navigationLoadMs": metrics["navigationLoadMs"],
                "heapMb": metrics["heapMb"],
                "cpuCorePercent": metrics["cpuCorePercent"],
                "cpuSystemPercent": metrics["cpuSystemPercent"],
                "cpuCorePeakPercent": metrics["cpuCorePeakPercent"],
                "rssAverageMb": metrics["rssAverageMb"],
                "rssPeakMb": metrics["rssPeakMb"],
                "runs": metrics["runs"],
                "variation": metrics["variation"],
                "measurements": runs,
                "processSamplesPerRun": [run["processSamples"] for run in runs],
            })
            print(
                f"  ready {metrics['loadToScriptMs']} ms · JS {metrics['jsOpsPerSecond']:,} ops/s · "
                f"CPU {metrics['cpuCorePercent']}% of one core · RAM peak {metrics['rssPeakMb']} MB",
                flush=True,
            )
    finally:
        server.shutdown()
        server.server_close()

    data = {
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S"),
        "machine": machine_info(),
        "method": {
            "runs": args.runs,
            "warmups": args.warmups,
            "workloadSha256": hashlib.sha256((ROOT / "workload.html").read_bytes()).hexdigest(),
            "mode": "headless (Chrome/Firefox), native window (Micro)",
            "workload": "local navigation plus JavaScript arithmetic and DOM creation",
            "sampleIntervalSeconds": SAMPLE_SECONDS,
            "cpuDefinition": "percentage of one logical CPU core; system percentage is normalized across all logical CPUs",
            "ramDefinition": "summed working sets on Windows, summed VmRSS on Linux",
        },
        "results": results,
        "catalog": catalog,
    }
    write_report(data)
    print(f"\nWrote {RESULTS / 'latest.md'} and {RESULTS / 'latest.json'}")


if __name__ == "__main__":
    main()
