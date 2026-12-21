"""Compare two isolated Windows fixture builds, using the same workload."""
import argparse
import contextlib
import ctypes as c
import ctypes.wintypes as w
import http.server
import json
import mmap
import os
import pathlib
import shutil
import statistics
import subprocess
import tempfile
import threading
import time
import uuid

import profiles

KERNEL = c.WinDLL("kernel32", use_last_error=True)
PSAPI = c.WinDLL("psapi", use_last_error=True)
USER = c.WinDLL("user32", use_last_error=True)


class PROCESS(c.Structure):
    _fields_ = [
        ("size", w.DWORD), ("usage", w.DWORD), ("pid", w.DWORD),
        ("heap", c.c_size_t), ("module", w.DWORD), ("threads", w.DWORD),
        ("parent", w.DWORD), ("priority", w.LONG), ("flags", w.DWORD),
        ("name", w.WCHAR * 260),
    ]


class MEMORY(c.Structure):
    _fields_ = [("size", w.DWORD), ("faults", w.DWORD)] + [
        (name, c.c_size_t) for name in (
            "peak_working", "working", "quota_peak_paged", "quota_paged",
            "quota_peak_unpaged", "quota_unpaged", "pagefile",
            "peak_pagefile", "private",
        )
    ]


KERNEL.CreateToolhelp32Snapshot.argtypes = [w.DWORD, w.DWORD]
KERNEL.CreateToolhelp32Snapshot.restype = w.HANDLE
KERNEL.Process32FirstW.argtypes = [w.HANDLE, c.POINTER(PROCESS)]
KERNEL.Process32NextW.argtypes = KERNEL.Process32FirstW.argtypes
KERNEL.OpenProcess.argtypes = [w.DWORD, w.BOOL, w.DWORD]
KERNEL.OpenProcess.restype = w.HANDLE
KERNEL.CloseHandle.argtypes = [w.HANDLE]
PSAPI.GetProcessMemoryInfo.argtypes = [w.HANDLE, c.POINTER(MEMORY), w.DWORD]
USER.GetWindowThreadProcessId.argtypes = [w.HWND, c.POINTER(w.DWORD)]
USER.IsWindowVisible.argtypes = [w.HWND]
USER.GetWindowTextW.argtypes = [w.HWND, w.LPWSTR, c.c_int]


def process_snapshot():
    result = {}
    snapshot = KERNEL.CreateToolhelp32Snapshot(2, 0)
    if snapshot == w.HANDLE(-1).value:
        return result
    row = PROCESS()
    row.size = c.sizeof(row)
    try:
        available = KERNEL.Process32FirstW(snapshot, c.byref(row))
        while available:
            result[row.pid] = (row.parent, row.name.lower())
            available = KERNEL.Process32NextW(snapshot, c.byref(row))
    finally:
        KERNEL.CloseHandle(snapshot)
    return result


def visible_frames(processes):
    frames = set()
    callback = c.WINFUNCTYPE(w.BOOL, w.HWND, w.LPARAM)

    @callback
    def record(hwnd, _):
        pid = w.DWORD()
        USER.GetWindowThreadProcessId(hwnd, c.byref(pid))
        if pid.value in processes and USER.IsWindowVisible(hwnd):
            title = c.create_unicode_buffer(128)
            USER.GetWindowTextW(hwnd, title, len(title))
            if title.value == "Micro":
                frames.add((pid.value, hwnd))
        return True

    USER.EnumWindows(record, 0)
    return frames


class Run:
    def __init__(self, exe, turns):
        self.exe = exe.name.lower()
        self.family = set()
        self.frames = []
        self.samples = []
        self.switches = []
        self.step = 0
        self.expected = "personal"
        self.turns = turns
        self.started = None
        self.ready = None
        self.site_verified = False
        self.lock = threading.Lock()
        self.done = threading.Event()
        self.error = None

    def sample(self):
        processes = process_snapshot()
        roots = {pid for pid, (_, name) in processes.items() if name == self.exe}
        family = roots | (self.family & processes.keys())
        while True:
            children = {pid for pid, (parent, _) in processes.items() if parent in family}
            if children <= family:
                break
            family |= children
        self.family = family
        private = working = 0
        for pid in family:
            process = KERNEL.OpenProcess(0x1000 | 0x10, False, pid)
            if process:
                counters = MEMORY()
                counters.size = c.sizeof(counters)
                if PSAPI.GetProcessMemoryInfo(process, c.byref(counters), counters.size):
                    private += counters.private
                    working += counters.working
                KERNEL.CloseHandle(process)
        return time.perf_counter(), private, working

    def monitor(self):
        while not self.done.is_set():
            measurement = self.sample()
            with self.lock:
                self.samples.append(measurement)
            self.done.wait(.08)

    def event(self, event):
        kind = event["kind"]
        if kind == "settle":
            time.sleep(3)
        with self.lock:
            now = time.perf_counter()
            if kind == "shell":
                return {"step": self.step, "target": self.expected, "stop": self.done.is_set()}
            if kind == "site":
                self.site_verified = event["previous"] == ("" if self.step <= 1 else self.expected)
                return {"step": self.step, "target": self.expected}
            if kind == "ready":
                if not self.site_verified:
                    raise RuntimeError("Site cookies and local storage failed the isolation check")
                self.ready = now
                process_ids = {pid for pid, (_, name) in process_snapshot().items() if name == self.exe}
                frames = visible_frames(process_ids)
                if len(frames) != 1:
                    raise RuntimeError(f"Expected one visible browser frame, found {frames}")
                self.frames.append(next(iter(frames)))
            if kind == "settle":
                if self.started is not None and self.step > 1:
                    during = [sample for sample in self.samples if self.started <= sample[0] <= now]
                    settled = [sample for sample in during if sample[0] >= now - 1]
                    if not during or not settled or not any(sample[1] for sample in settled):
                        raise RuntimeError("Missing memory samples")
                    self.switches.append({
                        "ready_ms": (self.ready - self.started) * 1000,
                        "peak_private_mib": max(row[1] for row in during) / 1048576,
                        "settled_private_mib": statistics.median(row[1] for row in settled) / 1048576,
                        "peak_working_mib": max(row[2] for row in during) / 1048576,
                        "settled_working_mib": statistics.median(row[2] for row in settled) / 1048576,
                    })
                if len(self.switches) >= self.turns:
                    self.done.set()
                return {"done": self.done.is_set()}
            if kind == "switch":
                self.step += 1
                self.expected = event["target"]
                self.site_verified = False
                self.started = now
                self.ready = None
            if kind == "failure":
                raise RuntimeError(event["message"])
            return {}


