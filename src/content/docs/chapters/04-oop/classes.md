---
title: Classes and objects
description: Keep data and the code that uses it together.
sidebar: { order: 1 }
---

Say a game tracks health with separate variables and functions:

```python
player1_health = 100
player2_health = 100

def take_damage(health, amount):
    return health - amount

player1_health = take_damage(player1_health, 20)
```

With hundreds of players, sooner or later someone passes the wrong health or saves it to the wrong variable. A class puts the data and the behaviour in one place:

```python
class Player:
    def __init__(self, name, health=100):
        self.name = name
        self.health = health

    def take_damage(self, amount):
        self.health = max(0, self.health - amount)

asha = Player("Asha")
ravi = Player("Ravi")
asha.take_damage(20)

asha.health   # 80
ravi.health   # 100: a separate object
```

A **class** is the blueprint. An **object**, or instance, is one thing built from it.

## self

`self` is the object the method was called on. `asha.take_damage(20)` is short for `Player.take_damage(asha, 20)`.

Anything stored on `self` lasts as long as the object. A plain variable inside a method disappears when the method ends:

```python
class Phone:
    def __init__(self, name):
        name = name.upper()   # local: lost when __init__ ends
        self.label = name     # stored on the object

Phone("a1").label   # 'A1'
# Phone("a1").name  raises AttributeError
```

Forgetting `self.` is the most common beginner bug here.

## \_\_init\_\_

Python runs `__init__` right after creating an object, to set its starting values. Strictly, `__new__` creates the object and `__init__` fills it in. You'll rarely write `__new__`, and most people casually call `__init__` the constructor.

:::caution[Class variables are shared]
A variable in the class body belongs to the class, so all objects see it. That's fine for constants and a trap for lists:

```python
class Team:
    members = []          # shared by every Team

a, b = Team(), Team()
a.members.append("Asha")
b.members   # ['Asha']
```

Create it in `__init__` as `self.members = []` instead.
:::

:::note[Added]
`@dataclass` writes `__init__`, `__repr__` and `__eq__` for you. It suits classes that mostly hold data, like a Java record.

```python
from dataclasses import dataclass

@dataclass
class Point:
    x: int
    y: int

Point(1, 2) == Point(1, 2)   # True
```
:::

## Interview questions

<details>
<summary>What is self?</summary>

The instance a method was called on, passed automatically as the first argument. The name is a convention. It matches `this` in Java, but you must write it.

</details>

<details>
<summary>What is the difference between __new__ and __init__?</summary>

`__new__` creates and returns the object. `__init__` receives that object and sets it up. Override `__new__` only for special cases such as subclassing an immutable type.

</details>
