"use strict";
let S = null, view = 0, leave = null;
const $app = document.getElementById("app");
const TOPIC = { hashing: "Hashing", "two-pointers": "Two pointers", "sliding-window": "Sliding window", stack: "Stacks", "binary-search": "Binary search", "linked-list": "Linked lists", trees: "Trees", "heaps-intervals": "Heaps and intervals", graphs: "Graphs", backtracking: "Backtracking", "dp-1d": "DP, one row", "dp-2d": "DP, a table", simulation: "Simulation", design: "Class design" };
const LEARN = id => S.static.lessons.find(l => l.id == id) || S.static.ideas.find(l => l.id === id);
const TASKS = { lesson: "Lesson", problem: "New problem", review: "Reviews", quiz: "Pattern recap", mock: "Mock interview" };
const STEPS = ["Repeat the question in your own words. Ask about size, empty input, duplicates and ties.", "Work a small example by hand, then an awkward one.", "Say the simplest solution and its cost, even if it's slow.", "Name the wasted work, and pick the pattern that removes it.", "Write the code while saying what each part does.", "Trace your code on an example, then give the time and space cost."];

/* ---------- helpers ---------- */
function h(tag, a = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(a || {})) { if (v == null || v === false) continue; if (k.startsWith("on")) e[k] = v; else if (k === "class") e.className = v; else if (["value", "checked", "disabled"].includes(k)) e[k] = v; else e.setAttribute(k, v === true ? "" : v); }
  e.append(...kids.flat(3).filter(x => x != null && x !== false)); return e;
}
const rich = s => s.split(/(`[^`]+`)/).map(x => x[0] === "`" ? h("code", {}, x.slice(1, -1)) : x);
const pages = s => s.split("\n\n").map(p => h("p", {}, rich(p)));
const btn = (t, onclick, cls = "btn") => h("button", { type: "button", class: cls, onclick }, t);
const link = (t, href, cls) => h("a", { href, class: cls }, t);
const niceDate = d => new Date(d + "T12:00").toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const P = id => S.problems.find(p => p.id === id);
const shuffle = a => a.map(x => [Math.random(), x]).sort((x, y) => x[0] - y[0]).map(x => x[1]);
const disk = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
let tt; function toast(m, label, act) { const t = document.getElementById("toast"), hide = () => { t.className = ""; }; t.replaceChildren(m, label ? btn(label, () => { act(); hide(); }, "btn small") : ""); t.className = "on"; clearTimeout(tt); tt = setTimeout(hide, label ? 8000 : 3800); }
const onPhone = () => matchMedia("(max-width:900px)").matches;
/* the code editor is the heaviest file, so it only loads when a problem opens */
let editor; const loadEditor = () => editor ||= new Promise((ok, no) => { document.head.prepend(h("link", { rel: "stylesheet", href: "vendor/codemirror.css" }));      // first, so our own styles win
    const s = h("script", { src: "vendor/codemirror.js" }); s.onload = ok; s.onerror = () => { editor = null; no(Error("The code editor didn't load. Check your connection and refresh.")); }; document.head.append(s); });
async function api(name, body) {
  if (window.DSA_STATIC) return window.DSA_STATIC(name, body);
  let r; try { r = await fetch("/api/" + name, body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}); }
  catch { throw Error("The site's server isn't running. Start it again with start.command."); }
  const j = await r.json(); if (!r.ok) throw Error(j.error || "Something went wrong."); return j;
}
const safe = f => async (...a) => { try { return await f(...a); } catch (e) { toast(e.message); } };
let codeLang = null;      // which language code samples show, until the learner changes it
const load = async () => { S = await api("state"); if (S.user) { codeLang ||= S.user.lang; Viz.lang(codeLang); } };
/* One question with buttons. Calls done(right) after the first answer. */
function choice(q, options, answer, why, done) {
  const say = h("p", { class: "v-why", "aria-live": "polite" }), row = h("div", { class: "opts" });
  options.forEach(o => row.append(btn(o, e => { if (row.dataset.done) return; row.dataset.done = 1; const ok = o === answer; if (!ok) e.currentTarget.classList.add("wrong"); [...row.children].forEach((b, i) => { if (options[i] === answer) b.classList.add("right"); }); say.textContent = (ok ? "Yes. " : "Not quite. ") + why; done?.(ok); })));
  return h("div", { class: "ask" }, h("p", {}, h("b", {}, q)), row, say);
}

/* ---------- shell ---------- */
function shell(active, wide, ...kids) {
  const nav = [["", "Today"], ["approach", "Approach"], ["plan", "Plan"], ["companies", "Companies"], ["progress", "Progress"]];
  $app.replaceChildren(btn("Skip to content", () => $app.querySelector("main").focus(), "skip"), h("header", { class: "top" }, h("a", { class: "brand", href: "#/" }, h("img", { src: "icon.svg", alt: "" }), "DSA Daily"),
    h("nav", { "aria-label": "Main" }, nav.map(([k, t]) => h("a", { href: "#/" + k, class: active === k ? "on" : null, "aria-current": active === k ? "page" : null }, t))), h("a", { href: "#/profile", class: "me" + (active === "profile" ? " on" : ""), "aria-current": active === "profile" ? "page" : null }, h("i", { "aria-hidden": "true" }, [...S.user.name][0].toUpperCase()), h("span", {}, S.user.name), h("span", { class: "sr" }, ", your profile"))),
    h("main", { class: wide ? "wide" : "", tabindex: "-1" }, ...kids));
  document.querySelectorAll(".site [data-c]").forEach(a => a.dataset.c === (active === "approach" ? "approach" : "dsa") ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));   // the shared header on the combined site
  document.title = ($app.querySelector("main h1")?.textContent || "") + " | DSA Daily";
}
const level = p => h("span", { class: "lvl " + p.level }, p.level);
function problemRow(p, extra) {
  const pr = S.progress[p.id];
  return h("li", { class: "prow" + (p.open ? "" : " locked") }, h("span", { class: "tick" + (pr?.solved_on ? " on" : ""), role: "img", "aria-label": pr?.solved_on ? "Solved" : "Not solved yet" }, pr?.solved_on ? "✓" : ""), p.open ? link(p.title, "#/p/" + p.id, "stretch") : h("span", { class: "stretch-off" }, p.title), h("span", { class: "meta" }, extra, !p.open && h("span", { class: "soft" }, `Day ${p.opens}`), level(p)));
}

