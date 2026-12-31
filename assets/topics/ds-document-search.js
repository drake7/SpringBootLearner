// Distributed systems: a distributed document search built with scatter and gather, TF-IDF, slow workers and partial results.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const COORD = { id: 'coord', lane: 'side', label: 'Coordinator', sub: 'splits the work, merges answers' };

const SCENARIOS = [
  {
    id: 'one', label: 'One machine',
    intro: 'A search over 40 million documents on one server. For each search it looks into every document.',
    nodes: [
      { id: 'q', label: '"card refund rules"' },
      { id: 'scan', label: 'read all', sub: '40 million documents' },
      { id: 'score', label: 'score each one' },
      { id: 'slow', label: '80 seconds', sub: 'per search' },
      COORD,
    ],
    steps: [
      { node: 'q', text: 'The user wants the documents that fit best, not every one that contains a word.' },
      { node: 'scan', text: 'The server reads 500,000 documents per second.' },
      { node: 'score', text: 'It gives each document a number for how well it fits.' },
      { node: 'slow', text: '40 million ÷ 500,000 = 80 seconds.', kind: 'bad' },
      { node: 'coord', text: 'The documents do not depend on each other, so the work can be shared.' },
    ],
    outcome: { text: '80 seconds per search', ok: false, facts: [['Limit', 'one machine'], ['Good news', 'easy to split']] },
  },
  {
    id: 'scatter', label: 'Split and merge',
    intro: 'Eight workers each hold 5 million documents, with an index from word to documents.',
    nodes: [
      { id: 'q', label: 'query arrives' },
      { id: 'send', label: 'ask all 8', sub: 'at the same time' },
      { id: 'work', label: 'each finds its best 10', sub: 'in its own part' },
      { id: 'merge', label: '80 results', sub: 'keep the best 10' },
      COORD,
    ],
    steps: [
      { node: 'q', text: 'One node takes the request and becomes the coordinator.' },
      { node: 'send', text: 'It sends the query to all workers in parallel (scatter).' },
      { node: 'work', text: 'Each worker uses its index and returns only its 10 best documents.' },
      { node: 'merge', text: 'The best 10 overall must be among these 80 (gather).', kind: 'ok' },
      { node: 'coord', text: 'The total time is that of the slowest worker plus the merge.', kind: 'tx' },
    ],
    outcome: { text: 'Best 10 out of 80 candidates', ok: true, facts: [['Pattern', 'scatter and gather'], ['Time', 'the slowest worker']] },
  },
  {
    id: 'idf', label: 'Which words matter?',
    intro: 'The query is "the refund". One document has "the" 50 times, another has "refund" 5 times.',
    nodes: [
      { id: 'tf', label: 'how often here?', sub: 'term frequency' },
      { id: 'df', label: 'in how many documents?', sub: 'document frequency' },
      { id: 'weight', label: 'rare words count more' },
      { id: 'rank', label: 'refund wins' },
      COORD,
    ],
    steps: [
      { node: 'tf', text: 'If you only count words, the document with 50 times "the" wins.', kind: 'warn' },
      { node: 'df', text: '"the" is in nearly all documents, "refund" in 1 of 1,000.' },
      { node: 'coord', text: 'Each worker knows only its own part. So the counts are added up over all workers first.', kind: 'tx' },
      { node: 'weight', text: 'Weight = log(all documents ÷ documents with the word). It is 0 for a word that is everywhere.' },
      { node: 'rank', text: 'The document about refunds comes first.', kind: 'ok' },
    ],
    outcome: { text: 'Rare words decide the ranking', ok: true, facts: [['Name', 'TF-IDF'], ['Used today', 'BM25, an improved version']] },
  },
  {
    id: 'slow', label: 'One slow worker',
    intro: 'Seven workers answer in 40 ms. The eighth has a bad disk and needs 3 seconds.',
    nodes: [
      { id: 'seven', label: '7 answers', sub: 'after 40 ms' },
      { id: 'wait', label: 'waiting', sub: 'for number 8' },
      { id: 'copy', label: 'ask a replica', sub: 'after 100 ms' },
      { id: 'part', label: 'or answer without it', sub: 'and say so' },
      COORD,
    ],
    steps: [
      { node: 'seven', text: 'Most of the answer is there almost at once.' },
      { node: 'wait', text: 'If the coordinator waits for all of them, the user waits 3 seconds.', kind: 'bad' },
      { node: 'copy', text: 'Each part has a second copy, which can be asked when the first one is late.' },
      { node: 'part', text: 'If that is late too, answer with 7 of 8 parts and mark the result as incomplete.' },
      { node: 'coord', text: 'More workers mean more chances for a slow one. Plan for it.', kind: 'ok' },
    ],
    outcome: { text: 'Answer in time, maybe incomplete', ok: true, facts: [['Deadline', 'for the whole request'], ['Replica', 'a second chance']] },
  },
];

