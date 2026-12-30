// AI engineering: single call, workflow or agent, and what each costs.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LOG = { id: 'log', lane: 'side', label: 'Case file', sub: 'state after each step' };

const SCENARIOS = [
  {
    id: 'single', label: 'One call',
    intro: 'Task: write a two-line summary of a customer call.',
    nodes: [
      { id: 'in', label: 'call notes' },
      { id: 'call', label: 'one model call' },
      { id: 'check', label: 'simple check', sub: 'length, language' },
      { id: 'out', label: 'summary' },
      LOG,
    ],
    steps: [
      { node: 'in', text: 'Everything the model needs is in the notes.' },
      { node: 'call', text: 'One request, one response.' },
      { node: 'check', text: 'Code checks what it can.' },
      { node: 'log', text: 'The summary is saved with the prompt version.', kind: 'tx' },
      { node: 'out', text: 'Cheap, fast and easy to test.', kind: 'ok' },
    ],
    outcome: { text: 'Enough for most features', ok: true, facts: [['Calls', '1'], ['Start here', 'always']] },
  },
  {
    id: 'flow', label: 'Workflow',
    intro: 'Task: handle a dispute. The steps are always the same, so Java code controls them.',
    nodes: [
      { id: 'sort', label: '1. sort', sub: 'model' },
      { id: 'data', label: '2. collect data', sub: 'plain Java' },
      { id: 'draft', label: '3. draft', sub: 'model' },
      { id: 'review', label: '4. review', sub: 'person' },
      LOG,
    ],
    steps: [
      { node: 'sort', text: 'A small model chooses the category.' },
      { node: 'data', text: 'Code loads the payment and the delivery status. No model is needed.' },
      { node: 'log', text: 'The state is saved after each step, so a restart continues from here.', kind: 'tx' },
      { node: 'draft', text: 'A stronger model writes the draft from the collected data.' },
      { node: 'review', text: 'A person checks and sends it.', kind: 'ok' },
    ],
    outcome: { text: 'Code decides the path', ok: true, facts: [['Good for', 'known steps'], ['Test', 'each step alone']] },
  },
  {
    id: 'agent', label: 'Agent',
    intro: 'Task: find out why a settlement file does not match the ledger. Nobody knows the steps in advance.',
    nodes: [
      { id: 'goal', label: 'goal', sub: 'explain a 1,204.50 gap' },
      { id: 'look', label: 'choose a tool', sub: 'totals, then one merchant' },
      { id: 'learn', label: 'read the result', sub: 'decide the next step' },
      { id: 'report', label: 'report', sub: 'with evidence' },
      LOG,
    ],
    steps: [
      { node: 'goal', text: 'The path depends on what is found along the way.' },
      { node: 'look', text: 'The model picks a read-only tool and gets a result.' },
      { node: 'learn', text: 'From the result it decides what to look at next. This repeats.' },
      { node: 'log', text: 'Each step is logged, and there is a limit on steps and cost.', kind: 'tx' },
      { node: 'report', text: 'It finds a file that was loaded twice. A person confirms and corrects it.', kind: 'ok' },
    ],
    outcome: { text: 'The model decides the path', ok: true, facts: [['Good for', 'open questions with checkable answers'], ['Needs', 'limits, logs, read-only tools']] },
  },
  {
    id: 'over', label: 'An agent for everything',
    intro: 'A team uses an agent for the dispute process, although the steps never change.',
    nodes: [
      { id: 's1', label: '10 steps', sub: 'each 95% right' },
      { id: 'mult', label: '0.95 to the power of 10', sub: 'about 60%' },
      { id: 'skip', label: 'skips a check', sub: 'now and then' },
      { id: 'audit', label: 'auditor asks why' },
      LOG,
    ],
    steps: [
      { node: 's1', text: 'Each step looks good on its own.' },
      { node: 'mult', text: 'If no step corrects another, only about 60% of the runs are right from start to end.', kind: 'warn' },
      { node: 'skip', text: 'Sometimes the required identity check is left out.', kind: 'bad' },
      { node: 'log', text: 'Every run has a different path.' },
      { node: 'audit', text: '"Which steps are guaranteed?" Nobody can answer.', kind: 'bad' },
    ],
    outcome: { text: 'Freedom where rules were needed', ok: false, facts: [['Fix', 'required steps in code'], ['Keep the model for', 'sorting and drafting']] },
  },
];