/* ---------- sign in ---------- */
function auth() {
  let mode = S.names.length ? "login" : "signup";
  const box = h("div", { class: "panel" });
  const draw = () => {
    const web = S.env.web, up = mode === "signup", err = h("p", { class: "err", role: "alert" });
    const name = h("input", { name: "name", required: true, maxlength: 40, autocomplete: "username", list: up ? null : "names" }), pw = h("input", { type: "password", name: "password", required: true, minlength: 6, autocomplete: up ? "new-password" : "current-password" });
    const goal = h("input", { name: "goal", maxlength: 120, placeholder: "Senior backend role" }), lang = h("select", { name: "lang" }, h("option", { value: "java" }, "Java"), h("option", { value: "python" }, "Python")); if (web) lang.value = "python";
    box.replaceChildren(h("h2", {}, up ? "Create your profile" : "Sign in"), h("form", { class: "stack", onsubmit: async e => { e.preventDefault(); err.textContent = ""; try { await api(mode, { name: name.value, password: pw.value, goal: goal.value, lang: lang.value }); await load(); location.hash = "#/"; route(); } catch (x) { err.textContent = x.message; } } },
      h("label", {}, "Name", name), !up && h("datalist", { id: "names" }, S.names.map(n => h("option", { value: n }))), !web && h("label", {}, "Password", pw), up && [h("label", {}, "What are you preparing for? (optional)", goal), h("label", {}, "Language to start with", lang)], err,
      h("div", { class: "row" }, h("button", { class: "btn primary" }, up ? "Create profile" : "Sign in"), (S.names.length || !up) && btn(up ? "I have a profile" : "Create a new profile", () => { mode = up ? "login" : "signup"; draw(); })), web && h("p", { style: "margin:1.2rem 0 0" }, btn("Look around as a guest", safe(async () => { const g = S.names.includes("Guest"); await api(g ? "login" : "signup", { name: "Guest", lang: "python", pace: "open" }); await load(); location.hash = "#/"; route(); })))));
  };
  draw();
  $app.replaceChildren(h("main", { class: "auth" }, h("div", {}, h("h1", {}, "Get good at coding interviews, one hour a day"), h("p", {}, "Twelve weeks, one new day at a time. See each pattern move, solve a problem that uses it, then meet it again before you forget it."), h("p", { class: "soft" }, S.env.web ? "Your profile and progress are saved in this browser only. Python runs here. To solve in Java, use the version on your laptop." : "Everything stays on this computer. Each person gets their own profile and progress.")), box));
}

/* ---------- today ---------- */
const minutes = t => t.type === "review" ? 12 * (S.today.reviews.length || 0) : t.min;
function taskInfo(t) {
  if (t.type === "lesson") return [LEARN(t.id).title, "#/lesson/" + t.id, "Start lesson"];
  if (t.type === "problem") return [P(t.id).title, "#/p/" + t.id, "Solve"];
  if (t.type === "mock") return ["One problem, no hints, with a timer", "#/mock/" + t.id, "Start mock"];
  if (t.type === "quiz") return ["Name the pattern from a one-line description", "#/quiz", "Start recap"];
  const all = S.today.reviews, n = S.today.due.length; return [all.length ? (n ? `Write ${plural(n, "earlier problem")} again from a blank page` : "All rewritten") : "Nothing is ready to review yet, so skip this one", n ? "#/review/" + S.today.due[0] : null, "Review"];
}
function today() {
  const T = S.today, start = (T.week - 1) * 7, left = T.tasks.filter(t => !t.done), first = left[0];
  const all = Object.keys(T.completed).length === 84;
  const week = Array.from({ length: 7 }, (_, i) => { const d = start + i + 1, done = T.completed[d], now = d === T.day; return h("div", { class: "slot " + (done ? "done" : now ? "now" : "later") }, h("b", {}, d), h("span", { class: "long" }, done ? "Done" : S.static.plan[d - 1].tasks.map(t => TASKS[t.type]).filter((x, n, a) => a.indexOf(x) === n).join(", ")), h("span", { class: "brief" }, done ? "✓" : { lesson: "Learn", quiz: "Recap", mock: "Mock" }[S.static.plan[d - 1].tasks[(d - 1) % 7 === 0 ? 0 : S.static.plan[d - 1].tasks.length > 1 && S.static.plan[d - 1].tasks[0].type === "lesson" ? 1 : 0].type] || "Solve")); });
  shell("", false,
    h("h1", {}, all ? "You finished all 84 days" : T.finished ? `Day ${T.day} is done` : `Day ${T.day}: ${S.static.lessons[T.week - 1].title}`),
    h("p", { class: "soft" }, all ? "Keep your reviews going, and take company problems as mocks." : T.finished ? `Day ${T.day + 1} opens tomorrow. Stopping here is part of the plan: spacing is what makes it stick.` : `Week ${T.week} of 12. About ${T.tasks.filter(t => !t.done).reduce((a, t) => a + minutes(t), 0)} minutes left today.`),
    h("div", { class: "week", role: "img", "aria-label": `Week ${T.week}. You're on day ${T.day}.` }, week),
    h("div", { class: "ptrs", "aria-hidden": "true" }, week.map((_, i) => i === T.day - 1 - start ? h("span", {}, "today") : h("i"))),
    h("div", { class: "split" }, h("section", { class: "panel" }, h("h2", {}, "Today's hour"), h("ul", { class: "tasks" }, T.tasks.map(t => { const [txt, href, act] = taskInfo(t); return h("li", {}, h("span", { class: "box" + (t.done ? " on" : ""), role: "img", "aria-label": t.done ? "Done" : "To do" }, t.done ? "✓" : ""), h("div", { class: "t" }, h("b", {}, TASKS[t.type]), txt, h("span", { class: "soft" }, `, ${minutes(t)} min`)), href && link(t.done ? "Open again" : act, href, "btn small" + (t === first ? " primary" : ""))); }))),
      h("aside", {}, h("h2", {}, S.streak ? `${plural(S.streak, "day")} in a row` : "Start a streak today"), h("p", { class: "soft" }, "Missed a day? The plan waits for you. Nothing gets skipped."), h("h3", {}, "Stuck on where to start?"), h("p", {}, link("How to approach a problem", "#/approach")),
        h("h3", {}, "Today's reviews"), T.reviews.length ? h("ul", { class: "list" }, T.reviews.map(x => h("li", { class: "prow" }, h("span", { class: "tick" + (x.done ? " on" : ""), role: "img", "aria-label": x.done ? "Done" : "To do" }, x.done ? "✓" : ""), link(P(x.problem).title, "#/review/" + x.problem, "stretch")))) : h("p", { class: "soft" }, "None today. Problems come back here after you solve them, never more than three a day."))));
}

