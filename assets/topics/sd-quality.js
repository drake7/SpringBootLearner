// System design: performance, scalability, availability and fault tolerance, and the SLO words.
// The demo pushes load past saturation, scales out, chains dependencies and survives a crash.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const SLO = { id: 'slo', lane: 'side', label: 'SLO', sub: 'p99 < 300 ms, 99.9% success' };

const SCENARIOS = [
  {
    id: 'average', label: 'The average lies',
    intro: 'A payment API reports an average of 80 ms, but users complain that it is slow.',
    nodes: [
      { id: 'avg', label: 'average 80 ms', sub: 'looks fine' },
      { id: 'dist', label: 'distribution', sub: '98% at 50 ms, 2% at 1.55 s' },
      { id: 'page', label: 'checkout page', sub: '10 calls' },
      { id: 'user', label: 'about 18% of pages', sub: 'hit a slow call' },
      SLO,
    ],
    steps: [
      { node: 'avg', text: 'One number for all requests hides how they are spread out.' },
      { node: 'dist', text: 'Most calls take 50 ms, but 2 in 100 take 1.55 s. Together they average 80 ms.', kind: 'warn' },
      { node: 'page', text: 'The checkout page makes 10 of these calls.' },
      { node: 'user', text: 'The chance that at least one is slow is 1 - 0.98^10, about 18%.', kind: 'bad' },
      { node: 'slo', text: 'The p99 is 1.55 s, so the objective is missed. The average never showed it.', kind: 'bad' },
    ],
    outcome: { text: 'p99 misses the target', ok: false, facts: [['Average', '80 ms'], ['p99', '1.55 s']] },
  },
  {
    id: 'saturate', label: 'Past the knee',
    intro: 'One server handles about 500 requests per second. A campaign pushes traffic to 600.',
    nodes: [
      { id: 'in', label: '600 requests/s', sub: 'arriving' },
      { id: 'server', label: 'one server', sub: 'completes 500/s' },
      { id: 'queue', label: 'queue', sub: 'grows by 100 every second' },
      { id: 'wait', label: 'waiting time', sub: '+0.2 s each second' },
      SLO,
    ],
    steps: [
      { node: 'in', text: 'Requests arrive faster than the server can finish them.' },
      { node: 'server', text: 'Throughput stops at 500 per second because the CPU is full.' },
      { node: 'queue', text: 'The remaining 100 per second wait in a queue.', kind: 'warn' },
      { node: 'wait', text: 'After 10 seconds, 1,000 requests are queued, which is 2 seconds of work.', kind: 'bad' },
      { node: 'slo', text: 'Latency keeps climbing until clients time out. Slow has turned into down.', kind: 'bad' },
    ],
    outcome: { text: 'Queue grows without limit', ok: false, facts: [['Capacity', '500/s'], ['Backlog after 10 s', '1,000 requests']] },
  },
  {
    id: 'scale', label: 'Scale out',
    intro: 'Same campaign. The service keeps no session in memory, so you can add copies.',
    nodes: [
      { id: 'in', label: '600 requests/s' },
      { id: 'lb', label: 'load balancer', sub: 'shares the work' },
      { id: 's1', label: '3 servers', sub: '200/s each, 40% busy' },
      { id: 'db', label: 'database', sub: 'the next limit' },
      SLO,
    ],
    steps: [
      { node: 'in', text: 'The same 600 requests per second arrive.' },
      { node: 'lb', text: 'A load balancer spreads them over three servers.' },
      { node: 's1', text: 'Each one runs at 200 of 500, so short bursts and one lost server are fine.', kind: 'ok' },
      { node: 'db', text: 'All three share one database. That is the next thing to run out, so watch it.', kind: 'warn' },
      { node: 'slo', text: 'Latency stays flat and the objective is met.', kind: 'ok' },
    ],
    outcome: { text: 'Load spread, latency flat', ok: true, facts: [['Utilisation', '40% per server'], ['Lose one server', '60% on the other two']] },
  },
  {
    id: 'chain', label: 'Dependencies multiply',
    intro: 'A transfer needs three services, and each of them is up 99.9% of the time.',
    nodes: [
      { id: 'api', label: 'transfer API' },
      { id: 'auth', label: 'auth', sub: '99.9%' },
      { id: 'fraud', label: 'fraud', sub: '99.9%' },
      { id: 'ledger', label: 'ledger', sub: '99.9%' },
      SLO,
    ],
    steps: [
      { node: 'api', text: 'The request succeeds only if every service in the chain answers.' },
      { node: 'auth', text: 'Up 99.9% of the time.' },
      { node: 'fraud', text: 'Multiply again: 99.8% so far.' },
      { node: 'ledger', text: '0.999 × 0.999 × 0.999 is about 99.7%.', kind: 'warn' },
      { node: 'slo', text: 'That allows about 26 hours of downtime a year, against a goal of under 9.', kind: 'bad' },
    ],
    outcome: { text: 'Three nines each, 99.7% together', ok: false, facts: [['Fix', 'fewer hard dependencies'], ['Or', 'redundant copies of each']] },
  },
  {
    id: 'failover', label: 'Survive a crash',
    intro: 'The ledger service now runs two copies in different zones, and one zone loses power.',
    nodes: [
      { id: 'crash', label: 'zone A fails' },
      { id: 'detect', label: 'health check', sub: '3 misses, 5 s apart' },
      { id: 'route', label: 'traffic moves', sub: 'zone B only' },
      { id: 'recover', label: 'new copy starts', sub: 'back to two' },
      SLO,
    ],
    steps: [
      { node: 'crash', text: 'Half of the capacity disappears at once.', kind: 'bad' },
      { node: 'detect', text: 'After about 15 seconds the health check marks zone A as down.' },
      { node: 'route', text: 'All requests go to zone B, which needs enough spare capacity for them.' },
      { node: 'recover', text: 'A replacement starts, so the next failure is covered too.' },
      { node: 'slo', text: 'Users saw a few seconds of errors. A 99.9% month allows about 43 minutes.', kind: 'ok' },
    ],
    outcome: { text: 'Seconds of errors, not hours', ok: true, facts: [['Needs', 'detection, isolation, recovery'], ['Budget', '43 min per 30 days at 99.9%']] },
  },
];

