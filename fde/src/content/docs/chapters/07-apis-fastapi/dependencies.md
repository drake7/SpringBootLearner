---
title: Dependency injection
description: Share setup, paging and access checks between endpoints.
sidebar: { order: 3 }
---

Several endpoints need the same database connection, the same paging rules and the same access check. **Dependency injection** lets an endpoint say what it needs, and FastAPI supplies it.

## A simple dependency

```python
from typing import Annotated
from fastapi import Depends, FastAPI, Header, HTTPException, Query

app = FastAPI()
DATA = {n: {"id": n} for n in range(1, 21)}

def get_store():
    return DATA

Store = Annotated[dict, Depends(get_store)]     # a reusable alias

@app.get("/orders/{order_id}")
def read(order_id: int, store: Store):
    return store[order_id]
```

`Depends(get_store)` means: before running the endpoint, call `get_store` and pass in the result. Note there are no brackets after `get_store`. You hand over the function, and FastAPI calls it.

## A dependency with parameters

A dependency can read the request too. Here's paging, written once:

```python
def pagination(
    offset: Annotated[int, Query(ge=0)] = 0,
    limit: Annotated[int, Query(ge=1, le=100)] = 5,
):
    return {"offset": offset, "limit": limit}

Page = Annotated[dict, Depends(pagination)]

@app.get("/orders")
def list_orders(store: Store, page: Page):
    rows = list(store.values())
    start = page["offset"]
    return {"total": len(rows), "items": rows[start : start + page["limit"]]}
```

**Offset** is how many to skip and **limit** is how many to return. The slice ends at `offset + limit`.

:::note[Added: large tables]
A database still reads past every skipped row, so high offsets get slow, and rows can shift between pages. For big or busy tables, use a cursor instead: "give me 50 after ID 1234".
:::

## A dependency that says no

If a dependency raises, the endpoint never runs. That makes it the right place for access checks.

```python
def require_technician(x_technician_id: Annotated[str | None, Header()] = None):
    if not x_technician_id:
        raise HTTPException(401, "X-Technician-Id header is required")
    return x_technician_id

Technician = Annotated[str, Depends(require_technician)]

@app.delete("/orders/{order_id}", status_code=204)
def delete(order_id: int, store: Store, tech: Technician):
    if order_id not in store:
        raise HTTPException(404, "Not found")
    del store[order_id]
```

FastAPI converts `x_technician_id` to the header name `X-Technician-Id`, because headers use hyphens and Python names can't.

:::caution[This isn't authentication]
Anyone can type a header. Real systems send a signed token and verify it. The dependency pattern stays the same.
:::

## Swap it in tests

```python
from fastapi.testclient import TestClient
client = TestClient(app)

client.get("/orders?offset=5&limit=2").json()["items"]   # [{'id': 6}, {'id': 7}]
client.delete("/orders/1").status_code                   # 401
client.delete("/orders/1", headers={"X-Technician-Id": "T-17"}).status_code   # 204

app.dependency_overrides[get_store] = lambda: {1: {"id": "fake"}}
client.get("/orders/1").json()   # {'id': 'fake'}
```

No endpoint changed, and the test never touched a real database.

:::note[Added: setup and cleanup]
Use `yield` in a dependency to open something and always close it:

```py
def get_session():
    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()
```

**Coming from Spring:** `Depends` does the job of `@Autowired`, but each dependency is called per request by default and cached within that request.
:::

## Interview question

<details>
<summary>What problem does dependency injection solve?</summary>

Code asks for what it needs instead of building it. You can replace the database, clock or user in tests, and shared rules live in one place.

</details>
