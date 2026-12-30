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
reviews = 0
for n in range(84):
    day(n); st = call("state", cookie=ana)[1]
    assert st["today"]["day"] == n + 1, (n, st["today"]["day"])
    if n == 1: assert "Ana" in remind()
    for id in st["today"]["due"]: assert run(id, ANS[id])["passed"]; call("rate", {"id": id, "rating": "good"}, ana); reviews += 1
    for t in st["today"]["tasks"]:
        if t["type"] == "problem": assert run(t["id"], ANS[t["id"]])["passed"]; assert call("rate", {"id": t["id"], "rating": "good"}, ana)[0] == 200
        elif t["type"] in ("lesson", "quiz"): call("tick", {"key": t["key"]}, ana)
        elif t["type"] == "mock": assert run(t["id"], ANS[t["id"]])["passed"]; call("mock", {"id": t["id"], "passed": True, "minutes": 20}, ana)
        if t["type"] == "quiz": assert 3 <= len(call("quiz", {}, ana)[1]["questions"]) <= 6
    st = call("state", cookie=ana)[1]; assert st["today"]["finished"] and st["today"]["day"] == n + 1, (n, st["today"])
    assert "Ana" not in remind()
assert st["streak"] == 84 and all(p["open"] for p in st["problems"]) and len(st["mocks"]) == 12
# missed days wait, and profiles are separate
b = call("state", cookie=ben)[1]; assert b["today"]["day"] == 1 and not b["progress"]
call("settings", {"pace": "open"}, ben); assert all(p["open"] for p in call("state", cookie=ben)[1]["problems"])
assert call("settings", {"remind_at": "25:00"}, ben)[0] == 400
call("logout", {}, ben); assert call("state", cookie=ben)[1]["user"] is None
r = run("busiest-stretch", "def busiest(reqs, k):\n    while True: pass"); assert "Stopped after" in r["results"][0]["error"]
print("all 84 days pass, %d reviews along the way" % reviews)