export const lesson = {
  prefix: 'sdqual',
  description: 'System design quality attributes: latency percentiles, throughput and saturation, horizontal scaling, availability math, fault tolerance, and the difference between SLI, SLO and SLA.',
  versions: ['System design'],
  basics: {
    what: [
      'Most design decisions serve one of three qualities. Performance is how quickly one request is answered. Scalability is how well the system copes as load grows. Availability is how much of the time it works.',
      'Fault tolerance is how you get availability: parts will fail, and the system keeps going.',
    ],
    how: [
      'Measure latency with percentiles. p99 = 300 ms means 99 of 100 requests finish within 300 ms.',
      'Below capacity, latency is flat. Near capacity, queues form and latency shoots up.',
      'Scale up with a bigger machine, or scale out with more machines. Scaling out needs stateless servers.',
      'Hard dependencies multiply: two at 99.9% give 99.8%. Independent redundant copies multiply the failure rates instead: 0.1% × 0.1%.',
      'To survive a fault you need redundancy, detection and recovery.',
    ],
    terms: [
      ['p50, p99', 'Half, or 99%, of requests are faster than this value.'],
      ['Throughput', 'Work finished per second.'],
      ['SLI', 'What you measure, such as the share of successful requests.'],
      ['SLO', 'Your target for it, such as 99.9% over 30 days.'],
      ['SLA', 'A contract with consequences, such as a refund, if you miss it.'],
      ['Error budget', 'The failures the SLO still allows: 0.1% at 99.9%.'],
    ],
    example: {
      title: 'Downtime allowed per year', lang: 'text',
      code: `99%       about 3.65 days
99.9%     about 8.8 hours
99.99%    about 53 minutes
99.999%   about 5 minutes`,
    },
    readMore: [
      { title: 'Service level objectives', url: 'https://sre.google/sre-book/service-level-objectives/', note: 'Google SRE book: SLI, SLO and SLA' },
      { title: 'Availability', url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/availability.html', note: 'AWS Reliability Pillar: the nines, dependencies and redundancy' },
    ],
  },
  sayIt: 'I look at three qualities. For performance I use p99 latency, because averages hide slow requests and one page often makes many calls. For scalability I ask what runs out first, keep servers stateless so I can add more behind a load balancer, and expect the database to be the next limit. For availability I multiply the hard dependencies, since three services at 99.9% give only 99.7%, so I remove dependencies or run redundant copies in separate zones with health checks. I set an SLO a bit stricter than the SLA, and use the error budget to decide how much risk we can take.',
  demoTitle: 'Push a system until it breaks',
  demoIntro: 'Five short stories about speed, load and failure.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Quality attribute scenarios'),
  code: [
    {
      label: 'Percentiles in Spring Boot', lang: 'yaml',
      note: 'Publish histogram buckets so percentiles can be combined across pods.',
      code: `management:
  metrics:
    distribution:
      percentiles-histogram:
        http.server.requests: true
      slo:
        http.server.requests: 100ms,300ms,1s`,
    },
    {
      label: 'Stateless servers',
      note: 'State in memory ties a user to one server. Put it in a shared store.',
      bad: { title: 'State in the server', code: `private final Map<String, Cart> carts = new ConcurrentHashMap<>();

Cart cart(String userId) {
    return carts.get(userId);        // lost on restart, wrong on server 2
}` },
      good: { title: 'State outside', code: `private final CartRepository carts;  // Redis or a database

Cart cart(String userId) {
    return carts.find(userId);       // any server can answer
}` },
    },
    {
      label: 'Availability math', lang: 'text',
      code: `In a chain (all needed):   0.999 x 0.999 x 0.999 = 0.997
Redundant pair (one needed): 1 - (0.001 x 0.001)  = 0.999999

The second line assumes the copies fail independently.
A bad deploy or shared config breaks both at once.`,
    },
  ],
  misconceptions: [
    { wrong: 'A good average means users are happy.', right: 'Look at p95 and p99. Pages that make many calls often hit the slow ones.' },
    { wrong: 'Fast means scalable.', right: 'Speed is about one request. Scalability is about what happens when there are ten times as many.' },
    { wrong: 'Two copies make a system highly available.', right: 'Only with quick detection, spare capacity and separate failure domains.' },
    { wrong: 'Aim for five nines.', right: 'Each extra nine costs much more. Pick the target that users and the business need.' },
  ],
  followUps: [
    { q: 'What is the difference between an SLO and an SLA?', a: 'An SLO is your internal target. An SLA is a promise to customers with consequences. Keep the SLO stricter so you notice a problem before you break the contract.' },
    { q: 'When is a bigger machine the right answer?', a: 'Early on, and often for databases. It needs no code changes. It stops working at the largest machine you can buy, and it stays a single point of failure.' },
    { q: 'Active-active or active-passive?', a: 'Active-active uses every copy and switches quickly, but writes on both sides can conflict. Active-passive is simpler, and the spare capacity sits idle until failover.' },
    { q: 'How do you stop overload from becoming an outage?', a: 'Limit queues, reject extra work early with 429 or 503, set timeouts, and scale out before you reach the knee.' },
  ],
  quiz: [
    {
      q: 'A request needs 3 services, each 99.9% available. How available is the request?',
      options: ['99.9%', 'About 99.7%', '99.9999%', 'About 97%'],
      answer: 1, explain: '0.999³ is about 0.997. Hard dependencies multiply.',
    },
    {
      q: 'What does "p99 = 400 ms" mean?',
      options: ['The average is 400 ms', '99 requests take 400 ms', '99% of requests finish within 400 ms', 'The slowest request takes 400 ms'],
      answer: 2, explain: 'The remaining 1% take longer, and can take much longer.',
    },
    {
      q: 'Which one describes a contract with a refund if it is missed?',
      options: ['SLI', 'SLO', 'Error budget', 'SLA'],
      answer: 3, explain: 'If missing the target has no consequence, it is an SLO.',
    },
    {
      q: 'You add a second server, but users lose their cart at random. Why?',
      options: ['Carts are kept in the memory of one server', 'The load balancer is too slow', 'The database has no index', 'The p99 is too high'],
      answer: 0, explain: 'The next request may reach the other server. Move the state to a shared store.',
    },
    {
      q: 'Traffic goes from 90% to 110% of capacity. What happens to latency?',
      options: ['It rises by about 20%', 'It stays the same', 'It keeps growing as the queue grows', 'It drops, because of caching'],
      answer: 2, explain: 'Once arrivals beat completions, the backlog and the waiting time grow every second.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
