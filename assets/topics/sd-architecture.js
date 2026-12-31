// System design: architecture styles. The demo shows a three-tier monolith, a split into services,
// a synchronous chain that fails together, and events through a broker.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DATA = { id: 'data', lane: 'side', label: 'Data', sub: 'who owns which tables' };

const SCENARIOS = [
  {
    id: 'tiers', label: 'Three tiers',
    intro: 'A new wallet product with one team of five people.',
    nodes: [
      { id: 'web', label: 'web and mobile', sub: 'presentation' },
      { id: 'app', label: 'one application', sub: 'all business logic' },
      { id: 'copies', label: '3 copies', sub: 'behind a load balancer' },
      { id: 'ship', label: 'one deploy', sub: 'one log, one debugger' },
      DATA,
    ],
    steps: [
      { node: 'web', text: 'The user interface runs on the device and calls the application.' },
      { node: 'app', text: 'Payments, accounts and notifications are modules in one codebase.' },
      { node: 'data', text: 'They share one database, so a transfer is a single transaction.', kind: 'tx' },
      { node: 'copies', text: 'The application is stateless, so it scales by adding copies.' },
      { node: 'ship', text: 'One team can understand it, test it and ship it.', kind: 'ok' },
    ],
    outcome: { text: 'Simple and right for one team', ok: true, facts: [['Strength', 'one transaction, easy to debug'], ['Limit', 'many teams in one codebase']] },
  },
  {
    id: 'split', label: 'Split into services',
    intro: 'Three years later, 60 engineers wait for each other to release.',
    nodes: [
      { id: 'pain', label: 'release queue', sub: '8 teams, 1 deploy' },
      { id: 'bound', label: 'cut by business area', sub: 'payments, accounts, cards' },
      { id: 'own', label: 'a team per service', sub: 'deploys alone' },
      { id: 'cost', label: 'new costs', sub: 'network, tracing, no joins' },
      DATA,
    ],
    steps: [
      { node: 'pain', text: 'The problem is people waiting for each other, not server load.' },
      { node: 'bound', text: 'Cut where the business is loosely connected, so most changes stay inside one service.' },
      { node: 'data', text: 'Each service owns its tables. Others ask through its API and never read them directly.', kind: 'tx' },
      { node: 'own', text: 'Teams now release on their own schedule.', kind: 'ok' },
      { node: 'cost', text: 'Calls can fail, joins become calls, and one transaction becomes several.', kind: 'warn' },
    ],
    outcome: { text: 'Teams ship independently', ok: true, facts: [['Gain', 'separate deploys and scaling'], ['Price', 'distributed system problems']] },
  },
  {
    id: 'shared', label: 'The distributed monolith',
    intro: 'Another company split its code into services but kept one shared database.',
    nodes: [
      { id: 'pay', label: 'payments service' },
      { id: 'rep', label: 'reports service', sub: 'reads payment tables' },
      { id: 'change', label: 'column renamed', sub: 'by payments' },
      { id: 'down', label: 'reports crash', sub: 'at 2 a.m.' },
      DATA,
    ],
    steps: [
      { node: 'pay', text: 'Payments looks like a separate service with its own deploy.' },
      { node: 'data', text: 'But its tables are also read by reports, cards and support.', kind: 'warn' },
      { node: 'rep', text: 'The table layout has become an API that nobody agreed on.' },
      { node: 'change', text: 'Payments renames a column in a routine release.' },
      { node: 'down', text: 'Teams must release together again, now with a network in between.', kind: 'bad' },
    ],
    outcome: { text: 'Services that must deploy together', ok: false, facts: [['Fix', 'one owner per table'], ['Share data', 'by API or events']] },
  },
  {
    id: 'sync', label: 'A chain of calls',
    intro: 'After a payment, the service calls ledger, loyalty and email one after the other.',
    nodes: [
      { id: 'pay', label: 'payment', sub: 'user is waiting' },
      { id: 'ledger', label: 'ledger', sub: '60 ms' },
      { id: 'loyalty', label: 'loyalty', sub: '80 ms' },
      { id: 'email', label: 'email', sub: 'down' },
      DATA,
    ],
    steps: [
      { node: 'pay', text: 'The user waits while the service calls the others in turn.' },
      { node: 'ledger', text: 'Needed for a correct payment.' },
      { node: 'loyalty', text: 'Nice to have, but it adds 80 ms.' },
      { node: 'email', text: 'The email provider is down, so the call times out.', kind: 'bad' },
      { node: 'data', text: 'The money has moved, but the user sees an error and may pay again.', kind: 'bad' },
    ],
    outcome: { text: 'Email outage breaks payments', ok: false, facts: [['Latency', 'the sum of all calls'], ['Uptime', 'the product of all services']] },
  },
  {
    id: 'events', label: 'Publish an event',
    intro: 'The payment service now records the payment and publishes PaymentCompleted.',
    nodes: [
      { id: 'pay', label: 'payment', sub: 'commit, then answer' },
      { id: 'broker', label: 'message broker', sub: 'keeps the event' },
      { id: 'loyalty', label: 'loyalty', sub: 'reads when ready' },
      { id: 'email', label: 'email', sub: 'down, catches up later' },
      DATA,
    ],
    steps: [
      { node: 'pay', text: 'The user gets an answer as soon as the payment is stored.', kind: 'ok' },
      { node: 'data', text: 'The event is written in the same transaction (an outbox table), so it cannot get lost.', kind: 'tx' },
      { node: 'broker', text: 'The broker keeps the event until each consumer has read it.' },
      { node: 'loyalty', text: 'A new consumer can join later without any change in payments.' },
      { node: 'email', text: 'When email is back, it works through the backlog. Consumers must handle repeats.', kind: 'ok' },
    ],
    outcome: { text: 'Payment succeeds, email catches up', ok: true, facts: [['Gain', 'services fail separately'], ['Price', 'other services are briefly behind']] },
  },
];

