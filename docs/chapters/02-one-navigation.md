# 2. What happens after I type a web address?

## Start at the user's action

The person types into the address bar and presses Enter. The **browser app** first decides what the text means: it might be a URL, a search, or a local address. Then it asks the page-loading part of the browser to navigate the active tab.

```text
person types URL
      │
      ▼
browser UI parses it ──> navigation for this tab
                              │
                  check cache / resolve host
                              │
                  connect and send request
                              │
                  receive response bytes
                              ▼
                         page loader
```

## The network part

The browser may reuse a cached DNS answer or connection. Otherwise it resolves the host, establishes a connection, negotiates TLS for HTTPS, and sends an HTTP request. The response includes a status code, headers, and a body. A redirect can send the browser to another URL, so one navigation may involve several request steps.

This is not a fixed checklist that always runs from scratch. Caches, service workers, proxies, connection reuse, redirects, and HTTP versions can change the path.

## The response creates more work

The first response is often HTML. While reading it, the browser may discover a stylesheet, script, image, or font and request those too. Some resources can be loaded in parallel. JavaScript can also request data after the first render.

```text
HTML response ──> parser ──> discover CSS / JS / images
                                  │
                    more requests and responses
                                  │
                                  ▼
                         page becomes usable
```

## “Loaded” can mean different things

- **Response received:** some bytes arrived.
- **DOM ready:** the browser parsed the document structure.
- **Load event:** the document and its load-blocking resources finished.
- **First paint / first contentful paint:** something visible was drawn.
- **Interactive:** the page responds well to input. This is a user experience, not one universal moment.

Benchmarks must say which moment they measure. In the Mordo project benchmark, “page ready” is when the test script starts; “page load” is the browser's load event.

## Where this fits

We now have a response and a set of page resources. Next we zoom in on how the browser turns those resources into layout, pixels, and interaction.

**Next question:** How does HTML become something we can see and click?

Further reading: [MDN: How browsers load websites](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_browsers_load_websites) and [MDN: How browsers work](https://developer.mozilla.org/en-US/docs/Web/Performance/Guides/How_browsers_work).
