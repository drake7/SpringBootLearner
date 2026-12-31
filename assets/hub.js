// The shared home page and the "Back up or move progress" page.
import { h } from './lib/dom.js';
import { allLessons, findChapter } from './lessons.js';
import { getProgress } from './lib/store.js';
import { COURSES, readCourse, makeBackup, parseBackup, applyBackup } from './lib/backup.js';

export const HUB = [
  { href: '/java', title: 'Java and Spring', blurb: 'Java 25 and Spring Boot 4 lessons with flow diagrams, traps and scored checks.', status() {
    const ready = allLessons().filter((l) => l.ready && l.chapter.id !== 'ai'), done = ready.filter((l) => getProgress().lessons[l.id]?.done).length;
    return `${done} of ${ready.length} lessons done`;
  } },
  { href: '/c/ai', title: 'AI engineering with Claude', blurb: 'Build AI features you can trust in Java: tools, retrieval, tests, cost, security and fintech cases.', status() {
    const ready = findChapter('ai').lessons.filter((l) => l.ready), done = ready.filter((l) => getProgress().lessons[l.id]?.done).length;
    return `${done} of ${ready.length} lessons done`;
  } },
  { href: '/dsa', title: 'DSA Daily', blurb: 'A 12-week coding interview course, about an hour a day. Runs Python here.', status() {
    const d = readCourse('dsa-daily'), u = d?.users?.[d.now];
    return u ? `${Object.keys(u.days || {}).length} of 84 days done` : 'Not started';
  } },
  { href: '/fde', title: 'FDE Notes', blurb: 'Forward deployed engineering notes: Python, Linux, FastAPI, GraphQL, AWS and governance.', status() {
    const n = Object.values(readCourse('fde-notes-progress') || {}).filter((v) => v === 'done').length;
    return n ? `${n} ${n === 1 ? 'topic' : 'topics'} known` : 'Not started';
  } },
];

export function hubPage() {
  return h('div', { class: 'home' },
    h('h1', { tabindex: '-1' }, 'Interview prep'),
    h('p', null, 'Four courses in one place. Pick one to carry on.'),
    h('p', { class: 'quick' },
      h('a', { class: 'btn primary', href: '/dsa#/approach' }, 'How to approach a problem'),
      h('a', { class: 'btn', href: '/dsa#/approach/finder' }, 'Find the pattern'),
      h('a', { class: 'btn', href: '/dsa' }, "Today's DSA hour")),
    h('ul', { class: 'grid hub' }, HUB.map((c) => h('li', { class: 'card' },
      h('h2', null, h('a', { href: c.href, class: 'card-link' }, c.title)),
      h('p', null, c.blurb),
      h('p', { class: 'meta' }, c.status())))),
    h('p', null, h('a', { href: '/backup' }, 'Back up or move your progress')));
}

export function backupPage() {
  const out = h('div', { role: 'status', 'aria-live': 'polite' });
  const text = h('textarea', { id: 'bk-text', class: 'bk-text', rows: '5', spellcheck: 'false' });
  const review = h('div');
  const have = COURSES.map((c) => ({ c, v: readCourse(c.key) })).filter((x) => x.v);

  const check = () => {
    out.textContent = '';
    let items;
    try { items = parseBackup(text.value); } catch (e) { review.replaceChildren(); out.textContent = e.message; return; }
    review.replaceChildren(
      h('p', null, 'This backup has:'),
      h('ul', null, items.map((i) => h('li', null, `${i.name}: ${i.summary}`, readCourse(i.key) ? '. This replaces the progress saved here.' : ''))),
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        try { applyBackup(items); } catch { out.textContent = "This browser couldn't save it. Private browsing or full storage can cause this."; return; }
        location.assign('/'); // full load, so every page reads the new progress
      } }, 'Import this progress'));
  };
  const file = h('input', { type: 'file', id: 'bk-file', accept: '.json,application/json', onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    text.value = await f.text(); check();
  } });

  return h('div', null,
    h('p', { class: 'crumb' }, h('a', { href: '/' }, 'All courses')),
    h('h1', { tabindex: '-1' }, 'Back up or move your progress'),
    h('p', null, 'Progress is saved only in this browser, for this web address. Use a backup to move it to another browser or phone.'),
    h('section', { class: 'ls' },
      h('h2', null, 'Export'),
      have.length
        ? [h('ul', null, have.map(({ c, v }) => h('li', null, `${c.name}: ${c.say(v)}`))),
          h('p', { class: 'bk-row' },
            h('button', { class: 'btn', type: 'button', onclick: () => {
              const url = URL.createObjectURL(new Blob([JSON.stringify(makeBackup())], { type: 'application/json' }));
              h('a', { href: url, download: 'interview-prep-progress.json' }).click();
              setTimeout(() => URL.revokeObjectURL(url), 10000);
            } }, 'Download backup'),
            h('button', { class: 'btn', type: 'button', onclick: async (e) => {
              const b = e.currentTarget;
              try { await navigator.clipboard.writeText(JSON.stringify(makeBackup())); b.textContent = 'Copied ✓'; } catch { b.textContent = "Couldn't copy. Use Download."; }
            } }, 'Copy backup'))]
        : h('p', null, 'There is no progress saved here yet.')),
    h('section', { class: 'ls' },
      h('h2', null, 'Import'),
      h('p', null, h('label', { for: 'bk-file' }, 'Choose a backup file'), file),
      h('p', null, h('label', { for: 'bk-text' }, 'Or paste the copied backup'), text),
      h('button', { class: 'btn', type: 'button', onclick: check }, 'Check backup'),
      out, review));
}
