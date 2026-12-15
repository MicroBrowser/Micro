# Browser benchmarks

This folder contains an offline benchmark runner for comparing browsers installed on this Linux machine. It runs the same local navigation, JavaScript, and DOM workload in isolated headless browser profiles, then samples CPU time and RAM from each browser process family.

## Run

From the repository root:

```bash
python3 benchmark/run.py
```

The default is three cold runs for every supported browser found on `PATH`, plus the Mordo debug or release binary when it has been built. You can list the browser catalog and what is installed, choose a single browser, or change the repeat count:

```bash
python3 benchmark/run.py --list
python3 benchmark/run.py --browser firefox --runs 5
python3 benchmark/run.py --browser chrome --browser firefox --runs 5
python3 benchmark/run.py --browser mordo --runs 3
python3 benchmark/run.py --report-only
```

The runner needs Python 3 and Linux `/proc`; it uses no third-party Python packages. Supported browser families include Chromium based and Firefox based browsers. The catalog covers Chrome, Chromium, Edge, Brave, Vivaldi, Opera, Ungoogled Chromium, Sidekick, Arc, Firefox, Firefox Developer Edition, LibreWolf, Waterfox, Floorp, Zen, Mullvad, Tor, and Pale Moon. Mordo is included as a browser app: its benchmark mode loads the same test page in its native Tauri child webview, backed by WebKitGTK. Build Mordo first with `cargo build --manifest-path src-tauri/Cargo.toml` to include it. Browsers not installed on this machine are listed as unavailable in the report.

## Latest results

The most recent measurements are in [results/latest.md](results/latest.md), with the raw repeat data in [results/latest.json](results/latest.json). Rerunning the command refreshes both files.

## Metrics

- Page ready time from the start of navigation until the benchmark script begins.
- Page load time through the browser's load event.
- JavaScript arithmetic throughput in operations per second.
- DOM creation and layout throughput in nodes per second.
- Average and peak CPU use for the browser process family. CPU percentages are normalized to one logical core; 100% means one core was fully busy. The JSON also includes the average share of total machine CPU capacity.
- Average and peak summed resident memory (RSS) across the browser process family, in MiB.

Each measured value is the median across the selected number of runs. Chromium and Firefox use fresh headless profiles; Mordo runs in its native window with isolated XDG data/cache/config directories. The speed workload is served from localhost and does not download external pages or assets. Browser RSS includes shared pages once per process, so it can overstate physical memory compared with proportional set size. Headless results are useful for repeatable comparisons on this machine, not for ranking real world browsing, extensions, or battery life. Mordo's native-window result is not directly comparable to the headless browser results.

Add another browser by adding its executable names and launch family to `BROWSERS` in `run.py`. The runner intentionally does not install browsers or fetch benchmarks from the internet.
