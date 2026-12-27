---
title: Conditions and loops
description: if, truthiness, for, while, enumerate and unpacking.
sidebar: { order: 7 }
---

## Conditions

```python
marks = 78

if marks >= 90:
    grade = "A"
elif marks >= 70:
    grade = "B"
else:
    grade = "C"
# grade is 'B'
```

Python checks from the top and runs only the first branch that matches. Order matters: put `>= 70` before `>= 90` and nobody gets an A. Separate `if` statements are independent, so several can run.

Short choices fit on one line. This is a **conditional expression**:

```python
age = 16
status = "adult" if age >= 18 else "minor"
```

## Truthiness

Any value can be a condition. These count as false:

`False`, `None`, `0`, `0.0`, `""`, `[]`, `()`, `{}`, `set()`

Everything else counts as true, including `"0"`, `"False"` and `[0]`.

```python
errors = []
if not errors:
    print("All good")
```

:::caution[Zero is false too]
`if quantity:` skips a quantity of 0. If you mean "was a value given", write `if quantity is not None:`.
:::

## for loops

A `for` loop takes values one at a time from an **iterable**: a list, tuple, string, set, dictionary, `range` or file.

```python
for name in ["Asha", "Ravi"]:
    print(name)

for i in range(1, 4):   # 1, 2, 3
    print(i)
```

`range(start, stop, step)` leaves out `stop`. It produces numbers as needed and doesn't store them all.

- `continue` skips to the next value.
- `break` leaves the loop.
- `pass` does nothing. It fills a block you haven't written yet.

```python
seen = []
for i in range(1, 10):
    if i == 3:
        continue
    if i == 6:
        break
    seen.append(i)
seen   # [1, 2, 4, 5]
```

In nested loops, `break` leaves only the inner one.

## while loops

Use `while` when you don't know how many times you'll repeat.

```python
attempts = 0
while attempts < 3:
    attempts += 1
```

Something inside must eventually make the condition false, or the loop never ends. For a retry or a poll, always add a limit and a delay.

## enumerate, items and unpacking

**Unpacking** assigns each item of a sequence to its own name:

```python
name, qty = ("pen", 3)
```

`enumerate` adds a counter, so you don't have to keep one yourself:

```python
for i, name in enumerate(["Asha", "Ravi"], start=1):
    print(i, name)      # 1 Asha, then 2 Ravi
```

`items()` gives each key with its value:

```python
prices = {"pen": 10, "book": 50}
for i, (item, price) in enumerate(prices.items()):
    print(i, item, price)
```

:::note[Added: comprehensions]
A comprehension builds a collection from a loop in one line:

```python
squares = [n * n for n in range(5) if n % 2 == 0]   # [0, 4, 16]
by_name = {n: len(n) for n in ["Asha", "Ravi"]}     # {'Asha': 4, 'Ravi': 4}
```

`zip(names, scores)` pairs two sequences. `match` is Python's pattern-matching version of `switch`.
:::

## Interview questions

<details>
<summary>What does else on a for loop do?</summary>

It runs if the loop finished without hitting `break`. It suits searches: `break` when found, and handle "not found" in `else`.

</details>

<details>
<summary>What goes wrong if you remove items from a list while looping over it?</summary>

The remaining items shift left and the loop skips one after each removal. Build a new list instead, or loop over a copy.

</details>
