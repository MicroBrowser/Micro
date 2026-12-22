# Browser client

## Commands

- Start with `api.ts` for typed command wrappers and `types.ts` for shared payloads. Check the public exports in `index.ts` before adding a new entry point.
- Match the registered Rust command name, argument keys, optional fields and return type. Update both sides together when the contract changes.
- Let the shell handle failures explicitly. A rejected command must not look like a successful state change.

## Events

- Add typed handlers in `events.ts`. Match the emitted event name and serialized payload, including tuple order and nullable values.
- Include each subscription in cleanup. Check that remounting the shell does not duplicate callbacks, including when registration finishes after unmount.
- Route tab snapshots through `src/shell/useBrowser.ts`. Keep the engine as the source of tab IDs, order, selection and navigation state.
