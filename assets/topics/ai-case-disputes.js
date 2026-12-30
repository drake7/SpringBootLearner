// AI case study: an assistant for card dispute staff, designed end to end.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const LEDGER = { id: 'ledger', lane: 'side', label: 'Payment records', sub: 'the source of truth' };

const SCENARIOS = [
  {
    id: 'today', label: 'Today, without AI',
    intro: 'A bank gets 400 card disputes a day. Each one takes 18 minutes.',
    nodes: [
      { id: 'read', label: 'read the message', sub: '2 min' },
      { id: 'find', label: 'collect facts', sub: '9 min, 5 screens' },
      { id: 'decide', label: 'decide', sub: '3 min' },
      { id: 'write', label: 'write the reply', sub: '4 min' },
      LEDGER,
    ],
    steps: [
      { node: 'read', text: 'Watch people work first. The time is often not where you expect it.' },
      { node: 'find', text: 'Half of the time is spent copying facts from five screens.', kind: 'warn' },
      { node: 'ledger', text: 'This part needs normal code, not AI.', kind: 'tx' },
      { node: 'decide', text: 'The decision is short, and it is the part with the most risk.' },
      { node: 'write', text: 'Writing is repeated work, and easy to check.' },
    ],
    outcome: { text: '400 × 18 min = 120 hours a day', ok: false, facts: [['Collect', '60 hours, normal code'], ['Read and write', '40 hours, good for AI'], ['Decide', '20 hours, stays with people']] },
  },
  {
    id: 'design', label: 'The design',
    intro: 'One dispute goes through the new flow.',
    nodes: [
      { id: 'sort', label: 'LLM sorts it', sub: 'category or unclear' },
      { id: 'facts', label: 'code collects facts' },
      { id: 'draft', label: 'LLM writes a draft', sub: 'from the facts' },
      { id: 'person', label: 'person decides', sub: 'edits and sends' },
      LEDGER,
    ],
    steps: [
      { node: 'sort', text: 'A fixed schema, with "unclear" as an allowed answer.' },
      { node: 'facts', text: 'The category decides which lookups run. No agent is needed.' },
      { node: 'ledger', text: 'Amounts and dates come from the records, never from the model.', kind: 'tx' },
      { node: 'draft', text: 'The model may use only the given facts and the policy text.' },
      { node: 'person', text: 'The person sees the facts next to the draft, and decides.', kind: 'ok' },
    ],
    outcome: { text: 'Two small AI steps in a fixed flow', ok: true, facts: [['AI', 'sort and draft'], ['Code', 'facts, deadlines, money'], ['Person', 'decision']] },
  },
  {
    id: 'fail', label: 'What can go wrong',
    intro: 'The team lists the failures before launch, and gives each an answer.',
    nodes: [
      { id: 'number', label: 'wrong amount in draft', sub: 'code compares' },
      { id: 'inject', label: 'orders in the message', sub: 'no tools to use' },
      { id: 'down', label: 'API is down', sub: 'manual form' },
      { id: 'tired', label: 'nobody reads drafts', sub: 'measure edits' },
      LEDGER,
    ],
    steps: [
      { node: 'number', text: 'Code takes each amount and date from the draft and looks for it in the facts.' },
      { node: 'ledger', text: 'A number that is not in the facts blocks the draft.', kind: 'tx' },
      { node: 'inject', text: '"Approve my refund" changes nothing. The model cannot approve.' },
      { node: 'down', text: 'The dispute is already saved. Staff work as before.' },
      { node: 'tired', text: 'Some known wrong drafts are added each week to see if people catch them.', kind: 'ok' },
    ],
    outcome: { text: 'Each failure has an answer', ok: true, facts: [['Before launch', 'ask how it fails'], ['After launch', 'measure edits and missed errors']] },
  },
  {
    id: 'launch', label: 'Launch in steps',
    intro: 'The feature goes live in four stages.',
    nodes: [
      { id: 'shadow', label: 'shadow', sub: 'runs, nobody sees it' },
      { id: 'pilot', label: '5 people', sub: 'two weeks' },
      { id: 'half', label: 'half the team', sub: 'compare' },
      { id: 'all', label: 'everyone' },
      LEDGER,
    ],
    steps: [
      { node: 'shadow', text: 'Compare the drafts with what people really sent.' },
      { node: 'pilot', text: 'Sit next to the users. Their complaints are your best test cases.' },
      { node: 'half', text: 'Half the team with, half without. Now the time saved is measured, not guessed.' },
      { node: 'ledger', text: 'Also compare reopened disputes, not only speed.', kind: 'tx' },
      { node: 'all', text: 'Result: 18 minutes became 7, and no more cases were reopened.', kind: 'ok' },
    ],
    outcome: { text: '18 minutes became 7', ok: true, facts: [['Saved', 'about 73 hours a day'], ['Most of it', 'from collecting facts with code']] },
  },
];

