// System design case: an online marketplace (catalogue, search, cart, checkout, payment).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const ORDER = { id: 'order', lane: 'side', label: 'Order', sub: 'its state is the truth' };

const SCENARIOS = [
  {
    id: 'browse', label: 'Search and browse',
    intro: '500 million product views a day are about 5,800 per second. Sellers change a price a few hundred times per second.',
    nodes: [
      { id: 'buyer', label: 'buyer', sub: '"red shoes, under 50"' },
      { id: 'search', label: 'search index', sub: 'words and filters' },
      { id: 'page', label: 'product page', sub: 'from the cache' },
      { id: 'seller', label: 'seller edits', sub: 'event updates both' },
      ORDER,
    ],
    steps: [
      { node: 'buyer', text: 'Buyers combine words, filters and sorting.' },
      { node: 'search', text: 'A search index answers this. It is a copy of the catalogue.' },
      { node: 'page', text: 'Product details come from a cache in front of the catalogue database.', kind: 'ok' },
      { node: 'seller', text: 'A change goes to the database first, and an event then updates the index and the cache.' },
      { node: 'order', text: 'Search may show an old price for a moment. Checkout always reads the real one.', kind: 'tx' },
    ],
    outcome: { text: 'Copies for browsing, truth at checkout', ok: true, facts: [['Views', 'about 5,800/s'], ['Orders', 'about 12/s']] },
  },
  {
    id: 'checkout', label: 'Checkout',
    intro: 'A buyer orders one pair of shoes. Stock, payment and orders are separate services.',
    nodes: [
      { id: 'create', label: 'create order', sub: 'PENDING' },
      { id: 'stock', label: 'reserve stock', sub: 'for 15 minutes' },
      { id: 'pay', label: 'charge card', sub: 'with idempotency key' },
      { id: 'confirm', label: 'confirm', sub: 'PAID, tell the seller' },
      ORDER,
    ],
    steps: [
      { node: 'create', text: 'The order is saved first, so the process can continue after a crash.' },
      { node: 'stock', text: 'One pair is reserved. If the buyer leaves, the reservation ends by itself.' },
      { node: 'pay', text: 'The card is charged. Repeating the request with the same key cannot charge twice.' },
      { node: 'order', text: 'Each result is written to the order: RESERVED, then PAID.', kind: 'tx' },
      { node: 'confirm', text: 'Email, invoice and shipping react to the OrderPaid event.', kind: 'ok' },
    ],
    outcome: { text: 'Order PAID, stock reserved', ok: true, facts: [['Pattern', 'saga with an orchestrator'], ['Rule', 'every step can be repeated']] },
  },
  {
    id: 'fail', label: 'The card is declined',
    intro: 'Same checkout, but the bank says no after the stock was reserved.',
    nodes: [
      { id: 'stock', label: 'stock reserved' },
      { id: 'pay', label: 'charge card', sub: 'declined' },
      { id: 'undo', label: 'release stock', sub: 'compensation' },
      { id: 'tell', label: 'tell the buyer', sub: 'try another card' },
      ORDER,
    ],
    steps: [
      { node: 'stock', text: 'This step is already committed in the stock service.' },
      { node: 'pay', text: 'The payment fails.', kind: 'bad' },
      { node: 'undo', text: 'No shared transaction can roll back, so a new action undoes the reservation.' },
      { node: 'order', text: 'The order moves to PAYMENT_FAILED, which explains what happened.', kind: 'tx' },
      { node: 'tell', text: 'The buyer can retry, and the shoes are available again.', kind: 'ok' },
    ],
    outcome: { text: 'Reservation released, nothing charged', ok: true, facts: [['Undo', 'a compensating action'], ['If the undo fails', 'retry until it works']] },
  },
  {
    id: 'oversell', label: 'The last item',
    intro: 'One pair is left, and two buyers press "Buy" in the same second.',
    nodes: [
      { id: 'a', label: 'buyer A reads', sub: 'stock = 1' },
      { id: 'b', label: 'buyer B reads', sub: 'stock = 1' },
      { id: 'both', label: 'both write 0', sub: 'two orders' },
      { id: 'fix', label: 'one atomic update', sub: 'WHERE available >= 1' },
      ORDER,
    ],
    steps: [
      { node: 'a', text: 'The code reads the stock and sees one pair.' },
      { node: 'b', text: 'Before A has written, B reads the same value.', kind: 'warn' },
      { node: 'both', text: 'Both write 0.' },
      { node: 'order', text: 'Two orders exist for one pair of shoes.', kind: 'bad' },
      { node: 'fix', text: 'Check and subtract in one UPDATE. The database lets one of them win, and the other sees "sold out".' },
    ],
    outcome: { text: 'Sold one pair twice', ok: false, facts: [['Cause', 'read, then write'], ['Fix', 'conditional update']] },
  },
  {
    id: 'sale', label: 'Flash sale',
    intro: 'At 12:00, 100,000 people want 1,000 phones.',
    nodes: [
      { id: 'crowd', label: '100,000 clicks', sub: 'in a few seconds' },
      { id: 'wait', label: 'waiting room', sub: 'lets some in' },
      { id: 'queue', label: 'order queue', sub: 'steady pace' },
      { id: 'sold', label: '"sold out"', sub: 'answered early' },
      ORDER,
    ],
    steps: [
      { node: 'crowd', text: 'More copies do not help, because everyone wants the same stock row.' },
      { node: 'wait', text: 'A waiting room lets in only as many people as checkout can serve.' },
      { node: 'queue', text: 'Orders for this product are handled in turn.' },
      { node: 'order', text: 'Exactly 1,000 reservations succeed.', kind: 'tx' },
      { node: 'sold', text: 'After that the page says "sold out" from the cache, and the rest of the shop is not affected.', kind: 'ok' },
    ],
    outcome: { text: '1,000 orders, shop stays up', ok: true, facts: [['Protects', 'checkout for everyone else'], ['Says no', 'early and cheaply']] },
  },
];

