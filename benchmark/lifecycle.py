"""Isolated Windows WebView2 test. Run after cargo build --example lifecycle."""
import argparse
import http.server
import json
import os
from pathlib import Path
import tempfile
import threading
import time

from windows_sampler import WindowsRun

ROOT = Path(__file__).resolve().parents[1]


class Fixture(http.server.BaseHTTPRequestHandler):
    def handle(self):
        # The isolated job closes preconnected sockets on teardown.
        try:
            super().handle()
        except ConnectionResetError:
            pass

    def log_message(self, *_):
        pass

    def do_GET(self):
        self.send_response(200)
        self.send_header("Content-Type", "text/html")
        self.end_headers()
        if self.path == "/recovered":
            self.wfile.write(b"""<!doctype html><title>Scroll boundaries</title>
                <style>html {overscroll-behavior:auto} body {height:300vh}
                section {height:100px;overflow:auto} article {height:600px}</style>
                <section><article></article></section>
                <script>
                  const root = document.scrollingElement;
                  const panel = document.querySelector('section');
                  root.scrollTop = root.scrollHeight + 100;
                  const bottom = root.scrollTop > 0 &&
                    Math.abs(root.scrollHeight - root.clientHeight - root.scrollTop) <= 1;
                  root.scrollTop = -100;
                  panel.scrollTop = 80;
                  window.scrollChecks = bottom && root.scrollTop === 0 &&
                    Math.abs(panel.scrollTop - 80) <= 1 &&
                    getComputedStyle(panel).overscrollBehaviorY === 'auto' &&
                    getComputedStyle(root).overscrollBehaviorY === 'none';
                </script>""")
            return
        self.wfile.write(b"""<!doctype html><title>Lifecycle</title>
        <a style="position:fixed;inset:0 auto auto 0;width:40px;height:40px" href="/test-peek">Peek</a>
        <script>
        if(location.pathname==='/second'){
          const frame=document.createElement('iframe');
          frame.srcdoc='<p>Static preview</p>';
          document.body.append(frame);
        }
        window.commandErrors=0;
        const originalError=console.error;
        console.error=(...args)=>{
          if(String(args[0]).includes("missing field `cmd`"))window.commandErrors++;
          originalError.apply(console,args);
        };
        </script><p>Local test page</p>
        <input><script>if(location.pathname==='/3')document.querySelector('input').value='draft';
        setInterval(()=>{document.body.dataset.tick=performance.now()},100)</script>""")


def trial(root, port, scale, phase):
    exe = ROOT / "src-tauri/target/debug/examples/lifecycle.exe"
    env = dict(os.environ, MICRO_LIFECYCLE_DIR=str(root), MICRO_TEST_PORT=str(port), MICRO_PHASE=phase,
               WEBVIEW2_USER_DATA_FOLDER=str(root / "webview"))
    if scale:
        env["MICRO_SCALE"] = "1"
    tabs = [{"id": i, "url": f"http://127.0.0.1:{port}/{i}", "title": "Fixture"}
            for i in range(1, 51)]
    if phase != "restart":
        (root / "session.json").write_text(json.dumps(dict(tabs=tabs, next_id=51, active_id=1)))
    (root / "events").write_bytes(b"")
    start = time.monotonic()
    proc = WindowsRun([str(exe)], env)
    samples, events = [], []
    path = root / "events"
    try:
        while time.monotonic() - start < 420:
            now = time.monotonic()
            ticks, kb = proc.stats()
            samples.append((now, ticks, kb))
            if path.exists():
                lines = path.read_bytes().split(b"\n")[:-1]
                for line in lines[len(events):]:
                    item = json.loads(line)
                    if item.get("done"):
                        if item["error"]:
                            raise RuntimeError(item["error"])
                        proc.wait_for_exit(3)
                        return events
                    item["workingSetMiB"] = round(kb / 1024, 2)
                    if item["stage"]=="engineReady":
                        item["startupToReadyMs"] = round((now-start)*1000)
                    if item["stage"] in ("suspended", "wake"):
                        # Sample the steady interval before the transition.
                        window = [s for s in samples if 0.6 <= now-s[0] <= 2.6]
                        if len(window) > 1:
                            a, b = window[0], window[-1]
                            item["precedingCpuCorePct"] = round((b[1]-a[1]) / 1e5 / (b[0]-a[0]), 2)
                    print(item, flush=True)
                    events.append(item)
            if proc.poll() is not None:
                raise RuntimeError("Browser exited without a result")
            time.sleep(0.05)
        raise TimeoutError("Lifecycle suite timed out")
    finally:
        proc.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--scale", action="store_true", help="also load 10, 50 and 100 pages")
    parser.add_argument("--restart-only",action="store_true")
    args = parser.parse_args()
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
            events = trial(Path(tmp), server.server_port, False, "seed")
            events += trial(Path(tmp), server.server_port, False, "restart")
        if not args.restart_only:
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
                events += trial(Path(tmp), server.server_port, args.scale, "full")
        server.shutdown()
    out = ROOT / "benchmark/results/windows" / ("restart.json" if args.restart_only else "lifecycle.json")
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(events, indent=2))
    print("PASS", out)
