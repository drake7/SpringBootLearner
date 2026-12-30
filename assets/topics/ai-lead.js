// Leading AI work as a staff engineer: choosing projects, platform, adoption and communication.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TRUST = { id: 'trust', lane: 'side', label: 'Trust', sub: 'slow to build, quick to lose' };

const SCENARIOS = [
  {
    id: 'pick', label: 'Pick the first project',
    intro: 'Leadership has a list of 14 AI ideas. You help to choose.',
    nodes: [
      { id: 'list', label: '14 ideas' },
      { id: 'value', label: 'value', sub: 'hours × volume' },
      { id: 'risk', label: 'cost of a mistake' },
      { id: 'first', label: 'dispute drafts', sub: 'high value, easy to check' },
      TRUST,
    ],
    steps: [
      { node: 'list', text: 'The loudest idea is a chatbot that gives investment advice.' },
      { node: 'value', text: 'Ask for numbers: how often, how long, who does it today?' },
      { node: 'risk', text: 'Wrong investment advice is harmful, and nobody sees it in time.', kind: 'warn' },
      { node: 'first', text: 'Drafts for staff save many hours, and a person sees each mistake.', kind: 'ok' },
      { node: 'trust', text: 'A useful first project pays for the harder ones that come later.', kind: 'tx' },
    ],
    outcome: { text: 'High value, and mistakes are easy to see', ok: true, facts: [['Not first', 'customer advice, credit decisions'], ['Decide by', 'value, risk, data you have']] },
  },
  {
    id: 'demo', label: 'Demo is not product',
    intro: 'A two-day demo impresses the board. They ask for a launch next month.',
    nodes: [
      { id: 'demo', label: 'great demo', sub: '5 chosen examples' },
      { id: 'real', label: '200 real cases', sub: '71% right' },
      { id: 'gap', label: 'the gap', sub: 'tests, security, fallback' },
      { id: 'plan', label: 'a plan with dates' },
      TRUST,
    ],
    steps: [
      { node: 'demo', text: 'A demo shows that something is possible.' },
      { node: 'real', text: 'With 200 real cases, 71% are right. The target is 95%.', kind: 'warn' },
      { node: 'gap', text: 'You list what is missing, and what each part is for.' },
      { node: 'plan', text: 'Shadow mode in four weeks, a pilot in eight. Each step has a measure.', kind: 'ok' },
      { node: 'trust', text: 'Leaders can accept "not yet" when it comes with a number and a date.', kind: 'tx' },
    ],
    outcome: { text: '"Not yet", with a number and a date', ok: true, facts: [['Demo', 'possible'], ['Test set', 'how often'], ['Pilot', 'useful']] },
  },
  {
    id: 'platform', label: 'What to share',
    intro: 'Six teams now build AI features. Each one solves the same problems again.',
    nodes: [
      { id: 'six', label: 'six teams', sub: 'six ways to log' },
      { id: 'wait', label: 'after 2 or 3 uses', sub: 'you know what repeats' },
      { id: 'shared', label: 'small shared library', sub: 'keys, cost, logs, masking' },
      { id: 'own', label: 'teams keep', sub: 'prompts and test sets' },
      TRUST,
    ],
    steps: [
      { node: 'six', text: 'Six ways to count cost, and two teams log card numbers.', kind: 'bad' },
      { node: 'wait', text: 'Built earlier, the platform would have solved guesses.' },
      { node: 'shared', text: 'Share the boring and dangerous parts: access, limits, masking, cost, audit log.', kind: 'ok' },
      { node: 'own', text: 'Prompts and test sets stay with the team that knows the work.' },
      { node: 'trust', text: 'The library must be easier than doing it alone. Then people use it by choice.', kind: 'tx' },
    ],
    outcome: { text: 'Share safety, not product decisions', ok: true, facts: [['Platform', 'keys, limits, logs, masking'], ['Teams', 'prompts, test sets, results']] },
  },
  {
    id: 'stop', label: 'Stop a project',
    intro: 'After three months an AI search for contracts is used by 4 of 120 lawyers.',
    nodes: [
      { id: 'data', label: '4 of 120 use it' },
      { id: 'why', label: 'ask the others', sub: '"I must read it anyway"' },
      { id: 'decide', label: 'stop', sub: 'the agreed rule says so' },
      { id: 'share', label: 'write what we learned' },
      TRUST,
    ],
    steps: [
      { node: 'data', text: 'The quality is fine. The use is not.' },
      { node: 'why', text: 'Lawyers have to read the whole contract, so the search saves nothing.' },
      { node: 'decide', text: 'A stop rule was agreed at the start, so this is not a fight about opinions.' },
      { node: 'share', text: 'One page: what we tried, the numbers, what we would do next time.', kind: 'ok' },
      { node: 'trust', text: 'Stopping openly makes your next "yes" more credible.', kind: 'tx' },
    ],
    outcome: { text: 'Stopped on time, with a lesson', ok: true, facts: [['Agree early', 'measure and stop rule'], ['Accuracy', 'is not the same as value']] },
  },
];

