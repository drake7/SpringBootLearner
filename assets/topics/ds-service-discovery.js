// Distributed systems: service registration and discovery, stale entries, client-side and server-side discovery.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const REG = { id: 'reg', lane: 'side', label: 'Service registry', sub: 'name → addresses' };

const SCENARIOS = [
  {
    id: 'static', label: 'Addresses in a file',
    intro: 'The orders service has the addresses of three payment servers in its configuration.',
    nodes: [
      { id: 'file', label: 'config file', sub: '3 fixed addresses' },
      { id: 'scale', label: 'payments scales', sub: 'to 6 copies' },
      { id: 'move', label: 'one is replaced', sub: 'new address' },
      { id: 'err', label: 'errors', sub: '1 in 3 calls' },
      REG,
    ],
    steps: [
      { node: 'file', text: 'This works as long as nothing changes.' },
      { node: 'scale', text: 'Three new copies start, but nobody calls them.', kind: 'warn' },
      { node: 'move', text: 'A server is replaced and gets a new address.' },
      { node: 'err', text: 'Orders keeps calling the old one until somebody edits the file.', kind: 'bad' },
      { node: 'reg', text: 'What is missing is one place that always knows who is there.' },
    ],
    outcome: { text: 'Every change needs a new config', ok: false, facts: [['Fine for', 'a few servers that never move'], ['Not for', 'containers and autoscaling']] },
  },
  {
    id: 'register', label: 'Register and look up',
    intro: 'Now each copy announces itself when it starts.',
    nodes: [
      { id: 'start', label: 'payments copy starts' },
      { id: 'beat', label: 'heartbeat', sub: 'every few seconds' },
      { id: 'ask', label: 'orders asks', sub: '"where is payments?"' },
      { id: 'call', label: 'calls one copy', sub: 'from its local list' },
      REG,
    ],
    steps: [
      { node: 'start', text: 'When it is ready for work, the copy sends its name and address.' },
      { node: 'reg', text: 'The registry adds it to the list for "payments".', kind: 'tx' },
      { node: 'beat', text: 'Regular signals keep the entry alive.' },
      { node: 'ask', text: 'Orders fetches the list, keeps a copy, and is told about changes.' },
      { node: 'call', text: 'It picks an address from its own copy, so the registry is not involved in each call.', kind: 'ok' },
    ],
    outcome: { text: 'New copies get traffic by themselves', ok: true, facts: [['Announce', 'when ready, not when started'], ['Lookup', 'from a local copy']] },
  },
  {
    id: 'stale', label: 'A crashed copy in the list',
    intro: 'A copy of payments dies without saying goodbye.',
    nodes: [
      { id: 'die', label: 'copy 2 dies' },
      { id: 'still', label: 'still in the list', sub: 'until the timeout' },
      { id: 'try', label: 'call fails', sub: 'connection refused' },
      { id: 'next', label: 'try another copy', sub: 'works' },
      REG,
    ],
    steps: [
      { node: 'die', text: 'There is no message, only silence.' },
      { node: 'reg', text: 'The registry waits for some missed heartbeats before it removes the entry.', kind: 'tx' },
      { node: 'still', text: 'For these seconds, the list is wrong. This cannot be avoided.', kind: 'warn' },
      { node: 'try', text: 'A caller picks the dead copy and gets an error quickly.' },
      { node: 'next', text: 'It tries another copy once, and avoids the bad one for a while.', kind: 'ok' },
    ],
    outcome: { text: 'Callers survive an old list', ok: true, facts: [['The list', 'is always a little old'], ['So', 'timeouts and one retry elsewhere']] },
  },
  {
    id: 'k8s', label: 'On Kubernetes',
    intro: 'The same idea is already built in. Orders calls http://payments.',
    nodes: [
      { id: 'pod', label: 'pod becomes ready', sub: 'readiness probe' },
      { id: 'dns', label: 'DNS: payments', sub: 'one stable address' },
      { id: 'node', label: 'network rules', sub: 'pick a ready pod' },
      { id: 'old', label: 'pod stops', sub: 'leaves the list' },
      REG,
    ],
    steps: [
      { node: 'pod', text: 'The probe succeeds, so the pod may receive traffic.' },
      { node: 'reg', text: 'Kubernetes keeps the list of ready pods for each Service.', kind: 'tx' },
      { node: 'dns', text: 'The name payments leads to one address that does not change.' },
      { node: 'node', text: 'Each new connection is sent to one of the ready pods.', kind: 'ok' },
      { node: 'old', text: 'A pod that shuts down is removed, but it still gets some late requests. Keep serving for a few seconds.' },
    ],
    outcome: { text: 'Discovery without extra code', ok: true, facts: [['Name', 'Service'], ['List', 'EndpointSlice']] },
  },
];

