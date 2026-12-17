<div align="center">
  <img src="public/micro-logo.png" alt="Micro logo" width="84" />
  <h1>Micro</h1>
  <p><strong>A minimal desktop browser for Windows.</strong></p>
  <p>Fast, familiar browsing in a compact native app.</p>
</div>

<p align="center">
  <a href="https://github.com/MicroBrowser/Micro">Source</a>
  · Tauri 2 · React 19 · TypeScript · Rust
</p>

## Overview

Micro is a lightweight desktop browser built around practical browser chrome and native webviews. It keeps the everyday essentials close: tabs, address and search, navigation history, and a customizable new tab screen.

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

## Preview

The bundled wallpaper used by the new-tab screen:

![Micro bundled new-tab wallpaper](public/new-tab-background.png)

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
  App.tsx                 Browser shell, tab state, navigation, and preferences
  components/
    Tabs.tsx              Horizontal tabs and tab interactions
    Screen.tsx            New-tab wallpaper
    Settings.tsx          Settings panel
    Icons.tsx             Shared interface icons
src-tauri/
  src/lib.rs              Native webview and browser commands
  tauri.conf.json         Desktop app configuration
public/
  micro-logo.png          App logo and favicon
  new-tab-background.png  Bundled wallpaper
benchmark/                Local browser performance comparison
```

## Benchmark

Run the local benchmark with:

```bash
python3 benchmark/run.py
```

See the [benchmark instructions](benchmark/README.md) and [latest results](benchmark/results/latest.md). Results describe the machine and test conditions; they are not a general browser ranking.

## Project

Micro is maintained by [MicroBrowser](https://github.com/MicroBrowser). Contributions and focused bug reports are welcome.
