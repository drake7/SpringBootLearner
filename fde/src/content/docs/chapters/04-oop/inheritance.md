---
title: Inheritance and composition
description: Two ways to reuse code, and why the second is usually better.
sidebar: { order: 2 }
---

## Inheritance: "is a"

A child class gets its parent's attributes and methods.

```python
class Animal:
    def __init__(self, legs):
        self.legs = legs

    def eat(self):
        return "eating"

class Dog(Animal):
    def __init__(self, name, legs=4):
        super().__init__(legs)   # run the parent's setup
        self.name = name

    def bark(self):
        return "woof"

d = Dog("Ruby")
d.eat()    # from Animal
d.legs     # 4
```

If a child defines its own `__init__`, the parent's doesn't run by itself. Leave out `super().__init__(...)` and `d.legs` raises `AttributeError`.

A child can **override** a method by defining one with the same name.

## Multiple inheritance and the diamond

Python lets a class have several parents. If two of them define the same method, which one runs?

```python
class A:
    def start(self): return "A"

class B(A):
    def start(self): return "B"

class C(A):
    def start(self): return "C"

class D(B, C):
    pass

D().start()                              # 'B'
[k.__name__ for k in D.__mro__]          # ['D', 'B', 'C', 'A', 'object']
```

This shape is the **diamond problem**. Python settles it with the **method resolution order**: the class itself, then its parents left to right, with a shared ancestor after all its children. Check it with `D.__mro__`.

Java avoids the question by allowing only one parent class, although a class can implement many interfaces.

## Composition: "has a"

A penguin is a bird, but it can't fly. If `Bird` has `fly()`, inheritance gives `Penguin` a method that's wrong. Instead, build it from parts:

```python
class Swimmer:
    def move(self): return "swimming"

class Flyer:
    def move(self): return "flying"

class Bird:
    def __init__(self, mover):
        self.mover = mover       # the bird has a way to move

    def move(self):
        return self.mover.move()

Bird(Swimmer()).move()   # 'swimming'
Bird(Flyer()).move()     # 'flying'
```

The bird doesn't care which part it was given. You can swap it, reuse it elsewhere, or pass a fake one in a test.

| | Inheritance | Composition |
| --- | --- | --- |
| Relationship | Is a | Has a |
| Coupling | Tight: parent changes reach every child | Loose: only the methods you call matter |
| Fixed when | You write the class | You create the object |

**Start with composition.** Use inheritance when the child really is a kind of the parent and everything the parent does makes sense for it.

FastAPI's dependency injection and test mocks both rely on this idea of passing parts in.

## Interview questions

<details>
<summary>Why prefer composition over inheritance?</summary>

Parts can change independently, can be replaced at runtime and are easy to fake in tests. Deep inheritance ties every child to decisions made in the parent.

</details>

<details>
<summary>What does super() do with multiple inheritance?</summary>

It calls the next class in the method resolution order, which may be a sibling and not the direct parent. That's how each class in a diamond runs exactly once.

</details>
