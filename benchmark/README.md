# Browser benchmarks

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
