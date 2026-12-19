# Browser split view research

## Findings from browser projects

- **Firefox** treats split view as two existing tabs shown together, while keeping them ordinary tabs in the tab bar. Users can create a pair from two selected tabs with the tab context menu; the active pair’s menu offers reverse and separate actions, and clicking a pane makes it the active one. Firefox also resizes and restores the pair. [Mozilla Split View help](https://support.mozilla.org/en-US/kb/split-view-firefox)
- **Zen Browser** supports up to four tabs. Its FAQ documents Ctrl-click and Shift-click selection followed by right-clicking and choosing `Split X Tabs`; the split-view manual documents unsplitting and horizontal, vertical, and grid arrangements. [Zen FAQ](https://docs.zen-browser.app/faq), [Zen Split View manual](https://docs.zen-browser.app/user-manual/split-view)
- **Floorp** builds on Firefox’s split view and documents up to four panes, drag-and-drop drop zones, and switching layouts. Its release notes show the UI evolving around explicit pane targets and controls. [Floorp Split View guide](https://docs.floorp.app/docs/features/split-view/?persistLocale=false), [Floorp release notes](https://floorp.app/en/blog/)
- **Chromium** has split-view state and UI implementation in its public source, including drag-and-drop state and browser preferences. It provides implementation evidence for modeling split view as browser window state layered over ordinary tabs. [Chromium source search](https://github.com/chromium/chromium/search?q=split_view&type=code)
- **Vivaldi** is proprietary, so it is a product comparison rather than an open-source implementation. Its tab tiling UI uses Ctrl/Shift multi-select followed by a right-click `Tile` action, and offers several layouts with resize and untile controls. [Vivaldi Tab Tiling help](https://help.vivaldi.com/desktop/tabs/tab-tiling/)

## Design implications for Micro

Micro’s renderer is the platform webview, so panes should be implemented by changing native webview bounds, not by embedding page content in React. Keep each tab as one engine-owned webview and add engine-owned split state that references distinct tab IDs. The shell should use modifier-click range/multi-selection and a tab context menu, then issue commands such as `split_tabs`, `reverse_split`, `unsplit_tabs`, and `set_split_orientation`.

The reference interaction is stateful: before a split, offer `Add tabs to split view` for the two selected tabs; once split, offer unsplit, close-left/right, stacked layout, and swap positions. Keep the ordinary tab strip, title and URL per tab, and route address-bar/navigation commands to the pane the user most recently clicked. Persist the pair, orientation, ratio, and active pane with the canonical browser session. Closing either participant dissolves the pair.

Micro’s current implementation supports a pair and side-by-side or stacked layouts. Avoid promising four-way grids until the engine has a layout tree. The resize handler computes both panes from one content rectangle.

## Skills reviewed

The workflow skills in [Matt Pocock’s skills repository](https://github.com/mattpocock/skills) reviewed for this work were `research` (primary-source research saved in this file), `codebase-design` (keep the split state and native bounds behind the engine seam), `tdd` (exercise behavior through agreed interfaces), and `implement` (implementation workflow). The task applies the research and design guidance and keeps the frontend limited to browser-client commands. No tests were added because the TDD skill calls for agreeing on a test seam before writing them; the existing project build and Rust checks were used for verification.
