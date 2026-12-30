"""The 84-day plan: what each day asks for, and which day is open."""
import datetime as dt
MOCKS = {1:"top-followed",2:"one-good-trade",3:"rolling-rate-limiter",4:"robot-vacuum",5:"versioned-settings",6:"expiring-cache",
         7:"valid-index",8:"match-orders",9:"cheapest-route",10:"firewall-rules",11:"fewest-notes",12:"fix-the-typo"}
MOCK_MINUTES = 35
DAYS = 84

def build(problems):
    by_week = {}
    for p in problems:
        if not p["extra"]: by_week.setdefault(p["week"], []).append(p["id"])
    days = []
    for w in range(1, 13):
        a, b, c, d = by_week[w]
        days += [
            [{"type":"lesson","id":w,"min":25},{"type":"problem","id":a,"min":30}],
            [{"type":"problem","id":b,"min":45},{"type":"review","min":15}],
            [{"type":"quiz","min":10},{"type":"review","min":40}],
            [{"type":"problem","id":c,"min":45},{"type":"review","min":15}],
            [{"type":"problem","id":d,"min":50}],
            [{"type":"mock","id":MOCKS[w],"min":MOCK_MINUTES},{"type":"review","min":15}],
            [{"type":"quiz","min":10},{"type":"review","min":30}],
        ]
    for i, tasks in enumerate(days):
        for t in tasks: t["key"] = t["type"] + (":%s" % t["id"] if "id" in t else "")
    return [{"day": i + 1, "week": i // 7 + 1, "tasks": t} for i, t in enumerate(days)]

def open_day(completed, today):
    """completed: {day: 'YYYY-MM-DD'}. One new day opens per calendar day. Missed days wait for you, they aren't skipped."""
    done = max(completed) if completed else 0
    if done and completed[done] >= today: return done      # finished today, the next one opens tomorrow
    return min(done + 1, DAYS)

NEXT = {"again": lambda i: 1, "hard": lambda i: max(3, int(i * 1.3)), "good": lambda i: max(7, i * 2), "easy": lambda i: max(14, i * 3)}
def next_review(interval, rating, today):
    n = min(NEXT[rating](interval), 90)
    return n, (dt.date.fromisoformat(today) + dt.timedelta(n)).isoformat()

def streak(dates, today):
    have, d, n = set(dates), dt.date.fromisoformat(today), 0
    if today not in have: d -= dt.timedelta(1)
    while d.isoformat() in have: n += 1; d -= dt.timedelta(1)
    return n
