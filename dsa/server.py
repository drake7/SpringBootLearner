#!/usr/bin/env python3
"""DSA Daily. Run `python3 server.py`, then open http://localhost:4321. Needs Python 3.9+, nothing to install."""
import datetime as dt, json, mimetypes, os, random, re, sys, threading, traceback, webbrowser
from http.cookies import SimpleCookie
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import plan, reminders, runner, store

ROOT = os.path.dirname(os.path.abspath(__file__))
WEB = os.path.join(ROOT, "web")
PORT = int(os.environ.get("PORT", 4321))
with open(os.path.join(ROOT, "data", "content.json"), encoding="utf-8") as f: C = json.load(f)
PROBLEMS = {p["id"]: p for p in C["problems"]}
PLAN = plan.build(C["problems"], C["ideas"])
TITLES = {str(l["id"]): l["title"] for l in C["lessons"] + C["ideas"]}
IDEA_FOR = {i["before"]: {"id": i["id"], "title": i["title"]} for i in C["ideas"]}
OPENS = {}
for d in PLAN:
    for t in d["tasks"]:
        if t["type"] in ("problem", "mock"): OPENS.setdefault(t["id"], d["day"])
RUNS = threading.Semaphore(3)
def today(): return os.environ.get("DSA_TODAY") or dt.date.today().isoformat()

class Oops(Exception):
    def __init__(self, msg, code=400): self.msg, self.code = msg, code

# ------------------------------------------------------------------ plan state
def completed(c, u): return {r["day"]: r["done_on"] for r in c.execute("select day, done_on from days where user=?", (u["id"],))}
def progress(c, u): return {r["problem"]: dict(r) for r in c.execute("select * from progress where user=?", (u["id"],))}
def current(c, u): return plan.open_day(completed(c, u), today())
def is_open(u, day, pid): return u["pace"] == "open" or OPENS[pid] <= day
def picks(c, u, day, prog):
    """Today's reviews. Chosen once per plan day, so the list doesn't shift while you work through it."""
    want = sum(t.get("count", 0) for t in PLAN[day - 1]["tasks"])
    if not want: return []
    q = "select problem, done from picks where user=? and day=? order by rowid"
    if not c.execute("select 1 from picks where user=? and day=?", (u["id"], day)).fetchone():
        chosen = plan.pick_reviews(prog, want, today()) or [""]      # an empty row remembers that nothing was ready
        c.executemany("insert into picks(user,day,problem,done) values(?,?,?,?)", [(u["id"], day, p, int(not p)) for p in chosen])
    return [dict(r) for r in c.execute(q, (u["id"], day)) if r["problem"]]

def refresh(c, u):
    """Works out today's tasks and closes the day when they're all done."""
    comp, day, prog = completed(c, u), current(c, u), progress(c, u)
    ticked = {r["key"] for r in c.execute("select key from tasks where user=? and day=?", (u["id"], day))}
    chosen = picks(c, u, day, prog)
    due = [p["problem"] for p in chosen if not p["done"]]
    tasks = []
    for t in PLAN[day - 1]["tasks"]:
        if t["type"] == "problem": done = bool(prog.get(t["id"], {}).get("solved_on"))
        elif t["type"] == "review": done = not due or day in comp
        else: done = t["key"] in ticked
        tasks.append(dict(t, done=done or day in comp))
    if day not in comp and all(t["done"] for t in tasks):
        c.execute("insert or ignore into days values(?,?,?)", (u["id"], day, today()))
        comp[day] = today()
    left = next((t for t in tasks if not t["done"]), None)
    label = {"lesson": lambda t: "Lesson: " + TITLES[str(t["id"])], "problem": lambda t: PROBLEMS[t["id"]]["title"],
             "mock": lambda t: "Mock interview", "quiz": lambda t: "Pattern recap", "review": lambda t: "Reviews"}
    nxt = "Day %d: %s" % (day, label[left["type"]](left)) if left else ""
    if nxt != u["next_up"]: c.execute("update users set next_up=? where id=?", (nxt, u["id"]))
    return {"day": day, "week": PLAN[day - 1]["week"], "tasks": tasks, "finished": day in comp, "completed": comp,
            "due": due, "reviews": chosen}

def touch(c, u): c.execute("insert or ignore into active values(?,?)", (u["id"], today()))
def row(c, u, pid): c.execute("insert or ignore into progress(user,problem) values(?,?)", (u["id"], pid))
def need_problem(c, u, pid):
    p = PROBLEMS.get(pid)
    if not p: raise Oops("That problem doesn't exist.", 404)
    if not is_open(u, current(c, u), pid): raise Oops("This problem opens on day %d." % OPENS[pid], 403)
    return p

# ------------------------------------------------------------------ api
def public_user(u): return {k: u[k] for k in ("name", "goal", "lang", "pace", "remind", "remind_at", "created")}

