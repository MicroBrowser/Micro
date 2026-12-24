# Browser benchmarks

## Packaged Windows startup and restart

Use Python 3.11 or newer and run the first two commands on the original checkout. Repeat the build with the proposed changes under a different output name. Only pass executables created by this script. They use disposable app data and WebView2 storage.

```powershell
pnpm build
python -B benchmark/release_startup.py --build "$env:TEMP\micro-before.exe"
pnpm build
python -B benchmark/release_startup.py --build "$env:TEMP\micro-after.exe"
python -B benchmark/release_startup.py --check-policy "$env:TEMP\micro-after.exe"
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --runs 8 --csv release-startup.csv
```

The fixture builds with Cargo's release profile and Tauri's custom protocol. It adds a shell timing script and an IPC command only to the disposable copy, preserving the app's CSP. Rebuild both fixtures with the same version of this script. Loopback port 17843 serves a small local website and receives its page timings. Each scenario discards one warmup per build and alternates build order. Use `--scenarios fresh site` to select a subset.

`--check-policy` runs separately from timed launches. It checks that the packaged shell rejects an unapproved inline script, compiles WebAssembly, decodes a bundled icon and loads its styles. It also reports whether the optional pet player mounted. Reduced motion can prevent the player from starting.

- `fresh`, `site` and `240-tabs` start with a new WebView2 directory each time. The site case restores a visible local page. The large session uses the same sleeping tabs and icon cache as the debug benchmark.
- `clean` and `forced` reuse separate profiles after a window close or termination of the fixture's entire Windows job. Both wait for all child processes to exit. Shutdown time is recorded separately.
- Optional `--scenarios clean-site forced-site` repeat both shutdown paths with a restored local website. `site_request_ms` runs from the site's navigation time origin until the loopback server receives its GET. `report_delay_ms` runs from the frame to receipt of the timing report, including the shell probe's intentional 250 ms wait.

`ready_ms` estimates launch to the second animation frame after the search input mounts or the website runs its probe. It includes time before the document time origin (`navigation_ms`) and time from that origin to the frame (`render_ms`). For the website the origin belongs to the child page. The probe checks focus on single blank tabs and visibility on websites. The 240-tab check counts rows at report time. A temporary new tab can trigger the frame measurement before the whole strip is ready.

`family_cpu_ms` is cumulative CPU time across the job, including exited children, over the first three seconds. `host_cpu_ms` is the host portion. Check `sample_ms` for scheduling delays and compare the spread across paired launches before attributing small changes to code.

For shell launches, `pre_webview_ms` measures process launch to the call to add the shell child. `webview_ms` measures that call through the native WebView2 callback. It includes Tauri and Wry controller setup. Navigation can overlap this interval. `mount_ms` measures from the document time origin to search input insertion.

### Browser and GPU processes

Use the two packaged fixtures above. Run on a desktop where the test window can be minimized and restored. Keep the machine's power and display settings fixed.

```powershell
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --process-cpu --scenarios fresh site --csv startup.csv
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --process-cpu --scenarios rendering --csv rendering.csv
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --process-cpu --scenarios browsing --csv browsing.csv
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --process-cpu --darken-pages --scenarios browsing --csv browsing-dark.csv
```

`--process-cpu` records process CPU time in milliseconds. A Windows CIM query after the timed intervals identifies the browser and GPU processes still alive in the fixture job. The GPU process column measures CPU spent in that process. Hardware GPU utilization requires separate instrumentation.

The rendering scenario restores a local page with a continuous CSS animation. After startup it minimizes the main window, allows 500 ms for the transition and measures two seconds of background activity. It restores the window, waits 600 ms, then issues 120 resize requests over two seconds (`resize`). It repeats the same motion with 60 requests over two seconds (`paced`). Each phase includes 450 ms of settling time in its CPU measurement. Both must return to the starting viewport dimensions. Check that `hidden` is 1.

Compare CPU time with elapsed time, frame counts, the 95th percentile frame interval and resize event counts. Frame counts cover the interval between the first and last page reports in each phase. They count animation callbacks, not physical display presentations. Windows can combine resize events. A stalled application may consume less CPU while processing far fewer frames.

The browsing scenario warms two local tabs and selects them ten times via Windows UI Automation with a 120 ms pause after each switch. It then scrolls a 120-item reading list by 7,500 pixels over two seconds and follows three links. Switch time includes automation and loopback reporting. Page readiness uses two animation frame callbacks. Read scroll frame counts and intervals alongside process CPU. These fixtures exclude public network latency and third-party scripts.

### WebView2 rendering diagnostics

Run a separate pass for compositor work. The trace changes CPU use, so keep the timed comparisons above free of tracing.

