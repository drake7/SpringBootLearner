"""The 84-day plan: what each day asks for, which day is open, and when problems come back."""
import datetime as dt
MOCKS = {1:"login-streak",2:"one-good-trade",3:"few-kinds",4:"robot-vacuum",5:"missing-ticket",6:"expiring-cache",
         7:"longest-message-path",8:"merge-many-logs",9:"code-morph",10:"firewall-rules",11:"read-the-code",12:"hidden-mirror"}
MOCK_MINUTES = 35
REVIEW_MINUTES = 12
DAYS = 84

def build(problems, ideas=()):
    by_week, before = {}, {i["before"]: i["id"] for i in ideas}
    for p in problems:
        if not p["extra"]: by_week.setdefault(p["week"], []).append(p["id"])
    review = lambda n: {"type": "review", "count": n, "min": n * REVIEW_MINUTES}
    def solve(pid, reviews):
        idea = [{"type": "lesson", "id": before[pid], "min": 12}] if pid in before else []
        return idea + [{"type": "problem", "id": pid, "min": 40}] + ([review(1)] if reviews and not idea else [])
    days = []
    for w in range(1, 13):
        a, b, c, d = by_week[w]
        days += [
            [{"type": "lesson", "id": w, "min": 25}, {"type": "problem", "id": a, "min": 35}],
            solve(b, 1),
            [{"type": "quiz", "min": 10}, review(3)],
            solve(c, 1),
            solve(d, 1),
            [{"type": "mock", "id": MOCKS[w], "min": MOCK_MINUTES}, review(1)],
            [{"type": "quiz", "min": 10}, review(3)],
        ]
    for tasks in days:
        for t in tasks: t["key"] = t["type"] + (":%s" % t["id"] if "id" in t else "")
    return [{"day": i + 1, "week": i // 7 + 1, "tasks": t} for i, t in enumerate(days)]

def open_day(completed, today):
    """completed: {day: 'YYYY-MM-DD'}. One new day opens per calendar day. Missed days wait for you, they aren't skipped."""
    done = max(completed) if completed else 0
    if done and completed[done] >= today: return done      # finished today, the next one opens tomorrow
    return min(done + 1, DAYS)

def pick_reviews(progress, count, today):
    """What to rewrite today: problems that are due first, then the shakiest and longest unseen. Never more than `count`."""
    old = (dt.date.fromisoformat(today) - dt.timedelta(2)).isoformat()
    solved = [p for p in progress.values() if p["solved_on"]]
    due = sorted((p for p in solved if p["due"] and p["due"] <= today), key=lambda p: (p["due"], p["problem"]))
    shaky = lambda p: {"again": 3, "hard": 2}.get(p["rating"], 0) + min(p["hints"], 3) + (2 if p["saw_solution"] else 0)
    rest = sorted((p for p in solved if p not in due and (p["last_on"] or p["solved_on"]) <= old), key=lambda p: (p["last_on"] or p["solved_on"], -shaky(p), p["problem"]))
    rest.sort(key=lambda p: -(shaky(p) >= 3))
    return [p["problem"] for p in (due + rest)[:count]]

NEXT = {"again": lambda i: 1, "hard": lambda i: max(3, int(i * 1.5)), "good": lambda i: max(7, i * 2), "easy": lambda i: max(14, i * 3)}
def next_review(base, rating, today):
    """base is the gap before this attempt. Returns the new gap and date."""
    n = min(NEXT[rating](base), 60)
    return n, (dt.date.fromisoformat(today) + dt.timedelta(n)).isoformat()

def recap(pool, day, rng, size=8):
    """This week's questions are split between the two recaps. The rest come from earlier weeks, so patterns get mixed."""
    week, second = (day - 1) // 7 + 1, day % 7 == 0
    now = [q for q in pool if q["week"] == week and not q.get("late")]
    pick = now[1::2] if second else now[0::2]
    earlier = [q for q in pool if q["week"] < week]
    pick = pick[:size] + rng.sample(earlier, min(len(earlier), max(0, size - len(pick))))
    rng.shuffle(pick)
    return pick

def streak(dates, today):
    have, d, n = set(dates), dt.date.fromisoformat(today), 0
    if today not in have: d -= dt.timedelta(1)
    while d.isoformat() in have: n += 1; d -= dt.timedelta(1)
    return n