/* ---------- lesson ---------- */
function codeTabs(o) {
  const pre = h("pre", { class: "code" }), b = [["java", "Java"], ["py", "Python"]].map(([k, t]) => h("button", { type: "button", onclick: () => { codeLang = k === "py" ? "python" : "java"; Viz.lang(codeLang); pick(k); } }, t));
  const pick = k => { pre.textContent = o[k]; b.forEach((x, i) => x.className = ["java", "py"][i] === k ? "on" : ""); }; pick(codeLang === "python" ? "py" : "java");
  return h("div", {}, h("div", { class: "tabs" }, b), Object.assign(pre, { tabIndex: 0 }));
}
function lesson(id) {
  const L = LEARN(id); if (!L) return location.replace("#/plan");
  const t = S.today.tasks.find(t => t.type === "lesson" && t.id === L.id), idea = !!L.before, todo = t && !t.done;
  const probs = S.problems.filter(p => idea ? p.id === L.before : p.week === L.week);
  const finish = btn("Finish lesson", safe(async () => { await api("tick", { key: t.key }); await load(); location.hash = "#/"; }), "btn primary"), left = h("p", { class: "soft" });
  const right = new Set(), count = () => { const n = L.check.length - right.size; finish.disabled = n > 0; left.textContent = n ? `Answer ${n === L.check.length ? "these" : plural(n, "more question")} to finish the lesson.` : "All right. You're ready for the problem."; };
  const checks = L.check.map(([q, o, a, why], i) => { const slot = h("div"); const ask = () => slot.replaceChildren(choice(`${i + 1}. ${q}`, shuffle(o), o[a], why, ok => { if (ok) { right.add(i); count(); } else slot.append(btn("Try again", ask, "btn small")); })); ask(); return slot; });
  count();
  shell("plan", false, h("p", { class: "soft" }, `Week ${L.week}` + (idea ? ", an idea for one problem" : "")), h("h1", {}, L.title), h("div", { class: "jump", role: "group", "aria-label": "Jump to a part of this lesson" }, [["see", "See it"], L.work && ["work", "Work it out"], ["code", "Code"], ["check", "Check"]].filter(Boolean).map(([k, t]) => btn(t, () => document.getElementById("part-" + k).scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }), ""))),
    L.idea.map(p => h("p", {}, p)), h("div", { id: "part-see" }, Viz.mount(L.viz, k => { codeLang = k; })),
    L.work && h("section", { class: "work", id: "part-work" }, h("h2", {}, "Work through one from scratch"), h("ol", {}, L.work.map(x => typeof x === "string" ? h("li", {}, rich(x)) : h("li", {}, rich(x.text), codeTabs(x))))),
    h("div", { class: "lesson", id: "part-code" }, h("div", {}, h("h2", {}, "The shape to learn"), codeTabs(L), L.tools && h("details", {}, h("summary", {}, "Library calls you'll need"), codeTabs(L.tools))), h("div", {}, L.spot && [h("h2", {}, "Spot it when you see"), h("ul", {}, L.spot.map(x => h("li", {}, x)))], h("h2", {}, "Common mistakes"), h("ul", {}, L.traps.map(x => h("li", {}, x))), h("h2", {}, "Say it like this"), h("p", { class: "say" }, L.say))),
    h("section", { class: "panel", id: "part-check" }, h("h2", {}, "Check yourself"), checks, todo && h("div", {}, left, finish)),
    h("h2", { style: "margin-top:2rem" }, idea ? "The problem that uses it" : "Problems for this pattern"), h("ul", { class: "list" }, probs.map(p => problemRow(p))));
}

