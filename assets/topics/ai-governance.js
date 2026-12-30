// AI engineering in finance: risk levels, regulation, audit records and human review.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LOG = { id: 'log', lane: 'side', label: 'Audit record', sub: 'what, why, who' };

const SCENARIOS = [
  {
    id: 'level', label: 'Sort by risk',
    intro: 'Three teams ask to use AI. The rules should fit the risk.',
    nodes: [
      { id: 'low', label: 'meeting notes', sub: 'low risk' },
      { id: 'mid', label: 'draft customer replies', sub: 'medium risk' },
      { id: 'high', label: 'refuse a loan', sub: 'high risk' },
      { id: 'path', label: 'three paths' },
      LOG,
    ],
    steps: [
      { node: 'low', text: 'Internal and easy to check. General rules are enough.' },
      { node: 'mid', text: 'It reaches customers. It needs a test set, a review by people and monitoring.' },
      { node: 'high', text: 'It changes someone\'s life. Legal, risk and compliance must be involved from the start.', kind: 'warn' },
      { node: 'log', text: 'All three go into one list: owner, purpose, model, data, risk level.', kind: 'tx' },
      { node: 'path', text: 'Small uses move fast, and dangerous ones get real attention.', kind: 'ok' },
    ],
    outcome: { text: 'Control that fits the risk', ok: true, facts: [['First step', 'a list of all AI uses'], ['Ask', 'who is hurt if it is wrong?']] },
  },
  {
    id: 'credit', label: 'A refused loan',
    intro: 'A customer asks why the application was refused. An LLM took part in the decision.',
    nodes: [
      { id: 'ask', label: '"why was I refused?"' },
      { id: 'made', label: 'LLM invents reasons', sub: 'sounds good' },
      { id: 'facts', label: 'reasons from the rules', sub: 'income, existing debt' },
      { id: 'human', label: 'person can review' },
      LOG,
    ],
    steps: [
      { node: 'ask', text: 'In many countries the customer has a right to real reasons.' },
      { node: 'made', text: 'A model can always write a nice reason, even if it is not the true one.', kind: 'bad' },
      { node: 'facts', text: 'Real reasons come from the rules or the scoring model that decided.' },
      { node: 'log', text: 'They were saved at the time of the decision, with the versions.', kind: 'tx' },
      { node: 'human', text: 'Someone with the power to change the result can look at it again.', kind: 'ok' },
    ],
    outcome: { text: 'True reasons, saved at decision time', ok: true, facts: [['LLM may', 'collect documents, word the letter'], ['LLM may not', 'invent the reason']] },
  },
  {
    id: 'stamp', label: 'A rubber stamp',
    intro: 'A person approves every AI decision. An auditor looks at the numbers.',
    nodes: [
      { id: 'queue', label: '900 cases a day', sub: 'one reviewer' },
      { id: 'click', label: '9 seconds each' },
      { id: 'agree', label: '99.8% approved' },
      { id: 'audit', label: 'not a real review' },
      LOG,
    ],
    steps: [
      { node: 'queue', text: 'The process says "human in the loop".' },
      { node: 'click', text: 'Nine seconds is not enough to read a case.', kind: 'warn' },
      { node: 'log', text: 'Time per case and the share of changes are in the record.', kind: 'tx' },
      { node: 'agree', text: 'Nobody ever disagrees. Either the AI is perfect, or nobody looks.', kind: 'bad' },
      { node: 'audit', text: 'In practice this is an automated decision.', kind: 'bad' },
    ],
    outcome: { text: 'A click is not oversight', ok: false, facts: [['Fix', 'fewer cases, more time, evidence on screen'], ['Test', 'add known wrong cases']] },
  },
  {
    id: 'audit', label: 'A question two years later',
    intro: 'The regulator asks about one decision from two years ago.',
    nodes: [
      { id: 'q', label: 'case 88120', sub: 'explain it' },
      { id: 'input', label: 'the facts used' },
      { id: 'version', label: 'model + prompt version' },
      { id: 'who', label: 'who decided' },
      LOG,
    ],
    steps: [
      { node: 'q', text: 'You cannot run it again: the model may be retired by now.' },
      { node: 'log', text: 'So the record from that day has to answer the question.', kind: 'tx' },
      { node: 'input', text: 'It holds the facts and the ids of the sources that were used.' },
      { node: 'version', text: 'It holds the model id, the prompt version and the output.' },
      { node: 'who', text: 'It says who decided, when, and what they changed.', kind: 'ok' },
    ],
    outcome: { text: 'Answered from the record', ok: true, facts: [['Store', 'facts, versions, output, person'], ['Not', 'the model\'s own story of why']] },
  },
];

