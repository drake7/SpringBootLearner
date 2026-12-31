// Renders the standard lesson anatomy around a topic's demo.
// A topic module exports `lesson` (data + demo function) and `mount(root, ctx)`
// which simply calls renderLesson(root, lesson, ctx).
import { h, nextId } from './dom.js';
import { codeBlock, renderQuiz, renderPredict } from '../quiz.js';
import { renderReview } from '../game.js';
import { scene } from './scene.js';
import { SCENES } from '../scenes.js';
import { findLesson } from '../lessons.js';

// `related` holds lesson ids or { href, title }. Lessons that are not on this site yet are left out.
export const relatedLinks = (list = []) => list.map((r) => {
  if (typeof r !== 'string') return r;
  const l = findLesson(r);
  return l?.ready ? { href: `/l/${l.id}`, title: l.title } : null;
}).filter(Boolean);

function section(id, title, ...body) {
  return h('section', { class: 'ls', id, 'aria-labelledby': `${id}-h` },
    h('h2', { id: `${id}-h` }, title), ...body);
}

function tabs(items) {
  const listId = nextId('tabs');
  const btns = [], panels = [];
  items.forEach((it, i) => {
    const tid = `${listId}-t${i}`, pid = `${listId}-p${i}`;
    btns.push(h('button', { role: 'tab', id: tid, 'aria-controls': pid, 'aria-selected': i === 0 ? 'true' : 'false', tabindex: i === 0 ? '0' : '-1', class: 'tab', type: 'button' }, it.label));
    const body = it.bad
      ? h('div', { class: 'compare' },
          h('div', { class: 'cmp bad' }, h('div', { class: 'cmp-h' }, '✗ ', it.bad.title || 'Broken'), codeBlock(it.bad.code, it.lang || 'java', it.bad.title)),
          h('div', { class: 'cmp good' }, h('div', { class: 'cmp-h' }, '✓ ', it.good.title || 'Fixed'), codeBlock(it.good.code, it.lang || 'java', it.good.title)))
      : codeBlock(it.code, it.lang || 'java', it.label);
    panels.push(h('div', { role: 'tabpanel', id: pid, 'aria-labelledby': tid, hidden: i !== 0, class: 'tabpanel' },
      it.note ? h('p', { class: 'note' }, it.note) : null, body));
  });
  const select = (i, focus) => {
    btns.forEach((b, j) => { b.setAttribute('aria-selected', String(i === j)); b.tabIndex = i === j ? 0 : -1; panels[j].hidden = i !== j; });
    if (focus) btns[i].focus();
  };
  btns.forEach((b, i) => {
    b.addEventListener('click', () => select(i));
    b.addEventListener('keydown', (e) => {
      const n = btns.length;
      if (e.key === 'ArrowRight') { e.preventDefault(); select((i + 1) % n, true); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); select((i - 1 + n) % n, true); }
      if (e.key === 'Home') { e.preventDefault(); select(0, true); }
      if (e.key === 'End') { e.preventDefault(); select(n - 1, true); }
    });
  });
  return h('div', { class: 'tabs' }, h('div', { role: 'tablist', 'aria-label': 'Code examples', class: 'tablist' }, btns), panels);
}

// Prerequisite primer: a definition, how it works, key terms, a minimal example, and official links for more depth.
function basics(b, moreTitle) {
  return h('div', { class: 'basics' },
    b.what.map((p) => h('p', null, p)),
    b.how?.length ? [h('h3', null, 'How it works'), h('ol', { class: 'how' }, b.how.map((x) => h('li', null, x)))] : null,
    b.terms?.length ? [h('h3', null, 'Key terms'), h('dl', { class: 'terms' }, b.terms.map(([t, d]) => h('div', null, h('dt', null, t), h('dd', null, d))))] : null,
    b.example ? [h('h3', null, b.example.title || 'Smallest example'), codeBlock(b.example.code, b.example.lang || 'java', b.example.title || 'Smallest example')] : null,
    b.readMore?.length ? h('aside', { class: 'readmore', 'aria-label': 'Read more' },
      h('h3', null, moreTitle),
      h('ul', null, b.readMore.map((r) => h('li', null, h('a', { href: r.url, target: '_blank', rel: 'noopener noreferrer' }, r.title, h('span', { class: 'sr' }, ' (opens in a new tab)')), r.note ? h('span', { class: 'rm-note' }, ` · ${r.note}`) : null)))) : null);
}

