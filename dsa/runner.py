"""Runs a learner's Python or Java code against a problem's tests in a child process.

This is for your own code on your own machine. It limits time and output, but it is not a sandbox.
"""
import json, os, random, re, shutil, signal, subprocess, sys, tempfile

TIME_LIMIT = 10
JAVA_TYPES = {"int":"int","long":"long","bool":"boolean","str":"String","void":"void","int[]":"int[]","str[]":"String[]",
    "int[][]":"int[][]","List":"ListNode","Tree":"TreeNode","L<int>":"List<Integer>","L<str>":"List<String>",
    "L<L<int>>":"List<List<Integer>>","L<L<str>>":"List<List<String>>"}
PY_TYPES = {"int":"int","long":"int","bool":"bool","str":"str","void":"None","int[]":"List[int]","str[]":"List[str]",
    "int[][]":"List[List[int]]","List":"Optional[ListNode]","Tree":"Optional[TreeNode]","L<int>":"List[int]",
    "L<str>":"List[str]","L<L<int>>":"List[List[int]]","L<L<str>>":"List[List[str]]"}
JAVA_IMPORTS = "import java.util.*;\nimport java.util.function.*;\nimport java.util.stream.*;\n"

def snake(name):
    return re.sub(r"(?<!^)([A-Z])", r"_\1", name).lower()

# ------------------------------------------------------------------ starter code
def starter(p, lang):
    if lang == "python":
        def args(ps): return "".join(", %s: %s" % (n, PY_TYPES[t]) for n, t in ps)
        if p["kind"] == "fn":
            s = p["sig"]
            return "def %s(%s) -> %s:\n    # Write your solution here\n    pass\n" % (snake(s["name"]), args(s["params"])[2:], PY_TYPES[s["ret"]])
        out = "class %s:\n    def __init__(self%s):\n        pass\n" % (p["cls"], args(p["ctor"]))
        for m in p["methods"]:
            out += "\n    def %s(self%s) -> %s:\n        pass\n" % (snake(m["name"]), args(m["params"]), PY_TYPES[m["ret"]])
        return out
    def args(ps): return ", ".join("%s %s" % (JAVA_TYPES[t], n) for n, t in ps)
    def empty(t):
        return {"void":"", "int":"        return 0;\n", "long":"        return 0;\n", "bool":"        return false;\n"}.get(t, "        return null;\n")
    if p["kind"] == "fn":
        s = p["sig"]
        return "class Solution {\n    %s %s(%s) {\n        // Write your solution here\n%s    }\n}\n" % (JAVA_TYPES[s["ret"]], s["name"], args(s["params"]), empty(s["ret"]))
    out = "class %s {\n    %s(%s) {\n    }\n" % (p["cls"], p["cls"], args(p["ctor"]))
    for m in p["methods"]:
        out += "\n    %s %s(%s) {\n%s    }\n" % (JAVA_TYPES[m["ret"]], m["name"], args(m["params"]), empty(m["ret"]))
    return out + "}\n"

