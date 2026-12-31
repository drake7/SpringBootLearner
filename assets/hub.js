// The shared home page and the "Back up or move progress" page.
import { h } from './lib/dom.js';
import { allLessons, findChapter } from './lessons.js';
import { getProgress } from './lib/store.js';
import { COURSES, readCourse, makeBackup, parseBackup, applyBackup } from './lib/backup.js';

const lessonsDone = (list) => {
  const ready = list.filter((l) => l.ready);
  return `${ready.filter((l) => getProgress().lessons[l.id]?.done).length} of ${ready.length} lessons done`;
};
const OWN_BOOK = ['ai', 'system-design'];      // chapters with a book of their own on the shelf

export const HUB = [
  { href: '/java', title: 'Java and Spring', blurb: 'Java 25, Spring Boot 4, distributed systems, fintech and staff skills, with diagrams, traps and scored checks.', status: () => lessonsDone(allLessons().filter((l) => !OWN_BOOK.includes(l.chapter.id))) },
  { href: '/c/system-design', title: 'System design', blurb: 'Eight building blocks and seven case studies, from the first question to what breaks.', status: () => lessonsDone(findChapter('system-design').lessons) },
  { href: '/c/ai', title: 'AI engineering with Claude', blurb: 'Build AI features you can trust in Java: tools, retrieval, tests, cost, security and fintech cases.', status: () => lessonsDone(findChapter('ai').lessons) },
  { href: '/dsa', title: 'DSA Daily', blurb: 'A 12-week coding interview course, about an hour a day. Runs Python here.', status() {
    const d = readCourse('dsa-daily'), u = d?.users?.[d.now];
    return u ? `${Object.keys(u.days || {}).length} of 84 days done` : 'Not started';
  } },
  { href: '/fde', title: 'FDE Notes', blurb: 'Forward deployed engineering notes: Python, Linux, FastAPI, GraphQL, AWS and governance.', status() {
    const n = Object.values(readCourse('fde-notes-progress') || {}).filter((v) => v === 'done').length;
    return n ? `${n} ${n === 1 ? 'topic' : 'topics'} known` : 'Not started';
  } },
];

// Line drawings for the covers: a decision tree, an array with a window, a request path, a model with tools, a deployed box.
const ART = {
  approach: '<path class="l" d="M80 22v18M80 40 40 66M80 40l40 26M40 78v14M120 78v14"/><circle class="f" cx="80" cy="16" r="7"/><circle class="l" cx="40" cy="72" r="7"/><circle class="l" cx="120" cy="72" r="7"/><rect class="l" x="30" y="92" width="20" height="14" rx="2"/><rect class="f" x="110" y="92" width="20" height="14" rx="2"/>',
  dsa: '<path class="l" d="M12 46h136v30H12zM39 46v30M93 46v30M121 46v30"/><rect class="f" x="39" y="46" width="54" height="30"/><path class="l" d="M39 34v-8h54v8M52 98V86l-5 6M52 86l5 6M80 98V86l-5 6M80 86l5 6"/>',
  java: '<rect class="l" x="10" y="48" width="34" height="26" rx="3"/><rect class="l" x="63" y="48" width="34" height="26" rx="3"/><rect class="f" x="116" y="48" width="34" height="26" rx="3"/><path class="l" d="M44 61h19M97 61h19M80 48V26H27v22"/>',
  ai: '<circle class="f" cx="80" cy="60" r="16"/><path class="l" d="M80 44V26M80 76v18M64 60H40M96 60h24"/><rect class="l" x="70" y="12" width="20" height="14" rx="2"/><rect class="l" x="70" y="94" width="20" height="14" rx="2"/><rect class="l" x="20" y="53" width="20" height="14" rx="2"/><rect class="l" x="120" y="53" width="20" height="14" rx="2"/>',
  design: '<rect class="l" x="62" y="10" width="36" height="20" rx="3"/><path class="l" d="M80 30v14M80 44H30v12M80 44v12M80 44h50v12M30 78v12h100V78M80 78v12"/><rect class="l" x="14" y="56" width="32" height="22" rx="3"/><rect class="f" x="64" y="56" width="32" height="22" rx="3"/><rect class="l" x="114" y="56" width="32" height="22" rx="3"/><ellipse class="l" cx="80" cy="99" rx="24" ry="8"/>',
  fde: '<path class="l" d="M14 98V54l36-22 36 22v44zM86 98h60V70H86"/><rect class="f" x="40" y="70" width="20" height="28"/><path class="l" d="M102 84h28"/>',
};
const cover = (art) => { const t = document.createElement('template'); t.innerHTML = `<svg viewBox="0 0 160 116" aria-hidden="true">${art}</svg>`; return t.content.firstChild; };
const LOOK = { '/java': ['java', '#9a3f08'], '/c/system-design': ['design', '#2f651d'], '/c/ai': ['ai', '#5b3aa6'], '/dsa': ['dsa', '#a8242a'], '/fde': ['fde', '#0b6363'] };

