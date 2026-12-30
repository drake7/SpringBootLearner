"""Builds docs/, the browser-only copy that GitHub Pages serves. Run after build_content.py."""
import json, os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
import plan, runner
PYODIDE = "314.0.8"
out = os.path.join(ROOT, "docs")
shutil.copytree(os.path.join(ROOT, "web"), out, dirs_exist_ok=True)
C = json.load(open(os.path.join(ROOT, "data", "content.json"), encoding="utf-8"))
C.update(plan=plan.build(C["problems"], C["ideas"]), minutes=plan.MOCK_MINUTES, driver=runner.PY_DRIVER.replace("sys.setrecursionlimit(20000)", "sys.setrecursionlimit(1500)"))
json.dump(C, open(os.path.join(out, "site.json"), "w", encoding="utf-8"), ensure_ascii=False)
def edit(name, a, b):
    p = os.path.join(out, name); s = open(p, encoding="utf-8").read(); assert a in s
    open(p, "w", encoding="utf-8").write(s.replace(a, b))
edit("static-api.js", "@@PYODIDE@", "@" + PYODIDE)
edit("index.html", '<script src="app.js">', '<script src="static-api.js"></script><script src="app.js">')
open(os.path.join(out, ".nojekyll"), "w").close()
print("docs/ is ready")
