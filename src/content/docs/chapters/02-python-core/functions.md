---
title: Functions and scope
description: Parameters, return values, *args, **kwargs and variable scope.
sidebar: { order: 8 }
---

A function names a block of code so you can reuse it.

```python
def total(price, quantity):
    return price * quantity

total(12, 60)   # 720
```

`price` and `quantity` are **parameters**. The values 12 and 60 are **arguments**.

## return and print

`print` shows text to a person. `return` hands a value back to the code that called the function. A function without `return` gives back `None`.

```python
def shout(text):
    print(text.upper())

result = shout("hi")   # prints HI
result is None         # True
```

Return values and let the caller decide whether to print them. That makes a function reusable and testable.

## Passing arguments

```python
def order(item, qty=1, gift=False):
    return f"{qty} x {item}, gift={gift}"

order("pen")                     # positional, with defaults
order("pen", 3)                  # positional
order(qty=3, item="pen")         # keyword: order doesn't matter
```

Parameters with defaults go after those without. Positional arguments go before keyword arguments.

## \*args and \*\*kwargs

`*args` collects extra positional arguments into a tuple. `**kwargs` collects extra keyword arguments into a dictionary.

```python
def show(first, *args, **kwargs):
    return first, args, kwargs

show(1, 2, 3, name="Asha")
# (1, (2, 3), {'name': 'Asha'})
```

The stars do the work. The names `args` and `kwargs` are only convention. In a call, the same stars unpack:

```python
values = [12, 60]
total(*values)                          # total(12, 60)
total(**{"price": 12, "quantity": 60})
```

## Scope

A name created inside a function is **local**. A function can read a global name:

```python
rate = 0.1

def tax(amount):
    return amount * rate   # reads the global

tax(200)   # 20.0
```

Assigning to a name anywhere in a function makes it local for the whole function. That causes a common error:

```python
count = 0

def bump():
    count += 1   # UnboundLocalError when called
```

`global count` would fix it. Passing the value in and returning the new one is better, because the function then has no hidden effects.

:::note[Added]
Python looks up names in this order: **L**ocal, **E**nclosing function, **G**lobal, **B**uilt-in. The usual short form is LEGB.

Calling a method such as `items.append(1)` on a global list needs no `global`, because it changes the object and doesn't assign the name.

A `lambda` is a small unnamed function, mostly used as a sort key: `sorted(users, key=lambda u: u["age"])`.
:::

## Interview questions

<details>
<summary>What happens to a list passed into a function?</summary>

The function receives a reference to the same list. Changing it in place is visible to the caller. Assigning a new list to the parameter isn't.

</details>

<details>
<summary>Why accept **kwargs?</summary>

To pass options through to another function without listing them, as wrappers and decorators do. Avoid it when you know the parameters, because it hides typing mistakes.

</details>
