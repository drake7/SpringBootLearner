// System design: the edge. CDN, load balancer and API gateway: what each one does, how a request
// passes through them, and how each one fails.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const ORIGIN = { id: 'origin', lane: 'side', label: 'Your services', sub: 'behind the edge' };

const SCENARIOS = [
  {
    id: 'static', label: 'An image from the CDN',
    intro: 'A user in Sydney opens a page whose servers are in Frankfurt.',
    nodes: [
      { id: 'user', label: 'user in Sydney' },
      { id: 'edge', label: 'CDN edge', sub: 'also in Sydney' },
      { id: 'miss', label: 'first request', sub: 'cache miss' },
      { id: 'hit', label: 'later requests', sub: 'cache hit' },
      ORIGIN,
    ],
    steps: [
      { node: 'user', text: 'The image URL points to the CDN, and the nearest location answers.' },
      { node: 'edge', text: 'The edge looks for the file in its own cache.' },
      { node: 'miss', text: 'The first time it is not there.' },
      { node: 'origin', text: 'The edge fetches it from Frankfurt once and keeps a copy for as long as the cache headers allow.', kind: 'tx' },
      { node: 'hit', text: 'The next user nearby gets it without crossing the world.', kind: 'ok' },
    ],
    outcome: { text: 'Origin asked once, then cached', ok: true, facts: [['Good for', 'images, scripts, video, public pages'], ['Update files', 'new name, such as app.3f9a.js']] },
  },
  {
    id: 'api', label: 'An API call',
    intro: 'The mobile app loads the account overview.',
    nodes: [
      { id: 'app', label: 'mobile app' },
      { id: 'gw', label: 'API gateway', sub: 'auth, rate limit, routing' },
      { id: 'lb', label: 'load balancer', sub: 'picks a healthy copy' },
      { id: 'pod', label: 'accounts pod 2', sub: 'least busy' },
      ORIGIN,
    ],
    steps: [
      { node: 'app', text: 'The app knows one address, not twenty services.' },
      { node: 'gw', text: 'The gateway checks the token, applies the rate limit and picks the service by path.' },
      { node: 'lb', text: 'The load balancer picks one of the healthy copies of that service.' },
      { node: 'pod', text: 'Pod 2 has the fewest open requests, so it gets this one.' },
      { node: 'origin', text: 'Services still check that this user may see this account. The gateway does not know your data.', kind: 'ok' },
    ],
    outcome: { text: 'One front door, many copies', ok: true, facts: [['Gateway', 'which service, and may you enter'], ['Load balancer', 'which copy']] },
  },
  {
    id: 'slow', label: 'Round robin and a slow server',
    intro: 'Three servers share the traffic in turn. Server 3 has a failing disk and answers ten times slower.',
    nodes: [
      { id: 'lb', label: 'round robin', sub: 'equal shares' },
      { id: 's1', label: 'server 1', sub: 'fast' },
      { id: 's3', label: 'server 3', sub: 'slow, requests pile up' },
      { id: 'least', label: 'least connections', sub: 'avoids the pile' },
      ORIGIN,
    ],
    steps: [
      { node: 'lb', text: 'Each server gets every third request, whatever its state.' },
      { node: 's1', text: 'Servers 1 and 2 finish quickly and wait for more.' },
      { node: 's3', text: 'Server 3 passes its health check but collects open requests, so a third of users wait.', kind: 'bad' },
      { node: 'least', text: 'With least connections, server 3 looks busy and gets less new work.', kind: 'ok' },
      { node: 'origin', text: 'Also alert on latency per server, so that somebody replaces it.' },
    ],
    outcome: { text: 'A third of requests are slow', ok: false, facts: [['Fix', 'least connections'], ['Also', 'health checks that notice slowness']] },
  },
  {
    id: 'private', label: 'A private page in the CDN',
    intro: 'Someone turns on caching for all paths to make the site faster.',
    nodes: [
      { id: 'ana', label: 'Ana opens /account' },
      { id: 'store', label: 'edge stores it', sub: 'key: the URL' },
      { id: 'bo', label: 'Bo opens /account' },
      { id: 'leak', label: "Bo sees Ana's balance" },
      ORIGIN,
    ],
    steps: [
      { node: 'ana', text: 'The page contains her balance.' },
      { node: 'origin', text: 'The response has no Cache-Control header, and the CDN rule says to cache everything.', kind: 'warn' },
      { node: 'store', text: 'The cache key is only the URL, so nothing says that the copy is hers.' },
      { node: 'bo', text: 'Bo asks for the same URL.' },
      { node: 'leak', text: 'The CDN answers from its cache.', kind: 'bad' },
    ],
    outcome: { text: 'Private data served to a stranger', ok: false, facts: [['Fix', 'Cache-Control: no-store or private'], ['Rule', 'cache by allow-list']] },
  },
];