export const lesson = {
  prefix: 'ailead',
  description: 'Lead AI work as a staff engineer: choose the first project, move from demo to product, decide what to share as a platform, stop projects and answer interview questions.',
  versions: ['Staff engineer skills'],
  basics: {
    what: [
      'Many engineers can call a model. At staff level you are asked which problems deserve it, how several teams do it safely, and whether it worked.',
      'This lesson is about these decisions, and about how to talk about them in an interview.',
    ],
    how: [
      'Choose projects by value, cost of a mistake and available data.',
      'Agree on the measure, the target and the stop rule before you build.',
      'Build one or two features first, then share what repeats.',
      'Write decisions down in one page, with the options you rejected.',
      'Teach others: reviews, short guides, a common test set format.',
      'Report results in time, money and risk, not in model names.',
    ],
    terms: [
      ['Business case', 'Why it is worth the money, with numbers.'],
      ['Stop rule', 'A result, agreed in advance, that ends the project.'],
      ['Paved road', 'A supported way that is easier than doing it yourself.'],
      ['Decision record', 'One page: problem, options, choice, reasons, consequences.'],
      ['Adoption', 'How many of the intended people really use it.'],
    ],
    example: {
      title: 'A business case in five lines', lang: 'text',
      code: `400 disputes a day x 18 minutes      = 120 hours a day
Goal: 7 minutes                      =  47 hours a day
Saved                                   73 hours a day
Model cost: 400 x $0.03              = $12 a day
Build and run: 3 engineers, 4 months + 0.5 engineer later`,
    },
    readMore: [
      { title: 'Staff archetypes', url: 'https://staffeng.com/guides/staff-archetypes/', note: 'StaffEng: what the role looks like' },
      { title: 'NIST AI Risk Management Framework', url: 'https://www.nist.gov/itl/ai-risk-management-framework', note: 'a common language for AI risk' },
      { title: 'Building effective agents', url: 'https://www.anthropic.com/engineering/building-effective-agents', note: 'Anthropic' },
    ],
  },
  sayIt: 'I treat AI like any other investment. I choose the first project by value and by how easy it is to see a mistake, and I agree on the target and the stop rule before we build. A demo shows that it is possible, a test set shows how often it works, and a pilot shows if it is useful. When two or three teams have built features, I share the parts that are boring and dangerous: access, limits, masking, cost and the audit log. Prompts and test sets stay with the teams. And I report hours, money and risk, because leaders do not need to know which model we use.',
  demoTitle: 'Four decisions you will face',
  demoIntro: 'What to start, how to say "not yet", what to share and when to stop.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Leadership scenarios'),
  code: [
    {
      label: 'One-page decision', lang: 'markdown',
      code: `# Use Claude to draft dispute replies

**Problem.** 400 disputes a day, 18 minutes each.

**Options**
1. Templates only. Saves about 1 minute. Low risk.
2. Collect facts with code, AI drafts, person sends. Saves about 11.
3. Fully automatic replies. Saves about 16. Mistakes reach customers.

**Decision.** Option 2.

**Why.** Most of the gain, and a person sees each mistake.

**Risks and answers**
- Wrong amounts: code compares each number with the records.
- API is down: staff work as today.
- Personal data: no card numbers leave our systems.

**Measure.** Minutes per dispute, reopened cases.
**Stop if** the time is still above 16 minutes after 4 weeks.
**Look again** in 6 months, or when prices or rules change.`,
    },
    {
      label: 'A thin shared client',
      note: 'It adds what every team needs. It does not hide the features of the API.',
      code: `public Message call(UseCase useCase, MessageCreateParams params) {
    if (!switches.isOn(useCase)) {
        throw new FeatureOffException(useCase);
    }
    budget.check(useCase);                       // limit per use case

    Timer.Sample time = Timer.start(meters);
    Message reply = claude.messages().create(params);
    time.stop(meters.timer("ai.call", "use_case", useCase.name()));

    costs.record(useCase, reply.usage());
    audit.record(useCase, reply.id(), params.model().toString());
    return reply;
}`,
    },
    {
      label: 'Tell it in an interview',
      note: 'Practise with your own project. Use real numbers, or say that you estimate.',
      bad: { title: 'About the technology', lang: 'text', code: `"I built an agent with RAG, a vector database and MCP,
 and it worked really well."` },
      good: { title: 'About the decision', lang: 'text', code: `Situation   400 disputes a day, 18 minutes each.
Finding     Half of the time was copying facts. That needs no AI.
Choice      A fixed flow with two model calls. I rejected an agent,
            because the steps were known.
Risk        A person decides. Code checks every number.
Result      7 minutes, no more reopened cases.
Learned     I would measure the old process a month earlier.` },
    },
  ],
  misconceptions: [
    { wrong: 'A staff engineer must know how to train models.', right: 'Most roles need you to build reliable features with existing models, and to judge results. Training is a separate speciality.' },
    { wrong: 'Build the AI platform first, then the features.', right: 'Without real features you guess what the platform needs.' },
    { wrong: 'High accuracy means the project is a success.', right: 'It also has to be used, save time or money, and stay within the risk you accepted.' },
    { wrong: 'Stopping a project is a failure.', right: 'Going on for a year without a result is worse. An agreed stop rule makes it normal.' },
  ],
  followUps: [
    { q: 'Interview: how would you bring AI into a bank that has none?', a: 'Make a list of possible uses, sort them by value and risk, and choose one internal use where a person checks the result. In parallel, agree with security, legal and risk on a provider, the data rules and an approval path. Show results after three months, then share the parts that repeat.' },
    { q: 'Interview: tell me about a time you said no to AI.', a: 'Pick a case where a rule or a better screen solved the problem. Explain how you found that out, what you offered instead, and what it saved.' },
    { q: 'How do you keep up when everything changes so fast?', a: 'Keep the model name and the prompts easy to change, and own a good test set. Then a new model is an afternoon of testing and not a project. Read release notes once a month, not every day.' },
    { q: 'What should you build to practise?', a: 'One small feature end to end in Spring Boot: structured output, a test set of 50 cases, a fallback, cost numbers and a one-page decision. That shows more than five demos.' },
  ],
  quiz: [
    { q: 'Which first project is the best choice?', options: ['A chatbot that gives investment advice', 'Drafts for staff who check them', 'Automatic loan refusals', 'An agent that moves money'], answer: 1, explain: 'It saves time, and a person sees every mistake.' },
    { q: 'The board loved the demo and wants to launch. What do you bring to the next meeting?', options: ['A second demo', 'A larger model', 'A list of reasons to say no', 'Results on real cases, what is missing, and a plan with dates'], answer: 3, explain: '"Not yet" is easy to accept with a number and a date.' },
    { q: 'What should a shared AI library contain?', options: ['Access, limits, masking, cost and audit log', 'All prompts of all teams', 'One prompt for every use case', 'The test sets, owned by the platform team'], answer: 0, explain: 'Share the parts that are the same everywhere and dangerous to get wrong.' },
    { q: 'When do you agree on the stop rule?', options: ['When the project gets into trouble', 'After the launch', 'Before you build', 'Never, it is bad for the mood'], answer: 2, explain: 'At the start nobody has to defend anything yet.' },
    { q: 'Which result do you report to leadership?', options: ['We use Opus 5.6 with prompt caching', 'We send 40 million tokens a month', 'Disputes take 7 minutes and not 18, with no more reopened cases', 'The test set has 240 cases'], answer: 2, explain: 'Time, quality and risk are what they decide on.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
