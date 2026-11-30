// Step-through flow diagram: scenario tabs, a column of nodes, and Back / Play / Step / End.
// Each step highlights one node and shows a caption, so the reader can follow the request.
// An SVG layer draws the arrows between nodes as a flow chart: the scenario's whole route is drawn faintly,
// travelled arrows turn solid, and the current hop is bold with a dot travelling along it. Downward hops
// that skip nodes curve through the right gutter, upward (return) hops curve through the left.
// When the diagram is at least HORIZ_MIN px wide it switches to a horizontal flow chart: main nodes left to
// right in one row, and nodes with lane: 'side' (e.g. the transaction manager) in a full-width bar below.
//
// renderFlow(root, {
//   scenarios: [{ id, label, intro?,
//     nodes: [{ id, label, sub?, state?: 'skipped', lane?: 'side' }],
//     steps: [{ node, text, kind?: 'ok'|'bad'|'warn'|'tx' }],
//     panel?: (stepIndex) => Element,   // optional side panel (e.g. DB state) for a step; -1 = before start
//     extra?: () => Element }],         // optional content under the diagram (e.g. code)
// })
import { h, nextId } from './dom.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const KINDS = ['plain', 'ok', 'bad', 'warn', 'tx'];
function svg(tag, attrs = {}, ...kids) {
  const el = document.createElementNS(SVGNS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  el.append(...kids);
  return el;
}

const HORIZ_MIN = 640;
// Allow line breaks after dots and arrows so OrderService.placeOrder() wraps as "OrderService." / "placeOrder()".
const withBreaks = (t) => String(t).split(/(?<=[.→]|\$\$)|(?=\()/).flatMap((part, i) => (i ? [document.createElement('wbr'), part] : [part]));
const reduceMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

export function renderFlow(root, { scenarios, label = 'Flow scenarios' }) {
  let sc = scenarios[0], step = -1, timer = null;
  const listId = nextId('flow');

  const tabs = scenarios.map((s, i) => h('button', {
    type: 'button', role: 'tab', class: 'tab', id: `${listId}-t${i}`, 'aria-selected': i === 0 ? 'true' : 'false',
    'aria-controls': `${listId}-panel`, tabindex: i === 0 ? '0' : '-1', dataset: { scenario: s.id },
    onclick: () => select(i),
    onkeydown: (e) => {
      const n = scenarios.length;
      const go = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (go != null) { e.preventDefault(); select(go); tabs[go].focus(); }
    },
  }, s.label));

  const introEl = h('p', { class: 'fl-intro' });
  const nodesEl = h('ol', { class: 'fl-nodes', 'aria-label': 'Components in the call path' });
  const caption = h('div', { class: 'fl-caption', role: 'status', 'aria-live': 'polite' });
  const counter = h('span', { class: 'fl-count' });
  const btn = (text, aria, fn, key) => h('button', { type: 'button', class: 'btn small', 'aria-label': aria, dataset: { ctl: key }, onclick: fn }, text);
  const back = btn('◀ Back', 'Previous step', () => { stop(); go(step - 1); }, 'back');
  const play = btn('▶ Play', 'Play all steps', () => (timer ? stop() : start()), 'play');
  const next = btn('Step ▶', 'Next step', () => { stop(); go(step + 1); }, 'next');
  const end = btn('End ⏭', 'Jump to the end', () => { stop(); go(sc.steps.length - 1); }, 'end');
  const restart = btn('↺ Restart', 'Restart from the beginning', () => { stop(); go(-1); }, 'restart');
  const panelEl = h('div', { class: 'fl-panel' });
  const logEl = h('ol', { class: 'fl-log', 'aria-label': 'Steps so far' });
  const extraEl = h('div', { class: 'fl-extra' });
  const edgesSvg = svg('svg', { class: 'fl-edges', 'aria-hidden': 'true', focusable: 'false' });
  const diagramEl = h('div', { class: 'fl-diagram' }, nodesEl);
  diagramEl.prepend(edgesSvg);

  root.append(
    h('div', { class: 'tablist fl-tabs', role: 'tablist', 'aria-label': label }, tabs),
    h('div', { id: `${listId}-panel`, role: 'tabpanel', class: 'fl' },
      introEl,
      h('div', { class: 'fl-body' },
        h('div', { class: 'fl-ctl' },
          h('div', { class: 'fl-controls', role: 'group', 'aria-label': 'Playback' }, back, play, next, end, restart, counter),
          caption),
        diagramEl,
        panelEl,
        h('details', { class: 'fl-logbox' }, h('summary', null, 'All steps so far'), logEl)),
      extraEl));

  function select(i) {
    stop();
    sc = scenarios[i];
    tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; });
    introEl.textContent = sc.intro || '';
    introEl.hidden = !sc.intro;
    nodesEl.replaceChildren(...sc.nodes.map((n) => h('li', { class: `fl-node${n.state === 'skipped' ? ' skipped' : ''}${n.lane === 'side' ? ' side' : ''}`, dataset: { node: n.id } },
      h('span', { class: 'fl-nl' }, ...withBreaks(n.label)),
      n.sub ? h('span', { class: 'fl-ns' }, ...withBreaks(n.sub)) : null,
      n.state === 'skipped' ? h('span', { class: 'fl-tag' }, 'skipped') : null)));
    const main = sc.nodes.filter((n) => n.lane !== 'side').length;
    nodesEl.style.setProperty('--fl-cols', String(main));
    let col = 0;
    nodesEl.querySelectorAll('.fl-node').forEach((el) => {
      if (el.classList.contains('side')) { el.style.gridColumn = '1 / -1'; el.style.gridRow = '2'; } else { col += 1; el.style.gridColumn = String(col); el.style.gridRow = '1'; }
    });
    extraEl.replaceChildren(...(sc.extra ? [sc.extra()] : []));
    go(-1);
  }

  function go(i) {
    step = Math.max(-1, Math.min(sc.steps.length - 1, i));
    const s = sc.steps[step];
    nodesEl.querySelectorAll('.fl-node').forEach((el) => {
      const active = s && el.dataset.node === s.node;
      el.classList.remove('k-ok', 'k-bad', 'k-warn', 'k-tx', 'k-plain');
      el.classList.toggle('active', !!active);
      if (active) el.classList.add(`k-${s.kind || 'plain'}`);
      if (active) el.setAttribute('aria-current', 'step'); else el.removeAttribute('aria-current');
      const visited = sc.steps.slice(0, step + 1).some((x) => x.node === el.dataset.node);
      el.classList.toggle('visited', visited && !active);
    });
    if (s && !reduceMotion()) nodesEl.querySelector('.fl-node.active')?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
    counter.textContent = `Step ${step + 1} of ${sc.steps.length}`;
    caption.className = `fl-caption k-${s?.kind || 'plain'}`;
    caption.replaceChildren(s
      ? h('p', null, h('strong', null, `${step + 1}. ${nodeLabel(s.node)}: `), s.text)
      : h('p', null, 'Press ▶ Play or Step ▶ to follow the request.'));
    logEl.replaceChildren(...sc.steps.slice(0, step + 1).map((x) => h('li', { class: `k-${x.kind || 'plain'}` }, h('span', { class: 'who' }, nodeLabel(x.node)), ' ', x.text)));
    panelEl.replaceChildren(...(sc.panel ? [sc.panel(step)] : []));
    drawEdges(true);
    back.disabled = step < 0;
    next.disabled = end.disabled = step >= sc.steps.length - 1;
    root.dataset.step = String(step);
    root.dataset.scenario = sc.id;
  }

  // Hops between consecutive steps that change node. hop k ends at step index `at`.
  function hops() {
    const out = [];
    for (let i = 1; i < sc.steps.length; i++) {
      const from = sc.steps[i - 1].node, to = sc.steps[i].node;
      if (from !== to) out.push({ from, to, at: i, kind: sc.steps[i].kind || 'plain' });
    }
    return out;
  }

  function drawEdges(animate) {
    let box = diagramEl.getBoundingClientRect();
    if (!box.width) return;
    const horiz = box.width >= HORIZ_MIN;
    if (diagramEl.classList.contains('horiz') !== horiz) { diagramEl.classList.toggle('horiz', horiz); box = diagramEl.getBoundingClientRect(); }
    const side = new Set(sc.nodes.filter((n) => n.lane === 'side').map((n) => n.id));
    const mainOrder = sc.nodes.filter((n) => !side.has(n.id)).map((n) => n.id);
    const all = hops();
    // Reserve room above the row only when some hop arcs over it.
    diagramEl.classList.toggle('arcs', horiz && all.some((hp) => !side.has(hp.from) && !side.has(hp.to) && Math.abs(mainOrder.indexOf(hp.to) - mainOrder.indexOf(hp.from)) > 1));
    box = diagramEl.getBoundingClientRect();
    const order = sc.nodes.map((n) => n.id);
    const rect = {};
    nodesEl.querySelectorAll('.fl-node').forEach((el) => {
      const r = el.getBoundingClientRect();
      rect[el.dataset.node] = { l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top, cx: (r.left + r.right) / 2 - box.left, cy: (r.top + r.bottom) / 2 - box.top };
    });
    const pathFor = (from, to) => {
      const a = rect[from], b = rect[to];
      if (!a || !b) return null;
      if (horiz) return hpath(from, to, a, b);
      const ia = order.indexOf(from), ib = order.indexOf(to), span = Math.abs(ib - ia);
      const down = ib > ia;
      if (span === 1) {
        const x = a.cx + (down ? -14 : 14);
        return down ? `M${x},${a.b} L${x},${b.t - 1}` : `M${x},${a.t} L${x},${b.b + 1}`;
      }
      // Longer jumps bend further out and land higher on the target, so parallel curves nest instead of overlapping.
      const bend = 8 + Math.min(span, 5) * 5;
      const land = (n) => n.t + (n.b - n.t) * Math.max(0.25, Math.min(0.75, 0.9 - span * 0.13));
      if (down) { const x1 = a.r, x2 = b.r + 1, y2 = land(b); return `M${x1},${a.cy} C${x1 + bend},${a.cy} ${x2 + bend},${y2} ${x2},${y2}`; }
      const x1 = a.l, x2 = b.l - 1, y2 = b.b - (land(b) - b.t); return `M${x1},${a.cy} C${x1 - bend},${a.cy} ${x2 - bend},${y2} ${x2},${y2}`;
    };
    // Horizontal chart: arrows run left/right inside the row, arc over the row when they skip nodes,
    // and drop straight down to (or rise from) the side bar under the source column.
    function hpath(from, to, a, b) {
      const clampX = (x, n) => Math.max(n.l + 10, Math.min(n.r - 10, x));
      if (side.has(to) && !side.has(from)) { const x = a.cx - 8; return `M${x},${a.b} L${clampX(x, b)},${b.t - 1}`; }
      if (side.has(from) && !side.has(to)) { const x = b.cx + 8; return `M${clampX(x, a)},${a.t} L${x},${b.b + 1}`; }
      const ia = mainOrder.indexOf(from), ib = mainOrder.indexOf(to), span = Math.abs(ib - ia), fwd = ib > ia;
      if (span === 1) return fwd ? `M${a.r},${a.cy - 7} L${b.l - 1},${b.cy - 7}` : `M${a.l},${a.cy + 7} L${b.r + 1},${b.cy + 7}`;
      const top = Math.min(a.t, b.t), lift = 14 + Math.min(span, 5) * 6 + (fwd ? 0 : 18);
      const x1 = a.cx + (fwd ? 10 : -10), x2 = b.cx + (fwd ? -10 : 10);
      return `M${x1},${a.t} C${x1},${top - lift} ${x2},${top - lift} ${x2},${b.t - 1}`;
    }
    const edges = new Map();
    for (const hp of all) {
      const key = `${hp.from}>${hp.to}`;
      const e = edges.get(key) || { ...hp, past: false, now: false };
      if (hp.at < step) e.past = true;
      if (hp.at === step) { e.now = true; e.kind = hp.kind; }
      edges.set(key, e);
    }
    const id = (k) => `${listId}-mk-${k}`;
    const defs = svg('defs', {}, ...['ghost', 'past', ...KINDS].map((k) => svg('marker', {
      id: id(k), class: `fl-mk fl-mk-${k}`, viewBox: '0 0 10 10', refX: '9', refY: '5', markerWidth: '9', markerHeight: '9', markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse',
    }, svg('path', { d: 'M0,0 L10,5 L0,10 z' }))));
    const ghost = [], past = [], now = [];
    for (const e of edges.values()) {
      const d = pathFor(e.from, e.to);
      if (!d) continue;
      const state = e.now ? `now k-${e.kind}` : e.past ? 'past' : 'ghost';
      const p = svg('path', { d, class: `fl-edge ${state}`, 'marker-end': `url(#${id(e.now ? e.kind : e.past ? 'past' : 'ghost')})`, 'data-edge': `${e.from}>${e.to}` });
      if (!e.now) (e.past ? past : ghost).push(p);
      if (e.now) {
        const dot = svg('circle', { r: '4.5', class: `fl-dot k-${e.kind}` });
        if (animate && !reduceMotion()) {
          const m = svg('animateMotion', { dur: '0.6s', begin: 'indefinite', fill: 'freeze', path: d, calcMode: 'spline', keyTimes: '0;1', keySplines: '0.4 0 0.2 1' });
          dot.append(m);
          now.push(dot);
          queueMicrotask(() => { try { m.beginElement(); } catch { /* old browsers: dot stays at start */ } });
        } else {
          const end = d.match(/(-?[\d.]+),(-?[\d.]+)$/);
          if (end) { dot.setAttribute('cx', end[1]); dot.setAttribute('cy', end[2]); }
          now.push(dot);
        }
        now.push(p);
      }
    }
    edgesSvg.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    edgesSvg.setAttribute('width', box.width);
    edgesSvg.setAttribute('height', box.height);
    edgesSvg.replaceChildren(defs, ...ghost, ...past, ...now);
  }
  if (typeof ResizeObserver === 'function') new ResizeObserver(() => drawEdges(false)).observe(diagramEl);

  const nodeLabel = (id) => sc.nodes.find((n) => n.id === id)?.label || id;
  function start() {
    if (step >= sc.steps.length - 1) go(-1);
    play.textContent = '❚❚ Pause'; play.setAttribute('aria-label', 'Pause');
    timer = setInterval(() => { if (step >= sc.steps.length - 1) stop(); else go(step + 1); }, reduceMotion() ? 2200 : 1400);
  }
  function stop() {
    if (timer) clearInterval(timer);
    timer = null;
    play.textContent = '▶ Play'; play.setAttribute('aria-label', 'Play all steps');
  }

  select(0);
  return stop;
}
