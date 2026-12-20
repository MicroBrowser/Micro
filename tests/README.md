# Testing Micro

Keep a regression case with each behavioral fix. Start with the smallest failing case and check that it passes after the change. Use synthetic addresses and a disposable profile for data removal checks.

## Automated checks

Run from the repository root with Node 24 or newer, pnpm and stable Rust.

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
cargo fmt --manifest-path src-tauri/Cargo.toml -- --check
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
```

Put deterministic state transitions beside their Rust module. Keep keyboard dispatch and ranking tests in this directory. The shell tests render the real React components through Vite without starting a browser.

## Native smoke checks

Run `pnpm tauri dev` on Windows. Repeat in horizontal, vertical and auto-hide layouts, with both light and dark themes.

1. Open two pages, reorder, navigate back and forward, and open a link in a new tab. Verify Ctrl+L selects the full address after clicking page content.
2. On a cacheable test page compare Ctrl+R and Ctrl+Shift+R in the server logs. The latter should request the cached subresource again.
3. Close a visited page and search for its title. Check arrow navigation, Enter and Escape. Clear history in a disposable profile and verify it no longer appears.
4. Split two tabs, swap them, and focus each side. Hover the sidebar and window controls. Confirm both panes stay clickable and maximization works.
5. Open Settings and verify its close button, theme previews, wallpaper and clock preferences. Confirm the browser sidebar stays hidden there.
6. Compare a third-party request to a listed ad domain before and after adding a site exception. Confirm ordinary page navigation still works.

For performance changes run `python3 benchmark/run.py` on a Linux host following the benchmark README.