export function renderLesson(root, lesson, ctx) {
  const meta = ctx.lesson;
  const cleanups = [];
  const codeTitle = lesson.codeTitle || 'Code';
  const related = relatedLinks(lesson.related);
  const nav = [...(lesson.basics ? [['basics', 'Basics']] : []), ...(SCENES[meta.id] ? [['see', 'See it move']] : []), ['say', 'Say it'], ['demo', 'Demo'], ['code', codeTitle], ['wrong', 'Gotchas'], ['follow', 'Follow-ups']];
  if (lesson.predict?.length) nav.push(['predict', 'Predict']);
  nav.push(['assess', meta.kind === 'review' ? 'Review' : 'Quiz']);

  const demoEl = h('div', { class: 'demo', dataset: { demo: meta.id } });
  const predictEl = h('div');
  const assessEl = h('div');
  const finish = h('div', { class: 'finish', role: 'status', 'aria-live': 'polite' });

  const page = h('article', { class: `lesson ${lesson.prefix || ''}` },
    h('header', { class: 'lhead' },
      h('p', { class: 'crumb' }, h('a', { href: `/c/${meta.chapter.id}` }, `${meta.chapter.n}. ${meta.chapter.title}`)),
      h('h1', { tabindex: '-1' }, meta.title),
      h('p', { class: 'chips' },
        h('span', { class: 'chip' }, meta.kind === 'review' ? 'Scored review' : 'Quiz'),
        lesson.predict?.length ? h('span', { class: 'chip' }, 'Predict the output') : null,
        (lesson.versions || []).map((v) => h('span', { class: 'chip ver' }, v))),
      h('nav', { class: 'jump', 'aria-label': 'Lesson sections' }, nav.map(([id, t]) => h('a', { href: `#${id}` }, t)))),
    lesson.basics ? section('basics', 'Basics first', basics(lesson.basics, lesson.codeTitle ? 'Read more' : 'Read more (official docs)')) : null,
    SCENES[meta.id] ? section('see', 'See it move', scene(SCENES[meta.id])) : null,
    section('say', 'Say it first', h('blockquote', { class: 'sayit' }, lesson.sayIt)),
    section('demo', lesson.demoTitle || 'Interactive demo', lesson.demoIntro ? h('p', null, lesson.demoIntro) : null, demoEl),
    section('code', codeTitle, tabs(lesson.code)),
    section('wrong', 'Things candidates get wrong', h('ol', { class: 'wrong' },
      lesson.misconceptions.map((m) => h('li', null, h('p', { class: 'myth' }, h('span', { class: 'sr' }, 'Myth: '), '✗ ', m.wrong), h('p', { class: 'fact' }, h('span', { class: 'sr' }, 'Correction: '), '✓ ', m.right))))),
    section('follow', 'Follow-up questions', h('div', { class: 'follow' },
      lesson.followUps.map((f) => h('details', null, h('summary', null, f.q), h('div', { class: 'ans' }, f.a))))),
    related.length ? section('related', 'Related lessons', h('ul', { class: 'related' }, related.map((r) => h('li', null, h('a', { href: r.href }, r.title))))) : null,
    lesson.predict?.length ? section('predict', 'Predict the output', h('p', { class: 'note' }, 'Exactly what the JVM prints, line by line.'), predictEl) : null,
    section('assess', meta.kind === 'review' ? 'Scored review' : 'Quiz', assessEl, finish),
  );
  root.append(page);

  const stop = lesson.demo(demoEl, ctx);
  if (typeof stop === 'function') cleanups.push(stop);

  if (lesson.predict?.length) {
    renderPredict(predictEl, lesson.predict, { onDone: (r) => ctx.recordPredict(r) });
  }
  const onDone = (r) => {
    const res = ctx.complete(r);
    finish.replaceChildren(
      h('p', null, h('strong', null, `Lesson complete: ${Math.round(res.pct * 100)}%. `), res.earned ? `+${res.earned} XP.` : 'No new XP (beat your best score to earn more).'),
      res.badges.length ? h('p', null, 'Badge unlocked: ', res.badges.join(', ')) : null);
    finish.dataset.complete = 'true';
  };
  if (meta.kind === 'review') renderReview(assessEl, lesson.review, { onDone });
  else renderQuiz(assessEl, lesson.quiz, { onDone });

  return () => cleanups.forEach((fn) => fn());
}
