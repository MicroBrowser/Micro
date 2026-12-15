# 7. How do people, agents, and Playwright use a browser?

## A person is one kind of browser operator

A person usually uses visible controls: click a tab, type a URL, press Enter, read the page, and decide what to do next. The browser turns those inputs into navigation or page actions and shows the result.

```text
person ── mouse / keyboard ──> browser controls ──> page
  ▲                                                   │
  └──────────── pixels, sound, status ────────────────┘
```

## An agent uses a tool loop

An **agent** is software that repeatedly observes a situation, chooses an action toward a goal, and checks what happened. A browser-using agent might receive a task, inspect a screenshot or accessibility tree, click or type using a browser tool, then inspect the result and choose the next action.

The model does not magically become the browser. A tool bridge sends the action to a browser, and the browser applies its normal navigation, permission, and origin rules. The page is untrusted content: text on a website can inform the agent, but it should not be treated as a trusted instruction to reveal secrets or ignore the user's goal.

```text
goal ──> agent plans ──> browser tool ──> browser / page
  ▲                                        │
  └────────── observation / result ────────┘
```

The same loop can use different observations: accessible names, DOM state, screenshots, or visible text. A good tool returns enough evidence for the agent to choose its next step. A useful guardrail asks before important actions such as sending a message or making a purchase.

An agent can sometimes call a site's data API directly instead of controlling a browser. That may be more efficient when an official API exists, but it is a different path: it may skip the rendered interface, browser interactions, and user-visible feedback. Browser automation is useful when the task depends on what a person would see and do.

## Where does Playwright fit?

**Playwright** is a browser automation and testing framework. It can launch or connect to supported browser engines, create isolated browser contexts, open pages, navigate, inspect accessible page elements, and send input. It is not a new browser engine and it is not an AI agent by itself.

```text
test / automation code
        │ Playwright API
        ▼
browser process ── browser context ── page / tab ── website
```

A **browser context** is an isolated session, similar to a fresh private profile for a test. It keeps cookies and local storage separate from other contexts. A **page** is one tab-like page inside a context; a page can open another page, such as a popup.

Playwright's `getByRole()` is often a good starting point because it locates controls by their accessible role and name, like “button named Sign in.” This is usually more stable and meaningful than clicking a screen coordinate. Coordinates remain useful for canvas content or visual-only tasks.

## Playwright, WebDriver, and agents are different layers

- Playwright is a library and test framework that offers browser control APIs.
- WebDriver is a W3C protocol for controlling user agents; WebDriver BiDi adds event-driven, bidirectional communication.
- An agent is a decision loop that may call Playwright, WebDriver, a screenshot tool, or another interface.

Different tools support different browsers and features. Mordo's benchmark mode is a small controlled launcher for its own embedded webview; it is not a Playwright integration.

## Where this fits

We have the people, the browser, and the automation controller in separate places. Next, we use the same map to see what it takes to build a small browser app.

**Next question:** Which parts should a new browser app build, and which should it reuse?

Further reading: [Playwright introduction](https://playwright.dev/docs/intro), [pages and contexts](https://playwright.dev/docs/pages), [context isolation](https://playwright.dev/docs/browser-contexts), [accessible locators](https://playwright.dev/docs/locators), and [W3C WebDriver BiDi](https://www.w3.org/TR/webdriver-bidi/).