def state(c, u):
    day = current(c, u)
    r = refresh(c, u)
    prog = progress(c, u)
    dates = [x["date"] for x in c.execute("select date from active where user=?", (u["id"],))]
    keep = ("solved_on", "attempts", "hints", "saw_solution", "due", "rating")
    return {"user": public_user(u), "today": dict(r, date=today()), "streak": plan.streak(dates, today()), "active": dates,
            "progress": {k: {f: v[f] for f in keep} for k, v in prog.items()},
            "problems": [dict({k: p[k] for k in ("id", "title", "level", "topic", "week", "extra")}, opens=OPENS[p["id"]], open=is_open(u, day, p["id"])) for p in C["problems"]],
            "mocks": [dict(m) for m in c.execute("select day,problem,date,passed,minutes from mocks where user=? order by id", (u["id"],))]}

def signup(c, b):
    name, pw = str(b.get("name", "")).strip(), str(b.get("password", ""))
    if not 1 <= len(name) <= 40: raise Oops("Enter a name up to 40 characters.")
    if len(pw) < 6: raise Oops("Use at least 6 characters for the password.")
    if c.execute("select 1 from users where name=?", (name,)).fetchone(): raise Oops("That name is taken on this computer. Sign in, or choose another.")
    salt, h = store.make_hash(pw)
    lang = b.get("lang") if b.get("lang") in ("java", "python") else "java"
    uid = c.execute("insert into users(name,salt,hash,created,goal,lang) values(?,?,?,?,?,?)", (name, salt, h, today(), str(b.get("goal", ""))[:120], lang)).lastrowid
    return store.new_session(c, uid)
def login(c, b):
    r = c.execute("select * from users where name=?", (str(b.get("name", "")).strip(),)).fetchone()
    if not r or not store.check_pw(r, str(b.get("password", ""))): raise Oops("That name and password don't match.", 401)
    return store.new_session(c, r["id"])

def get_problem(c, u, b):
    p = need_problem(c, u, b["id"])
    pr = progress(c, u).get(p["id"], {})
    names = [n for n, _ in p["sig"]["params"]] if p["kind"] == "fn" else None
    out = {k: p[k] for k in ("id", "title", "level", "topic", "week", "text", "kind", "starter", "cmp", "taught")}
    out.update(names=names, cls=p.get("cls"), examples=[{"in": t, "out": e} for t, e in list(zip(p["tests"], p["expected"]))[:2]], tests=len(p["tests"]), hints=p["hints"][:pr.get("hints", 0)],
        note=pr.get("note", ""), solved=pr.get("solved_on"), saw=pr.get("saw_solution", 0), due=pr.get("due"), hint_count=len(p["hints"]), idea=IDEA_FOR.get(p["id"]),
        drafts={r["lang"]: r["code"] for r in c.execute("select lang,code from drafts where user=? and problem=?", (u["id"], p["id"]))},
        companies=[x["name"] for x in C["companies"] if p["id"] in x["focus"]])
    return out
def draft(c, u, b):
    p = need_problem(c, u, b["id"])
    if b["lang"] not in ("java", "python"): raise Oops("Unknown language.")
    c.execute("insert or replace into drafts values(?,?,?,?)", (u["id"], p["id"], b["lang"], str(b["code"])[:50000]))
def note(c, u, b):
    p = need_problem(c, u, b["id"]); row(c, u, p["id"])
    c.execute("update progress set note=? where user=? and problem=?", (str(b["note"])[:5000], u["id"], p["id"]))
def hint(c, u, b):
    p = need_problem(c, u, b["id"]); row(c, u, p["id"])
    c.execute("update progress set hints=min(hints+1,?) where user=? and problem=?", (len(p["hints"]), u["id"], p["id"]))
    return {"hints": p["hints"][:progress(c, u)[p["id"]]["hints"]]}
def solution(c, u, b):
    p = need_problem(c, u, b["id"]); row(c, u, p["id"])
    c.execute("update progress set saw_solution=1 where user=? and problem=? and solved_on is null", (u["id"], p["id"]))
    return {k: p[k] for k in ("why", "cost", "py", "java")}