# ------------------------------------------------------------------ python
PY_DRIVER = r'''
import json, sys, traceback
from typing import *
class ListNode:
    def __init__(self, val=0, next=None): self.val, self.next = val, next
class TreeNode:
    def __init__(self, val=0, left=None, right=None): self.val, self.left, self.right = val, left, right
def to_list(v):
    d = t = ListNode()
    for x in v: t.next = ListNode(x); t = t.next
    return d.next
def to_tree(v):
    if not v: return None
    it = iter(v); root = TreeNode(next(it)); q = [root]
    for n in q:
        for side in ("left", "right"):
            x = next(it, None)
            if x is not None: c = TreeNode(x); setattr(n, side, c); q.append(c)
    return root
def dump(v):
    if isinstance(v, ListNode):
        out = []
        while v is not None and len(out) < 5000: out.append(v.val); v = v.next
        return out
    if isinstance(v, TreeNode):
        out, q = [], [v]
        for n in q:
            out.append(n.val if n else None)
            if n: q += [n.left, n.right]
        while out and out[-1] is None: out.pop()
        return out
    if isinstance(v, (list, tuple)): return [dump(x) for x in v]
    if isinstance(v, (set, frozenset)): return [dump(x) for x in v]
    if v is None or isinstance(v, (bool, int, float, str)): return v
    return repr(v)
def arg(v, t): return to_list(v) if t == "List" else to_tree(v) if t == "Tree" else v
def trouble():
    et, e, tb = sys.exc_info()
    lines = [f.lineno for f in traceback.extract_tb(tb) if f.filename == "solution.py"]
    if isinstance(e, SyntaxError) and e.filename == "solution.py": lines = [e.lineno]
    return "%s: %s%s" % (et.__name__, e, " (line %s)" % lines[-1] if lines else "")
job = json.load(open(sys.argv[1])); out = open(sys.argv[2], "w")
def emit(o): out.write(json.dumps(o) + "\n"); out.flush()
sys.setrecursionlimit(20000)
ns = {k: v for k, v in globals().items() if k in ("ListNode", "TreeNode") or k in __import__("typing").__all__}
ns["__name__"] = "solution"
try:
    exec(compile(open(sys.argv[3]).read(), "solution.py", "exec"), ns)
    entry = ns.get(job["entry"])
    if entry is None: raise NameError("Keep the name %s so the tests can find it" % job["entry"])
except BaseException:
    emit({"compile": trouble()}); sys.exit(0)
if "speed" in job:
    import random, time
    def big(): return eval(job["speed"], {"N": job["n"], "rnd": random.Random(5)})
    def flat(v): return sorted(json.dumps(sorted(x)) for x in v) if job["cmp"] == "deep" else v
    model = {}; exec(job["model"], model)
    args = big()
    emit({"ready": 1})
    try: got = dump(entry(*args))
    except BaseException: emit({"error": trouble()})
    else: emit({"right": flat(got) == flat(dump(model[job["entry"]](*big())))})
    sys.exit(0)
for t in job["tests"]:
    try:
        if job["kind"] == "fn":
            r = entry(*[arg(v, ty) for v, ty in zip(t, job["types"])])
            emit({"got": [] if r is None and job["ret"] in ("List", "Tree") else dump(r)})
        else:
            o = entry(*t[0]); res = [None]
            for name, a in t[1:]:
                r = getattr(o, job["names"][name])(*a)
                res.append(None if job["rets"][name] == "void" else dump(r))
            emit({"got": res[1:]})
    except BaseException:
        emit({"error": trouble()})
'''

def _python_job(p, code, tests, d, speed=False):
    job = {"kind": p["kind"], "tests": tests}
    if speed: job.update(speed=p["speed"]["make"], n=p["speed"]["n"]["python"], model=p["py"], cmp=p["cmp"])
    if p["kind"] == "fn":
        job.update(entry=snake(p["sig"]["name"]), types=[t for _, t in p["sig"]["params"]], ret=p["sig"]["ret"])
    else:
        job.update(entry=p["cls"], names={m["name"]: snake(m["name"]) for m in p["methods"]}, rets={m["name"]: m["ret"] for m in p["methods"]})
    for name, body in (("driver.py", PY_DRIVER), ("solution.py", code), ("job.json", json.dumps(job))):
        with open(os.path.join(d, name), "w", encoding="utf-8") as f: f.write(body)
    return [sys.executable, "-X", "utf8", "driver.py", "job.json", "out.jsonl", "solution.py"]

