<p align="center">
  <img src="assets/banner.png" alt="Mordo, a minimal desktop browser" width="100%" />
</p>

# Mordo

A minimal desktop browser built with Tauri, React, TypeScript, and Tailwind CSS.

## Features

- Tab bar at the top with new tab, switch, and close actions
- Address bar with URL normalization and reload
- New tab screen with the Mordo logo
- Dark interface with SVG icons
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
    Screen.tsx         New tab page and page viewport
    Icons.tsx          Shared SVG icons
public/
  mordo-logo.png       App logo and favicon
src-tauri/
  tauri.conf.json      Tauri app configuration
  src/                 Rust entry point
```

## Notes

Pages are rendered in a sandboxed iframe. Some sites block embedding through `X-Frame-Options` or CSP headers. Full browsing support would require native Tauri child webviews.
