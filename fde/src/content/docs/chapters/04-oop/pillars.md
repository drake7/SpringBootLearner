---
title: Encapsulation, abstraction and polymorphism
description: The rest of the four pillars, and what Python enforces.
sidebar: { order: 3 }
---

The four pillars are encapsulation, abstraction, inheritance and polymorphism. [Inheritance](/chapters/04-oop/inheritance/) has its own page.

## Encapsulation

Keep an object's internals behind its methods, so other code can't put it in a bad state. Python signals this with names. It doesn't enforce it.

| Name | Meaning | Can outside code reach it? |
| --- | --- | --- |
| `self.brand` | Public | Yes |
| `self._voltage` | Internal: please don't touch | Yes |
| `self.__gps` | Name-mangled | Yes, under another name |

```python
class Car:
    def __init__(self):
        self.brand = "Tesla"
        self._voltage = 12
        self.__gps = (49.28, -123.12)

    def location(self):
        return self.__gps

c = Car()
c._voltage        # 12: works, but you've been warned
c._Car__gps       # (49.28, -123.12): the mangled name
# c.__gps         raises AttributeError
```

Two leading underscores make Python rename the attribute to `_ClassName__attribute`. This is **name mangling**. Its purpose is to stop a subclass from overwriting the parent's attribute by accident. It isn't a security feature.

In practice a single underscore is enough.

:::note[Added: properties]
You don't need Java-style getters and setters. Start with a public attribute, and switch to a property if you later need a check. Callers don't change.

```python
class Account:
    def __init__(self, balance):
        self.balance = balance

    @property
    def balance(self):
        return self._balance

    @balance.setter
    def balance(self, value):
        if value < 0:
            raise ValueError("balance can't be negative")
        self._balance = value
```
:::

## Abstraction

Show what something does and hide how. You press start on a car without knowing the wiring. Any good function or method is abstraction already.

An **abstract class** goes further. It lists methods that every child must provide:

```python
from abc import ABC, abstractmethod

class Notification(ABC):
    @abstractmethod
    def send(self, message): ...

class Slack(Notification):
    def send(self, message):
        return f"slack: {message}"

class Email(Notification):
    pass              # forgot send()

Slack().send("hi")    # 'slack: hi'
try:
    Email()
except TypeError as e:
    print(e)          # can't instantiate: send isn't implemented
```

The error arrives when the object is created, long before a customer needs the missing method. A team lead can define the contract, and each developer fills in one service.

## Polymorphism

One piece of code works with many types, because each type answers the same call in its own way.

```python
class Card:
    def pay(self, amount): return f"card {amount}"

class PayPal:
    def pay(self, amount): return f"paypal {amount}"

def checkout(method, amount):
    return method.pay(amount)

checkout(Card(), 50)     # 'card 50'
checkout(PayPal(), 50)   # 'paypal 50'
```

`checkout` never asks which type it has. Adding Google Pay means adding a class, with no change to `checkout`.

These classes share no parent. Python only cares that `pay` exists. This is **duck typing**: if it behaves like a duck, treat it as one.

:::note[Added: protocols]
`typing.Protocol` lets a type checker verify duck typing without inheritance. It's close to a Java interface that classes satisfy without declaring it.
:::

## Interview questions

<details>
<summary>What is the difference between abstraction and encapsulation?</summary>

Abstraction is about design: which operations to show. Encapsulation is about protection: keeping the data behind those operations.

</details>

<details>
<summary>Does Python have private attributes?</summary>

Not enforced ones. A single underscore is a convention, and a double underscore renames the attribute. Determined code can still reach both.

</details>