# ------------------------------------------------------------------ java
JAVA_SUPPORT = r'''
class ListNode { int val; ListNode next; ListNode() {} ListNode(int v) { val = v; } ListNode(int v, ListNode n) { val = v; next = n; } }
class TreeNode { int val; TreeNode left, right; TreeNode() {} TreeNode(int v) { val = v; } TreeNode(int v, TreeNode l, TreeNode r) { val = v; left = l; right = r; } }
class Dsa_ {
    static ListNode list(int... v) { ListNode d = new ListNode(), t = d; for (int x : v) { t.next = new ListNode(x); t = t.next; } return d.next; }
    static TreeNode tree(Integer... v) {
        if (v.length == 0) return null;
        TreeNode root = new TreeNode(v[0]); List<TreeNode> q = new ArrayList<>(); q.add(root);
        int i = 1;
        for (int h = 0; h < q.size() && i < v.length; h++) {
            if (v[i] != null) { q.get(h).left = new TreeNode(v[i]); q.add(q.get(h).left); } i++;
            if (i < v.length && v[i] != null) { q.get(h).right = new TreeNode(v[i]); q.add(q.get(h).right); } i++;
        }
        return root;
    }
    static String js(Object o) {
        if (o == null) return "null";
        if (o instanceof String || o instanceof Character) {
            StringBuilder b = new StringBuilder("\"");
            for (char c : o.toString().toCharArray()) {
                if (c == '"' || c == '\\') b.append('\\').append(c);
                else if (c < 32 || c > 126) b.append(String.format("\\u%04x", (int) c));
                else b.append(c);
            }
            return b.append('"').toString();
        }
        if (o instanceof ListNode) { List<Object> l = new ArrayList<>(); for (ListNode n = (ListNode) o; n != null && l.size() < 5000; n = n.next) l.add(n.val); return js(l); }
        if (o instanceof TreeNode) {
            List<TreeNode> q = new ArrayList<>(); List<Object> l = new ArrayList<>(); q.add((TreeNode) o);
            for (int i = 0; i < q.size(); i++) { TreeNode n = q.get(i); l.add(n == null ? null : n.val); if (n != null) { q.add(n.left); q.add(n.right); } }
            while (l.get(l.size() - 1) == null) l.remove(l.size() - 1);
            return js(l);
        }
        if (o.getClass().isArray()) { List<Object> l = new ArrayList<>(); for (int i = 0; i < java.lang.reflect.Array.getLength(o); i++) l.add(java.lang.reflect.Array.get(o, i)); return js(l); }
        if (o instanceof Collection) { StringJoiner j = new StringJoiner(",", "[", "]"); for (Object x : (Collection<?>) o) j.add(js(x)); return j.toString(); }
        return o.toString();
    }
    static String trouble(Throwable t) {
        String at = "";
        for (StackTraceElement e : t.getStackTrace()) if ("Solution.java".equals(e.getFileName())) { at = " (line " + (e.getLineNumber() - LINES) + ")"; break; }
        return t.getClass().getSimpleName() + (t.getMessage() == null ? "" : ": " + t.getMessage()) + at;
    }
    static final int LINES = @LINES@;
    // big inputs come from a file, because Java limits how much data a method may contain
    static int[] ints(String s) { if (s.isEmpty()) return new int[0]; String[] p = s.split(","); int[] a = new int[p.length]; for (int i = 0; i < a.length; i++) a[i] = Integer.parseInt(p[i]); return a; }
    static int[][] rows(String s) { String[] p = s.split(";", -1); int[][] a = new int[p.length][]; for (int i = 0; i < a.length; i++) a[i] = ints(p[i]); return a; }
    static List<String> lines() { try { return java.nio.file.Files.readAllLines(java.nio.file.Paths.get("big.txt"), java.nio.charset.StandardCharsets.UTF_8); } catch (java.io.IOException e) { throw new RuntimeException(e); } }
}
'''

def _jlit(v, t):
    if t == "str": return json.dumps(v).replace("\\/", "/")
    if t == "bool": return "true" if v else "false"
    if t == "long": return "%dL" % v
    if t == "int": return str(v)
    if t == "List": return "Dsa_.list(%s)" % ",".join(map(str, v))
    if t == "Tree": return "Dsa_.tree(new Integer[]{%s})" % ",".join("null" if x is None else str(x) for x in v)
    if t.endswith("[]"):
        inner = t[:-2]
        body = ",".join(_jlit(x, inner) if not inner.endswith("[]") else "{%s}" % ",".join(map(str, x)) for x in v)
        return "new %s{%s}" % (JAVA_TYPES[t], body)
    raise ValueError(t)

def big_args(p, lang):
    return eval(p["speed"]["make"], {"N": p["speed"]["n"][lang], "rnd": random.Random(5)})     # from our own content files

_answers = {}
def big_answer(p):
    """The model answer on the Java-sized input, worked out once."""
    if p["id"] not in _answers:
        ns = {}; exec(p["py"], ns)
        _answers[p["id"]] = ns[snake(p["sig"]["name"])](*big_args(p, "java"))
    return _answers[p["id"]]

