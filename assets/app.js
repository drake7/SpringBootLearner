// Router and page shell. History-API routes; prerendered HTML exists for each route
// so a cold load gets real content, then this script re-renders it interactively.
import { CHAPTERS, SITE, XP, GLOBAL_BADGES, findLesson, findChapter, allLessons } from './lessons.js';
import { h, clear } from './lib/dom.js';
import { rng } from './lib/prng.js';
import { hubPage, backupPage } from './hub.js';
import { canadaPage } from './canada.js';
import { INTRO } from './canada-data.js';
import { getProgress, onProgress, recordResult, awardBadge, resetProgress } from './lib/store.js';

const main = document.getElementById('app');
let cleanup = null;

// ---------- header stats ----------
function renderStats(p = getProgress()) {
  const el = document.getElementById('stats');
  if (!el) return;
  const s = p.streak?.count || 0;
  el.replaceChildren(
    h('a', { href: '/progress', class: 'stat', 'aria-label': `${p.xp} XP, ${s}-day streak, ${Object.keys(p.badges).length} badges. Open progress.` },
      h('span', null, h('strong', null, p.xp), ' XP'),
      h('span', null, h('strong', null, s), '-day streak')));
}
onProgress(renderStats);

// ---------- helpers ----------
const lessonPct = (id) => {
  const L = getProgress().lessons[id];
  return L?.done ? Math.round((L.best.assessment || 0) * 100) : null;
};
function chapterStats(c) {
  const ready = c.lessons.filter((l) => l.ready);
  const done = ready.filter((l) => getProgress().lessons[l.id]?.done).length;
  return { ready: ready.length, total: c.lessons.length, done };
}
function bar(value, max, label) {
  return h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(max), 'aria-valuenow': String(value), 'aria-label': label },
    h('span', { style: `width:${max ? (100 * value) / max : 0}%` }));
}
function setTitle(t, desc) {
  document.title = t ? `${t} · ${SITE.name}` : 'Interview prep: Java, AI, DSA and FDE';
  const m = document.querySelector('meta[name="description"]');
  if (m && desc) m.setAttribute('content', desc);
}

// ---------- pages ----------
// One cloth colour per chapter, repeated in order.
const CLOTH = ['#1f3fb8', '#0b6363', '#9a3f08', '#2f651d', '#7d5200', '#5b3aa6', '#a8242a', '#121826', '#23489e', '#962858', '#5a4e1c', '#0e5a6e', '#7a2e6e'];
function javaHome() {
  setTitle('Java and Spring');
  return h('div', { class: 'home' },
    h('p', { class: 'crumb' }, h('a', { href: '/' }, 'All courses')),
    h('section', { class: 'hero' },
      h('h1', { tabindex: '-1' }, 'Interview-grade Java and Spring, learned by breaking things'),
      h('p', null, SITE.tagline, ' Every lesson has a live demo, the trap interviewers set, and a scored check.'),
      h('p', { class: 'chips' }, h('span', { class: 'chip ver' }, SITE.baseline)),
      h('p', null, h('a', { class: 'btn primary', href: '/l/data-transactional' }, 'Start with @Transactional'))),
    h('div', { class: 'card promo' },
      h('a', { href: '/canada', class: 'card-link' }, INTRO.title),
      h('p', null, INTRO.lead)),
    h('h2', null, 'Chapters'),
    h('ol', { class: 'chapters' }, CHAPTERS.map((c, i) => {
      const s = chapterStats(c);
      return h('li', { class: 'chap', style: `--c:${CLOTH[i % CLOTH.length]}` },
        h('a', { href: `/c/${c.id}`, class: 'card-link' }, h('span', { class: 'num' }, c.n), ' ', c.title),
        h('p', null, c.blurb),
        h('div', { class: 'chap-s' }, h('p', { class: 'meta' }, `${s.done} of ${s.total} done`), bar(s.done, s.total, `${c.title}: ${s.done} of ${s.total} lessons done`)));
    })));
}

function chapter(id) {
  const c = findChapter(id);
  if (!c) return notFound();
  setTitle(`${c.n}. ${c.title}`, c.blurb);
  const s = chapterStats(c);
  return h('div', { class: 'chapter' },
    h('p', { class: 'crumb' }, h('a', { href: '/java' }, 'All chapters')),
    h('h1', { tabindex: '-1' }, `${c.n}. ${c.title}`),
    h('p', null, c.blurb),
    ['fintech', 'staff'].includes(id) ? h('p', null, h('a', { href: '/canada' }, INTRO.title)) : null,
    bar(s.done, s.total, `${s.done} of ${s.total} lessons done`),
    h('ol', { class: 'lessons' }, c.lessons.map((l) => {
      const pct = lessonPct(l.id);
      return h('li', { class: `lrow${l.ready ? '' : ' soon'}` },
        l.ready ? h('a', { href: `/l/${l.id}` }, l.title) : h('span', null, l.title),
        h('span', { class: 'meta' },
          l.kind === 'review' ? 'Review' : 'Quiz',
          l.predict ? ' · Predict' : '',
          l.ready ? (pct == null ? ' · Not started' : ` · ✓ Done ${pct}%`) : ' · Coming soon'));
    })));
}

