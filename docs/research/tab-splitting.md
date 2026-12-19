# Browser split view research

## Findings from browser projects

- **Firefox** treats split view as two existing tabs shown together, while keeping them ordinary tabs in the tab bar. Users can create a pair from a selected tab or from two tabs, choose the second pane from existing tabs, resize the divider, reverse or separate the pair, and closing either tab dissolves the pair. Session restore keeps split views. Search/find applies to the active pane. [Mozilla Split View help](https://support.mozilla.org/en-US/kb/split-view-firefox)
- **Zen Browser** supports up to four tabs in a split layout. Its UI uses explicit drop targets, a drag handle, and an unsplit control; keyboard shortcuts switch horizontal, vertical, and grid layouts. [Zen Split View manual](https://docs.zen-browser.app/user-manual/split-view)
- **Floorp** builds on Firefox’s split view and documents up to four panes, drag-and-drop drop zones, and switching layouts. Its release notes show the UI evolving around explicit pane targets and controls. [Floorp Split View guide](https://docs.floorp.app/docs/features/split-view/?persistLocale=false), [Floorp release notes](https://floorp.app/en/blog/)
- **Chromium** has split-view state and UI implementation in its public source, including drag-and-drop state and browser preferences. It provides implementation evidence for modeling split view as browser window state layered over ordinary tabs. [Chromium source search](https://github.com/chromium/chromium/search?q=split_view&type=code)
- **Vivaldi** is proprietary, so it is a product comparison rather than an open-source implementation. Its tiling UI uses multi-select, tab menus, drag and drop, shortcuts, and several layouts with resize and untile controls. [Vivaldi Tab Tiling help](https://help.vivaldi.com/desktop/tabs/tab-tiling/)

## Design implications for Micro

Micro’s renderer is the platform webview, so panes should be implemented by changing native webview bounds, not by embedding page content in React. Keep each tab as one engine-owned webview and add a small engine-owned split state that references two distinct tab IDs. The shell should issue commands such as `split_tabs`, `unsplit_tabs`, and `set_split_ratio`, then render snapshots and a draggable divider.

Start with a single vertical pair, a default 50/50 ratio, and an explicit split/unsplit control. Let users choose an already-open tab for the second pane. Retain the ordinary tab strip, title and URL per tab, and route address-bar/navigation commands to the focused pane. Closing either participant should dissolve the pair; selecting an unrelated tab should leave split mode. Persist the pair, ratio, and active pane with the canonical browser session so restoration stays predictable.

Avoid promising arbitrary grids before the engine supports a layout tree. A pair is a deeper, testable module with fewer states and is a practical fit for Micro’s current one-webview-per-tab engine. The resize handler should compute both panes from one content rectangle and maintain a minimum useful width for each.

## Skills reviewed

The workflow skills in [Matt Pocock’s skills repository](https://github.com/mattpocock/skills) reviewed for this work were `research` (primary-source research saved in this file), `codebase-design` (keep the split state and native bounds behind the engine seam), `tdd` (exercise behavior through agreed interfaces), and `implement` (implementation workflow). The task applies the research and design guidance and keeps the frontend limited to browser-client commands. No tests were added because the TDD skill calls for agreeing on a test seam before writing them; the existing project build and Rust checks were used for verification.