/* ---------- how to approach a problem ---------- */
const jumpTo = id => document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
const jumps = (items, label) => h("div", { class: "jump", role: "group", "aria-label": label }, items.filter(Boolean).map(([k, t]) => btn(t, () => jumpTo("part-" + k), "")));
function approach(part) {
  const A = S.static.approach, pat = k => A.patterns[k], lessonLink = (k, t) => pat(k).lesson ? link(t || pat(k).name, "#/lesson/" + pat(k).lesson) : t || pat(k).name;
  const table = (label, heads, rows) => h("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": label }, h("table", { class: "grid" }, h("thead", {}, h("tr", {}, heads.map(x => h("th", { scope: "col" }, x)))), h("tbody", {}, rows.map(r => h("tr", {}, r.map((c, i) => h("td", { "data-h": heads[i] }, typeof c === "string" ? rich(c) : c)))))));

  /* pattern finder: a few questions, then one pattern and how to test it */
  const finder = h("div", { class: "viz finder" }); let trail = [];
  const draw = (at, focus) => {
    const q = A.finder[at], back = trail.length > 0 && h("div", { class: "row" }, btn("Back", () => draw(trail.pop().at, true), "btn small"), btn("Start again", () => { trail = []; draw("start", true); }, "btn small"));
    const path = trail.length > 0 && h("p", { class: "soft" }, trail.map(t => t.said).join(" → ")), p = !q && pat(at);
    const head = h("h3", { tabindex: "-1" }, q ? q[0] : p.name);
    finder.replaceChildren(...[path, head, q ? h("div", { class: "opts" }, q[1].map(([said, to]) => btn(said, () => { trail.push({ at, said }); draw(to, true); })))
      : h("div", {}, h("p", {}, h("b", {}, "Why it fits: "), rich(p.fits)), h("p", {}, h("b", {}, "Test it first: "), rich(p.check)), h("p", {}, h("b", {}, "If the test fails: "), rich(p.fail)), h("p", {}, h("b", {}, "Usual cost: "), p.cost), h("div", { class: "f-viz" }, Viz.mount(A.show[at], null, { mini: true })), p.lesson && h("p", {}, link("Open the lesson", "#/lesson/" + p.lesson, "btn primary"))), back].filter(Boolean));
    if (focus) head.focus({ preventScroll: true });
  };
  draw("start");

  /* the race: every cost fills its bar at its real speed for the size you pick, at 100 million steps a second */
  const lg = Math.log10, race = h("div", { class: "viz race" }), raceRows = [["O(log n)", n => lg(Math.log2(n))], ["O(n)", n => lg(n)], ["O(n log n)", n => lg(n * Math.log2(n))], ["O(n²)", n => 2 * lg(n)], ["O(n³)", n => 3 * lg(n)], ["O(2ⁿ)", n => n * lg(2)], ["O(n!)", n => n > 170 ? n * lg(n / Math.E) + .5 * lg(2 * Math.PI * n) : Array.from({ length: n }, (_, k) => lg(k + 1)).reduce((a, b) => a + b)]];
  const howLong = e => { const s = 10 ** e; if (e < -3) return "under 1 ms"; if (s < 1) return Math.round(s * 1000) + " ms"; for (const [u, t, max] of [["second", 1, 90], ["minute", 60, 90], ["hour", 3600, 36], ["day", 86400, 500], ["year", 31557600, 1e6]]) if (s / t < max) { const v = +(s / t).toFixed(s / t < 10 ? 1 : 0); return `${v.toLocaleString()} ${u}${v === 1 ? "" : "s"}`; } return e < 17.6 ? "over a million years" : "longer than the universe has existed"; };
  let laps = 0;
  const startRace = (n, hold) => {
    const lap = ++laps, clock = h("b", {}, "0.0"), out = raceRows.map(([name, f]) => { const e = f(n) - 8, bar = h("i"), say = h("span", { class: "r-say" }); return { t: 10 ** e, e, bar, say, el: h("div", { class: "r-row" }, h("span", { class: "r-n" }, name), h("div", { class: "r-bar" }, bar), say) }; });
    race.replaceChildren(h("div", { class: "row r-top" }, h("span", {}, "Items:"), [10, 20, 500, 5000, 1e6, 1e9].map(x => h("button", { type: "button", class: "btn small" + (x === n ? " on" : ""), "aria-pressed": String(x === n), onclick: () => { startRace(x); race.querySelector(".on").focus(); } }, x.toLocaleString()))), ...out.map(r => r.el), h("p", { class: "soft r-foot" }, clock, " of 2 seconds. Whatever hasn't finished by then is too slow."));
    const paint = s => { clock.textContent = s.toFixed(1); out.forEach(r => { r.bar.style.width = Math.min(1, s / r.t) * 100 + "%"; const end = s >= r.t; if (end || s >= 2) { r.el.classList.add(end ? "ok" : "late"); r.say.textContent = (end ? "" : "needs ") + howLong(r.e); } }); };
    if (hold) return; if (Viz.still()) return paint(2);
    let t0 = null; const step = t => { if (lap !== laps || !race.isConnected) return; t0 ??= t; const s = Math.min(2, (t - t0) / 1000); paint(s); if (s < 2) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  };

  /* worked examples: think first, then reveal one step at a time */
  const example = e => {
    const list = h("ol", {}), foot = h("div", { class: "row" }); let n = 0;
    const step = quiet => {
      const [label, ask, think] = e.steps[n], say = h("p", { hidden: true }, rich(think)), show = btn("Show the thinking", () => open(), "btn small");
      const li = h("li", {}, h("b", { tabindex: "-1" }, label + ". "), rich(ask), show, say), open = () => { say.hidden = false; show.remove(); n++; n < e.steps.length ? step() : code(); };
      li.open = open; list.append(li); if (!quiet) li.querySelector("b").focus({ preventScroll: true });
    };
    const code = () => { foot.remove(); box.append(h("h3", {}, "Watch it run"), Viz.mount(e.id, null, { mini: true }), h("h3", {}, "The code"), codeTabs(e)); };
    foot.append(btn("Show every step", () => { while (n < e.steps.length) list.lastChild.open(); }, "btn small")); step(true);
    const box = h("div", { class: "work" }, h("p", {}, rich(e.text)), list, foot);
    return h("details", { class: "worked" }, h("summary", {}, e.title, h("span", { class: "soft" }, e.tag)), box);
  };

  /* drill */
  const box = h("div"); let line = [], right = 0;
  const ask = first => {
    if (!line.length) return box.replaceChildren(h("h3", { tabindex: "-1" }, `${right} of ${A.drill.length} right`), h("p", {}, right === A.drill.length ? "You're reading the clues well. Next, do it on a problem you haven't seen." : "For each one you missed, open that pattern in the finder and read its test."), btn("Go again", () => { line = shuffle(A.drill); right = 0; ask(); }, "btn primary"));
    const [q, opts, a, why] = line.shift();
    const next = btn(line.length ? "Next question" : "See how you did", () => ask(), "btn primary");
    const c = choice(q, shuffle(opts).map(k => pat(k).name), pat(a).name, why, ok => { if (ok) right++; box.append(next); next.focus({ preventScroll: true }); });
    box.replaceChildren(h("p", { class: "soft", tabindex: "-1" }, `Question ${A.drill.length - line.length} of ${A.drill.length}`), c); if (!first) box.firstChild.focus({ preventScroll: true });
  };
  line = shuffle(A.drill); ask(true);

  shell("approach", false, h("div", { class: "band" }, h("h1", {}, "How to approach a problem"), A.intro.map(p => h("p", {}, p))),
    jumps([["steps", "The 7 steps"], ["finder", "Pattern finder"], ["size", "Input size"], ["clues", "Clues"], ["alike", "Look-alikes"], ["examples", "Worked examples"], ["stuck", "Stuck?"], ["drill", "Test yourself"]], "Jump to a part of this chapter"),
    h("section", { id: "part-steps", class: "part" }, h("h2", {}, "Seven steps for any problem"), h("p", {}, "The times add up to 35 minutes, the length of a mock here. Typing is less than half of it."),
      h("ol", { class: "seven" }, A.steps.map(s => h("li", {}, h("h3", {}, s.title, h("span", { class: "soft" }, s.min)), h("ul", {}, s.do.map(x => h("li", {}, rich(x)))), h("p", { class: "say" }, rich(s.say)), s.viz && h("div", {}, h("p", {}, "This is what wasted work looks like. Both rows answer the same question."), Viz.mount(s.viz, null, { mini: true })), h("p", { class: "soft" }, h("b", {}, "Move on when: "), s.done))))),
    h("section", { id: "part-finder", class: "part" }, h("h2", {}, "Pattern finder"), h("p", {}, "Have a problem in front of you? Answer these about it. You'll get the pattern to try first, and a quick test to run before you trust it."), finder),
    h("section", { id: "part-size", class: "part" }, h("h2", {}, "Let the input size narrow it down"), h("p", {}, "The size of the input tells you how slow your answer may be. That rules out most patterns before you've had an idea. Pick a size and watch what finishes in time."), race,
      table("Input size and cost", ["Size of the input", "Slowest cost that's usually fine", "What costs that much"], A.sizes), h("p", { class: "soft" }, A.sizeNote)),
    h("section", { id: "part-clues", class: "part" }, h("h2", {}, "Clues in the wording"), h("p", {}, "A clue is a reason to test a pattern. It isn't proof. Always ask the question in the last column."),
      table("Clues and patterns", ["When you read", "Try", "Then ask"], A.clues.map(([w, k, c]) => [w, lessonLink(k), c]))),
    h("section", { id: "part-alike", class: "part" }, h("h2", {}, "Patterns that look alike"), h("p", {}, "Most wrong turns happen between two patterns that share a clue. Here's what separates them."),
      A.alike.map(([t, both, sides, ex, viz]) => h("details", { class: "worked", ontoggle: e => { const d = e.currentTarget; if (d.open && !d.querySelector(".viz")) d.append(Viz.mount(viz, null, { mini: true })); } }, h("summary", {}, t), h("p", {}, both), h("ul", {}, sides.map(([k, w]) => h("li", {}, h("b", {}, k ? pat(k).name : "Sorting"), " when ", rich(w)))), h("p", { class: "note" }, rich(ex))))),
    h("section", { id: "part-examples", class: "part" }, h("h2", {}, "Five problems, thought through"), h("p", {}, "Answer each question yourself before you open it. Two of these start with an idea that fails, because that's what really happens."), A.examples.map(example)),
    h("section", { id: "part-stuck", class: "part" }, h("h2", {}, "When you're stuck"), h("p", {}, "Try these in order. Give each about a minute."), h("ol", { class: "steps" }, A.stuck.map(([b, t]) => h("li", {}, h("b", {}, b), " ", t))),
      h("h3", {}, "How to get better at choosing"), h("ul", { class: "steps" }, A.habits.map(x => h("li", {}, x)))),
    h("section", { id: "part-drill", class: "part" }, h("h2", {}, "Test yourself"), h("p", {}, "Twelve short problems. Don't solve them. Only choose the pattern, and say why before you click."), h("div", { class: "panel" }, box)),
    h("p", { class: "row" }, link("Go to today's hour", "#/", "btn primary"), link("See the 12 pattern lessons", "#/plan", "btn")));
  startRace(5000, true); Viz.onSight(race, () => { if (laps === 1) startRace(5000); });
  if (part) requestAnimationFrame(() => document.getElementById("part-" + part)?.scrollIntoView());
}

