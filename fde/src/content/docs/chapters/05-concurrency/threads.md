---
title: Threads, races and locks
description: Run blocking calls side by side without corrupting shared data.
sidebar: { order: 2 }
---

## Starting threads

```python
import threading, time

def check(service, delay):
    time.sleep(delay)          # stands in for a network call
    print(service, "ok")

start = time.perf_counter()
threads = [
    threading.Thread(target=check, args=(name, 0.2))
    for name in ("orders", "payments", "stock")
]
for t in threads:
    t.start()
for t in threads:
    t.join()

elapsed = time.perf_counter() - start
elapsed < 0.5   # True: about 0.2s, not 0.6s
```

- `Thread(...)` only prepares the thread. `start()` runs it.
- `join()` waits for it to finish. Without it, the main thread carries on straight away.
- `args` is a tuple, so one argument needs a comma: `args=("orders",)`.

Start them all, then join them all. Joining inside the first loop runs them one at a time.

## Race conditions

Threads share memory. If two of them read, change and write the same value, one update can be lost:

```python
counter = 0

def add(times):
    global counter
    for _ in range(times):
        current = counter
        time.sleep(0)          # invites a switch at the worst moment
        counter = current + 1

ts = [threading.Thread(target=add, args=(2000,)) for _ in range(2)]
[t.start() for t in ts]
[t.join() for t in ts]
print(counter)   # should be 4000, usually far less
```

Both threads read 7, and both write 8. This is a **race condition**. It depends on timing, so it often passes in testing and fails in production.

## Locks

A lock lets one thread at a time through a section of code. Think of a room with one key.

```python
counter = 0
lock = threading.Lock()

def add_safely(times):
    global counter
    for _ in range(times):
        with lock:             # take the key, give it back at the end
            current = counter
            time.sleep(0)
            counter = current + 1

ts = [threading.Thread(target=add_safely, args=(2000,)) for _ in range(2)]
[t.start() for t in ts]
[t.join() for t in ts]
counter   # 4000
```

Keep the locked section short. Threads queue up there, so locking everything gives you sequential code with extra cost.

:::note[Added: avoid sharing in the first place]
The easiest race to fix is one that can't happen. Have each thread return its own result and combine them at the end, or pass work through a `queue.Queue`, which does its own locking.

**Deadlock** is when two threads each hold a lock the other needs. If you must take two locks, always take them in the same order.
:::

## Interview questions

<details>
<summary>How many threads should I create?</summary>

Don't create one per task. Each has a memory and switching cost, and thousands of calls at once can overwhelm the service you're calling. Use a [pool](/chapters/05-concurrency/pools/) with a limit.

</details>

<details>
<summary>What is a daemon thread?</summary>

A thread that doesn't keep the program alive. When only daemon threads are left, Python exits and stops them mid-work, so don't use them for anything that must finish.

</details>
