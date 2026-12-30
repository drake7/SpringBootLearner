// AI engineering: retrieval (RAG), chunks, permissions, sources and measuring search.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const IDX = { id: 'idx', lane: 'side', label: 'Search index', sub: 'policy documents in pieces' };

const SCENARIOS = [
  {
    id: 'index', label: 'Prepare the documents',
    intro: 'The bank has 3,000 pages of policies. They change every week.',
    nodes: [
      { id: 'doc', label: 'policy document', sub: 'version, country, access' },
      { id: 'cut', label: 'cut into chunks', sub: 'one topic each' },
      { id: 'ctx', label: 'add context', sub: 'title and section' },
      { id: 'emb', label: 'embedding', sub: 'meaning as numbers' },
      IDX,
    ],
    steps: [
      { node: 'doc', text: 'Keep the facts about the document: version, valid dates, country, and who may read it.' },
      { node: 'cut', text: 'Cut it at headings, so one piece holds one complete rule.' },
      { node: 'ctx', text: 'Add the title to each piece. "The limit is 500" means nothing alone.' },
      { node: 'emb', text: 'An embedding model turns each piece into numbers. Similar meanings get similar numbers.' },
      { node: 'idx', text: 'Text, numbers and the facts about the document are stored together.', kind: 'tx' },
    ],
    outcome: { text: 'Small pieces that make sense alone', ok: true, facts: [['When a policy changes', 'replace its pieces'], ['Keep', 'the source of each piece']] },
  },
  {
    id: 'ask', label: 'Answer a question',
    intro: 'An employee asks: "Can a customer in Germany dispute a payment after 10 weeks?"',
    nodes: [
      { id: 'q', label: 'question' },
      { id: 'filter', label: 'filter first', sub: 'Germany, valid today' },
      { id: 'top', label: 'best 6 pieces', sub: 'by words and by meaning' },
      { id: 'answer', label: 'answer + sources', sub: 'policy 14, section 3' },
      IDX,
    ],
    steps: [
      { node: 'q', text: 'The model does not know the policy of this bank.' },
      { node: 'filter', text: 'Hard limits such as country, date and access are filters, not guesses.' },
      { node: 'idx', text: 'The index is searched by exact words and by meaning.', kind: 'tx' },
      { node: 'top', text: 'The six best pieces go into the request.' },
      { node: 'answer', text: 'The answer names its sources, so the employee can check them.', kind: 'ok' },
    ],
    outcome: { text: 'An answer with sources', ok: true, facts: [['If nothing fits', 'say "I did not find this"'], ['Search', 'words + meaning']] },
  },
  {
    id: 'old', label: 'The old policy wins',
    intro: 'The limit changed from 300 to 500 in October. Both versions are in the index.',
    nodes: [
      { id: 'q', label: '"What is the limit?"' },
      { id: 'both', label: 'two pieces', sub: '2025: 300, 2026: 500' },
      { id: 'pick', label: 'model picks 300' },
      { id: 'cust', label: 'customer', sub: 'gets a wrong limit' },
      IDX,
    ],
    steps: [
      { node: 'q', text: 'A simple question.' },
      { node: 'idx', text: 'The old text matches the question slightly better.', kind: 'warn' },
      { node: 'both', text: 'Nothing in the pieces says which one is valid.' },
      { node: 'pick', text: 'The answer is faithful to its source. The source is out of date.', kind: 'bad' },
      { node: 'cust', text: 'This looks like a model fault. It is a data fault.', kind: 'bad' },
    ],
    outcome: { text: 'Right quote, old document', ok: false, facts: [['Fix', 'valid-from and valid-to as filters'], ['Also', 'delete or mark old versions']] },
  },
  {
    id: 'acl', label: 'A secret document',
    intro: 'A branch employee asks about planned job cuts. A board paper is in the same index.',
    nodes: [
      { id: 'q', label: 'employee asks' },
      { id: 'hit', label: 'board paper found' },
      { id: 'prompt', label: '"do not reveal"', sub: 'in the prompt' },
      { id: 'leak', label: 'summary shown' },
      IDX,
    ],
    steps: [
      { node: 'q', text: 'The question matches the board paper very well.' },
      { node: 'idx', text: 'The search does not know who is asking.', kind: 'warn' },
      { node: 'hit', text: 'The paper is now in the request.' },
      { node: 'prompt', text: 'An instruction asks the model to keep it secret. That is not a lock.' },
      { node: 'leak', text: 'With a second, cleverer question the content comes out.', kind: 'bad' },
    ],
    outcome: { text: 'The search ignored permissions', ok: false, facts: [['Fix', 'filter by access before the search'], ['Rule', 'the model sees only what the user may see']] },
  },
];