export const lesson = {
  prefix: 'sdedge',
  description: 'System design building blocks at the edge: CDN, load balancer and API gateway. What each does, balancing algorithms, health checks, caching rules and the failures interviewers ask about.',
  versions: ['System design'],
  basics: {
    what: [
      'Between the user and your services sit three helpers. A CDN keeps copies of files close to users. An API gateway is the single front door for API calls. A load balancer spreads requests over the copies of one service.',
      'Cloud products mix these roles, so in an interview say which job you need.',
    ],
    how: [
      'DNS sends the user to a nearby entry point.',
      'The CDN answers from its cache if it can. If not, it asks your servers and may keep the answer.',
      'The gateway checks identity, limits rates and routes by path or host.',
      'The load balancer picks a healthy copy by a rule such as round robin or least connections.',
      'Run each of them in more than one zone, or the front door becomes the single point of failure.',
    ],
    terms: [
      ['Layer 4', 'Balances connections by IP and port, without reading the request.'],
      ['Layer 7', 'Reads HTTP, so it can route by path, host or header.'],
      ['Health check', 'A regular test that decides whether a copy gets traffic.'],
      ['Pull CDN', 'Fetches a file from you on the first miss.'],
      ['Push CDN', 'You upload files before anyone asks.'],
      ['TTL', 'How long a cached copy may be used.'],
    ],
    example: {
      title: 'Smallest example (nginx)', lang: 'text',
      code: `upstream accounts {
    least_conn;
    server 10.0.1.10:8080;
    server 10.0.2.10:8080;
}
server {
    location /accounts/ { proxy_pass http://accounts; }
}`,
    },
    readMore: [
      { title: 'nginx load balancing', url: 'https://nginx.org/en/docs/http/load_balancing.html', note: 'Methods and passive health checks' },
      { title: 'What is Amazon CloudFront?', url: 'https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html', note: 'How a CDN routes and caches' },
    ],
  },
  sayIt: 'I put a CDN in front for static files and public content, because it cuts latency for distant users and takes load off our servers. API calls go through a gateway that handles authentication, rate limits and routing, so each service does not repeat that work. Behind it, each service has several stateless copies and a load balancer that uses health checks. I start with round robin, and move to least connections when request times vary. Services still do their own authorisation. All three run in several zones, and I only cache responses that are explicitly marked as public.',
  demoTitle: 'Follow a request through the edge',
  demoIntro: 'Two requests that go well, and two that do not.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Edge scenarios'),
  code: [
    {
      label: 'Cache headers in Spring',
      note: 'Say who may keep the response and for how long.',
      bad: { title: 'Left to the CDN rule', code: `@GetMapping("/account")
Account account(Principal user) {
    return accounts.of(user.getName());   // may be cached for everyone
}` },
      good: { title: 'Explicit', code: `@GetMapping("/account")
ResponseEntity<Account> account(Principal user) {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.noStore())
        .body(accounts.of(user.getName()));
}

@GetMapping("/exchange-rates")
ResponseEntity<Rates> rates() {
    return ResponseEntity.ok()
        .cacheControl(CacheControl.maxAge(Duration.ofSeconds(30)).cachePublic())
        .body(rates.latest());
}` },
    },
    {
      label: 'Who does what', lang: 'text',
      code: `CDN            files and public responses, close to the user
API gateway    token check, rate limit, routing, one address
Load balancer  picks a healthy copy of one service
Service        business rules, and "may this user see this account?"`,
    },
  ],
  misconceptions: [
    { wrong: 'An API gateway and a load balancer are the same thing.', right: 'The gateway decides which service and applies policies. The load balancer decides which copy.' },
    { wrong: 'The gateway checked the token, so services can trust everything.', right: 'It knows who the user is. Only the service knows whether account 42 belongs to them.' },
    { wrong: 'Round robin is fair.', right: 'It is fair in the number of requests, not in work. One slow server or a few heavy requests break it.' },
    { wrong: 'A CDN is only for images.', right: 'It can also cache public API responses for a few seconds, which helps a lot at peak.' },
  ],
  followUps: [
    { q: 'How do you update a file that is cached for a year?', a: 'Put a content hash in the file name and change the reference. Old copies expire on their own. Purging works too, but it is slower to reason about.' },
    { q: 'When do you need sticky sessions?', a: 'When a server keeps state for a user, such as a WebSocket or an in-memory session. Avoid them for normal requests by keeping state in a shared store.' },
    { q: 'What should a health check test?', a: 'That this copy can serve requests. If it also tests a shared database, one database problem takes every copy out at the same time.' },
    { q: 'Does the gateway become a bottleneck?', a: 'It can. Run several copies, keep business logic out of it, and set timeouts for each route so that one slow service does not use up its connections.' },
  ],
  quiz: [
    {
      q: 'Which component picks one of five copies of the same service?',
      options: ['CDN', 'DNS TTL', 'Load balancer', 'Message broker'],
      answer: 2, explain: 'That is its main job, using health checks and a balancing rule.',
    },
    {
      q: 'Requests take between 5 ms and 5 s. Which rule fits best?',
      options: ['Least connections', 'Round robin', 'Random without health checks', 'Always the first server'],
      answer: 0, explain: 'It accounts for servers that are still busy with long requests.',
    },
    {
      q: 'After enabling a CDN, users sometimes see other users\' account pages. What went wrong?',
      options: ['The TTL was too short', 'The load balancer lost sessions', 'The origin was too slow', 'Private responses were cached under a shared URL'],
      answer: 3, explain: 'Mark private responses as no-store and cache only the paths you choose.',
    },
    {
      q: 'Where should "may this user read account 42?" be decided?',
      options: ['In the CDN', 'In the accounts service', 'In the load balancer', 'In DNS'],
      answer: 1, explain: 'Ownership is business data. The gateway can check the token, but not this.',
    },
    {
      q: 'Every copy fails its health check when the database slows down. What is the likely mistake?',
      options: ['Too many copies', 'Layer 7 balancing', 'The check depends on the shared database', 'The CDN cache is empty'],
      answer: 2, explain: 'A shared dependency in the check removes all copies at once and turns slow into down.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
