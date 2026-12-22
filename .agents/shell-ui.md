# Shell UI

- Render tab snapshots from `useBrowser.ts`. Keep temporary interaction state such as a draft address or an open menu in React. Send browser actions through the [browser client](browser-client.md).
- For a preference change, check defaults in `src/browser/types.ts`, loading in `src/shell/settings.ts` and the component that applies it. Test an existing profile with the new field missing.
- For visible copy, check `locale.ts` and `translations.ts`. Verify long labels, keyboard focus and accessible names for icon buttons.
- Check affected layouts with horizontal tabs, expanded and collapsed vertical tabs, narrow windows, and light and dark themes. Verify menus remain usable over a loaded page and both split panes.

Use `tests/shell.test.mjs` for rendered states. Verify focus, pointer interactions and native view overlap in the running app.
