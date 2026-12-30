// AI engineering: prompts as versioned, reviewed and tested code.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const EVAL = { id: 'eval', lane: 'side', label: 'Test set', sub: '200 real, anonymised examples' };

const SCENARIOS = [
  {
    id: 'vague', label: 'A vague prompt',
    intro: 'The prompt is one line: "Answer the customer\'s complaint."',
    nodes: [
      { id: 'prompt', label: 'one-line prompt' },
      { id: 'fill', label: 'model fills the gaps', sub: 'tone, length, policy' },
      { id: 'reply', label: 'kind, long reply', sub: '"We will refund you"' },
      { id: 'risk', label: 'a promise', sub: 'nobody approved' },
      EVAL,
    ],
    steps: [
      { node: 'prompt', text: 'It does not say who is writing, for whom, or what is allowed.' },
      { node: 'fill', text: 'The model has to guess everything you left out.', kind: 'warn' },
      { node: 'reply', text: 'A refund sounds helpful, so it offers one.' },
      { node: 'risk', text: 'The bank has now promised money in writing.', kind: 'bad' },
      { node: 'eval', text: 'Nobody noticed before launch, because there was no test set.', kind: 'bad' },
    ],
    outcome: { text: 'The model decided your policy', ok: false, facts: [['Missing', 'role, limits, format'], ['Fix', 'say what a new colleague would need']] },
  },
  {
    id: 'clear', label: 'A clear prompt',
    intro: 'The same task, with the information a new colleague would ask for.',
    nodes: [
      { id: 'why', label: 'purpose', sub: 'who reads it, and why' },
      { id: 'rules', label: 'rules', sub: 'with reasons' },
      { id: 'ex', label: 'examples', sub: 'two good replies' },
      { id: 'data', label: 'data', sub: 'clearly marked' },
      EVAL,
    ],
    steps: [
      { node: 'why', text: '"You draft replies for the complaints team. A person edits and sends them."' },
      { node: 'rules', text: '"Never promise a refund, because only the disputes team can approve one."' },
      { node: 'ex', text: 'Two short examples show the tone and the length.' },
      { node: 'data', text: 'The complaint sits between tags, so it cannot be confused with the instructions.' },
      { node: 'eval', text: '193 of 200 drafts are acceptable. Now you have a number to improve.', kind: 'ok' },
    ],
    outcome: { text: '193 of 200 drafts acceptable', ok: true, facts: [['Reasons help', 'the model can apply a rule to new cases'], ['Examples', 'show format better than words']] },
  },
  {
    id: 'change', label: 'A quick change',
    intro: 'On Friday someone adds "be brief" directly in production.',
    nodes: [
      { id: 'edit', label: 'edit in production', sub: '"be brief"' },
      { id: 'better', label: 'looks better', sub: 'in one try' },
      { id: 'drop', label: 'legal sentence gone', sub: 'in many replies' },
      { id: 'when', label: 'who changed it?', sub: 'no history' },
      EVAL,
    ],
    steps: [
      { node: 'edit', text: 'It is only text, so nobody asks for a review.', kind: 'warn' },
      { node: 'better', text: 'One example looks nicer, and the change stays.' },
      { node: 'drop', text: 'Being brief, the model now leaves out the sentence about complaint rights.', kind: 'bad' },
      { node: 'when', text: 'The team finds out weeks later and cannot see what changed.', kind: 'bad' },
      { node: 'eval', text: 'A test run would have shown the missing sentence in a few minutes.' },
    ],
    outcome: { text: 'An untested prompt change broke a rule', ok: false, facts: [['A prompt is', 'production code'], ['Needs', 'review, tests, version, rollback']] },
  },
  {
    id: 'ship', label: 'The same change, done well',
    intro: 'The prompt is a file in Git, and the test set runs in the build.',
    nodes: [
      { id: 'pr', label: 'pull request', sub: 'complaint-reply v8' },
      { id: 'gate', label: 'build compares', sub: 'v7 with v8' },
      { id: 'fix', label: 'one more rule', sub: 'keep the legal sentence' },
      { id: 'roll', label: 'release to 5%', sub: 'then everyone' },
      EVAL,
    ],
    steps: [
      { node: 'pr', text: 'A colleague can read the difference and ask why.' },
      { node: 'eval', text: 'The test set runs against both versions.', kind: 'tx' },
      { node: 'gate', text: 'The build fails: the legal sentence is missing in 31 of 200 replies.', kind: 'warn' },
      { node: 'fix', text: 'The author adds a rule, and the next run passes.', kind: 'ok' },
      { node: 'roll', text: 'Version 8 goes to 5% of traffic first. Going back is one config change.', kind: 'ok' },
    ],
    outcome: { text: 'Caught by the build, not by customers', ok: true, facts: [['Log with each call', 'prompt version and model'], ['Rollback', 'one setting']] },
  },
];

