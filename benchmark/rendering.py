"""Windows-only release fixture probes. No telemetry in the shipped browser."""
import ctypes as ct
from ctypes import wintypes as wt
import json
import statistics
import subprocess
import time

import windows_app


def read_trace(path):
    deadline = time.monotonic() + 15
    while time.monotonic() < deadline:
        try:
            with path.open("rb") as stream:
                stream.seek(0, 2)
                if stream.tell() > 64:
                    stream.seek(-64, 2)
                    if stream.read().rstrip().endswith(b"}"):
                        # A partial JSON document can end on an event boundary.
                        stream.seek(0)
                        return json.load(stream)["traceEvents"]
        except (FileNotFoundError, PermissionError, json.JSONDecodeError):
            pass
        time.sleep(0.1)
    raise TimeoutError("WebView2 did not flush a compositor trace")


def trace_counts(events, intervals):
    # On Windows, Chromium TimeTicks and Python perf_counter both use QPC.
    # Count explicit trace events, not inferred allocations or memory bytes.
    kinds = {
        "Display::Resize": "display_resizes",
        "SkiaOutputSurfaceImplOnGpu::Reshape": "reshapes",
        "SharedImageStub::OnCreateSharedImage": "shared_images",
        "Display::DrawAndSwap": "draws",
        "Paint": "paints",
        "RasterTask": "raster_tasks",
    }
    result = {f"{phase}_{key}": 0 for phase in intervals for key in kinds.values()}
    for event in events:
        key = kinds.get(event["name"])
        if key is None or event["ph"] != "X":
            continue
        for phase, (start, end) in intervals.items():
            if start <= event["ts"] / 1e6 < end:
                result[f"{phase}_{key}"] += 1
    for phase in intervals:
        if not result[f"{phase}_draws"]:
            raise RuntimeError(f"Missing compositor trace for {phase}")
    return result


# Report periodically from animation frames so the harness can distinguish
# a paused animation from a minimized page still rendering at full speed.
PAGE = b"""<!doctype html><title>Animated page</title>
<style>
body { margin:0; background:white }
div { height:60vh; width:20%; background:linear-gradient(blue,teal);
      animation:slide 1.6s linear infinite alternate }
@keyframes slide { to { transform:translateX(390%) } }
</style><div></div><script>
let frames=0, resizes=0, last=0, previous, gaps=[];
function send() {
  navigator.sendBeacon('/page', JSON.stringify({navigation:performance.timeOrigin,
    paint:performance.now(), focused:!document.hidden, frames, resizes, width:innerWidth,
    height:innerHeight, gaps:gaps.splice(0)}));
}
addEventListener('resize', () => resizes++);
document.addEventListener('visibilitychange', send);
function tick(t) {
  if (previous !== undefined) gaps.push(t-previous);
  previous=t;
  frames++;
  if (frames === 2 || (frames > 2 && t-last >= 200)) { send(); last=t; }
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
</script>"""


def process_costs(samples):
    # Resolve roles only after sampling. Restrict the query to the job's PIDs
    # and return only role names, never command lines or URLs.
    pids = set().union(*(cpu.keys() for cpu in samples.values()))
    query = " OR ".join(f"ProcessId={pid}" for pid in pids)
    script = """
    Get-CimInstance Win32_Process -Filter '%s' | ForEach-Object {
      if ($_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine) {
        $role = if ($_.CommandLine -match '--type=([^ ]+)') { $Matches[1] } else { 'browser' }
        [pscustomobject]@{pid=$_.ProcessId; role=$role}
      }
    } | ConvertTo-Json -Compress
    """ % query
    data = subprocess.check_output(["powershell.exe", "-NoProfile", "-Command", script], text=True)
    processes = json.loads(data)
    row = {}
    for label, kind in (("browser", "browser"), ("gpu", "gpu-process")):
        ids = {p["pid"] for p in processes if p["role"] == kind}
        if not ids:
            raise RuntimeError(f"Missing WebView2 {label} process")
        for phase, cpu in samples.items():
            row[f"{phase}_{label}_cpu_ms"] = sum(cpu.get(pid, 0) for pid in ids)
    return row


