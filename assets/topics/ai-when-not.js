// AI engineering: choosing between rules, classic machine learning and language models.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const COST = { id: 'cost', lane: 'side', label: 'Cost of a mistake', sub: 'decides a lot' };

const SCENARIOS = [
  {
    id: 'rule', label: 'A rule is enough',
    intro: 'The team wants an LLM to check if a transfer is above the customer\'s daily limit.',
    nodes: [
      { id: 'ask', label: '"use AI"', sub: 'the request' },
      { id: 'write', label: 'can you write the rule?' },
      { id: 'code', label: 'one line of Java', sub: 'sum + amount > limit' },
      { id: 'done', label: 'exact, free, fast' },
      COST,
    ],
    steps: [
      { node: 'ask', text: 'Start with the problem, not with the tool.' },
      { node: 'write', text: 'Yes: today\'s sum plus the new amount must not go above the limit.' },
      { node: 'cost', text: 'A wrong answer breaks a promise to the customer and maybe the law.', kind: 'tx' },
      { node: 'code', text: 'Code gives the same answer every time, and a test can prove it.', kind: 'ok' },
      { node: 'done', text: 'It takes microseconds and costs nothing per call.' },
    ],
    outcome: { text: 'Write the rule', ok: true, facts: [['Use code for', 'limits, balances, interest, fees'], ['Never', 'let a model do the arithmetic of money']] },
  },
  {
    id: 'classic', label: 'Classic machine learning',
    intro: 'Score 3,000 card payments per second for fraud. There are 40 number fields and two years of labelled history.',
    nodes: [
      { id: 'data', label: 'numbers + labels', sub: 'millions of rows' },
      { id: 'llm', label: 'an LLM?', sub: 'slow, costly, no gain' },
      { id: 'tree', label: 'trained model', sub: 'boosted trees' },
      { id: 'score', label: 'score in 5 ms' },
      COST,
    ],
    steps: [
      { node: 'data', text: 'Table data with known results is ideal for classic machine learning.' },
      { node: 'llm', text: 'A language model is made for text. Here it is slower, dearer and harder to tune.', kind: 'warn' },
      { node: 'tree', text: 'A model trained on your own history learns your fraud patterns.' },
      { node: 'score', text: 'It answers in milliseconds, inside the payment.', kind: 'ok' },
      { node: 'cost', text: 'You can move the threshold to match the cost of missed fraud and false alarms.', kind: 'tx' },
    ],
    outcome: { text: 'Train a classic model', ok: true, facts: [['Fits', 'table data, labels, high volume'], ['Later', 'an LLM can explain the alert to staff']] },
  },
  {
    id: 'llm', label: 'A good case for an LLM',
    intro: 'Staff read 600 complaint letters a day to find the topic, the account and what the customer wants.',
    nodes: [
      { id: 'letter', label: 'free text', sub: 'every letter differs' },
      { id: 'rules', label: 'keyword rules', sub: 'miss a third' },
      { id: 'model', label: 'LLM fills a form' },
      { id: 'check', label: 'staff confirm', sub: 'seconds, not minutes' },
      COST,
    ],
    steps: [
      { node: 'letter', text: 'Nobody can write down all the ways people complain.' },
      { node: 'rules', text: 'Keywords fail on "I never got the thing I paid for".', kind: 'warn' },
      { node: 'model', text: 'Understanding messy text is what language models do well.', kind: 'ok' },
      { node: 'check', text: 'Checking a filled form is much faster than filling it.' },
      { node: 'cost', text: 'A mistake is easy to see and easy to correct.', kind: 'tx' },
    ],
    outcome: { text: 'Messy text, easy to check', ok: true, facts: [['Good signs', 'text, no clear rule, cheap to check'], ['Keep', 'a person at the end']] },
  },
  {
    id: 'mix', label: 'All three together',
    intro: 'A real feature often uses each tool for the part it does best.',
    nodes: [
      { id: 'rules', label: 'rules block', sub: 'limits, sanctions list' },
      { id: 'score', label: 'trained model scores' },
      { id: 'llm', label: 'LLM writes a summary' },
      { id: 'person', label: 'person decides' },
      COST,
    ],
    steps: [
      { node: 'rules', text: 'What the law says exactly is code.' },
      { node: 'score', text: 'What history can teach is a trained model.' },
      { node: 'llm', text: 'What must be read or written in words is a language model.' },
      { node: 'cost', text: 'The higher the cost of a mistake, the more checks you put around it.', kind: 'tx' },
      { node: 'person', text: 'The person gets facts, a score and a text with sources.', kind: 'ok' },
    ],
    outcome: { text: 'Each tool does its own part', ok: true, facts: [['Exact', 'code'], ['Numbers with history', 'classic ML'], ['Language', 'LLM']] },
  },
];

