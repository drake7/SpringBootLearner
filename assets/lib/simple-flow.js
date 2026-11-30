// Scripted flow-diagram demo for lessons whose outcomes are fixed by the scenario (no simulation model).
// simpleFlow(root, scenarios, label): each scenario is
//   { id, label, intro, nodes, steps, outcome: { text, ok, facts?: [[label, value, cls?]] }, code?, lang? }
// The panel shows the outcome on the last step (dd[data-outcome] for the smoke test), and the code sits in a
// "Java for this scenario" disclosure under the diagram.
import { h } from './dom.js';
import { renderFlow } from './flow.js';
import { codeBlock } from '../quiz.js';

export function simpleFlow(root, scenarios, label) {
  return renderFlow(root, {
    label,
    scenarios: scenarios.map((s) => ({
      ...s,
      panel: (i) => {
        const done = i === s.steps.length - 1;
        if (!done) return h('p', { class: 'note sf-wait' }, i < 0 ? 'Result appears at the last step.' : 'Running…');
        const o = s.outcome;
        return h('dl', { class: 'tx-facts' },
          h('div', null, h('dt', null, o.label || 'Result'), h('dd', { class: o.ok ? 'ok' : 'bad', dataset: { outcome: o.text } }, o.ok ? '✓ ' : '✗ ', o.text)),
          (o.facts || []).map(([k, v, cls]) => h('div', null, h('dt', null, k), h('dd', { class: cls || '' }, v))));
      },
      extra: s.code ? () => h('details', { class: 'tx-codebox' }, h('summary', null, s.codeTitle || 'Java for this scenario'), codeBlock(s.code, s.lang || 'java', s.codeTitle || 'Java for this scenario')) : undefined,
    })),
  });
}
