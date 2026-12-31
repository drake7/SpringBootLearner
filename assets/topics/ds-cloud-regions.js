// Distributed systems: running in several cloud zones and regions. Autoscaling, zone failure, region failover, RTO and RPO.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DATA = { id: 'data', lane: 'side', label: 'Data', sub: 'primary and copies' };

const SCENARIOS = [
  {
    id: 'zone', label: 'A zone fails',
    intro: 'A payment API runs in one region, spread over three zones. Each zone is a separate data centre.',
    nodes: [
      { id: 'lb', label: 'load balancer', sub: 'in 3 zones' },
      { id: 'a', label: 'zone A', sub: 'power failure' },
      { id: 'bc', label: 'zones B and C', sub: '50% more load' },
      { id: 'new', label: 'new copies', sub: 'in B and C' },
      DATA,
    ],
    steps: [
      { node: 'a', text: 'A third of the servers disappear.', kind: 'bad' },
      { node: 'lb', text: 'Health checks fail, and traffic goes only to B and C.' },
      { node: 'bc', text: 'Each one now carries a half instead of a third. This works only if there was room.' },
      { node: 'data', text: 'The database standby in zone B takes over. It was copied synchronously, so nothing is lost.', kind: 'tx' },
      { node: 'new', text: 'Autoscaling fills up the missing capacity.', kind: 'ok' },
    ],
    outcome: { text: 'Region survives a lost zone', ok: true, facts: [['Plan', 'at most 66% load per zone'], ['Between zones', 'about 1 ms, so sync copies work']] },
  },
  {
    id: 'scale', label: 'Autoscaling is not instant',
    intro: 'At 09:00 a push message brings five times the normal traffic within 30 seconds.',
    nodes: [
      { id: 'spike', label: '5x traffic', sub: 'at 09:00:00' },
      { id: 'see', label: 'metric reacts', sub: '09:01' },
      { id: 'boot', label: 'servers start', sub: 'until 09:04' },
      { id: 'err', label: '4 minutes', sub: 'of errors' },
      DATA,
    ],
    steps: [
      { node: 'spike', text: 'The load rises faster than any new server can start.' },
      { node: 'see', text: 'The CPU average has to rise first, and that takes a minute.' },
      { node: 'boot', text: 'Then machines start, pull the image and warm up.', kind: 'warn' },
      { node: 'err', text: 'Until then, the existing copies are overloaded.', kind: 'bad' },
      { node: 'data', text: 'The database does not scale out at all. More servers can even overload it.' },
    ],
    outcome: { text: 'Errors until servers are ready', ok: false, facts: [['Known peaks', 'scale before they start'], ['Unknown peaks', 'spare room and load shedding']] },
  },
  {
    id: 'region', label: 'A region fails',
    intro: 'The whole Frankfurt region is unreachable. A smaller copy of the system is running in Dublin.',
    nodes: [
      { id: 'down', label: 'Frankfurt is down' },
      { id: 'decide', label: 'people decide', sub: 'runbook, 5 min' },
      { id: 'promote', label: 'Dublin scales up', sub: 'takes writes' },
      { id: 'dns', label: 'traffic moves', sub: 'DNS or global balancer' },
      DATA,
    ],
    steps: [
      { node: 'down', text: 'No server in Frankfurt answers.', kind: 'bad' },
      { node: 'decide', text: 'Moving back and forth is risky, so a person confirms the step.' },
      { node: 'data', text: 'Copies between regions are asynchronous. The last 2 seconds of writes are missing in Dublin.', kind: 'warn' },
      { node: 'promote', text: 'The database in Dublin becomes the primary, and more servers start.' },
      { node: 'dns', text: 'Users reach Dublin after about 15 minutes in total. The missing payments are reconciled later.', kind: 'ok' },
    ],
    outcome: { text: 'Back in 15 minutes, 2 seconds lost', ok: true, facts: [['RTO', '15 minutes'], ['RPO', '2 seconds']] },
  },
  {
    id: 'active', label: 'Two regions take writes',
    intro: 'To avoid any failover, both regions accept writes for all customers.',
    nodes: [
      { id: 'fra', label: 'Frankfurt', sub: 'balance 100, pays 80' },
      { id: 'dub', label: 'Dublin', sub: 'balance 100, pays 70' },
      { id: 'sync', label: 'copies meet', sub: 'both happened' },
      { id: 'home', label: 'home region', sub: 'one writer per customer' },
      DATA,
    ],
    steps: [
      { node: 'fra', text: 'A payment of 80 is accepted.' },
      { node: 'dub', text: 'Within the same 100 ms, another device pays 70 in Dublin, which still sees 100.', kind: 'warn' },
      { node: 'sync', text: 'The changes cross each other on the way.' },
      { node: 'data', text: '150 were paid from a balance of 100. No merge rule can make this right.', kind: 'bad' },
      { node: 'home', text: 'Give every customer a home region that handles their writes. Both regions work, but never on the same account.' },
    ],
    outcome: { text: 'Account overdrawn by 50', ok: false, facts: [['Fix', 'one home region per customer'], ['Fine for', 'data that can be merged']] },
  },
];