def run(c, u, b):
    p, lang, code = need_problem(c, u, b["id"]), b["lang"], str(b["code"])[:50000]
    if lang not in ("java", "python"): raise Oops("Unknown language.")
    draft(c, u, b); c.commit()
    n = len(p["tests"]) if b.get("submit") else 2
    with RUNS: r = runner.run(p, lang, code, p["tests"][:n], p["expected"][:n])
    for i, x in enumerate(r["results"]):
        x["want"], x["input"] = p["expected"][i], p["tests"][i]
        for k in ("want", "got", "input"):
            s = json.dumps(x[k])
            x[k] = s if len(s) <= 700 else s[:700] + " … (%d characters)" % len(s)
    r["total"], r["submit"] = n, bool(b.get("submit"))
    r["passed"] = not r["compile"] and len(r["results"]) == n and all(x["ok"] for x in r["results"])
    if r["passed"] and b.get("submit"):
        with RUNS: r["slow"] = runner.too_slow(p, lang, code)
        r["passed"] = not r["slow"]
        if r["passed"]: r["ask"] = p.get("ask")
    touch(c, u)
    if b.get("submit"):
        row(c, u, p["id"])
        c.execute("update progress set attempts=attempts+1, passes=passes+? where user=? and problem=?", (int(r["passed"]), u["id"], p["id"]))
        c.execute("update progress set slow_ok=? where user=? and problem=?", (int(bool(r.get("slow")) and r["slow"]["why"] == "slow"), u["id"], p["id"]))
        if r["passed"]: solved(c, u, p["id"], "again" if progress(c, u)[p["id"]]["saw_solution"] and not progress(c, u)[p["id"]]["solved_on"] else "good")
    r["day"] = refresh(c, u)
    return r
def solved(c, u, pid, rating):
    """Books a solve. The rating is a guess until the learner gives one. Extra practice on the same day doesn't stretch the gap."""
    old = progress(c, u)[pid]
    base = old["base"] if old["last_on"] == today() else old["gap"]
    gap, due = plan.next_review(base, rating, today())
    c.execute("update progress set solved_on=coalesce(solved_on,?), last_on=?, base=?, gap=?, due=? where user=? and problem=?", (today(), today(), base, gap, due, u["id"], pid))
    c.execute("update picks set done=1 where user=? and problem=? and day=?", (u["id"], pid, current(c, u)))
def accept(c, u, b):
    """A correct but slow answer can count for today. It comes back tomorrow."""
    pr = progress(c, u).get(b["id"])
    if not pr or not pr["slow_ok"]: raise Oops("Submit a working answer first.")
    solved(c, u, b["id"], "again")
    c.execute("update progress set slow_ok=0, rating='again' where user=? and problem=?", (u["id"], b["id"]))
    return {"day": refresh(c, u), "due": progress(c, u)[b["id"]]["due"]}
def rate(c, u, b):
    if b["rating"] not in plan.NEXT: raise Oops("Unknown rating.")
    pr = progress(c, u).get(b["id"])
    if not pr or not pr["solved_on"]: raise Oops("Solve it first.")
    gap, due = plan.next_review(pr["base"], b["rating"], today())
    c.execute("update progress set gap=?, due=?, rating=? where user=? and problem=?", (gap, due, b["rating"], u["id"], b["id"]))
    refresh(c, u)
    return {"due": due, "days": gap}
def tick(c, u, b):
    day = current(c, u)
    t = next((t for t in PLAN[day - 1]["tasks"] if t["key"] == b["key"]), None)
    if t and t["type"] in ("lesson", "quiz"):
        c.execute("insert or ignore into tasks values(?,?,?,?)", (u["id"], day, t["key"], today())); touch(c, u)
    return refresh(c, u)
def mock(c, u, b):
    p, day = need_problem(c, u, b["id"]), current(c, u)
    c.execute("insert into mocks(user,day,problem,date,passed,minutes) values(?,?,?,?,?,?)", (u["id"], day, p["id"], today(), int(bool(b.get("passed"))), max(0, min(999, int(b.get("minutes", 0))))))
    t = next((t for t in PLAN[day - 1]["tasks"] if t["type"] == "mock" and t["id"] == p["id"]), None)
    if t: c.execute("insert or ignore into tasks values(?,?,?,?)", (u["id"], day, t["key"], today()))
    touch(c, u)
    return refresh(c, u)
def quiz(c, u, b):
    return {"questions": plan.recap(C["quiz"], current(c, u), random)}
def settings(c, u, b):
    s = {k: b[k] for k in ("lang", "pace", "remind", "remind_at", "goal") if k in b}
    if s.get("lang", "java") not in ("java", "python") or s.get("pace", "daily") not in ("daily", "open"): raise Oops("Unknown setting.")
    if "remind_at" in s and not re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", str(s["remind_at"])): raise Oops("Pick a time like 18:00.")
    if "remind" in s: s["remind"] = int(bool(s["remind"]))
    if "goal" in s: s["goal"] = str(s["goal"])[:120]
    for k, v in s.items(): c.execute("update users set %s=? where id=?" % k, (v, u["id"]))   # keys come from the fixed list above
    if "remind_at" in s or "remind" in s: c.execute("update users set last_reminded='' where id=?", (u["id"],))