export const lesson = {
  prefix: 'sdmarket',
  description: 'System design case study: an online marketplace. Catalogue and search, checkout as a saga, payment idempotency, overselling the last item and flash sales.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design a marketplace where sellers list products and buyers search, order and pay.',
      'It is two systems in one. Browsing is huge and may be slightly old. Checkout is small and must be right.',
    ],
    how: [
      'Agree on the scope: list products, search, cart, checkout. Leave out reviews, recommendations and delivery routes.',
      'Estimate: 500M views per day is about 5,800 per second. 1M orders per day is about 12 per second, and perhaps 240 in a sale.',
      'Split by business area: catalogue, search, cart, orders, stock, payments.',
      'Make checkout a chain of small transactions with an undo for each step.',
      'Protect the two things that hurt: selling an item twice and charging a card twice.',
    ],
    terms: [
      ['Saga', 'Local transactions in a row, with actions that undo them.'],
      ['Compensation', 'A new action that reverses an earlier one, such as a refund.'],
      ['Reservation', 'Stock held for a short time while the buyer pays.'],
      ['Orchestrator', 'The part that calls each step and remembers how far it got.'],
      ['Idempotency key', 'A unique id that makes a repeated request harmless.'],
    ],
    example: {
      title: 'Order states', lang: 'text',
      code: `PENDING -> RESERVED -> PAID -> SHIPPED
   |          |
   |          +-> PAYMENT_FAILED   (stock released)
   +-> OUT_OF_STOCK`,
    },
    readMore: [
      { title: 'Saga pattern', url: 'https://learn.microsoft.com/en-us/azure/architecture/patterns/saga', note: 'Azure Architecture Center: choreography and orchestration' },
    ],
  },
  sayIt: 'I separate browsing from buying. Browsing is about 5,800 views per second, so it runs on a search index and a cache that events keep up to date, and it may be a little old. Buying is about 12 orders per second and must be correct. I save the order first, reserve stock with one conditional update so the last item cannot be sold twice, then charge the card with an idempotency key. It is a saga: if the payment fails, a compensating step releases the stock. The order row records how far we got, so a crashed checkout can continue. For flash sales I put a waiting room in front.',
  demoTitle: 'From search to paid order',
  demoIntro: 'The normal path, a declined card, the last item and a flash sale.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Marketplace scenarios'),
  code: [
    {
      label: 'Never sell twice',
      bad: { title: 'Read, then write', code: `int available = stock.available(sku);
if (available >= 1) {
    stock.setAvailable(sku, available - 1);   // another buyer was here too
}` },
      good: { title: 'One atomic update', code: `int rows = jdbc.sql("""
        UPDATE stock SET available = available - 1
        WHERE sku = ? AND available >= 1""")
    .param(sku)
    .update();
if (rows == 0) throw new SoldOutException(sku);` },
    },
    {
      label: 'Checkout steps',
      note: 'A job calls this again for orders that got stuck. Every step must be safe to repeat.',
      code: `void advance(Order order) {
    switch (order.state()) {
        case PENDING -> {
            stock.reserve(order.id(), order.sku());          // unique per order id
            orders.moveTo(order.id(), RESERVED);
        }
        case RESERVED -> {
            PaymentResult result = payments.charge(order.id(), order.total());  // key = order id
            if (result.approved()) {
                orders.moveTo(order.id(), PAID);
            } else {
                stock.release(order.id());
                orders.moveTo(order.id(), PAYMENT_FAILED);
            }
        }
        default -> { }
    }
}`,
    },
    {
      label: 'Data model', lang: 'text',
      code: `product     (id, seller_id, title, attributes jsonb, price_minor, currency)
stock       (sku PK, available CHECK (available >= 0))
reservation (order_id PK, sku, expires_at)
orders      (id, buyer_id, state, total_minor, created_at)
order_item  (order_id, sku, quantity, price_minor)   -- price at the time of purchase`,
    },
  ],
  misconceptions: [
    { wrong: 'The cart should hold the stock.', right: 'Carts are often abandoned. Reserve at checkout, and for a short time.' },
    { wrong: 'The price in the search result is the price.', right: 'It is a copy. Read the real price at checkout and show the buyer if it has changed.' },
    { wrong: 'A payment timeout means the payment failed.', right: 'The result is unknown. Ask the provider or retry with the same key.' },
    { wrong: 'One distributed transaction over all services is the safe choice.', right: 'Payment providers do not take part in it, and it locks everything while one service is slow. Use a saga.' },
  ],
  followUps: [
    { q: 'What if the card was charged but the reservation has expired?', a: 'Try to reserve again. If the item is gone, refund automatically and tell the buyer. Make reservations a bit longer than the payment can take.' },
    { q: 'Choreography or orchestration?', a: 'For checkout I choose an orchestrator, because one place knows the state and the next step. Events between services work well for simple reactions such as emails.' },
    { q: 'How do buyers see their order at once?', a: 'Read orders from the primary, or show the order from the response of the checkout call. Do not read it from a copy that may be behind.' },
    { q: 'How do you pay the sellers?', a: 'Write each sale to a ledger, and pay out in a daily batch after the return period. Compare the totals with the payment provider each day.' },
  ],
  review: [
    {
      title: '1,012 orders for 1,000 phones',
      brief: 'After a flash sale, 12 buyers have to be told that their phone does not exist.',
      evidence: [
        { label: 'Reservation code', code: `@Transactional
public void reserve(String sku) {
    Stock s = stockRepository.findById(sku).orElseThrow();
    if (s.getAvailable() < 1) throw new SoldOutException(sku);
    s.setAvailable(s.getAvailable() - 1);
}` },
        { label: 'Setup', lang: 'text', code: `PostgreSQL, READ COMMITTED (default)
Stock has no @Version field
8 application pods` },
      ],
      diagnosis: {
        prompt: 'How could this happen inside a transaction?',
        options: [
          { text: 'Two transactions read the same value, and the later write replaces the earlier one.', points: 50, why: 'Right. This is a lost update, and READ COMMITTED allows it.' },
          { text: '@Transactional does not work with 8 pods.', points: 10, why: 'It works in each pod. The problem is what this isolation level allows.' },
          { text: 'The cache showed old stock.', points: 10, why: 'This code reads from the database.' },
          { text: 'PostgreSQL lost some writes.', points: 0, why: 'Every write was applied. They were based on old values.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'One conditional UPDATE (available - 1 WHERE available >= 1), with a CHECK constraint as a safety net.', points: 50, why: 'Best. The database checks and changes the value in one step.' },
          { text: 'Add @Version and retry on conflict.', points: 35, why: 'Correct, but a flash sale causes many conflicts and retries on this one row.' },
          { text: 'Make the method synchronized.', points: 0, why: 'It only protects one pod.' },
          { text: 'Keep 20 phones back as a reserve.', points: 10, why: 'A business workaround. The bug stays.' },
        ],
      },
      explain: 'Check and change in one atomic statement.',
    },
    {
      title: 'Orders stuck in RESERVED',
      brief: 'After a deploy, 340 orders stay in RESERVED for hours. Some of the cards were charged.',
      evidence: [
        { label: 'Log', lang: 'log', code: `INFO  order 8841 state=RESERVED
INFO  order 8841 charging card
INFO  shutdown requested
INFO  application stopped` },
        { label: 'Design note', lang: 'text', code: `Checkout runs in the request thread.
There is no job for unfinished orders.
charge() is sent without an idempotency key.` },
      ],
      diagnosis: {
        prompt: 'What is missing?',
        options: [
          { text: 'Nothing continues an order after a crash, and without a key it is not safe to charge again.', points: 50, why: 'Right. The state is saved, but nobody picks it up.' },
          { text: 'The payment provider was down.', points: 5, why: 'Some of the charges went through.' },
          { text: 'The database lost the PAID state.', points: 5, why: 'It was never written, because the pod stopped first.' },
          { text: 'The deploy was too fast.', points: 20, why: 'A graceful shutdown helps, but pods can also crash.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'A job that finds orders stuck for a few minutes and repeats the step, with the order id as idempotency key.', points: 50, why: 'Best. The order state says where to continue, and the key prevents a second charge.' },
          { text: 'Cancel all RESERVED orders after an hour.', points: 10, why: 'Buyers who were charged would lose their order.' },
          { text: 'Longer shutdown time.', points: 20, why: 'Fewer stuck orders, but a crash still causes them.' },
          { text: 'Ask support to check by hand.', points: 5, why: 'Fine for today only.' },
        ],
      },
      explain: 'Saved state, a job that continues, and steps that are safe to repeat.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
