# 3. How does page code become pixels and interactions?

## The page is a recipe, not a screenshot

The browser reads HTML and builds a tree of page elements called the **DOM**. It reads CSS rules and works out which styles apply. JavaScript runs in a browser-provided environment where it can read or change the page, respond to events, and request data.

```text
HTML ──> DOM tree ───────────┐
CSS ───> style rules ────────┼──> layout ──> paint ──> composite ──> screen
JavaScript ──> changes/events┘         ▲          │
                                       └── may repeat after changes
```

## What are layout, paint, and compositing?

- **Style calculation** decides the final style for each element.
- **Layout** calculates sizes and positions: where the heading and image fit.
- **Paint** records how text, backgrounds, and borders should be drawn.
- **Compositing** combines visual layers into the frame shown on screen. A GPU may help, but not every task runs on the GPU.

These are useful stages to learn, not a promise that every engine has identical internal steps. Browsers can optimize, skip, or repeat work.

## Why JavaScript affects the picture

JavaScript uses the browser's host APIs. The language engine runs the code; the browser supplies things such as `document`, timers, network requests, and user events. If code changes the DOM or styles, the browser may need to recalculate style or layout and draw again.

The main page thread must also respond to input. Long tasks can make typing, clicking, or scrolling feel delayed. Browsers use more threads and processes for other work, but the JavaScript execution model for a page still has ordered **tasks** and **microtasks**. A click handler is a task; Promise callbacks are usually microtasks, which run at defined checkpoints before the browser moves on to other work.

```text
user input ──> event queue ──> JavaScript handler ──> page state changes
                                      │                       │
                                      └── blocks page work    └── new frame
```

## Where this fits

We can now tell why “downloaded quickly” and “felt fast” are different. The next chapter names the larger browser parts that coordinate network, rendering, storage, input, and safety.

**Next question:** Which part owns the address bar, and which part draws the website?

Further reading: [MDN: How browsers load websites](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_browsers_load_websites) and [MDN: JavaScript execution model](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Execution_model).