def compare_arm(exe, dist, turns):
    # Reject installed builds, which would load a real browser profile.
    with exe.open("rb") as binary, mmap.mmap(binary.fileno(), 0, access=mmap.ACCESS_READ) as image:
        if image.find(b"org.microbrowser.fixture") < 0 or image.find(b"UI_PROFILE") < 0:
            raise RuntimeError("Expected a disposable Micro profile fixture")
    isolated_exe = exe.parent / f"micro-switch-{uuid.uuid4().hex}.exe"
    shutil.copyfile(exe, isolated_exe)
    exe = isolated_exe
    trial = Run(exe, turns)

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_GET(self):
            if self.path == "/site.html":
                content = b"""<script>
                const cookie = document.cookie.split('; ').find(v => v.startsWith('profile='))?.slice(8) || '';
                const seen = localStorage.getItem('profile') || '';
                fetch('/event', {method:'POST',body:JSON.stringify({kind:'site',previous:cookie===seen?seen:'mixed'})})
                  .then(r=>r.json()).then(({step,target})=>{
                    document.cookie='profile='+target+';Max-Age=3600;Path=/';
                    localStorage.setItem('profile',target);
                    document.title='Fixture '+step+' '+target;
                  });
                </script>"""
            elif self.path in ("/", "/index.html"):
                content = (dist / "index.html").read_text(encoding="utf-8").replace(
                    "<head>", '<head><script defer src="/compare.js"></script>',
                ).encode()
            elif self.path == "/compare.js":
                content = pathlib.Path(__file__).with_suffix(".js").read_bytes()
            else:
                return super().do_GET()
            self.send_response(200)
            self.send_header("Content-Type", "text/html" if self.path != "/compare.js" else "text/javascript")
            self.end_headers()
            self.wfile.write(content)

        def do_POST(self):
            try:
                output = trial.event(json.loads(self.rfile.read(int(self.headers["Content-Length"]))))
            except Exception as error:
                trial.error = str(error)
                trial.done.set()
                output = {}
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps(output).encode())

    with (tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp,
          contextlib.chdir(dist),
          http.server.ThreadingHTTPServer(("127.0.0.1", 17843), Handler) as server):
        env = dict(os.environ, APPDATA=tmp, LOCALAPPDATA=tmp, UI_PROFILE=tmp)
        env.pop("WEBVIEW2_USER_DATA_FOLDER", None)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        threading.Thread(target=trial.monitor, daemon=True).start()
        proc = subprocess.Popen([exe], env=env)
        try:
            if not trial.done.wait(140):
                raise RuntimeError(f"{exe.name} stopped responding at step {trial.step}")
            if trial.error:
                raise RuntimeError(trial.error)
        finally:
            trial.done.set()
            for pid, (_, name) in process_snapshot().items():
                if name == trial.exe:
                    subprocess.run(["taskkill", "/pid", str(pid), "/t", "/f"], capture_output=True)
            proc.wait(timeout=15)
            server.shutdown()
    return {"frames": trial.frames, "switches": trial.switches}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("baseline", type=pathlib.Path, help="Baseline Windows fixture exe")
    parser.add_argument("--baseline-dist", type=pathlib.Path, help="Frontend build used by the baseline fixture")
    parser.add_argument("--candidate", type=pathlib.Path, help="Already built same-window fixture")
    parser.add_argument("--turns", type=int, default=6)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as folder:
        root = pathlib.Path(folder).resolve()
        if args.candidate:
            shutil.copytree(pathlib.Path(__file__).resolve().parents[1] / "dist",root / "dist")
            shutil.copyfile(args.candidate, root / "ui_check.exe")
        else:
            profiles.build(root)
        baseline = root / "baseline_fixture.exe"
        shutil.copyfile(args.baseline, baseline)
        results = {
            "baseline": compare_arm(baseline, args.baseline_dist.resolve() if args.baseline_dist else root / "dist", args.turns),
            "same_window": compare_arm(root / "ui_check.exe", root / "dist", args.turns),
        }
        if len(set(results["same_window"]["frames"])) != 1:
            raise RuntimeError("An in-window switch replaced the Windows frame or process")
        print(json.dumps(results, indent=2))
        for name, result in results.items():
            print(name, {key: round(statistics.median(row[key] for row in result["switches"]), 1)
                         for key in result["switches"][0]})
