---
title: Asyncio with blocking code
description: Call old synchronous libraries from an async program.
sidebar: { order: 5 }
---

You have an async application and one old database library that blocks. Calling it directly would freeze every other task. Move it to another thread.

## The quick way: to_thread

```python
import asyncio, time

def legacy_query(user_id):
    time.sleep(0.1)            # blocking library
    return {"id": user_id}

async def heartbeat(beats):
    for _ in range(4):
        beats.append(1)
        await asyncio.sleep(0.02)

async def main():
    beats = []
    user, _ = await asyncio.gather(
        asyncio.to_thread(legacy_query, 7),
        heartbeat(beats),
    )
    return user, len(beats)

asyncio.run(main())   # ({'id': 7}, 4)
```

The heartbeat kept running, so the loop was never blocked. Pass the function and its arguments separately: `to_thread(legacy_query, 7)`. Writing `legacy_query(7)` would run it immediately, on the loop's thread.

## The controlled way: run_in_executor

`to_thread` uses asyncio's default pool, which everything shares. If the database allows only four connections, give it a pool of four:

```python
from concurrent.futures import ThreadPoolExecutor

async def report():
    loop = asyncio.get_running_loop()
    with ThreadPoolExecutor(max_workers=4) as db_pool:
        jobs = [loop.run_in_executor(db_pool, legacy_query, n) for n in range(8)]
        return await asyncio.gather(*jobs)

len(asyncio.run(report()))   # 8: in two batches of four
```

In a long-running service, create the pool once at startup, not in each call.

| | `asyncio.to_thread` | `loop.run_in_executor` |
| --- | --- | --- |
| Pool | asyncio's default | Yours |
| Worker limit | Shared with everything | You choose |
| Keyword arguments | Yes | No. Use `functools.partial` |
| Can use processes | No | Yes, with `ProcessPoolExecutor` |

Who does what: the **event loop** decides what to wait for next, the **pool's threads** run the blocking function, and the operating system switches between them.

For CPU-heavy work, pass a `ProcessPoolExecutor`. A thread would still compete for the GIL.

:::note[Added: FastAPI does this for you]
FastAPI runs a plain `def` endpoint in a thread pool and an `async def` endpoint on the event loop. So a blocking library inside `async def` is a real bug: it stalls every user. Use plain `def`, or `to_thread`.
:::

## Interview question

<details>
<summary>Can you cancel a function running in to_thread?</summary>

You can stop waiting for it, but the thread runs to the end. Python has no safe way to kill a thread. Give the blocking call its own timeout.

</details>
