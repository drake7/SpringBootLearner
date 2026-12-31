"use strict";
/* Stands in for server.py on GitHub Pages. Same calls and answers, but data lives in this browser and only Python runs. */
(() => {
  const KEY = "dsa-daily", PYODIDE = "https://cdn.jsdelivr.net/npm/pyodide@@PYODIDE@/", LIMIT = 10000;
  let C, P, OPENS, memory = null, worker = null;
  const ready = fetch("site.json").then(r => r.json()).then(j => { C = j; P = Object.fromEntries(j.problems.map(p => [p.id, p])); OPENS = {}; j.plan.forEach(d => d.tasks.forEach(t => { if (t.type === "problem" || t.type === "mock") OPENS[t.id] ??= d.day; })); });
  const read = () => { if (memory) return memory; try { memory = JSON.parse(localStorage.getItem(KEY)); } catch {} return memory ||= { now: null, users: {} }; };
  const write = () => { try { localStorage.setItem(KEY, JSON.stringify(memory)); } catch {} };
  const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const today = () => iso(new Date()), plus = n => { const d = new Date(); d.setDate(d.getDate() + n); return iso(d); };
  const NEXT = { again: () => 1, hard: i => Math.max(3, Math.floor(i * 1.5)), good: i => Math.max(7, i * 2), easy: i => Math.max(14, i * 3) };
  const gapFor = (i, r) => Math.min(NEXT[r](i), 60);
  const day = u => { const done = Math.max(0, ...Object.keys(u.days).map(Number)); return done && u.days[done] >= today() ? done : Math.min(done + 1, 84); };
  const isOpen = (u, d, id) => u.pace === "open" || OPENS[id] <= d;
  const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  function pickReviews(u, count) {
    const old = plus(-2), solved = Object.entries(u.progress).filter(([, p]) => p.solved_on), last = p => p.last_on || p.solved_on;
    const shaky = p => ({ again: 3, hard: 2 }[p.rating] || 0) + Math.min(p.hints, 3) + (p.saw_solution ? 2 : 0), isDue = p => p.due && p.due <= today();
    const due = solved.filter(([, p]) => isDue(p)).sort((a, b) => cmp(a[1].due, b[1].due) || cmp(a[0], b[0]));
    const rest = solved.filter(([, p]) => !isDue(p) && last(p) <= old).sort((a, b) => (shaky(b[1]) >= 3) - (shaky(a[1]) >= 3) || cmp(last(a[1]), last(b[1])) || shaky(b[1]) - shaky(a[1]));
    return [...due, ...rest].slice(0, count).map(e => e[0]);
  }
  function picks(u, d) {
    const want = C.plan[d - 1].tasks.reduce((a, t) => a + (t.count || 0), 0); if (!want) return [];
    return (u.picks ||= {})[d] ||= pickReviews(u, want).map(problem => ({ problem, done: 0 }));
  }
  function solved(u, id, rating) {
    const o = row(u, id); if (o.last_on !== today()) o.base = o.gap || 0;
    o.gap = gapFor(o.base || 0, rating); o.due = plus(o.gap); o.solved_on ||= today(); o.last_on = today();
    picks(u, day(u)).forEach(p => { if (p.problem === id) p.done = 1; });
  }
  const row = (u, id) => u.progress[id] ||= { solved_on: null, attempts: 0, passes: 0, hints: 0, saw_solution: 0, due: null, gap: 0, rating: null, note: "" };
  const touch = u => { if (!u.active.includes(today())) u.active.push(today()); };
  function refresh(u) {
    const d = day(u), reviews = picks(u, d), due = reviews.filter(p => !p.done).map(p => p.problem), ticked = u.tasks[d] || [], closed = d in u.days;
    const tasks = C.plan[d - 1].tasks.map(t => ({ ...t, done: closed || (t.type === "problem" ? !!u.progress[t.id]?.solved_on : t.type === "review" ? !due.length : ticked.includes(t.key)) }));
    if (!closed && tasks.every(t => t.done)) u.days[d] = today();
    return { day: d, week: C.plan[d - 1].week, tasks, finished: d in u.days, completed: { ...u.days }, due, reviews };
  }
  function streak(u) { let n = 0, d = new Date(); if (!u.active.includes(iso(d))) d.setDate(d.getDate() - 1); while (u.active.includes(iso(d))) { n++; d.setDate(d.getDate() - 1); } return n; }
  const need = (u, id) => { const p = P[id]; if (!p) throw Error("That problem doesn't exist."); if (!isOpen(u, day(u), id)) throw Error(`This problem opens on day ${OPENS[id]}.`); return p; };
  const snake = s => s.replace(/(?!^)([A-Z])/g, "_$1").toLowerCase();
  const canon = (v, how) => how === "deep" && Array.isArray(v) ? v.map(x => Array.isArray(x) ? x.map(y => JSON.stringify(y)).sort() : JSON.stringify(x)).map(x => JSON.stringify(x)).sort() : v;
  const same = (a, b, how) => JSON.stringify(canon(a, how)) === JSON.stringify(canon(b, how));

  function python(p, code, tests, speed) {
    const job = { kind: p.kind, tests }, limit = speed ? 8000 : LIMIT;
    if (speed) Object.assign(job, { speed: p.speed.make, n: p.speed.n.python, model: p.py, cmp: p.cmp });
    if (p.kind === "fn") Object.assign(job, { entry: snake(p.sig.name), types: p.sig.params.map(x => x[1]), ret: p.sig.ret });
    else Object.assign(job, { entry: p.cls, names: Object.fromEntries(p.methods.map(m => [m.name, snake(m.name)])), rets: Object.fromEntries(p.methods.map(m => [m.name, m.ret])) });
    return new Promise((done, fail) => {
      worker ||= new Worker("py-worker.js", { type: "module" });
      let timer = setTimeout(() => end(fail, Error("Python couldn't load. Check your connection and try again.")), 90000);
      const end = (f, v, kill = true) => { clearTimeout(timer); if (kill) { worker?.terminate(); worker = null; } f(v); };
      worker.onerror = () => end(fail, Error("Python couldn't load. Check your connection and try again."));
      worker.onmessage = ({ data }) => {
        if (data.started) { clearTimeout(timer); timer = setTimeout(() => end(done, { late: true, rows: [], stdout: "" }), limit); }
        else if (data.loadError) end(fail, Error("Python couldn't load. Check your connection and try again."));
        else end(done, data, !!data.crash);
      };
      worker.postMessage({ base: PYODIDE, driver: C.driver, job: JSON.stringify(job), code });
    });
  }
  const A = {
    problem(u, b) {
      const p = need(u, b.id), r = u.progress[p.id] || {}, out = {};
      ["id", "title", "level", "topic", "week", "text", "kind", "starter", "cmp", "cls", "taught"].forEach(k => out[k] = p[k]);
      return { ...out, names: p.kind === "fn" ? p.sig.params.map(x => x[0]) : null, examples: p.tests.slice(0, 2).map((t, i) => ({ in: t, out: p.expected[i] })), tests: p.tests.length, hints: p.hints.slice(0, r.hints || 0), hint_count: p.hints.length,
        note: r.note || "", idea: C.ideas.filter(i => i.before === p.id).map(i => ({ id: i.id, title: i.title }))[0], solved: r.solved_on, saw: r.saw_solution || 0, due: r.due, drafts: { ...(u.drafts[p.id] || {}) }, companies: C.companies.filter(c => c.focus.includes(p.id)).map(c => c.name) };
    },
    draft(u, b) { need(u, b.id); (u.drafts[b.id] ||= {})[b.lang] = String(b.code).slice(0, 50000); },
    note(u, b) { need(u, b.id); row(u, b.id).note = String(b.note).slice(0, 5000); },
    hint(u, b) { const p = need(u, b.id), r = row(u, b.id); r.hints = Math.min(r.hints + 1, p.hints.length); return { hints: p.hints.slice(0, r.hints) }; },
    solution(u, b) { const p = need(u, b.id), r = row(u, b.id); if (!r.solved_on) r.saw_solution = 1; return { why: p.why, cost: p.cost, py: p.py, java: p.java }; },
    async run(u, b) {
      const p = need(u, b.id), n = b.submit ? p.tests.length : 2; A.draft(u, b); write();
      let r = { compile: null, results: [], stdout: "" };
      if (b.lang === "java") r.compile = "Java can't run on this web page. Switch to Python here, or use the version on your laptop to run Java.";
      else {
        const got = await python(p, b.code, p.tests.slice(0, n)); r.stdout = got.stdout;
        if (got.rows[0]?.compile) r.compile = got.rows[0].compile;
        else for (let i = 0; i < n; i++) { const x = got.rows[i]; if (!x) { r.results.push({ ok: false, got: null, error: got.late ? "Stopped after 10 seconds. Look for a loop that never ends, or a slower approach than needed." : got.crash || "Your program ended before this test finished." }); break; } r.results.push({ ok: "got" in x && same(x.got, p.expected[i], p.cmp), got: x.got ?? null, error: x.error }); }
      }
      const cut = v => { const s = JSON.stringify(v); return s.length <= 700 ? s : s.slice(0, 700) + ` … (${s.length} characters)`; };
      r.results.forEach((x, i) => { x.want = cut(p.expected[i]); x.input = cut(p.tests[i]); x.got = cut(x.got); });
      Object.assign(r, { total: n, submit: !!b.submit, passed: !r.compile && r.results.length === n && r.results.every(x => x.ok) }); touch(u);
      if (r.passed && b.submit) {
        if (p.speed) { const s = await python(p, b.code, [], true), last = s.rows.at(-1) || {}, why = s.late ? "slow" : last.error || s.crash ? "error" : last.right ? null : "wrong"; if (why) r.slow = { why, n: p.speed.n.python, goal: p.speed.goal, nudge: p.speed.nudge, error: last.error || s.crash }; }
        r.passed = !r.slow; if (r.passed) r.ask = p.ask;
      }
      if (b.submit) { const o = row(u, p.id); o.attempts++; o.slow_ok = r.slow?.why === "slow" ? 1 : 0; if (r.passed) { o.passes++; solved(u, p.id, o.saw_solution && !o.solved_on ? "again" : "good"); } }
      r.day = refresh(u); return r;
    },
    rate(u, b) { const o = u.progress[b.id]; if (!o?.solved_on) throw Error("Solve it first."); o.gap = gapFor(o.base || 0, b.rating); o.due = plus(o.gap); o.rating = b.rating; refresh(u); return { due: o.due, days: o.gap }; },
    accept(u, b) { const o = u.progress[b.id]; if (!o?.slow_ok) throw Error("Submit a working answer first."); solved(u, b.id, "again"); o.slow_ok = 0; o.rating = "again"; return { day: refresh(u), due: o.due }; },
    tick(u, b) { const d = day(u), t = C.plan[d - 1].tasks.find(t => t.key === b.key); if (t && ["lesson", "quiz"].includes(t.type)) { (u.tasks[d] ||= []).push(t.key); touch(u); } return refresh(u); },
    mock(u, b) { const p = need(u, b.id), d = day(u); u.mocks.push({ day: d, problem: p.id, date: today(), passed: b.passed ? 1 : 0, minutes: b.minutes }); const t = C.plan[d - 1].tasks.find(t => t.type === "mock" && t.id === p.id); if (t) (u.tasks[d] ||= []).push(t.key); touch(u); return refresh(u); },
    quiz(u) { const d = day(u), w = C.plan[d - 1].week, second = d % 7 === 0, mix = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
      let pick = C.quiz.filter(q => q.week === w && !q.late).filter((q, i) => i % 2 === (second ? 1 : 0)); pick = pick.slice(0, 8);
      return { questions: mix([...pick, ...mix(C.quiz.filter(q => q.week < w)).slice(0, 8 - pick.length)]) }; },
    settings(u, b) { for (const k of ["lang", "pace", "remind", "remind_at", "goal"]) if (k in b) u[k] = b[k]; },
    logout() { memory.now = null; }
  };
  window.DSA_STATIC = async (name, b) => {
    await ready; const m = read();
    if (name === "signup") {
      const n = String(b.name).trim(); if (!n) throw Error("Enter a name."); if (m.users[n]) throw Error("That name is already used in this browser. Sign in, or choose another.");
      m.users[n] = { name: n, goal: b.goal || "", lang: b.lang || "python", pace: b.pace || "daily", remind: 0, remind_at: "18:00", created: today(), progress: {}, drafts: {}, days: {}, tasks: {}, active: [], mocks: [] }; m.now = n; write(); return {};
    }
    if (name === "login") { if (!Object.hasOwn(m.users, String(b.name).trim())) throw Error("There's no profile with that name in this browser."); m.now = b.name.trim(); write(); return {}; }
    const u = m.users[m.now], fixed = { static: { lessons: C.lessons, ideas: C.ideas, approach: C.approach, companies: C.companies, plan: C.plan, minutes: C.minutes }, env: { java: false, mac: false, reminders: false, web: true } };
    if (name === "state") {
      if (!u) return { user: null, names: Object.keys(m.users), ...fixed };
      const d = day(u), t = refresh(u); write();
      return { user: u, today: { ...t, date: today() }, streak: streak(u), active: u.active, progress: u.progress, mocks: u.mocks, ...fixed,
        problems: C.problems.map(p => ({ id: p.id, title: p.title, level: p.level, topic: p.topic, week: p.week, extra: p.extra, opens: OPENS[p.id], open: isOpen(u, d, p.id) })) };
    }
    if (!u) throw Error("Sign in first."); if (!Object.hasOwn(A, name)) throw Error("That isn't available on the web version.");
    const out = await A[name](u, b); write(); return JSON.parse(JSON.stringify(out || {}));
  };
})();