def remind(c, u, b):
    try:
        if b["action"] == "on": reminders.install()
        elif b["action"] == "off": reminders.uninstall()
        elif b["action"] == "test": reminders.notify("DSA Daily", u["next_up"] or "Reminders are working.")
    except Exception as e: raise Oops(str(e))
    return {"installed": reminders.installed()}
ACTIONS = dict(problem=get_problem, draft=draft, note=note, hint=hint, solution=solution, run=run, rate=rate, tick=tick, mock=mock, quiz=quiz, accept=accept, settings=settings, remind=remind)

class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    def log_message(self, *a): pass
    def send(self, code, body, kind="application/json; charset=utf-8", extra=()):
        if not isinstance(body, bytes): body = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        for k, v in (("Content-Type", kind), ("Content-Length", str(len(body))), ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
                     ("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"), *extra): self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)
    def local(self):
        """This server runs code, so only pages from this site may talk to it."""
        port = self.server.server_address[1]
        hosts = ("localhost:%d" % port, "127.0.0.1:%d" % port)
        origin = self.headers.get("Origin")
        return self.headers.get("Host") in hosts and (origin is None or origin in ["http://" + h for h in hosts])
    def token(self):
        try: m = SimpleCookie(self.headers.get("Cookie", "")).get("dsa")
        except Exception: return None
        return m.value if m else None
    def do_GET(self):
        if not self.local(): return self.send(403, {"error": "Open this site at http://localhost:%d" % PORT})
        path = self.path.split("?")[0]
        if path.startswith("/api/"): return self.api(path[5:], None)
        full = os.path.realpath(os.path.join(WEB, path.lstrip("/") or "index.html"))
        if not full.startswith(os.path.realpath(WEB) + os.sep) or not os.path.isfile(full): return self.send(404, {"error": "Not found"})
        with open(full, "rb") as f: self.send(200, f.read(), {".js": "text/javascript", ".woff2": "font/woff2"}.get(os.path.splitext(full)[1]) or mimetypes.guess_type(full)[0] or "application/octet-stream")
    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > 500000: self.close_connection = True; return self.send(413, {"error": "Too large"})
        raw = self.rfile.read(n)
        if not self.local() or "application/json" not in self.headers.get("Content-Type", ""): return self.send(403, {"error": "Blocked"})
        try: body = json.loads(raw or b"{}"); assert isinstance(body, dict)
        except Exception: return self.send(400, {"error": "Bad request"})
        self.api(self.path[5:] if self.path.startswith("/api/") else "", body)
    def api(self, name, body):
        c = store.connect()
        try:
            extra, tok, u = (), self.token(), None
            cookie = lambda t, age: (("Set-Cookie", "dsa=%s; Path=/; HttpOnly; SameSite=Strict; Max-Age=%d" % (t, age)),)
            u = store.session_user(c, tok)
            if body is None:
                if name != "state": raise Oops("Not found", 404)
                if u: out = state(c, u)
                else: out = {"user": None, "names": [r["name"] for r in c.execute("select name from users order by id")]}
                out["static"] = {"lessons": C["lessons"], "ideas": C["ideas"], "approach": C["approach"], "companies": C["companies"], "plan": PLAN, "minutes": plan.MOCK_MINUTES}
                out["env"] = {"java": bool(runner.java_home()), "mac": sys.platform == "darwin", "reminders": reminders.installed()}
            elif name in ("signup", "login"):
                extra, out = cookie((signup if name == "signup" else login)(c, body), 31536000), {}
            elif not u: raise Oops("Sign in first.", 401)
            elif name == "logout": store.end_session(c, tok); extra, out = cookie("", 0), {}
            elif name in ACTIONS: out = ACTIONS[name](c, u, body) or {}
            else: raise Oops("Not found", 404)
            c.commit()
            self.send(200, out, extra=extra)
        except Oops as e: c.rollback(); self.send(e.code, {"error": e.msg})
        except (KeyError, TypeError, ValueError): c.rollback(); traceback.print_exc(); self.send(400, {"error": "Bad request"})
        except (BrokenPipeError, ConnectionResetError): pass
        except Exception: c.rollback(); traceback.print_exc(); self.send(500, {"error": "Something broke in the server. Its terminal window has the details."})
        finally: c.close()

if __name__ == "__main__":
    store.init()
    try: srv = ThreadingHTTPServer(("127.0.0.1", PORT), Handler)
    except OSError: sys.exit("Port %d is busy. The site may already be running: open http://localhost:%d, or start with PORT=4322 python3 server.py" % (PORT, PORT))
    url = "http://localhost:%d" % PORT
    print("DSA Daily is running at %s\nKeep this window open. Press Control-C to stop." % url)
    if "--open" in sys.argv: threading.Timer(0.6, webbrowser.open, [url]).start()
    try: srv.serve_forever()
    except KeyboardInterrupt: print("\nStopped.")
