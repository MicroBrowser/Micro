<div align="center">
  <img src="public/micro-logo.png" alt="MicroBrowser logo" width="112" />
  <br />
  <h1>Micro</h1>
  <p><strong>A minimal desktop browser for Windows.</strong></p>
  <p>Fast, familiar browsing in a compact native app.</p>
</div>

## Overview

Micro is a lightweight Windows desktop browser built around practical browser chrome and native webviews. It keeps everyday essentials close: tabs, address and search, navigation history, and a customizable new-tab screen.

## Features

- Create, switch, close, and drag to reorder horizontal tabs
- Middle-click a tab to close it
- Enter a URL or search with the selected engine
- Render pages in native Tauri child webviews
- Navigate back and forward, reload pages, and open requested links in tabs
- Choose DuckDuckGo, Google, Bing, Brave Search, or Startpage
- Set Light, Dark, or System appearance
- Customize the new-tab background with a solid color or a local image
- Use custom window controls for minimize, maximize, and close

## Get Started

### Requirements

- Node.js and pnpm
- Rust toolchain
- Platform dependencies listed in the [Tauri prerequisites](https://tauri.app/start/prerequisites/)

### Run locally

```bash
pnpm install
pnpm tauri dev
```

### Build

```bash
pnpm tauri build
```

For a frontend-only type check and production build:

```bash
pnpm build
```

## Project Layout

```text
src/
  main.tsx
  shell/                  Browser chrome and shell-side state
  browser/                Typed Tauri engine client
src-tauri/
  src/lib.rs              App wiring and command registrations
  src/engine/             Browser core
public/
  micro-logo.png          App logo and favicon
  lake.jpg                Bundled wallpaper
benchmark/                Local browser performance comparison
```

Micro uses a React shell and a Rust core to manage native webviews and tab lifecycle. See [architecture](docs/ARCHITECTURE.md) for details.

## Benchmark

Run the local benchmark with:

```bash
python3 benchmark/run.py
```

See the [benchmark instructions](benchmark/README.md) and [latest results](benchmark/results/latest.md). Results describe the machine and test conditions; they are not a general browser ranking.

## Project

Micro is maintained by [MicroBrowser](https://github.com/MicroBrowser). Contributions and focused bug reports are welcome.

## License

Micro source code is licensed under the [Mozilla Public License 2.0](LICENSE). Third-party dependencies and assets retain their own licenses.

The default new-tab [landscape](https://images.unsplash.com/photo-1470770841072-f978cf4d019e) is bundled under the [Unsplash License](https://unsplash.com/license).
