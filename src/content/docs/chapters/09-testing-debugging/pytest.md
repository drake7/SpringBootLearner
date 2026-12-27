---
title: Testing with pytest
description: Write unit tests and share setup with fixtures.
sidebar: { order: 1 }
---

A **unit test** checks one small piece of behaviour by itself. It lets you change code and find out in seconds whether you broke something.

:::note[Tests and evals]
Ordinary code gives the same output for the same input, so a test can check for an exact answer. An LLM's wording varies, so you score its answers over many examples. That's an **eval**. An AI product needs both.
:::

## Something to test

A clinic books appointments. Two clash if they're with the same doctor and overlap in time.

```python
# appointment.py
from dataclasses import dataclass

@dataclass
class Appointment:
    doctor: str
    patient: str
    start: int          # hour, 0 to 23
    hours: int = 1

    @property
    def end(self):
        return self.start + self.hours

def is_available(existing, new):
    return not any(
        a.doctor == new.doctor and a.start < new.end and new.start < a.end
        for a in existing
    )
```

## Tests

```py
# test_appointment.py
from appointment import Appointment, is_available

def test_free_when_nothing_is_booked():
    new = Appointment("Dr Rao", "Asha", 10)
    assert is_available([], new)

def test_taken_when_times_overlap():
    existing = [Appointment("Dr Rao", "Asha", 10, 2)]
    new = Appointment("Dr Rao", "Ravi", 11)
    assert not is_available(existing, new)

def test_back_to_back_is_fine():
    existing = [Appointment("Dr Rao", "Asha", 10)]
    assert is_available(existing, Appointment("Dr Rao", "Ravi", 11))
```

Each test follows three steps: **arrange** the data, **act** by calling the code, **assert** the result.

```bash
pytest                    # find and run everything
pytest -v                 # list each test
pytest -k overlap         # only names containing "overlap"
pytest test_appointment.py::test_back_to_back_is_fine
pytest -x                 # stop at the first failure
```

pytest finds files named `test_*.py` or `*_test.py`, and functions starting with `test_`. When an `assert` fails, it shows both values.

**Test the edges.** Nothing booked, back to back, exactly the same time, a different doctor. That's where bugs live.

## Many cases, one test

```py
import pytest

@pytest.mark.parametrize("start, free", [(8, True), (9, True), (10, False), (11, False), (12, True)])
def test_around_a_two_hour_booking(start, free):
    existing = [Appointment("Dr Rao", "Asha", 10, 2)]
    assert is_available(existing, Appointment("Dr Rao", "Ravi", start)) is free
```

To check that code fails correctly: `with pytest.raises(ValueError): ...`

## Fixtures

A **fixture** prepares something tests need. A test asks for it by naming it as a parameter.

```py
@pytest.fixture
def busy_day():
    return [Appointment("Dr Rao", "Asha", h) for h in (9, 10, 14)]

def test_booked_slot(busy_day):
    assert not is_available(busy_day, Appointment("Dr Rao", "Ravi", 10))

def test_other_doctor(busy_day):
    assert is_available(busy_day, Appointment("Dr Lee", "Ravi", 10))
```

Each test gets a fresh copy, so one can't affect another. If you know FastAPI's `Depends`, it's the same idea.

For cleanup, use `yield`. What comes after it runs when the test ends, even if it failed:

```py
@pytest.fixture
def db():
    conn = connect()
    yield conn        # the test runs here
    conn.close()
```

Put fixtures used by several files in `conftest.py`. pytest loads it by itself, with no import. For slow setup, `@pytest.fixture(scope="session")` creates it once for the whole run.

## Interview questions

<details>
<summary>What makes a good unit test?</summary>

It's fast, gives the same result every time, doesn't depend on other tests, and checks behaviour, not internals. Its name says what broke.

</details>

<details>
<summary>Is 100% coverage the goal?</summary>

No. Coverage shows which lines ran, not whether the results were checked. Use it to find untested parts, and put effort where a failure would hurt most.

</details>
