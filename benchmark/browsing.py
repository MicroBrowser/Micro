"""Local navigation, scrolling and tab selection in a Windows release fixture."""
import ctypes as ct
from ctypes import wintypes as wt
import os
import statistics
import subprocess
import time

import windows_app

PAGE = b"""<!doctype html><title>Reading</title>
<style>
body {margin:0;background:#f8f8fa;color:#203040;font:16px/1.5 system-ui}
header {position:sticky;top:0;background:white;padding:16px;border-bottom:1px solid #dedede}
main {max-width:720px;margin:auto;padding:12px}
article {border-bottom:1px solid #ddd;padding:12px;display:flex;gap:18px}
figure {background:linear-gradient(120deg,#dadff2,#8ba2c8);border-radius:8px;
        flex:none;width:100px;height:90px;margin:0}
p {margin:6px 0}
</style>
<header>Reading list</header><main></main>
<script>
const index = Number(location.hash.slice(1)), step = Number(location.search.slice(1));
document.title = "Reading " + index;
const root = document.querySelector("main");
for (let i=0; i<120; i++) {
  const item = document.createElement("article");
  item.innerHTML = '<figure></figure><section><a href="?'+(step+1)+'#1">Article '+(i+1)+'</a>'+
    '<p>Read the latest entries in your collection. Open an article to keep reading or scroll through the list.</p></section>';
  root.append(item);
}
const send = data => navigator.sendBeacon('/page',JSON.stringify(data));
function ready() {
  if (document.hidden) return;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if (document.hidden) return;
    send({navigation:performance.timeOrigin,paint:performance.now(),focused:true,index,step});
    if (step && step<3) setTimeout(()=>document.querySelector('a').click(),150);
  }));
}
document.addEventListener("visibilitychange",ready);
ready();
if (!step && index===1) fetch("/begin").then(() => {
  let start, last;
  const gaps = [];
  function scroll(t) {
    start ??= t;
    if (last !== undefined) gaps.push(t-last);
    last = t;
    const fraction = Math.min(1,(t-start)/2000);
    scrollTo(0, Math.round(fraction*7500));
    if (fraction < 1) return requestAnimationFrame(scroll);
    send({gaps,y:scrollY});
    setTimeout(()=>document.querySelector('a').click(),150);
  }
  requestAnimationFrame(scroll);
});
</script>"""

# Select only the two tabs belonging to the fixture. No desktop mouse or key input.
SELECT = """
$ErrorActionPreference='Stop'
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes
$root=[System.Windows.Automation.AutomationElement]::FromHandle([intptr]([int64]$env:BENCH_WINDOW))
$test=[System.Windows.Automation.PropertyCondition]::new([System.Windows.Automation.AutomationElement]::ControlTypeProperty,[System.Windows.Automation.ControlType]::TabItem)
$tabs=$root.FindAll([System.Windows.Automation.TreeScope]::Descendants,$test)
if ($tabs.Count -ne 2) { throw 'Expected two browser tabs' }
[Console]::WriteLine('ready')
while ($null -ne ($line=[Console]::ReadLine())) {
  $tabs[[int]$line].GetCurrentPattern([System.Windows.Automation.SelectionItemPattern]::Pattern).Select()
}
"""


def exercise(app, server, samples, intervals=None):
    pid = ct.windll.kernel32.GetProcessId(wt.HANDLE(app.process))
    if not pid:
        raise ct.WinError()
    window, = windows_app.Desktop().windows(pid, popup=False)

    def receive(index, step=0):
        while True:
            data, stamp = server.reports.get(timeout=8)
            if data.get("index") == index and data["step"] == step:
                return data, stamp

    def snapshot():
        times = {}
        ticks, _ = app.stats(process_cpu=times)
        return times, ticks

    def elapsed(label, before):
        times, ticks = snapshot()
        samples[label] = {pid: n - before[0].get(pid, 0) for pid, n in times.items()}
        return (ticks-before[1])/10000

    with subprocess.Popen(["powershell.exe", "-NoProfile", "-Command", SELECT],
                          env=dict(os.environ, BENCH_WINDOW=str(window)),
                          text=True, stdin=subprocess.PIPE, stdout=subprocess.PIPE) as driver:
        try:
            if driver.stdout.readline().strip() != "ready":
                raise RuntimeError("Could not find fixture tabs")

            def select(index):
                start = time.perf_counter()
                driver.stdin.write(str(index-1)+"\n")
                driver.stdin.flush()
                _, stamp = receive(index)
                return (stamp-start)*1000

            select(2)
            select(1)
            time.sleep(0.35)
            before = snapshot()
            switches = []
            for index in [2, 1]*5:
                switches.append(select(index))
                time.sleep(0.12)
            tab_cpu = elapsed("tabs", before)
        finally:
            driver.stdin.close()

    before = snapshot()
    start = time.perf_counter()
    server.begin.set()
    data, _ = server.reports.get(timeout=10)
    if intervals is not None:
        intervals["scroll"] = (start, time.perf_counter())
    if data.get("y") != 7500 or not data.get("gaps"):
        raise RuntimeError(f"Scroll did not complete: {data}")
    scroll_cpu = elapsed("scroll", before)
    before = snapshot()
    loads = [receive(1, step)[0]["paint"] for step in range(1, 4)]
    return {
        "tabs_cpu_ms": tab_cpu, "switch_ms": statistics.median(switches),
        "scroll_cpu_ms": scroll_cpu, "scroll_frames": len(data["gaps"]),
        "scroll_p95_gap_ms": statistics.quantiles(data["gaps"], n=20)[18],
        "navigation_cpu_ms": elapsed("navigate", before),
        "article_ready_ms": statistics.median(loads),
    }
