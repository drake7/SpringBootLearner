// AI engineering: evaluations, test sets, graders and release gates.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SET = { id: 'set', lane: 'side', label: 'Test set', sub: 'examples with known answers' };

const SCENARIOS = [
  {
    id: 'build', label: 'Build a test set',
    intro: 'The feature sorts dispute messages into five categories.',
    nodes: [
      { id: 'real', label: '200 real messages', sub: 'personal data removed' },
      { id: 'label', label: 'two experts label', sub: 'without seeing each other' },
      { id: 'differ', label: '18 disagreements', sub: 'discuss, write a rule' },
      { id: 'hard', label: 'add hard cases', sub: 'rare, unclear, hostile' },
      SET,
    ],
    steps: [
      { node: 'real', text: 'Real messages show spelling mistakes and mixed topics that you would not invent.' },
      { node: 'label', text: 'People who know the work decide what is right.' },
      { node: 'differ', text: 'If experts disagree, the task is not defined clearly enough yet.', kind: 'warn' },
      { node: 'hard', text: 'Add the cases that worry you most. They are rare in a random sample.' },
      { node: 'set', text: 'Now "good" has a definition that a build can check.', kind: 'tx' },
    ],
    outcome: { text: '"Good" is now something you can measure', ok: true, facts: [['Start with', '50 to 200 examples'], ['Grows from', 'each mistake in production']] },
  },
  {
    id: 'average', label: 'A good average',
    intro: 'The report says 96% correct. The team wants to launch.',
    nodes: [
      { id: 'avg', label: '96% correct', sub: '192 of 200' },
      { id: 'split', label: 'split by category' },
      { id: 'fraud', label: 'fraud: 4 of 10 found', sub: '6 of the 8 errors' },
      { id: 'stop', label: 'no launch yet' },
      SET,
    ],
    steps: [
      { node: 'avg', text: 'Most messages are easy, so the average looks good.' },
      { node: 'set', text: 'Only 10 of the 200 examples are fraud.' },
      { node: 'split', text: 'One number per category shows a different picture.', kind: 'warn' },
      { node: 'fraud', text: 'Six of ten fraud reports are sorted wrongly. Those are the expensive ones.', kind: 'bad' },
      { node: 'stop', text: 'The team sets a separate target for fraud, and adds more fraud examples.' },
    ],
    outcome: { text: '96% overall, 40% on fraud', ok: false, facts: [['Rule', 'a target per important group'], ['Ask', 'what does each error cost?']] },
  },
  {
    id: 'judge', label: 'Grading free text',
    intro: 'The feature drafts replies. There is no single right answer to compare with.',
    nodes: [
      { id: 'draft', label: 'draft reply' },
      { id: 'code', label: 'code checks', sub: 'length, legal sentence' },
      { id: 'judge', label: 'model as judge', sub: 'one yes/no question' },
      { id: 'people', label: 'people check the judge', sub: '50 examples' },
      SET,
    ],
    steps: [
      { node: 'draft', text: 'Two different replies can both be good.' },
      { node: 'code', text: 'Check with code whatever code can check. It is free and always the same.' },
      { node: 'judge', text: 'A model answers narrow questions such as "Does it promise a refund?"' },
      { node: 'people', text: 'Compare the judge with people. If they agree in 47 of 50 cases, you can use it.', kind: 'ok' },
      { node: 'set', text: 'The judge has its own test set, because it can be wrong as well.', kind: 'tx' },
    ],
    outcome: { text: 'Code first, then a checked judge', ok: true, facts: [['Good question', '"Does it promise a refund?"'], ['Bad question', '"Rate this from 1 to 10"']] },
  },
  {
    id: 'gate', label: 'A release gate',
    intro: 'Someone wants to switch to a cheaper model.',
    nodes: [
      { id: 'change', label: 'new model', sub: 'one line changed' },
      { id: 'run', label: 'run the test set', sub: 'old and new' },
      { id: 'compare', label: 'compare', sub: 'cases that changed' },
      { id: 'live', label: '5% of traffic', sub: 'watch corrections' },
      SET,
    ],
    steps: [
      { node: 'change', text: 'The change is small. The effect is unknown.' },
      { node: 'run', text: 'Both versions answer the same examples.' },
      { node: 'set', text: 'Targets: 95% overall, 98% for fraud.', kind: 'tx' },
      { node: 'compare', text: 'Read the examples where the two differ. That teaches more than the average.' },
      { node: 'live', text: 'It passes, so it gets 5% of traffic. How often people correct it is the real test.', kind: 'ok' },
    ],
    outcome: { text: 'Switch with evidence', ok: true, facts: [['Runs on', 'each prompt or model change'], ['In production', 'measure corrections']] },
  },
];