async function lesson(id, signal) {
  const meta = findLesson(id);
  if (!meta) return notFound();
  if (!meta.ready) {
    setTitle(meta.title);
    return h('div', null, h('p', { class: 'crumb' }, h('a', { href: `/c/${meta.chapter.id}` }, meta.chapter.title)),
      h('h1', { tabindex: '-1' }, meta.title), h('p', null, 'This lesson is being built. Check back soon.'));
  }
  const mod = await import(`./topics/${id}.js`);
  if (signal.aborted) return null;
  setTitle(meta.title, mod.lesson.description);
  const root = h('div');
  const ctx = {
    lesson: meta,
    rng: (salt = '') => rng(`${id}:${salt}`),
    recordPredict: (r) => recordResult(id, 'predict', { ...r, xp: XP.predict }),
    complete(r) {
      const res = recordResult(id, 'assessment', { ...r, xp: XP.assessment });
      const badges = [];
      if (awardBadge('first-lesson')) badges.push('First Commit');
      if (meta.badge && res.pct >= 0.8 && awardBadge(meta.badge.id)) badges.push(meta.badge.name);
      const st = res.progress.streak.count;
      if (st >= 3 && awardBadge('streak-3')) badges.push('Warm Cache');
      if (st >= 7 && awardBadge('streak-7')) badges.push('Hot Path');
      return { ...res, badges };
    },
  };
  cleanup = mod.mount(root, ctx);
  return root;
}

function progressPage() {
  setTitle('Your progress');
  const p = getProgress();
  const badges = [...GLOBAL_BADGES, ...allLessons().filter((l) => l.badge).map((l) => l.badge)];
  return h('div', { class: 'progress' },
    h('h1', { tabindex: '-1' }, 'Your progress'),
    h('p', null, `${p.xp} XP, ${p.streak?.count || 0}-day streak`),
    h('h2', null, 'Badges'),
    h('ul', { class: 'badges' }, badges.map((b) => h('li', { class: p.badges[b.id] ? 'got' : 'locked' },
      h('strong', null, b.name), h('span', null, p.badges[b.id] ? ` Earned ${p.badges[b.id]}` : ` Not yet. ${b.rule}`)))),
    h('h2', null, 'Chapters'),
    h('ul', { class: 'plist' }, CHAPTERS.map((c) => { const s = chapterStats(c); return h('li', null, `${c.n}. ${c.title}: ${s.done}/${s.total}`, bar(s.done, s.total, `${c.title} progress`)); })),
    h('p', null, h('button', { class: 'btn', type: 'button', onclick: (e) => {
      if (e.currentTarget.dataset.armed) { resetProgress(); navigate('/progress', { replace: true }); }
      else { e.currentTarget.dataset.armed = '1'; e.currentTarget.textContent = 'Click again to confirm reset'; }
    } }, 'Reset progress')),
    h('p', { class: 'note' }, 'Progress is stored only in this browser.'));
}

function notFound() {
  setTitle('Not found');
  return h('div', null, h('h1', { tabindex: '-1' }, 'Page not found'), h('p', null, h('a', { href: '/' }, 'Back to all courses')));
}

// ---------- router ----------
let current = null;
async function render(path, { focus = true } = {}) {
  if (cleanup) { try { cleanup(); } catch (e) { console.error(e); } cleanup = null; }
  if (current) current.abort();
  const ac = new AbortController(); current = ac;
  const clean = path.replace(/\/+$/, '') || '/';
  let m, view;
  if (clean === '/') { setTitle(null); view = hubPage(); }
  else if (clean === '/java') view = javaHome();
  else if (clean === '/canada') { setTitle(INTRO.title, INTRO.lead); view = canadaPage(); }
  else if (clean === '/backup') { setTitle('Back up or move your progress'); view = backupPage(); }
  else if ((m = clean.match(/^\/c\/([\w-]+)$/))) view = chapter(m[1]);
  else if ((m = clean.match(/^\/l\/([\w-]+)$/))) view = await lesson(m[1], ac.signal);
  else if (clean === '/progress') view = progressPage();
  else view = notFound();
  if (ac.signal.aborted || !view) return;
  clear(main).append(view);
  main.dataset.route = clean;
  const inAi = clean === '/c/ai' || (m && clean.startsWith('/l/') && findLesson(m[1])?.chapter.id === 'ai');
  const here = inAi ? 'ai' : /^\/(java$|canada$|c\/|l\/)/.test(clean) ? 'java' : '';
  document.querySelectorAll('.site [data-c]').forEach((a) => a.dataset.c === here ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  document.documentElement.dataset.ready = 'true';
  if (focus) {
    const hash = location.hash && document.getElementById(location.hash.slice(1));
    if (hash) hash.scrollIntoView(); else { window.scrollTo(0, 0); main.querySelector('h1')?.focus({ preventScroll: true }); }
  }
}

export function navigate(to, { replace = false } = {}) {
  if (replace) history.replaceState(null, '', to); else history.pushState(null, '', to);
  render(new URL(to, location.origin).pathname);
}

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin) return;
  if (/^\/(dsa|fde)(\/|$)/.test(url.pathname)) return; // separate apps: let the browser load them
  if (url.pathname === location.pathname && url.hash) return; // in-page anchor
  e.preventDefault();
  navigate(url.pathname + url.hash);
});
window.addEventListener('popstate', () => render(location.pathname, { focus: false }));

renderStats();
render(location.pathname, { focus: false });
