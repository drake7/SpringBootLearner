"""Walks a learner through all 84 days, plus sign-in, locking, reviews, reminders and request checks. No JDK needed."""
import datetime as dt, http.client, json, os, sqlite3, sys, tempfile, threading
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
os.environ["DSA_HOME"] = tempfile.mkdtemp(); os.environ["DSA_TODAY"] = "2027-01-01"
import reminders, server, store
store.init()
srv = server.ThreadingHTTPServer(("127.0.0.1", 0), server.Handler); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
def call(name, body=None, cookie="", host=None, origin=None, kind="application/json"):
    c = http.client.HTTPConnection("127.0.0.1", port); hd = {"Host": host or "localhost:%d" % port, "Cookie": cookie, "Content-Type": kind}
    if origin: hd["Origin"] = origin
    c.request("GET" if body is None else "POST", name if name.startswith("/") else "/api/" + name, None if body is None else json.dumps(body), hd)
    r = c.getresponse(); data = r.read(); return r.status, (json.loads(data) if "json" in r.getheader("Content-Type", "") else data), (r.getheader("Set-Cookie") or "").split(";")[0]
def day(n): os.environ["DSA_TODAY"] = (dt.date(2027, 1, 1) + dt.timedelta(n)).isoformat()
ANS = {p["id"]: p["py"] for p in server.C["problems"]}
# accounts
assert call("signup", {"name": "Ana", "password": "123"})[0] == 400
s, _, ana = call("signup", {"name": "Ana", "password": "secret1", "lang": "python"}); assert s == 200
assert call("signup", {"name": "ana", "password": "secret1"})[0] == 400
assert call("login", {"name": "Ana", "password": "nope99"})[0] == 401
ben = call("signup", {"name": "Ben", "password": "secret2"})[2]
assert call("state")[1]["names"] == ["Ana", "Ben"] and call("run", {"id": "x"})[0] == 401
# only this site may talk to the server
assert call("state", host="evil.com")[0] == 403 and call("run", {}, ana, origin="http://evil.com")[0] == 403
assert call("run", {}, ana, kind="text/plain")[0] == 403 and call("/../server.py")[0] == 404
# locking, hints, wrong answers
assert call("problem", {"id": "pair-to-balance"}, ana)[0] == 403
assert "py" not in call("problem", {"id": "first-repeat-charge"}, ana)[1]
assert len(call("hint", {"id": "first-repeat-charge"}, ana)[1]["hints"]) == 1
def run(id, code, who=ana, submit=True): return call("run", {"id": id, "lang": "python", "code": code, "submit": submit}, who)[1]
assert not run("first-repeat-charge", "def first_repeat(ids):\n    return -1")["passed"]
assert "line 2" in run("first-repeat-charge", "def first_repeat(ids):\n    return 1/0")["results"][0]["error"]
assert "SyntaxError" in run("first-repeat-charge", "def first_repeat(ids)\n  x")["compile"]
# the reminder names the next task and stops once the day is done
def remind(): 
    c = sqlite3.connect(store.DB); return [x[1] for x in reminders.due(c, dt.datetime.fromisoformat(server.today() + "T19:00"))]
assert remind() == ["Ana", "Ben"]
# 84 days
reviews, load, kinds, last_seen = 0, [], [], {}
RATE = os.environ.get("RATE", "good")
mock_ids = {t["id"] for d in server.PLAN for t in d["tasks"] if t["type"] == "mock"}
for n in range(84):
    day(n); st = call("state", cookie=ana)[1]
    assert st["today"]["day"] == n + 1, (n, st["today"]["day"])
    if n == 1: assert "Ana" in remind()
    due = st["today"]["due"]; load.append(len(due)); assert len(due) <= 3
    for id in due:
        assert n - last_seen.get(id, -9) >= 1, ("reviewed twice in a day", id)
        assert run(id, ANS[id])["passed"]; call("rate", {"id": id, "rating": RATE}, ana); reviews += 1; last_seen[id] = n
    for t in st["today"]["tasks"]:
        if t["type"] == "problem": assert run(t["id"], ANS[t["id"]])["passed"]; assert call("rate", {"id": t["id"], "rating": RATE}, ana)[0] == 200; last_seen[t["id"]] = n
        elif t["type"] in ("lesson", "quiz"): call("tick", {"key": t["key"]}, ana)
        elif t["type"] == "mock": assert t["id"] not in st["progress"], "mock already seen"; last_seen[t["id"]] = n; assert run(t["id"], ANS[t["id"]])["passed"]; call("mock", {"id": t["id"], "passed": True, "minutes": 20}, ana)
        if t["type"] == "quiz": qs = call("quiz", {}, ana)[1]["questions"]; assert 7 <= len(qs) <= 8 and len({q["q"] for q in qs}) == len(qs), len(qs); kinds.append([q["q"] for q in qs])
    st = call("state", cookie=ana)[1]; assert st["today"]["finished"] and st["today"]["day"] == n + 1, (n, st["today"])
    assert "Ana" not in remind()
assert st["streak"] == 84 and all(p["open"] for p in st["problems"]) and len(st["mocks"]) == 12
assert not set(kinds[0]) & set(kinds[1]), "the two week 1 recaps repeat"
# slow but correct: flagged, not solved, and can be counted for today
day(200); cal = call("signup", {"name": "Cal", "password": "secret3"})[2]
slow = "def first_repeat(a):\n for i in range(len(a)):\n  if a[i] in a[:i]: return a[i]\n return -1"
assert call("accept", {"id": "first-repeat-charge"}, cal)[0] == 400
x = run("first-repeat-charge", slow, cal); assert x["slow"]["why"] == "slow" and not x["passed"]
assert not call("state", cookie=cal)[1]["progress"]["first-repeat-charge"]["solved_on"]
a = call("accept", {"id": "first-repeat-charge"}, cal)[1]; assert a["due"] == "2027-07-21", a["due"]
assert run("first-repeat-charge", ANS["first-repeat-charge"], cal)["ask"]["answer"] == "O(n)"
# a database from the first release still opens
old = sqlite3.connect(store.DB); old.execute("alter table progress drop column base"); old.execute("drop table picks"); old.commit(); store.init()
assert call("state", cookie=cal)[0] == 200
# missed days wait, and profiles are separate
b = call("state", cookie=ben)[1]; assert b["today"]["day"] == 1 and not b["progress"]
call("settings", {"pace": "open"}, ben); assert all(p["open"] for p in call("state", cookie=ben)[1]["problems"])
assert call("settings", {"remind_at": "25:00"}, ben)[0] == 400
call("logout", {}, ben); assert call("state", cookie=ben)[1]["user"] is None
r = run("busiest-stretch", "def busiest(reqs, k):\n    while True: pass"); assert "Stopped after" in r["results"][0]["error"]
print("all 84 days pass with every rating %r. Reviews: %d in total, by week %s" % (RATE, reviews, [sum(load[i:i+7]) for i in range(0, 84, 7)]))
