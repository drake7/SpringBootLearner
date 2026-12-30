"""Model answers must pass the speed check in both languages. Typical slow answers must be caught."""
import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); sys.path.insert(0, ROOT)
import runner
P = {p["id"]: p for p in json.load(open(os.path.join(ROOT, "data", "content.json")))["problems"]}
SLOW = {
"first-repeat-charge": "def first_repeat(a):\n for i in range(len(a)):\n  if a[i] in a[:i]: return a[i]\n return -1",
"pair-to-balance": "def pair_to_balance(a,t):\n for i in range(len(a)):\n  for j in range(i+1,len(a)):\n   if a[i]+a[j]==t: return [i,j]",
"group-scrambled-tags": "def group_tags(t):\n g=[]\n for w in t:\n  k=sorted(w)\n  for x in g:\n   if sorted(x[0])==k: x.append(w); break\n  else: g.append([w])\n return g",
"top-followed": "def top_followed(e,k):\n return sorted(set(e),key=lambda n:(-e.count(n),n))[:k]",
"login-streak": "def longest_streak(d):\n s=set(d); b=0\n for x in s:\n  e=x\n  while e in s: e+=1\n  b=max(b,e-x)\n return b",
"zero-triples": "def zero_triples(a):\n a=sorted(a); o=set(); n=len(a)\n for i in range(n):\n  for j in range(i+1,n):\n   for k in range(j+1,n):\n    if a[i]+a[j]+a[k]==0: o.add((a[i],a[j],a[k]))\n return [list(x) for x in o]",
"rain-barrel-walls": "def max_water(h):\n return max((j-i)*min(h[i],h[j]) for i in range(len(h)) for j in range(i+1,len(h)))",
"one-good-trade": "def best_trade(p):\n return max([p[j]-p[i] for i in range(len(p)) for j in range(i+1,len(p))]+[0]) if len(p)<2000 else max(max(p[i:])-p[i] for i in range(len(p)))",
"busiest-stretch": "def busiest(r,k):\n return max(sum(r[i:i+k]) for i in range(len(r)-k+1))",
"longest-fresh-run": "def longest_fresh(s):\n b=0\n for i in range(len(s)):\n  seen=set()\n  for c in s[i:]:\n   if c in seen: break\n   seen.add(c)\n  b=max(b,len(seen))\n return b",
"ledger-streaks": "def count_streaks(n,t):\n c=0\n for i in range(len(n)):\n  s=0\n  for x in n[i:]:\n   s+=x; c+=s==t\n return c",
"few-kinds": "def longest_few_kinds(a,k):\n b=0\n for i in range(len(a)):\n  s=set()\n  for j in range(i,len(a)):\n   s.add(a[j])\n   if len(s)>k: break\n   b=max(b,j-i+1)\n return b",
"next-busier-day": "def days_until_busier(o):\n return [next((j-i for j in range(i+1,len(o)) if o[j]>o[i]),0) for i in range(len(o))]",
"largest-billboard": "def largest_billboard(h):\n b=0\n for i in range(len(h)):\n  m=h[i]\n  for j in range(i,len(h)):\n   m=min(m,h[j]); b=max(b,m*(j-i+1))\n return b",
"smallest-batch-limit": "def smallest_limit(jobs,days):\n lim=max(jobs)\n while True:\n  u,l=1,0\n  for j in jobs:\n   if l+j>lim: u+=1; l=0\n   l+=j\n  if u<=days: return lim\n  lim+=1",
"maintenance-windows": "def merge_windows(w):\n o=[]\n for s,e in w:\n  keep=[]\n  for a,b in o:\n   if a<=e and s<=b: s=min(a,s); e=max(b,e)\n   else: keep.append([a,b])\n  o=keep+[[s,e]]\n return sorted(o)",
"rooms-needed": "def rooms_needed(s):\n return max([sum(a<=x<b for a,b in s) for x,_ in s]+[0])",
"match-orders": "def match_orders(orders):\n w=[[],[]]; out=[]\n for side,p,q in orders:\n  o=w[1-side]\n  while q and o:\n   b=min(o,key=lambda x:x[0]) if side==0 else max(o,key=lambda x:x[0])\n   if (b[0]>p if side==0 else b[0]<p): break\n   t=min(q,b[1]); out.append([b[0],t]); q-=t; b[1]-=t\n   if not b[1]: o.remove(b)\n  if q: w[side].append([p,q])\n return out",
"merge-many-logs": "def merge_all(logs):\n at=[0]*len(logs); out=[]\n while True:\n  best=None\n  for i,l in enumerate(logs):\n   if at[i]<len(l) and (best is None or l[at[i]]<logs[best][at[best]]): best=i\n  if best is None: return out\n  out.append(logs[best][at[best]]); at[best]+=1",
"patch-rollout": "def rollout_minutes(g):\n g=[r[:] for r in g]; m=0\n while any(1 in r for r in g):\n  hit=[(y,x) for y in range(len(g)) for x in range(len(g[0])) if g[y][x]==1 and any(0<=y+a<len(g) and 0<=x+b<len(g[0]) and g[y+a][x+b]==2 for a,b in((1,0),(-1,0),(0,1),(0,-1)))]\n  if not hit: return -1\n  for y,x in hit: g[y][x]=2\n  m+=1\n return m",
"build-order": "def build_order(n,deps):\n done=[]; s=set()\n while len(done)<n:\n  for x in range(n):\n   if x not in s and all(b in s for a,b in deps if a==x): done.append(x); s.add(x); break\n  else: return []\n return done",
"cheapest-route": "def cheapest_route(n,links,s,t):\n c=[float('inf')]*n; c[s]=0\n for _ in range(n):\n  ch=False\n  for a,b,f in links:\n   if c[a]+f<c[b]: c[b]=c[a]+f; ch=True\n  if not ch: break\n return c[t] if c[t]<float('inf') else -1",
"rising-quarters": "def longest_rise(r):\n b=[]\n for i,x in enumerate(r): b.append(1+max([b[j] for j in range(i) if r[j]<x]+[0]))\n return max(b+[0])",
"courier-paths": "def count_paths(g):\n def f(r,c):\n  if r==len(g) or c==len(g[0]) or g[r][c]: return 0\n  if r==len(g)-1 and c==len(g[0])-1: return 1\n  return f(r+1,c)+f(r,c+1)\n return f(0,0)",
"fix-the-typo": "def edits(a,b):\n if not a or not b: return len(a)+len(b)\n if a[-1]==b[-1]: return edits(a[:-1],b[:-1])\n return 1+min(edits(a[:-1],b),edits(a,b[:-1]),edits(a[:-1],b[:-1]))",
}
SLOW_JAVA = {
"first-repeat-charge": "class Solution { int firstRepeat(int[] a) { for (int i = 0; i < a.length; i++) for (int j = 0; j < i; j++) if (a[i] == a[j]) return a[i]; return -1; } }",
"pair-to-balance": "class Solution { int[] pairToBalance(int[] a, int t) { for (int i = 0; i < a.length; i++) for (int j = i + 1; j < a.length; j++) if (a[i] + a[j] == t) return new int[]{i, j}; return null; } }",
"rain-barrel-walls": "class Solution { int maxWater(int[] h) { int b = 0; for (int i = 0; i < h.length; i++) for (int j = i + 1; j < h.length; j++) b = Math.max(b, (j - i) * Math.min(h[i], h[j])); return b; } }",
"busiest-stretch": "class Solution { int busiest(int[] r, int k) { int b = 0; for (int i = 0; i + k <= r.length; i++) { int s = 0; for (int j = i; j < i + k; j++) s += r[j]; b = Math.max(b, s); } return b; } }",
"ledger-streaks": "class Solution { int countStreaks(int[] n, int t) { int c = 0; for (int i = 0; i < n.length; i++) { int s = 0; for (int j = i; j < n.length; j++) { s += n[j]; if (s == t) c++; } } return c; } }",
"next-busier-day": "class Solution { int[] daysUntilBusier(int[] o) { int[] w = new int[o.length]; for (int i = 0; i < o.length; i++) for (int j = i + 1; j < o.length; j++) if (o[j] > o[i]) { w[i] = j - i; break; } return w; } }",
"largest-billboard": "class Solution { int largestBillboard(int[] h) { int b = 0; for (int i = 0; i < h.length; i++) { int m = h[i]; for (int j = i; j < h.length; j++) { m = Math.min(m, h[j]); b = Math.max(b, m * (j - i + 1)); } } return b; } }",
"zero-triples": "class Solution { List<List<Integer>> zeroTriples(int[] a) { Arrays.sort(a); Set<List<Integer>> o = new HashSet<>(); for (int i = 0; i < a.length; i++) for (int j = i + 1; j < a.length; j++) for (int k = j + 1; k < a.length; k++) if (a[i] + a[j] + a[k] == 0) o.add(Arrays.asList(a[i], a[j], a[k])); return new ArrayList<>(o); } }",
"rising-quarters": "class Solution { int longestRise(int[] r) { int[] b = new int[r.length]; int m = 0; for (int i = 0; i < r.length; i++) { b[i] = 1; for (int j = 0; j < i; j++) if (r[j] < r[i]) b[i] = Math.max(b[i], b[j] + 1); m = Math.max(m, b[i]); } return m; } }",
}
bad = 0; longest = {"python": 0, "java": 0}
def job(a):
    kind, id, lang, code = a; p = P[id]
    small = runner.run(p, lang, code, p["tests"][:3], p["expected"][:3])
    right = not small["compile"] and all(x["ok"] for x in small["results"])
    t = time.time(); r = runner.too_slow(p, lang, code); return kind, id, lang, right, r, time.time() - t
jobs = [("model", i, l, P[i]["py" if l == "python" else "java"]) for i in P if "speed" in P[i] for l in ("python", "java")]
jobs += [("slow", i, "python", c) for i, c in SLOW.items()] + [("slow", i, "java", c) for i, c in SLOW_JAVA.items()]
assert set(SLOW) == {i for i in P if "speed" in P[i]}, {i for i in P if "speed" in P[i]} ^ set(SLOW)
with ThreadPoolExecutor(2) as ex:
    for kind, id, lang, right, r, t in ex.map(job, jobs):
        if kind == "model": longest[lang] = max(longest[lang], t)
        if kind == "model" and t > 2.5: print("close to the limit:", id, lang, round(t, 1))
        if not right or (kind == "model") != (r is None) or (kind == "slow" and r["why"] != "slow"): bad += 1; print("FAIL", kind, id, lang, right, r)
print(len(jobs), "speed checks,", bad, "failed. Slowest model answers:", {k: round(v, 1) for k, v in longest.items()}); sys.exit(bool(bad))
