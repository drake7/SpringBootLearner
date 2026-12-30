---
title: GraphQL basics with Strawberry
description: What GraphQL solves, and a first schema in Python.
sidebar: { order: 1 }
---

A screen shows a customer's orders, with each product's name and price. With REST you might call `/orders`, then `/orders/7/items`, then `/products/3` several times. Most of each response goes unused.

With **GraphQL**, the client sends one request listing exactly what it wants, across related data, and gets that shape back.

| | REST | GraphQL |
| --- | --- | --- |
| Endpoints | One per resource | Usually one, `/graphql` |
| Who chooses the fields | Server | Client |
| Related data | Several calls, or custom endpoints | One nested query |
| HTTP caching | Easy, by URL | Hard, since most requests are POST |
| Errors | Status codes | Often 200, with an `errors` list |

GraphQL is not a database and doesn't replace SQL. It's a language between client and API. Your code still fetches the data.

REST is simpler and right for most services. GraphQL earns its cost when many different clients need different slices of connected data.

## A first schema

Strawberry builds a GraphQL schema from Python type hints.

```bash
uv add "strawberry-graphql[fastapi]" "fastapi[standard]"
```

```python
import strawberry
from fastapi import FastAPI
from strawberry.fastapi import GraphQLRouter

PRODUCTS = {
    1: {"name": "Pen", "price": 10.0},
    2: {"name": "Book", "price": 50.0},
}

@strawberry.type
class Product:
    id: int
    name: str
    price: float

@strawberry.type
class Query:
    @strawberry.field
    def product(self, id: int) -> Product | None:
        row = PRODUCTS.get(id)
        return Product(id=id, **row) if row else None

schema = strawberry.Schema(query=Query)

app = FastAPI()
app.include_router(GraphQLRouter(schema), prefix="/graphql")
```

- A **type** describes a shape of data.
- `Query` is the entry point for reading. Its fields are what clients can ask for.
- A **resolver** is the function that produces a field's value.

Return a Strawberry object, not a dictionary. That's what lets GraphQL pick out the requested fields.

## Ask for data

Open `/graphql` in a browser for an editor with autocomplete.

```graphql
{
  product(id: 1) {
    name
  }
}
```

```python
r = schema.execute_sync("{ product(id: 1) { name } }")
r.data   # {'product': {'name': 'Pen'}}
```

Price wasn't requested, so it isn't returned.

Strawberry renames `unit_price` to `unitPrice` in the schema, because that's the GraphQL custom.

From a terminal it's an ordinary POST:

```bash
curl -X POST http://127.0.0.1:8000/graphql \
  -H "Content-Type: application/json" \
  -d '{"query": "{ product(id: 1) { name price } }"}'
```

## Interview question

<details>
<summary>When would you choose GraphQL over REST?</summary>

When several clients, such as web and mobile, need different fields from closely related data, and round trips are costly. Not for a simple service, for file transfer, or where HTTP caching carries most of the load.

</details>
