// Scored review engine. Each scenario is worth 100 points: diagnosis + fix.
// Options carry points so "right idea, wrong detail" earns partial credit.
// scenario: { title, brief, evidence: [{label, code, lang}], diagnosis: {prompt, options:[{text, points, why}]},
//             fix: {prompt, options:[...]}, explain }
import { h, nextId } from './lib/dom.js';
import { codeBlock } from './quiz.js';
import { rng } from './lib/prng.js';

// Options are shown in a stable shuffled order (seeded by the prompt), so authors can list the best answer
// first without it always appearing first. Values keep the original index.
function choiceGroup(step, label, seed) {
  const name = nextId('rv');
  const legendId = nextId('lg');
  const items = step.options.map((o, i) => {
    const id = `${name}-${i}`;
    return h('div', { class: 'opt' },
      h('input', { type: 'radio', name, id, value: String(i) }),
      h('label', { for: id }, o.text));
  });
  const fs = h('fieldset', { 'aria-labelledby': legendId },
    h('legend', { id: legendId }, h('span', { class: 'qnum' }, label), ' ', step.prompt),
    h('div', { class: 'opts' }, rng(`${seed}|${step.prompt}`).shuffle(items.map((_, i) => i)).map((i) => items[i])));
  return { fs, items, name };
}

function scenarioCard(sc, index, total, onScored) {
  const max = Math.max(...sc.diagnosis.options.map((o) => o.points)) + Math.max(...sc.fix.options.map((o) => o.points));
  const dx = choiceGroup(sc.diagnosis, 'Diagnosis', sc.title);
  const fx = choiceGroup(sc.fix, 'Fix', sc.title);
  const out = h('div', { class: 'fb', role: 'status', 'aria-live': 'polite' });
  const submit = h('button', { type: 'submit', class: 'btn primary' }, 'Submit diagnosis and fix');
  const form = h('form', { class: 'rcard' },
    h('h4', null, h('span', { class: 'qnum' }, `Scenario ${index + 1}/${total}`), ' ', sc.title),
    h('p', null, sc.brief),
    (sc.evidence || []).map((ev) => h('div', { class: 'evidence' }, h('div', { class: 'ev-label' }, ev.label), codeBlock(ev.code, ev.lang || 'java', ev.label))),
    dx.fs, fx.fs, submit, out);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const d = form.querySelector(`input[name="${dx.name}"]:checked`);
    const f = form.querySelector(`input[name="${fx.name}"]:checked`);
    if (!d || !f) { out.textContent = 'Pick both a diagnosis and a fix.'; return; }
    const dPick = sc.diagnosis.options[Number(d.value)];
    const fPick = sc.fix.options[Number(f.value)];
    const pts = dPick.points + fPick.points;
    form.querySelectorAll('input').forEach((i) => { i.disabled = true; });
    for (const [grp, step] of [[dx, sc.diagnosis], [fx, sc.fix]]) {
      const best = Math.max(...step.options.map((o) => o.points));
      grp.items.forEach((el, i) => {
        const o = step.options[i];
        el.classList.add(o.points === best ? 'is-right' : o.points > 0 ? 'is-partial' : 'is-wrong');
        el.append(h('span', { class: 'tag' }, `${o.points} pts${o.points === best ? ' · best' : ''}`), h('p', { class: 'why' }, o.why));
      });
    }
    submit.disabled = true;
    out.className = `fb ${pts === max ? 'ok' : pts > 0 ? 'mid' : 'bad'}`;
    out.replaceChildren(h('p', null, h('strong', { class: 'pts' }, `${pts}/${max} points.`)), h('p', null, sc.explain));
    out.dataset.points = String(pts);
    onScored(pts, max);
  });
  return form;
}

export function renderReview(root, scenarios, { onDone } = {}) {
  let done = 0, total = 0, maxTotal = 0;
  const summary = h('div', { class: 'quiz-summary', role: 'status', 'aria-live': 'polite' });
  const wrap = h('div', { class: 'review', dataset: { engine: 'review' } },
    scenarios.map((s, i) => scenarioCard(s, i, scenarios.length, (pts, max) => {
      done++; total += pts; maxTotal += max;
      if (done === scenarios.length) {
        summary.replaceChildren(h('strong', null, `Total: ${total}/${maxTotal} points`));
        summary.dataset.score = String(total);
        onDone && onDone({ score: total, max: maxTotal });
      }
    })),
    summary);
  root.append(wrap);
  return wrap;
}