// The hero's live card: read a short problem and name the pattern.
const TRY = [
  { q: 'Find the shortest run of neighbours that adds up to at least 7.', cells: [2, 1, 5, 2, 3], play: [[0], [0, 1], [0, 1, 2], [1, 2], [1, 2, 3], [2, 3]], hot: [2, 3], a: 'Sliding window', o: ['Heap', 'Sliding window', 'Binary search', 'Backtracking'], why: "It's a run of neighbours, and dropping a number always lowers the sum. 5 + 2 does it." },
  { q: 'This list is sorted. Find two values that add up to 11.', cells: [1, 3, 4, 7, 9], play: [[0, 4], [1, 4], [1, 3], [2, 3]], hot: [2, 3], a: 'Two pointers', o: ['Two pointers', 'Stack', 'DP', 'Heap'], why: "It's sorted, so each comparison rules one end out. 4 + 7 is the pair." },
  { q: 'For each day, find how long until a busier one.', cells: [5, 3, 4, 8], play: [[0], [1], [2, 1], [3, 2], [3, 0]], hot: [3], a: 'Stack', o: ['Binary search', 'Hashing', 'Stack', 'Two pointers'], why: 'Days wait on a stack until a bigger one arrives. 8 answers 4, then 5.' },
  { q: 'Every build after the first broken one is broken too. Find the first.', cells: ['ok', 'ok', 'ok', 'bad', 'bad'], play: [[2], [4], [3]], hot: [3], a: 'Binary search', o: ['Sliding window', 'Hashing', 'Backtracking', 'Binary search'], why: 'No, no, no, yes, yes. Each check rules out half.' },
];
// Moves through the cells the way the pattern does, then marks the answer.
function watch(cells, t) {
  const mark = (on, c) => [...cells.children].forEach((e, i) => { e.className = on.includes(i) ? c : ''; });
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return mark(t.hot, 'hot');
  t.play.forEach((on, n) => setTimeout(() => mark(on, 'look'), n * 420));
  setTimeout(() => mark(t.hot, 'hot'), t.play.length * 420);
}
function tryCard() {
  let n = 0;
  const box = h('section', { class: 'try', 'aria-label': 'Name the pattern' });
  const draw = (focus) => {
    const t = TRY[n], say = h('p', { class: 'try-say', role: 'status' });
    const cells = h('div', { class: 'cells', 'aria-hidden': 'true' }, t.cells.map((c) => h('span', null, c)));
    const foot = h('p', { class: 'try-foot' }, 'Read the clue, then choose.');
    const opts = h('div', { class: 'try-o' }, t.o.map((o) => h('button', { type: 'button', class: 'key', onclick: (e) => {
      if (opts.dataset.done) return;
      opts.dataset.done = '1';
      const ok = o === t.a;
      if (!ok) e.currentTarget.classList.add('wrong');
      [...opts.children].forEach((b) => { if (b.textContent === t.a) b.classList.add('right'); });
      watch(cells, t);
      say.textContent = `${ok ? 'Yes.' : `Not this time. It's ${t.a.toLowerCase()}.`} ${t.why}`;
      foot.replaceChildren(h('button', { type: 'button', class: 'key', onclick: () => { n = (n + 1) % TRY.length; draw(true); } }, 'Another one'), h('a', { href: '/dsa#/approach/drill' }, 'Take all 12'));
    } }, o)));
    const q = h('h2', { tabindex: '-1' }, t.q);
    box.replaceChildren(h('p', { class: 'try-k' }, 'Which pattern would you try first?'), q, cells, opts, say, foot);
    if (focus) q.focus({ preventScroll: true });
  };
  draw();
  return box;
}

export function hubPage() {
  const book = (href, title, blurb, status, art, color) => h('li', null,
    h('div', { class: 'cover', style: `--bk:${color}` }, cover(ART[art]), h('h3', null, h('a', { href }, title))),
    h('p', null, blurb), h('p', { class: 'meta' }, status));
  return h('div', { class: 'hubpage' },
    h('div', { class: 'hx' }, h('div', { class: 'hx-in' },
      h('div', { class: 'hx-copy' },
        h('h1', { tabindex: '-1' }, 'Read the problem. Pick the pattern. Write the code.'),
        h('p', null, 'Coding, Java and Spring, system design, AI engineering and forward deployed work, in one place. Your progress stays in this browser.'),
        h('p', { class: 'quick' },
          h('a', { class: 'key', href: '/dsa#/approach' }, 'How to approach a problem'),
          h('a', { class: 'key blue', href: '/dsa' }, "Today's DSA hour"))),
      tryCard())),
    h('div', { class: 'shelf' },
      h('h2', null, 'Pick up a course'),
      h('ul', { class: 'hub' },
        book('/dsa#/approach', 'How to approach a problem', 'Seven steps, a pattern finder, and five problems thought through.', 'Start here', 'approach', '#121826'),
        ['/dsa', '/java', '/c/system-design', '/c/ai', '/fde'].map((href) => { const c = HUB.find((x) => x.href === href); return book(c.href, c.title, c.blurb, c.status(), ...LOOK[href]); })),
      h('p', null, h('a', { href: '/backup' }, 'Back up or move your progress'))));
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