def _java_job(p, code, tests, d, speed=False):
    code = code.replace("public class ", "class ", 1) if re.search(r"^\s*public class ", code, re.M) else code
    # package lines and imports typed by the learner must sit above the class, so ours go first
    lines = JAVA_IMPORTS.count("\n")
    body = []
    if speed:
        text, get = [], []
        for i, (v, (_, ty)) in enumerate(zip(big_args(p, "java"), p["sig"]["params"])):
            text.append(";".join(",".join(map(str, r)) for r in v) if ty == "int[][]" else ",".join(map(str, v)) if ty in ("int[]", "str[]") else str(v))
            get.append({"int": "Integer.parseInt(%s)", "int[]": "Dsa_.ints(%s)", "int[][]": "Dsa_.rows(%s)", "str[]": '%s.split(",")', "str": "%s"}[ty] % ("in.get(%d)" % i))
        with open(os.path.join(d, "big.txt"), "w", encoding="utf-8") as f: f.write("\n".join(text) + "\n")
        body.append("    static String t0() { List<String> in = Dsa_.lines(); return Dsa_.js(new Solution().%s(%s)); }" % (p["sig"]["name"], ", ".join(get)))
        tests = []
    for i, t in enumerate(tests):
        if p["kind"] == "fn":
            s = p["sig"]
            call = "new Solution().%s(%s)" % (s["name"], ", ".join(_jlit(v, ty) for v, (_, ty) in zip(t, s["params"])))
            empty = ' if ("null".equals(r)) r = "[]";' if s["ret"] in ("List", "Tree") else ""
            run = "String r = Dsa_.js(%s);%s return r;" % (call, empty)
        else:
            by = {m["name"]: m for m in p["methods"]}
            run = "%s o = new %s(%s); List<Object> l = new ArrayList<>();" % (p["cls"], p["cls"], ", ".join(_jlit(v, ty) for v, (_, ty) in zip(t[0], p["ctor"])))
            for name, a in t[1:]:
                m = by[name]
                call = "o.%s(%s)" % (name, ", ".join(_jlit(v, ty) for v, (_, ty) in zip(a, m["params"])))
                run += (" %s; l.add(null);" if m["ret"] == "void" else " l.add(%s);") % call
            run += " return Dsa_.js(l);"
        body.append("    static String t%d() { %s }" % (i, run))
    calls = "\n".join('        go(out, () -> t%d());' % i for i in range(len(body)))
    main = JAVA_IMPORTS + "public class Main {\n" + "\n".join(body) + '''
    static void go(java.io.PrintWriter out, Supplier<String> s) {
        try { out.println("{\\"got\\":" + s.get() + "}"); } catch (Throwable t) { out.println("{\\"error\\":" + Dsa_.js(Dsa_.trouble(t)) + "}"); }
        out.flush();
    }
    public static void main(String[] a) throws Exception {
        java.io.PrintWriter out = new java.io.PrintWriter("out.jsonl", "UTF-8");
''' + calls + "\n        out.close(); System.out.flush(); System.exit(0);\n    }\n}\n"
    files = {"Main.java": main, "Solution.java": JAVA_IMPORTS + code, "Support.java": JAVA_IMPORTS + JAVA_SUPPORT.replace("@LINES@", str(lines))}
    for name, text in files.items():
        with open(os.path.join(d, name), "w", encoding="utf-8") as f: f.write(text)
    return lines

_java = None
def java_home():
    """Returns (javac, java) or None. macOS ships a stub `java` that only prints an error, so check that it works."""
    global _java
    if _java: return _java
    places = []
    if os.environ.get("JAVA_HOME"): places.append(os.path.join(os.environ["JAVA_HOME"], "bin"))
    if sys.platform == "darwin":
        r = subprocess.run(["/usr/libexec/java_home"], capture_output=True, text=True)
        if r.returncode == 0: places.append(os.path.join(r.stdout.strip(), "bin"))
        places += ["/opt/homebrew/opt/openjdk/bin", "/usr/local/opt/openjdk/bin"]
        for v in ("21", "17", "11"): places.append("/opt/homebrew/opt/openjdk@%s/bin" % v)
        places.append(os.path.expanduser("~/.sdkman/candidates/java/current/bin"))
    elif shutil.which("javac"): places.append(os.path.dirname(shutil.which("javac")))
    for b in places:
        javac, java = os.path.join(b, "javac"), os.path.join(b, "java")
        if os.path.exists(javac) and subprocess.run([javac, "-version"], capture_output=True).returncode == 0:
            _java = (javac, java)
            return _java
    return None

