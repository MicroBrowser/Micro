# 6. What do headless and native window mean?

## They describe different things

**Headless** means the browser is being run without showing its normal visible window to a person. The browser still loads pages and runs code; a controller can inspect results through an automation interface.

A **native window** is a top-level window created through the operating system's window system. It can be visible, receive keyboard/mouse input, and be placed beside other desktop applications. A Tauri app normally has a native window hosting its frontend webview.

Neither phrase names an engine. Chromium can run headless or with a visible window. Firefox can run headless or with a visible window. Mordo normally uses a native window; its benchmark starts that window and loads a test page in the child WebKitGTK webview.

```text
                         visible UI? yes       visible UI? no
browser engine          native-window run      headless run
Chromium                 Chrome window          Chrome headless
Gecko                    Firefox window         Firefox headless
WebKitGTK                Mordo window           possible in other hosts
```

## Why do benchmarks label the mode?

Visible rendering can involve window composition, display refresh, GPU paths, and other desktop activity. Headless mode can skip or change some of that work. A headless run is handy for repeatable tests and automation, but its CPU, memory, and timing numbers are not automatically comparable to a native-window run.

The Mordo benchmark reports its mode beside each result. That label is part of the measurement, just like the browser version and workload.

## Headless does not mean “no browser”

The engine still parses and runs the page. The missing part is the ordinary visible browser window, not the browser's job of interpreting web content. Headless tooling often gives a controller a way to navigate, run scripts, inspect the DOM, and take screenshots.

## Where this fits

Now we can talk about the people and software that drive browsers, without mixing up the user, the automation library, the browser app, and the engine.

**Next question:** How does a person use the browser, and how does an agent control it?

Further reading: [Playwright's test runner](https://playwright.dev/docs/intro) and [Playwright test run modes](https://playwright.dev/docs/running-tests).
