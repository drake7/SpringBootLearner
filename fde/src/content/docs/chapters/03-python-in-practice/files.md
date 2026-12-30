---
title: Files and context managers
description: File modes, the cursor, and why you should use with.
sidebar: { order: 4 }
---

```python
from pathlib import Path

path = Path("inspection.txt")

with open(path, "w", encoding="utf-8") as f:
    f.write("Site: A\nResult: pass\n")

with open(path, encoding="utf-8") as f:
    for line in f:              # one line at a time
        print(line.rstrip())
```

`with` is a **context manager**. It closes the file when the block ends, even if there's an error. Without it, you'd need `try` and `finally` every time.

A relative path such as `inspection.txt` starts from the folder you run the program in, not the folder the script is in.

## Modes

The **cursor** marks where the next read or write happens.

| Mode | Read | Write | If the file is missing | Existing content | Cursor starts |
| --- | --- | --- | --- | --- | --- |
| `r` | Yes | No | Error | Kept | Start |
| `r+` | Yes | Yes | Error | Kept | Start |
| `w` | No | Yes | Created | **Wiped** | Start |
| `w+` | Yes | Yes | Created | **Wiped** | Start |
| `a` | No | Yes | Created | Kept | End |
| `a+` | Yes | Yes | Created | Kept | End |
| `x` | No | Yes | Created | Error if it exists | Start |

Add `b` for binary files such as images and PDFs: `rb`, `wb`.

:::caution[w wipes the file as it opens]
The content is gone even if you never write anything. Use `x` when overwriting would be a mistake.
:::

## Moving the cursor

`tell()` reports the position and `seek()` moves it.

```python
with open(path, "a+", encoding="utf-8") as f:
    f.read()        # '': the cursor is at the end
    f.seek(0)
    text = f.read() # now it reads everything
```

In append mode, writes always go to the end, wherever you seek.

## Replacing text in a file

Writing in the middle overwrites characters. It doesn't insert them, so replacing `pass` with `failed` would also eat the next characters. For text files, read it, change it and write it back:

```python
text = path.read_text(encoding="utf-8")
path.write_text(text.replace("Result: pass", "Result: failed"), encoding="utf-8")
```

:::note[Added: your own context manager]
Anything with a setup and a cleanup fits:

```python
from contextlib import contextmanager
import time

@contextmanager
def timed(label):
    start = time.perf_counter()
    try:
        yield
    finally:
        print(f"{label}: {time.perf_counter() - start:.3f}s")

with timed("sum"):
    sum(range(100_000))
```

It's Python's version of Java's try-with-resources.
:::

## Interview question

<details>
<summary>How would you process a 50 GB log file?</summary>

Loop over the file object, which reads one line at a time. Never call `read()` or `readlines()` on it. If one machine is too slow, split the file by byte ranges and process the parts in parallel.

</details>
