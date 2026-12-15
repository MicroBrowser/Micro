# 8. How would we build a small browser?

## First choose what “browser” means for the project

Building a complete web engine is a huge standards and security project. A small team can still build a browser **application** by reusing an existing engine and writing the surrounding product: windows, tabs, navigation controls, settings, history, downloads, and a safe bridge to native features.

```text
build yourself                    reuse from platform / project
tabs + address bar + settings     HTML / CSS / JavaScript engine
navigation policy                 network and rendering engine
window / state integration        operating-system webview
tests and product behavior        browser protocol standards
```

The boundary is a design choice. A “browser” does not have to implement HTML parsing or JavaScript execution from scratch; the application can host a system webview and still be the browser people use.

## A sensible build order

1. Create one native window and show one webview.
2. Add an address field and a deliberate URL-versus-search rule.
3. Add back, forward, reload, and loading/error feedback.
4. Add tab state and define what happens when a tab opens or closes.
5. Add settings and persistent data with explicit defaults.
6. Add safe handling for popups, external protocols, downloads, permissions, and web-to-native commands.
7. Add tests for navigation, resizing, keyboard use, themes, and failure cases.
8. Measure page speed and resource use with the browser mode and workload recorded.

Each step asks the next useful question. For example, tabs require a clear answer to “who owns the active page?” Resizing requires “who updates the page's content bounds?” A settings drawer asks “do embedded webviews need to be hidden while the app UI is on top?”

## How Mordo answers those questions

In this project, React owns visible app state: the list of tabs, selected tab, address field, and settings. A Tauri command crosses into Rust when a page should load. Rust creates or reuses a child webview, positions it below the 92-pixel tab and toolbar area, and reports navigation/title events back to the frontend.

```text
React toolbar ── invoke(load_page) ──> Rust / Tauri
    ▲                                      │
    │ tab-title / tab-navigated            ├── create or reuse child WebView
    └───────────────────────────────────────┤
                                           ▼
                                  system page engine
```

On this Linux machine, the native page engine is WebKitGTK. The exact engine is supplied by the operating system and can differ on another platform.

## A quick mental checklist

- Who owns the tab list and active navigation?
- Which component can see or change page content?
- Which messages cross from the web frontend into native code?
- What should happen when the page opens a popup, errors, or loses focus?
- How does the app keep its own UI responsive while a page is busy?
- What exact workload and mode will make “faster” measurable?

## Where this fits

We now have a build path and a concrete app to refer to. The last chapter gathers patterns that make browsers easier to reason about as they grow.

**Next question:** What design patterns keep browser parts from stepping on one another?

Further reading: [Tauri architecture](https://v2.tauri.app/concept/architecture/), [Tauri process model](https://v2.tauri.app/concept/process-model/), and [Tauri webview versions](https://v2.tauri.app/reference/webview-versions/).