/* ---------- problem workbench ---------- */
const show = v => JSON.stringify(v);
function example(p, e) {
  if (p.kind === "fn") return p.names.map((n, i) => `${n} = ${show(e.in[i])}`).join("\n") + `\nreturns ${show(e.out)}`;
  return [`${p.cls}(${e.in[0].map(show).join(", ")})`, ...e.in.slice(1).map(([m, a], i) => `${m}(${a.map(show).join(", ")})` + (e.out[i] == null ? "" : ` returns ${show(e.out[i])}`))].join("\n");
}
async function problem(id, mode) {
  const me = view, meta = P(id); if (!meta) return location.replace("#/plan");
  if (!meta.open) return shell("plan", false, h("h1", {}, meta.title), h("p", {}, `This problem opens on day ${meta.opens}. You're on day ${S.today.day}.`), h("p", {}, "To open everything now, change your pace under ", link("Profile", "#/profile"), "."));
  const [p] = await Promise.all([api("problem", { id }), loadEditor()]); if (me !== view) return;
  const mock = mode === "mock", review = mode === "review", blank = mock || review;
  const slot = `dsa-mock:${S.user.name}:${id}`, kept = mock ? disk.get(slot) : null, resume = kept && Date.now() - kept.t0 < 3 * 3600e3 ? kept : null;
  let lang = resume?.lang || S.user.lang, codes = { ...p.starter, ...(blank ? {} : p.drafts), ...resume?.codes }, saveT, busy = false, passed = false;
  const noJava = h("p", { class: "note" }, S.env.web ? "Java can't run on this web page. You can write it here, but switch to Python to test, or use the version on your laptop." : "No Java JDK was found on this computer. Install one, or switch to Python."), tellJava = () => { noJava.hidden = lang !== "java" || S.env.java; }; tellJava();

  /* left side */
  const side = h("div"), tabs = h("div", { class: "tabs", role: "tablist" });
  const steps = h("details", { open: mock }, h("summary", {}, "How to work through it out loud"), h("ol", { class: "steps" }, STEPS.map(s => h("li", {}, s))), !mock && h("p", {}, "Not sure which pattern fits? ", link("Use the pattern finder", "#/approach/finder"), "."));
  const panes = {
    Problem: () => [p.idea && !mock && h("p", { class: "note" }, "Read first: ", link(p.idea.title, "#/lesson/" + p.idea.id)), p.taught && !mock && h("p", { class: "note" }, "The lesson worked through this idea. Now write it without looking back."), pages(p.text), p.examples.map((e, i) => [h("h2", { class: "small" }, `Example ${i + 1}`), h("div", { class: "ex" }, example(p, e))]), p.cmp === "deep" && h("p", { class: "soft" }, "Results can be in any order."), steps],
    Hints: () => { const box = h("div"), draw = () => { box.replaceChildren(h("p", { class: "soft" }, "Try for 15 minutes first. Then open one hint at a time."), h("ol", { class: "steps" }, p.hints.map(x => h("li", {}, rich(x)))), p.hints.length < p.hint_count && btn(`Show hint ${p.hints.length + 1} of ${p.hint_count}`, safe(async () => { p.hints = (await api("hint", { id })).hints; draw(); })) || ""); }; draw(); return box; },
    Notes: () => h("label", { class: "f" }, "What would you tell yourself next time?", h("textarea", { rows: 9, maxlength: 5000, value: p.note, oninput: e => { p.note = e.target.value; clearTimeout(panes.nt); panes.nt = setTimeout(safe(() => api("note", { id, note: p.note })), 600); } })),
    Answer: () => { const box = h("div"); const open = safe(async () => { const s = await api("solution", { id }); box.replaceChildren(h("h2", {}, "Why it works"), ...pages(s.why), h("p", {}, h("b", {}, "Cost: "), s.cost), codeTabs(s)); });
      if (p.solved || p.saw) open(); else box.append(h("p", {}, "If you read the answer before solving it, the problem comes back tomorrow so you can write it from memory."), btn("Show the answer", open)); return box; }
  };
  const pick = k => { [...tabs.children].forEach(b => { b.className = b.textContent === k ? "on" : ""; b.setAttribute("aria-selected", b.textContent === k); }); side.replaceChildren(...[panes[k]()].flat(3).filter(Boolean)); };
  (mock ? ["Problem"] : ["Problem", "Hints", "Notes", "Answer"]).forEach(k => tabs.append(h("button", { type: "button", role: "tab", onclick: () => pick(k) }, k)));

  /* right side */
  const host = h("div"), out = h("div", { class: "out", "aria-live": "polite" });
  const langs = h("select", { "aria-label": "Language", onchange: e => { codes[lang] = cm.getValue(); lang = e.target.value; cm.setOption("mode", lang === "java" ? "text/x-java" : "python"); cm.setValue(codes[lang]); cm.clearHistory(); tellJava(); } }, h("option", { value: "java" }, "Java"), h("option", { value: "python" }, "Python")); langs.value = lang;
  const go = submit => safe(async () => {
    if (busy) return; busy = true; [runB, subB].forEach(b => b.disabled = true); out.replaceChildren(h("p", { class: "soft" }, S.env.web ? "Running… The first run loads Python, so it can take a while." : "Running…"));
    try { const r = await api("run", { id, lang, code: cm.getValue(), submit }); S.today = { ...S.today, ...r.day }; if (me === view) results(r); } catch (e) { out.replaceChildren(h("p", { class: "err" }, e.message)); }
    finally { busy = false; [runB, subB].forEach(b => b.disabled = false); }
  })();
  const runB = btn("Run examples", () => go(false), "btn small"), subB = btn("Submit", () => go(true), "btn small primary");
  const timer = h("span", { class: "timer", role: "timer" }), t0 = resume?.t0 || Date.now(), limit = S.static.minutes;
  const mins = () => Math.max(1, Math.round((Date.now() - t0) / 60000));
  let finished = false; if (mock && !resume) disk.set(slot, { t0, lang, codes: {} });
  const finish = safe(async () => { await api("mock", { id, passed, minutes: mins() }); clearInterval(tick); disk.set(slot, null); finished = true; await load(); location.hash = "#/p/" + id; toast(passed ? "Mock saved. Compare your answer with the model one." : "Mock saved. Read the answer, then write it again from memory."); });
  const tick = mock && setInterval(() => { const s = limit * 60 - Math.floor((Date.now() - t0) / 1000), a = Math.abs(s); timer.textContent = (s < 0 ? "+" : "") + `${Math.floor(a / 60)}:${String(a % 60).padStart(2, "0")}`; timer.classList.toggle("late", s < 0); }, 500);
  const cost = r => r.ask && choice("What does the best answer cost in time?", r.ask.options, r.ask.answer, `It's ${r.ask.answer}.` + (r.ask.scan ? " A full scan also passes these tests, so check that yours halves the range each step." : " Does yours match?"));
  function results(r) {
    const kids = [];
    if (r.compile) kids.push(h("div", { class: "res" }, h("b", {}, "Your code didn't start"), h("pre", {}, r.compile)));
    else {
      const ok = r.results.filter(x => x.ok).length; kids.push(h("h2", {}, r.slow ? "Right answers, but not there yet" : r.passed ? (r.submit ? "All tests passed" : "Both examples passed. Submit to run every test.") : `${ok} of ${r.total} passed`));
      const bad = r.results.findIndex(x => !x.ok);
      if (bad >= 0) { const x = r.results[bad]; kids.push(h("div", { class: "res" }, h("b", {}, `Test ${bad + 1}`), h("pre", {}, `Input     ${x.input}\nExpected  ${x.want}\n` + (x.error ? `Error     ${x.error}` : `Got       ${x.got}`)))); }
    }
    if (r.slow) {
      const w = r.slow, big = w.n > 1 ? ` with an input of about ${w.n.toLocaleString()}` : " on a larger input";
      const box = h("div", { class: "slow" }, h("p", {}, h("b", {}, w.why === "slow" ? "Correct, but too slow." : w.why === "wrong" ? "Wrong answer on a large input." : "It broke on a large input."), " " + (w.why === "slow" ? `It passed the ${r.total} normal tests, then ran out of time${big}. In an interview this is your starting point. Aim for ${w.goal}.` : w.why === "wrong" ? `The small tests pass, but the result is wrong${big}. Look for numbers that overflow, or a case the small tests miss.` : `It stopped${big}: ${w.error}`)));
      if (w.why === "slow") { const more = h("div", { class: "row" }, btn("Give me a nudge", e => { e.currentTarget.replaceWith(h("p", {}, w.nudge)); }, "btn small"), !mock && btn("Count it for today", safe(async () => { const x = await api("accept", { id }); await load(); box.append(h("p", {}, `Counted. It comes back on ${niceDate(x.due)} so you can make it faster. `, link("Back to today", "#/"))); more.remove(); }), "btn small")); box.append(more); }
      kids.push(box);
    }
    if (r.stdout) kids.push(h("details", { open: !r.passed }, h("summary", {}, "Printed output"), h("pre", { class: "code" }, r.stdout)));
    if (r.passed && r.submit) {
      passed = true; p.solved = p.solved || S.today.date;
      if (mock) kids.push(h("div", { class: "good" }, h("p", {}, `Solved in ${plural(mins(), "minute")}. Before you finish, explain your answer out loud as if someone were listening.`), cost(r), btn("Finish mock", finish, "btn primary")));
      else { const c = cost(r); if (c) kids.push(c); const box = h("div", { class: "good" }, h("p", {}, h("b", {}, "How hard was that?"), " Your answer decides when it comes back."), h("div", { class: "row" }, [["again", "I needed the answer"], ["hard", "Hard"], ["good", "Okay"], ["easy", "Easy"]].map(([k, t]) => btn(t, safe(async () => { const x = await api("rate", { id, rating: k }); await load(); box.replaceChildren(h("p", {}, `You'll see it again on ${niceDate(x.due)}. `, S.today.finished ? `Day ${S.today.day} is done.` : ""), h("div", { class: "row" }, link("Back to today", "#/", "btn primary small"), btn("Compare with the model answer", () => { pick("Answer"); pane("read"); scrollTo(0, 0); }, "btn small"))); }), "btn small")))); kids.push(box); }
    }
    out.replaceChildren(...kids); if (out.getBoundingClientRect().top > innerHeight - 160) out.scrollIntoView({ block: "center" });
  }
  const touch = h("div", { class: "keys", "aria-label": "Quick keys" }, [["Tab", "    "], ...":()[]=;{}<>+-\"_.".split("").map(c => [c, c])].map(([t, c]) => h("button", { type: "button", "aria-label": t === "Tab" ? "Tab, indent" : t, onmousedown: e => e.preventDefault(), onclick: () => { cm.replaceSelection(c); cm.focus(); } }, t)));
  /* on a phone, reading and coding are two panes instead of one long page */
  let bench; const pane = k => { bench.dataset.pane = k; [...seg.querySelectorAll("button")].forEach(b => { b.classList.toggle("on", b.dataset.k === k); b.setAttribute("aria-pressed", b.dataset.k === k); }); if (k === "code") cm.refresh(); };
  const seg = h("div", { class: "seg" }, [["read", "Read"], ["code", "Code"]].map(([k, t]) => h("button", { type: "button", "data-k": k, onclick: () => { pane(k); if (seg.getBoundingClientRect().top < 1) seg.scrollIntoView(); } }, t)), mock && onPhone() && timer);
  shell(mock || review ? "" : "plan", true, h("div", { class: "row", style: "margin-bottom:1rem" }, h("h1", { style: "margin:0" }, p.title), level(p), h("span", { class: "soft" }, mock ? "Mock interview" : TOPIC[p.topic]), mock && !onPhone() && timer, mock && btn("Finish mock", finish, "btn small"), review && h("span", { class: "soft" }, "Review: write it from a blank page")),
    seg, bench = h("div", { class: "bench", "data-pane": "read" }, h("section", { class: "panel" }, tabs, side, !mock && p.companies.length > 0 && h("p", { class: "soft", style: "margin-top:1rem" }, "In the practice sets for " + p.companies.join(", ") + ".")),
      h("section", {}, h("div", { class: "ed-top" }, langs, btn("Start over", () => { const was = cm.getValue(), l = lang; if (was === p.starter[lang]) return; cm.setValue(p.starter[lang]); toast("Cleared your code.", "Undo", () => { if (l === lang) cm.setValue(was); else codes[l] = was; }); }, "btn small"), h("span", { class: "gap" }), runB, subB), noJava, touch, host, out)));
  pick("Problem"); pane("read");
  const cm = CodeMirror(host, { value: codes[lang], mode: lang === "java" ? "text/x-java" : "python", lineNumbers: true, indentUnit: 4, matchBrackets: true, autoCloseBrackets: true, screenReaderLabel: "Code editor",
    extraKeys: { Tab: c => c.somethingSelected() ? c.indentSelection("add") : c.replaceSelection("    "), "Shift-Tab": "indentLess", Esc: c => c.getInputField().blur(), "Cmd-Enter": () => go(false), "Ctrl-Enter": () => go(false), "Cmd-/": "toggleComment", "Ctrl-/": "toggleComment" } });
  const save = () => mock ? (finished || disk.set(slot, { t0, lang, codes: { ...codes, [lang]: cm.getValue() } })) : review ? null : api("draft", { id, lang, code: cm.getValue() });
  cm.on("change", () => { clearTimeout(saveT); const l = lang; saveT = setTimeout(safe(() => l === lang ? save() : null), 700); });
  leave = () => { clearInterval(tick); clearTimeout(saveT); if (!review) safe(save)(); };
  if (resume && (resume.codes[lang] || Date.now() - t0 > 5000)) toast("Picked up your mock where you left it. The clock kept running.");
}