def exercise(app, server, samples, intervals=None):
    pid = ct.windll.kernel32.GetProcessId(wt.HANDLE(app.process))
    if not pid:
        raise ct.WinError()
    desktop = windows_app.Desktop()
    window, = desktop.windows(pid, popup=False)
    hwnd = wt.HWND(window)
    api = desktop.api

    def interval(name, work):
        before, after = {}, {}
        start, _ = app.stats(process_cpu=before)
        work()
        end, _ = app.stats(process_cpu=after)
        samples[name] = {pid: value - before.get(pid, 0) for pid, value in after.items()}
        return (end - start) / 10000

    # Launch consumes the first page report. On a slow cold start that may be
    # the only one so far. Wait for a stable reference before minimizing.
    original = []
    deadline = time.perf_counter() + 8
    while time.perf_counter() < deadline:
        report, _ = server.reports.get(timeout=8)
        if report["focused"]:
            original.append(report)
        if len(original) >= 2 and server.reports.empty() and all(
            original[-1][key] == original[-2][key] for key in ("width", "height")
        ):
            break
    else:
        raise RuntimeError("Page did not reach a stable initial viewport")

    # Use the actual starting dimensions including the native resize border.
    rect = wt.RECT()
    if not api.GetWindowRect(hwnd, ct.byref(rect)):
        raise ct.WinError()
    width, height = rect.right - rect.left, rect.bottom - rect.top
    api.ShowWindow(hwnd, 6)  # SW_MINIMIZE
    time.sleep(0.5)
    if not api.IsIconic(hwnd):
        raise RuntimeError("Fixture did not minimize")
    minimized = interval("minimized", lambda: time.sleep(2))
    api.ShowWindow(hwnd, 9)  # SW_RESTORE
    time.sleep(0.6)
    if api.IsIconic(hwnd):
        raise RuntimeError("Fixture did not restore")

    def resize(rate):
        for tick in range(1, 2 * rate + 1):
            delta = abs((tick * (60 // rate)) % 60 - 30) - 30
            # No move, activation or z-order change.
            if not api.SetWindowPos(hwnd, 0, 0, 0, width + delta*7, height + delta*4, 0x16):
                raise ct.WinError()
            time.sleep(max(0, start + tick / rate - time.perf_counter()))
        time.sleep(0.45)

    result = {"minimized_cpu_ms": minimized}
    for phase, rate in (("resize", 60), ("paced", 30)):
        start = time.perf_counter()
        result[f"{phase}_cpu_ms"] = interval(phase, lambda: resize(rate))
        end = time.perf_counter()
        if intervals is not None:
            intervals[phase] = (start, end)
        result[f"{phase}_elapsed_ms"] = (end - start) * 1000
        events = []
        while not server.reports.empty():
            events.append(server.reports.get_nowait())
        if phase == "resize":
            result["hidden"] = int(any(not data["focused"] for data, _ in events))
        frames = [data for data, stamp in events if stamp >= start and data["focused"]]
        for key, value in frame_metrics(original, frames).items():
            result[f"{phase}_{key}"] = value
    return result


def frame_metrics(original, frames):
    if len(frames) < 2 or frames[-1]["resizes"] <= frames[0]["resizes"]:
        raise RuntimeError("Page failed to render and resize after restore")
    if not original or any(original[-1][key] != frames[-1][key] for key in ("width", "height")):
        sizes = [(d["width"], d["height"]) for d in original[-2:] + frames[-3:]]
        raise RuntimeError(f"Viewport sizes before and after resizing did not match: {sizes}")
    gaps = [gap for frame in frames[1:] for gap in frame["gaps"]]
    return {
        "frames": frames[-1]["frames"] - frames[0]["frames"],
        "p95_gap_ms": statistics.quantiles(gaps, n=20)[18],
        "events": frames[-1]["resizes"] - frames[0]["resizes"],
    }
