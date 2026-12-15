# 5. What is a web shell, and what is a webview?

## Start with an app that contains a page

A **webview** is a component an application uses to display and run web content. It gives the host app a surface for a page and APIs to load URLs, receive navigation events, or run supported scripts.

A **web shell** is an informal name for an application whose visible product is built around hosted web content. The phrase has other meanings in security, so this guide uses it only for “native app shell plus webview.” The shell owns the surrounding experience; the webview handles the page.

The browser controls around a page are also sometimes called **browser chrome**. That generic phrase means tabs, address bar, and menus; it is not the Google Chrome browser.

```text
web shell / host app
  ├─ native window and controls
  ├─ app state and navigation decisions
  └─ webview ──> engine ──> website content
```

The host may add a title bar, tabs, toolbar, settings, downloads, app permissions, and connections to native features. A webview alone usually does not provide a full browser experience such as a familiar address bar, multi-tab UI, or bookmarks.

## What is WebKitGTK?

**WebKit** is a family of web-rendering engine technology. **WebKitGTK** is the GTK/Linux port that lets desktop software embed WebKit through APIs such as `WebKitWebView`. Tauri uses the system webview on each platform: WebKit on Linux and macOS, and WebView2 on Windows. The precise runtime version depends on the system.

So these are different layers:

- **Mordo:** a browser application, with tabs and navigation UI.
- **Tauri:** the desktop application framework and native bridge.
- **WebKitGTK:** the Linux web engine and webview implementation Mordo uses here.
- **Website:** the remote content loaded inside the webview.

```text
Mordo controls ── Tauri / Rust ── WebKitGTK WebView ── website
      ▲                │                   │
      └──── events / navigation / sizing ──┘
```

## A webview is a boundary and an API

The webview presents web content inside the host window. The host can position or resize it, navigate to a URL, and respond when a page title or navigation changes. Communication from web code into native capabilities should be deliberately scoped; page JavaScript should not get unrestricted access to the host computer.

Mordo illustrates this split: React draws tabs and the address bar. JavaScript calls a Tauri command when navigation is requested. Rust creates or reuses a child webview, navigates it, and emits title/navigation events back to React.

## Where this fits

We know who provides the page surface. The next question is about how that surface is running: in a visible window, or without one?

**Next question:** Is “headless” a different engine from a native window?

Further reading: [WebKitGTK](https://webkitgtk.org/), [WebKitWebView API](https://www.webkitgtk.org/reference/webkit2gtk/stable/class.WebView.html), [Tauri architecture](https://v2.tauri.app/concept/architecture/), and [Tauri webview versions](https://v2.tauri.app/reference/webview-versions/).
