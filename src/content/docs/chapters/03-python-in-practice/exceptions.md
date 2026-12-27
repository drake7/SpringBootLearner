---
title: Exceptions
description: Handle failures you expect and report the ones you don't.
sidebar: { order: 3 }
---

An unhandled exception stops the program. `try` lets you decide what happens instead.

```python
def average(total, count):
    try:
        return total / count
    except ZeroDivisionError:
        return 0
    except TypeError as e:
        raise ValueError(f"total and count must be numbers: {e}") from e

average(85, 0)    # 0
```

| Block | Runs |
| --- | --- |
| `try` | Always, until something fails |
| `except X` | When `X`, or a subclass of it, is raised |
| `else` | When nothing was raised |
| `finally` | Always. Use it for cleanup |

Python uses the first `except` that matches, so put specific exceptions before general ones. Nearly everything you'd catch inherits from `Exception`.

:::caution[Don't hide errors]
A bare `except:` even catches Ctrl+C. `except Exception: pass` hides bugs. Catch what you know how to handle, and let the rest fail loudly.

Returning 0 for a division by zero is a business decision, not a safe default. An average of 0 and "no data" mean different things, so `None` is often the honest answer.
:::

## Calling an LLM or any API

Network calls fail in ways you can predict. Turn each one into something the user can act on.

```py
import requests

class LLMError(Exception):
    """Something went wrong talking to the model."""

def ask(prompt, api_key):
    try:
        r = requests.post(
            "https://api.example.com/v1/chat",
            headers={"Authorization": f"Bearer {api_key}"},
            json={"prompt": prompt},
            timeout=30,
        )
        r.raise_for_status()
        return r.json()["text"]
    except requests.Timeout as e:
        raise LLMError("The model took too long") from e
    except requests.HTTPError as e:
        code = e.response.status_code
        if code == 401:
            raise LLMError("The API key was rejected") from e
        if code == 429:
            raise LLMError("Rate limit reached. Try again shortly") from e
        raise LLMError(f"The provider returned {code}") from e
```

The `Authorization` header carries a **token** that tells the server who's calling. `Bearer` means whoever holds the token gets access, so treat it like a password. Keep it in an environment variable, never in code or logs.

## Custom exceptions

Create your own when a rule of the business is broken, not a rule of Python.

```python
class InspectionLimitError(Exception):
    pass

def submit(inspections):
    if inspections < 2:
        raise InspectionLimitError(f"Need at least 2 inspections, got {inspections}")
    return "accepted"

try:
    submit(1)
except InspectionLimitError as e:
    message = str(e)

message   # 'Need at least 2 inspections, got 1'
```

A named exception lets the caller handle this case separately from everything else.

:::note[Added]
`raise ... from e` keeps the original error in the traceback. A plain `raise` inside `except` re-raises the same error, for when you only wanted to log it.

If you know Java: Python has no checked exceptions, so nothing forces a caller to handle yours. Put them in the docstring.
:::

## Interview question

<details>
<summary>What does finally guarantee?</summary>

It runs whether the block succeeds, fails or returns early. The exception is if the process is killed outright, for example with SIGKILL.

</details>