# ------------------------------------------------------------------ run
def _exec(cmd, d, limit):
    """Returns (stdout, stderr, timed_out). Output goes to files so a print loop can't fill memory."""
    with open(os.path.join(d, "stdout"), "wb") as so, open(os.path.join(d, "stderr"), "wb") as se:
        pr = subprocess.Popen(cmd, cwd=d, stdin=subprocess.DEVNULL, stdout=so, stderr=se, start_new_session=True)
        late = False
        try: pr.wait(limit)
        except subprocess.TimeoutExpired:
            late = True
            os.killpg(pr.pid, signal.SIGKILL); pr.wait()
    def head(n):
        with open(os.path.join(d, n), "rb") as f: return f.read(8000).decode("utf-8", "replace")
    err = "\n".join(l for l in head("stderr").splitlines() if not l.startswith("Picked up "))
    return head("stdout"), err, late

def norm(v, how):
    if how == "deep" and isinstance(v, list):
        return sorted((sorted(x) if isinstance(x, list) else x for x in v), key=lambda x: json.dumps(x))
    return v

def same(a, b, how):
    if how == "deep":
        try: a, b = norm(a, how), norm(b, how)
        except TypeError: return False
    return json.dumps(a) == json.dumps(b)          # keeps True and 1 apart

SPEED_LIMIT = 5
def run(p, lang, code, tests, wants):
    d = tempfile.mkdtemp(prefix="dsa-")
    try:
        if lang == "java":
            tools = java_home()
            if not tools: return {"compile": "No Java JDK was found on this computer. Install one (JDK 11 or newer), then restart the site.", "results": []}
            lines = _java_job(p, code, tests, d)
            _, err, late = _exec([tools[0], "-encoding", "UTF-8", "-nowarn", "Main.java", "Solution.java", "Support.java"], d, 30)
            if not os.path.exists(os.path.join(d, "Main.class")):
                err = re.sub(r"Solution\.java:(\d+):", lambda m: "line %d:" % (int(m.group(1)) - lines), err)
                if "Main.java" in err: err = "Keep the original class name, method names and parameter types so the tests can call your code.\n\n" + err
                return {"compile": "Compiling took too long." if late else err.strip(), "results": []}
            cmd = [tools[1], "-Xmx512m", "-Xss16m", "Main"]
        else:
            cmd = _python_job(p, code, tests, d)
        stdout, stderr, late = _exec(cmd, d, TIME_LIMIT)
        rows = []
        path = os.path.join(d, "out.jsonl")
        if os.path.exists(path):
            with open(path, encoding="utf-8") as f:
                for line in f:
                    try: rows.append(json.loads(line))
                    except ValueError: pass
        if rows and "compile" in rows[0]: return {"compile": rows[0]["compile"], "results": []}
        results = []
        for i, want in enumerate(wants):
            if i < len(rows):
                row = rows[i]
                results.append({"ok": "got" in row and same(row["got"], want, p["cmp"]), "got": row.get("got"), "error": row.get("error")})
            else:
                msg = "Stopped after %d seconds. Look for a loop that never ends, or a slower approach than needed." % TIME_LIMIT if late else (stderr.strip()[-600:] or "Your program ended before this test finished.")
                results.append({"ok": False, "got": None, "error": msg})
                break
        return {"compile": None, "results": results, "stdout": stdout}
    finally:
        shutil.rmtree(d, ignore_errors=True)

def too_slow(p, lang, code):
    """After the normal tests pass: tries one big input. Returns None if it's fine, or a dict saying what went wrong."""
    if "speed" not in p: return None
    d = tempfile.mkdtemp(prefix="dsa-")
    info = {"n": p["speed"]["n"][lang], "goal": p["speed"]["goal"], "nudge": p["speed"]["nudge"]}
    try:
        if lang == "java":
            tools = java_home()
            _java_job(p, code, [], d, True)
            _exec([tools[0], "-encoding", "UTF-8", "-nowarn", "Main.java", "Solution.java", "Support.java"], d, 30)
            cmd = [tools[1], "-Xmx1g", "-Xss64m", "Main"]
        else:
            cmd = _python_job(p, code, [], d, True)
        _, _, late = _exec(cmd, d, SPEED_LIMIT)
        rows = []
        try:
            with open(os.path.join(d, "out.jsonl"), encoding="utf-8") as f: rows = [json.loads(x) for x in f if x.endswith("\n")]
        except (OSError, ValueError): pass
        last = rows[-1] if rows else {}
        if late: return dict(info, why="slow")
        if last.get("error"): return dict(info, why="error", error=last["error"])
        right = last.get("right") if lang == "python" else "got" in last and same(last["got"], big_answer(p), p["cmp"])
        return None if right else dict(info, why="wrong")
    finally:
        shutil.rmtree(d, ignore_errors=True)
