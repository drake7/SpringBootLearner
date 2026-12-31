"""Checks every problem and writes data/content.json. Run after editing anything in content/."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import runner
from content import problems_a, problems_b, problems_c, checks
from content._p import ALL
bad = 0
for p in ALL:
    p["extra"] = p["id"] in problems_b.EXTRAS or p["id"] in problems_c.IDS
    r = runner.run(p, "python", p["py"], p["tests"], [0] * len(p["tests"]))
    if r["compile"]: print(p["id"], r["compile"]); bad += 1; continue
    exp = []
    for i, x in enumerate(r["results"]):
        if x["error"]: print(p["id"], i, x["error"]); bad += 1
        exp.append(x["got"])
    if len(exp) != len(p["tests"]): print(p["id"], "missing results"); bad += 1
    for i, w in enumerate(p.pop("want")):
        if not runner.same(exp[i], w, p["cmp"]): print(p["id"], i, "hand-written answer", w, "but solution gives", exp[i]); bad += 1
    p["expected"] = exp
    p["starter"] = {l: runner.starter(p, l) for l in ("java", "python")}
    p["taught"] = p["id"] in checks.TAUGHT
    if p["id"] in checks.SPEED:
        make, py, java, goal, nudge = checks.SPEED[p["id"]]
        p["speed"] = {"make": make, "n": {"python": py, "java": java}, "goal": goal, "nudge": nudge}
    if p["id"] in checks.COST:
        answer, options = checks.COST[p["id"]]; assert answer in options and len(set(options)) == 4, p["id"]
        p["ask"] = {"answer": answer, "options": options, "scan": p["id"] in checks.SCAN_NOTE}
if bad: sys.exit("%d problems to fix" % bad)
out = {"problems": ALL}
try:
    from content import lessons, companies, quiz, more, approach
    for l in lessons.LESSONS:
        w = l["week"]
        l.update(id=w, work=[x if isinstance(x, str) else {"text": x[0], "java": x[1], "py": x[2]} for x in more.WORK[w]],
                 tools={"java": more.TOOLS[w][0], "py": more.TOOLS[w][1]}, check=more.CHECK[w])
    for x in lessons.LESSONS + more.IDEAS:
        for q, opts, a, why in x["check"]: assert 0 <= a < len(opts) and len(set(opts)) == len(opts), q
    # one recap pool: name-the-pattern, cost questions, and lesson checks that come back later
    pool = [dict(q, kind="pattern") for q in quiz.QUIZ] + [dict(q, kind="choice") for q in more.EXTRA]
    pool += [dict(week=x["week"], q=q, options=o, a=a, why=y, kind="choice", late=True) for x in lessons.LESSONS + more.IDEAS for q, o, a, y in x["check"]]
    out.update(lessons=lessons.LESSONS, ideas=more.IDEAS, companies=companies.COMPANIES, quiz=pool, approach=approach.APPROACH)
except ImportError as e: print("skipping", e)
os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "data", "content.json"), "w"), ensure_ascii=False)
print(len(ALL), "problems written")
