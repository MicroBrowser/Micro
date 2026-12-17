<div align="left">
  <img src="public/micro-logo.png" alt="Micro logo" width="52" />
  <h1>Micro</h1>
</div>

A minimal Windows-first desktop browser built with Tauri, React, TypeScript, and Tailwind CSS.

## Features

- Horizontal tabs with create, switch, close, drag-to-reorder, and middle-click close
- Address bar with URL detection, configurable search engines, and reload
- Native Tauri webviews for real page rendering, navigation history, and links opened in new tabs
- New-tab page with configurable solid-color or local-image wallpaper
- Settings for appearance, search, and tab behavior
- Light, dark, and system themes
- Custom browser chrome with native window actions

## Stack

- Tauri 2 and Rust
- React 19 and TypeScript
- Vite and Tailwind CSS v4

## Prerequisites

- Node.js and pnpm
- Rust toolchain
- [Tauri system prerequisites](https://tauri.app/start/prerequisites/)

## Development

```bash
pnpm install
pnpm tauri dev
```

## Build

```bash
pnpm tauri build
```

Frontend-only build:

```bash
pnpm build
```

## Project Structure

```text
src/
  App.tsx                 Browser shell, tab state, and address bar
  components/
    Tabs.tsx              Horizontal tab strip
    Screen.tsx            Customizable new-tab wallpaper
    Settings.tsx          Browser settings
    Icons.tsx             Shared SVG icons
public/
  micro-logo.png          App logo and favicon
  new-tab-background.png  Bundled wallpaper fallback
benchmark/                Local browser performance benchmark
src-tauri/                Native app configuration and Rust webviews
```

## Browser Benchmark

Run the local CPU, memory, and speed comparison with `python3 benchmark/run.py`. See the [benchmark guide](benchmark/README.md) and [latest results](benchmark/results/latest.md). Results are machine-specific and are not a general ranking of browser quality.

## Screenshots

Add a current Micro app screenshot here once a clean application capture is available.
