"""Checks every problem and writes data/content.json. Run after editing anything in content/."""
import json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import runner
from content import problems_a, problems_b
from content._p import ALL
bad = 0
for p in ALL:
    p["extra"] = p["id"] in problems_b.EXTRAS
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
if bad: sys.exit("%d problems to fix" % bad)
out = {"problems": ALL}
try:
    from content import lessons, companies, quiz
    out.update(lessons=lessons.LESSONS, companies=companies.COMPANIES, quiz=quiz.QUIZ)
except ImportError as e: print("skipping", e)
os.makedirs(os.path.join(ROOT, "data"), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, "data", "content.json"), "w"), ensure_ascii=False)
print(len(ALL), "problems written")