/* ---------- recap quiz ---------- */
async function quiz() {
  const me = view, qs = (await api("quiz", {})).questions; if (me !== view) return;
  const total = qs.length, taught = S.static.lessons.filter(l => l.week <= Math.max(4, S.today.week)).map(l => l.topic);
  let right = 0, seen = 0; const box = h("section", { class: "panel" }), line = [...qs];
  const draw = () => {
    if (!line.length) return box.replaceChildren(h("h2", {}, `${right} of ${total} right first time`), h("p", {}, right === total ? "Nothing to fix today." : "You got the rest on a second try. They'll be mixed into later recaps."), btn("Finish recap", safe(async () => { const t = S.today.tasks.find(t => t.type === "quiz"); if (t) await api("tick", { key: t.key }); await load(); location.hash = "#/"; }), "btn primary"));
    const q = line.shift(), pattern = q.kind === "pattern", answer = pattern ? TOPIC[q.a] : q.options[q.a];
    const options = pattern ? shuffle([q.a, ...shuffle(taught.filter(k => k !== q.a)).slice(0, 3)]).map(k => TOPIC[k]) : shuffle(q.options);
    if (!q.again) seen++;
    box.replaceChildren(h("p", { class: "soft" }, q.again ? "One you missed" : `Question ${seen} of ${total}`), choice(q.q + (pattern ? " Which pattern fits best?" : ""), options, answer, q.why, ok => { if (ok) { if (!q.again) right++; } else line.push({ ...q, again: true }); const n = btn(line.length ? "Next" : "See how you did", draw, "btn primary"); box.append(n); n.focus({ preventScroll: true }); }));
  };
  draw(); shell("", false, h("h1", {}, "Pattern recap"), box);
}

