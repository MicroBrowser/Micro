# Browser engine

## Tabs and native views

- Trace tab transitions through `tabs.rs` and `state.rs`. Check the active tab, split partner and emitted snapshot after closing or moving a tab.
- Check native visibility and bounds in `webviews.rs` and `layout.rs`. Verify both panes after switching focus, swapping positions and resizing.
- For changes to `sleep.rs`, check media and unsaved input protections. Verify Back and Forward after waking a tab and after restoring a session.

## Profiles and events

- Keep profile data, cached icons and pending writes scoped to the correct profile. Test switching away and back with disposable profiles. Keep private tabs out of saved sessions and exports.
- Keep native view labels internal. Coordinate changes to serialized commands and events with the [browser client](browser-client.md).
