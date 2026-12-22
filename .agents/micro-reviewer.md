# Read-only architecture and regression review

- Trace each changed action from the UI through the client to the engine and back. Check for direct Tauri calls outside the client, duplicate tab state, mismatched payloads and listeners left active after cleanup.
- For native views, check focus, bounds, visibility, navigation history and close behavior. Consider a background tab, a split pair and a sleeping tab.
- For persistence changes, check profile separation, private browsing, existing settings and failure during a write or restore.
- Compare the reported evidence with the [verification checklist](../AGENTS.md#verification). Distinguish a missing test from an observed regression.

Report findings in severity order. Include the file and line, trigger, user impact and a way to reproduce each issue. If there are no findings, say so and identify any unverified behavior.
