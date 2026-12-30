---
title: Processes, pools and futures
description: Use every core, limit the number of workers, and collect results.
sidebar: { order: 3 }
---

## Processes

A process has its own Python and its own memory. Starting one is slower than starting a thread, so it pays off only when the work is heavy.

```py
import multiprocessing as mp

def count_primes(limit, results):
    total = sum(
        all(n % d for d in range(2, int(n**0.5) + 1))
        for n in range(2, limit)
    )
    results.put((limit, total))

if __name__ == "__main__":
    results = mp.Queue()
    jobs = [mp.Process(target=count_primes, args=(n, results)) for n in (50_000, 60_000)]
    for j in jobs:
        j.start()
    answers = [results.get() for _ in jobs]   # collect before joining
    for j in jobs:
        j.join()
    print(answers)
```

Two things trip people up:

- **Nothing is shared.** Changing a global in a child doesn't affect the parent. Send results back through a `Queue`, which is first in, first out.
- **The `__main__` guard is required.** On Windows and macOS, each child imports your file again. Without the guard, that import would start more children. Python stops you with an error.

## Pools

A pool keeps a fixed number of workers and hands them jobs. It's what you should use in real code, for threads and processes alike.

```python
from concurrent.futures import ThreadPoolExecutor
import time

def check(service):
    time.sleep(0.1)
    return f"{service} ok"

services = ["orders", "payments", "stock", "email", "search", "auth"]

with ThreadPoolExecutor(max_workers=3) as pool:
    results = list(pool.map(check, services))

results[0]   # 'orders ok'
```

Three workers handle six jobs, three at a time. The `with` block waits for everything to finish.

Swap in `ProcessPoolExecutor` for CPU-bound work. The interface is the same, but functions and arguments must be picklable, and the `__main__` guard applies.

## Futures

`map` returns results in the order you gave the jobs, so a slow first job holds up the rest. To handle each result as it arrives, use `submit`. It returns a **future**: a receipt for a result that isn't ready yet.

```python
from concurrent.futures import as_completed

def call(name, delay):
    time.sleep(delay)
    if name == "payments":
        raise ConnectionError("refused")
    return f"{name} ok"

done = []
with ThreadPoolExecutor(max_workers=3) as pool:
    futures = {
        pool.submit(call, "orders", 0.3): "orders",
        pool.submit(call, "payments", 0.2): "payments",
        pool.submit(call, "stock", 0.1): "stock",
    }
    for f in as_completed(futures):
        name = futures[f]
        try:
            done.append(f.result())
        except ConnectionError as e:
            done.append(f"{name} failed: {e}")

done   # ['stock ok', 'payments failed: refused', 'orders ok']
```

| Call | What it does |
| --- | --- |
| `f.done()` | Checks without waiting |
| `f.result()` | Waits, then returns the value or raises the job's exception |
| `f.result(timeout=5)` | Gives up waiting after 5 seconds. The job keeps running |
| `f.cancel()` | Works only if the job hasn't started |

:::caution[Silent failures]
If you never call `result()`, you never see the exception. The job just seems to do nothing.
:::

**Coming from Java:** this is `ExecutorService`, `Future` and `CompletionService` under other names.

## Interview question

<details>
<summary>How do you pick max_workers?</summary>

For CPU-bound work, about the number of cores. For I/O-bound work, more is fine, but the real limit is usually the other side: a database's connection limit or an API's rate limit. Start small and measure.

</details>
