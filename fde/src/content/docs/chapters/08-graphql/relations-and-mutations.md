---
title: Related data and mutations
description: Connect types with resolvers, and change data safely.
sidebar: { order: 2 }
---

## Connecting types

An order has items, and each item refers to a product. Each link is a resolver.

```python
import strawberry

PRODUCTS = {1: {"name": "Pen", "price": 10.0, "stock": 5}, 2: {"name": "Book", "price": 50.0, "stock": 5}}
ORDERS = {7: {"customer": "Asha", "items": [(1, 3), (2, 1)]}}

@strawberry.type
class Product:
    id: int
    name: str
    price: float

def load_product(pid):
    row = PRODUCTS[pid]
    return Product(id=pid, name=row["name"], price=row["price"])

@strawberry.type
class OrderItem:
    quantity: int
    product_id: strawberry.Private[int]      # used here, hidden from clients

    @strawberry.field
    def product(self) -> Product:
        return load_product(self.product_id)

@strawberry.type
class Order:
    id: int
    customer: str

    @strawberry.field
    def items(self) -> list[OrderItem]:
        return [OrderItem(product_id=p, quantity=q) for p, q in ORDERS[self.id]["items"]]

@strawberry.type
class Query:
    @strawberry.field
    def orders(self) -> list[Order]:
        return [Order(id=i, customer=o["customer"]) for i, o in ORDERS.items()]
```

A resolver runs only if the client asks for that field. Ask for `orders { customer }` and no items or products are loaded.

## Mutations

A **query** reads. A **mutation** changes something, whether that's creating, updating or deleting.

```python
@strawberry.input
class ItemInput:
    product_id: int
    quantity: int

@strawberry.type
class Mutation:
    @strawberry.mutation
    def create_order(self, customer: str, items: list[ItemInput]) -> Order:
        for i in items:
            if PRODUCTS[i.product_id]["stock"] < i.quantity:
                raise ValueError(f"Not enough stock for product {i.product_id}")
        for i in items:
            PRODUCTS[i.product_id]["stock"] -= i.quantity
        new_id = max(ORDERS) + 1
        ORDERS[new_id] = {"customer": customer, "items": [(i.product_id, i.quantity) for i in items]}
        return Order(id=new_id, customer=customer)

schema = strawberry.Schema(query=Query, mutation=Mutation)
```

`@strawberry.input` marks a type that comes **in**, like a Pydantic request body. All the stock is checked before any is taken, so a failure leaves nothing half done.

```python
r = schema.execute_sync("""
mutation {
  createOrder(customer: "Ravi", items: [{productId: 1, quantity: 2}]) {
    id
    items { quantity product { name } }
  }
}
""")
r.data["createOrder"]["items"]   # [{'quantity': 2, 'product': {'name': 'Pen'}}]
```

The client chooses what comes back after the change, so it doesn't need a second call to refresh.

To call the same field twice in one request, give each an **alias**: `a: product(id: 1) { name }  b: product(id: 2) { name }`.

## Why keep reads and writes apart

GraphQL may run query fields **at the same time**. Top-level mutation fields run **one after another**, in order. A write hidden inside a query loses that guarantee.

:::caution[This isn't a database transaction]
The ordering holds within one request. Two customers sending separate requests can still race for the last item in stock. Protect that in the database, with a transaction or a conditional update such as `UPDATE ... SET stock = stock - 2 WHERE id = 1 AND stock >= 2`.
:::

## Interview question

<details>
<summary>How do you handle errors in GraphQL?</summary>

An exception in a resolver becomes an entry in `errors`, and other fields can still succeed, so clients must check it even on a 200. For expected outcomes such as "out of stock", return a result type that describes them.

</details>
