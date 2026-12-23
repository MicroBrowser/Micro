# Shell UI

- Render tab snapshots from `useBrowser.ts`. Keep temporary interaction state such as a draft address or an open menu in React. Send browser actions through the [browser client](browser-client.md).
- For a preference change, check defaults in `src/browser/types.ts`, loading in `src/shell/settings.ts` and the component that applies it. Test an existing profile with the new field missing.
- For visible copy, check `locale.ts` and `translations.ts`. Verify long labels, keyboard focus and accessible names for icon buttons.
- Check the changed layouts at relevant widths and themes. Include horizontal and both vertical modes for shared tab styles. For menu changes, verify usability over a loaded page and both split panes.

Use `tests/shell.test.mjs` for rendered states. Verify focus, pointer interactions or native view overlap in the running app when those behaviors change.
