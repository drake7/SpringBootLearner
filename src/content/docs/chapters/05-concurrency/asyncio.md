---
title: Asyncio
description: Handle many waits on one thread with async and await.
sidebar: { order: 4 }
---

Asyncio runs many tasks on **one thread**. A manager called the **event loop** runs a task until it says "I'm waiting", then runs another that's ready.

A single cook can manage four dishes, because most of cooking is waiting for the oven.

## Coroutines

```python
import asyncio, time

async def check(name, delay):
    await asyncio.sleep(delay)    # waiting: other tasks may run
    return f"{name} ok"

coro = check("orders", 0.1)       # nothing has run yet
asyncio.run(coro)                 # 'orders ok'
```

- `async def` makes a **coroutine function**. Calling it returns a coroutine object and runs nothing.
- `await` runs something and waits for its result, letting the loop do other work meanwhile. It's only allowed inside `async def`.
- `asyncio.run(main())` starts the loop. Call it once, at the entry point.

:::note[Added]
Jupyter already has a running loop, so write `await main()` in a cell. `asyncio.run` raises an error there.
:::

## await alone isn't concurrent

```python
async def one_by_one():
    await check("a", 0.1)
    await check("b", 0.1)

async def together():
    return await asyncio.gather(check("a", 0.1), check("b", 0.1))

def seconds(coro):
    t = time.perf_counter()
    asyncio.run(coro)
    return time.perf_counter() - t

seconds(one_by_one()) > 0.19   # True: 0.1 + 0.1
seconds(together()) < 0.19     # True: they overlap
```

In the first version, the second call isn't created until the first finishes. To overlap them you must schedule both.

| Tool | Use it when |
| --- | --- |
| `asyncio.gather(a, b)` | You want all the results, in the order you listed them |
| `asyncio.create_task(a)` | You want it started now and awaited later |
| `asyncio.TaskGroup()` | Several tasks should succeed or fail together (Python 3.11+) |

```python
async def main():
    async with asyncio.TaskGroup() as tg:
        t1 = tg.create_task(check("a", 0.1))
        t2 = tg.create_task(check("b", 0.1))
    return t1.result(), t2.result()

asyncio.run(main())   # ('a ok', 'b ok')
```

If one task in a group fails, the others are cancelled. With `gather`, the others keep running unless you handle it. Keep a reference to any task you create, or it may be garbage collected before it finishes.

## Never block the loop

There's one thread. If a task holds it, everyone waits.

| Blocks everything | Use instead |
| --- | --- |
| `time.sleep(1)` | `await asyncio.sleep(1)` |
| `requests.get(url)` | `await client.get(url)` with httpx |
| A long calculation | A process pool |

Putting a blocking call inside `async def` doesn't make it async.

## Async HTTP

```py
import asyncio, httpx

async def fetch(client, url):
    r = await client.get(url)
    r.raise_for_status()
    return r.json()

async def main(urls):
    async with httpx.AsyncClient(timeout=5.0) as client:
        return await asyncio.gather(
            *(fetch(client, u) for u in urls),
            return_exceptions=True,   # one failure doesn't lose the rest
        )
```

Share one client so connections are reused.

## Timeouts and cancelling

Imagine a user closes a live camera page. The task that streams frames should stop and release the camera.

```python
log = []

async def stream():
    try:
        while True:
            await asyncio.sleep(0.02)
            log.append("frame")
    except asyncio.CancelledError:
        log.append("camera released")
        raise                          # let the cancellation continue

async def viewer():
    task = asyncio.create_task(stream())
    await asyncio.sleep(0.07)
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass

asyncio.run(viewer())
log[-1]   # 'camera released'
```

`cancel()` is a request. It arrives as an exception at the task's next `await`. A `finally` block is the usual place for cleanup.

For a time limit, wrap the work in `async with asyncio.timeout(5):`. It raises `TimeoutError`.

:::note[Added: limit how many run at once]
A thousand calls in one `gather` can trip a rate limit. A semaphore caps them:

```python
sem = asyncio.Semaphore(10)

async def limited(name):
    async with sem:
        return await check(name, 0.01)
```
:::

## Interview questions

<details>
<summary>How is asyncio different from threading?</summary>

Threads are switched by the operating system at any moment. Coroutines switch only at `await`, so shared data is easier to reason about, and each task is much cheaper. The cost is that every library in the path must be async.

</details>

<details>
<summary>What does "coroutine was never awaited" mean?</summary>

You called an async function without `await` or scheduling it, so its code never ran.

</details>