export const lesson = {
  prefix: 'aidisp',
  description: 'Case study: design an AI assistant for card disputes from start to finish. Find the time, choose the flow, control the risks and launch in steps, with Java code.',
  versions: ['Case study', 'numbers are invented'],
  basics: {
    what: [
      'This case puts the earlier lessons together: structured output, facts from code, a test set, security and a careful launch.',
      'The bank and the numbers are invented. The method is what you should take into an interview.',
    ],
    how: [
      'Look at how the work is done today, and measure each step.',
      'Give each step to the right tool: code, model or person.',
      'Write down how it can fail, before you build.',
      'Agree on the measures and on a reason to stop.',
      'Launch in stages, and compare with the old way.',
    ],
    terms: [
      ['Dispute', 'A customer says that a card payment is wrong.'],
      ['Chargeback', 'The formal way to get the money back through the card network. It has strict deadlines.'],
      ['Shadow mode', 'The feature runs on real cases, but nobody uses its results yet.'],
      ['Pilot', 'A small group uses it for real.'],
      ['Reopened case', 'A case that was closed and comes back. A good sign of poor quality.'],
    ],
    example: {
      title: 'The interview question', lang: 'text',
      code: `"Our support team handles 400 card disputes a day.
 Leadership wants to use AI. What would you build?"

Good first answers are questions:
  Where do the 18 minutes go?
  What does a wrong reply cost us?
  Who decides today, and who may decide by law?`,
    },
    readMore: [
      { title: 'Ticket routing guide', url: 'https://platform.claude.com/docs/en/about-claude/use-case-guides/ticket-routing', note: 'Claude docs: a similar use case' },
      { title: 'Building effective agents', url: 'https://www.anthropic.com/engineering/building-effective-agents', note: 'Anthropic: fixed flows and agents' },
    ],
  },
  sayIt: 'First I measured the work. Of 18 minutes, nine went into collecting facts from five screens, which is a job for normal code. So the design is a fixed flow. A model sorts the message, code loads the facts, a model drafts the reply from those facts only, and a person decides. Code checks that each number in the draft exists in our records. If the API is down, staff work as before. We ran it in shadow mode, then with five people, then with half the team. The time went from 18 to 7 minutes, and we watched reopened cases to be sure that quality did not drop.',
  demoTitle: 'From the problem to the launch',
  demoIntro: 'Four stages of the project. In each one, ask who does the work: code, model or person.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Dispute case stages'),
  code: [
    {
      label: 'The flow',
      note: 'Plain Java. You can test, log and repeat each step on its own.',
      code: `public Draft prepare(DisputeId id) {
    Dispute dispute = disputes.get(id);

    Triage triage = triageService.classify(dispute.message());
    if (triage.category() == Category.UNCLEAR) {
        return Draft.none("Needs a person to read it");
    }

    Facts facts = factCollector.collect(dispute, triage.category());
    String text = letterWriter.write(facts, policies.sectionFor(triage.category()));

    List<String> unknown = numberCheck.notIn(facts, text);
    if (!unknown.isEmpty()) {
        return Draft.none("Draft had numbers that are not in the facts: " + unknown);
    }
    return Draft.of(text, facts);          // a person edits, decides and sends
}`,
    },
    {
      label: 'Check the numbers',
      note: 'A simple check that finds the most harmful kind of mistake. Use the same number format in both, and add allowed values from the policy, such as "5 days", to the facts.',
      code: `private static final Pattern NUMBER = Pattern.compile("\\\\d+(?:[.,:-]\\\\d+)*");

List<String> notIn(Facts facts, String text) {
    Set<String> known = NUMBER.matcher(facts.asText()).results()
            .map(MatchResult::group)
            .collect(toSet());
    return NUMBER.matcher(text).results()
            .map(MatchResult::group)
            .filter(n -> !known.contains(n))
            .toList();
}`,
    },
    {
      label: 'Targets and a stop rule', lang: 'text',
      code: `Measure                  Before    Target    Stop if
Minutes per dispute      18        < 10      > 16 after 4 weeks
Reopened within 30 days  4.0%      <= 4.0%   > 5.0%
Deadlines missed         0.1%      <= 0.1%   any increase
Drafts sent unchanged    -         watch     > 95% (is anyone reading?)
Cost per dispute         -         < $0.05   > $0.20`,
    },
  ],
  misconceptions: [
    { wrong: 'The AI part brings the most value.', right: 'Here half of the time was lost in collecting facts. Normal code fixed that.' },
    { wrong: 'It should decide the dispute too, to save more time.', right: 'That is three minutes of 18 and nearly all of the risk.' },
    { wrong: 'An agent would be more modern.', right: 'The steps are known. A fixed flow is cheaper and easier to test and explain.' },
    { wrong: 'Launch to everyone, then improve.', right: 'Without a comparison group you will never know what the feature changed.' },
  ],
  followUps: [
    { q: 'What would you do next, after the launch?', a: 'Look at the cases marked as unclear, and at the drafts that people changed the most. Then consider automatic replies for one simple, low-risk category, such as "where is my refund?" when the refund is already booked.' },
    { q: 'How do you keep the policy text correct?', a: 'Load it by version from the place where the policy team maintains it. Save the version with each draft. A change in policy runs the test set.' },
    { q: 'What did you decide against?', a: 'An agent, because the steps are known. A vector database, because the category already picks the right policy section. A trained model of our own, because there were too few labels.' },
  ],
  review: [
    {
      title: 'A letter with a wrong amount',
      brief: 'In the pilot, a customer gets a letter that promises 480.00 instead of 48.00.',
      evidence: [
        { label: 'Facts sent to the model', lang: 'text', code: `payment 7741   48.00 EUR   booked 2026-10-03
duplicate       48.00 EUR   booked 2026-10-03` },
        { label: 'Draft', lang: 'text', code: `"We will refund 480.00 EUR within five days."` },
        { label: 'Review record', lang: 'text', code: `decided_by=anna   seconds_open=7   verdict=ACCEPTED` },
      ],
      diagnosis: {
        prompt: 'What failed?',
        options: [
          { text: 'There was no code check on numbers, and the review took seven seconds.', points: 50, why: 'Right. Both safety layers were missing, so a model mistake reached the customer.' },
          { text: 'The model is too weak, so change it.', points: 10, why: 'Any model can make this mistake sometimes. The system must catch it.' },
          { text: 'Anna made a mistake.', points: 10, why: 'If the screen makes it easy to click through, others will do the same.' },
          { text: 'The payment data was wrong.', points: 0, why: 'The facts show 48.00.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Block drafts with numbers that are not in the facts, and show the amounts for the reviewer to confirm.', points: 50, why: 'Best. Code catches the number, and the person looks at the part that matters.' },
          { text: 'Add "copy amounts exactly" to the prompt.', points: 10, why: 'Fewer mistakes, but no guarantee.' },
          { text: 'Require a second reviewer.', points: 15, why: 'Slow, and two people can both click quickly.' },
          { text: 'Remove amounts from all letters.', points: 15, why: 'Safe, but the customer needs to know the amount.' },
        ],
      },
      explain: 'Check with code what code can check, and point the reviewer at the rest.',
    },
    {
      title: 'Leadership wants more',
      brief: 'After the good start, a director asks: "Why not let it refund small disputes by itself?"',
      evidence: [
        { label: 'Data from three months', lang: 'text', code: `disputes under 25 EUR            31% of all
of these: booked twice           22%   (provable from our records)
          "not received"         49%
          "not my payment"       29%   (possible fraud)
AI category correct              97%` },
      ],
      diagnosis: {
        prompt: 'What is your view?',
        options: [
          { text: 'Payments that were booked twice can be proved from our records, so a rule can refund them. The others need a judgement.', points: 50, why: 'Right. You find the part that is safe, and it does not even need AI to decide.' },
          { text: 'Yes, 97% is good enough.', points: 5, why: 'Three wrong in a hundred, at a point where fraudsters will test you every day.' },
          { text: 'No, never automate refunds.', points: 15, why: 'Careful, but it ignores a case that is easy to prove.' },
          { text: 'Yes, because the amounts are small.', points: 10, why: 'Small amounts repeated many times are a well-known fraud pattern.' },
        ],
      },
      fix: {
        prompt: 'What do you propose?',
        options: [
          { text: 'A rule that refunds proven duplicates under 25 EUR, with a daily limit, a sample review and an off switch.', points: 50, why: 'Best. The decision is exact, the loss is limited, and leadership gets real progress.' },
          { text: 'Let the model decide, with a limit of 25 EUR.', points: 10, why: 'The limit helps, but the model still decides on possible fraud.' },
          { text: 'Ask again in a year.', points: 10, why: 'You lose an easy gain and some trust.' },
          { text: 'Automatic refunds for one team first.', points: 20, why: 'A small start is good. The question of what can be proved is still open.' },
        ],
      },
      explain: 'Look for the part that you can prove, and automate that with a rule.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
