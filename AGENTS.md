# Micro

## Task routing

Read only the matching guide. For command or event changes, use both client and engine. Skip role guides for documentation. Search by path and symbol first. Expand only as needed.

- React, CSS, settings, keyboard UI -> [Shell](.agents/shell-ui.md)
- Typed API, events, subscriptions -> [Client](.agents/browser-client.md)
- Native views, tabs, sessions, profiles -> [Engine](.agents/browser-engine.md)
- Read-only code review -> [Reviewer](.agents/micro-reviewer.md)

## Architecture contract

Only `src/browser/` calls Tauri or listens for engine events. `src/shell/useBrowser.ts` sends intent and maps `browser-state` snapshots to React state. `src-tauri/src/engine/` owns tab IDs, order, selection, titles and URLs. Keep UI and shell state out of Rust. Reserve `src-tauri/src/lib.rs` for wiring. Use `micro` and `micro.internal`, never `mordo`.

## Branches and writing

Use lowercase, kebab-case branch names with a purpose prefix such as `feat/tab-groups`, `fix/tab-focus`, `docs/setup`, `refactor/session-store`, `test/tab-restore` or `chore/tooling`. Use Conventional Commits, for example `fix: restore focus after closing a tab`.

Avoid em dashes and emoji in authored UI text, documentation, comments, commits and pull requests. Use plain wording and standard punctuation. Preserve user content and test fixtures that need those characters.

## Verification

Frontend changes require `pnpm test` and `pnpm build`. For Rust, run `cargo check` and `cargo test --locked --lib` in `src-tauri/`. For app flows, native integration or performance, use [targeted checks](.agents/verification.md). Add regression coverage where practical. Report blocked checks and what remains unverified.
