# Micro architecture

Micro uses an **OS webview engine** (WebView2/Windows WebView), not a from-scratch rendering engine. The two layers Micro owns are:

- **Browser core / engine** (`src-tauri/src/engine/`): native webview lifecycle, tab activation, bounds, navigation/title events, shortcut interception, and appearance plumbing.
- **Browser shell** (`src/shell/`): React chrome — tab strip, toolbar, settings, new-tab screen, keyboard UX.

`src/browser/` is the typed client between them. It is the only frontend layer that calls Tauri commands or listens for engine events.

## Design rule

The **shell expresses intent**; the **engine emits facts**.

Examples:

| Shell intent | Engine fact |
| --- | --- |
| navigate, new tab, activate, close, reorder, reload, back/forward | `browser-state` snapshot |
| page requests a new window | `tab-open-request` |
| set theme | webview background color applied |
| open settings | webviews hidden |

The engine owns the canonical tab store: ids, order, active tab, titles, and URLs. React renders `browser-state` snapshots and sends intent commands through `src/browser/`; it does not generate tab ids or mutate tab records locally.

The engine persists that tab session in the app data directory and restores its tabs, active selection, and optional two-tab split when Micro starts. Webview history stacks and shell preferences remain outside this session file.

## Why this split

The pattern matches larger open-source browsers at a much smaller scale:

| Browser | Engine/core | Shell/chrome | Lesson |
| --- | --- | --- | --- |
| Chromium | Content module and multi-process browser/renderer infrastructure | Chrome / minimal `content_shell` embedder | Stable core API, replaceable shell |
| Servo | `libservo` / engine components | `servoshell` | Small shell over a reusable engine |
| Ladybird | LibWeb/LibJS plus process-isolated WebContent/network/image helpers | Browser UI process | Strong process and responsibility boundaries |
| WebKit | WebCore/JavaScriptCore, UIProcess/WebContent split | Safari/Minibrowser/ports | Public API boundary between engine and UI |
| Tauri webview browsers | OS webview driven by native tab/controller logic | Tauri/React UI | Closest analogue to Micro |

Micro does not need Chromium-scale process isolation today. It does need the same discipline: a narrow contract, one owner per responsibility, and no shell knowledge of webview internals.

## Engine module map

```text
src-tauri/src/
  lib.rs                 Tauri setup + command registration only
  engine/
    constants.rs         Chrome height and internal host
    layout.rs            Bounds calculation and single/split webview sizing
    payloads.rs          Serde payload structs for events
    state.rs             Canonical tabs/split state, persistence, and snapshots
    tabs.rs              Tab and split commands, active selection
    url.rs               URL-to-title derivation
    webviews.rs          Create/navigate/activate/reload/history
```

Shortcut navigation uses `micro.internal` as the internal host. It never appears in UI code.

## Frontend map

```text
src/
  shell/
    App.tsx              Toolbar and page surface composition
    useBrowser.ts        Shell state + engine event translation
    settings.ts          Preference persistence
    components/          Tabs, icons, new-tab screen, settings panel
  browser/
    api.ts               Tauri command wrappers
    events.ts            Tauri event listeners
    types.ts             Shared tab/settings/event types
    url.ts               URL resolution helpers
```

## Agent workflow

`AGENTS.md` is the shared contract for humans and agents. Project OpenCode agents are in `.opencode/agents/`:

- `browser-engine`: scoped to Rust/Tauri core
- `shell-ui`: scoped to React shell and browser client
- `micro-reviewer`: read-only boundary/regression review

This is a lightweight version of the pstack/poteto pattern: a clear primary contract, narrow subagent scopes, and evidence before declaring done.
