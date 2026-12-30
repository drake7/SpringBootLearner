// System design case: instant messaging (1:1 and groups, delivery states, offline users, presence).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STORE = { id: 'db', lane: 'side', label: 'Message store', sub: 'partition: chat, sorted by number' };

const SCENARIOS = [
  {
    id: 'online', label: 'Both are online',
    intro: 'Ana sends "hi" to Bo. Both have the app open, and are connected to different servers.',
    nodes: [
      { id: 'ana', label: "Ana's phone", sub: 'open WebSocket' },
      { id: 'g1', label: 'gateway 1', sub: 'holds her connection' },
      { id: 'chat', label: 'chat service', sub: 'gives number 58' },
      { id: 'g2', label: 'gateway 2', sub: "holds Bo's connection" },
      { id: 'bo', label: "Bo's phone" },
      STORE,
    ],
    steps: [
      { node: 'ana', text: 'The message goes over a connection that is already open, with an id made by the phone.' },
      { node: 'g1', text: 'The gateway only keeps connections. It passes the message on.' },
      { node: 'chat', text: 'The chat service gives the message the next number in this chat.' },
      { node: 'db', text: 'It is stored first. Now Ana sees one tick: sent.', kind: 'tx' },
      { node: 'g2', text: 'A session table says that Bo is on gateway 2.' },
      { node: 'bo', text: 'Bo\'s phone confirms, and Ana sees two ticks: delivered.', kind: 'ok' },
    ],
    outcome: { text: 'Stored first, then delivered', ok: true, facts: [['Sent', 'the server has stored it'], ['Delivered', "Bo's phone confirmed"]] },
  },
  {
    id: 'offline', label: 'Bo is offline',
    intro: 'Bo is on a plane. Ana sends three messages.',
    nodes: [
      { id: 'chat', label: 'chat service', sub: 'numbers 59 to 61' },
      { id: 'none', label: 'no session', sub: 'for Bo' },
      { id: 'push', label: 'push notification', sub: 'Apple or Google' },
      { id: 'sync', label: 'Bo lands', sub: '"give me all after 58"' },
      STORE,
    ],
    steps: [
      { node: 'chat', text: 'The messages get their numbers as usual.' },
      { node: 'db', text: 'All three are stored.', kind: 'tx' },
      { node: 'none', text: 'The session table has no gateway for Bo.' },
      { node: 'push', text: 'A push message wakes the phone when it is back. It is only a hint, and may get lost.' },
      { node: 'sync', text: 'The app connects and asks for everything after number 58. It gets 59, 60 and 61 in order.', kind: 'ok' },
    ],
    outcome: { text: 'Nothing lost, order kept', ok: true, facts: [['Key idea', 'ask for all after my last number'], ['Push', 'a hint, not the delivery']] },
  },
  {
    id: 'retry', label: 'The reply got lost',
    intro: 'Ana is in a lift. Her message is stored, but the confirmation never reaches her phone.',
    nodes: [
      { id: 'send', label: 'send', sub: 'client id a1b2' },
      { id: 'lost', label: 'confirmation lost' },
      { id: 'again', label: 'send again', sub: 'same id a1b2' },
      { id: 'same', label: 'same number 62', sub: 'no second copy' },
      STORE,
    ],
    steps: [
      { node: 'send', text: 'The phone made the id before sending.' },
      { node: 'db', text: 'The message is stored as number 62.', kind: 'tx' },
      { node: 'lost', text: 'The connection breaks at the wrong moment.', kind: 'warn' },
      { node: 'again', text: 'The phone cannot know what happened, so it sends the message again.' },
      { node: 'same', text: 'The server knows the id a1b2 and answers with number 62. Bo sees the message once.', kind: 'ok' },
    ],
    outcome: { text: 'Sent twice, shown once', ok: true, facts: [['Client', 'retries until confirmed'], ['Server', 'unique client id']] },
  },
  {
    id: 'crash', label: 'A gateway dies',
    intro: 'A gateway with 100,000 open connections loses power.',
    nodes: [
      { id: 'dead', label: 'gateway 7 dies', sub: '100,000 users' },
      { id: 'storm', label: 'all reconnect', sub: 'at the same second' },
      { id: 'over', label: 'gateway 8 overloaded' },
      { id: 'calm', label: 'random wait', sub: 'spread over 30 s' },
      STORE,
    ],
    steps: [
      { node: 'dead', text: 'No message is lost, because gateways store nothing.' },
      { node: 'db', text: 'Everything is still in the message store.', kind: 'tx' },
      { node: 'storm', text: 'All the phones notice at once and connect again immediately.', kind: 'bad' },
      { node: 'over', text: 'The next gateway falls over too, and the problem moves on.', kind: 'bad' },
      { node: 'calm', text: 'With a random wait of up to 30 seconds, about 3,300 connect per second across all gateways.' },
    ],
    outcome: { text: 'Reconnect storm without jitter', ok: false, facts: [['Fix', 'random wait, growing on failure'], ['Also', 'spare capacity on every gateway']] },
  },
  {
    id: 'group', label: 'A group of 500',
    intro: 'Someone posts in a group with 500 members. 200 of them are online.',
    nodes: [
      { id: 'post', label: 'one message' },
      { id: 'once', label: 'stored once', sub: 'per chat, not per member' },
      { id: 'fan', label: 'find members', sub: '200 online, 40 gateways' },
      { id: 'read', label: 'others later', sub: 'by last number' },
      STORE,
    ],
    steps: [
      { node: 'post', text: 'The message gets the next number of the group chat.' },
      { node: 'once', text: 'It is stored one time, not 500 times.' },
      { node: 'db', text: 'Each member only has a "read up to" number.', kind: 'tx' },
      { node: 'fan', text: 'It goes to 40 gateways, and each one passes it to its own members.', kind: 'ok' },
      { node: 'read', text: 'The other 300 fetch it when they open the app.' },
    ],
    outcome: { text: 'One stored message, 40 sends', ok: true, facts: [['Unread count', 'last number minus read number'], ['Huge channels', 'members fetch, no push to all']] },
  },
];

