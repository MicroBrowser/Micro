# Browser benchmarks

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