export const lesson = {
  prefix: 'aiagent',
  description: 'Choose between one model call, a workflow controlled by code, and an agent that chooses its own steps. With limits, logs, error rates and fintech examples.',
  versions: ['AI building blocks'],
  basics: {
    what: [
      'There are three ways to build with a model: one call, a workflow, or an agent.',
      'In a workflow your code decides the steps. In an agent the model decides the next step after each result. More freedom means more cost, more time and more ways to fail.',
    ],
    how: [
      'Try one call first, with good data in the request.',
      'If the task has fixed steps, write a workflow. Use plain code for each step that does not need language.',
      'Use an agent only if you cannot write down the steps, and if the result can be checked.',
      'Give an agent a limit on steps, time and money.',
      'Steps that the law or your policy requires stay in code, always.',
    ],
    terms: [
      ['Workflow', 'Model calls and code in an order that you wrote.'],
      ['Agent', 'A model that uses tools in a loop and chooses each next step.'],
      ['Routing', 'Sending an input to the right path.'],
      ['Evaluator', 'A second call that checks the first.'],
      ['Step limit', 'The most rounds an agent may take.'],
      ['Checkpoint', 'Saved state from which work can continue.'],
    ],
    example: {
      title: 'Three questions before you build an agent', lang: 'text',
      code: `1. Can I write down the steps?          yes -> workflow
2. Can someone check the result?       no  -> do not automate it
3. What is the worst thing it can do?  too bad -> remove that tool`,
    },
    readMore: [
      { title: 'Building effective agents', url: 'https://www.anthropic.com/engineering/building-effective-agents', note: 'Anthropic: workflows, agents and when to use them' },
      { title: 'Managed Agents overview', url: 'https://platform.claude.com/docs/en/managed-agents/overview', note: 'Claude docs: a hosted agent loop, in beta' },
    ],
  },
  sayIt: 'I start with one call and add freedom only when I have to. If I can write down the steps, it is a workflow: Java controls the order, saves the state after each step, and uses the model for sorting and writing. I choose an agent when the path is unknown and the result can be checked, such as investigating a mismatch in settlement data. Then I give it read-only tools, a step limit, a cost limit and a full log. Required checks, such as identity, are never the choice of a model.',
  demoTitle: 'Three designs and one mistake',
  demoIntro: 'The same building blocks, with more or less freedom.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Workflow and agent scenarios'),
  code: [
    {
      label: 'Workflow in plain Java',
      note: 'The state lives in the database. A job can call advance() again after a crash.',
      code: `void advance(DisputeCase c) {
    switch (c.state()) {
        case NEW -> {
            Triage t = triage.classify(c.message());
            cases.save(c.withCategory(t.category(), State.SORTED));
        }
        case SORTED -> {
            Evidence e = evidence.collect(c.paymentId());   // no model
            cases.save(c.withEvidence(e, State.READY));
        }
        case READY -> {
            String draft = writer.draft(c);
            cases.save(c.withDraft(draft, State.WAITING_FOR_PERSON));
        }
        default -> { }                                       // a person acts
    }
}`,
    },
    {
      label: 'Limits for an agent',
      code: `record Limits(int maxRounds, Duration maxTime, long maxTokens) {}

void check(Limits limits, Run run) {
    if (run.rounds() >= limits.maxRounds()
            || run.elapsed().compareTo(limits.maxTime()) > 0
            || run.tokens() >= limits.maxTokens()) {
        throw new LimitReachedException(run.summary());
    }
}
// Call it before each round. When a limit is reached,
// a person gets the case with the notes so far.`,
    },
  ],
  misconceptions: [
    { wrong: 'Agents are the modern way, workflows are old.', right: 'They solve different problems. Known steps belong in code, where they are cheap and testable.' },
    { wrong: 'More agents working together give better results.', right: 'Each one adds cost, delay and handovers that can go wrong. Prove with a test set that one is not enough.' },
    { wrong: 'An agent can run without limits, because it stops when it is done.', right: 'It can go in circles. Limit the rounds, the time and the money.' },
    { wrong: 'Each step is 95% right, so the result is 95% right.', right: 'Errors add up. Ten such steps in a row give about 60%, unless something checks and corrects them.' },
  ],
  followUps: [
    { q: 'How do you test an agent?', a: 'Check the end result against a known answer, for example the right cause of a mismatch. Also check limits: which tools it used, how many rounds and what it cost. Do not demand one exact path.' },
    { q: 'What happens when it crashes halfway?', a: 'Save the messages and tool results after each round and continue from there. Actions need idempotency keys, as in any workflow.' },
    { q: 'Do you build the loop yourself?', a: 'Only if I need control over each step, such as approvals. Otherwise I use the tool runner in the SDK, Spring AI, or a hosted agent service.' },
  ],
  quiz: [
    { q: 'New accounts always need the same five checks in the same order. What do you build?', options: ['An agent with five tools', 'Five agents', 'One long prompt that describes the checks', 'A workflow in code, with a model only where language is involved'], answer: 3, explain: 'The steps are known and required. Code guarantees them.' },
    { q: 'Which task fits an agent best?', options: ['Finding out why last night\'s reconciliation has a gap', 'Calculating interest', 'Sending a receipt', 'Translating one sentence'], answer: 0, explain: 'The path is unknown, reading tools are enough, and a person can check the result.' },
    { q: 'Eight steps in a row are each right 97% of the time, and nothing corrects errors. About how often is the whole run right?', options: ['97%', '89%', '78%', '50%'], answer: 2, explain: '0.97 to the power of 8 is about 0.78.' },
    { q: 'An agent runs for 40 minutes and repeats the same search. What was missing?', options: ['A bigger model', 'A limit on rounds, time and cost', 'More tools', 'A longer prompt'], answer: 1, explain: 'With a limit it would have stopped early and handed the case to a person.' },
    { q: 'What should you try before a workflow?', options: ['Three agents that vote', 'Training a model', 'One call with the right data in the request', 'A vector database'], answer: 2, explain: 'It is the cheapest design, and often it is good enough.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