export const lesson = {
  prefix: 'airag',
  description: 'Retrieval-augmented generation for a bank: chunking policies, search by words and meaning, valid dates and permissions as filters, sources, and measuring retrieval on its own.',
  versions: ['Spring AI 2.1'],
  basics: {
    what: [
      'Retrieval means: search your own documents first, then give the best pieces to the model together with the question. It is often called RAG, retrieval-augmented generation.',
      'Use it when the answer is in your documents, there are too many to send every time, and they change.',
    ],
    how: [
      'Cut the documents into pieces, each about one topic.',
      'Store each piece with its source, dates and access rights.',
      'For a question, filter by the hard limits first. Then search by words and by meaning.',
      'Send the best pieces and ask for an answer with sources.',
      'Measure the search alone: is the right piece among the ones you sent?',
    ],
    terms: [
      ['RAG', 'Search first, then let the model answer from the results.'],
      ['Chunk', 'A piece of a document that is stored and found on its own.'],
      ['Embedding', 'A list of numbers that stands for the meaning of a text.'],
      ['Vector search', 'Finding texts whose numbers are close to those of the question.'],
      ['Hybrid search', 'Vector search and word search together.'],
      ['Recall', 'How often the right piece is among the results.'],
    ],
    example: {
      title: 'What goes to the model', lang: 'text',
      code: `Answer from the sources only. Name the source id.
If the sources do not answer the question, say so.

<source id="policy-14#3" valid_from="2026-10-01">
Card disputes, Germany. A customer can ...
</source>
<source id="policy-14#4" valid_from="2026-10-01"> ... </source>

Question: Can a customer in Germany dispute after 10 weeks?`,
    },
    readMore: [
      { title: 'Spring AI: retrieval augmented generation', url: 'https://docs.spring.io/spring-ai/reference/rag/index.html', note: 'Spring AI reference' },
      { title: 'Citations', url: 'https://platform.claude.com/docs/en/build-with-claude/citations', note: 'Claude docs: answers that point to the source text' },
      { title: 'pgvector', url: 'https://github.com/pgvector/pgvector', note: 'vector search in PostgreSQL' },
    ],
  },
  sayIt: 'I use retrieval when the answer is in our documents and they change. First I filter by hard facts: who is asking, which country, which version is valid today. Then I search by words and by meaning, send the best few pieces, and ask for an answer with sources. When an answer is wrong I look at the search first. If the right piece was not in the request, no prompt can fix it. So I measure two things separately: did we find the right piece, and did the answer stay true to it?',
  demoTitle: 'From a policy to an answer',
  demoIntro: 'Preparing, asking, and two faults that look like model faults.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Retrieval scenarios'),
  code: [
    {
      label: 'Search with filters',
      bad: { title: 'Search everything', code: `List<Document> hits = store.similaritySearch(question);` },
      good: { title: 'Only what is valid and allowed', code: `var b = new FilterExpressionBuilder();
var allowed = b.and(
        b.eq("country", user.country()),
        b.and(b.eq("current", true),
              b.in("access", user.groups().toArray())));

List<Document> hits = store.similaritySearch(SearchRequest.builder()
        .query(question)
        .topK(6)
        .filterExpression(allowed.build())
        .build());
if (hits.isEmpty()) return Answer.notFound();` },
    },
    {
      label: 'Measure the search',
      note: '100 questions with the known right piece are enough to start. No model call is needed.',
      code: `double recallAt(int k, List<Example> examples) {
    long found = examples.stream()
            .filter(e -> search(e.question(), k).stream()
                    .anyMatch(d -> d.getId().equals(e.rightPieceId())))
            .count();
    return (double) found / examples.size();
}
// recall@6 = 0.71 means: 29 of 100 answers cannot be right.
// Fix the search before you touch the prompt.`,
    },
    {
      label: 'One table can be enough', lang: 'text',
      note: 'PostgreSQL with pgvector. You may not need a separate vector database.',
      code: `CREATE TABLE policy_piece (
  id          text PRIMARY KEY,          -- policy-14#3
  body        text NOT NULL,
  country     text NOT NULL,
  valid_from  date NOT NULL,
  valid_to    date,
  access      text NOT NULL,             -- group that may read it
  embedding   vector(1024) NOT NULL      -- size of your embedding model
);`,
    },
  ],
  misconceptions: [
    { wrong: 'RAG stops hallucinations.', right: 'It makes them rarer. The model can still misread a source, and the search can return the wrong one.' },
    { wrong: 'We need a special vector database.', right: 'For many company data sets PostgreSQL with pgvector is enough. Begin with what your team already runs.' },
    { wrong: 'Search by meaning is always better than search by words.', right: 'It is weak on exact terms such as error codes, product names and "section 675". Use both.' },
    { wrong: 'More pieces in the request give better answers.', right: 'Extra pieces cost tokens and can mislead. Find the smallest number that keeps recall high.' },
  ],
  followUps: [
    { q: 'When do you not need retrieval?', a: 'When everything fits in the request. A few documents can simply be sent each time, and prompt caching makes this cheap. It is also simpler to debug.' },
    { q: 'How do you keep the index fresh?', a: 'Update it from the event that publishes a policy, and compare the index with the source each night. Alert on pieces whose document no longer exists.' },
    { q: 'What about questions such as "how many disputes last month"?', a: 'That is a query over data, not a search in text. Give the model a tool that calls a reporting endpoint.' },
  ],
  review: [
    {
      title: 'The assistant quotes an old fee',
      brief: 'Customers are told that a transfer costs 3 euros. It has been free since July.',
      evidence: [
        { label: 'Pieces sent to the model', lang: 'text', code: `fees-2024#2  score 0.89  "Transfers cost 3 euros."
fees-2026#2  score 0.87  "Transfers are free."` },
        { label: 'Answer', lang: 'text', code: `A transfer costs 3 euros. [fees-2024#2]` },
      ],
      diagnosis: {
        prompt: 'What is the cause?',
        options: [
          { text: 'Expired documents are still searched, and nothing marks them as expired.', points: 50, why: 'Right. The model quoted its source correctly.' },
          { text: 'The model invented the fee.', points: 0, why: 'The fee is in the first piece, word for word.' },
          { text: 'The embedding model is bad.', points: 10, why: 'Both texts are about the same topic. Similar scores are expected.' },
          { text: 'The prompt does not ask for sources.', points: 0, why: 'The answer names its source.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Store valid dates, filter by today before searching, and add this question to the test set.', points: 50, why: 'Best. An expired text can no longer be found.' },
          { text: 'Tell the model to prefer newer documents.', points: 20, why: 'It helps when both are present. The new one may not be among the results.' },
          { text: 'Send 30 pieces instead of 6.', points: 5, why: 'More old text, higher cost.' },
          { text: 'Delete the 2024 file by hand.', points: 25, why: 'It fixes this fee. The next change brings the problem back.' },
        ],
      },
      explain: 'Validity is a fact, so make it a filter.',
    },
    {
      title: 'Weeks of prompt work, no progress',
      brief: 'A team has rewritten the prompt nine times. Correct answers stay at about 70%.',
      evidence: [
        { label: 'Measurement', lang: 'text', code: `correct answers           70 of 100
right piece in top 6      72 of 100
correct when piece found  70 of 72` },
      ],
      diagnosis: {
        prompt: 'Where is the limit?',
        options: [
          { text: 'In the search: 28 questions never get the right piece.', points: 50, why: 'Right. With the right piece, 70 of 72 answers are correct.' },
          { text: 'In the prompt.', points: 0, why: 'At most 2 answers could improve there.' },
          { text: 'In the model.', points: 5, why: 'It does well when it gets the right text.' },
          { text: 'The test set is too small to say anything.', points: 10, why: 'More examples help, but this gap is large enough to act on.' },
        ],
      },
      fix: {
        prompt: 'What is the next step?',
        options: [
          { text: 'Read the 28 misses, then fix the pieces and add word search. Track recall.', points: 50, why: 'Best. Look at the failures, then change the part that fails.' },
          { text: 'Try a larger model.', points: 5, why: 'It cannot quote text that it never receives.' },
          { text: 'Rewrite the prompt a tenth time.', points: 0, why: 'The numbers say that this will not help.' },
          { text: 'Raise the number of pieces to 20 and measure recall.', points: 30, why: 'A quick and useful experiment, but read the misses as well.' },
        ],
      },
      explain: 'Measure search and answer separately, then work on the weaker one.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