/* ---------- plan, companies, progress, profile ---------- */
function planPage() {
  shell("plan", false, h("h1", {}, "The 12-week plan"), h("p", {}, "Every week starts with one pattern, then builds on it with four problems, reviews, recaps and a timed mock on a problem you haven't seen."),
    S.static.lessons.map(L => { const ps = S.problems.filter(p => p.week === L.week), n = ps.filter(p => S.progress[p.id]?.solved_on).length, now = S.today.week === L.week;
      return h("details", { class: "weekrow" + (now ? " now" : ""), open: now }, h("summary", {}, h("span", { class: "wk" }, `Week ${L.week}`), h("span", { class: "nm" }, L.title), h("span", { class: "soft" }, now ? `You're here, ${n} of ${ps.length} solved` : n ? `${n} of ${ps.length} solved` : `Days ${L.week * 7 - 6} to ${L.week * 7}`)),
        h("ul", { class: "list" }, [{ id: L.week, title: L.title }, ...S.static.ideas.filter(i => i.week === L.week)].map(x => h("li", { class: "prow" }, h("span", { class: "tick book", "aria-hidden": "true" }), link(x.title, "#/lesson/" + x.id, "stretch"), h("span", { class: "meta soft" }, "Lesson"))), ps.map(p => problemRow(p, p.extra && h("span", { class: "soft" }, "Mock"))))); }));
}
function companies() {
  shell("companies", false, h("h1", {}, "20 companies to prepare for"), h("p", {}, "Nobody can tell you the exact questions you'll get. These sets use the topics and formats candidates have reported in public, rewritten as original problems. Half of the companies have reports behind them so far. For the rest, the set is a best guess, and the company page says so."), h("p", { class: "soft" }, "Researched December 2026. Check the job posting and ask your recruiter about the format."),
    h("div", { class: "companies" }, S.static.companies.map(c => { const n = c.focus.filter(id => S.progress[id]?.solved_on).length; return h("a", { href: "#/company/" + c.id }, h("b", {}, c.name), h("span", { class: "soft" }, `${n} of ${c.focus.length} solved`)); })));
}
function company(id) {
  const c = S.static.companies.find(c => c.id === id); if (!c) return location.replace("#/companies");
  const ext = (t, u) => h("a", { href: u, target: "_blank", rel: "noopener noreferrer" }, t);
  shell("companies", false, h("p", {}, link("All companies", "#/companies")), h("h1", {}, c.name), h("p", {}, c.presence, " ", ext("Source", c.src)), h("h2", {}, "What candidates report"), h("p", {}, c.rounds, " ", c.rsrc && ext("Source", c.rsrc)),
    c.evidence === "some" && h("p", { class: "soft" }, "These reports are few, or not recent, so treat them as a rough guide."), h("h2", {}, "Practise these"), h("ul", { class: "list" }, c.focus.map(id => { const p = P(id); return problemRow(p, p.open && link("As a mock", "#/mock/" + id, "over")); })));
}
function progressPage() {
  const T = S.today, solved = S.problems.filter(p => S.progress[p.id]?.solved_on).length;
  const topics = Object.keys(TOPIC).map(t => { const ps = S.problems.filter(p => p.topic === t), seen = ps.filter(p => S.progress[p.id]?.attempts || S.progress[p.id]?.saw_solution);
    const score = p => { const r = S.progress[p.id]; if (!r?.solved_on) return 0; return Math.max(.25, 1 - .15 * Math.min(3, r.attempts - 1) - .1 * r.hints - (r.saw_solution ? .4 : 0) - (r.rating === "hard" ? .1 : r.rating === "again" ? .3 : 0)); };
    return { t, n: ps.length, seen: seen.length, solved: ps.filter(p => S.progress[p.id]?.solved_on).length, s: seen.length ? seen.reduce((a, p) => a + score(p), 0) / seen.length : null }; });
  const weak = topics.filter(x => x.s != null && x.s < .75).sort((a, b) => a.s - b.s).slice(0, 3);
  const cal = h("div", { class: "cal", role: "img", "aria-label": `${Object.keys(T.completed).length} of 84 days done` });
  for (let w = 0; w < 12; w++) { cal.append(h("span", {}, `Week ${w + 1}`)); for (let d = 1; d <= 7; d++) { const n = w * 7 + d; cal.append(h("i", { class: T.completed[n] ? "done" : n === T.day ? "now" : "" }, T.completed[n] ? "✓" : "")); } }
  shell("progress", false, h("h1", {}, `${solved} of ${S.problems.length} problems solved`), h("p", { class: "soft" }, `${Object.keys(T.completed).length} of 84 days done. ${S.streak ? plural(S.streak, "day") + " in a row." : ""}`),
    h("div", { class: "split fit" }, h("section", {}, h("h2", {}, "Problems solved by pattern"), topics.map(x => h("div", { class: "skill" }, h("span", {}, TOPIC[x.t]), h("div", { class: "bar" }, h("i", { style: `width:${100 * x.solved / x.n}%` })), h("span", { class: "soft" }, `${x.solved} of ${x.n}`))),
      h("h2", { style: "margin-top:2rem" }, "Weak spots"), weak.length ? h("ul", { class: "list" }, weak.map(x => h("li", {}, h("span", {}, TOPIC[x.t]), link("Redo the lesson", "#/lesson/" + (S.static.lessons.find(l => l.topic === x.t)?.week || S.problems.find(p => p.topic === x.t).week), "over")))) : h("p", { class: "soft" }, "None yet. Patterns show up here when you need hints, several attempts or the answer."),
      h("h2", { style: "margin-top:2rem" }, "Mock interviews"), S.mocks.length ? h("ul", { class: "list" }, S.mocks.slice().reverse().map(m => h("li", {}, h("span", {}, P(m.problem).title), h("span", { class: "soft" }, niceDate(m.date)), h("span", {}, m.passed ? `Solved in ${m.minutes} min` : `Not solved, ${m.minutes} min`)))) : h("p", { class: "soft" }, "Your first mock is on day 6.")), h("section", {}, h("h2", {}, "Your 84 days"), cal, h("p", { class: "soft key" }, h("i", { class: "k done" }), "done ", h("i", { class: "k now" }), "today"))));
}
function profile() {
  const u = S.user, set = (k, v) => safe(async () => { await api("settings", { [k]: v }); await load(); toast("Saved"); })();
  const pick = (label, k, opts) => h("label", { class: "f" }, label, h("select", { onchange: e => set(k, e.target.value) }, opts.map(([v, t]) => { const o = h("option", { value: v }, t); if (u[k] === v) o.selected = true; return o; })));
  const act = a => safe(async () => { await api("remind", { action: a }); await load(); profile(); toast(a === "test" ? "Sent. If nothing appeared, allow notifications for Script Editor in System Settings." : a === "on" ? "Mac reminders are on" : "Mac reminders are off"); });
  shell("profile", false, h("h1", {}, u.name), h("p", { class: "soft" }, `Started ${niceDate(u.created)}`), h("div", { class: "lesson" }, h("section", {}, h("h2", {}, "Practice"), h("label", { class: "f" }, "Preparing for", h("input", { value: u.goal, maxlength: 120, onchange: e => set("goal", e.target.value) })), pick("Language", "lang", [["java", "Java"], ["python", "Python"]]), pick("Pace", "pace", [["daily", "One new day at a time"], ["open", "Open every problem now"]]), h("p", { class: "soft" }, "Opening everything helps when you have an interview soon. The daily plan stays the same.")),
    h("section", {}, h("h2", {}, "Daily reminder"), !S.env.web && h("label", { class: "f" }, "Remind me at", h("input", { type: "time", value: u.remind_at, onchange: e => e.target.value && set("remind_at", e.target.value) })), !S.env.web && h("p", {}, h("label", {}, h("input", { type: "checkbox", checked: !!u.remind, onchange: e => set("remind", e.target.checked) }), " Remind this profile")),
      S.env.web ? h("p", {}, "Daily notifications only work with the version on your laptop.") : !S.env.mac ? h("p", { class: "soft" }, "Notifications need a Mac.") : S.env.reminders ? h("div", { class: "row" }, btn("Send a test", act("test"), "btn small"), btn("Turn off on this Mac", act("off"), "btn small")) : btn("Turn on Mac notifications", act("on"), "btn primary"),
      !S.env.web && h("p", { class: "soft", style: "margin-top:.8rem" }, "You get one notification a day, only if you haven't finished. It works even when the site is closed, as long as the Mac is awake."))),
    btn("Sign out", safe(async () => { await api("logout", {}); await load(); location.hash = "#/"; route(); })));
}

