# 4. What pieces make up a browser, and why are some separated?

## The browser is a team of parts

“Browser” can mean the whole application, or just the page-rendering program inside it. To keep the picture clear, call the whole user-facing program the **browser app** and the page renderer the **browser engine** or **webview engine**.

```text
browser app
  ├─ browser UI: window, tabs, address bar, history
  ├─ navigation + network: request pages and resources
  ├─ storage: cookies, cache, permissions, site data
  ├─ webview / renderer: parse and run one page
  └─ drawing: turn page changes into visible frames
```

These are jobs, not a universal process diagram. One browser may split jobs across processes; another may combine some of them. Chrome's architecture is a useful example, not a standard every browser must copy.

Names often describe families of engines: Chromium-based desktop browsers commonly use Blink, Firefox uses Gecko, and Safari uses WebKit. This does not mean the browser app and engine are interchangeable. Two apps can share an engine and still have different tabs, privacy controls, extensions, and UI.

## Why separate work?

Suppose one page crashes. If page work is isolated from the browser controls, the tabs and address bar may stay alive. Separation can also limit what page code can reach, and it lets the browser coordinate work among processes. The tradeoff is extra memory and the need to pass messages across boundaries.

In a multi-process browser, the browser process generally owns privileged app state, while renderer processes handle web content with restricted access. Chromium documents its own browser, renderer, and compositor/Viz roles; site isolation is part of that implementation. Other engines make different choices.

```text
browser process ── IPC ── renderer A ── page A
       │
       ├────────── IPC ── renderer B ── page B
       │
       └────────── IPC ── network / storage / drawing services
```

**IPC** means inter-process communication: structured messages passed between separately running programs. It is the bridge that lets isolated parts cooperate.

## A short safety picture

Web pages are not automatically trusted just because they look familiar. Browsers use several defenses, including origins, permission prompts, restricted renderer access, and rules controlling which pages can read one another's data. No single defense solves every risk.

An **origin** is primarily the combination of a scheme, host, and port, such as `https://shop.example:443`. The same-origin policy limits how one origin can read data belonging to another. CORS is one server-controlled way to allow selected cross-origin reads; it is not a general “turn off web security” switch.

## Where this fits

We have named the outer controls and inner page work. Next we look at a common way to put those pieces together: a web shell hosting a webview.

**Next question:** If the web engine does the page work, what does the host application add?

Further reading: [Chrome's RenderingNG architecture](https://developer.chrome.com/docs/chromium/renderingng-architecture) and [Chrome's browser architecture overview](https://developer.chrome.com/blog/inside-browser-part1).
