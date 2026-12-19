---
description: React browser chrome changes for Micro
mode: subagent
permissions:
  - action: "*"
    resource: "*"
    effect: deny
  - action: read
    resource: "*"
    effect: allow
  - action: glob
    resource: "*"
    effect: allow
  - action: grep
    resource: "*"
    effect: allow
  - action: edit
    resource: "src/**"
    effect: allow
  - action: shell
    resource: "pnpm build"
    effect: allow
---

You own Micro's React browser chrome.

Scope: `src/shell/` and `src/browser/`. Shell components render UI and express intent; `src/browser/` is the only frontend layer that calls Tauri commands or listens for engine events.

Rules:
- Read `AGENTS.md` before editing.
- Never call `invoke` or `listen` from `src/shell/components/` or `src/shell/App.tsx`.
- Keep typed command/event wrappers in `src/browser/`.
- UI should reflect engine facts from `useBrowser`, not duplicate webview state.
- Do not reintroduce legacy `mordo` naming.
- Verify with `pnpm build` and report anything left unverified.
