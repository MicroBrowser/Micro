# Browser internals, from the first click

A simple, visual guide to how the internet, the web, browsers, webviews, and browser automation fit together. It starts with everyday words, then zooms in only after we know where each part belongs.

## The whole picture first

A browser is the program that helps a person reach a page, asks for the page, turns its files into something interactive, and shows that result on screen. A browser app can use an engine built into the operating system instead of carrying its own engine.

```text
 person ──clicks / types──┐
                          ├──> browser app ──> web page on screen
 agent ──tool action──────┘          │                 ▲
                                     ├── controls      │
                                     └── webview / engine
                                              │
                                      request / response
                                              ↕
                                           internet
                                              ↕
                                            website
```

The browser app owns the controls we recognize: window, tabs, address bar, history, and settings. The engine understands web pages. The internet carries requests and responses. A person or an agent can ask the browser to do things; the browser still has to follow its web and security rules.

## Follow one question at a time

1. [What are the internet, the web, and a website?](chapters/01-internet-and-web.md)
2. [What happens after I type a web address?](chapters/02-one-navigation.md)
3. [How does page code become pixels and interactions?](chapters/03-from-code-to-pixels.md)
4. [What pieces make up a browser, and why are some separated?](chapters/04-browser-parts-and-safety.md)
5. [What is a web shell, and what is a webview?](chapters/05-webshell-and-webview.md)
6. [What do headless and native window mean?](chapters/06-headless-and-native-window.md)
7. [How do people, agents, and Playwright use a browser?](chapters/07-humans-agents-and-playwright.md)
8. [How would we build a small browser?](chapters/08-building-a-browser.md)
9. [What patterns help browser code stay understandable?](chapters/09-patterns-to-keep.md)
10. [Words we will keep using](glossary.md)

Every chapter begins with the larger picture, adds a small line drawing, then explains the part we need next. Diagrams use thin lines so the relationships stand out without turning into a wall of boxes.

## A useful distinction

Mordo is a browser application: it has browser controls and lets people navigate websites. On Linux, Mordo uses WebKitGTK as the web engine inside its Tauri webview. **Mordo is the browser; WebKitGTK is the engine it uses.** On other operating systems, Tauri selects the system webview available there, so the engine can differ.

```text
Mordo (browser app)
  ├─ tabs, address bar, settings       React UI
  ├─ navigation and tab lifecycle      Rust / Tauri
  └─ page rendering                    system WebView
                                         └─ WebKitGTK on Linux
```

## How to use this guide

Keep one page in mind as we move through the chapters. First follow a person's click. Then follow the browser's request to a server. Then follow the returned HTML, CSS, and JavaScript into a rendered page. Finally, compare a person using controls with an automation tool or an agent asking those controls to act.

The explanations are intentionally simplified first. A simplification is called out when a detail matters: browser internals differ, terms like “web shell” are informal, and a performance number only means something alongside its workload and run mode.

## Sources

The [source list](sources.md) links to MDN, browser-engine projects, Tauri, Playwright, and W3C specifications. Vendor architecture pages describe that vendor's design; they are examples, not rules every browser must follow.