export const lesson = {
  prefix: 'aieval',
  description: 'Prove that an AI feature works: build a test set from real cases, measure per group, grade free text, and use a release gate in the build. With a dispute example in Java.',
  versions: ['AI in production'],
  basics: {
    what: [
      'An evaluation, or eval, is a test for an AI feature. You run it on examples with known good answers and count how often the result is good enough.',
      'It replaces "it looks good to me". Without it you cannot change the prompt, switch the model or tell your boss if the feature works.',
    ],
    how: [
      'Collect real examples, and remove personal data.',
      'Let experts write down the right answer, or what a good answer must contain.',
      'Choose a measure and a target before you see the results.',
      'Look at important groups on their own, not only at the average.',
      'Run it in the build for every change of prompt, model or data.',
      'Add each production mistake to the set.',
    ],
    terms: [
      ['Eval', 'A repeatable measurement of quality on fixed examples.'],
      ['Precision', 'Of the cases marked as fraud, how many really are.'],
      ['Recall', 'Of the real fraud cases, how many were found.'],
      ['Judge', 'A model that grades the output of a model.'],
      ['Baseline', 'The result of the old way, such as people or simple rules.'],
      ['Holdout', 'Examples you keep aside and do not tune on.'],
    ],
    example: {
      title: 'One line of the test set', lang: 'text',
      code: `{"id": "d-114",
 "message": "Two payments to a shop I do not know",
 "expected": "FRAUD",
 "group": "fraud",
 "note": "sounds like DUPLICATE, but is not"}`,
    },
    readMore: [
      { title: 'Define success criteria and build evaluations', url: 'https://platform.claude.com/docs/en/test-and-evaluate/develop-tests', note: 'Claude docs' },
      { title: 'Demystifying evals for AI agents', url: 'https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents', note: 'Anthropic engineering' },
    ],
  },
  sayIt: 'Before we build, I ask what "good" means and who can judge it. We collect about 200 real cases, experts label them, and we agree on targets per group, because an average hides the rare, expensive cases such as fraud. What code can check, code checks. For free text I use a model as a judge with narrow yes or no questions, after comparing it with people. The set runs in the build for each prompt or model change, then we release to a small share of traffic and watch how often people correct the result.',
  demoTitle: 'From opinions to numbers',
  demoIntro: 'Building the set, an average that misleads, grading text, and a release gate.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Evaluation scenarios'),
  code: [
    {
      label: 'A gate per group',
      code: `@Tag("eval")                       // runs on prompt or model changes
class DisputeTriageEval {

    @Test
    void meetsTargetsPerGroup() {
        List<Example> examples = TestSet.load("disputes.jsonl");

        Map<String, List<Boolean>> byGroup = examples.stream()
                .collect(groupingBy(Example::group,
                        mapping(e -> triage.classify(e.message())
                                .category() == e.expected(), toList())));

        assertThat(share(byGroup.get("fraud"))).isGreaterThanOrEqualTo(0.98);
        byGroup.forEach((group, results) ->
                assertThat(share(results)).as(group).isGreaterThanOrEqualTo(0.90));
    }

    static double share(List<Boolean> results) {
        return results.stream().filter(ok -> ok).count() / (double) results.size();
    }
}`,
    },
    {
      label: 'Judge questions',
      bad: { title: 'Vague score', lang: 'text', code: `Rate this reply from 1 to 10 for quality.` },
      good: { title: 'Narrow questions', lang: 'text', code: `Answer each question with yes or no and quote the words.

1. Does the reply promise a refund or a date?
2. Does it tell the customer how to escalate?
3. Does it state a fact that is not in <data>?` },
    },
    {
      label: 'Is the difference real?', lang: 'text',
      code: `200 examples
version A   188 right   94.0%
version B   190 right   95.0%

2 examples decide this. That is noise, not progress.
Read the examples that changed, collect more of that kind,
or choose the cheaper version.`,
    },
  ],
  misconceptions: [
    { wrong: 'We test AI features by trying them for an afternoon.', right: 'That finds obvious faults. It cannot tell you if today\'s change made something else worse.' },
    { wrong: '96% correct is good.', right: 'It depends on which 4% fail and what that costs. If only 2% of cases are fraud, always saying "no fraud" is 98% correct.' },
    { wrong: 'A model cannot grade a model.', right: 'It can, for narrow questions, if you have compared it with people first.' },
    { wrong: 'We need thousands of examples before we can start.', right: 'Fifty good ones already find big problems. Grow the set from real mistakes.' },
  ],
  followUps: [
    { q: 'The answers vary. Will the build fail at random?', a: 'Test a share, not single examples, and leave a small margin below the usual result. Run close cases several times. If the result still jumps around, the feature is not stable yet.' },
    { q: 'What do you measure in production?', a: 'How often people change or reject the output, complaints, cost, time and the share of "unclear". Take a random sample every week and have experts grade it.' },
    { q: 'Who owns the test set?', a: 'The team that owns the feature, together with the business experts who label it. It is product knowledge and deserves the same care as code.' },
  ],
  review: [
    {
      title: 'Launch with 98%',
      brief: 'A fraud filter is presented to management: "98% correct on 5,000 payments."',
      evidence: [
        { label: 'Result', lang: 'text', code: `payments           5,000
fraud among them     100
found fraud            8
false alarms           8
correct            4,900   (98.0%)` },
      ],
      diagnosis: {
        prompt: 'What do you say?',
        options: [
          { text: 'It finds only 8% of the fraud. Doing nothing would also be 98% correct.', points: 50, why: 'Right. Recall is 8 of 100, and saying "no fraud" each time scores the same 98%.' },
          { text: '98% is strong, launch it.', points: 0, why: 'It misses 92 of 100 fraud cases.' },
          { text: 'There are too many false alarms.', points: 5, why: 'Eight false alarms in 5,000 is low. The missed fraud is the problem.' },
          { text: 'The sample is too small.', points: 10, why: 'More data is welcome, but the problem is already clear.' },
        ],
      },
      fix: {
        prompt: 'What do you propose?',
        options: [
          { text: 'Targets for recall and for false alarms per day, compared with the rules in use today.', points: 50, why: 'Best. It fits the cost of each error, and it shows if the new way is better.' },
          { text: 'Report recall next to accuracy.', points: 30, why: 'Honest reporting. You still need targets and a baseline to decide.' },
          { text: 'Try a larger model and measure accuracy again.', points: 5, why: 'The measure would mislead you again.' },
          { text: 'Remove normal payments from the test.', points: 5, why: 'Then you can no longer see the false alarms.' },
        ],
      },
      explain: 'When one class is rare, accuracy says almost nothing.',
    },
    {
      title: 'The perfect score',
      brief: 'The test set shows 100%. Customers report many wrong answers.',
      evidence: [
        { label: 'History', lang: 'text', code: `test set       60 examples, unchanged since March
prompt         v31, contains 24 of the 60 examples
last new example added: never` },
      ],
      diagnosis: {
        prompt: 'What went wrong?',
        options: [
          { text: 'The prompt contains the test answers, and the set no longer looks like production.', points: 50, why: 'Right. The team has tuned to the test, not to the customers.' },
          { text: 'Customers are asking the wrong questions.', points: 0, why: 'Their questions are the job.' },
          { text: 'The model has become worse.', points: 5, why: 'Nothing here points to that.' },
          { text: '60 examples can never be enough.', points: 15, why: 'More would help, but a larger set that is copied into the prompt fails in the same way.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Take the test examples out of the prompt, add recent mistakes, and keep some examples aside that nobody tunes on.', points: 50, why: 'Best. The score means something again.' },
          { text: 'Write 500 invented examples.', points: 15, why: 'Invented cases miss what real customers do.' },
          { text: 'Stop using a test set.', points: 0, why: 'Then you have no measure at all.' },
          { text: 'Add new examples from production once a week.', points: 35, why: 'Good habit. The examples in the prompt still have to go.' },
        ],
      },
      explain: 'Keep test examples out of the prompt, and refresh them from production.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
