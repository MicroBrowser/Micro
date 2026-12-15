# 9. What patterns help browser code stay understandable?

## Keep the big roles separate

The browser app, page engine, network, website, and automation tool have different jobs. Clear boundaries make bugs easier to place: a wrong tab title may be app state; a failed request may be network or server; a missing element may be page code or rendering; an agent's wrong click may be an observation or planning problem.

```text
human / agent
     │ intent and observation
     ▼
browser app ── navigation decision ──> webview engine
     ▲                                      │
     │ title / load / error events          ├── requests ──> network ──> server
     └───────────────────────────────────────┘
```

## Patterns that scale

### One owner for navigation state

Give one component clear responsibility for the active tab and its URL. Pass explicit actions such as “navigate tab 3” or “activate tab 3.” Avoid several UI components guessing which page is active.

### Report events; do not guess by polling

When the engine knows navigation started, the page title changed, or a request failed, send an event to the app. The app can update its state from that event. This makes the UI track real engine state rather than a timer's guess.

### Name each boundary

Treat browser UI, app backend, webview, renderer process, and web server as different boundaries. Validate values when crossing them: check URLs, labels, permissions, and event payloads.

### Keep native privileges narrow

Only expose the native commands a page or frontend actually needs. Treat page content as untrusted. Separate external website access from local application assets where the framework allows it.

### Measure the conditions, not just the winner

Record browser version, engine, OS, page, test workload, repeats, memory definition, and whether the run was headless or in a visible window. Keep synthetic results separate from real-site experience.

### Give agents evidence they can act on

Return accessible names, state, and clear outcomes for browser actions. Prefer a role and name over fragile screen coordinates when possible. Require confirmation for consequential actions. Preserve a trace so failures can be explained.

## A zoom lens for debugging

Start wide, then narrow one step at a time:

```text
“The page didn't open.”
   ├─ did the app accept the address?
   ├─ did the webview navigate?
   ├─ did the network request succeed?
   ├─ did the server return useful content?
   └─ did the engine render it, and could the user see it?
```

At every smaller question, keep the parent question visible. That is how the details remain connected to the product behavior they explain.

## Next steps

Use the [glossary](../glossary.md) when a term is unfamiliar. Follow the links in [sources](../sources.md) for primary documentation, then return here and redraw the diagram in your own words.