export const lesson = {
  prefix: 'aiprompt',
  description: 'Write clear prompts and manage them like code: purpose, rules with reasons, examples, separated data, versioning, review, tests in the build and gradual release.',
  versions: ['AI foundations'],
  basics: {
    what: [
      'A prompt is the instruction you give the model. Good prompts are not magic words. They are clear briefs, like the ones you would write for a capable new colleague who knows nothing about your company.',
      'A prompt changes what your product does, so it belongs in Git with a review, tests and a version.',
    ],
    how: [
      'Say what the task is for, and who will read the result.',
      'Give the rules, and the reason for each one that is not obvious.',
      'Show one to three examples of good output.',
      'Mark data clearly, for example with tags, so it is separate from the instructions.',
      'Say what to do when information is missing.',
      'Change one thing at a time, and run the test set after each change.',
    ],
    terms: [
      ['System prompt', 'The lasting instructions. They stay the same for each user.'],
      ['Few-shot', 'Showing a few examples in the prompt.'],
      ['Prompt template', 'A prompt with places for data.'],
      ['Prompt version', 'A number or hash that you log with every call.'],
      ['Regression', 'A change that fixes one case and breaks others.'],
    ],
    example: {
      title: 'complaint-reply.v8.txt', lang: 'text',
      code: `You draft replies for the complaints team of a bank.
A team member edits every draft before it is sent.

Rules
- Do not promise a refund or a date. Only the disputes team can approve them.
- Always tell the customer how to escalate. The law requires it.
- If the complaint is unclear, write one question to ask the customer.

Length: at most 120 words, plain language.

<complaint>
{{complaint}}
</complaint>`,
    },
    readMore: [
      { title: 'Prompt engineering overview', url: 'https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview', note: 'Claude docs' },
    ],
  },
  sayIt: 'I write a prompt like a brief for a new colleague: the purpose, the rules with their reasons, a couple of examples, and the data clearly marked. Then I treat it as production code. It lives in Git, it has a version, a colleague reviews it, and the build runs it against a set of real examples. We log the prompt version and the model with every call, so we can explain an old answer and roll back with one setting. Most prompt accidents come from a quick edit that looked better in one example.',
  demoTitle: 'From a vague line to a safe release',
  demoIntro: 'Two ways to write a prompt, and two ways to change it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Prompt scenarios'),
  code: [
    {
      label: 'Load a versioned prompt',
      note: 'The version comes from configuration, so a rollback does not need a new build.',
      code: `record Prompt(String name, String version, String text) {}

@Component
class PromptStore {
    private final String version;

    PromptStore(@Value("\${prompts.complaint-reply}") String version) {
        this.version = version;                      // for example v8
    }

    Prompt complaintReply() throws IOException {
        var file = new ClassPathResource("prompts/complaint-reply." + version + ".txt");
        return new Prompt("complaint-reply", version,
                file.getContentAsString(StandardCharsets.UTF_8));
    }
}`,
    },
    {
      label: 'Rules with reasons',
      bad: { title: 'Shouting', lang: 'text', code: `NEVER EVER mention refunds!!!
You are the world's best banking expert.
IMPORTANT: be brief. CRITICAL: be complete.` },
      good: { title: 'Explaining', lang: 'text', code: `Do not promise a refund, because only the disputes
team can approve one. You may explain how to ask for it.

Aim for 120 words. If you must choose, keep the sentence
about complaint rights and shorten the rest.` },
    },
  ],
  misconceptions: [
    { wrong: 'Prompt engineering is a list of secret phrases.', right: 'Clear purpose, rules, examples and data do most of the work. Old tricks often do nothing on current models.' },
    { wrong: 'Capital letters make a rule safe.', right: 'A prompt can only make something likely. If it must never happen, enforce it in code.' },
    { wrong: 'It worked in five tries, so it is ready.', right: 'Five tries say little. Use a test set with normal, rare and difficult cases.' },
    { wrong: 'A prompt that works will work on the next model.', right: 'Models differ. Run the test set again before you switch.' },
  ],
  followUps: [
    { q: 'Should business people be able to edit prompts?', a: 'Yes, they often know the domain best. Give them the same path as code: a change request, the test set and a gradual release.' },
    { q: 'How long should a prompt be?', a: 'As long as it needs to be clear. If it grows by one rule per incident, clean it up: remove rules that conflict and check that the results stay the same.' },
    { q: 'Do you store prompts in a database or in Git?', a: 'Git is my default, because review and history come for free. A database makes sense if non-engineers change them daily, but then you must rebuild review, history and rollback.' },
  ],
  quiz: [
    { q: 'Why give a reason with a rule?', options: ['It makes the request cheaper', 'The API requires it', 'The model can apply it to cases you did not list', 'It stops all mistakes'], answer: 2, explain: 'Knowing why a rule exists helps with new situations, for people and for models.' },
    { q: 'A refund above 500 euros must never happen without approval. Where does this rule belong?', options: ['In code that checks the amount', 'In the system prompt, in capital letters', 'In an example', 'In the user message'], answer: 0, explain: 'A hard limit needs a hard check. The prompt may mention it too, but it cannot guarantee it.' },
    { q: 'Which change needs the test set?', options: ['Only a change of model', 'Only a new feature', 'Only changes longer than ten lines', 'Any change to the prompt or the model'], answer: 3, explain: 'Two words such as "be brief" can remove a legally required sentence.' },
    { q: 'Why put the complaint text between tags?', options: ['Tags are cheaper than text', 'To show what is data and what is instruction', 'The API rejects plain text', 'To encrypt it'], answer: 1, explain: 'It reduces confusion. It is not a security boundary on its own, as the security lesson shows.' },
    { q: 'A customer complains about a reply from March. What do you need to explain it?', options: ['Today\'s prompt', 'The model\'s opinion', 'The prompt version, the model and the input from that call', 'The source code of the model'], answer: 2, explain: 'Without the version you cannot tell what the system was asked to do that day.' },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
