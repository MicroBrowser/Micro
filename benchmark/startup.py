"""Windows launch to new-tab input, using the isolated WebView2 fixture."""
import contextlib
import http.server
import json
import os
import pathlib
import queue
import statistics
import tempfile
import threading
import time

import profiles
from windows_sampler import WindowsRun

P = pathlib.Path
reports = queue.Queue()
probe = """<script>
const readyObserver = new MutationObserver(()=>{
  const input = document.querySelector("input[name=home-search]");
  if (!input) return;
  readyObserver.disconnect();
  const mounted = performance.now();
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    const painted = performance.now();
    input.focus();
    const focused = document.activeElement === input;
    setTimeout(()=>{
      const js = performance.getEntriesByType("resource").filter(r=>r.name.includes("/assets/index-") && r.name.endsWith(".js"))[0];
      fetch("/timing",{method:"POST",body:JSON.stringify({
        navigation: performance.timeOrigin, js:js?.responseEnd, mounted, painted, focused,
        tabs: document.querySelectorAll("[data-tab-id]").length
      })});
    },850);
  }));
});
readyObserver.observe(document,{childList:true,subtree:true});
</script>"""


class Timing(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path not in ('/', '/index.html'):
            return super().do_GET()
        self.server.request_ms = time.perf_counter() * 1000
        html = P("index.html").read_text().replace("<head>", "<head>" + probe).encode()
        self.send_response(200)
        self.send_header("Content-Type","text/html")
        self.end_headers()
        self.wfile.write(html)

    def do_POST(self):
        data = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.send_response(204)
        self.end_headers()
        reports.put(data)


def seed_session(folder):
    # Start on a blank tab. All other tabs stay asleep and need no network.
    tabs = [{"id":1,"title":"New Tab","url":""}]
    tabs.extend({"id":i,"title":f"Site {i}","url":f"https://site{i}.test/"} for i in range(2,241))
    session = {"next_id":241,"active_id":1,"tabs":tabs}
    (folder/"browser-session.json").write_text(json.dumps(session))
    (folder/"shell-data.json").write_text(json.dumps({"settings":"{}","tasks":'{"tasks":[],"lists":[]}'}))
    icons = [[f"https://cached{i}.test","data:image/png;base64,"+"A"*8056] for i in range(512)]
    (folder/"icons.json").write_text(json.dumps(icons))


def measure(root, populated=False):
    scenario = "populated" if populated else "empty"
    print(scenario, flush=True)
    with contextlib.chdir(root/"dist"), http.server.ThreadingHTTPServer(("127.0.0.1",17843),Timing) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        samples = []
        for i in range(6):
            folder = root/f"{scenario}{i}"
            folder.mkdir()
            if populated:
                seed_session(folder)
            env = dict(os.environ, APPDATA=str(folder), LOCALAPPDATA=str(folder), UI_PROFILE=str(folder))
            env.pop("WEBVIEW2_USER_DATA_FOLDER",None)
            start = time.perf_counter()*1000
            epoch = time.time()*1000
            app = WindowsRun([str(root/"ui_check.exe")],env)
            try:
                # Sample at the same wall time even when a slow launch hasn't
                # reported yet. The job includes retired WebView2 processes.
                time.sleep(max(0, (start + 3000) / 1000 - time.perf_counter()))
                ticks, _ = app.stats()
                elapsed = time.perf_counter()*1000 - start
                data = reports.get(timeout=25)
                if not data["focused"]:
                    raise RuntimeError("New-tab input could not receive focus")
                if data["tabs"] != (240 if populated else 1):
                    raise RuntimeError(f"Unexpected tab count: {data['tabs']}")
                sample = dict(request=server.request_ms-start, script=data["js"],
                              mount=data["mounted"], paint=data["painted"],
                              cpu=ticks/10000, cpuWindow=elapsed,
                              total=data["navigation"]+data["painted"]-epoch)
                sample["requestToPaint"] = sample["total"] - sample["request"]
                print(i, {k:round(v,1) for k,v in sample.items()},flush=True)
                if i:
                    samples.append(sample)
            finally:
                app.close()
        server.shutdown()
        print("Medians (ms)",{k:round(statistics.median(s[k] for s in samples),1) for k in samples[0]})


if __name__=="__main__":
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        path = P(folder).resolve()
        profiles.build(path)
        measure(path)
        measure(path, populated=True)
