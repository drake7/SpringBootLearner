// System design case: search suggestions (typeahead). Precomputed prefixes, a data pipeline,
// trending terms and client behaviour.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const INDEX = { id: 'index', lane: 'side', label: 'Prefix table', sub: 'prefix → best 10' };

const SCENARIOS = [
  {
    id: 'like', label: 'Search while typing',
    intro: 'The first version asks the database on every key press. There are 50 million different searches.',
    nodes: [
      { id: 'key', label: 'types "ja"', sub: '2 requests' },
      { id: 'match', label: "LIKE 'ja%'", sub: '400,000 matches' },
      { id: 'sort', label: 'sort by count', sub: 'keep 10' },
      { id: 'late', label: '600 ms', sub: 'the user has moved on' },
      INDEX,
    ],
    steps: [
      { node: 'key', text: 'Each letter sends a request.' },
      { node: 'match', text: 'An index finds the matches quickly, but there are very many for a short prefix.', kind: 'warn' },
      { node: 'sort', text: 'All of them must be compared to find the most popular ten.', kind: 'bad' },
      { node: 'late', text: 'By now the user has typed "java sp".', kind: 'bad' },
      { node: 'index', text: 'The answer for "ja" is the same for everyone and rarely changes. So calculate it in advance.' },
    ],
    outcome: { text: 'Too slow for typing', ok: false, facts: [['Goal', 'under 100 ms for the user'], ['Worst', 'the shortest prefixes']] },
  },
  {
    id: 'lookup', label: 'Look up the answer',
    intro: 'Now a table holds the best ten suggestions for each prefix.',
    nodes: [
      { id: 'key', label: 'types "jav"', sub: 'waits 100 ms' },
      { id: 'edge', label: 'browser or CDN', sub: 'maybe cached' },
      { id: 'svc', label: 'suggest service', sub: 'data in memory' },
      { id: 'list', label: '10 suggestions', sub: 'java, java 25, …' },
      INDEX,
    ],
    steps: [
      { node: 'key', text: 'The app waits until the user pauses for 100 ms, which saves many requests.' },
      { node: 'edge', text: 'Common prefixes are cached for some minutes, close to the user.' },
      { node: 'svc', text: 'Otherwise the service answers from memory.' },
      { node: 'index', text: 'One lookup: "jav" gives a finished list. Nothing is sorted now.', kind: 'tx' },
      { node: 'list', text: 'The list appears in a few milliseconds plus the network time.', kind: 'ok' },
    ],
    outcome: { text: 'One lookup, no sorting', ok: true, facts: [['Reads', 'about 7,000/s'], ['Trade', 'more memory, less work']] },
  },
  {
    id: 'build', label: 'Build the table',
    intro: '100 million searches a day have to become a table of prefixes.',
    nodes: [
      { id: 'log', label: 'search log', sub: 'one line per search' },
      { id: 'count', label: 'count', sub: 'per phrase, 30 days' },
      { id: 'clean', label: 'filter', sub: 'rare, private, offensive' },
      { id: 'top', label: 'best 10 per prefix' },
      INDEX,
    ],
    steps: [
      { node: 'log', text: 'Searches are written to a log. The live service is not involved.' },
      { node: 'count', text: 'A batch job counts each phrase, and recent days count more.' },
      { node: 'clean', text: 'Phrases that few people searched for are dropped. They may contain names or card numbers.', kind: 'warn' },
      { node: 'top', text: '"java" adds to "j", "ja", "jav" and "java". Each prefix keeps its best ten.' },
      { node: 'index', text: 'A complete new version is built next to the old one, and then the service switches over.', kind: 'ok' },
    ],
    outcome: { text: 'New table every night', ok: true, facts: [['Bad build', 'switch back to the old version'], ['Size', 'limit prefixes to about 20 letters']] },
  },
  {
    id: 'trend', label: 'Breaking news',
    intro: 'At 14:00 something happens, and a million people search for a word that nobody searched for yesterday.',
    nodes: [
      { id: 'news', label: 'new word', sub: 'not in the table' },
      { id: 'stream', label: 'stream job', sub: 'counts the last hour' },
      { id: 'small', label: 'trending table', sub: 'small, new each minute' },
      { id: 'mix', label: 'service mixes both' },
      INDEX,
    ],
    steps: [
      { node: 'news', text: 'The nightly table would show the word tomorrow.' },
      { node: 'index', text: 'It stays unchanged during the day.' },
      { node: 'stream', text: 'A stream job counts searches from the last hour and looks for sudden growth.' },
      { node: 'small', text: 'Only a few thousand rising phrases are kept.' },
      { node: 'mix', text: 'The service merges the two short lists for each request.', kind: 'ok' },
    ],
    outcome: { text: 'Trending words within minutes', ok: true, facts: [['Slow path', 'exact, every night'], ['Quick path', 'rough, every minute']] },
  },
  {
    id: 'race', label: 'Answers in the wrong order',
    intro: 'A user types "ca" and then "cat". The answer for "ca" arrives last.',
    nodes: [
      { id: 'r1', label: 'asks "ca"', sub: 'slow answer' },
      { id: 'r2', label: 'asks "cat"', sub: 'quick answer' },
      { id: 'show', label: 'shows cat list' },
      { id: 'over', label: 'shows ca list', sub: 'too late' },
      INDEX,
    ],
    steps: [
      { node: 'r1', text: 'The first request takes a slow way through the network.' },
      { node: 'r2', text: 'The second one is sent a moment later.' },
      { node: 'index', text: 'Both answers are right, each for its own question.' },
      { node: 'show', text: 'The list for "cat" is shown.' },
      { node: 'over', text: 'Then the old answer arrives and replaces it.', kind: 'bad' },
    ],
    outcome: { text: 'Old answer replaces the new one', ok: false, facts: [['Fix', 'cancel old requests'], ['Or', 'ignore answers that do not match the text']] },
  },
];

