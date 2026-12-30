// System design case: ride sharing (driver locations, matching, trip state, surge, payment).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TRIP = { id: 'trip', lane: 'side', label: 'Trip record', sub: 'relational, one row per trip' };

const SCENARIOS = [
  {
    id: 'location', label: 'Where are the drivers?',
    intro: '500,000 active drivers send their position every 5 seconds. That is 100,000 updates per second.',
    nodes: [
      { id: 'phone', label: 'driver phone', sub: 'every 5 s' },
      { id: 'loc', label: 'location service', sub: 'finds the map cell' },
      { id: 'mem', label: 'memory, by cell', sub: 'latest position only' },
      { id: 'log', label: 'event stream', sub: 'for history' },
      TRIP,
    ],
    steps: [
      { node: 'phone', text: 'Only the newest position matters. A lost update is replaced 5 seconds later.' },
      { node: 'loc', text: 'The position is turned into the id of a small map cell.' },
      { node: 'mem', text: 'The driver is stored under that cell in memory, with a short expiry.', kind: 'ok' },
      { node: 'log', text: 'The route of a trip is written from a stream, in batches.' },
      { node: 'trip', text: 'The trip database does not see any of these 100,000 writes.', kind: 'tx' },
    ],
    outcome: { text: 'Positions live in memory', ok: true, facts: [['Updates', '100,000/s'], ['If lost', 'complete again in 5 s']] },
  },
  {
    id: 'match', label: 'Find a driver',
    intro: 'A rider asks for a car. About 5 million trips per day are 58 requests per second.',
    nodes: [
      { id: 'rider', label: 'rider asks' },
      { id: 'near', label: 'nearby cells', sub: 'own cell + neighbours' },
      { id: 'eta', label: 'rank by arrival', sub: 'roads, not distance' },
      { id: 'offer', label: 'offer to one driver', sub: '15 s to accept' },
      TRIP,
    ],
    steps: [
      { node: 'rider', text: 'The request has a start, a destination and a price that was shown before.' },
      { node: 'near', text: 'Read the drivers in the rider\'s cell and the cells around it. A driver across the border of a cell may be the closest.' },
      { node: 'eta', text: 'A car on the other side of the river is close but takes long. Rank by driving time.' },
      { node: 'offer', text: 'The best driver gets the offer. After 15 seconds without an answer, the next one is asked.' },
      { node: 'trip', text: 'The accepted driver is written to the trip.', kind: 'ok' },
    ],
    outcome: { text: 'Closest by time, not distance', ok: true, facts: [['Search', 'a few cells, not all drivers'], ['Goal', 'matched in a few seconds']] },
  },
  {
    id: 'double', label: 'One driver, two riders',
    intro: 'Two matching servers choose the same driver at the same moment.',
    nodes: [
      { id: 's1', label: 'server 1', sub: 'driver 7 is free' },
      { id: 's2', label: 'server 2', sub: 'driver 7 is free' },
      { id: 'both', label: 'two offers', sub: 'both accepted' },
      { id: 'claim', label: 'claim first', sub: 'only one succeeds' },
      TRIP,
    ],
    steps: [
      { node: 's1', text: 'Server 1 reads that driver 7 is free.' },
      { node: 's2', text: 'Server 2 reads the same.', kind: 'warn' },
      { node: 'both', text: 'Both riders are told that driver 7 is coming.' },
      { node: 'trip', text: 'Two trips have the same driver, and one rider waits for nobody.', kind: 'bad' },
      { node: 'claim', text: 'Before an offer, the server claims the driver in one atomic step with an expiry. The other server moves on.' },
    ],
    outcome: { text: 'Driver promised to two riders', ok: false, facts: [['Fix', 'atomic claim with expiry'], ['Safety net', 'unique active trip per driver']] },
  },
  {
    id: 'trip', label: 'From request to payment',
    intro: 'The driver has accepted. The trip now goes through a few clear states.',
    nodes: [
      { id: 'assigned', label: 'ASSIGNED', sub: 'driver on the way' },
      { id: 'started', label: 'IN_PROGRESS', sub: 'rider is in the car' },
      { id: 'done', label: 'COMPLETED', sub: 'final price' },
      { id: 'pay', label: 'payment', sub: 'in the background' },
      TRIP,
    ],
    steps: [
      { node: 'assigned', text: 'Both phones follow each other through an open connection.' },
      { node: 'trip', text: 'Every change is one conditional update: from ASSIGNED only to IN_PROGRESS or CANCELLED.', kind: 'tx' },
      { node: 'started', text: 'If a phone is offline for a minute, it reads the state again when it is back.' },
      { node: 'done', text: 'The trip ends, and the event TripCompleted is saved with it.' },
      { node: 'pay', text: 'The card is charged from that event, with the trip id as key. The rider does not have to wait in the car.', kind: 'ok' },
    ],
    outcome: { text: 'Clear states, charged once', ok: true, facts: [['Truth', 'the trip row'], ['Payment', 'trip id as idempotency key']] },
  },
  {
    id: 'surge', label: 'The concert ends',
    intro: '20,000 people leave a stadium, and there are 300 drivers nearby.',
    nodes: [
      { id: 'demand', label: 'requests per cell', sub: 'last 5 minutes' },
      { id: 'supply', label: 'free drivers per cell' },
      { id: 'ratio', label: 'price factor', sub: 'for each area' },
      { id: 'show', label: 'shown first', sub: 'rider agrees' },
      TRIP,
    ],
    steps: [
      { node: 'demand', text: 'A stream job counts requests for each cell.' },
      { node: 'supply', text: 'The location service knows how many drivers are free there.' },
      { node: 'ratio', text: 'When there are many more requests than cars, the price goes up. That brings drivers and lowers demand.' },
      { node: 'show', text: 'The rider sees the price before asking for a car.' },
      { node: 'trip', text: 'The agreed price is saved with the trip, so a later change does not affect it.', kind: 'ok' },
    ],
    outcome: { text: 'Price fixed when the rider agrees', ok: true, facts: [['Input', 'demand and supply per cell'], ['Rule', 'save the price that was shown']] },
  },
];

