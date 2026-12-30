---
title: Versioning, CORS and routers
description: What an API needs once other people depend on it.
sidebar: { order: 4 }
---

## Versioning

Team A uses `{"price": 499}`. Team B needs a currency, so you want `{"price": {"amount": 499, "currency": "INR"}}`. Changing it in place breaks team A. Keep both.

```python
from fastapi import APIRouter, FastAPI

PRODUCT = {"id": 1, "name": "Pen", "price": 499, "currency": "INR"}

v1 = APIRouter(prefix="/v1", tags=["v1"])
v2 = APIRouter(prefix="/v2", tags=["v2"])

@v1.get("/products/{product_id}")
def product_v1(product_id: int):
    return {"id": 1, "name": "Pen", "price": PRODUCT["price"]}

@v2.get("/products/{product_id}")
def product_v2(product_id: int):
    return {"id": 1, "name": "Pen",
            "price": {"amount": PRODUCT["price"], "currency": PRODUCT["currency"]}}

app = FastAPI()
app.include_router(v1)
app.include_router(v2)
```

| Version in | Example | Trade-off |
| --- | --- | --- |
| URL | `/v2/products/1` | Easy to see, test and cache. The usual choice |
| Header | `X-API-Version: 2` | Clean URLs, but harder to notice and debug |

You don't need a new version for every change. Adding an optional field is safe. Removing or renaming a field, or changing its type, breaks clients.

## CORS

Your site runs at `http://localhost:3000` and your API at `http://localhost:8000`. The browser's console says the request was blocked by CORS.

An **origin** is scheme, host and port together. A different port is a different origin. By default, browsers don't let JavaScript from one origin read a response from another. **CORS** is how the API tells the browser which origins are allowed.

```python
from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type", "X-Technician-Id"],
)
```

**Middleware** is code that runs around every request.

For anything beyond a simple request, the browser first sends an `OPTIONS` **preflight** asking for permission.

:::caution[CORS doesn't protect your API]
The browser enforces it, to protect its user. `curl`, Postman and other servers ignore it, which is why a call can work in a terminal and fail in a page. You still need authentication.
:::

## Splitting the app

One file stops working after a few endpoints. Group by responsibility:

```text
app/
  __init__.py
  main.py            creates the app, adds middleware, includes routers
  schemas.py         Pydantic models
  dependencies.py    Depends functions
  store.py           data access
  routers/
    __init__.py
    work_orders.py
    technicians.py
```

```py
# app/routers/work_orders.py
from fastapi import APIRouter
from app.dependencies import Page, Store
from app.schemas import Order

router = APIRouter(prefix="/work-orders", tags=["work orders"])

@router.get("", response_model=list[Order])
def list_orders(store: Store, page: Page): ...
```

```py
# app/main.py
from fastapi import FastAPI
from app.routers import technicians, work_orders

app = FastAPI()
app.include_router(work_orders.router)
app.include_router(technicians.router)
```

Run it from the folder **above** `app`: `fastapi dev app/main.py`. An import error such as "No module named app" usually means you started from the wrong folder. `__init__.py` marks a folder as a package.

## Interview questions

<details>
<summary>An API call works in Postman but fails in the browser. Why?</summary>

Most likely CORS. Check the browser's network tab for a failed `OPTIONS` request, then check that the page's exact origin, method and headers are allowed.

</details>

<details>
<summary>How would you retire v1?</summary>

Announce a date, log who still calls it, and contact them. Send a `Deprecation` or `Sunset` header, then switch it off once traffic is gone.

</details>
