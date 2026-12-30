---
title: Logging and debugging
description: Find the cause of a bug instead of guessing.
sidebar: { order: 3 }
---

A bug isn't only a crash. A shop that lets you order something that's out of stock has a bug too, and nothing turns red. Debugging means finding the **root cause**, not hiding the symptom.

## print, logging or a debugger

| Tool | Good for |
| --- | --- |
| `print` | A quick look while writing code |
| Logging | Knowing what happened in production, later |
| Debugger | Pausing and looking around, on your machine |

```python
import logging

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger(__name__)

log.debug("hidden at this level")
log.info("order %s created", 42)
try:
    1 / 0
except ZeroDivisionError:
    log.exception("discount failed")   # includes the traceback
```

Compared with `print`, logs have a time, a level and a source, and you can turn detail up or down without editing code. Never log passwords, tokens or card numbers.

## The VS Code debugger

```py
# cart.py
def apply_discount(price, percent):
    if percent < 0 or percent > 100:
        raise ValueError("percent must be between 0 and 100")
    multiplier = 1 - percent / 100
    return price * multiplier

def cart_total(items, percent):
    total = 0
    for item in items:
        total += item["price"] * item["qty"]
    return apply_discount(total, percent)

items = [{"price": 100, "qty": 2}, {"price": 50, "qty": 1}]
print(cart_total(items, 15))
```

1. Click left of a line number to set a **breakpoint**, shown as a red dot.
2. Press **F5** and choose **Python File**.
3. The program stops **before** running that line. Look at the Variables panel.

| Button | Key | Does |
| --- | --- | --- |
| Continue | F5 | Runs to the next breakpoint |
| Step over | F10 | Runs this line, without going into the functions it calls |
| Step into | F11 | Goes inside the function |
| Step out | Shift+F11 | Finishes this function and returns to the caller |
| Restart | Ctrl+Shift+F5 | Starts again |
| Stop | Shift+F5 | Ends the session |

Useful panels:

- **Variables** shows local and global values.
- **Watch** follows expressions you type, such as `len(items)`.
- **Call stack** shows how you got here. Click a line to see that function's variables.
- **Debug console** runs Python in the paused program. You can test a fix, or change a value and carry on.

:::note[Added: conditional breakpoints]
If the bug appears on item 4,812, right-click the breakpoint and add a condition such as `item["qty"] == 0`. A **logpoint** prints a message without stopping or changing the code.

With no editor, put `breakpoint()` in the code to get the same thing in the terminal.
:::

## launch.json

Save your settings in `.vscode/launch.json` when you need arguments, a set working folder, or to start a server:

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Current file",
      "type": "debugpy",
      "request": "launch",
      "program": "${file}",
      "cwd": "${fileDirname}",
      "console": "integratedTerminal"
    },
    {
      "name": "FastAPI",
      "type": "debugpy",
      "request": "launch",
      "module": "uvicorn",
      "args": ["app.main:app", "--reload"]
    }
  ]
}
```

`version` is the file format's version, not yours. If imports work in the terminal but fail here, check `cwd` and the selected interpreter.

## A method that works

1. **Reproduce it** reliably. If you can't, collect more information first.
2. **Read the whole error**, starting with the last line of the traceback.
3. **Guess one cause** and work out what you'd see if you were right.
4. **Check that one thing.** Halve the search area each time.
5. **Fix the cause**, then write a test that would have caught it.

## Interview question

<details>
<summary>How do you debug something that only happens in production?</summary>

Start with logs, metrics and traces around the time it happened, and look at what changed: a deploy, configuration, traffic or data. Reproduce it locally with the same input. If you can't, add targeted logging, deploy and wait for it.

</details>
