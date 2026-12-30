// Runs the browser version's logic through 84 days in Node, with Python stubbed to return the right answers.
const fs = require("fs"), path = require("path"), site = JSON.parse(fs.readFileSync(path.join(__dirname, "../docs/site.json"), "utf8"));
const Real = Date; let shift = 0; global.Date = class extends Real { constructor(...a) { a.length ? super(...a) : super(Real.now() + shift); } static now() { return Real.now() + shift; } };
global.window = {}; const mem = {}; global.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => mem[k] = v };
global.fetch = async () => ({ json: async () => site }); let slowNext = false;
global.Worker = class { terminate() {} postMessage({ job }) { const j = JSON.parse(job); setTimeout(() => { this.onmessage({ data: { started: true } }); if (j.speed) { if (!slowNext) this.onmessage({ data: { rows: [{ ready: 1 }, { right: true }], stdout: "" } }); else this.onmessage({ data: { rows: [{ error: "x" }], stdout: "" } }); return; }
  const p = site.problems.find(p => JSON.stringify(p.tests.slice(0, j.tests.length)) === JSON.stringify(j.tests) && (p.cls || p.sig.name.replace(/(?!^)([A-Z])/g, "_$1").toLowerCase()) === j.entry); this.onmessage({ data: { rows: p.expected.map(got => ({ got })), stdout: "" } }); }, 0); } };
eval(fs.readFileSync(path.join(__dirname, "../docs/static-api.js"), "utf8")); const api = window.DSA_STATIC, ok = (c, m) => { if (!c) { console.error("FAIL", m); process.exit(1); } };
(async () => {
  await api("signup", { name: "Ana" }); let load = [];
  const noon = new Real(); noon.setHours(12, 0, 0, 0); shift = noon - Real.now();
  for (let d = 0; d < 84; d++) {
    let st = await api("state"); ok(st.today.day === d + 1, [d, st.today.day]); ok(st.today.due.length <= 3, "too many reviews"); load.push(st.today.due.length);
    for (const id of st.today.due) { ok((await api("run", { id, lang: "python", code: "", submit: true })).passed, id); await api("rate", { id, rating: "good" }); }
    for (const t of st.today.tasks) {
      if (t.type === "problem") { ok((await api("run", { id: t.id, lang: "python", code: "", submit: true })).passed, t.id); await api("rate", { id: t.id, rating: "good" }); }
      if (t.type === "mock") { ok(!st.progress[t.id], "mock already seen"); await api("run", { id: t.id, lang: "python", code: "", submit: true }); await api("mock", { id: t.id, passed: true, minutes: 9 }); }
      if (t.type === "quiz") { const q = (await api("quiz", {})).questions; ok(q.length >= 7 && new Set(q.map(x => x.q)).size === q.length, "recap"); }
      if (["lesson", "quiz"].includes(t.type)) await api("tick", { key: t.key });
    }
    st = await api("state"); ok(st.today.finished, ["not finished", d + 1, st.today.tasks]); shift += 864e5;
  }
  slowNext = true; const st = await api("state"); ok(st.streak === 84, st.streak);
  const w = []; for (let i = 0; i < 84; i += 7) w.push(load.slice(i, i + 7).reduce((a, b) => a + b)); console.log("web version: all 84 days pass. Reviews by week", JSON.stringify(w)); process.exit(0);
})();