/* ---------- routes ---------- */
let moved = false;      // after the first page, a new page takes keyboard and screen reader focus
async function route() {
  view++; if (view > 1 && !/^#\/(p|mock|review)\//.test(location.hash)) document.getElementById("toast").className = ""; if (leave) { const f = leave; leave = null; f(); }
  const me = view; if (!S) return; if (S.user) { await load(); if (me !== view) return; }
  // On the web a first visit starts straight away as a guest. Signing out still offers named profiles.
  if (!S.user && S.env.web && !S.names.length) { await api("signup", { name: "Guest", lang: "python", pace: "open" }); await load(); if (me !== view) return; }
  if (!S.user) return auth();
  const [a, b] = location.hash.replace(/^#\/?/, "").split("/");
  const go = { "": today, approach: () => approach(b), lesson: () => lesson(b), p: () => problem(b), review: () => problem(b, "review"), mock: () => problem(b, "mock"), quiz, plan: planPage, companies, company: () => company(b), progress: progressPage, profile }[a] || today;
  await go(); if (me !== view) return; if (!(a === "approach" && b)) window.scrollTo(0, 0); if (moved) $app.querySelector("main")?.focus({ preventScroll: true }); moved = true;
}
addEventListener("hashchange", safe(route));
load().then(route).catch(e => $app.replaceChildren(h("main", {}, h("h1", {}, "The site couldn't load"), h("p", {}, e.message))));