export const lesson = {
  prefix: 'sdchat',
  description: 'System design case study: real-time messaging. WebSocket gateways, ordering with sequence numbers, offline delivery, duplicates and retries, groups, reconnect storms and presence.',
  versions: ['System design case'],
  basics: {
    what: [
      'Design a messaging app with private chats and groups. Messages should arrive in well under a second, in order, and never get lost.',
      'The new part, compared with a normal website, is that the server has to start sending. That needs a connection which stays open.',
    ],
    how: [
      'Agree on the scope: private chats, groups up to 500, delivery states, offline users. Leave out calls and media.',
      'Estimate: 50M daily users × 40 messages = 2 billion per day, about 23,000 per second.',
      'Keep connections in simple gateways, and the logic in a chat service behind them.',
      'Store each message before you confirm it.',
      'Give messages a number per chat. Order, gaps, sync and unread counts all follow from it.',
    ],
    terms: [
      ['WebSocket', 'A connection that stays open and works in both directions.'],
      ['Gateway', 'A server that holds many open connections.'],
      ['Session table', 'Which user is connected to which gateway.'],
      ['Sequence number', 'A counter per chat that defines the order.'],
      ['Heartbeat', 'A small regular signal that says "I am still here".'],
      ['Presence', 'Whether a user is online.'],
    ],
    example: {
      title: 'Messages on the connection', lang: 'text',
      code: `-> send      {chat: 9, clientId: "a1b2", text: "hi"}
<- accepted  {clientId: "a1b2", seq: 58}
<- message   {chat: 9, seq: 59, from: "bo", text: "hello"}
-> delivered {chat: 9, seq: 59}
-> sync      {chat: 9, after: 59}`,
    },
    readMore: [
      { title: 'WebSockets', url: 'https://docs.spring.io/spring-framework/reference/web/websocket.html', note: 'Spring Framework reference' },
      { title: 'Cassandra architecture', url: 'https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html', note: 'Partitioning and replication for a large message store' },
    ],
  },
  sayIt: 'Clients keep a WebSocket open to a gateway, and a session table records which gateway each user is on. The chat service gives each message a number within its chat, stores it, and only then confirms it. If the receiver is online, it goes to their gateway. If not, a push notification wakes the app, and the app asks for everything after its last number. That one rule covers offline users, lost connections and gateway crashes. Clients retry with their own message id, so duplicates are stored once. Group messages are stored once per group. When a gateway dies, clients reconnect after a random wait, so they do not take down the next one.',
  demoTitle: 'Follow a message',
  demoIntro: 'Online, offline, a lost reply, a dead server and a large group.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Messaging scenarios'),
  code: [
    {
      label: 'Store, then confirm',
      bad: { title: 'Confirm first', code: `void onSend(Send m) {
    reply(m.clientId(), "accepted");     // user sees a tick
    deliver(m);
    store.save(m);                       // a crash here loses the message
}` },
      good: { title: 'Store first', code: `void onSend(Send m) {
    // returns the existing number if this clientId was stored before
    long seq = store.append(m.chatId(), m.senderId(), m.clientId(), m.text());
    reply(m.clientId(), seq);
    deliver(m.chatId(), seq, m.text());  // may fail: sync repairs it
}` },
    },
    {
      label: 'Reconnect with a random wait',
      code: `Duration nextWait(int attempt) {
    long capMillis = Math.min(60_000L, 1_000L << Math.min(attempt, 6));
    return Duration.ofMillis(ThreadLocalRandom.current().nextLong(capMillis));
}`,
    },
    {
      label: 'Data model', lang: 'text',
      code: `message  (chat_id, seq, sender_id, client_id, text, sent_at)
          partition: chat_id    sorted by: seq
member   (chat_id, user_id, delivered_seq, read_seq)
session  (user_id, device_id) -> gateway      in Redis, expires without heartbeats

unread = last seq in the chat - read_seq`,
    },
  ],
  misconceptions: [
    { wrong: 'Sort messages by the time on the phone.', right: 'Phone clocks are wrong and can be changed. Use a number given by the server for each chat.' },
    { wrong: 'All messages need one global order.', right: 'Only the order inside a chat is visible. A global counter would be a bottleneck for no benefit.' },
    { wrong: 'A push notification delivers the message.', right: 'It can be delayed or dropped. The app always syncs from the store.' },
    { wrong: 'An open connection means that the user is online.', right: 'Connections can be dead without anyone noticing. Use heartbeats with a timeout.' },
  ],
  followUps: [
    { q: 'How many gateways do you need?', a: 'With 10 million users connected at the same time and 100,000 connections per server, 100 gateways, plus spare ones for failures and deploys. Memory per connection is usually the limit.' },
    { q: 'Who gives out the sequence numbers?', a: 'One owner per chat at any time, for example by sending each chat to the same partition. Different chats are independent, so this scales well.' },
    { q: 'How do you show who is online?', a: 'Gateways refresh a key with a short expiry in Redis on each heartbeat. Tell only people who have the chat open, and wait a few seconds before showing "offline".' },
    { q: 'What changes with end-to-end encryption?', a: 'The server stores text it cannot read. Numbers and delivery stay the same, but search has to run on the phone, and each device of a user needs its own copy of the keys.' },
  ],
  review: [
    {
      title: 'Messages disappear when people travel',
      brief: 'Users who lose their connection for a minute never see some of the messages from that time, unless they reinstall the app.',
      evidence: [
        { label: 'Delivery code', code: `void deliver(Message m, long userId) {
    String gateway = sessions.get(userId);
    if (gateway != null) gateways.send(gateway, userId, m);
    else push.notify(userId, m.preview());
}` },
        { label: 'App start', lang: 'text', code: `connect WebSocket
show local messages
wait for new ones` },
      ],
      diagnosis: {
        prompt: 'Why are the messages missing?',
        options: [
          { text: 'After reconnecting, the app never asks for what it missed. It relies on live delivery only.', points: 50, why: 'Right. The messages are stored, but nobody fetches them.' },
          { text: 'The store loses messages.', points: 5, why: 'Reinstalling brings them back, so they are stored.' },
          { text: 'Push notifications are too slow.', points: 10, why: 'Push is only a hint. Delivery must not depend on it.' },
          { text: 'The session entry is out of date.', points: 25, why: 'This is how single messages get lost, but the missing sync makes it permanent.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'On every connect, send the last number per chat and load everything after it. Also load missing messages when the app sees a gap.', points: 50, why: 'Best. This repairs every kind of missed delivery.' },
          { text: 'Retry each delivery three times.', points: 15, why: 'It does not help if the phone is offline for a minute.' },
          { text: 'Load the full history at every start.', points: 20, why: 'Complete, but slow and expensive.' },
          { text: 'Send all messages as push notifications too.', points: 5, why: 'They are not reliable either.' },
        ],
      },
      explain: 'Live delivery is the fast path. Sync by number is what makes it reliable.',
    },
    {
      title: 'One crash takes down everything',
      brief: 'A single gateway crashed at 18:02. By 18:05 all 12 gateways had crashed.',
      evidence: [
        { label: 'Log', lang: 'log', code: `18:02:10 ERROR gateway-3 out of memory, 95,000 connections lost
18:02:11 WARN  gateway-5 41,000 new connections in 1 s
18:02:14 ERROR gateway-5 out of memory
18:02:15 WARN  gateway-8 88,000 new connections in 1 s` },
        { label: 'Client code', lang: 'text', code: `onDisconnect: connect()     // at once, without limit` },
      ],
      diagnosis: {
        prompt: 'What happened?',
        options: [
          { text: 'All clients reconnected at once, which overloaded the next gateway, and so on.', points: 50, why: 'Right. Each crash made the next wave larger.' },
          { text: 'A bad message crashed each gateway.', points: 10, why: 'The log shows memory running out after waves of connections.' },
          { text: 'The database was down.', points: 0, why: 'Nothing in the log points to it.' },
          { text: 'There were too few gateways.', points: 20, why: 'More room would help, but the instant reconnect is what spreads the crash.' },
        ],
      },
      fix: {
        prompt: 'What do you change?',
        options: [
          { text: 'Clients wait a random and growing time, gateways limit connections and new connections per second, and there is room to lose one.', points: 50, why: 'Best. It protects both sides and does not depend on every client being updated.' },
          { text: 'Double the memory of the gateways.', points: 15, why: 'The same thing happens at a higher number.' },
          { text: 'Clients wait exactly 10 seconds.', points: 10, why: 'They all come back together, 10 seconds later.' },
          { text: 'Restart gateways faster.', points: 5, why: 'They crash again faster.' },
        ],
      },
      explain: 'Add a random wait on the client and limits on the server.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