export const lesson = {
  prefix: 'dssearch',
  description: 'Distributed systems: building a distributed document search. Scatter and gather, inverted index, TF-IDF ranking across shards, slow workers, replicas and partial results.',
  versions: ['Distributed systems', 'Java 25'],
  basics: {
    what: [
      'Searching a very large set of documents is a good first distributed program: the work splits well, and the answers are easy to combine.',
      'The pattern is called scatter and gather. Ask all workers at once, then merge what they return. Elasticsearch works this way.',
    ],
    how: [
      'Divide the documents over the workers. Each part is a shard.',
      'Each worker builds an inverted index: for every word, the documents that contain it.',
      'A coordinator sends the query to all shards.',
      'Each shard returns its best 10. The coordinator merges them.',
      'Set a deadline and have a second copy of each shard, because one of them will be slow.',
    ],
    terms: [
      ['Shard', 'One part of the data.'],
      ['Inverted index', 'Word to list of documents, like the index of a book.'],
      ['TF', 'How often a word occurs in one document.'],
      ['IDF', 'How rare a word is over all documents.'],
      ['Coordinator', 'The node that splits the request and merges the results.'],
    ],
    example: {
      title: 'An inverted index', lang: 'text',
      code: `doc 1: "refund for a card payment"
doc 2: "card limits"

card    -> 1, 2
limits  -> 2
payment -> 1
refund  -> 1`,
    },
    readMore: [
      { title: 'Reading and writing documents', url: 'https://www.elastic.co/docs/deploy-manage/distributed-architecture/reading-and-writing-documents', note: 'Elasticsearch: how a search runs across shards' },
    ],
  },
  sayIt: 'I split the documents into shards, and each worker keeps an inverted index for its shard. For a search, a coordinator sends the query to all shards in parallel. Each one returns only its best ten, and the coordinator merges them, because the overall best ten must be among those. To rank, I give rare words more weight, and the counts behind that have to come from all shards, or scores would not be comparable. The response is as slow as the slowest shard, so each request has a deadline, each shard has a replica, and a late shard leads to a partial result that is marked as such. In production I would use Elasticsearch or OpenSearch.',
  demoTitle: 'Search 40 million documents',
  demoIntro: 'From one machine to eight, then with ranking and a slow worker.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Distributed search scenarios'),
  code: [
    {
      label: 'Scatter and gather in Java',
      note: 'One virtual thread per shard. Shards that miss the deadline are left out.',
      code: `record Hit(String docId, double score) {}
record Result(List<Hit> hits, boolean complete) {}

Result search(String query) throws InterruptedException {
    try (var pool = Executors.newVirtualThreadPerTaskExecutor()) {
        List<Callable<List<Hit>>> calls = shards.stream()
            .<Callable<List<Hit>>>map(s -> () -> s.top10(query)).toList();
        List<Hit> all = new ArrayList<>();
        boolean complete = true;
        // cancels everything that is not done after 300 ms
        for (Future<List<Hit>> f : pool.invokeAll(calls, 300, TimeUnit.MILLISECONDS)) {
            if (f.state() == Future.State.SUCCESS) all.addAll(f.resultNow());
            else complete = false;
        }
        all.sort(Comparator.comparingDouble(Hit::score).reversed());
        return new Result(all.stream().limit(10).toList(), complete);
    }
}`,
    },
    {
      label: 'TF-IDF',
      code: `// documents: all documents on all shards
double score(List<String> query, Map<String, Integer> countInDoc, int docLength,
             Map<String, Long> docsWithWord, long documents) {
    double score = 0;
    for (String word : query) {
        long df = docsWithWord.getOrDefault(word, 0L);
        if (df == 0) continue;
        double tf = countInDoc.getOrDefault(word, 0) / (double) docLength;
        score += tf * Math.log((double) documents / df);
    }
    return score;
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Twice as many shards means half the time.', right: 'Only until merging and the slowest shard dominate. Every extra shard adds a chance for a delay.' },
    { wrong: 'Each shard can return its single best result.', right: 'All ten best could be on the same shard. Each one has to return ten.' },
    { wrong: 'Page 1,000 costs the same as page 1.', right: 'Every shard has to send its best 10,000 results. Deep paging is expensive in a distributed search.' },
    { wrong: 'If one shard fails, the search fails.', right: 'You can return the rest and say that it is incomplete. For search that is usually better.' },
  ],
  followUps: [
    { q: 'How do you add documents?', a: 'Send each one to the shard that a hash of its id selects, and then to the replicas of this shard. It becomes searchable after a short delay.' },
    { q: 'Why not split by word instead of by document?', a: 'A query with three words would then need lists from three machines, and long lists would travel over the network. Common words would also overload one machine.' },
    { q: 'What are replicas good for here?', a: 'They keep the shard available when a machine fails, and they share the search load.' },
    { q: 'Which other problems fit scatter and gather?', a: 'Price comparison over many airlines, counting in parallel, or any question where each part can be answered alone and the answers can be merged.' },
  ],
  quiz: [
    {
      q: 'You want the best 10 results from 8 shards. How many must each shard return?',
      options: ['1', '2', '8', '10'],
      answer: 3, explain: 'All ten could be on one shard, so each one returns its own best ten.',
    },
    {
      q: 'What determines how long a scatter and gather search takes?',
      options: ['The average shard', 'The slowest shard', 'The fastest shard', 'The number of results'],
      answer: 1, explain: 'The coordinator has to wait for the last answer, or stop at a deadline.',
    },
    {
      q: 'A word is in every document. What is its IDF weight, log(N/df)?',
      options: ['0', '1', 'N', 'It is not defined'],
      answer: 0, explain: 'log(1) is 0. The word does not help to tell documents apart.',
    },
    {
      q: 'One shard misses the 300 ms deadline. What is a sensible answer for a search page?',
      options: ['An error page', 'Wait for 30 seconds', 'The results of the other shards, marked as incomplete', 'An empty list'],
      answer: 2, explain: 'Most of the answer in time is usually more useful than all of it too late.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