export const lesson = {
  prefix: 'dsdisc',
  description: 'Distributed systems: service registration and discovery. Heartbeats, stale entries, client-side and server-side discovery, and how Kubernetes Services do it.',
  versions: ['Distributed systems', 'Kubernetes'],
  basics: {
    what: [
      'In a cluster, copies of a service come and go all the time. Service discovery answers the question "where is payments right now?"',
      'It needs a registry: a list of names and addresses that is kept up to date automatically.',
    ],
    how: [
      'A copy registers when it is ready, and leaves the list when it stops.',
      'Heartbeats or probes show that it is still alive.',
      'Client-side discovery: the caller gets the list and picks a copy itself.',
      'Server-side discovery: the caller uses one fixed name, and a load balancer picks.',
      'The list is always slightly old, so callers need timeouts and a retry on another copy.',
    ],
    terms: [
      ['Registry', 'The list of live copies for each service.'],
      ['Heartbeat', 'A regular "I am alive" signal.'],
      ['Readiness', 'Whether a copy can take requests now.'],
      ['Client-side discovery', 'The caller chooses the copy.'],
      ['Server-side discovery', 'Something in the middle chooses.'],
    ],
    example: {
      title: 'A Kubernetes Service', lang: 'yaml',
      code: `apiVersion: v1
kind: Service
metadata:
  name: payments
spec:
  selector:
    app: payments
  ports:
    - port: 80
      targetPort: 8080`,
    },
    readMore: [
      { title: 'Service', url: 'https://kubernetes.io/docs/concepts/services-networking/service/', note: 'Kubernetes documentation' },
      { title: 'EndpointSlices', url: 'https://kubernetes.io/docs/concepts/services-networking/endpoint-slices/', note: 'Kubernetes: how the list of pods is stored' },
    ],
  },
  sayIt: 'Copies of a service change all the time, so callers look them up by name. Each copy registers when it is ready and is removed when its heartbeats stop. On Kubernetes this is built in: a Service has a stable name, and the readiness probe decides which pods are behind it. Outside Kubernetes I would use a registry such as Consul or Eureka. The list is always a few seconds behind, because a crashed copy looks the same as a slow one at first. So I combine it with short timeouts, one retry on another copy, and a graceful shutdown that keeps serving until the removal has spread.',
  demoTitle: 'Where is the payments service?',
  demoIntro: 'From a fixed list to one that looks after itself.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Service discovery scenarios'),
  code: [
    {
      label: 'Call by name',
      bad: { title: 'Fixed addresses', code: `// application.yml: payments.urls: 10.0.1.5,10.0.1.6
String url = urls.get(random.nextInt(urls.size()));
restClient.get().uri(url + "/payments/{id}", id);` },
      good: { title: 'By service name', code: `@Bean
RestClient paymentsClient(RestClient.Builder builder) {
    var http = HttpClient.newBuilder().connectTimeout(Duration.ofMillis(500)).build();
    var factory = new JdkClientHttpRequestFactory(http);
    factory.setReadTimeout(Duration.ofSeconds(2));
    return builder.baseUrl("http://payments").requestFactory(factory).build();
}` },
    },
    {
      label: 'Leave the list politely', lang: 'yaml',
      note: 'Spring Boot finishes running requests. The short sleep gives the cluster time to stop sending new ones.',
      code: `# application.yml
server:
  shutdown: graceful
spring:
  lifecycle:
    timeout-per-shutdown-phase: 20s

# pod spec
lifecycle:
  preStop:
    sleep:
      seconds: 5`,
    },
  ],
  misconceptions: [
    { wrong: 'A registry always knows who is alive.', right: 'It knows who was alive a few seconds ago. Callers must handle the difference.' },
    { wrong: 'Register as soon as the process starts.', right: 'Wait until it can serve requests. Otherwise the first callers get errors.' },
    { wrong: 'On Kubernetes you still need Eureka.', right: 'Services and DNS already do this job. A second registry is one more thing that can be wrong.' },
    { wrong: 'If the registry is down, everything is down.', right: 'Callers keep their last list. Only changes are missed until it is back.' },
  ],
  followUps: [
    { q: 'Client-side or server-side discovery?', a: 'Client-side saves a network hop and can choose cleverly, but every language needs a library. Server-side keeps callers simple. Kubernetes Services are server-side.' },
    { q: 'Why can gRPC calls all go to the same pod?', a: 'gRPC keeps one connection open, and a Kubernetes Service balances connections, not calls. Balance in the client over all pod addresses, or use a proxy that understands HTTP/2.' },
    { q: 'What is a service mesh?', a: 'A small proxy next to each pod that does discovery, retries, encryption and metrics. It takes this out of your code, and adds another system to run.' },
    { q: 'Should a registry prefer consistency or availability?', a: 'Many people prefer availability here. A list that is slightly old is more useful than no answer.' },
  ],
  quiz: [
    {
      q: 'When should a copy enter the registry?',
      options: ['When the process starts', 'After the first request', 'When it is ready to serve requests', 'When the deploy begins'],
      answer: 2, explain: 'Otherwise it gets traffic while it is still starting.',
    },
    {
      q: 'A copy crashed two seconds ago. What do callers see?',
      options: ['It may still be in the list, so some calls fail', 'It is removed instantly', 'The registry sends an error to all callers', 'All copies are removed'],
      answer: 0, explain: 'Removal needs some missed signals. Use timeouts and try another copy.',
    },
    {
      q: 'What decides whether a pod receives traffic from a Kubernetes Service?',
      options: ['Its age', 'The liveness probe', 'Its CPU use', 'Labels that match, and readiness'],
      answer: 3, explain: 'The selector finds the pods, and the readiness probe filters them.',
    },
    {
      q: 'Why does the caller keep a local copy of the list?',
      options: ['To save memory', 'So calls do not depend on the registry each time', 'To avoid load balancing', 'Because DNS is not allowed'],
      answer: 1, explain: 'It is faster, and calls continue when the registry is down.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