export const lesson = {
  prefix: 'sdtype',
  description: 'System design case study: typeahead search suggestions. Precomputed top results per prefix, the counting pipeline, trending phrases, caching, privacy and client behaviour.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design the list of suggestions that appears while somebody types in a search box.',
      'It has to feel instant. The way to get there is to do all the work before the user types.',
    ],
    how: [
      'Agree on the scope: ten suggestions per prefix, by popularity, one language. Leave out personal results and typing mistakes.',
      'Estimate: 100M searches per day × 6 requests = 600M, about 7,000 per second, and about 21,000 at peak.',
      'Two separate parts: a quick service that looks up answers, and a slow pipeline that prepares them.',
      'Store the best ten for each prefix.',
      'Help from the client: wait for a pause, cache answers, ignore old ones.',
    ],
    terms: [
      ['Prefix', 'The first letters of a word: "ja" for "java".'],
      ['Trie', 'A tree with one letter per step, used to find words by prefix.'],
      ['Top K', 'The K best items, here ten per prefix.'],
      ['Debounce', 'Wait for a short pause before sending.'],
      ['Precompute', 'Do the work in advance and store the result.'],
    ],
    example: {
      title: 'The API and one row', lang: 'text',
      code: `GET /suggest?q=jav      Cache-Control: public, max-age=300

"jav" -> ["java", "java 25", "javascript", "java interview", ...]`,
    },
    readMore: [
      { title: 'Redis sorted sets', url: 'https://redis.io/docs/latest/develop/data-types/sorted-sets/', note: 'Ranked lists and lookups by first letters' },
      { title: 'Big data architectures', url: 'https://learn.microsoft.com/en-us/azure/architecture/databases/guide/big-data-architectures', note: 'Azure Architecture Center: batch and speed paths' },
    ],
  },
  sayIt: 'People notice anything slower than about 100 milliseconds while typing, so I do no work at request time. A nightly job counts searches from the last 30 days, removes rare and unwanted phrases, and stores the best ten for each prefix. The service keeps that table in memory, and a request is one lookup. A small stream job adds phrases that are rising right now. The table is split by prefix if it does not fit on one machine, and short prefixes are cached in the CDN. The client waits for a short pause, and ignores answers that no longer match the text. If the service is down, search itself still works.',
  demoTitle: 'Ten suggestions in a few milliseconds',
  demoIntro: 'See the slow way, the fast way, and how the data gets there.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Typeahead scenarios'),
  code: [
    {
      label: 'Build the best 10 per prefix',
      code: `Map<String, List<String>> build(List<Phrase> phrases) {     // Phrase(text, count)
    Map<String, List<String>> table = new HashMap<>();
    phrases.stream()
        .sorted(Comparator.comparingLong(Phrase::count).reversed())
        .forEach(p -> {
            int max = Math.min(20, p.text().length());
            for (int i = 1; i <= max; i++) {
                var best = table.computeIfAbsent(p.text().substring(0, i), k -> new ArrayList<>());
                if (best.size() < 10) best.add(p.text());   // most popular come first
            }
        });
    return table;
}`,
    },
    {
      label: 'Client: only the latest answer', lang: 'text',
      bad: { title: 'Whoever answers last wins', code: `input.oninput = async () => {
  const r = await fetch('/suggest?q=' + encodeURIComponent(input.value));
  show(await r.json());
};` },
      good: { title: 'Pause, cancel, ignore errors', code: `let timer, request;
input.oninput = () => {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    request?.abort();
    request = new AbortController();
    try {
      const r = await fetch('/suggest?q=' + encodeURIComponent(input.value),
        { signal: request.signal });
      show(await r.json());
    } catch { /* cancelled or failed: keep the box usable */ }
  }, 100);
};` },
    },
    {
      label: 'Size estimate', lang: 'text',
      code: `5,000,000 phrases kept after filtering
x about 8 new prefixes each      = 40,000,000 prefixes
x 10 ids of 4 bytes, plus the key = about 60 bytes
                                 = about 2.4 GB: fits in memory`,
    },
  ],
  misconceptions: [
    { wrong: 'You must use a trie.', right: 'A trie saves memory. A plain map from prefix to list is simpler, just as quick, and easy to split over machines.' },
    { wrong: 'Suggestions must include searches from one second ago.', right: 'A nightly table plus a small trending list is enough for almost everyone.' },
    { wrong: 'Every search can become a suggestion.', right: 'People type private things into search boxes. Only suggest phrases that many different users searched for.' },
    { wrong: 'If suggestions fail, show an error.', right: 'Show nothing. The user can still type and search.' },
  ],
  followUps: [
    { q: 'How do you split the table over several machines?', a: 'By a hash of the prefix, so that the load is even. Splitting by first letter gives very uneven parts. The busiest short prefixes are cached anyway.' },
    { q: 'How do you handle typing mistakes?', a: 'Offer corrections from a separate step when a prefix has few results. Allowing one wrong letter makes the search much larger, so do it only when needed.' },
    { q: 'How would you make it personal?', a: 'Keep the last searches of a user on the device, and show matching ones above the common list. The server then needs no personal data for this.' },
    { q: 'How do you remove an offensive suggestion at once?', a: 'Keep a block list that the service checks on every answer. The nightly job then leaves the phrase out for good.' },
  ],
  review: [
    {
      title: 'Somebody\'s name in the suggestions',
      brief: 'Typing "mar" suggests a full name with a home address. A newspaper writes about it.',
      evidence: [
        { label: 'Job rule', lang: 'text', code: `count searches per phrase, last 30 days
keep if count >= 5` },
        { label: 'Search log', lang: 'text', code: `maria example, 12 sample street    count 9    users 1` },
      ],
      diagnosis: {
        prompt: 'Why did it get through?',
        options: [
          { text: 'The job counts searches, not different people. One user searched for it nine times.', points: 50, why: 'Right. A phrase used by one person is not popular, and it may be private.' },
          { text: 'The table is too old.', points: 0, why: 'A newer table would contain it as well.' },
          { text: 'The service was hacked.', points: 0, why: 'The rule explains the result.' },
          { text: 'The limit of 5 is too low.', points: 25, why: 'A higher limit helps, but one eager user can still pass it.' },
        ],
      },
      fix: {
        prompt: 'What do you do?',
        options: [
          { text: 'Block the phrase now, then require many different users per phrase and filter patterns such as addresses and card numbers.', points: 50, why: 'Best. It fixes today and changes the rule that let it through.' },
          { text: 'Remove the phrase from the table by hand.', points: 15, why: 'The next nightly run adds it again.' },
          { text: 'Switch suggestions off.', points: 10, why: 'Safe for an hour, but not a fix.' },
          { text: 'Raise the limit to 10 searches.', points: 10, why: 'One user can also search eleven times.' },
        ],
      },
      explain: 'Count different users, filter private data, and keep a block list for emergencies.',
    },
    {
      title: 'Traffic is six times higher than planned',
      brief: 'The suggest service was planned for 7,000 requests per second. It gets 42,000, and most answers are never seen.',
      evidence: [
        { label: 'Requests of one user', lang: 'log', code: `10:00:00.010 q=s
10:00:00.090 q=sp
10:00:00.160 q=spr
10:00:00.250 q=spri
10:00:00.330 q=sprin
10:00:00.400 q=spring` },
        { label: 'Response header', lang: 'text', code: `Cache-Control: no-store` },
      ],
      diagnosis: {
        prompt: 'Where does the load come from?',
        options: [
          { text: 'The client sends a request for every letter, and nothing may be cached.', points: 50, why: 'Right. Six requests in 400 ms, and only the last one matters.' },
          { text: 'A bot attacks the service.', points: 10, why: 'The log shows a normal person typing.' },
          { text: 'The table is too large.', points: 5, why: 'That affects memory, not the number of requests.' },
          { text: 'The load balancer sends requests twice.', points: 0, why: 'Each request has a different text.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Wait for a pause of about 100 ms before sending, and allow public caching for a few minutes.', points: 50, why: 'Best. Fast typing causes one request, and common prefixes never reach you.' },
          { text: 'Add six times more servers.', points: 10, why: 'You would pay for answers that nobody sees.' },
          { text: 'Start suggesting after 5 letters.', points: 15, why: 'Less traffic, but much less useful.' },
          { text: 'Rate limit each user to one request per second.', points: 15, why: 'Suggestions would then be missing while typing.' },
        ],
      },
      explain: 'The cheapest request is the one that the client does not send.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
