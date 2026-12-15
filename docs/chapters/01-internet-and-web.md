# 1. What are the internet, the web, and a website?

## The simple answer

The **internet** is the connected system that carries information between computers. The **web** is one service that uses that system: it lets browsers ask for linked pages and other resources. A **website** is a collection of pages and files made available by a server.

Think of the internet as roads and the web as one kind of delivery using those roads. Email and online games also use the internet, but they are not the web.

```text
your device ── internet connection ── network of networks ── server
     │                                                         │
   browser ─────────────── web request / answer ───────────────┘
```

## The next question: how does a browser find the right server?

People type names such as `example.com`. Computers send data to network addresses. **DNS** is a distributed lookup system that helps find address records for a name. The answer may be cached, and a large site can have many possible servers, so DNS is not always a single permanent name-to-number lookup.

After that, the browser and server need a way to communicate. **HTTP** defines the request and response messages used by the web. For an HTTPS address, TLS helps authenticate the server and protect the connection. Modern HTTP may run over TCP or QUIC; the browser does not always use exactly the same transport path.

```text
name in URL ── DNS lookup (often cached) ──> server address
browser ── HTTP request over a secure connection ──> server
browser <── status, headers, and response bytes ───── server
```

## What is inside a response?

A response can contain HTML, CSS, JavaScript, images, fonts, video, or data. HTML describes structure, CSS describes presentation, and JavaScript can add behavior. The first HTML response can point to more files, causing more requests.

The server does not usually send a finished picture of the whole website. It sends resources; the browser interprets them and builds the visible page.

## Where this fits

This chapter ends at “the browser received bytes.” Next we follow one address from the user's Enter key through navigation, network work, and page loading.

**Next question:** What does the browser do with a URL before and after the network request?

Further reading: [MDN: How the web works](https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Web_standards/How_the_web_works) and [MDN: HTTP](https://developer.mozilla.org/en-US/docs/Web/HTTP).
