---
title: REST basics
description: Resources, methods and where each piece of data goes.
sidebar: { order: 1 }
---

A technician records repairs on an iPad. A manager wants to see them on a dashboard. The two systems need an agreed way to talk. That's an API.

**REST** is a set of conventions for designing HTTP APIs. An API that follows them is called RESTful. Two of them cover most daily work.

## 1. A URL names a thing

Use nouns, not verbs. The method already says what to do.

| Avoid | Prefer |
| --- | --- |
| `GET /getWorkOrder?id=5` | `GET /work-orders/5` |
| `POST /createWorkOrder` | `POST /work-orders` |
| `POST /deleteWorkOrder/5` | `DELETE /work-orders/5` |

## 2. The method says what to do

| Method | Meaning | Typical success code |
| --- | --- | --- |
| GET | Read | 200 |
| POST | Create | 201 |
| PUT | Replace all of it | 200 |
| PATCH | Change some fields | 200 |
| DELETE | Remove | 204, with no body |

The same URL with a different method is a different operation. A URL plus a method is an **endpoint**.

## Where to put data

```text
PATCH /work-orders/5?notify=true
X-Technician-Id: T-17

{"status": "closed"}
```

| Place | Use it for | Here |
| --- | --- | --- |
| **Path** | Which thing | `5` |
| **Query** | Filtering, sorting, paging, options | `notify=true` |
| **Header** | Information about the request: identity, format | `X-Technician-Id` |
| **Body** | The data itself | `{"status": "closed"}` |

Shopping filters are query parameters: `/products?category=plants&max_price=500&sort=price`.

:::caution[Keep secrets out of URLs]
URLs end up in logs and browser history. Put tokens in a header.
:::

## Interview questions

<details>
<summary>What is the difference between PUT and PATCH?</summary>

PUT sends the complete new version, so a field you leave out is cleared. PATCH sends only the changes.

</details>

<details>
<summary>What is the difference between 401 and 403?</summary>

401 means the server doesn't know who you are. 403 means it knows, and you're not allowed.

</details>