export const lesson = {
  prefix: 'sdarch',
  description: 'System design architecture styles: three-tier, microservices and event-driven. When to split a monolith, why each service owns its data, and when to use events instead of calls.',
  versions: ['System design'],
  basics: {
    what: [
      'An architecture style is a common way to divide a system. Three of them cover most interviews: tiers, microservices and events.',
      'They combine. Many systems are a few services, each with tiers inside, that talk partly by calls and partly by events.',
    ],
    how: [
      'Three tiers: the interface, the application and the data run separately. Start here.',
      'Microservices: split by business area, so teams can release and scale separately. Each service owns its data.',
      'Event-driven: a service announces what happened, and others react when they can.',
      'Use a call when you need the answer now. Use an event when somebody else needs to know.',
    ],
    terms: [
      ['Monolith', 'One application that is deployed as a whole.'],
      ['Cohesion', 'Things that change together live together.'],
      ['Coupling', 'How much one part must know about another.'],
      ['Message broker', 'Stores messages between senders and receivers.'],
      ['Publish/subscribe', 'One event goes to every interested consumer group.'],
      ['Eventual consistency', 'Other services catch up after a short delay.'],
    ],
    example: {
      title: 'Call or event?', lang: 'text',
      code: `"Is this card blocked?"       call   I need the answer to continue
"The payment is completed"    event  others may care, I do not wait`,
    },
    readMore: [
      { title: 'Architecture styles', url: 'https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/', note: 'Azure Architecture Center: when to use each style' },
      { title: 'Event-driven architecture', url: 'https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/event-driven', note: 'Azure Architecture Center: benefits and challenges' },
    ],
  },
  sayIt: 'I start with a three-tier application with clear modules, because one deploy and one transaction are hard to beat for a small team. I split out a service when teams block each other or when one part needs very different scaling, and I cut along business areas. Each service owns its tables, otherwise we get a distributed monolith. Between services I use a call when I need an answer to continue, and an event through a broker when others only need to know. Events keep an email outage away from payments, but consumers have to be idempotent and the rest of the system is briefly behind.',
  demoTitle: 'One product, five shapes',
  demoIntro: 'Watch the same wallet as it grows, and see two ways to get it wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Architecture style scenarios'),
  code: [
    {
      label: 'Call vs event',
      bad: { title: 'Everything in the request', code: `Payment pay(PayRequest r) {
    Payment p = payments.save(r);
    ledger.post(p);
    loyalty.addPoints(p);        // slow
    email.sendReceipt(p);        // down: the user sees an error
    return p;
}` },
      good: { title: 'Store it and announce it', code: `@Transactional
Payment pay(PayRequest r) {
    Payment p = payments.save(r);
    ledger.post(p);                               // same database
    outbox.save(new PaymentCompleted(p.id()));    // same transaction
    return p;
}
// a relay publishes outbox rows to the broker` },
    },
    {
      label: 'A consumer that handles repeats',
      note: 'Brokers usually deliver at least once, so the same event can arrive twice.',
      code: `@KafkaListener(topics = "payment-completed", groupId = "loyalty")
@Transactional
void on(PaymentCompleted event) {
    if (!processed.insertIfAbsent(event.paymentId())) return;  // seen before
    points.add(event.paymentId());
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Microservices are needed to scale.', right: 'A stateless monolith scales by adding copies. Services mostly help many teams work at the same time.' },
    { wrong: 'Smaller services are better.', right: 'If two services always change together, they are one service with a network in the middle.' },
    { wrong: 'Events remove coupling.', right: 'They remove waiting. Consumers still depend on the event\'s fields and meaning.' },
    { wrong: 'A transaction can span services as before.', right: 'Each service commits alone. Use a saga with steps that undo earlier ones.' },
  ],
  followUps: [
    { q: 'How do you split a monolith safely?', a: 'One area at a time. Put a facade in front, move one capability behind it with its data, send traffic there, then delete the old code. This is often called the strangler pattern.' },
    { q: 'What is a saga?', a: 'A chain of local transactions, one per service. If a later step fails, earlier ones are undone by compensating actions, such as a refund.' },
    { q: 'How do you debug an event-driven flow?', a: 'Put a correlation id in every event and log it, use distributed tracing, and send messages that keep failing to a dead-letter queue with an alert.' },
    { q: 'What if I need data from another service for a list page?', a: 'Combine it in an API layer, or keep a small read copy that is updated from events. Do not read the other service\'s tables.' },
  ],
  quiz: [
    {
      q: 'A team of four starts a new product. Which style do you suggest?',
      options: ['Ten microservices', 'Event sourcing everywhere', 'One service per table', 'A three-tier application with clear modules'],
      answer: 3, explain: 'It is the cheapest to build and change. Split later, when there is a reason.',
    },
    {
      q: 'What is the clearest sign of a distributed monolith?',
      options: ['Services must be released together', 'Services use different languages', 'There is a load balancer', 'Events arrive late'],
      answer: 0, explain: 'You pay for the network and still get no independence.',
    },
    {
      q: 'Which of these should be a direct call, not an event?',
      options: ['Send a receipt', 'Add loyalty points', 'Check that the account has enough money before paying', 'Update the analytics store'],
      answer: 2, explain: 'The payment cannot continue without the answer.',
    },
    {
      q: 'Why write the event to an outbox table in the same transaction?',
      options: ['It is faster than Kafka', 'So the payment and its event are saved together or not at all', 'To avoid needing a broker', 'To keep events in order across all services'],
      answer: 1, explain: 'Without it, a crash between the commit and the publish loses the event.',
    },
    {
      q: 'The email service is down for an hour in an event-driven design. What happens to payments?',
      options: ['They continue, and receipts go out later', 'They fail', 'They are paused by the broker', 'They are rolled back'],
      answer: 0, explain: 'The broker keeps the events until the consumer is back.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