```powershell
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --surface-trace --runs 2 --scenarios rendering --csv resize-events.csv
python -B benchmark/release_startup.py --before "$env:TEMP\micro-before.exe" --after "$env:TEMP\micro-after.exe" --surface-trace --runs 2 --scenarios browsing --csv scroll-events.csv
```

This enables Chromium startup tracing only in the disposable job and closes its window to flush the trace. The CSV counts events across the shell and pages during the two resize intervals or the scroll interval. The harness discards the temporary trace after extracting counts. Display resizes, GPU output surface reshapes and shared-image creations are different events. None is a measurement of VRAM bytes. Event names are runtime-specific, so use the same WebView2 version for both builds. Check the untraced frame and resize event counts to see how much work each build completed.

## Windows startup

After `pnpm build`, run `python -B benchmark/startup.py` with Python 3.11 or newer. It uses the same disposable Windows fixture as the app smoke test, a debug native host and production frontend assets served on loopback. One scenario starts empty. The other restores 240 tabs with a blank active tab and a synthetic site-icon cache near the 4 MiB limit. Inactive tabs use test addresses. The sample checks the tab count and confirms the search input can take focus.

Each scenario excludes launch zero and reports medians across five fresh profiles. All times are in milliseconds. `request` measures process launch to the first shell request. `script`, `mount` and `paint` run from navigation to the entry script response, search input insertion and second animation frame respectively. `total` runs from process launch to that frame, an estimate of visual readiness. `requestToPaint` starts at the first shell request and excludes the time spent starting WebView2 before it requests the frontend.

`cpu` sums CPU time across Micro and its WebView2 processes over the first three seconds, including children that already exited. It can exceed 3000 ms on multiple cores. Check `cpuWindow` for sampling delays before comparing runs. Earlier paint-relative measurements used a different window. These measurements do not represent packaged release performance or a cold OS boot. The separate `run.py` page workload starts its timer at navigation and excludes most of browser startup.

## Pet animation

After editing a full-body portrait or walk keyframes, run `node benchmark/pet-strips.mjs` to regenerate the 12 poses in each local SVG under `public/pets/walk`. This optional development tool samples the existing joint animations. The browser loads just the selected pet's strip for the shell and desktop, and uses live joints for reactions and website overlays.

Run `pnpm build` and `node benchmark/pets.mjs` with Edge installed. The script uses Playwright Core for testing only. If needed, install it separately with `npm install --prefix node_modules/.pet-tools playwright-core`. Close other heavy workloads before comparing runs.

The test opens the production shell in headless Edge at 1200 by 780 with full-body Rusty on a new tab. After a warmup, it measures three eight-second walks in fresh contexts. CPU time covers the Edge process family. Main-thread task time and JavaScript heap size come from the page. Frame callbacks measure scheduling, so they cannot establish how many frames reached the display. This test excludes native desktop window movement and website overlays.

## Windows app smoke

After `pnpm build`, run `python -B benchmark/windows_app.py` on an interactive Windows desktop with WebView2 installed. The fixture opens the real app with a disposable profile and uses loopback pages. It checks native tab and toolbar menus, split focus and swapping, Notes editing, and an isolated profile round trip inside one window. The 240-tab run also reports switch time, strip layout reads, favicon reads and unchanged session writes.

## Windows tab lifecycle

Run `cargo build --locked --manifest-path src-tauri/Cargo.toml --example lifecycle`, then `python -B benchmark/lifecycle.py`. Append `--scale` for the 10, 50 and 100 tab memory checkpoints. The runner uses an isolated profile, a hidden native host and loopback fixtures. It waits a real minute before invoking the idle policy. CI runs the smaller version.