export const lesson = {
  prefix: 'dscloud',
  description: 'Distributed systems in the cloud: availability zones and regions, autoscaling delays, disaster recovery with RTO and RPO, failover, and why active-active writes are hard for money.',
  versions: ['Distributed systems', 'Cloud'],
  basics: {
    what: [
      'Cloud providers divide the world into regions, such as Frankfurt, and each region into zones, which are separate data centres close to each other.',
      'You choose how much failure to survive: a server, a zone, or a whole region. Each step costs more.',
    ],
    how: [
      'Run copies in at least two, better three zones. This should be the normal case.',
      'Keep enough room to lose one zone.',
      'Let the number of servers follow the load, but know that this takes minutes.',
      'Decide with the business how long you may be down (RTO) and how much data you may lose (RPO).',
      'Pick a plan for losing a region that fits these two numbers, and practise it.',
    ],
    terms: [
      ['Region', 'A geographic area with several data centres.'],
      ['Availability zone', 'A separate data centre inside a region.'],
      ['RTO', 'Recovery time objective: how long recovery may take.'],
      ['RPO', 'Recovery point objective: how much recent data may be lost.'],
      ['Warm standby', 'A small running copy that can grow.'],
      ['Active-active', 'Several regions serve users at the same time.'],
    ],
    example: {
      title: 'Plans for losing a region', lang: 'text',
      code: `Plan                 Back after     Cost
Backup and restore   hours          low
Pilot light          tens of min    data copied, servers off
Warm standby         minutes        small copy is running
Active-active        near zero      two full systems, hard data questions`,
    },
    readMore: [
      { title: 'Disaster recovery options', url: 'https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html', note: 'AWS whitepaper: the four strategies' },
      { title: 'RTO and RPO', url: 'https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html', note: 'AWS Reliability Pillar: definitions' },
    ],
  },
  sayIt: 'My default is one region with three zones, because zones fail more often than regions, and copies between them can be synchronous. I plan the load so that two zones can carry everything. For losing a region, I ask the business for two numbers: how long can we be down, and how many seconds of data can we lose? Then I choose between backups, a pilot light, a warm standby and active-active. Copies between regions are asynchronous, so a failover can lose the last seconds, and we reconcile them. For money I avoid two regions writing the same account, and give each customer a home region. A failover plan that was never practised does not count.',
  demoTitle: 'Lose a zone, then a region',
  demoIntro: 'What fails, how fast you recover, and what data you lose.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Cloud failure scenarios'),
  code: [
    {
      label: 'Spread over zones (Kubernetes)', lang: 'yaml',
      code: `spec:
  replicas: 6
  template:
    spec:
      topologySpreadConstraints:
        - maxSkew: 1
          topologyKey: topology.kubernetes.io/zone
          whenUnsatisfiable: DoNotSchedule
          labelSelector:
            matchLabels:
              app: payments`,
    },
    {
      label: 'Autoscaling with room', lang: 'yaml',
      note: 'A target of 50% leaves room for a lost zone and for the minutes until new pods are ready.',
      code: `apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: payments
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: payments
  minReplicas: 6
  maxReplicas: 30
  metrics:
    - type: Resource
      resource:
        name: cpu
        target:
          type: Utilization
          averageUtilization: 50`,
    },
    {
      label: 'Home region per customer',
      code: `Region home = customers.homeRegion(customerId);     // stored, changes rarely
if (home != thisRegion) {
    return regionClients.get(home).createPayment(request);  // slower, but one writer
}
return payments.create(request);`,
    },
  ],
  misconceptions: [
    { wrong: 'The cloud makes my system highly available.', right: 'It offers zones and regions. Your system has to use them.' },
    { wrong: 'Autoscaling handles any peak.', right: 'New servers take minutes. Keep some room, and scale up before known events.' },
    { wrong: 'Active-active is the best plan for everyone.', right: 'It is the most expensive, and conflicting writes are hard to solve. Many businesses can accept 15 minutes.' },
    { wrong: 'We have a standby, so we are safe.', right: 'Only if you test it. Missing permissions and old configuration show up during the first real failover.' },
  ],
  followUps: [
    { q: 'Why not copy synchronously between regions?', a: 'Each write would wait for a round trip, roughly 25 ms between Frankfurt and Dublin and far more across an ocean. Some databases do it, and you pay with slower writes.' },
    { q: 'Why keep a person in the failover decision?', a: 'A wrong automatic failover can cause two primaries or lose data for a problem that lasts one minute. Automate the steps, and let a person press the button.' },
    { q: 'How do you send users to the closest region?', a: 'With DNS that answers by location or latency, or with one global address whose traffic enters the provider\'s network nearby.' },
    { q: 'How do you practise?', a: 'Move real traffic to the other region on a planned day, several times a year. Measure how long it takes and compare it with your RTO.' },
  ],
  quiz: [
    {
      q: 'You run in 3 zones and want to survive losing one. How full may each zone be?',
      options: ['100%', 'About 66%', 'About 90%', 'About 33%'],
      answer: 1, explain: 'Two zones must carry the load of three: 3 × 66% is about 2 × 100%.',
    },
    {
      q: 'The last backup is from midnight. The database is lost at 10:00. What does this say about the RPO?',
      options: ['Up to 10 hours of data are lost', 'Recovery takes 10 hours', 'Nothing is lost', 'The RTO is midnight'],
      answer: 0, explain: 'RPO is about lost data. RTO is about how long recovery takes.',
    },
    {
      q: 'Why can a region failover lose a few seconds of data?',
      options: ['Backups are encrypted', 'DNS is slow', 'Servers restart', 'Copies between regions are usually asynchronous'],
      answer: 3, explain: 'The primary confirms writes before the other region has them.',
    },
    {
      q: 'A TV advert at 20:15 will bring 10 times the traffic. What do you do?',
      options: ['Trust autoscaling', 'Switch off health checks', 'Scale up before 20:15', 'Move to another region'],
      answer: 2, explain: 'Starting servers takes minutes, and the peak arrives in seconds.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
