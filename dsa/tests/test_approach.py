"""Runs the worked examples in the "How to approach a problem" chapter, in Python and Java, against slow but obvious answers."""
import itertools, json, os, random, subprocess, sys, tempfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
from content.approach import APPROACH as A
from content import lessons, more
R = random.Random(7); ex = {e["id"]: e for e in A["examples"]}; env = {}
for e in ex.values(): exec(e["py"], env)
spans = lambda n: ((i, j) for i in range(n) for j in range(i + 1, n + 1))
def shortest(a, t): return min((j - i for i, j in spans(len(a)) if sum(a[i:j]) >= t), default=0)
def balanced(s): return max((j - i for i, j in spans(len(s)) if s[i:j].count("W") * 2 == j - i), default=0)
def pump(t, h): return next(r for r in itertools.count(1) if sum(-(-x // r) for x in t) <= h)
def shifts(p, r):
    go = lambda i: 0 if i >= len(p) else max(go(i + 1), p[i] + go(i + 1 + r[i])); return go(0)
def lock(jam, goal):      # relax distances until nothing changes: no queue involved
    codes = [f"{i:03}" for i in range(1000)]; d = {} if "000" in jam else {"000": 0}; moved = True
    while moved:
        moved = False
        for c in codes:
            if c in jam or c == "000": continue
            near = [d[n] for i in range(3) for s in (1, 9) if (n := c[:i] + str((int(c[i]) + s) % 10) + c[i+1:]) in d]
            if near and min(near) + 1 < d.get(c, 9e9): d[c] = min(near) + 1; moved = True
    return d.get(goal, -1)
nums = lambda n, hi: [R.randint(1, hi) for _ in range(n)]
cases = {"shortest": [([2,1,5,2,3], 7), ([], 3), ([1,1], 9)] + [(nums(R.randint(1, 9), 9), R.randint(1, 30)) for _ in range(150)],
 "balanced": [("WWLWLL",), ("WWW",), ("",)] + [("".join(R.choice("WL") for _ in range(R.randint(1, 12))),) for _ in range(150)],
 "pump": [([3,6,7,11], 8), ([10**9], 1)] + [((t := nums(R.randint(1, 6), 30)), len(t) + R.randint(0, 12)) for _ in range(150)],
 "lock": [([], "012"), ([], "009"), (["000"], "111"), ([], "000"), (["001","009","010","090","100","900"], "555")] + [([f"{x:03}" for x in R.sample(range(1, 1000), 400)], f"{R.randrange(1000):03}") for _ in range(8)],
 "shifts": [([5,4,4], [2,0,0]), ([], [])] + [((p := nums(R.randint(1, 9), 9)), [R.randint(0, 4) for _ in p]) for _ in range(150)]}
slow = dict(shortest=shortest, balanced=balanced, pump=lambda t, h: 10**9 if t == [10**9] else pump(t, h), lock=lock, shifts=shifts)
name = dict(shortest="shortest", balanced="longest_balanced", pump="slowest_rate", lock="fewest_turns", shifts="most_points")
jname = dict(shortest="shortest", balanced="longestBalanced", pump="slowestRate", lock="fewestTurns", shifts="mostPoints")
want = {k: [slow[k](*c) for c in v] for k, v in cases.items()}
for k, v in cases.items():
    for c, w in zip(v, want[k]): got = env[name[k]](*c); assert got == w, (k, c, got, w)
known = {str(x["id"]) for x in more.IDEAS} | {str(l["week"]) for l in lessons.LESSONS}
for k, p in A["patterns"].items(): assert p["lesson"] is None or str(p["lesson"]) in known, k
seen, todo = set(), ["start"]                 # every pattern can be reached in the finder
while todo:
    x = todo.pop(); seen.add(x); todo += [t for _, t in A["finder"][x][1]] if x in A["finder"] else []
assert set(A["patterns"]) <= seen, set(A["patterns"]) - seen
def lit(x, k, i):
    if isinstance(x, str): return json.dumps(x)
    if isinstance(x, int): return str(x)
    return "Set.of(" + ",".join(map(json.dumps, x)) + ")" if k == "lock" else "new int[]{" + ",".join(map(str, x)) + "}"
def java(k, n):
    return "\n".join(f'static void {k}{i}(M m) {{ ok("{k}{i}", m.{jname[k]}({", ".join(lit(x, k, j) for j, x in enumerate(c))}), {w}L); }}' for i, (c, w) in enumerate(zip(cases[k][:n], want[k])))
picked = {k: [i for i, c in enumerate(v[:40]) if k != "lock" or len(c[0]) < 10] for k, v in cases.items()}
body = "\n".join(java(k, 40) for k in cases if k != "lock") + "\n" + "\n".join(java("lock", 5).splitlines())
calls = "".join(f"{k}{i}(m);" for k, v in picked.items() for i in v if k != "lock" or i < 5)
src = "import java.util.*;\nclass M {\n" + "\n".join(e["java"] for e in ex.values()) + '\nstatic void ok(String n, long a, long b) { if (a != b) throw new RuntimeException(n + ": " + a + " not " + b); }\n' + body + "\npublic static void main(String[] a) { M m = new M(); " + calls + ' System.out.println("ok"); }\n}'
with tempfile.TemporaryDirectory() as d:
    open(os.path.join(d, "M.java"), "w").write(src)
    subprocess.run(["javac", "M.java"], cwd=d, check=True); assert subprocess.run(["java", "M"], cwd=d, capture_output=True, text=True, check=True).stdout == "ok\n"
print("approach chapter: 5 examples match in Python and Java, finder and links are complete")
