---
title: Memory, iterators and generators
description: Process data that's bigger than memory, one piece at a time.
sidebar: { order: 2 }
---

Reading a 10,000-page PDF into a list can exhaust a server's memory. The fix is to hold one page at a time. Generators make that easy.

## How Python frees memory

CPython counts the references to each object. When the count reaches zero, the object is freed at once.

```python
import sys

big = list(range(1_000_000))
other = big
del big          # removes the name, not the list
len(other)       # 1000000: still alive through "other"
del other        # last reference gone, so the list is freed
```

`del` removes a **name**. The object goes only when nothing refers to it.

The garbage collector handles the leftover case: objects that refer to each other in a loop, so their counts never reach zero. It runs by itself. `gc.collect()` forces a run, which is occasionally useful after dropping a large structure with cycles.

:::caution[Memory may still look high]
After objects are freed, Python often keeps the memory for reuse, so the process size in a system monitor may not drop. The better cure for high memory is to not load everything in the first place.
:::

## Iterables and iterators

- An **iterable** can be looped over: a list, string, `range` or file.
- An **iterator** gives one value each time you call `next()`, and remembers its place.

```python
nums = [1, 2]
it = iter(nums)
next(it)   # 1
next(it)   # 2
# next(it) now raises StopIteration, which is how a for loop knows to stop
```

`range` is an iterable but not an iterator, so `next(range(3))` fails. `enumerate(...)` is an iterator.

## Generators

A generator is a function that uses `yield`. It's the simplest way to write an iterator.

```python
def count_up(limit):
    n = 1
    while n <= limit:
        yield n      # hand over a value and pause here
        n += 1

g = count_up(3)
next(g)     # 1
next(g)     # 2
list(g)     # [3]: whatever is left
list(g)     # []: used up
```

Calling the function runs none of its code. It returns a generator, and each `next()` runs to the next `yield`.

| `return` | `yield` |
| --- | --- |
| Ends the function | Pauses it |
| Gives everything at once | Gives one value at a time |
| Whole result in memory | One item in memory |

## Reading a large PDF

```py
from pypdf import PdfReader

# Holds every page's text at once
def all_pages(path):
    return [p.extract_text() for p in PdfReader(path).pages]

# Holds one page's text at a time
def pages(path):
    for number, page in enumerate(PdfReader(path).pages, start=1):
        yield number, page.extract_text()

for number, text in pages("manual.pdf"):
    index(number, text)     # process, then let it go
```

A scanned PDF contains pictures of pages, so there's no text to extract. It needs OCR first, for example Tesseract or Amazon Textract.

## Streaming a download

The same idea works on the network. `stream=True` stops `requests` loading the whole body:

```py
with requests.get(url, stream=True, timeout=30) as r:
    r.raise_for_status()
    with open("big.pdf", "wb") as f:
        for chunk in r.iter_content(chunk_size=1024 * 1024):
            f.write(chunk)
```

LLM replies that appear word by word are streamed this way too.

:::note[Added: embeddings]
Models work on numbers, so text is turned into a list of numbers called an **embedding**. Similar text gives similar numbers, which is what makes search by meaning work. Thousands of embeddings take real memory, so batch and stream them like any other large data.
:::

:::note[Added: generator expressions]
`sum(len(line) for line in f)` streams a file. Swap the round brackets for square ones and the whole list is built first.
:::

## Interview questions

<details>
<summary>What is the difference between a generator and an iterator?</summary>

Every generator is an iterator. An iterator is anything with `__iter__` and `__next__`. A generator gets both for free from `yield`.

</details>

<details>
<summary>When is a list better than a generator?</summary>

When you need the data more than once, need its length, or need to jump to a position. A generator can only be read once, in order.

</details>
