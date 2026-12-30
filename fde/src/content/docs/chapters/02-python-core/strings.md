---
title: Strings
description: Slicing, cleaning, splitting, joining and formatting text.
sidebar: { order: 6 }
---

A string is an immutable sequence of characters. Every method below returns a new string and leaves the original alone.

## Quotes

Triple quotes allow several lines:

```python
note = """Line one
Line two"""
```

A triple-quoted string that isn't assigned to anything is sometimes used as a comment. As the first line of a function, class or file it becomes the **docstring**, which tools show as help. For ordinary comments use `#`.

## Indexing and slicing

Positions count from 0 on the left and from -1 on the right.

```python
s = "FDE Course"
s[0]     # 'F'
s[-1]    # 'e': same as s[len(s) - 1]
```

A slice is `s[start:stop:step]`. It includes `start` and excludes `stop`.

```python
s[0:3]    # 'FDE'
s[4:]     # 'Course'
s[:3]     # 'FDE'
s[-6:]    # 'Course'
s[::2]    # 'FECus'
s[::-1]   # 'esruoC EDF': reversed
```

A slice never raises an error for going past the end. `s[100]` does. Slicing works the same way on lists and tuples.

:::caution[Direction must match the step]
`s[0:4:-1]` is empty. A negative step walks left, so the start must be to the right of the stop: `s[3:0:-1]` gives `' ED'`.
:::

## Changing case and trimming

| Call | Result |
| --- | --- |
| `"fde batch".upper()` | `'FDE BATCH'` |
| `"FDE".lower()` | `'fde'` |
| `"fde batch".title()` | `'Fde Batch'` |
| `"fde batch".capitalize()` | `'Fde batch'` |
| `"Fde".swapcase()` | `'fDE'` |
| `"  hi  ".strip()` | `'hi'` |
| `"  hi  ".lstrip()`, `.rstrip()` | Trims one side only |
| `"a-b-a".replace("a", "x")` | `'x-b-x'` |

`strip` doesn't touch spaces between words.

## Searching

```python
s = "forward deployed"
s.find("dep")        # 8
s.find("xyz")        # -1: not found
s.count("d")         # 3
s.startswith("for")  # True
"dep" in s           # True
```

`index` works like `find` but raises `ValueError` when there's no match. Both are case-sensitive.

## Split and join

`split` turns a string into a list, and `join` turns a list back into a string.

```python
"a quick test".split()          # ['a', 'quick', 'test']
"10,20,30".split(",")           # ['10', '20', '30']
" ".join(["a", "quick", "test"]) # 'a quick test'

email = "asha@example.com"
email.split("@")[-1]            # 'example.com'
```

The separator itself disappears. `split("@")[1]` raises `IndexError` if there's no `@`, while `[-1]` returns the whole string. Decide which you want.

## Checking content

`"123".isdigit()`, `"abc".isalpha()` and `"abc123".isalnum()` are all `True`. A space or decimal point makes each of them `False`.

## Formatting

An f-string puts values straight into text:

```python
name, price = "Alex", 1234.5678
f"{name} pays {price:.2f}"     # 'Alex pays 1234.57'
f"{price:,.0f}"                # '1,235'
f"{0.256:.1%}"                 # '25.6%'
f"{name!r}"                    # "'Alex'": handy when debugging
```

`:.2f` rounds only the text. The variable keeps its full value.

`\n` is a new line and `\t` is a tab. Write `r"C:\new"` for a raw string when backslashes should stay as they are.

## Interview questions

<details>
<summary>How do you reverse a string?</summary>

`s[::-1]`

</details>

<details>
<summary>Why build a long string with join instead of += in a loop?</summary>

Strings are immutable, so each `+=` may copy everything so far. `"".join(parts)` allocates the result once.

</details>
