"""Every model answer must pass its own tests in both languages, and blank starters must run and fail."""
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import runner
C = json.load(open(os.path.join(ROOT, "data", "content.json")))
def check(a):
    p, lang = a
    r = runner.run(p, lang, p["java" if lang == "java" else "py"], p["tests"], p["expected"])
    s = runner.run(p, lang, p["starter"][lang], p["tests"], p["expected"])
    ok = not r["compile"] and len(r["results"]) == len(p["tests"]) and all(x["ok"] for x in r["results"])
    ok2 = not s["compile"] and not all(x["ok"] for x in s["results"])
    return p["id"], lang, ok, ok2, r if not ok else s if not ok2 else None
jobs = [(p, l) for p in C["problems"] for l in ("python", "java")]
fails = 0
with ThreadPoolExecutor(4) as ex:
    for id, lang, ok, ok2, r in ex.map(check, jobs):
        if not (ok and ok2): fails += 1; print("FAIL", id, lang, ok, ok2, json.dumps(r)[:600])
print("%d checks, %d failed" % (len(jobs), fails)); sys.exit(bool(fails))
