# Micro agent guide

## Architecture contract

Micro has three layers. Keep their responsibilities separate:

1. **Shell — `src/shell/`**: React browser chrome (tabs, toolbar, settings, new-tab screen).
2. **Browser client — `src/browser/`**: the *only* place in the frontend that calls Tauri commands or listens for engine events.
3. **Engine — `src-tauri/src/engine/`**: Rust browser core (native webviews, tab lifecycle, bounds/layout, navigation events, shortcut interception). `src-tauri/src/lib.rs` only wires Tauri commands and app setup.

Rules:

- Shell components never call `invoke`/`listen` directly.
- Engine code never renders UI or reads shell state.
- `src/shell/useBrowser.ts` translates shell intent into `src/browser` calls and engine facts into React state.
- Keep the engine the source of truth for webview lifecycle; the shell currently owns the visible tab list until a later refactor makes tab state engine-owned.
- Don't reintroduce legacy `mordo` naming. Product and internal host names use `micro` (`micro.internal` for shortcut navigation).

## Verification

- Frontend: `pnpm build`
- Rust: `cargo check --manifest-path src-tauri/Cargo.toml`
- Manual smoke test: `pnpm tauri dev` — new tab, navigate, back/forward, reload, open link in new tab, reorder tabs, settings/theme/wallpaper, window controls.
- Performance-related changes: `python3 benchmark/run.py` (see `benchmark/README.md`).

Finish a task only after the relevant checks above pass. If a check can't run, say why and state what remains unverified.
