---
title: Mocking and monkey patching
description: Test code that sends messages, without sending any.
sidebar: { order: 2 }
---

Booking an appointment sends an SMS. A test shouldn't text a real patient, cost money, or fail because the network is down. Replace the sender with a stand-in.

## Design for it: pass the sender in

```python
def send_sms(phone, message):
    raise RuntimeError("would send a real SMS")

def book(existing, new, phone, notify=send_sms):
    if new in existing:
        return False
    existing.append(new)
    notify(phone, f"Booked: {new}")
    return True
```

`notify` can be any function, so a test can supply its own.

## A fake

A **fake** is a simple working replacement you write yourself.

```python
sent = []
book([], "10:00", "555-0100", notify=lambda phone, msg: sent.append((phone, msg)))   # True
sent   # [('555-0100', 'Booked: 10:00')]
```

## A mock

A **mock** records how it was called, so you can check afterwards.

```python
from unittest.mock import Mock

notify = Mock()
book([], "10:00", "555-0100", notify=notify)
notify.assert_called_once_with("555-0100", "Booked: 10:00")

notify = Mock()
book(["10:00"], "10:00", "555-0100", notify=notify)   # False
notify.assert_not_called()
```

The second case matters as much as the first: no message goes out when the slot is taken.

A mock can also pretend to return or fail: `Mock(return_value=42)`, `Mock(side_effect=TimeoutError)`. The second is an easy way to test your error handling.

:::caution[A plain Mock accepts anything]
Misspell a method and the mock happily plays along. `Mock(spec=SmsClient)` or `create_autospec(send_sms)` allows only calls the real thing would accept.
:::

## Monkey patching

Some code gives you no way to pass a replacement in:

```py
# scheduling.py
import notification_client

def send_reminder(appointment, phone):
    notification_client.send_sms(phone, f"Reminder: {appointment}")
```

**Monkey patching** swaps the function itself for the length of one test:

```py
# test_scheduling.py
import scheduling

def test_reminder(monkeypatch):
    sent = []
    monkeypatch.setattr(
        "notification_client.send_sms",
        lambda phone, message: sent.append((phone, message)),
    )
    scheduling.send_reminder("10:00", "555-0100")
    assert sent == [("555-0100", "Reminder: 10:00")]
```

`monkeypatch` is a built-in pytest fixture. It puts the original back afterwards. It can also set environment variables: `monkeypatch.setenv("API_KEY", "test")`.

:::caution[Patch where the name is used]
If `scheduling.py` said `from notification_client import send_sms`, it would hold its own reference. You'd patch `scheduling.send_sms`, not the original. This is the usual reason a patch "does nothing".
:::

| Situation | Use |
| --- | --- |
| You can pass the dependency in | A fake or a mock |
| You need to check how it was called | A mock |
| The code reaches for it directly | Monkey patching |

If you're patching a lot, that's a sign the code should accept its dependencies.

## Interview question

<details>
<summary>What is the danger of too much mocking?</summary>

The tests can pass while the real parts don't fit together. Mock at the edges, such as SMS, payments and the clock. Then have a few integration tests that use the real pieces.

</details>