export const lesson = {
  prefix: 'aigov',
  description: 'AI rules a fintech staff engineer should know: risk levels, OSFI E-23, SR 26-2, the EU AI Act, credit refusal reasons, audit records and real human review.',
  versions: ['Rules checked 30 Dec 2026'],
  basics: {
    what: [
      'Governance means that you know which AI you use, what can go wrong, who is responsible, and that you can prove it later.',
      'You are not the lawyer. Your job is to know when to call one, and to build a system that can answer their questions.',
      'This lesson is an overview for engineers and not legal advice. Rules change, so check the linked sources.',
    ],
    how: [
      'Keep a list of all AI uses with an owner and a risk level.',
      'Bring in risk, legal and compliance before you build a high-risk use.',
      'Save facts, versions, output and the person for each decision.',
      'Give reviewers time, evidence and the right to say no.',
      'Check results for unfair differences between groups of people.',
      'Have a way to switch the feature off, and plan for the day the model is retired.',
    ],
    terms: [
      ['Model risk', 'The risk of loss because a model is wrong or is used wrongly.'],
      ['OSFI E-23', 'Canada: model risk guideline for federally regulated financial institutions. It covers AI and machine learning, in effect from 1 May 2027.'],
      ['SR 26-2', 'US: model risk guidance for banks of April 2026, which replaced SR 11-7. It says generative AI is outside its scope, so banks must use their own risk controls.'],
      ['EU AI Act', 'EU: rules by risk level. Credit scoring of people is high risk. Detecting fraud is an exception. The main duties for such uses start in December 2027.'],
      ['Adverse action', 'US: a lender that refuses credit must give the specific main reasons.'],
      ['Law 25', 'Quebec: people must be told about a fully automated decision, and can ask for the reasons and a review by a person.'],
    ],
    example: {
      title: 'One line in the AI list', lang: 'text',
      code: `Name        Dispute letter drafts
Owner       Payments support team
Purpose     Draft replies. A person edits and sends them.
Not for     Deciding the dispute
Model       claude-opus-5-6, prompt v14
Data        Dispute text, payment facts. No card numbers.
Risk        Medium
Test set    240 cases, last run 95%
Switch off  Setting "drafts.enabled"`,
    },
    readMore: [
      { title: 'OSFI Guideline E-23 (2027)', url: 'https://www.osfi-bsif.gc.ca/en/guidance/guidance-library/guideline-e-23-model-risk-management-2027', note: 'Canada, official text' },
      { title: 'SR 26-2 model risk management', url: 'https://www.federalreserve.gov/supervisionreg/srletters/SR2602.htm', note: 'US Federal Reserve' },
      { title: 'EU AI Act, Annex III', url: 'https://ai-act-service-desk.ec.europa.eu/en/ai-act/annex-3', note: 'European Commission: list of high-risk uses' },
      { title: 'Regulation B, section 1002.9', url: 'https://www.law.cornell.edu/cfr/text/12/1002.9', note: 'US: reasons for refused credit' },
    ],
  },
  sayIt: 'I sort AI uses by who is hurt if they are wrong. Low-risk ones follow general rules. High-risk ones, such as credit decisions, involve risk and legal before we build. Every use has an owner and an entry in one list. For each decision we store the facts, the model and prompt version, the output and the person who decided, because we cannot replay a model years later. Reasons for a refusal come from the rules or the score, never from text that a language model made up. And I measure the human review: if people approve 99.8% in nine seconds, nobody is reviewing.',
  demoTitle: 'Could you explain this decision later?',
  demoIntro: 'Risk levels, a refused loan, a rubber stamp and a question from the regulator.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Governance scenarios'),
  code: [
    {
      label: 'Audit record',
      note: 'Write it in the same transaction as the decision. Never update it. Add a new record for a change.',
      code: `record AiDecisionRecord(
        UUID id,
        String useCase,              // "dispute-draft"
        String caseId,
        List<String> sourceIds,      // facts and documents that were used
        String modelId,
        String promptVersion,
        String output,               // or a link to an encrypted store
        String requestId,            // from the API response
        String decidedBy,            // the person
        Verdict verdict,             // ACCEPTED, CHANGED, REJECTED
        String changeNote,
        Instant decidedAt) {}`,
    },
    {
      label: 'Is anyone reviewing?', lang: 'sql',
      note: 'Look at both numbers together. Very fast and never changed is a warning sign.',
      code: `SELECT decided_by,
       count(*)                                         AS cases,
       percentile_cont(0.5) WITHIN GROUP (ORDER BY seconds_open)
                                                        AS median_seconds,
       avg(CASE WHEN verdict = 'ACCEPTED' THEN 0.0 ELSE 1.0 END)
                                                        AS changed_share
FROM   ai_review
WHERE  decided_at >= now() - interval '30 days'
GROUP  BY decided_by
ORDER  BY changed_share;`,
    },
    {
      label: 'Reasons for a refusal',
      bad: { title: 'The LLM is asked why', lang: 'text', code: `Prompt: "Write a reason why this application was refused."

It will always find one. Nobody knows if it is true.` },
      good: { title: 'The reasons are given', lang: 'text', code: `Reasons from the decision engine:
  R12  debt payments are 52% of income (limit 40%)
  R31  account opened less than 6 months ago

Prompt: "Put these two reasons into clear words.
         Do not add a reason."
Check:  both reasons are present, and nothing else.` },
    },
  ],
  misconceptions: [
    { wrong: 'The AI provider is responsible for wrong answers.', right: 'Your company is responsible to its customers and its regulator, also for bought models.' },
    { wrong: 'There are no rules yet for generative AI in banks.', right: 'Existing law still applies: privacy, fair lending, consumer protection, outsourcing. A new tool does not remove them.' },
    { wrong: 'A person clicks approve, so it is not an automated decision.', right: 'If the person cannot or does not really judge, regulators may treat it as automated.' },
    { wrong: 'We can ask the model why it decided that.', right: 'The explanation is new text. It may not match what led to the output.' },
  ],
  followUps: [
    { q: 'How do you avoid a review process that stops all work?', a: 'Define a fast path. Low-risk uses that follow a standard pattern are approved by the team itself and go on the list. The committee only sees the high-risk ones.' },
    { q: 'What do you do when the provider retires a model?', a: 'Treat it as a planned change: run the test set on the new model, get the approval for the risk level, release to a small share and update the list. Know the retirement dates in advance.' },
    { q: 'How do you check for unfair results?', a: 'Compare the results between groups with help from legal, because the data for this is sensitive. Also look for fields that stand in for a protected one, such as a postcode.' },
  ],
  quiz: [
    { q: 'Which use needs legal and risk from the start?', options: ['Summaries of team meetings', 'Search in the engineering handbook', 'A tool that helps to decide on personal loans', 'Ideas for test names'], answer: 2, explain: 'Credit decisions affect people directly. The EU AI Act lists credit scoring of people as high risk.' },
    { q: 'Why do you store the output, and not only the prompt?', options: ['You may not be able to run the same model again', 'It is needed for billing', 'The prompt is secret', 'Outputs are smaller'], answer: 0, explain: 'Models are retired, and the same prompt can give a different answer.' },
    { q: 'Where does the reason for a refused loan come from?', options: ['The LLM writes a likely one', 'The customer guesses', 'From the average of other cases', 'The rules or score that made the decision'], answer: 3, explain: 'It must be the true reason. An LLM may only put it into clear words.' },
    { q: 'A reviewer approves 99.8% of 900 cases a day. What do you suspect?', options: ['The AI is excellent', 'The review is a rubber stamp', 'The reviewer needs a faster computer', 'The log is wrong'], answer: 1, explain: 'Measure the time per case and add known wrong cases to find out.' },
    { q: 'What comes first when you set up AI governance?', options: ['Buying a governance tool', 'Banning AI until there are rules', 'A list of all AI uses with owner and risk', 'A test on mathematics'], answer: 2, explain: 'You cannot control what you do not know about.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
