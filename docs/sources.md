# Sources and further reading

These links prioritize standards groups and the projects that implement browsers or browser tools. Vendor architecture documents explain one implementation's design; do not assume every browser uses the same internal architecture.

## Start with the web

- [MDN: How the web works](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works) — clients, servers, DNS, packets, HTTP, and URLs.
- [MDN: Browsing the web](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Environment_setup/Browsing_the_web) — simple sequence from address to response and page.
- [MDN: HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP) — the request and response protocol.
- [MDN: How browsers load websites](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_browsers_load_websites) — page resources, rendering, and JavaScript.
- [MDN: How browsers work](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work) — navigation, parsing, and performance-oriented browser behavior.
- [MDN: JavaScript execution model](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model) — JavaScript's engine and host environment.

## Browser engines and architecture

- [MDN: Browser glossary](https://developer.mozilla.org/en-US/docs/Glossary/Browser) — browser as software that retrieves and displays web pages.
- [MDN: Rendering engine glossary](https://developer.mozilla.org/en-US/docs/Glossary/Engine/Rendering) — what a rendering engine does.
- [Chrome for Developers: Inside look at a modern web browser](https://developer.chrome.com/blog/inside-browser-part1) — browser process, renderer, and security boundaries in Chrome. This is an implementation example, not a universal blueprint.
- [Chrome for Developers: RenderingNG architecture](https://developer.chrome.com/docs/chromium/renderingng-architecture) — Chromium's rendering and compositing architecture.
- [WebKitGTK project](https://webkitgtk.org/) — WebKit integration on GTK/Linux, including its web process separation.
- [WebKitGTK WebView API](https://www.webkitgtk.org/reference/webkit2gtk/stable/class.WebView.html) — the embeddable `WebKitWebView` class.
- [WebKitGTK WebContext API](https://webkitgtk.org/reference/webkit2gtk/stable/class.WebContext.html) — shared context for webviews.

## Tauri and embedded webviews

- [Tauri architecture](https://v2.tauri.app/concept/architecture/) — how Tauri joins Rust, frontend web code, and system APIs.
- [Tauri process model](https://v2.tauri.app/concept/process-model/) — the core process and webview relationship.
- [Tauri webview versions](https://v2.tauri.app/reference/webview-versions/) — platform-specific webview providers and version behavior.
- [Tauri frontend configuration](https://v2.tauri.app/start/frontend/) — how frontend assets are hosted in the app's webview.

## Automation and agents

- [Playwright introduction](https://playwright.dev/docs/intro) — setup, supported browsers, and test runner basics.
- [Playwright pages](https://playwright.dev/docs/pages) — pages and popup behavior.
- [Playwright browser contexts](https://playwright.dev/docs/browser-contexts) — isolated sessions and test state.
- [Playwright locators](https://playwright.dev/docs/locators) — role- and label-based element location.
- [Playwright run modes](https://playwright.dev/docs/running-tests) — headless, headed, and test execution.
- [W3C WebDriver](https://www.w3.org/TR/webdriver/) — standard browser automation protocol.
- [W3C WebDriver BiDi](https://www.w3.org/TR/webdriver-bidi/) — bidirectional browser automation protocol. This is a working draft and may change.

Last organized: 2026-12-15. Software versions and living documentation change; check the linked project's current docs when implementing against a specific release.
