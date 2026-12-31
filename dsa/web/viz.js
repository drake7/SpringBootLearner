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
      const show = (i, cls = {}) => [arr(a, i == null ? {} : { x: i }, {}, { label: "stream" }), { t: "tree", nodes: h.length ? [...h] : [null], cls }, arr(h, {}, cls, { label: "the same heap, stored as an array", flow: 1 })];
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

  V.prefix = { title: "Count stretches that add up to k", fields: { list: ["Numbers", "2, -1, 2, 1, -1, 1"], k: ["k", "3"] },
    build({ list, k }) {
      const a = nums(list), t = nums(k)[0], seen = [[0, 1]], tot = a.map(() => ""), f = []; let total = 0, count = 0;
      const code = ["seen = {0: 1}", "for x in nums:", "    total += x", "    count += seen.get(total - k, 0)", "    seen[total] = seen.get(total, 0) + 1"], java = ["seen.put(0, 1);", "for (int x : nums) {", "    total += x;", "    count += seen.getOrDefault(total - k, 0);", "    seen.merge(total, 1, Integer::sum); }"];
      const show = (i, cls = {}, hot) => [arr(a, i == null ? {} : { x: i }, cls), arr(tot, {}, i == null ? {} : { [i]: "now" }, { label: "running total" }), { t: "kv", label: "earlier totals (total: how often)", items: seen.map(e => [...e]), hot }, vars({ k: t, count })];
      f.push({ line: 0, note: "Before reading anything the total is 0, so 0 has been seen once.", parts: show(null) });
      a.forEach((x, i) => {
        total += x; tot[i] = total;
        f.push({ line: 2, note: `Add ${x}. The running total is ${total}.`, parts: show(i, { [i]: "look" }) });
        const hit = seen.find(e => e[0] === total - t), cls = { [i]: "look" };
        if (hit) { count += hit[1]; let s = 0; for (let j = i; j >= 0; j--) { s += a[j]; if (s === t) { for (let m = j; m <= i; m++) cls[m] = "good"; break; } } }
        f.push({ line: 3, note: hit ? `An earlier total of ${total} − ${t} = ${total - t} was seen ${hit[1] === 1 ? "once" : hit[1] + " times"}. That's ${hit[1]} more. The green stretch is one of them.` : `We'd need an earlier total of ${total} − ${t} = ${total - t}. There isn't one.`, parts: show(i, cls, hit?.[0]) });
        const old = seen.find(e => e[0] === total); old ? old[1]++ : seen.push([total, 1]);
        f.push({ line: 4, note: `Remember the total ${total}.`, parts: show(i, {}, total) });
      });
      f.push({ line: -1, note: `${count} ${count === 1 ? "stretch adds" : "stretches add"} up to ${t}, found in one pass.`, parts: show(null) });
      return { code, java, frames: f };
    } };

  V.answer = { title: "Smallest daily limit", fields: { list: ["Job sizes", "3, 2, 4, 1, 5, 6"], days: ["Days", "3"] },
    build({ list, days }) {
      const a = nums(list), d = nums(days)[0], f = []; if (a.some(x => x < 1) || d < 1) throw Error("Use positive job sizes and at least 1 day.");
      const code = ["lo, hi = max(jobs), sum(jobs)", "while lo < hi:", "    mid = (lo + hi) // 2", "    if days_needed(mid) <= days: hi = mid", "    else: lo = mid + 1", "return lo"], java = ["int lo = largest, hi = total;", "while (lo < hi) {", "    int mid = lo + (hi - lo) / 2;", "    if (daysNeeded(mid) <= days) hi = mid;", "    else lo = mid + 1; }", "return lo;"];
      const pack = m => { const g = [[]]; let s = 0; a.forEach(x => { if (s + x > m) { g.push([]); s = 0; } g.at(-1).push(x); s += x; }); return g; };
      const show = (o, g) => [vars(o), arr(a, {}, {}, { label: "jobs, in order" }), g ? { t: "kv", label: "filling each day", items: g.map((x, i) => [`day ${i + 1}`, x.join(" + ") + " = " + x.reduce((p, q) => p + q, 0)]) } : null].filter(Boolean);
      let lo = Math.max(...a), hi = a.reduce((x, y) => x + y, 0);
      f.push({ line: 0, note: `The limit is at least ${lo}, the largest job, and never needs to be more than ${hi}, all of them in one day.`, parts: show({ lo, hi, days: d }) });
      while (lo < hi) {
        const m = (lo + hi) >> 1, g = pack(m), ok = g.length <= d;
        f.push({ line: 2, note: `Try a limit of ${m}. Fill each day until the next job doesn't fit.`, parts: show({ lo, mid: m, hi, days: d }, g), ask: { q: `That takes ${g.length} ${g.length === 1 ? "day" : "days"} and you have ${d}. What next?`, options: ["Try a smaller limit", "Try a larger limit"], a: ok ? 0 : 1, why: ok ? "It works, but a smaller one might too. Keep this one as hi." : "Too many days, so this limit and all smaller ones are out." } });
        ok ? hi = m : lo = m + 1;
        f.push({ line: ok ? 3 : 4, note: `The answer is between ${lo} and ${hi}.`, parts: show({ lo, hi, days: d }) });
      }
      f.push({ line: 5, note: `lo and hi meet at ${lo}. That's the smallest limit that works.`, parts: show({ answer: lo, days: d }, pack(lo)) });
      return { code, java, frames: f };
    } };

  V.lru = { title: "A cache that holds 3 keys", fields: {},
    build() {
      const code = ["get(key):", "    move node to newest; return value", "put(key, value):", "    add or update, move to newest", "    if too many: drop oldest from list and map"], java = ["int get(int key)", "    unlink(node); addNewest(node);", "void put(int key, int value)", "    nodes.put(key, n); addNewest(n);", "    if (size > cap) drop oldest from both"];
      let q = []; const val = {}, f = [];
      const show = (cls = {}) => [{ t: "links", cells: q.length ? q.map(k => k) : ["–"], dir: q.map((_, i) => i < q.length - 1 ? 2 : 0), ptr: q.length > 1 ? { oldest: 0, newest: q.length - 1 } : {}, cls: Object.fromEntries(q.map((k, i) => [i, cls[k] || ""])) }, { t: "kv", label: "map (key: value), each pointing at its node", items: q.map(k => [k, val[k]]).sort(), hot: undefined }];
      f.push({ line: -1, note: "The list is ordered by use, oldest on the left. The map finds any node at once.", parts: show() });
      const put = (k, v) => { q = q.filter(x => x !== k); q.push(k); val[k] = v; f.push({ line: 3, note: `put(${k}, "${v}"). It goes to the newest end.`, parts: show({ [k]: "now" }) }); if (q.length > 3) { const o = q[0]; f.push({ line: 4, note: `That's four keys, one too many. ${o} was used longest ago.`, parts: show({ [o]: "bad" }) }); q.shift(); f.push({ line: 4, note: `Unlink ${o} from the list and delete it from the map.`, parts: show() }); } };
      const get = k => { if (!q.includes(k)) { f.push({ line: 0, note: `get(${k}). It isn't in the map, so return -1. No searching needed.`, parts: show() }); return; } f.push({ line: 0, note: `get(${k}). The map leads straight to the node.`, parts: show({ [k]: "look" }) }); q = q.filter(x => x !== k); q.push(k); f.push({ line: 1, note: `Reading counts as use, so ${k} moves to the newest end.`, parts: show({ [k]: "good" }) }); };
      put(1, "a"); put(2, "b"); put(3, "c"); get(1); put(4, "d"); get(2);
      f.push({ line: -1, note: "Every step was a map lookup plus a few link changes, so each call is O(1).", parts: show() });
      return { code, java, frames: f };
    } };

  V.merge = { title: "Merge overlapping intervals", fields: {},
    build() {
      const raw = [[5, 8], [1, 4], [14, 16], [2, 3], [7, 11]], s = [...raw].sort((a, b) => a[0] - b[0]), out = [], f = [];
      const code = ["intervals.sort()", "for start, end in intervals:", "    if out and start <= out[-1][1]:", "        out[-1][1] = max(out[-1][1], end)", "    else: out.append([start, end])"], java = ["Arrays.sort(iv, byStart);", "for (int[] x : iv) {", "    if (last != null && x[0] <= last[1])", "        last[1] = Math.max(last[1], x[1]);", "    else out.add(x); }"];
      const show = (list, i, cls = "now") => [{ t: "bars", label: "intervals", rows: list.map((x, n) => [...x, n === i ? cls : n < i ? "gone" : ""]) }, { t: "bars", label: "merged", rows: out.length ? [out.map(x => [...x, "good"])] : [] }];
      f.push({ line: -1, note: "In this order, any interval might overlap any other.", parts: show(raw, -1) });
      f.push({ line: 0, note: "Sort by start. Now an interval can only touch the last merged one.", parts: show(s, -1) });
      s.forEach(([a, b], i) => {
        const L = out.at(-1), join = L && a <= L[1];
        f.push({ line: 1, note: L ? `${a}–${b}. Does it start by ${L[1]}, where the last merged one ends?` : `${a}–${b} is the first one.`, parts: show(s, i), ...(L ? { ask: { q: "What happens?", options: ["Join the last one", "Start a new one"], a: join ? 0 : 1, why: join ? `${a} is not past ${L[1]}, so they overlap. The end becomes the larger of ${L[1]} and ${b}.` : `${a} is past ${L[1]}, so there's a gap.` } } : {}) });
        if (join) L[1] = Math.max(L[1], b); else out.push([a, b]);
        f.push({ line: join ? 3 : 4, note: join ? `The merged interval is now ${L[0]}–${L[1]}.` : `Start a new merged interval, ${a}–${b}.`, parts: show(s, i, "look") });
      });
      f.push({ line: -1, note: `Five intervals became ${out.length}: ${out.map(x => x.join("–")).join(", ")}.`, parts: show(s, s.length) });
      return { code, java, frames: f };
    } };

  const POS = [[40, 90], [150, 32], [150, 148], [260, 90], [260, 175], [360, 90]];
  V.topo = { title: "Build in a valid order", fields: {},
    build() {
      const E = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [3, 5], [4, 5]], name = "ABCDEF", need = Array(6).fill(0), out = [], f = []; E.forEach(e => need[e[1]]++);
      const code = ["ready = [x for x if needs[x] == 0]", "while ready:", "    x = ready.popleft(); order.append(x)", "    for y in unlocks[x]:", "        needs[y] -= 1", "        if needs[y] == 0: ready.append(y)"], java = ["if (needs[i] == 0) ready.add(i);", "while (!ready.isEmpty()) {", "    int x = ready.poll(); order.add(x);", "    for (int y : unlocks.get(x))", "        needs[y]--;", "        if (needs[y] == 0) ready.add(y); }"];
      let q = [0];
      const show = (now, hot = []) => [{ t: "graph", nodes: POS.map(([x, y], i) => ({ x, y, label: name[i], cls: i === now ? "now" : out.includes(i) ? "gone" : q.includes(i) ? "good" : "", tag: out.includes(i) ? "" : need[i] ? "waits for " + need[i] : "ready" })), edges: E.map(([a, b]) => [a, b, "", a === now && hot.includes(b) ? "hot" : out.includes(a) && a !== now ? "faded" : ""]) }, { t: "stack", row: 1, label: "ready", items: q.map(i => name[i]) }, { t: "stack", row: 1, label: "order", items: out.map(i => name[i]) }];
      f.push({ line: 0, note: "An arrow from A to B means A must come first. Only A waits for nothing.", parts: show() });
      while (q.length) { const x = q.shift(), ys = E.filter(e => e[0] === x).map(e => e[1]); out.push(x); f.push({ line: 2, note: `Take ${name[x]} and add it to the order.`, parts: show(x, ys) }); if (ys.length) { const fresh = []; ys.forEach(y => { if (!--need[y]) { q.push(y); fresh.push(name[y]); } }); f.push({ line: fresh.length ? 5 : 4, note: `${ys.map(y => name[y]).join(" and ")} ${ys.length > 1 ? "each wait" : "waits"} for one thing fewer. ${fresh.length ? fresh.join(" and ") + (fresh.length > 1 ? " are" : " is") + " now ready." : "Nothing new is ready."}`, parts: show(x, ys) }); } }
      f.push({ line: -1, note: `All 6 were placed: ${out.map(i => name[i]).join(", ")}. If some had been left over, there would be a cycle.`, parts: show() });
      return { code, java, frames: f };
    } };

  V.dijkstra = { title: "Cheapest way from A to F", fields: {},
    build() {
      const E = [[0, 1, 7], [0, 2, 2], [2, 1, 3], [1, 3, 1], [2, 4, 8], [3, 4, 2], [3, 5, 6], [4, 5, 1]], name = "ABCDEF", best = { 0: 0 }, done = [], f = [];
      const code = ["heap = [(0, start)]", "while heap:", "    cost, x = heappop(heap)", "    if x in done: continue", "    done.add(x)", "    for y, w in graph[x]: heappush(heap, (cost + w, y))"], java = ["heap.add(new int[]{0, start});", "while (!heap.isEmpty()) {", "    int[] top = heap.poll();", "    if (done[x]) continue;", "    done[x] = true;", "    for (int[] e : graph.get(x)) heap.add(…); }"];
      let h = [[0, 0]];
      const show = (now, hot = []) => [{ t: "graph", nodes: POS.map(([x, y], i) => ({ x, y, label: name[i], cls: i === now ? "now" : done.includes(i) ? "good" : i in best ? "look" : "", tag: i in best ? "cost " + best[i] : "" })), edges: E.map(([a, b, w]) => [a, b, w, a === now && hot.includes(b) ? "hot" : ""]) }, { t: "stack", row: 1, label: "heap, cheapest first (cost, place)", items: h.map(([c, x]) => `${c}, ${name[x]}`) }];
      f.push({ line: 0, note: "Numbers on the arrows are costs. Start at A with cost 0.", parts: show() });
      while (h.length) {
        const [c, x] = h.shift();
        if (done.includes(x)) { f.push({ line: 3, note: `${name[x]} at cost ${c} is an older, dearer entry. ${name[x]} is already done, so skip it.`, parts: show() }); continue; }
        done.push(x); f.push({ line: 4, note: `The cheapest entry is ${name[x]} at cost ${c}. That's final.`, parts: show(x) }); if (x === 5) break;
        const out = E.filter(e => e[0] === x && !done.includes(e[1])), notes = out.map(([, y, w]) => { const n = c + w, old = best[y]; h.push([n, y]); if (old == null || n < old) best[y] = n; return `${name[y]} costs ${c} + ${w} = ${n}` + (old == null ? "" : n < old ? `, better than ${old}` : `, no better than ${old}`); }); h.sort((p, q) => p[0] - q[0]);
        if (out.length) f.push({ line: 5, note: `From ${name[x]}: ${notes.join("; ")}.`, parts: show(x, out.map(e => e[1])) });
      }
      f.push({ line: -1, note: `The cheapest route to F costs ${best[5]}. The direct-looking first step, A to B for 7, wasn't on it.`, parts: show() });
      return { code, java, frames: f };
    } };

  /* ---------- pictures for the "How to approach a problem" chapter ---------- */
  V.waste = { title: "Best run of three, two ways", fields: {},
    build() {
      const a = [4, 2, 7, 1, 3, 5], f = [], sum = i => a[i] + a[i + 1] + a[i + 2]; let slow = 0, quick = 0;
      const show = (i, sc, qc, both = true) => [arr(a, {}, sc, { label: "Start again each time", win: [i, i + 2] }), arr(a, {}, qc, { label: "Keep the total and slide", win: both ? [i, i + 2] : null }), vars({ "numbers read, starting again": slow, "sliding": quick })];
      slow = quick = 3; f.push({ line: -1, note: `Both ways read the first three numbers: 4 + 2 + 7 = 13.`, parts: show(0, { 0: "look", 1: "look", 2: "look" }, { 0: "look", 1: "look", 2: "look" }) });
      for (let i = 1; i < 4; i++) {
        slow += 3; quick += 1;
        f.push({ line: -1, note: `Move one along. Starting again reads ${a[i]} and ${a[i + 1]} a second time. Sliding drops ${a[i - 1]}, adds ${a[i + 2]}, and gets the same ${sum(i)}.`, parts: show(i, { [i]: "bad", [i + 1]: "bad", [i + 2]: "look" }, { [i - 1]: "gone", [i + 2]: "good" }) });
      }
      f.push({ line: -1, note: `${slow} reads against ${quick}. The red ones were the wasted work. On a long list with runs of 1,000, the gap is about 1,000 times.`, parts: show(3, { 3: "bad", 4: "bad", 5: "look" }, { 2: "gone", 5: "good" }) });
      return { frames: f };
    } };

  V.shortest = { title: "Shortest run with a sum of at least 7", fields: {},
    build() {
      const a = [2, 1, 5, 2, 3], t = 7, f = []; let left = 0, total = 0, best = "none";
      const show = (r, cls = {}) => [arr(a, r == null ? {} : { left, right: r }, { ...Object.fromEntries(a.map((_, i) => [i, i < left ? "gone" : ""])), ...cls }, { win: r == null ? null : [left, r] }), vars({ sum: total, target: t, best })];
      f.push({ line: -1, note: "The window starts empty. Grow it on the right until the sum reaches 7.", parts: show(null) });
      a.forEach((x, r) => {
        total += x; f.push({ line: -1, note: `Add ${x}. The sum is ${total}${total >= t ? ", which is enough." : ", still under 7."}`, parts: show(r, { [r]: "look" }) });
        while (total >= t) {
          const len = r - left + 1, better = best === "none" || len < best; if (better) best = len;
          f.push({ line: -1, note: `This run has ${len} numbers${better ? ", the shortest so far" : ", no better than " + best}. Record it before shrinking.`, parts: show(r, Object.fromEntries(Array.from({ length: len }, (_, k) => [left + k, "good"]))) });
          const gone = a[left]; total -= gone; left++; f.push({ line: -1, note: `Drop ${gone} from the left. The sum falls to ${total}.`, parts: show(r) });
        }
      });
      f.push({ line: -1, note: `Done. The answer is ${best}. Each number came in once and went out at most once.`, parts: show(null) });
      return { frames: f };
    } };

  V.balanced = { title: "Longest stretch with equal wins and losses", fields: {},
    build() {
      const s = [..."LWWLWLLL"], first = [[0, "start"]], tot = s.map(() => ""), f = []; let total = 0, best = 0;
      const show = (i, cls = {}, hot) => [arr(s, i == null ? {} : { i }, cls, { label: "results" }), arr(tot, {}, i == null ? {} : { [i]: "now" }, { label: "running total (win +1, loss −1)" }), { t: "kv", label: "first place each total was seen", items: first.map(e => [...e]), hot }, vars({ best })];
      f.push({ line: -1, note: "Count a win as +1 and a loss as −1. Before the first match the total is 0.", parts: show(null) });
      s.forEach((c, i) => {
        total += c === "W" ? 1 : -1; tot[i] = total; const e = first.find(x => x[0] === total);
        if (e) { const from = e[1] === "start" ? 0 : e[1] + 1, len = i - from + 1, up = len > best; best = Math.max(best, len);
          f.push({ line: -1, note: `The total is ${total} again. So everything since then cancels out: ${len} matches${up ? ", the best so far" : ""}.`, parts: show(i, Object.fromEntries(Array.from({ length: len }, (_, k) => [from + k, "good"])), total) }); }
        else { first.push([total, i]); f.push({ line: -1, note: `The total is ${total} for the first time. Remember position ${i}.`, parts: show(i, { [i]: "look" }, total) }); }
      });
      f.push({ line: -1, note: `The longest balanced stretch has ${best} matches, found in one pass.`, parts: show(null) });
      return { frames: f };
    } };

  V.pump = { title: "Slowest pump that empties the tanks in 8 hours", fields: {},
    build() {
      const tanks = [3, 6, 7, 11], hours = 8, rates = Array.from({ length: 11 }, (_, i) => i + 1), f = []; let lo = 1, hi = 11;
      const cls = () => Object.fromEntries(rates.map((r, i) => [i, r < lo ? "gone" : r >= hi && hi < 11 ? "good" : ""]));
      const show = (p, c = {}, r) => [arr(rates, p, { ...cls(), ...c }, { label: "possible rates, litres an hour", noidx: 1 }), ...(r ? [{ t: "kv", label: `hours for each tank at rate ${r}`, items: tanks.map(t => [t + " litres", Math.ceil(t / r)]) }] : [{ t: "kv", label: "tanks", items: tanks.map((t, i) => ["tank " + (i + 1), t + " litres"]) }])];
      f.push({ line: -1, note: "The answer is one of these rates. The biggest tank holds 11, so we never need to go faster than that.", parts: show({ lo: 0, hi: 10 }) });
      while (lo < hi) {
        const m = (lo + hi) >> 1, need = tanks.reduce((x, t) => x + Math.ceil(t / m), 0), ok = need <= hours;
        f.push({ line: -1, note: `Try ${m}. The tanks need ${tanks.map(t => Math.ceil(t / m)).join(" + ")} = ${need} hours. ${ok ? "That fits in 8." : "Too slow for 8."}`, parts: show({ lo: lo - 1, mid: m - 1, hi: hi - 1 }, { [m - 1]: "now" }, m) });
        ok ? hi = m : lo = m + 1;
        f.push({ line: -1, note: ok ? `So every faster rate works too. Keep ${m} and look lower.` : `So every slower rate fails too. Drop them all at once.`, parts: show({ lo: lo - 1, hi: hi - 1 }) });
      }
      f.push({ line: -1, note: `lo and hi meet at ${lo}, the slowest rate that works.`, parts: show({ lo: lo - 1 }, { [lo - 1]: "good" }, lo) });
      return { frames: f };
    } };

  V.lock = { title: "Every code, one turn further out each time", fields: {},
    build() {
      const jam = new Set(["0,3", "1,3", "2,3", "3,3", "3,2", "3,1", "8,1", "9,4", "6,6", "7,6"]), goal = "2,5", f = [], dist = { "0,0": 0 }; let edge = ["0,0"], turns = 0;
      const show = fresh => { const cls = {}, cells = Array.from({ length: 10 }, (_, y) => Array.from({ length: 10 }, (_, x) => { const k = y + "," + x; if (jam.has(k)) { cls[k] = "wall"; return ""; } if (k in dist) { cls[k] = fresh.includes(k) ? k === goal ? "good" : "now" : "look"; return dist[k]; } return k === goal ? "goal" : ""; })); return [{ t: "grid", cells, cls, cols: [..."0123456789"], rows: [..."0123456789"], label: "first dial down, second dial across" }]; };
      f.push({ line: -1, note: "Two dials here, so every code fits on a grid. Dark codes are jammed. Start at 00.", parts: show(edge) });
      while (!(goal in dist)) {
        turns++; const next = [];
        edge.forEach(k => { const [y, x] = k.split(",").map(Number); [[1, 0], [9, 0], [0, 1], [0, 9]].forEach(([a, b]) => { const n = `${(y + a) % 10},${(x + b) % 10}`; if (!jam.has(n) && !(n in dist)) { dist[n] = turns; next.push(n); } }); });
        edge = next;
        f.push({ line: -1, note: goal in dist ? `Turn ${turns} reaches the goal, 25. Nothing closer reached it, so ${turns} is the fewest.` : turns === 1 ? "One turn reaches four codes. 9 is next to 0, so two of them are on the far side." : `Turn ${turns} reaches ${next.length} new codes, all touching the last ring.`, parts: show(edge) });
      }
      return { frames: f };
    } };

  V.shifts = { title: "Best points from each task to the end", fields: {},
    build() {
      const p = [5, 4, 4, 6, 3], rest = [2, 0, 1, 0, 0], n = 5, best = ["", "", "", "", "", 0], f = [];
      const show = (i, cls = {}, b = {}) => [arr(p, i == null ? {} : { i }, cls, { label: "points" }), arr(rest, {}, {}, { label: "tasks to skip after it" }), arr([...best], {}, b, { label: "best from here on (the last box is \"nothing left\")" })];
      f.push({ line: -1, note: "Work from the end. After the last task there's nothing left to earn, so 0.", parts: show(null, {}, { 5: "good" }) });
      for (let i = n - 1; i >= 0; i--) {
        const nx = Math.min(n, i + 1 + rest[i]), take = p[i] + best[nx], skip = best[i + 1], block = Object.fromEntries(Array.from({ length: nx - i - 1 }, (_, k) => [i + 1 + k, "gone"]));
        f.push({ line: -1, note: `Task ${i}. Do it: ${p[i]} + ${best[nx]} = ${take}${nx > i + 1 ? `, skipping ${nx - i - 1}` : ""}. Leave it: ${skip}.`, parts: show(i, { [i]: "now", ...block }, { [nx]: "look", [i + 1]: "look" }) });
        best[i] = Math.max(take, skip); f.push({ line: -1, note: `Keep the larger, ${best[i]}.`, parts: show(i, { [i]: "now" }, { [i]: "good" }) });
      }
      f.push({ line: -1, note: `The first box is the answer: ${best[0]}. Each box was worked out once.`, parts: show(null, {}, { 0: "good" }) });
      return { frames: f };
    } };

  V.winfail = { title: "A window misses the answer", fields: {},
    build() {
      const a = [3, -2, 5], v = (s, o = {}) => vars({ sum: s, target: 5, ...o }), w = (l, r, cls = {}) => arr(a, { left: l, right: r }, cls, { win: [l, r] });
      return { frames: [
        { line: -1, note: "Find a stretch that adds up to exactly 5. Start with 3. Too small, so grow.", parts: [w(0, 0, { 0: "look" }), v(3)] },
        { line: -1, note: "Add −2. The sum went down to 1, although the window grew. Keep growing.", parts: [w(0, 1, { 1: "look" }), v(1)] },
        { line: -1, note: "Add 5. The sum is 6, too big, so shrink from the left.", parts: [w(0, 2, { 2: "look" }), v(6)] },
        { line: -1, note: "Drop 3. The sum is 3, too small again, and there's nothing left to add. The window gives up.", parts: [w(1, 2, { 0: "gone" }), v(3)] },
        { line: -1, note: "But the last number alone is 5. A negative number broke the rule that shrinking always lowers the sum.", parts: [arr(a, {}, { 0: "gone", 1: "bad", 2: "good" }), v(5)] },
        { line: -1, note: "Running totals don't mind. The total is 6 now and it was 1 before, and 6 − 1 = 5.", parts: [arr(a, {}, { 2: "good" }), arr([3, 1, 6], {}, { 1: "look", 2: "now" }, { label: "running total" })] }] };
    } };

  V.greedyfail = { title: "Make 6 from notes of 1, 3 and 4", fields: {},
    build() {
      const s = (g, gl, d, dl, note) => ({ line: -1, note, parts: [{ t: "stack", row: 1, label: "Greedy: always take the biggest that fits", items: g }, vars({ "still to make": gl, notes: g.length }), { t: "stack", row: 1, label: "Look at every choice", items: d }, vars({ "still to make": dl, notes: d.length })] });
      return { frames: [s([], 6, [], 6, "Both have to make 6 with as few notes as possible."), s([4], 2, [], 6, "Greedy grabs the 4. It looks like the best start."), s([4, 1], 1, [], 6, "Now 2 is left. A 3 doesn't fit, so it has to take a 1."), s([4, 1, 1], 0, [], 6, "And another. Three notes."), s([4, 1, 1], 0, [3], 3, "Taking a 3 first looks worse, because more is left."), s([4, 1, 1], 0, [3, 3], 0, "But a second 3 finishes it. Two notes. The best first step wasn't the biggest one.")] };
    } };

  V.greedy = { title: "Fit the most talks into one room", fields: {},
    build() {
      const s = [[1, 4], [3, 5], [0, 6], [5, 7], [6, 9], [8, 10]], cls = s.map(() => ""), took = [], f = [];
      const show = () => [{ t: "bars", label: "talks, sorted by when they end", rows: s.map((x, i) => [...x, cls[i]]) }, { t: "bars", label: "the room", rows: took.length ? [took.map(x => [...x, "good"])] : [] }];
      f.push({ line: -1, note: "Sort the talks by when they end. The one that ends first leaves the most room for the rest.", parts: show() });
      s.forEach(([a, b], i) => { const end = took.length ? took.at(-1)[1] : 0, ok = a >= end; cls[i] = ok ? "good" : "gone"; if (ok) took.push([a, b]); f.push({ line: -1, note: ok ? `${a}–${b} starts after the room is free. Take it.` : `${a}–${b} starts before ${end}, so it clashes. Skip it for good.`, parts: show() }); });
      f.push({ line: -1, note: `${took.length} talks fit. We never went back on a choice.`, parts: show() });
      return { frames: f };
    } };

  V.repeat = { title: "Ways to climb 4 stairs, 1 or 2 at a time", fields: {},
    build() {
      const n = [4, 3, 2, 2, 1, 1, 0, 1, 0, null, null, null, null, null, null], t = (cls, note, o) => ({ line: -1, note, parts: [{ t: "tree", nodes: n, cls }, vars(o)] });
      return { frames: [
        t({ 0: "now" }, "The ways to climb 4 stairs depend on the ways to climb 3 and 2.", { "questions asked": 1 }),
        t({ 0: "look", 1: "now", 2: "now" }, "Each of those asks two smaller questions.", { "questions asked": 3 }),
        t({ 0: "look", 1: "look", 2: "look", 3: "now", 4: "now", 5: "now", 6: "now" }, "And so on, down to 1 and 0.", { "questions asked": 7 }),
        t({ 2: "bad", 3: "bad", 5: "bad", 6: "bad", 7: "bad", 8: "bad" }, "Look at the red parts. \"How many ways for 2?\" is worked out twice, with everything under it.", { "questions asked": 9 }),
        t({ 0: "good", 1: "good", 3: "good", 4: "good", 7: "good", 8: "good", 2: "look", 5: "gone", 6: "gone" }, "Remember each answer the first time. The second 2 becomes a lookup, and its branch disappears.", { "different questions": 5 }),
        t({ 0: "good", 1: "good", 3: "good", 4: "good", 7: "good", 8: "good", 2: "look", 5: "gone", 6: "gone" }, "That's DP. For 40 stairs, the plain tree asks over 300 million questions. With memory there are only 41.", { "different questions": 5 })] };
    } };

  V.cheap = { title: "Fewest moves or lowest cost?", fields: {},
    build() {
      const N = [[60, 150, "A"], [200, 50, "B"], [345, 150, "C"]], g = (cls, tag, hot, note) => ({ line: -1, note, parts: [{ t: "graph", nodes: N.map(([x, y, label], i) => ({ x, y, label, cls: cls[i] || "", tag: tag[i] || "" })), edges: [[0, 2, 10], [0, 1, 2], [1, 2, 3]].map((e, i) => [...e, hot.includes(i) ? "hot" : ""]) }] });
      return { frames: [
        g({ 0: "now" }, {}, [], "Get from A to C. The numbers are costs."),
        g({ 0: "look", 1: "now", 2: "now" }, { 1: "1 move", 2: "1 move" }, [0, 1], "BFS counts moves. Both B and C are 1 move away, so it has reached C."),
        g({ 0: "look", 2: "good" }, { 2: "1 move, cost 10" }, [0], "It answers with the direct link. Fewest moves, but it costs 10."),
        g({ 0: "look", 1: "now" }, { 1: "cost 2", 2: "cost 10" }, [0, 1], "Dijkstra goes on from the cheapest place so far. That's B, at 2."),
        g({ 0: "look", 1: "look", 2: "good" }, { 1: "cost 2", 2: "cost 5" }, [1, 2], "From B, C costs 2 + 3 = 5. More moves, half the price.")] };
    } };

  /* the same steps in Java, line for line */
  const JAVA = {
    hash: ["for (int i = 0; i < items.length; i++) {", "    int need = target - items[i];", "    if (seen.containsKey(need)) return …;", "    seen.put(items[i], i); }"],
    two: ["int l = 0, r = a.length - 1;", "while (l < r) {", "    if (a[l] + a[r] == target) return …;", "    if (a[l] + a[r] < target) l++;", "    else r--; }"],
    window: ["for (int right = 0; right < n; right++) {", "    if (last.getOrDefault(c, -1) >= left)", "        left = last.get(c) + 1;", "    last.put(c, right);", "    best = Math.max(best, right - left + 1); }"],
    stack: ["for (int i = 0; i < orders.length; i++) {", "    while (!st.isEmpty() && orders[st.peek()] < orders[i]) {", "        int j = st.pop(); wait[j] = i - j; }", "    st.push(i); }"],
    binary: ["int lo = 0, hi = a.length;", "while (lo < hi) {", "    int mid = lo + (hi - lo) / 2;", "    if (a[mid] < target) lo = mid + 1;", "    else hi = mid; }", "return lo;"],
    list: ["ListNode prev = null, cur = head;", "while (cur != null) {", "    ListNode nxt = cur.next;", "    cur.next = prev;", "    prev = cur; cur = nxt; }", "return prev;"],
    tree: ["int levels(TreeNode node) {", "    if (node == null) return 0;", "    int left = levels(node.left);", "    int right = levels(node.right);", "    return 1 + Math.max(left, right); }"],
    heap: ["for (int x : stream) {", "    heap.add(x);", "    if (heap.size() > 3)", "        heap.poll(); }", "return heap.peek();"],
    grid: ["q.add(start); seen[0][0] = true;", "while (!q.isEmpty()) {", "    int[] cell = q.poll();", "    for (int[] m : moves)", "        if (!seen[r][c]) { mark it; q.add(…); } }"],
    back: ["void walk(int i) {", "    if (i == items.length) { save a copy; return; }", "    walk(i + 1);                 // skip", "    path.add(items[i]);          // choose", "    walk(i + 1);                 // explore", "    path.remove(path.size()-1);  // undo }"],
    coin: ["Arrays.fill(best, INF); best[0] = 0;", "for (int a = 1; a <= amount; a++)", "    for (int n : notes)", "        best[a] = Math.min(best[a], best[a - n] + 1);"],
    lcs: ["if (a.charAt(i-1) == b.charAt(j-1))", "    t[i][j] = t[i-1][j-1] + 1;", "else", "    t[i][j] = Math.max(t[i-1][j], t[i][j-1]);"]
  };

  /* ---------- drawing ---------- */
  const S = (n, a = {}, ...k) => { const e = document.createElementNS("http://www.w3.org/2000/svg", n); for (const x in a) e.setAttribute(x, a[x]); k.flat().forEach(c => e.append(c)); return e; };
  const E = (n, c, ...k) => { const e = document.createElement(n); if (c) e.className = c; e.append(...k.flat().filter(x => x != null)); return e; };
  /* data-k names a thing across steps, so it can glide from where it was. Repeats are numbered in order. */
  const key = (e, k) => { e.dataset.k = k; return e; };
  const keyer = () => { const n = {}; return v => `${v}#${n[v] = (n[v] || 0) + 1}`; };
  const svg = (w, h, ...k) => { const s = S("svg", { viewBox: `0 0 ${w} ${h}`, class: "v-svg", style: `max-width:${w}px`, "aria-hidden": "true" }); s.append(...k.flat(Infinity)); return s; };
  const PCOL = { l: "p1", left: "p1", lo: "p1", prev: "p1", r: "p2", right: "p2", hi: "p2", nxt: "p2" };
  function pointers(ptr, x, y) {
    const at = {}; Object.entries(ptr).forEach(([k, i]) => (at[i] ??= []).push(k));
    return Object.entries(at).map(([i, ks]) => { const cx = x(+i); return [...ks.map(k => key(S("path", { d: `M${cx} ${y}l6 9h-12z`, class: PCOL[k] || "p0" }), "tip " + k)).reverse(), ...ks.map((k, n) => key(S("text", { x: cx, y: y + 23 + n * 14, class: "v-ptr " + (PCOL[k] || "p0") }, k), "ptr " + k))]; });
  }
  const draw = {
    arr(p) {
      const w = 46, n = Math.max(p.cells.length, 1), W = n * w + 4, hasPtr = Object.keys(p.ptr).length, x = i => 2 + i * w + w / 2, k = [], nk = keyer();
      const win = p.win && p.win[1] >= p.win[0] && key(S("rect", { x: 2 + p.win[0] * w, y: 18, width: (p.win[1] - p.win[0] + 1) * w, height: 42, class: "v-win" }), "win");
      p.cells.forEach((c, i) => { k.push(key(S("rect", { x: 2 + i * w, y: 18, width: w, height: 42, class: "v-cell " + (p.cls[i] || "") }), "cell " + i), key(S("text", { x: x(i), y: 45, class: "v-val " + (p.cls[i] || "") }, String(c)), p.flow ? "val " + nk(c) : "text " + i), p.noidx ? "" : S("text", { x: x(i), y: 12, class: "v-idx" }, String(i))); });
      if (win) k.push(win);
      if (hasPtr) k.push(pointers(p.ptr, x, 64));
      return E("figure", "v-part", p.label && E("figcaption", "", p.label), svg(W, hasPtr ? 104 : 62, k));
    },
    links(p) {
      const w = 84, n = p.cells.length, x = i => 26 + i * w, k = [], nk = keyer();
      p.cells.forEach((c, i) => { const id = nk(c); k.push(key(S("circle", { cx: x(i), cy: 30, r: 22, class: "v-cell " + (p.cls?.[i] || "") }), "node " + id), key(S("text", { x: x(i), y: 36, class: "v-val" }, String(c)), "val " + id));
        if (p.dir[i] >= 1) k.push(key(S("path", { d: `M${x(i) + 24} 24H${x(i + 1) - 32}m-1 -6l9 6l-9 6z`, class: "v-arrow" }), "on " + i));
        if (p.dir[i] === -1) k.push(key(S("path", { d: `M${x(i) - 24} 36H${x(i - 1) + 32}m1 -6l-9 6l9 6z`, class: "v-arrow back" }), "back " + i));
        if (p.dir[i] === 2) k.push(S("path", { d: `M${x(i + 1) - 24} 38H${x(i) + 32}m1 -5l-8 5l8 5z`, class: "v-arrow" })); });
      return E("figure", "v-part", svg(n * w - 30, 100, k, pointers(p.ptr, x, 58)));
    },
    tree(p) {
      const depth = Math.floor(Math.log2(p.nodes.length)) + 1, W = Math.max(150, 2 ** (depth - 1) * 58), k = [], pos = i => { const d = Math.floor(Math.log2(i + 1)), at = i + 1 - 2 ** d; return [(at + .5) * W / 2 ** d, 24 + d * 58]; };
      const lab = p.lab || {}, nk = keyer();
      p.nodes.forEach((v, i) => { if (v == null || !i) return; const [x, y] = pos(i), [a, b] = pos((i - 1) >> 1); k.unshift(S("line", { x1: a, y1: b, x2: x, y2: y, class: "v-edge" })); });
      p.nodes.forEach((v, i) => { if (v == null) return; const [x, y] = pos(i); const id = nk(v); k.push(key(S("circle", { cx: x, cy: y, r: 20, class: "v-cell " + (p.cls[i] || "") }), "node " + id), key(S("text", { x, y: y + 6, class: "v-val " + (p.cls[i] || "") }, String(v)), "val " + id)); if (i in lab) k.push(key(S("text", { x: x + 25, y: y - 8, class: "v-lab" }, "= " + lab[i]), "lab " + i)); });
      return E("figure", "v-part", svg(W + (p.lab ? 24 : 0), depth * 58 - 8, k));
    },
    grid(p) {
      const w = 44, ox = p.rows ? 30 : 2, oy = p.cols ? 24 : 2, k = [];
      p.cells.forEach((r, y) => r.forEach((v, x) => { const c = p.cls[`${y},${x}`] || ""; k.push(key(S("rect", { x: ox + x * w, y: oy + y * w, width: w, height: w, class: "v-cell " + c }), `cell ${y},${x}`), key(S("text", { x: ox + x * w + w / 2, y: oy + y * w + 28, class: (v === "goal" ? "v-idx" : "v-val") + " " + c }, String(v)), `text ${y},${x}`)); }));
      (p.cols || []).forEach((c, x) => k.push(S("text", { x: ox + x * w + w / 2, y: 16, class: "v-ptr p0" }, c)));
      (p.rows || []).forEach((c, y) => k.push(S("text", { x: 14, y: oy + y * w + 28, class: "v-ptr p0" }, c)));
      return E("figure", "v-part", p.label && E("figcaption", "", p.label), svg(ox + p.cells[0].length * w + 2, oy + p.cells.length * w + 2, k));
    },
    graph(p) {
      const R = 19, k = [];
      const dots = []; p.edges.forEach(([a, b, w, c]) => { const A = p.nodes[a], B = p.nodes[b], dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy), ux = dx / L, uy = dy / L, x1 = A.x + ux * R, y1 = A.y + uy * R, x2 = B.x - ux * (R + 9), y2 = B.y - uy * (R + 9);
        k.push(S("path", { d: `M${x1} ${y1}L${x2} ${y2}M${x2 + ux * 9} ${y2 + uy * 9}l${-ux * 10 - uy * 5} ${-uy * 10 + ux * 5}l${uy * 10} ${-ux * 10}z`, class: "v-link " + c })); if (c === "hot") dots.push(S("circle", { r: 5, class: "v-dot", "data-run": `${x1} ${y1} ${x2} ${y2}` })); if (w !== "") k.push(S("text", { x: (A.x + B.x) / 2 - uy * 13, y: (A.y + B.y) / 2 + ux * 13 + 5, class: "v-lab mid" }, String(w))); });
      p.nodes.forEach(n => { k.push(key(S("circle", { cx: n.x, cy: n.y, r: R, class: "v-cell " + n.cls }), "node " + n.label), S("text", { x: n.x, y: n.y + 6, class: "v-val" }, n.label)); if (n.tag) k.push(S("text", { x: n.x, y: n.y > 100 ? n.y + R + 13 : n.y - R - 5, class: "v-idx" }, n.tag)); });
      return E("figure", "v-part", svg(405, 214, k, dots));
    },
    bars(p) {
      const w = 22, k = [], line = r => Array.isArray(r[0]) ? r : [r]; for (let i = 0; i <= 17; i += 1) k.push(S("line", { x1: 12 + i * w, x2: 12 + i * w, y1: 0, y2: Math.max(1, p.rows.length) * 28, class: "v-tick" }));
      p.rows.forEach((r, y) => line(r).forEach(([a, b, c]) => k.push(key(S("rect", { x: 12 + a * w, y: y * 28 + 3, width: (b - a) * w, height: 22, class: "v-cell " + c }), `bar ${p.label === "intervals" ? a + "-" + b : y + " " + a}`), key(S("text", { x: 12 + (a + b) / 2 * w, y: y * 28 + 19, class: "v-val sm" }, b - a > 1 ? `${a}–${b}` : ""), `span ${p.label === "intervals" ? a + "-" + b : y + " " + a}`))));
      return E("figure", "v-part", E("figcaption", "", p.label), svg(400, Math.max(1, p.rows.length) * 28 + 2, k));
    },
    kv(p) { return E("figure", "v-part", E("figcaption", "", p.label), E("div", "v-kv", p.items.length ? p.items.map(([k, v]) => key(E("span", k === p.hot ? "hot" : "", `${k}: ${v}`), "kv " + k)) : E("em", "", "empty"))); },
    stack(p) { const nk = keyer(); return E("figure", "v-part", E("figcaption", "", p.label), E("div", "v-kv" + (p.row ? "" : " st"), p.items.length ? p.items.map(k => key(E("span", "", String(k)), "item " + nk(k))) : E("em", "", "empty"))); },
    vars(p) { return E("div", "v-vars", Object.entries(p.o).map(([k, v]) => E("span", "", k + " ", E("b", "", String(v))))); }
  };

  /* ---------- motion ----------
     Each step is drawn fresh. look() notes where every named thing was, and glide() plays each one from there to its new
     place. New things pop in. With reduced motion set, steps simply change. */
  const still = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion:reduce)").matches;
  const things = board => { const m = new Map(); [...board.children].forEach((part, n) => part.querySelectorAll("[data-k]").forEach(e => m.set(n + (part.querySelector("figcaption")?.textContent || "") + e.dataset.k, e))); return m; };
  function look(board) { const at = new Map(), o = board.getBoundingClientRect(); things(board).forEach((e, k) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); at.set(k, { x: b.x - o.x, y: b.y - o.y, w: +e.getAttribute("width") || 0, fill: c.fill, bg: c.backgroundColor, text: e.textContent }); }); return at; }
  function glide(board, was, ms) {
    const o = board.getBoundingClientRect(), opt = { duration: ms, easing: "cubic-bezier(.3,0,.15,1)" };
    const now = [...things(board)].map(([k, e]) => { const s = e.ownerSVGElement, r = s?.getBoundingClientRect(), c = getComputedStyle(e); return { e, a: was.get(k), b: e.getBoundingClientRect(), scale: s ? r.width / s.viewBox.baseVal.width || 1 : 1, fill: c.fill, bg: c.backgroundColor }; });
    now.forEach(({ e, a, b, scale, fill, bg }) => {
      const isSvg = !!e.ownerSVGElement, from = {}, to = {};
      if (!a) return void e.animate([{ opacity: 0, ...(isSvg ? {} : { transform: "scale(.6)" }) }, { opacity: 1, ...(isSvg ? {} : { transform: "none" }) }], { duration: ms * .8, easing: "ease-out" });
      const dx = (a.x - (b.x - o.x)) / scale, dy = (a.y - (b.y - o.y)) / scale, w = +e.getAttribute("width") || 0;
      if (Math.abs(dx) + Math.abs(dy) > .6 && b.width) { from.transform = `translate(${dx}px,${dy}px)`; to.transform = "none"; }
      if (isSvg && a.w !== w) { from.width = a.w + "px"; to.width = w + "px"; }
      if (isSvg && a.fill !== fill) { from.fill = a.fill; to.fill = fill; }
      if (!isSvg && a.bg !== bg) { from.backgroundColor = a.bg; to.backgroundColor = bg; }
      if (e.tagName === "text" && a.text !== e.textContent) { from.opacity = 0; to.opacity = 1; }
      if (Object.keys(from).length) e.animate([from, to], opt);
    });
  }
  /* a dot travels along each highlighted link */
  const runDots = board => board.querySelectorAll("[data-run]").forEach(d => { const [a, b, x, y] = d.dataset.run.split(" "); if (still()) return d.remove(); d.animate([{ transform: `translate(${a}px,${b}px)` }, { transform: `translate(${x}px,${y}px)` }], { duration: 900, iterations: 3, easing: "ease-in-out" }).onfinish = () => d.remove(); });
  /* start when it comes into view, once */
  const onSight = (el, f) => { const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); f(); } }, { threshold: .6 }); io.observe(el); };

  let lang = "java";
  /* mount(id, onlang) is the full player with code and questions. mount(id, null, { mini: true }) is a small one that only
     moves and explains; it starts by itself when it's on screen and stops at the end. */
  function mount(id, onlang, { mini } = {}) {
    const v = V[id], root = E("section", "viz" + (mini ? " mini" : "")), board = E("div", "v-board"), code = E("pre", "v-code"), note = E("p", "v-note"), ask = E("div", "v-ask"), err = E("p", "err"), pos = E("span", "v-pos");
    let steps, i = 0, timer = null, speed = 1400; const answered = new Set();
    const btn = (t, f, c = "btn small") => { const b = E("button", c, t); b.type = "button"; b.onclick = f; return b; };
    const range = E("input"); range.type = "range"; range.min = 0; range.setAttribute("aria-label", "Step");
    const label = () => { play.textContent = timer ? "Pause" : steps && i >= steps.frames.length - 1 ? "Replay" : "Play"; };
    const stop = () => { clearTimeout(timer); timer = null; label(); };
    const wait = () => (450 + steps.frames[i].note.length * 32) * speed / 1400;      // longer notes stay up longer
    const tick = () => { timer = setTimeout(() => { if (!root.isConnected) return stop(); next(); if (timer) i >= steps.frames.length - 1 ? stop() : tick(); }, wait()); };
    const blocked = () => !mini && steps.frames[i].ask && !answered.has(i);
    const go = n => { const was = board.childElementCount && !still() ? look(board) : null; i = Math.max(0, Math.min(steps.frames.length - 1, n)); show(); if (was) glide(board, was, Math.min(520, speed * .45)); runDots(board); };
    const next = () => { if (blocked()) { stop(); ask.querySelector("button")?.focus(); return; } if (i >= steps.frames.length - 1) return stop(); go(i + 1); };
    const pick = E("div", "tabs slim", [["java", "Java"], ["python", "Python"]].map(([k, t]) => { const b = btn(t, () => { api.lang(k); onlang?.(k); show(); }, ""); b.dataset.k = k; return b; }));
    const play = btn("Play", () => { if (timer) return stop(); if (i >= steps.frames.length - 1) go(0); tick(); label(); }, "btn small primary");
    const sp = E("select"); [["Slow", 2400], ["Normal", 1400], ["Fast", 700]].forEach(([t, s]) => { const o = E("option", "", t); o.value = s; sp.append(o); }); sp.value = 1400; sp.setAttribute("aria-label", "Speed"); sp.onchange = () => { speed = +sp.value; if (timer) { stop(); play.click(); } };
    range.oninput = () => { stop(); go(+range.value); };
    function show() {
      const f = steps.frames[i]; label(); [...pick.children].forEach(b => b.className = b.dataset.k === lang ? "on" : "");
      board.replaceChildren(...f.parts.map(p => draw[p.t](p)));
      if (!mini) code.replaceChildren(...(lang === "java" ? steps.java || JAVA[id] : steps.code).map((l, n) => E("span", n === f.line ? "on" : "", l + "\n")));
      note.textContent = f.note; range.value = i; pos.textContent = `Step ${i + 1} of ${steps.frames.length}`;
      ask.replaceChildren();
      if (f.ask && !mini) {
        const say = E("p", "v-why"); ask.append(E("p", "", E("b", "", f.ask.q)));
        const row = E("div", "row", f.ask.options.map((o, n) => btn(o, ev => { answered.add(i); const ok = n === f.ask.a; [...row.children].forEach((b, m) => b.classList.toggle("right", m === f.ask.a)); if (!ok) ev.currentTarget.classList.add("wrong"); say.textContent = (ok ? "Yes. " : "Not quite. ") + f.ask.why; })));
        ask.append(row, say);
        if (answered.has(i)) { row.children[f.ask.a].classList.add("right"); say.textContent = f.ask.why; }
      }
    }
    const form = E("form", "v-form"), fields = {};
    for (const k in v.fields) { const inp = E("input"); inp.value = v.fields[k][1]; inp.name = k; fields[k] = inp; form.append(E("label", "", v.fields[k][0], inp)); }
    const load = () => { try { steps = v.build(Object.fromEntries(Object.entries(fields).map(([k, e]) => [k, e.value]))); err.textContent = ""; answered.clear(); range.max = steps.frames.length - 1; if (timer) stop(); board.replaceChildren(); go(0); settle(); } catch (e) { err.textContent = e.message; } };
    if (!mini && Object.keys(fields).length) { form.append(btn("Use my values", null)); form.lastChild.type = "submit"; form.onsubmit = e => { e.preventDefault(); load(); }; }
    const back = btn("Back", () => { stop(); go(i - 1); }), fwd = btn("Next", () => { stop(); next(); });
    if (mini) root.append(E("p", "v-title", v.title), board, note, E("div", "v-ctl", back, play, fwd, pos));
    else root.append(E("h2", "", v.title), form, err, E("div", "v-main", E("div", "v-left", board, note, E("div", "v-ctl", back, play, fwd, sp, range, pos), ask), E("div", "v-right", pick, code)));
    code.tabIndex = 0; code.setAttribute("role", "region"); code.setAttribute("aria-label", "Code for this step"); if (!mini) note.setAttribute("aria-live", "polite"); else { root.addEventListener("click", () => note.setAttribute("aria-live", "polite"), { once: true }); if (!still()) onSight(root, () => { if (!timer && i === 0) play.click(); }); }
    root.addEventListener("keydown", e => { if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) || e.target === code) return; if (e.key === "ArrowRight") { e.preventDefault(); stop(); next(); } if (e.key === "ArrowLeft") { e.preventDefault(); stop(); go(i - 1); } });
    /* reserve room for the tallest step, so the buttons stay put */
    const settle = () => { if (!root.isConnected || !steps || !root.offsetWidth) return; board.style.minHeight = note.style.minHeight = ""; let b = 0, n = 0; const keep = i; for (const f of steps.frames) { board.replaceChildren(...f.parts.map(p => draw[p.t](p))); note.textContent = f.note; b = Math.max(b, board.offsetHeight); n = Math.max(n, note.offsetHeight); } board.style.minHeight = b + "px"; note.style.minHeight = n + "px"; i = keep; show(); };
    root.settle = settle; let w = 0; new ResizeObserver(() => { if (Math.abs(root.offsetWidth - w) > 4) { w = root.offsetWidth; settle(); } }).observe(root); document.fonts?.ready.then(settle);
    load(); root.setAttribute("aria-label", "Step-by-step visual: " + v.title);
    return root;
  }
  const api = { mount, onSight, still, all: V, java: JAVA, lang: k => { lang = k; } };
  return api;
})();
if (typeof module !== "undefined") module.exports = Viz;
