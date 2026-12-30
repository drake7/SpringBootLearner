---
title: Build an API with FastAPI
description: Paths, queries, request bodies and updates, with validation.
sidebar: { order: 2 }
---

FastAPI turns ordinary Python functions with type hints into an API. It checks incoming data and writes the documentation for you.

```bash
uv add "fastapi[standard]"
fastapi dev main.py
```

The server listens on `http://127.0.0.1:8000`. Open `/docs` for **Swagger UI**, where you can try each endpoint. It's generated from `/openapi.json`, a machine-readable description of your API.

`127.0.0.1` means "this machine only". To accept connections from elsewhere, run with `--host 0.0.0.0`.

## A small app

```python
from typing import Annotated, Literal
from fastapi import FastAPI, HTTPException, Path, Query, status
from pydantic import BaseModel, Field

app = FastAPI(title="Work orders")

ORDERS = {
    1: {"id": 1, "machine": "M-1", "issue": "Oil leak", "priority": "high", "status": "open"},
    2: {"id": 2, "machine": "M-2", "issue": "Loose belt", "priority": "low", "status": "closed"},
}

@app.get("/work-orders/{order_id}")
def read_order(order_id: Annotated[int, Path(gt=0)]):
    if order_id not in ORDERS:
        raise HTTPException(404, "Work order not found")
    return ORDERS[order_id]
```

The decorator connects a method and URL to the function. `{order_id}` is captured and passed in by name.

The hint `int` does real work. A request for `/work-orders/abc` gets a **422** response explaining the problem, and your function never runs. `Annotated[int, Path(gt=0)]` adds a rule: greater than 0.

:::caution[Order matters]
FastAPI tries routes from top to bottom. Define `/work-orders/latest` before `/work-orders/{order_id}`, or "latest" is treated as an ID.
:::

## Query parameters

A parameter that isn't in the path is read from the query string.

```python
@app.get("/work-orders")
def list_orders(
    status: Annotated[str | None, Query(min_length=3)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
):
    found = [o for o in ORDERS.values() if status is None or o["status"] == status]
    return found[:limit]
```

A default makes it optional. Always cap `limit`, or one caller can ask for everything.

## Request bodies

Describe the body with a **Pydantic** model.

```python
class OrderCreate(BaseModel):
    machine: str
    issue: str = Field(min_length=5, max_length=200)
    priority: Literal["low", "medium", "high"] = "medium"

class Order(OrderCreate):
    id: int
    status: str

@app.post("/work-orders", status_code=status.HTTP_201_CREATED, response_model=Order)
def create_order(order: OrderCreate):
    new_id = max(ORDERS) + 1
    ORDERS[new_id] = {"id": new_id, "status": "open", **order.model_dump()}
    return ORDERS[new_id]
```

`order` is an object, not a dictionary. `model_dump()` converts it.

`response_model` controls what goes **out**. Fields that aren't in it are dropped, which stops an internal note or a password hash from leaking.

## Partial updates

For PATCH, every field is optional. The trick is telling "not sent" from "sent".

```python
class OrderPatch(BaseModel):
    issue: str | None = Field(default=None, min_length=5)
    priority: Literal["low", "medium", "high"] | None = None
    status: Literal["open", "closed"] | None = None

@app.patch("/work-orders/{order_id}", response_model=Order)
def patch_order(order_id: int, patch: OrderPatch):
    if order_id not in ORDERS:
        raise HTTPException(404, "Work order not found")
    ORDERS[order_id].update(patch.model_dump(exclude_unset=True))
    return ORDERS[order_id]
```

Without `exclude_unset=True`, sending only `{"status": "closed"}` would overwrite `issue` and `priority` with `None`.

## Try it without a server

```python
from fastapi.testclient import TestClient
client = TestClient(app)

client.get("/work-orders/abc").status_code        # 422
client.get("/work-orders/99").status_code         # 404
client.post("/work-orders", json={"machine": "M-3", "issue": "Noisy fan"}).json()["priority"]   # 'medium'
client.patch("/work-orders/1", json={"status": "closed"}).json()["issue"]   # 'Oil leak'
```

## Interview questions

<details>
<summary>Should an endpoint be def or async def?</summary>

Use `async def` when everything inside is awaited. Use plain `def` when you call blocking libraries: FastAPI runs it in a thread pool so it doesn't stall other requests.

</details>

<details>
<summary>Why separate models for create, update and response?</summary>

They have different rules. The client can't choose an ID, an update can omit fields, and a response may hide some. One model for all three ends up too loose.

</details>
