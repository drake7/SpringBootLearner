/* Step-by-step pictures. Each builder returns {code:[lines], frames:[{line,note,parts,ask?}]}. */
const Viz = (() => {
  const nums = s => { const a = s.split(/[\s,]+/).filter(Boolean).map(Number); if (!a.length || a.some(x => !Number.isInteger(x) || Math.abs(x) > 999)) throw Error("Enter whole numbers between -999 and 999, separated by commas."); if (a.length > 14) throw Error("Use up to 14 numbers so it fits."); return a; };
  const word = (s, max = 14) => { s = s.trim(); if (!s || s.length > max) throw Error(`Use 1 to ${max} characters.`); return s; };
  const arr = (cells, ptr = {}, cls = {}, extra = {}) => ({ t: "arr", cells: [...cells], ptr, cls, ...extra });
  const vars = o => ({ t: "vars", o });
  const V = {};

  V.hash = { title: "Pair with a target sum, using a map", fields: { list: ["Numbers", "8, 3, 11, 5, 6, 2"], target: ["Target", "9"] },
    build({ list, target }) {
      const a = nums(list), t = nums(target)[0], seen = [], f = [], code = ["for i, x in enumerate(items):", "    need = target - x", "    if need in seen: return seen[need], i", "    seen[x] = i"];
      const parts = (i, cls = {}, hot) => [arr(a, i == null ? {} : { i }, cls), { t: "kv", label: "seen (value: position)", items: seen.map(e => [...e]), hot }];
      f.push({ line: -1, note: "Checking every pair would take up to " + a.length * (a.length - 1) / 2 + " comparisons. A map lets us do it in one pass.", parts: parts(null) });
      for (let i = 0; i < a.length; i++) {
        const need = t - a[i], hit = seen.find(e => e[0] === need);
        f.push({ line: 1, note: `At ${a[i]}. Its partner would have to be ${t} − ${a[i]} = ${need}.`, parts: parts(i, { [i]: "look" }) });
        if (hit) { f.push({ line: 2, note: `${need} is in the map, at position ${hit[1]}. The answer is [${hit[1]}, ${i}], found in ${i + 1} steps.`, parts: parts(i, { [i]: "good", [hit[1]]: "good" }, need) }); return { code, frames: f }; }
        const old = seen.findIndex(e => e[0] === a[i]); if (old >= 0) seen.splice(old, 1);
        seen.push([a[i], i]);
        f.push({ line: 3, note: `${need} isn't in the map yet. Remember ${a[i]} and move on.`, parts: parts(i, { [i]: "look" }, a[i]) });
      }
      f.push({ line: 0, note: "No pair adds up to the target. We still only made one pass.", parts: parts(null) });
      return { code, frames: f };
    } };

  V.two = { title: "Pair in a sorted list", fields: { list: ["Numbers (sorted for you)", "1, 3, 4, 7, 9, 12, 15"], target: ["Target", "11"] },
    build({ list, target }) {
      const a = nums(list).sort((x, y) => x - y), t = nums(target)[0], f = [], gone = {}, code = ["l, r = 0, len(a) - 1", "while l < r:", "    if a[l] + a[r] == target: return l, r", "    if a[l] + a[r] < target: l += 1", "    else: r -= 1"];
      let l = 0, r = a.length - 1;
      f.push({ line: 0, note: "The list is sorted. Start with the smallest and the largest.", parts: [arr(a, { l, r })] });
      while (l < r) {
        const s = a[l] + a[r], parts = [arr(a, { l, r }, { ...gone, [l]: "look", [r]: "look" }), vars({ sum: s, target: t })];
        if (s === t) { f.push({ line: 2, note: `${a[l]} + ${a[r]} = ${t}. Found it.`, parts: [arr(a, { l, r }, { ...gone, [l]: "good", [r]: "good" }), vars({ sum: s, target: t })] }); return { code, frames: f }; }
        const low = s < t;
        f.push({ line: 1, note: `${a[l]} + ${a[r]} = ${s}. We need ${t}.`, parts, ask: { q: "Which pointer should move?", options: ["l moves right", "r moves left"], a: low ? 0 : 1, why: low ? `Too small. ${a[r]} is the biggest partner left, so ${a[l]} can't work with anything.` : `Too big. ${a[l]} is the smallest partner left, so ${a[r]} can't work with anything.` } });
        gone[low ? l++ : r--] = "gone";
        f.push({ line: low ? 3 : 4, note: low ? "Drop the left value for good." : "Drop the right value for good.", parts: [arr(a, { l, r }, gone), vars({ sum: "", target: t })] });
      }
      f.push({ line: 1, note: "The pointers met, so no pair works.", parts: [arr(a, { l, r }, gone)] });
      return { code, frames: f };
    } };

  V.window = { title: "Longest run without a repeat", fields: { s: ["Letters", "abcabdeb"] },
    build({ s }) {
      const a = [...word(s)], f = [], last = {}, code = ["for right, c in enumerate(s):", "    if last.get(c, -1) >= left:", "        left = last[c] + 1", "    last[c] = right", "    best = max(best, right - left + 1)"];
      let left = 0, best = 0;
      const show = (right, cls = {}, win = [left, right]) => [arr(a, { left, right }, cls, { win }), { t: "kv", label: "last seen at", items: Object.entries(last) }, vars({ length: win[1] - win[0] + 1, best })];
      for (let r = 0; r < a.length; r++) {
        const c = a[r], prev = last[c] ?? -1;
        if (prev >= 0) {
          const inside = prev >= left;
          f.push({ line: 1, note: `“${c}” was last seen at ${prev}. The window starts at ${left}.`, parts: show(r, { [r]: inside ? "bad" : "look", [prev]: inside ? "bad" : "gone" }), ask: { q: "Where should left go?", options: ["Stay at " + left, "Jump to " + (prev + 1)], a: inside ? 1 : 0, why: inside ? "The earlier copy is inside the window, so start just after it." : "The earlier copy is already outside. Jumping would move left backwards." } });
          if (inside) { left = prev + 1; f.push({ line: 2, note: `Left jumps to ${left}. The window is valid again.`, parts: show(r, { [r]: "look" }) }); }
        }
        last[c] = r; best = Math.max(best, r - left + 1);
        f.push({ line: 4, note: `The window “${a.slice(left, r + 1).join("")}” has no repeats. Best so far: ${best}.`, parts: show(r, { [r]: "look" }) });
      }
      f.push({ line: -1, note: `Done. Left and right only ever moved forward, so this is O(n). Longest: ${best}.`, parts: show(a.length - 1) });
      return { code, frames: f };
    } };

  V.stack = { title: "Days until a busier day", fields: { list: ["Orders per day", "5, 3, 4, 8, 2, 6"] },
    build({ list }) {
      const a = nums(list), ans = a.map(() => ""), st = [], f = [], code = ["for i, x in enumerate(orders):", "    while stack and orders[stack[-1]] < x:", "        j = stack.pop(); wait[j] = i - j", "    stack.append(i)"];
      const show = (i, cls = {}) => [arr(a, i == null ? {} : { i }, { ...Object.fromEntries(st.map(j => [j, "look"])), ...cls }, { label: "orders" }), { t: "stack", label: "waiting (day: orders)", items: st.map(j => `${j}: ${a[j]}`) }, arr(ans, {}, {}, { label: "wait" })];
      a.forEach((x, i) => {
        f.push({ line: 0, note: `Day ${i} has ${x} orders.` + (st.length ? " Does it beat the day on top of the stack?" : " Nobody is waiting."), parts: show(i, { [i]: "now" }) });
        while (st.length && a[st[st.length - 1]] < x) { const j = st.pop(); ans[j] = i - j; f.push({ line: 2, note: `${x} beats ${a[j]}, so day ${j} has its answer: ${i} − ${j} = ${i - j}. Pop it.`, parts: show(i, { [i]: "now", [j]: "good" }) }); }
        st.push(i);
        f.push({ line: 3, note: `Day ${i} now waits. The stack always falls from bottom to top.`, parts: show(i) });
      });
      st.forEach(j => ans[j] = 0);
      f.push({ line: -1, note: "Anyone still waiting never gets a busier day, so their answer is 0.", parts: show(null) });
      return { code, frames: f };
    } };

  V.binary = { title: "First value at or above a target", fields: { list: ["Numbers (sorted for you)", "2, 5, 5, 9, 12, 16, 21, 30"], target: ["Target", "10"] },
    build({ list, target }) {
      const a = nums(list).sort((x, y) => x - y), t = nums(target)[0], f = [], n = a.length, code = ["lo, hi = 0, len(a)", "while lo < hi:", "    mid = (lo + hi) // 2", "    if a[mid] < target: lo = mid + 1", "    else: hi = mid", "return lo"];
      let lo = 0, hi = n, k = 0;
      const out = () => Object.fromEntries(a.map((_, i) => [i, i < lo ? "gone" : i >= hi ? "good" : ""]));
      const cells = [...a, "end"];
      f.push({ line: 0, note: `Every value is “too small” or “big enough”. Find the first that's at least ${t}. hi starts past the end, in case there isn't one.`, parts: [arr(cells, { lo, hi })] });
      while (lo < hi) {
        const mid = (lo + hi) >> 1, small = a[mid] < t; k++;
        f.push({ line: 2, note: `Look at the middle: ${a[mid]}.`, parts: [arr(cells, { lo, mid, hi }, { ...out(), [mid]: "now" }), vars({ target: t, "steps so far": k })], ask: { q: `${a[mid]} ${small ? "is below" : "is at least"} ${t}. What can we rule out?`, options: ["mid and everything left of it", "everything right of mid"], a: small ? 0 : 1, why: small ? "It's too small, and so is everything before it. mid itself goes too." : "mid could be the first one, so keep it. Anything later can't be first." } });
        small ? lo = mid + 1 : hi = mid;
        f.push({ line: small ? 3 : 4, note: `${hi - lo} ${hi - lo === 1 ? "position" : "positions"} left to check.`, parts: [arr(cells, { lo, hi }, out()), vars({ target: t, "steps so far": k })] });
      }
      f.push({ line: 5, note: lo < n ? `lo and hi meet at position ${lo}. That took ${k} checks for ${n} values.` : `Nothing is big enough, so the answer is ${n}, one past the end.`, parts: [arr(cells, { lo }, { ...out(), [lo]: "good" })] });
      return { code, frames: f };
    } };

  V.list = { title: "Reverse a linked list", fields: { list: ["Values", "4, 8, 15, 16"] },
    build({ list }) {
      const a = nums(list).slice(0, 8), f = [], dir = a.map((_, i) => i < a.length - 1 ? 1 : 0), code = ["prev, cur = None, head", "while cur:", "    nxt = cur.next", "    cur.next = prev", "    prev, cur = cur, nxt", "return prev"];
      const show = p => [{ t: "links", cells: a, dir: [...dir], ptr: p }];
      f.push({ line: 0, note: "cur starts at the head. prev is nothing yet.", parts: show({ cur: 0 }) });
      a.forEach((x, i) => {
        const p = { cur: i }; if (i) p.prev = i - 1; if (i < a.length - 1) p.nxt = i + 1;
        f.push({ line: 2, note: i < a.length - 1 ? "Save the next node first, or we'd lose the rest of the list." : "This is the last node, so nxt is None.", parts: show(p) });
        dir[i] = i ? -1 : 0;
        f.push({ line: 3, note: i ? `Flip the link: ${x} now points back to ${a[i - 1]}.` : `${x} will be the new tail, so it points to nothing.`, parts: show(p) });
        const q = { prev: i }; if (i < a.length - 1) q.cur = i + 1;
        f.push({ line: 4, note: "Move prev and cur one step along.", parts: show(q) });
      });
      f.push({ line: 5, note: `cur ran off the end. prev is on ${a[a.length - 1]}, the new head.`, parts: show({ "new head": a.length - 1 }) });
      return { code, frames: f };
    } };

  V.tree = { title: "Depth of a tree", fields: {},
    build() {
      const t = [3, 9, 20, 1, null, 15, 7, null, null, null, null, null, 8], lab = {}, f = [], code = ["def levels(node):", "    if not node: return 0", "    left = levels(node.left)", "    right = levels(node.right)", "    return 1 + max(left, right)"], call = [];
      const cls = () => ({ ...Object.fromEntries(Object.keys(lab).map(k => [k, "good"])), ...Object.fromEntries(call.map(k => [k, "look"])), [call[call.length - 1]]: "now" });
      const show = () => [{ t: "tree", nodes: t, cls: cls(), lab: { ...lab } }, { t: "stack", label: "calls in progress", items: call.map(i => `levels(${t[i]})`) }];
      const go = i => {
        if (i >= t.length || t[i] == null) return 0;
        call.push(i);
        f.push({ line: 0, note: `Ask node ${t[i]}: how many levels are in your subtree?`, parts: show() });
        const l = go(2 * i + 1), r = go(2 * i + 2);
        lab[i] = 1 + Math.max(l, r);
        f.push({ line: 4, note: `Node ${t[i]} hears ${l} from the left and ${r} from the right. It answers 1 + max(${l}, ${r}) = ${lab[i]}.`, parts: show() });
        call.pop(); return lab[i];
      };
      const n = go(0);
      f.push({ line: -1, note: `The tree has ${n} levels. The call stack never got deeper than the tree.`, parts: show() });
      return { code, frames: f };
    } };

  V.heap = { title: "Keep the 3 largest with a min-heap", fields: { list: ["Scores", "5, 12, 3, 9, 20, 7, 11"] },
    build({ list }) {
      const a = nums(list), h = [], f = [], code = ["for x in stream:", "    heappush(heap, x)", "    if len(heap) > 3:", "        heappop(heap)", "return heap[0]"];
      const show = (i, cls = {}) => [arr(a, i == null ? {} : { x: i }, {}, { label: "stream" }), { t: "tree", nodes: h.length ? [...h] : [null], cls }, arr(h, {}, cls, { label: "the same heap, stored as an array" })];
      const up = i => { while (i) { const p = (i - 1) >> 1; if (h[p] <= h[i]) break;[h[p], h[i]] = [h[i], h[p]]; f.push({ line: 1, note: `${h[p]} is smaller than its parent ${h[i]}, so they swap.`, parts: show(cur, { [p]: "now" }) }); i = p; } };
      const down = i => { for (;;) { let m = i; for (const c of [2 * i + 1, 2 * i + 2]) if (c < h.length && h[c] < h[m]) m = c; if (m === i) break;[h[m], h[i]] = [h[i], h[m]]; f.push({ line: 3, note: `${h[m]} sinks below its smaller child ${h[i]}.`, parts: show(cur, { [m]: "now" }) }); i = m; } };
      let cur = 0;
      a.forEach((x, i) => {
        cur = i; h.push(x);
        f.push({ line: 1, note: `Add ${x} at the bottom of the heap.`, parts: show(i, { [h.length - 1]: "now" }) }); up(h.length - 1);
        if (h.length > 3) { const top = h[0]; f.push({ line: 2, note: `Four items. The smallest, ${top}, is on top and can't be in the best 3.`, parts: show(i, { 0: "bad" }) }); const e = h.pop(); h[0] = e; f.push({ line: 3, note: `Remove ${top} and move the last item to the top.`, parts: show(i, { 0: "now" }) }); down(0); }
      });
      f.push({ line: 4, note: h.length < 3 ? "Fewer than 3 scores so far." : `The top, ${h[0]}, is the 3rd largest. We never sorted anything.`, parts: show(null, { 0: "good" }) });
      return { code, frames: f };
    } };

  V.grid = { title: "BFS spreading through a grid", fields: {},
    build() {
      const g = ["S..#.", ".#...", "...#.", "#...G"].map(r => [...r]), dist = {}, f = [], code = ["q = deque([start]); seen = {start}", "while q:", "    r, c = q.popleft()", "    for each open neighbour:", "        if not seen: mark it, add to q"];
      let q = [[0, 0]]; dist["0,0"] = 0;
      const show = (now, fresh = []) => { const cls = {}; g.forEach((r, y) => r.forEach((v, x) => { const k = y + "," + x; if (v === "#") cls[k] = "wall"; else if (k in dist) cls[k] = "look"; })); q.forEach(p => cls[p] = "wait"); fresh.forEach(k => cls[k] = "good"); if (now) cls[now] = "now"; return [{ t: "grid", cells: g.map((r, y) => r.map((v, x) => v === "#" ? "" : (dist[y + "," + x] ?? (v === "G" ? "goal" : "")))), cls }, { t: "stack", row: 1, label: "queue, front first (row, column)", items: q.map(p => `${p[0]},${p[1]}`) }]; };
      f.push({ line: 0, note: "Start at the top left with distance 0. Dark cells are walls.", parts: show() });
      while (q.length) {
        const [r, c] = q.shift(), d = dist[r + "," + c];
        if (g[r][c] === "G") { f.push({ line: 2, note: `Reached the goal in ${d} steps. BFS visits cells in order of distance, so nothing shorter exists.`, parts: show([r, c]) }); break; }
        const fresh = [];
        for (const [y, x] of [[r + 1, c], [r - 1, c], [r, c + 1], [r, c - 1]]) { const k = y + "," + x; if (g[y]?.[x] && g[y][x] !== "#" && !(k in dist)) { dist[k] = d + 1; q.push([y, x]); fresh.push(k); } }
        f.push({ line: 4, note: `Take (${r}, ${c}) from the front, distance ${d}. ` + (fresh.length ? `Mark ${fresh.length} new ${fresh.length > 1 ? "neighbours" : "neighbour"} with ${d + 1} as they join the queue.` : "No new neighbours."), parts: show([r, c], fresh) });
      }
      return { code, frames: f };
    } };

  V.back = { title: "Every subset of a, b, c", fields: {},
    build() {
      const n = Array(15).fill(""), it = ["a", "b", "c"], path = [], out = [], cls = {}, f = [], code = ["def walk(i):", "    if i == len(items): save a copy; return", "    walk(i + 1)            # skip", "    path.append(items[i])  # choose", "    walk(i + 1)            # explore", "    path.pop()             # undo"];
      const name = p => p.length ? p.join("") : "∅";
      const fill = (i, d, p) => { n[i] = name(p); if (d < 3) { fill(2 * i + 1, d + 1, p); fill(2 * i + 2, d + 1, [...p, it[d]]); } }; fill(0, 0, []);
      const show = i => [{ t: "tree", nodes: n, cls: { ...cls, [i]: "now" } }, vars({ path: "[" + path.join(", ") + "]" }), { t: "stack", row: 1, label: "saved", items: [...out] }];
      const walk = (i, d) => {
        if (d === 3) { out.push(name(path)); cls[i] = "good"; f.push({ line: 1, note: `All three decided. Save a copy: ${name(path)}.`, parts: show(i) }); return; }
        cls[i] = "look";
        f.push({ line: 2, note: `Decide on “${it[d]}”. First skip it (go left).`, parts: show(i) }); walk(2 * i + 1, d + 1);
        path.push(it[d]); f.push({ line: 3, note: `Now take “${it[d]}” (go right).`, parts: show(i) }); walk(2 * i + 2, d + 1);
        path.pop(); f.push({ line: 5, note: `Undo: remove “${it[d]}”, so the path is as we found it.`, parts: show(i) });
      };
      walk(0, 0);
      f.push({ line: -1, note: "Three yes-or-no choices give 2 × 2 × 2 = 8 subsets.", parts: show(0) });
      return { code, frames: f };
    } };

  V.coin = { title: "Fewest notes for an amount", fields: { list: ["Notes", "1, 3, 4"], amount: ["Amount (up to 13)", "6"] },
    build({ list, amount }) {
      const c = nums(list).filter(x => x > 0), n = nums(amount)[0]; if (!c.length || n < 1 || n > 13) throw Error("Use positive notes and an amount from 1 to 13.");
      const b = [0, ...Array(n).fill("∞")], f = [], code = ["best = [0, ∞, ∞, …]", "for a in 1 … amount:", "    for n in notes:", "        best[a] = min(best[a], best[a - n] + 1)"];
      const show = (a, cls = {}) => [arr(b, a == null ? {} : { a }, cls, { label: "best[a]: fewest notes for each amount", idx: 1 })];
      f.push({ line: 0, note: "Amount 0 needs 0 notes. Everything else is unknown.", parts: show(null, { 0: "good" }) });
      for (let a = 1; a <= n; a++) {
        const tries = c.filter(x => x <= a), cls = { [a]: "now" }; let m = Infinity;
        tries.forEach(x => { cls[a - x] = "look"; if (b[a - x] !== "∞") m = Math.min(m, b[a - x] + 1); });
        const words = tries.map(x => `a ${x} leaves ${a - x} (${b[a - x]})`).join(", ");
        f.push({ line: 2, note: `Amount ${a}. If the last note is ${words || "nothing fits"}…`, parts: show(a, cls) });
        if (m < Infinity) b[a] = m;
        f.push({ line: 3, note: m < Infinity ? `Take the best and add one note: best[${a}] = ${m}.` : `Amount ${a} can't be made.`, parts: show(a, { ...cls, [a]: "good" }) });
      }
      f.push({ line: -1, note: b[n] === "∞" ? "This amount can't be made." : `${n} needs ${b[n]} ${b[n] === 1 ? "note" : "notes"}. Each amount was solved once and reused.`, parts: show(n, { [n]: "good" }) });
      return { code, frames: f };
    } };

  V.lcs = { title: "Longest shared sequence", fields: { a: ["First word", "clock"], b: ["Second word", "lock"] },
    build({ a, b }) {
      a = word(a, 7); b = word(b, 8);
      const t = Array.from({ length: a.length + 1 }, () => [0, ...Array(b.length).fill("")]), f = [], code = ["if a[i-1] == b[j-1]:", "    t[i][j] = t[i-1][j-1] + 1", "else:", "    t[i][j] = max(t[i-1][j], t[i][j-1])"]; t[0].fill(0);
      const show = cls => [{ t: "grid", cells: t.map(r => [...r]), cls, cols: ["∅", ...b], rows: ["∅", ...a] }];
      f.push({ line: -1, note: "Rows are letters of the first word, columns the second. ∅ is the empty word, so those are all 0.", parts: show({}) });
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
        const m = a[i - 1] === b[j - 1]; t[i][j] = m ? t[i - 1][j - 1] + 1 : Math.max(t[i - 1][j], t[i][j - 1]);
        f.push({ line: m ? 1 : 3, note: m ? `“${a[i - 1]}” matches. Take the diagonal and add 1: ${t[i][j]}.` : `“${a[i - 1]}” and “${b[j - 1]}” differ. Take the larger of above and left: ${t[i][j]}.`, parts: show(m ? { [`${i},${j}`]: "good", [`${i - 1},${j - 1}`]: "look" } : { [`${i},${j}`]: "now", [`${i - 1},${j}`]: "look", [`${i},${j - 1}`]: "look" }) });
      }
      f.push({ line: -1, note: `The bottom-right corner covers both whole words: ${t[a.length][b.length]}.`, parts: show({ [`${a.length},${b.length}`]: "good" }) });
      return { code, frames: f };
    } };

  /* ---------- drawing ---------- */
  const S = (n, a = {}, ...k) => { const e = document.createElementNS("http://www.w3.org/2000/svg", n); for (const x in a) e.setAttribute(x, a[x]); k.flat().forEach(c => e.append(c)); return e; };
  const E = (n, c, ...k) => { const e = document.createElement(n); if (c) e.className = c; e.append(...k.flat().filter(x => x != null)); return e; };
  const svg = (w, h, ...k) => { const s = S("svg", { viewBox: `0 0 ${w} ${h}`, class: "v-svg", style: `max-width:${w}px`, "aria-hidden": "true" }); s.append(...k.flat(Infinity)); return s; };
  const PCOL = { l: "p1", left: "p1", lo: "p1", prev: "p1", r: "p2", right: "p2", hi: "p2", nxt: "p2" };
  function pointers(ptr, x, y) {
    const at = {}; Object.entries(ptr).forEach(([k, i]) => (at[i] ??= []).push(k));
    return Object.entries(at).map(([i, ks]) => { const cx = x(+i); return [S("path", { d: `M${cx} ${y}l6 9h-12z`, class: PCOL[ks[0]] || "p0" }), ...ks.map((k, n) => S("text", { x: cx, y: y + 23 + n * 14, class: "v-ptr " + (PCOL[k] || "p0") }, k))]; });
  }
  const draw = {
    arr(p) {
      const w = 46, n = Math.max(p.cells.length, 1), W = n * w + 4, hasPtr = Object.keys(p.ptr).length, x = i => 2 + i * w + w / 2, k = [];
      if (p.win && p.win[1] >= p.win[0]) k.push(S("rect", { x: 2 + p.win[0] * w, y: 18, width: (p.win[1] - p.win[0] + 1) * w, height: 42, class: "v-win" }));
      p.cells.forEach((c, i) => { k.push(S("rect", { x: 2 + i * w, y: 18, width: w, height: 42, class: "v-cell " + (p.cls[i] || "") }), S("text", { x: x(i), y: 45, class: "v-val " + (p.cls[i] || "") }, String(c)), S("text", { x: x(i), y: 12, class: "v-idx" }, String(i))); });
      if (hasPtr) k.push(pointers(p.ptr, x, 64));
      return E("figure", "v-part", p.label && E("figcaption", "", p.label), svg(W, hasPtr ? 104 : 62, k));
    },
    links(p) {
      const w = 84, n = p.cells.length, x = i => 26 + i * w, k = [];
      p.cells.forEach((c, i) => { k.push(S("circle", { cx: x(i), cy: 30, r: 22, class: "v-cell" }), S("text", { x: x(i), y: 36, class: "v-val" }, String(c)));
        if (p.dir[i] === 1) k.push(S("path", { d: `M${x(i) + 24} 24H${x(i + 1) - 32}m-1 -6l9 6l-9 6z`, class: "v-arrow" }));
        if (p.dir[i] === -1) k.push(S("path", { d: `M${x(i) - 24} 36H${x(i - 1) + 32}m1 -6l-9 6l9 6z`, class: "v-arrow back" })); });
      return E("figure", "v-part", svg(n * w - 30, 100, k, pointers(p.ptr, x, 58)));
    },
    tree(p) {
      const depth = Math.floor(Math.log2(p.nodes.length)) + 1, W = Math.max(150, 2 ** (depth - 1) * 58), k = [], pos = i => { const d = Math.floor(Math.log2(i + 1)), at = i + 1 - 2 ** d; return [(at + .5) * W / 2 ** d, 24 + d * 58]; };
      const lab = p.lab || {};
      p.nodes.forEach((v, i) => { if (v == null || !i) return; const [x, y] = pos(i), [a, b] = pos((i - 1) >> 1); k.unshift(S("line", { x1: a, y1: b, x2: x, y2: y, class: "v-edge" })); });
      p.nodes.forEach((v, i) => { if (v == null) return; const [x, y] = pos(i); k.push(S("circle", { cx: x, cy: y, r: 20, class: "v-cell " + (p.cls[i] || "") }), S("text", { x, y: y + 6, class: "v-val " + (p.cls[i] || "") }, String(v))); if (i in lab) k.push(S("text", { x: x + 25, y: y - 8, class: "v-lab" }, "= " + lab[i])); });
      return E("figure", "v-part", svg(W + (p.lab ? 24 : 0), depth * 58 - 8, k));
    },
    grid(p) {
      const w = 44, ox = p.rows ? 30 : 2, oy = p.cols ? 24 : 2, k = [];
      p.cells.forEach((r, y) => r.forEach((v, x) => { const c = p.cls[`${y},${x}`] || ""; k.push(S("rect", { x: ox + x * w, y: oy + y * w, width: w, height: w, class: "v-cell " + c }), S("text", { x: ox + x * w + w / 2, y: oy + y * w + 28, class: (v === "goal" ? "v-idx" : "v-val") + " " + c }, String(v))); }));
      (p.cols || []).forEach((c, x) => k.push(S("text", { x: ox + x * w + w / 2, y: 16, class: "v-ptr p0" }, c)));
      (p.rows || []).forEach((c, y) => k.push(S("text", { x: 14, y: oy + y * w + 28, class: "v-ptr p0" }, c)));
      return E("figure", "v-part", svg(ox + p.cells[0].length * w + 2, oy + p.cells.length * w + 2, k));
    },
    kv(p) { return E("figure", "v-part", E("figcaption", "", p.label), E("div", "v-kv", p.items.length ? p.items.map(([k, v]) => E("span", k === p.hot ? "hot" : "", `${k}: ${v}`)) : E("em", "", "empty"))); },
    stack(p) { return E("figure", "v-part", E("figcaption", "", p.label), E("div", "v-kv" + (p.row ? "" : " st"), p.items.length ? p.items.map(k => E("span", "", k)) : E("em", "", "empty"))); },
    vars(p) { return E("div", "v-vars", Object.entries(p.o).map(([k, v]) => E("span", "", k + " ", E("b", "", String(v))))); }
  };

  function mount(id) {
    const v = V[id], root = E("section", "viz"), board = E("div", "v-board"), code = E("pre", "v-code"), note = E("p", "v-note"), ask = E("div", "v-ask"), err = E("p", "err"), pos = E("span", "v-pos");
    let run, i = 0, timer = null, speed = 1400; const answered = new Set();
    const btn = (t, f, c = "btn small") => { const b = E("button", c, t); b.type = "button"; b.onclick = f; return b; };
    const range = E("input"); range.type = "range"; range.min = 0; range.setAttribute("aria-label", "Step");
    const stop = () => { clearInterval(timer); timer = null; play.textContent = "Play"; };
    const blocked = () => run.frames[i].ask && !answered.has(i);
    const go = n => { i = Math.max(0, Math.min(run.frames.length - 1, n)); show(); };
    const next = () => { if (blocked()) { stop(); ask.querySelector("button")?.focus(); return; } if (i >= run.frames.length - 1) return stop(); go(i + 1); };
    const play = btn("Play", () => { if (timer) return stop(); if (i >= run.frames.length - 1) go(0); play.textContent = "Pause"; timer = setInterval(() => root.isConnected ? next() : stop(), speed); }, "btn small primary");
    const sp = E("select"); [["Slow", 2400], ["Normal", 1400], ["Fast", 700]].forEach(([t, s]) => { const o = E("option", "", t); o.value = s; sp.append(o); }); sp.value = 1400; sp.setAttribute("aria-label", "Speed"); sp.onchange = () => { speed = +sp.value; if (timer) { stop(); play.click(); } };
    range.oninput = () => { stop(); go(+range.value); };
    function show() {
      const f = run.frames[i];
      board.replaceChildren(...f.parts.map(p => draw[p.t](p)));
      code.replaceChildren(...run.code.map((l, n) => E("span", n === f.line ? "on" : "", l + "\n")));
      note.textContent = f.note; range.value = i; pos.textContent = `Step ${i + 1} of ${run.frames.length}`;
      ask.replaceChildren();
      if (f.ask) {
        const say = E("p", "v-why"); ask.append(E("p", "", E("b", "", f.ask.q)));
        const row = E("div", "row", f.ask.options.map((o, n) => btn(o, ev => { answered.add(i); const ok = n === f.ask.a; [...row.children].forEach((b, m) => b.classList.toggle("right", m === f.ask.a)); if (!ok) ev.currentTarget.classList.add("wrong"); say.textContent = (ok ? "Yes. " : "Not quite. ") + f.ask.why; })));
        ask.append(row, say);
        if (answered.has(i)) { row.children[f.ask.a].classList.add("right"); say.textContent = f.ask.why; }
      }
    }
    const form = E("form", "v-form"), fields = {};
    for (const k in v.fields) { const inp = E("input"); inp.value = v.fields[k][1]; inp.name = k; fields[k] = inp; form.append(E("label", "", v.fields[k][0], inp)); }
    const load = () => { try { run = v.build(Object.fromEntries(Object.entries(fields).map(([k, e]) => [k, e.value]))); err.textContent = ""; answered.clear(); range.max = run.frames.length - 1; if (timer) stop(); go(0); } catch (e) { err.textContent = e.message; } };
    if (Object.keys(fields).length) { form.append(btn("Use my values", null)); form.lastChild.type = "submit"; form.onsubmit = e => { e.preventDefault(); load(); }; }
    root.append(E("h2", "", v.title), form, err, E("div", "v-main", E("div", "v-left", board, note, ask), code), E("div", "v-ctl", btn("Back", () => { stop(); go(i - 1); }), play, btn("Next", () => { stop(); next(); }), range, pos, sp));
    load();
    return root;
  }
  return { mount, all: V };
})();
if (typeof module !== "undefined") module.exports = Viz;