export const lesson = {
  prefix: 'sdride',
  description: 'System design case study: a ride sharing service. Driver location updates, map cells, matching by arrival time, double booking, trip states, surge pricing and payment.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design an app where riders ask for a car, and a nearby driver picks them up.',
      'Two very different kinds of data meet here. Positions are many, quick, and may get lost. Trips and payments are few, and must be right.',
    ],
    how: [
      'Agree on the scope: request a ride, match a driver, follow the car, pay. Leave out shared rides, chat and driver sign-up.',
      'Estimate: 500,000 drivers ÷ 5 seconds = 100,000 position updates per second, but only 58 trips per second.',
      'Divide the map into cells, so that "who is nearby?" reads a few cells.',
      'Keep positions in memory and trips in a relational database.',
      'Split by city. A rider in Paris never needs a driver in Rome.',
    ],
    terms: [
      ['Geohash, H3', 'Ways to divide the map into cells with short ids.'],
      ['ETA', 'Estimated time of arrival, using roads and traffic.'],
      ['Matching', 'Choosing a driver for a request.'],
      ['State machine', 'A fixed list of states and allowed changes.'],
      ['Surge', 'A higher price while there are too few cars.'],
    ],
    example: {
      title: 'Trip states', lang: 'text',
      code: `REQUESTED -> ASSIGNED -> IN_PROGRESS -> COMPLETED -> PAID
    |            |
    |            +-> CANCELLED
    +-> NO_DRIVER_FOUND`,
    },
    readMore: [
      { title: 'Redis geospatial', url: 'https://redis.io/docs/latest/develop/data-types/geospatial/', note: 'Store positions and search nearby' },
      { title: 'H3', url: 'https://h3geo.org/docs/', note: 'Hexagonal map cells and their neighbours' },
    ],
  },
  sayIt: 'The numbers split this design in two. Positions arrive 100,000 times per second, but only the latest one matters, so I keep them in memory by map cell with a short expiry. Trips are about 58 per second and involve money, so they go into a relational database with clear states. To match, I read the rider\'s cell and its neighbours, rank the free drivers by arrival time, and claim one with an atomic operation before I send the offer, so nobody is promised twice. When a trip ends, an event starts the payment with the trip id as idempotency key. Everything is split by city, so a failure in one city stays there.',
  demoTitle: 'One ride from tap to payment',
  demoIntro: 'Positions, matching, a double booking, the trip and a busy evening.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Ride sharing scenarios'),
  code: [
    {
      label: 'Claim a driver',
      note: 'setIfAbsent is atomic in Redis. The claim ends by itself if this server crashes.',
      bad: { title: 'Check, then act', code: `if (drivers.isFree(driverId)) {
    drivers.markBusy(driverId);      // another server was here too
    offer(driverId, tripId);
}` },
      good: { title: 'One atomic claim', code: `Boolean claimed = redis.opsForValue().setIfAbsent(
    "claim:driver:" + driverId, tripId.toString(), Duration.ofSeconds(20));
if (Boolean.TRUE.equals(claimed)) {
    offer(driverId, tripId);         // the driver has 15 s to accept
} else {
    tryNextDriver(tripId);
}` },
    },
    {
      label: 'Allowed changes only', lang: 'text',
      note: 'The second index is the safety net if a claim ever fails.',
      code: `UPDATE trip SET state = 'IN_PROGRESS', started_at = now()
WHERE id = 5512 AND state = 'ASSIGNED';
-- 0 rows: it was cancelled in the meantime, so read it again

CREATE UNIQUE INDEX one_active_trip ON trip (driver_id)
WHERE state IN ('ASSIGNED', 'IN_PROGRESS');`,
    },
    {
      label: 'Nearby drivers', lang: 'text',
      code: `GEOADD drivers:paris 2.3522 48.8566 driver:7

GEOSEARCH drivers:paris FROMLONLAT 2.3500 48.8570
  BYRADIUS 2 km ASC COUNT 20

Members of a geo set do not expire one by one:
keep a "last seen" time and skip drivers who are silent.`,
    },
  ],
  misconceptions: [
    { wrong: 'Write every position to the main database.', right: 'That is 100,000 writes per second for data that is old after 5 seconds. Keep the latest in memory, and store trip routes in batches.' },
    { wrong: 'The nearest driver is the best one.', right: 'Rivers, one-way streets and traffic matter. Rank by arrival time.' },
    { wrong: 'Looking in the rider\'s cell is enough.', right: 'The closest car may be just across the border of the cell. Always include the neighbours.' },
    { wrong: 'Charge the card before the ride can end.', right: 'Payment can be slow or fail. Finish the trip, then charge in the background and retry safely.' },
  ],
  followUps: [
    { q: 'What size should the cells be?', a: 'Small enough to hold tens of drivers, not thousands. A cell of a few hundred metres works in a city centre. In the countryside, search more rings of cells or use larger ones.' },
    { q: 'What happens if the location memory is lost?', a: 'Matching gets worse for a few seconds until all drivers have sent their next position. Running trips are safe in the database.' },
    { q: 'Should each rider get the best driver at once?', a: 'You can wait a few seconds, collect requests, and find the best overall assignment. Total waiting time falls, but each rider waits slightly longer for an answer.' },
    { q: 'How does the rider see the car move?', a: 'The driver\'s position for this trip is sent to the rider over an open connection every few seconds, and the app draws a smooth movement in between.' },
  ],
  review: [
    {
      title: 'The database cannot keep up',
      brief: 'After growing to 200,000 drivers, the trip database is at 100% and riders cannot book.',
      evidence: [
        { label: 'Top statement', lang: 'text', code: `UPDATE driver SET lat = ?, lng = ?, updated_at = now() WHERE id = ?
40,000 calls/s, 91% of database time` },
        { label: 'Other load', lang: 'text', code: `trip inserts and updates: 120/s` },
      ],
      diagnosis: {
        prompt: 'What is the design problem?',
        options: [
          { text: 'Short-lived positions are written to the same durable database that handles trips.', points: 50, why: 'Right. Data nobody needs after 5 seconds blocks data that must be safe.' },
          { text: 'An index on driver.id is missing.', points: 5, why: 'The updates are simple. There are just too many of them.' },
          { text: 'There are too many trips.', points: 0, why: '120 per second is small.' },
          { text: 'The database needs read replicas.', points: 10, why: 'This is write load, and replicas repeat every write.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Keep the latest positions in memory by map cell, and store routes from a stream in batches.', points: 50, why: 'Best. The trip database goes back to 120 writes per second.' },
          { text: 'Send positions every 30 seconds.', points: 15, why: 'Less load, but matching and the map become poor.' },
          { text: 'Shard the database by driver.', points: 20, why: 'It works, but it is expensive for data that you do not need to keep.' },
          { text: 'Buy a larger database server.', points: 10, why: 'It helps until the next growth step.' },
        ],
      },
      explain: 'Different data deserves different storage. Ask what happens if it is lost.',
    },
    {
      title: 'Two riders, one car',
      brief: 'On busy evenings, about 1 in 500 riders is assigned a driver who is already on the way to someone else.',
      evidence: [
        { label: 'Matching code', code: `Driver best = findFreeDrivers(rider).getFirst();
best.setStatus(BUSY);
driverRepository.save(best);
notifications.offer(best, rider);` },
        { label: 'Setup', lang: 'text', code: `12 matching servers, each handles requests from all cities` },
      ],
      diagnosis: {
        prompt: 'Why does it happen on busy evenings?',
        options: [
          { text: 'Several servers read the same free driver before one of them has saved BUSY.', points: 50, why: 'Right. More requests mean more overlaps between reading and writing.' },
          { text: 'Drivers accept two rides on purpose.', points: 5, why: 'The system offered them both.' },
          { text: 'The positions are too old.', points: 10, why: 'That gives a poor match, not a double one.' },
          { text: 'The notifications are sent twice.', points: 5, why: 'Two different riders were matched.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'An atomic claim with an expiry before the offer, and a unique index on active trips per driver.', points: 50, why: 'Best. The claim prevents the race, and the database refuses any case that slips through.' },
          { text: 'Give each city one matching server.', points: 30, why: 'No overlap, but you need a safe failover and a limit per city.' },
          { text: 'Check the status again just before the offer.', points: 10, why: 'The gap is smaller, but it is still there.' },
          { text: 'Apologise and give a voucher.', points: 0, why: 'The bug stays.' },
        ],
      },
      explain: 'Claim in one atomic step, and let the database enforce the rule.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
