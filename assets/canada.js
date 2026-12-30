// /canada: the company guide. All facts and links live in canada-data.js.
import { h } from './lib/dom.js';
import { findLesson } from './lessons.js';
import { GROUPS, INTRO, PREP, CHECKED, NO_PROCESS, RTR_NOTE, INTRO_SOURCES } from './canada-data.js';

const ext = (title, url) => h('a', { href: url, target: '_blank', rel: 'noopener noreferrer' }, title, h('span', { class: 'sr' }, ' (opens in a new tab)'));
const lessons = (ids) => ids.map(findLesson).filter((l) => l?.ready);
const row = (label, ...body) => h('div', null, h('dt', null, label), h('dd', null, ...body));
const sources = (list) => h('span', { class: 'co-src' }, list.map(([t, u]) => ext(t, u)));

function company(c) {
  return h('details', { class: 'co', dataset: { java: c.java ? 'yes' : 'no' } },
    h('summary', null,
      h('span', { class: 'co-name' }, c.name),
      h('span', { class: 'co-where' }, c.where),
      h('span', { class: 'chips' },
        c.java ? h('span', { class: 'chip' }, 'Java') : null,
        c.stated ? h('span', { class: 'chip ver' }, 'Process from the company') : c.reported ? h('span', { class: 'chip ver' }, 'Process from candidates') : null)),
    h('dl', null,
      c.post ? row('Job post', c.post) : null,
      c.titleOnly ? row('Listing seen, details not read', c.titleOnly) : null,
      c.rtr ? row('Payments', RTR_NOTE) : null,
      c.stated ? row('The company says', c.stated) : null,
      c.links?.length ? row('Sources', sources(c.links)) : null,
      c.reported ? row('Candidates and prep sites say', c.reported, ' ', sources(c.rlinks)) : null,
      !c.stated && !c.reported ? row('Interview', NO_PROCESS) : null,
      row('Prepare', h('ul', { class: 'co-prep' }, c.prep.map((k) => h('li', null, `${PREP[k][0]}: `,
        lessons(PREP[k][1]).map((l, i) => [i ? ', ' : null, h('a', { href: `/l/${l.id}` }, l.title)])))))));
}

export function canadaPage() {
  const count = h('p', { class: 'meta', role: 'status', 'aria-live': 'polite' });
  const groups = GROUPS.map((g) => h('section', { class: 'co-group', id: g.id, 'aria-labelledby': `${g.id}-h` },
    h('h2', { id: `${g.id}-h` }, g.title), h('p', null, g.blurb), g.list.map(company)));
  const all = groups.flatMap((g) => [...g.querySelectorAll('.co')]);
  const box = h('input', { type: 'checkbox', id: 'co-java', onchange: () => update() });
  function update() {
    for (const el of all) el.hidden = box.checked && el.dataset.java !== 'yes';
    count.textContent = `${all.filter((el) => !el.hidden).length} employers shown. Tap one to open it.`;
  }
  update();
  return h('div', { class: 'canada' },
    h('p', { class: 'crumb' }, h('a', { href: '/java' }, 'All chapters')),
    h('h1', { tabindex: '-1' }, INTRO.title),
    h('p', null, INTRO.lead),
    h('p', { class: 'meta' }, `Checked ${CHECKED}. Job posts close quickly, so confirm before you apply.`),
    h('section', { class: 'ls' }, h('h2', null, 'What to study, in order'),
      h('ol', { class: 'co-order' }, INTRO.order.map(([t, d, ids]) => h('li', null, h('strong', null, t), `. ${d}`,
        ids.length ? h('ul', null, lessons(ids).map((l) => h('li', null, h('a', { href: `/l/${l.id}` }, l.title)))) : null)))),
    h('section', { class: 'ls' }, h('h2', null, 'Good to know'),
      h('ul', { class: 'co-facts' }, INTRO.facts.map(([t, d, u, src]) => h('li', null, h('strong', null, `${t}. `), d, ' ', ext(src, u))))),
    h('details', { class: 'ls co-how' }, h('summary', null, 'How we chose the 50'), INTRO.how.map((p) => h('p', null, p)),
      h('p', null, INTRO_SOURCES.flatMap(([t, u], i) => [i ? ' · ' : null, ext(t, u)]))),
    h('nav', { class: 'jump', 'aria-label': 'Employer groups' }, GROUPS.map((g) => h('a', { href: `#${g.id}` }, `${g.title} (${g.list.length})`))),
    h('p', null, h('label', { class: 'co-filter', for: 'co-java' }, box, ' Only where we saw a Java role')),
    count, groups);
}
