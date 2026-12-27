---
title: The N+1 problem and DataLoader
description: Why a small query can cause hundreds of database calls.
sidebar: { order: 3 }
---

Three orders, two items each. The client asks for each item's product. Watch what the server does:

```text
SELECT * FROM orders                     1 call
SELECT * FROM products WHERE id = 1      one call per item
SELECT * FROM products WHERE id = 2
SELECT * FROM products WHERE id = 1      again
...                                      6 product calls in total
```

One query for the list, then **N** more for the details: **N+1**. With 4,000 items, that's 4,001 round trips. Each is fast, but together they take seconds.

It isn't only a GraphQL problem. Any ORM that loads related rows inside a loop does the same.

## DataLoader

A **DataLoader** collects the IDs requested at about the same moment, removes duplicates, and makes one call.

```python
import asyncio, strawberry
from strawberry.dataloader import DataLoader

PRODUCTS = {1: "Pen", 2: "Book", 3: "Bag"}
ORDERS = {1: [1, 2], 2: [1, 3], 3: [2, 3]}
calls = []

@strawberry.type
class Product:
    id: int
    name: str

async def load_products(ids: list[int]) -> list[Product]:
    calls.append(ids)      # SELECT * FROM products WHERE id IN (...)
    return [Product(id=i, name=PRODUCTS[i]) for i in ids]

@strawberry.type
class Order:
    id: int

    @strawberry.field
    async def products(self, info: strawberry.Info) -> list[Product]:
        return await info.context["products"].load_many(ORDERS[self.id])

@strawberry.type
class Query:
    @strawberry.field
    def orders(self) -> list[Order]:
        return [Order(id=i) for i in ORDERS]

schema = strawberry.Schema(query=Query)

async def main():
    context = {"products": DataLoader(load_fn=load_products)}
    return await schema.execute("{ orders { id products { name } } }", context_value=context)

result = asyncio.run(main())
calls              # [[1, 2, 3]]
len(result.data["orders"])   # 3
```

Six products were requested and one call was made.

How it works: each `load` returns something to wait for and doesn't fetch yet. When every resolver is waiting, the loader calls your function once with all the IDs.

## Two rules for the load function

1. Return results in **the same order as the IDs**.
2. Return **one result for every ID**, using `None` for a missing one.

`SELECT ... WHERE id IN (...)` guarantees neither, so build a dictionary by ID and look each one up.

## One loader per request

A loader also caches. Shared between requests, it would serve stale data, and might show one user another user's records. In FastAPI, create it in the context function, which runs for each request:

```py
from strawberry.fastapi import BaseContext, GraphQLRouter

class Context(BaseContext):
    def __init__(self):
        super().__init__()
        self.products = DataLoader(load_fn=load_products)

def get_context() -> Context:
    return Context()

router = GraphQLRouter(schema, context_getter=get_context)
# in a resolver: info.context.products.load(id)
```

## Interview questions

<details>
<summary>How would you notice an N+1 problem?</summary>

Count database queries per request. If the count grows with the number of rows returned, you have one. Query logs show the same statement repeated with different IDs.

</details>

<details>
<summary>How do you fix N+1 without GraphQL?</summary>

Load the related rows up front: a join, or a second query with `WHERE id IN (...)`. ORMs call it eager loading, such as `selectinload` in SQLAlchemy or `JOIN FETCH` in JPA.

</details>