The [Firefox lazy-restore test](https://github.com/mozilla-firefox/firefox/blob/main/browser/components/sessionstore/test/browser_906076_lazy_tabs.js) and [discard history regression](https://github.com/mozilla-firefox/firefox/blob/main/browser/components/sessionstore/test/browser_discard_restore_no_about_blank_entry.js) inform the assertions. Verify the native suspended flag, same document identity on wake, Back and Forward destinations, split, repeated switching and teardown. Startup measures process launch through the first restored document, excluding React shell readiness. Command times include document checks where applicable. The 20-switch time covers all 20 commands.

The JSON in `results/windows/lifecycle.json` records job-wide working sets at checkpoints, including shared pages counted per process. Compare the CPU window preceding suspension with the one preceding wake. The polling interval is 50 ms. Use repeated runs on the same machine and build before drawing performance conclusions.

This folder contains an offline benchmark runner for comparing browsers installed on Windows or Linux. It runs the same local navigation, JavaScript, and DOM workload in isolated headless browser profiles, then samples CPU time and RAM from each browser process family.

## Run

From the repository root:

```bash
python3 benchmark/run.py
```

By default the runner discards one warmup launch and measures five fresh-profile launches per browser. This warms operating system caches without reusing a browser profile. Use `--warmups 0` to include the first launch. For comparisons, keep the machine, build type, power mode, workload hash, run counts and other running apps consistent.

Read the median alongside the full range and median absolute deviation (MAD). Inspect the raw JSON measurements before treating a small difference as an improvement. Page readiness starts at navigation. The benchmark uses a dedicated test page and does not measure session restore, tab suspension or wake latency.

```bash
python3 benchmark/run.py --list
python3 benchmark/run.py --browser firefox --runs 5
python3 benchmark/run.py --browser chrome --browser firefox --runs 5
python3 benchmark/run.py --browser micro --runs 3
python3 benchmark/run.py --report-only
```

Use CPython 3.10 or later. The runner uses the standard library. On Windows, run these commands in PowerShell after building Micro.

```powershell
python benchmark/run.py --list
python benchmark/run.py --browser micro --runs 3
python benchmark/run.py --browser edge --runs 3
```

Windows discovery checks the standard installation directories and PATH. Each run gets a separate Windows Job Object. CPU time includes exited children and memory is the sum of live working sets. The runner closes only its own job. Micro uses a temporary WebView2 profile and app data directory. For a debug build, keep the Vite server running with `pnpm dev`. Windows reports are written to `benchmark/results/windows/` separately from Linux reports.

Linux uses `/proc`. Supported browser families include Chromium based and Firefox based browsers. The catalog covers Chrome, Chromium, Edge, Brave, Vivaldi, Opera, Ungoogled Chromium, Sidekick, Arc, Firefox, Firefox Developer Edition, LibreWolf, Waterfox, Floorp, Zen, Mullvad, Tor, and Pale Moon. Micro is included as a browser app: its benchmark mode loads the same test page in its native Tauri child webview, backed by WebKitGTK on Linux or WebView2 on Windows. Build Micro first with `cargo build --manifest-path src-tauri/Cargo.toml` to include it. Browsers not installed on this machine are listed as unavailable in the report.

## Latest results

The most recent measurements are in [results/latest.md](results/latest.md), with the raw repeat data in [results/latest.json](results/latest.json). Rerunning the command refreshes both files.

## Metrics

- Page ready time from the start of navigation until the benchmark script begins.
- Page load time through the browser's load event.
- JavaScript arithmetic throughput in operations per second.
- DOM creation and layout throughput in nodes per second.
- Average and peak CPU use for the browser process family. CPU percentages are normalized to one logical core; 100% means one core was fully busy. The JSON also includes the average share of total machine CPU capacity.
- Average and peak summed resident memory (RSS) across the browser process family, in MiB.

Each measured value is the median across the selected number of runs. Chromium and Firefox use fresh headless profiles; Micro runs in its native window with isolated browser data. The speed workload is served from localhost and does not download external pages or assets. Browser RSS includes shared pages once per process, so it can overstate physical memory compared with proportional set size. Headless results are useful for repeatable comparisons on this machine, not for ranking real world browsing, extensions, or battery life. Micro's native-window result is not directly comparable to the headless browser results.

Add another browser by adding its executable names and launch family to `BROWSERS` in `run.py`. The runner intentionally does not install browsers or fetch benchmarks from the internet.

## Windows profile isolation

Run `pnpm build`, then `python benchmark/profiles.py` with Python 3.11 or newer.
The test builds a temporary debug app, uses loopback port 17843, and switches
between two disposable profiles. It checks tabs, notes, local storage and cookies
after switching back. It reports the median of three samples across the Windows
process tree before and after creating 20 unused profiles. Working set includes
shared pages. Private bytes measure committed private memory. Compare repeated
runs on the same machine, since WebView2 can release caches between samples.

## Switching profiles in Windows

Run `pnpm build` and `python -B benchmark/profile_switch.py PATH_TO_BASELINE_FIXTURE`.
Build the baseline from the earlier revision with `profiles.build` and pass its
frontend build with `--baseline-dist PATH_TO_DIST`. Use
`--candidate PATH_TO_CANDIDATE_FIXTURE` to reuse an already built candidate.
Close other copies of the test executables first.
The runner uses distinct temporary data folders and the same loopback page for
both arms. It reports elapsed time from the switch request to page readiness
and peak and settled process-tree memory. It excludes the first visit to each
profile, samples roughly every 80 ms, and settles for three seconds per switch.
It checks browser-frame identity, cookie and local storage isolation, and notes.
