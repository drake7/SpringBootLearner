// Multiple-choice engine, used for `quiz` assessments and "Predict the output" blocks.
// question: { q, code?, lang?, options: [string], answer: index, explain }
import { h, nextId } from './lib/dom.js';
import { highlight } from './lib/highlight.js';

export function codeBlock(code, lang = 'java', label) {
  const pre = h('pre', { class: 'code', tabindex: '0', 'aria-label': label || `${lang} code` });
  const c = h('code', { class: `lang-${lang}` });
  c.innerHTML = highlight(code, lang);
  pre.append(c);
  return pre;
}

function questionCard(item, index, total, onAnswered, { monoOptions = false } = {}) {
  const name = nextId('q');
  const legendId = nextId('lg');
  const feedback = h('div', { class: 'fb', role: 'status', 'aria-live': 'polite' });
  const opts = item.options.map((text, i) => {
    const id = `${name}-${i}`;
    return h('div', { class: 'opt' },
      h('input', { type: 'radio', name, id, value: String(i) }),
      h('label', { for: id, class: monoOptions ? 'mono' : null }, text));
  });
  const submit = h('button', { type: 'submit', class: 'btn primary' }, 'Check answer');
  const form = h('form', { class: 'qcard', 'aria-labelledby': legendId },
    h('fieldset', null,
      h('legend', { id: legendId }, h('span', { class: 'qnum' }, `Q${index + 1}/${total}`), ' ', item.q),
      item.code ? codeBlock(item.code, item.lang || 'java') : null,
      h('div', { class: 'opts' }, opts)),
    submit, feedback);

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const chosen = form.querySelector('input:checked');
    if (!chosen) { feedback.textContent = 'Pick an option first.'; return; }
    const pick = Number(chosen.value);
    const ok = pick === item.answer;
    form.querySelectorAll('input').forEach((inp) => { inp.disabled = true; });
    opts.forEach((o, i) => {
      if (i === item.answer) o.classList.add('is-right');
      else if (i === pick) o.classList.add('is-wrong');
      const tag = i === item.answer ? '✓ correct answer' : i === pick ? '✗ your answer' : '';
      if (tag) o.append(h('span', { class: 'tag' }, tag));
    });
    submit.disabled = true;
    feedback.className = `fb ${ok ? 'ok' : 'bad'}`;
    feedback.replaceChildren(h('strong', null, ok ? '✓ Correct. ' : '✗ Not quite. '), item.explain);
    onAnswered(ok);
  });
  return form;
}

// Renders a set of questions; calls onDone({score, max}) once all are answered.
export function renderQuiz(root, questions, { onDone, title, monoOptions } = {}) {
  let answered = 0, score = 0;
  const summary = h('div', { class: 'quiz-summary', role: 'status', 'aria-live': 'polite' });
  const wrap = h('div', { class: 'quiz', dataset: { engine: 'quiz' } },
    title ? h('h3', null, title) : null,
    questions.map((q, i) => questionCard(q, i, questions.length, (ok) => {
      answered++; if (ok) score++;
      if (answered === questions.length) {
        summary.replaceChildren(h('strong', null, `Score: ${score}/${questions.length}`));
        summary.dataset.score = String(score);
        onDone && onDone({ score, max: questions.length });
      }
    }, { monoOptions })),
    summary);
  root.append(wrap);
  return wrap;
}

export function renderPredict(root, items, opts = {}) {
  return renderQuiz(root, items, { ...opts, monoOptions: true });
}
