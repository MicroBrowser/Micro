# Latest browser benchmark

Run time: 2026-12-15 14:16:45 UTC<br>
Machine: 12th Gen Intel(R) Core(TM) i7-1255U · 12 logical CPUs · 7,610.00 MB RAM<br>
OS: Linux-7.0.0-44-generic-x86_64-with-glibc2.39

## Measured browsers

| Browser | Engine | Mode | Version | Page ready (ms) | Page load (ms) | JS ops/s | DOM nodes/s | CPU avg (% of one core) | CPU peak (% of one core) | RAM avg (MB) | RAM peak (MB) |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Google Chrome | Chromium | headless | Google Chrome 159.0.8154.58 | 280.70 | 467.80 | 134,378,499.00 | 33,693.00 | 47.44 | 398.88 | 1,145.44 | 1,197.09 |
| Mozilla Firefox | Gecko | headless | Mozilla Firefox 162.0 | 438.00 | 541.00 | 184,615,385.00 | 60,976.00 | 139.74 | 528.75 | 869.01 | 1,224.06 |
| Mordo | WebKitGTK | native window | Mordo 0.1.0 · WebKitGTK 2.52.6 | 69.00 | 320.00 | 70,175,439.00 | 31,250.00 | 58.14 | 251.63 | 529.38 | 593.32 |

## Browser availability

| Browser | Engine | Status |
| --- | --- | --- |
| Google Chrome | Chromium | installed; measured |
| Chromium | Chromium | not installed |
| Microsoft Edge | Chromium | not installed |
| Brave | Chromium | not installed |
| Vivaldi | Chromium | not installed |
| Opera | Chromium | not installed |
| Ungoogled Chromium | Chromium | not installed |
| Sidekick | Chromium | not installed |
| Arc | Chromium | not installed |
| Mozilla Firefox | Gecko | installed; measured |
| Firefox Developer Edition | Gecko | not installed |
| LibreWolf | Gecko | not installed |
| Waterfox | Gecko | not installed |
| Floorp | Gecko | not installed |
| Zen Browser | Gecko | not installed |
| Mullvad Browser | Gecko | not installed |
| Tor Browser | Gecko | not installed |
| Pale Moon | Goanna | not installed |
| Mordo | WebKitGTK | installed; measured |

## Reading these results

This is a local synthetic benchmark, not a general ranking of browser quality. All runs use the same local page and workload. Chrome and Firefox run headless; Mordo runs in a native Tauri window and loads the page in its child WebKitGTK webview. Page-ready time is measured when the page's benchmark script begins; page-load time is taken after the browser fires its load event. JavaScript and DOM throughput come from the page itself. CPU and RAM are sampled from the browser process family while it runs; CPU is reported as a percentage of one logical core, so 100% means one core was fully busy. Results are medians across the run count shown in the JSON file.

Only browsers installed on this machine are measured. A dash means no value was exposed by that browser or no supported browser was detected. Install more browsers and rerun the command to extend the measured set. Headless results do not represent GPU acceleration, extensions, open tabs, or normal browsing habits; the Mordo native-window result is not directly comparable to headless figures.
