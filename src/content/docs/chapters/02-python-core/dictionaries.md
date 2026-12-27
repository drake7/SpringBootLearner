---
title: Sets, dictionaries and conversion
description: Uses for sets, working with key-value data, and converting types.
sidebar: { order: 4 }
---

## Uses of sets

Two cameras watch one room. Each reports the people it can see. Set operations answer the useful questions directly:

```python
cam1 = {"Asha", "Ravi", "Meera"}
cam2 = {"Ravi", "Meera", "Tom"}

cam1 | cam2   # union: everyone seen
cam1 & cam2   # intersection: seen by both
cam1 - cam2   # difference: only on camera 1
cam1 ^ cam2   # seen by exactly one camera
```

## Dictionaries

A dictionary maps a unique **key** to a value. Use it when you look things up by name or ID instead of position.

```python
students = {
    101: {"name": "Asha", "dept": "CS"},
    102: {"name": "Ravi", "dept": "EE"},
}

students[101]["name"]        # 'Asha'
students[103] = {"name": "Meera", "dept": "CS"}   # add
students[102]["dept"] = "ME"                      # change
```

Keying by ID beats a list of names plus a list of departments, because everything about one student arrives in one lookup.

| Call | Result |
| --- | --- |
| `d[k]` | The value, or `KeyError` |
| `d.get(k)` | The value, or `None` |
| `d.get(k, default)` | The value, or your default |
| `d.keys()`, `d.values()`, `d.items()` | Live views, usable in a loop |
| `d.pop(k)` | Removes the key and returns its value |
| `d.update(other)` | Merges another dictionary in, overwriting matching keys |
| `k in d` | Whether the key exists |

Keys must be **hashable**, which means immutable in practice: `str`, `int`, or a `tuple` of those. A list can't be a key.

:::caution[update replaces nested values]
`update` is shallow. If both dictionaries have key `102`, the whole inner dictionary is replaced, not merged.

```python
a = {102: {"name": "Ravi", "dept": "EE"}}
a.update({102: {"dept": "ME"}})
a   # {102: {'dept': 'ME'}}: the name is gone
```
:::

:::note[Added: membership]
`in` tests lists, tuples, strings, sets and dictionaries. On a dictionary it checks keys. On a set or dictionary it stays fast at any size.
:::

## Converting types

```python
int("42")          # 42
float(12)          # 12.0
int(12.9)          # 12: drops the decimals, doesn't round
int(float("12.9")) # 12
str(42)            # '42'
list("abc")        # ['a', 'b', 'c']
list({"a": 1, "b": 2})   # ['a', 'b']: the keys
```

`int("12.9")` raises `ValueError`. Python won't guess what to do with the decimals, so convert to `float` first.

## Input

`input()` always returns a string.

```py
a = input("First number: ")    # user types 100
b = input("Second number: ")   # user types 200
print(a + b)                   # 100200
print(float(a) + float(b))     # 300.0
```

## Interview questions

<details>
<summary>When would you use d.get(k) instead of d[k]?</summary>

Use `get` when a missing key is normal. Use `d[k]` when a missing key is a bug, because the `KeyError` shows you where it happened.

</details>

<details>
<summary>How does a dictionary find a key quickly?</summary>

It hashes the key to find a slot in a table, then compares for equality. That takes about the same time however many keys there are. A changing key would change its hash and get lost, which is why keys must be hashable.

</details>
