// A small animated picture: boxes, dots and lines that move from one step to the next, with a sentence for each step.
// It starts by itself when it's on screen, stops at the end, and can be stepped by hand. With reduced motion set it
// doesn't start by itself and steps change without moving. Used by the Java and AI lessons (assets/scenes.js) and the
// FDE notes (fde/src/components/Scene.astro).
//
// scene({ title, h, start: { key: shape }, steps: [[note, { key: change }], ...] })
//   shape: { x, y, w, h, text, sub, c, t }   x and y are the centre, on a board 400 wide and h high
//     t: 'box' (default), 'dot', 'text' (a = 'start' | 'middle' | 'end'), or 'line' (x, y, x2, y2, head: 1)
//     c: '', 'now', 'ok', 'bad', 'gone', 'wait', 'area', 'ink'
//   change: what differs from the step before. null removes the shape. The first step can leave it out.
const NS = 'http://www.w3.org/2000/svg';
const CSS = `
.scene{--i:#121826;--s:#fff;--m:#5a6478;--l:#c3cbd8;--b:#2146de;--now:#ffe27a;--ok:#aee3c8;--bad:#f6b9b3;--wait:#c7d9f7;--area:#f4f6fa;border:1px solid #dfe4ec;border-radius:14px;padding:18px 20px 10px;margin:16px 0 20px;max-width:760px;background:var(--s);color:var(--i)}
[data-theme=dark] .scene{--i:#eef1f7;--s:#151a24;--m:#a6b0c2;--l:#475064;--b:#8fa6ff;--now:#7a5f00;--ok:#14573a;--bad:#7d262b;--wait:#2a3f7d;--area:#1d2431;border-color:#333c4d}
.scene .sc-title{margin:0 0 10px;font-weight:700}
.scene svg{display:block;width:100%;max-width:600px;height:auto;margin:0 auto;overflow:visible}
.scene g{transition:transform .55s cubic-bezier(.3,0,.15,1),opacity .35s}
.scene rect,.scene circle{fill:var(--s);stroke:var(--i);stroke-width:1.5;transition:fill .4s,width .55s cubic-bezier(.3,0,.15,1),x .55s cubic-bezier(.3,0,.15,1)}
.scene text{fill:var(--i);font:600 13px/1 ui-sans-serif,system-ui,sans-serif;font-family:inherit;text-anchor:middle}.scene .sub{font-weight:400;font-size:11.5px;fill:var(--m)}
.scene line{stroke:var(--l);stroke-width:2;transition:stroke .4s}.scene .head{fill:var(--l);stroke:none;transition:fill .4s}
.scene .now>rect,.scene .now>circle{fill:var(--now)}.scene .ok>rect,.scene .ok>circle{fill:var(--ok)}.scene .bad>rect,.scene .bad>circle{fill:var(--bad)}.scene .wait>rect,.scene .wait>circle{fill:var(--wait)}
.scene .area>rect,.scene .area>circle{fill:var(--area);stroke:var(--l)}.scene .ink>rect,.scene .ink>circle{fill:var(--i)}.scene .ink>text{fill:var(--s)}.scene .gone{opacity:.38}
.scene .now>line,.scene .ok>line{stroke:var(--b)}.scene .now>.head,.scene .ok>.head{fill:var(--b)}.scene .bad>line{stroke:#c9353d;stroke-dasharray:4 4}.scene .bad>.head{fill:#c9353d}
.scene .sc-notes{display:grid;margin:12px 0 0}.scene .sc-notes p{grid-area:1/1;margin:0;line-height:1.5;visibility:hidden}.scene .sc-notes p.on{visibility:visible}
.scene .sc-ctl{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:12px 0 8px}.scene .sc-ctl button{margin:0;min-height:40px;padding:4px 14px;border:1px solid var(--l);border-radius:9px;box-shadow:0 3px 0 var(--l);background:var(--s);color:var(--i);font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.scene .sc-ctl button:active{transform:translateY(2px);box-shadow:0 1px 0 var(--l)}.scene .sc-ctl button:focus-visible{outline:3px solid var(--b);outline-offset:2px}.scene .sc-ctl span{margin-left:auto;font-size:14px;color:var(--m)}
@media (prefers-reduced-motion:reduce){.scene *{transition:none!important}}`;

const el = (n, a = {}, ...k) => { const e = document.createElementNS(NS, n); for (const x in a) e.setAttribute(x, a[x]); e.append(...k); return e; };
const html = (n, c, ...k) => { const e = document.createElement(n); if (c) e.className = c; e.append(...k); return e; };

