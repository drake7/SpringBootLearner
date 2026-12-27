---
title: URLs, HTTP and calling APIs
description: What happens when a program calls a URL, and how to do it in Python.
sidebar: { order: 1 }
---

A URL is an address. If it returns HTML for a person to look at, it's a website. If it returns data for a program, usually JSON, it's an API.

## Protocols

A protocol is an agreed way to communicate. Pick one by the job:

| Job | Protocol |
| --- | --- |
| Web pages and API data | HTTP, HTTPS |
| Live two-way messages, such as chat | WebSocket |
| Live video and calls | WebRTC |
| File transfer | SFTP |
| Sending and reading email | SMTP, IMAP |

## What happens when you open a URL

1. **DNS** turns the name into an IP address.
2. Your computer opens a connection to that address.
3. For HTTPS, both sides do a **TLS handshake**: the server proves who it is with a certificate, and they agree on encryption keys.
4. The request and response travel over that connection, encrypted.

Plain HTTP skips step 3, so anyone on the path can read or change the traffic. Use HTTPS everywhere, including small sites. Certificates are free.

| Version | Runs on | Main gain |
| --- | --- | --- |
| HTTP/1.1 | TCP | One request at a time per connection |
| HTTP/2 | TCP | Many requests share one connection |
| HTTP/3 | QUIC, over UDP | Fewer round trips to connect, and a lost packet doesn't stall everything |

:::caution[There is no http3:// address]
HTTP/3 always uses encryption, but you still write `https://`. The server advertises HTTP/3 in an `Alt-Svc` header, and the client switches if it can.
:::

## Calling an API

Most HTTP APIs use a **method** for the action:

| Method | Purpose |
| --- | --- |
| GET | Read |
| POST | Create |
| PUT | Replace the whole thing |
| PATCH | Change part of it |
| DELETE | Remove |

```py
import requests

r = requests.get(
    "https://dummyjson.com/products",
    params={"limit": 5, "skip": 10},   # becomes ?limit=5&skip=10
    timeout=10,
)
r.raise_for_status()      # raises for 4xx and 5xx
data = r.json()           # JSON to dict

requests.post("https://dummyjson.com/products/add", json={"title": "Pen"}, timeout=10)
```

`json=` encodes the body and sets the `Content-Type` header for you.

:::caution[Always set a timeout]
`requests` waits forever by default. One slow server can then hang your whole program.
:::

| Status | Meaning | Usual response |
| --- | --- | --- |
| 2xx | Success | Carry on |
| 400, 422 | Your request is wrong | Fix it. Don't retry |
| 401, 403 | Not signed in, or not allowed | Check the credentials |
| 404 | Not found | Check the URL or ID |
| 429 | Too many requests | Wait, then retry |
| 5xx | Server problem | Retry with a growing delay |

## Interview questions

<details>
<summary>What does HTTPS protect, and what doesn't it?</summary>

It keeps the content private and unchanged in transit, and proves the server's identity. It doesn't make the server trustworthy, and an observer can still see which host you connected to.

</details>

<details>
<summary>Which methods are safe to retry?</summary>

GET, PUT and DELETE are idempotent: repeating one leaves the same end state. POST isn't, so a retry may create a duplicate. Use an idempotency key if the API supports one.

</details>
