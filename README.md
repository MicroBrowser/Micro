<p align="center"><img src="public/mordo-logo.png" alt="Mordo logo" width="48" align="middle" /> <span style="font-size: 2em; font-weight: 700; vertical-align: middle">Mordo</span></p>

A minimal desktop browser built with Tauri, React, TypeScript, and Tailwind CSS.

## Features

- Tab bar with new tab, switch, and close actions
- Address bar with URL normalization, configurable search engines, and reload
- Real page rendering through native Tauri child webviews
- Back and forward navigation, plus target blank links opening in new tabs
- New tab page with a starry mountain lake background
- Settings for theme, search engine, and tab behavior
- Light, dark, and system themes with SVG interface icons
- Native desktop window via Tauri

## Stack

- Tauri 2
- React 19
- TypeScript
- Vite
- Tailwind CSS v4

## Prerequisites

- Node.js and pnpm
- Rust toolchain
- Tauri system dependencies for your platform: https://tauri.app/start/prerequisites/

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
  App.tsx              Browser shell, tab state, and address bar
  components/
    Tabs.tsx           Top tab bar
    Screen.tsx         New tab background
    Settings.tsx       Search, theme, and tab behavior settings
    Icons.tsx          Shared SVG icons
public/
  mordo-logo.png          App logo and favicon
  new-tab-background.png  New tab wallpaper
benchmark/
  run.py                  Local browser CPU, RAM, and speed benchmark
  results/                Latest measured results in Markdown and JSON
docs/
  README.md               Beginner-first guide to browsers and the web
src-tauri/
  tauri.conf.json      Tauri app configuration
  src/                 Rust entry point
```

## Notes

Entering a non-URL query searches with the selected search engine. Pages load directly rather than through an iframe, so sites that block framing work normally.

## Benchmarks

Run the local browser CPU, RAM, and speed comparisons with `python3 benchmark/run.py`. See the [benchmark guide](benchmark/README.md) and [latest results](benchmark/results/latest.md).

## Browser learning guide

Start with the [question-led browser and web guide](docs/README.md). It follows one page from a person's click through the internet, rendering, webviews, and browser automation, with diagrams and a glossary.
