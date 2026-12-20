<div align="center">
  <img src="public/micro-logo.png" alt="Micro logo" width="112" />
  <h1>Micro</h1>
  <p>A desktop browser for Windows with vertical tabs, spaces and split view.</p>
  <p><a href="#try-split-view">Try split view</a> · <a href="#run-locally">Run locally</a> · <a href="docs/ARCHITECTURE.md">Architecture</a> · <a href="LICENSE">MPL-2.0</a></p>
</div>

Micro uses WebView2 to render pages. A React interface and a Rust core manage the tabs, windows and browser controls through Tauri.

## Try split view

1. Open two pages. Hold **Ctrl** and click the other tab to select both.
2. Right-click either selected tab and choose **Arrange split view → Add tabs to split view**.
3. Click a pane to focus it. The address bar and navigation controls follow that pane.

Use **Arrange split view** again to stack the pages, swap positions or unsplit them. Dragging a split pair moves both tabs together.

## Organize your tabs

- **Layouts** — Right-click a tab to toggle **Use vertical tabs**. Hide the sidebar to give the page more room, then move the pointer to the left edge to reveal it.
- **Groups** — Select tabs and choose **Add tabs to group…** from the context menu. Use the group’s three-dot menu to rename it, change its color or ungroup the tabs without closing them.
- **Spaces** — Keep separate sets of tabs for different projects. Bookmarks are shared across spaces. Deleting a space closes its tabs after confirmation.
- **Tab sleep** — Choose when inactive tabs release memory and list sites that should stay awake under **Settings → Performance**.

## Ads and trackers

On Windows, Micro checks requests against a built-in list of advertising and tracking domains. You can switch either category off or add exceptions under **Settings → Ads & trackers**. Ads served directly by a site can still appear.

The new tab shows **requests blocked today** across all spaces. A single ad can trigger several requests. The count resets at local midnight and survives normal restarts. Micro saves only the date and total for this counter. It batches changes for up to a minute and saves pending changes when the window closes.

## Make it yours

Choose a light, dark or system theme, set the default zoom, and customize the greeting, clock, wallpaper and edge texture. Search settings let you choose a default engine and add site shortcuts. Use **Settings → Privacy** to clear browsing data or remove data for one site.

| Action | Default shortcut |
| --- | --- |
| Focus the address bar | `Ctrl+L` |
| Split with the previous tab or unsplit | `Ctrl+Shift+S` |
| Swap panes | `Ctrl+Shift+X` |
| Reload without cache | `Ctrl+Shift+R` |
| Toggle a bookmark | `Ctrl+D` |
| Open downloads | `Ctrl+J` |
| Open settings | `Ctrl+,` |

Reassign these under **Settings → Shortcuts**.

## Run locally

Install Node.js, pnpm, stable Rust and the [Tauri prerequisites for Windows](https://tauri.app/start/prerequisites/). CI uses Node.js 24 and pnpm 12.29.0.

```powershell
pnpm install --frozen-lockfile
pnpm tauri dev
```

Run `pnpm tauri build` to build the desktop application.

### Checks

```powershell
pnpm test
pnpm build
cargo check --locked --manifest-path src-tauri/Cargo.toml
cargo test --locked --manifest-path src-tauri/Cargo.toml --lib
```

See the [test guide](tests/README.md) for coverage and the [benchmark guide](benchmark/README.md) for Windows and Linux runs. [Published results](benchmark/results/latest.md) describe the machine and workload used for that run.

### Project layout

| Directory | Responsibility |
| --- | --- |
| [src/shell](src/shell) | Tabs, address bar, settings and new tab |
| [src/browser](src/browser) | Typed commands and events between the interface and engine |
| [src-tauri/src/engine](src-tauri/src/engine) | Tab state, native webviews, navigation and request filtering |

Micro is maintained by [MicroBrowser](https://github.com/MicroBrowser). Contributions and focused bug reports are welcome.

## License

Micro source code is licensed under the [Mozilla Public License 2.0](LICENSE). Third-party dependencies and assets retain their own licenses.

The default new-tab [landscape](https://images.unsplash.com/photo-1470770841072-f978cf4d019e) is bundled under the [Unsplash License](https://unsplash.com/license).