export const lesson = {
  prefix: 'ainot',
  description: 'Decide between plain code, classic machine learning and a language model. Questions to ask, with limits, fraud scoring and complaint letters as examples.',
  versions: ['Design decisions'],
  basics: {
    what: [
      'A language model is one tool of several. Plain code is better for exact rules, and classic machine learning is better for numbers with history.',
      'Saying "we do not need AI for this", and explaining why, is valuable staff engineer work.',
    ],
    how: [
      'Can you write the rule down? Then write code.',
      'Is it a prediction from table data with known results? Then try classic machine learning.',
      'Is it reading or writing language with no clear rule? Then an LLM can fit.',
      'What does a mistake cost, and who notices it?',
      'Is checking the result faster than doing the work? If not, there is no gain.',
      'Is it fast and cheap enough at your volume?',
    ],
    terms: [
      ['Rule', 'Logic you can write and test exactly.'],
      ['Classic machine learning', 'A model trained on your own labelled data, usually to score or sort.'],
      ['Deterministic', 'The same input always gives the same output.'],
      ['Threshold', 'The score at which you act.'],
      ['Explainable', 'You can say which facts led to the result.'],
    ],
    example: {
      title: 'Five requests, five answers', lang: 'text',
      code: `Is this IBAN valid?              code (a checksum)
Will this loan default?          classic ML, strict rules on use
What is this letter about?       LLM
What fee applies?                code
Draft a reply for me to edit     LLM`,
    },
    readMore: [
      { title: 'Building effective agents', url: 'https://www.anthropic.com/engineering/building-effective-agents', note: 'Anthropic: find the simplest solution first' },
      { title: 'Rules of Machine Learning', url: 'https://developers.google.com/machine-learning/guides/rules-of-ml', note: 'Google: rule 1 is to start without machine learning' },
    ],
  },
  sayIt: 'I start with the problem. If I can write the rule, I write code: limits, fees and balances must be exact and testable. If it is a prediction from numbers with labelled history, such as card fraud, a trained classic model is faster, cheaper and easier to tune. A language model fits when the input or the output is language and nobody can write the rule. Then I ask what a mistake costs, and if checking is quicker than doing. Often the answer is a mix: code blocks, a trained model scores, the LLM summarises and a person decides.',
  demoTitle: 'Which tool fits?',
  demoIntro: 'Four requests from a bank. Guess the answer before you step through.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Tool choice scenarios'),
  code: [
    {
      label: 'Keep money in code',
      bad: { title: 'A model does the sums', code: `String answer = chat.prompt()
        .user("Balance 1204.17, payments " + payments
                + ". Is a transfer of 800 allowed? Limit 1000 a day.")
        .call()
        .content();` },
      good: { title: 'Code decides, the model explains', code: `BigDecimal today = transfers.sumFor(accountId, LocalDate.now(zone));
boolean allowed = today.add(amount).compareTo(dailyLimit) <= 0;

if (!allowed) {
    // Fixed text is enough. An LLM would add cost and risk, not value.
    throw new LimitExceeded(dailyLimit.subtract(today));
}` },
    },
    {
      label: 'Rules first, model for the rest',
      note: 'If the rules handle 70% of the messages, you pay for 30% and get exact results for the rest.',
      code: `Category categorise(String message) {
    return rules.match(message)                 // exact phrases, form fields
            .orElseGet(() -> llm.classify(message));
}`,
    },
    {
      label: 'A short decision note', lang: 'text',
      code: `Problem      Staff spend 5 minutes per complaint letter on sorting
Option A     Keywords: 66% right on 200 letters
Option B     LLM + review: 95% right, 20 seconds per letter
Option C     Own trained model: too few labelled letters today
Mistake      A letter goes to the wrong team, one day lost
Decision     B. Look at C again when we have 20,000 labels
Stop if      staff correct more than 10% after one month`,
    },
  ],
  misconceptions: [
    { wrong: 'An LLM can do it, so we should use one.', right: 'It may do it slower, at a higher price and less exactly than ten lines of code.' },
    { wrong: 'Classic machine learning is out of date.', right: 'For scoring table data at high volume it is often still the best choice.' },
    { wrong: 'A person in the loop makes any use safe.', right: 'Only if the person has the time, the facts and the power to disagree. Otherwise it is a rubber stamp.' },
    { wrong: 'Saying no to AI makes you look behind.', right: 'A clear reason and a better option make you look like someone to ask first.' },
  ],
  followUps: [
    { q: 'Your director wants AI in the product this quarter. What do you do?', a: 'Collect the tasks where staff or customers handle messy text, and rank them by time saved and cost of a mistake. Offer the best one as a four-week trial with a clear measure. That is more useful than a no.' },
    { q: 'When does it pay to replace an LLM by your own trained model?', a: 'When the task is narrow and stable, the volume is high and you have many checked labels. The reviewed output of the first version often gives you those labels. Check the provider\'s terms before you train on its output.' },
    { q: 'Can an LLM explain why a trained model refused a customer?', a: 'It can put given reasons into clear words. The reasons have to come from the scoring model. If the LLM makes them up, they sound right and are false.' },
  ],
  quiz: [
    { q: 'Calculate the interest for a savings account. Which tool?', options: ['An LLM with a careful prompt', 'Plain code', 'A trained model', 'An agent with a calculator'], answer: 1, explain: 'The rule is known and must be exact.' },
    { q: '3,000 payments per second need a fraud score, and there are years of labelled data. What fits best?', options: ['A trained classic model', 'An LLM call per payment', 'A person', 'Retrieval'], answer: 0, explain: 'Table data, labels, high volume and low latency.' },
    { q: 'Which question do you ask first?', options: ['Which model is newest?', 'How many tokens will it need?', 'Which vendor do we already pay?', 'Can we write the rule down?'], answer: 3, explain: 'If you can, code is exact, cheap and testable.' },
    { q: 'Staff need six minutes to check a draft, and five minutes to write the letter themselves. What does that mean?', options: ['The feature is a success', 'It needs a larger model', 'There is no gain yet, so change the task or stop', 'Staff should check less'], answer: 2, explain: 'AI help pays off when checking is clearly faster than doing.' },
    { q: 'What is a good sign for using an LLM?', options: ['The result must be exact to the cent', 'The input is free text and a mistake is easy to see', 'The answer must come in 5 ms', 'There is a formula'], answer: 1, explain: 'Messy language and cheap checking are the best combination.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