function draw(g, s) {
  const { t = 'box', w = 60, h = 34, text = '', sub = '' } = s, sig = JSON.stringify([t, h, text, sub, s.a, s.x2 - s.x, s.y2 - s.y, s.head]);
  g.setAttribute('class', s.c || '');
  g.style.transform = `translate(${s.x}px,${s.y}px)`;
  if (g.dataset.sig !== sig) {
    g.dataset.sig = sig;
    if (t === 'line') {
      const dx = s.x2 - s.x, dy = s.y2 - s.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, e = s.head ? 8 : 0;
      g.replaceChildren(el('line', { x1: 0, y1: 0, x2: dx - ux * e, y2: dy - uy * e }), ...(s.head ? [el('path', { class: 'head', d: `M${dx} ${dy}l${-ux * 10 - uy * 5} ${-uy * 10 + ux * 5}l${uy * 10} ${-ux * 10}z` })] : []));
    } else {
      const old = g.querySelector('rect'), anchor = s.a || 'middle', kids = [];
      if (t === 'box') kids.push(old || el('rect'));
      if (t === 'dot') kids.push(el('circle', { r: h / 2 }));
      const y = s.c === 'area' ? -h / 2 + 17 : sub ? -1 : 4.5;
      if (text !== '') kids.push(el('text', { y, style: `text-anchor:${anchor}` }, String(text)));
      if (sub) kids.push(el('text', { y: y + 14, class: 'sub', style: `text-anchor:${anchor}` }, sub));
      g.replaceChildren(...kids);
    }
  }
  const r = g.querySelector('rect');
  if (r) for (const [k, v] of [['width', w], ['height', h], ['x', -w / 2], ['y', -h / 2], ['rx', Math.min(6, w / 5)]]) { r.setAttribute(k, v); if (k === 'width' || k === 'x') r.style[k] = v + 'px'; }
}

/** Every step's full picture, worked out from the changes. */
export function pictures({ start, steps }) {
  let now = start;
  return steps.map(([, change = {}]) => {
    const next = { ...now };
    for (const [k, v] of Object.entries(change)) { if (v === null) delete next[k]; else next[k] = { ...next[k], ...v }; }
    return (now = next);
  });
}

export function scene(spec) {
  if (!document.getElementById('scene-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'scene-css', textContent: CSS }));
  const pics = pictures(spec), still = matchMedia('(prefers-reduced-motion:reduce)').matches, last = pics.length - 1;
  const svg = el('svg', { viewBox: `0 0 400 ${spec.h}`, 'aria-hidden': 'true' }), shapes = new Map();
  const notes = html('div', 'sc-notes', ...spec.steps.map(([n]) => html('p', '', n))), count = html('span');
  const button = (label, f) => Object.assign(html('button', '', label), { type: 'button', onclick: () => { notes.setAttribute('aria-live', 'polite'); f(); } });
  let i = 0, timer = null;
  const label = () => { play.textContent = timer ? 'Pause' : i === last ? 'Replay' : 'Play'; };
  const stop = () => { clearTimeout(timer); timer = null; label(); };
  const tick = () => { timer = setTimeout(() => { timer = null; if (!root.isConnected) return; go(i + 1); if (i < last) tick(); label(); }, 700 + spec.steps[i][0].length * 34); };
  const start = () => { if (i === last) go(0); tick(); label(); };
  const back = button('Back', () => { stop(); go(i - 1); }), play = button('Play', () => (timer ? stop() : start())), next = button('Next', () => { stop(); go(i + 1); });
  function go(n) {
    i = Math.max(0, Math.min(last, n));
    const pic = pics[i];
    for (const [k, g] of shapes) if (!(k in pic)) { shapes.delete(k); g.style.opacity = 0; setTimeout(() => g.remove(), still ? 0 : 350); }
    for (const [k, s] of Object.entries(pic)) {
      let g = shapes.get(k);
      if (!g) { g = el('g'); shapes.set(k, g); (s.t === 'line' || s.c === 'area') ? svg.prepend(g) : svg.append(g); if (!still) g.animate([{ opacity: 0 }, {}], 350); }
      draw(g, s);
    }
    [...notes.children].forEach((p, k) => { p.className = k === i ? 'on' : ''; p.setAttribute('aria-hidden', String(k !== i)); });
    count.textContent = `Step ${i + 1} of ${last + 1}`;
    label();
  }
  const root = html('section', 'scene', html('p', 'sc-title', spec.title), svg, notes, html('div', 'sc-ctl', back, play, next, count));
  root.setAttribute('aria-label', `Animated picture: ${spec.title}`);
  go(0);
  if (!still) { const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); if (!timer && i === 0) start(); } }, { threshold: .6 }); io.observe(root); }
  return root;
}
