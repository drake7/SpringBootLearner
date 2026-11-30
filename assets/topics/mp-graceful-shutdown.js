// Microservices: graceful shutdown and health probes on Kubernetes. The demo follows a pod from the
// delete request to the last request it serves, and shows the gaps: endpoint removal racing SIGTERM,
// grace periods that are too short, liveness probes that check the database, and signals that never
// reach the JVM.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const K8S = { id: 'k8s', lane: 'side', label: 'Kubernetes', sub: 'grace period 30 s by default' };

const SCENARIOS = [
  {
    id: 'graceful', label: 'Graceful shutdown',
    intro: 'A rolling deploy deletes an orders pod. Spring Boot\'s graceful shutdown is on (the default). Two requests are in flight, each needing about 3 s more.',
    nodes: [
      { id: 'term', label: 'SIGTERM', sub: 'to process 1' },
      { id: 'refuse', label: 'readiness REFUSING_TRAFFIC', sub: 'no new requests' },
      { id: 'drain', label: 'in-flight requests', sub: 'finish in 3 s' },
      { id: 'close', label: 'context closes', sub: 'pools, consumers stopped' },
      K8S,
    ],
    steps: [
      { node: 'term', text: 'The kubelet sends SIGTERM to the container\'s main process. The JVM runs its shutdown hooks, and Spring starts closing the context.' },
      { node: 'refuse', text: 'Readiness changes to REFUSING_TRAFFIC and the web server stops accepting new requests at the network layer.', kind: 'warn' },
      { node: 'drain', text: 'Requests already being handled are allowed to complete, up to spring.lifecycle.timeout-per-shutdown-phase (30 s by default).', kind: 'ok' },
      { node: 'close', text: 'Then beans are destroyed: Kafka consumers leave their group, connection pools close, executors stop.', kind: 'ok' },
      { node: 'k8s', text: 'Everything has to finish inside terminationGracePeriodSeconds, or the kubelet sends SIGKILL.', kind: 'tx' },
    ],
    outcome: { text: 'In-flight requests finish', ok: true, facts: [['server.shutdown', 'graceful (default)'], ['Per phase', '30 s (default)']] },
    code: `server:
  shutdown: graceful                       # the default; immediate turns it off
spring:
  lifecycle:
    timeout-per-shutdown-phase: 20s        # default 30s`,
  },
  {
    id: 'race', label: 'Traffic after SIGTERM',
    intro: 'Same deploy, no preStop hook. Kubernetes removes the pod from the Service\'s endpoints at the same time as it sends SIGTERM. Load balancers and kube-proxy on other nodes take a few seconds to notice.',
    nodes: [
      { id: 'delete', label: 'pod deleted', sub: 'two things at once' },
      { id: 'term', label: 'SIGTERM', sub: 'server stops accepting' },
      { id: 'stale', label: 'routing not updated yet', sub: 'traffic still sent' },
      { id: 'errors', label: 'connection refused', sub: 'or 502 at the gateway' },
      K8S,
    ],
    steps: [
      { node: 'delete', text: 'The kubelet starts shutting the pod down while the control plane removes it from EndpointSlices. Neither waits for the other.' },
      { node: 'term', text: 'Spring reacts to SIGTERM within milliseconds and stops accepting new connections.', kind: 'warn' },
      { node: 'stale', text: 'Other nodes and the ingress still have the pod in their routing tables for a few seconds and keep sending it requests.', kind: 'warn' },
      { node: 'errors', text: 'Those requests are refused. Every deploy causes a small burst of errors.', kind: 'bad' },
      { node: 'k8s', text: 'Graceful shutdown in the app cannot fix this alone; the pod must keep serving until routing has caught up.', kind: 'tx' },
    ],
    outcome: { text: 'Errors on every deploy', ok: false, facts: [['Cause', 'endpoint removal and SIGTERM race'], ['Fix', 'preStop sleep']] },
    code: `# what the gateway sees during a rollout
10:04:05.112  502  upstream connect error, connection refused  orders-7d9f-x2k4
10:04:05.380  502  upstream connect error, connection refused  orders-7d9f-x2k4`,
  },
  {
    id: 'prestop', label: 'preStop sleep',
    intro: 'The pod now has a preStop hook that sleeps 10 s. The grace period is 45 s.',
    nodes: [
      { id: 'delete', label: 'pod deleted', sub: 'endpoints being removed' },
      { id: 'sleep', label: 'preStop: sleep 10', sub: 'app still serving' },
      { id: 'term', label: 'SIGTERM at 10 s', sub: 'no traffic arriving now' },
      { id: 'done', label: 'graceful shutdown', sub: 'finished at 14 s' },
      K8S,
    ],
    steps: [
      { node: 'delete', text: 'The pod is marked as terminating and removal from the endpoints begins.' },
      { node: 'sleep', text: 'The kubelet runs the preStop hook first. During the sleep, the app works normally and serves whatever still arrives.', kind: 'ok' },
      { node: 'term', text: 'By the time SIGTERM is sent, routing everywhere has dropped the pod, so no new requests reach it.' },
      { node: 'done', text: 'Spring finishes the last in-flight requests and closes. The rollout produces no errors.', kind: 'ok' },
      { node: 'k8s', text: 'The grace period counts from the start, so it must cover the preStop sleep plus Spring\'s shutdown.', kind: 'tx' },
    ],
    outcome: { text: 'Zero errors during rollout', ok: true, facts: [['Order', 'preStop first, then SIGTERM'], ['Budget', 'preStop + shutdown < grace period']] },
    code: `spec:
  terminationGracePeriodSeconds: 45
  containers:
    - name: orders
      lifecycle:
        preStop:
          sleep:
            seconds: 10          # Kubernetes 1.32+; older: exec ["sh","-c","sleep 10"]`,
  },
  {
    id: 'killed', label: 'Grace period too short',
    intro: 'preStop sleeps 10 s, Spring may take up to 30 s per shutdown phase, and terminationGracePeriodSeconds is left at 30. A long report request is in flight.',
    nodes: [
      { id: 'sleep', label: 'preStop 10 s', sub: 'clock is running' },
      { id: 'term', label: 'SIGTERM at 10 s', sub: '20 s left' },
      { id: 'wait', label: 'report still running', sub: 'needs 25 s more' },
      { id: 'kill', label: 'SIGKILL at 30 s', sub: 'request cut off' },
      K8S,
    ],
    steps: [
      { node: 'sleep', text: 'The grace period started when the pod was deleted, so the preStop sleep uses 10 of the 30 seconds.', kind: 'warn' },
      { node: 'term', text: 'Spring gets SIGTERM with 20 s left, but is willing to wait up to 30 s for in-flight work.' },
      { node: 'wait', text: 'The report is still running when the grace period ends.', kind: 'warn' },
      { node: 'kill', text: 'The kubelet sends SIGKILL. The JVM dies at once: no shutdown hooks, open transactions rolled back by the database, the client gets a reset connection.', kind: 'bad' },
      { node: 'k8s', text: 'Set the grace period above preStop plus Spring\'s timeout, or shorten Spring\'s timeout so it finishes first.', kind: 'tx' },
    ],
    outcome: { text: 'Killed at 30 s, request cut off', ok: false, facts: [['Rule', 'preStop + timeout-per-shutdown-phase < grace period'], ['SIGKILL', 'no shutdown hooks run']] },
    code: `# 10 s preStop + 30 s Spring phase = 40 s > 30 s grace period
spec:
  terminationGracePeriodSeconds: 45     # leaves headroom`,
  },
  {
    id: 'liveness', label: 'Database in the liveness probe',
    intro: 'All 8 orders pods use a liveness probe on /actuator/health, which includes the database check. The database fails over and is unreachable for 40 s.',
    nodes: [
      { id: 'db', label: 'database down 40 s' },
      { id: 'health', label: '/actuator/health', sub: 'DOWN, 503' },
      { id: 'restart', label: 'liveness fails', sub: 'all 8 pods restarted' },
      { id: 'cold', label: 'cold start storm', sub: 'outage lasts minutes' },
      K8S,
    ],
    steps: [
      { node: 'db', text: 'The database is briefly unreachable. Nothing is wrong with the pods themselves.', kind: 'warn' },
      { node: 'health', text: 'The full health endpoint includes the db indicator, so it returns DOWN with status 503 on every pod.', kind: 'warn' },
      { node: 'restart', text: 'Kubernetes treats a failing liveness probe as a broken container and restarts it. All pods restart together.', kind: 'bad' },
      { node: 'cold', text: 'When the database is back, every pod is starting up at once, warming caches and opening pools. A 40 s blip becomes a long outage.', kind: 'bad' },
      { node: 'k8s', text: 'Use /actuator/health/liveness, which reflects only the app\'s own state. Readiness may include dependencies, chosen with care.', kind: 'tx' },
    ],
    outcome: { text: 'Every pod restarted at once', ok: false, facts: [['Liveness', 'the app\'s own state only'], ['Readiness', 'can take the pod out of rotation']] },
    code: `livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }`,
  },
  {
    id: 'pid1', label: 'SIGTERM never reaches Java',
    intro: 'The image starts the app with a start.sh script that sets some variables and then runs java -jar app.jar without exec. The shell is process 1.',
    nodes: [
      { id: 'term', label: 'SIGTERM', sub: 'sent to process 1' },
      { id: 'shell', label: 'start.sh (PID 1)', sub: 'does not forward it' },
      { id: 'java', label: 'java (child)', sub: 'keeps running' },
      { id: 'kill', label: 'SIGKILL after 30 s', sub: 'no graceful shutdown' },
      K8S,
    ],
    steps: [
      { node: 'term', text: 'The kubelet asks the runtime to send SIGTERM to process 1 in the container.' },
      { node: 'shell', text: 'Process 1 is the shell running start.sh. It waits for its child and does not pass the signal on.', kind: 'warn' },
      { node: 'java', text: 'The JVM never learns that it should stop. It keeps serving until the end.', kind: 'bad' },
      { node: 'kill', text: 'After the grace period everything gets SIGKILL. Every deploy takes 30 s per pod and cuts off requests.', kind: 'bad' },
      { node: 'k8s', text: 'Use exec java ... in scripts, or start java directly in an exec-form ENTRYPOINT, so the JVM is process 1.', kind: 'tx' },
    ],
    outcome: { text: 'Java never sees SIGTERM', ok: false, facts: [['Symptom', 'every pod takes the full grace period'], ['Fix', 'exec java …, exec-form ENTRYPOINT']] },
    code: `#!/bin/sh
export JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75"
exec java -jar /app/app.jar        # exec: java replaces the shell as PID 1

# Dockerfile, exec form
ENTRYPOINT ["java", "-jar", "/app/app.jar"]`,
  },
];

export const lesson = {
  prefix: 'gs',
  description: 'Graceful shutdown and health probes for Spring Boot on Kubernetes: SIGTERM, server.shutdown and timeout-per-shutdown-phase, readiness REFUSING_TRAFFIC, the endpoint removal race and preStop sleeps, terminationGracePeriodSeconds, liveness versus readiness probes, and PID 1 signal handling.',
  versions: ['Spring Boot 4.x', 'Kubernetes'],
  basics: {
    what: [
      'Pods are stopped all the time: deploys, scaling down, node maintenance. Graceful shutdown means a pod stops receiving new work, finishes what it has, and releases resources before it exits, so users never notice.',
      'Health probes tell Kubernetes about a pod: liveness says whether the container should be restarted, readiness says whether it should receive traffic.',
    ],
    how: [
      'When a pod is deleted, the kubelet runs any preStop hook, then sends SIGTERM to process 1. If containers are still running when terminationGracePeriodSeconds (30 s by default) runs out, it sends SIGKILL.',
      'At the same time, Kubernetes removes the pod from its Services\' endpoints. Routing elsewhere takes a moment to update, so a short preStop sleep keeps the pod serving until traffic stops arriving.',
      'On SIGTERM, Spring Boot sets readiness to REFUSING_TRAFFIC, stops accepting new requests, lets in-flight requests finish (graceful shutdown is on by default), and then closes the context. Each shutdown phase may take up to spring.lifecycle.timeout-per-shutdown-phase, 30 s by default.',
      'Spring Boot exposes /actuator/health/liveness and /actuator/health/readiness as health groups. Liveness should not depend on external systems; otherwise a database outage restarts every pod.',
      'The JVM must receive SIGTERM: run java as process 1 (exec form ENTRYPOINT, or exec in a script).',
    ],
    terms: [
      ['SIGTERM', 'The polite stop signal. The JVM runs shutdown hooks and Spring closes the context.'],
      ['SIGKILL', 'Immediate kill. Nothing runs, nothing is cleaned up.'],
      ['terminationGracePeriodSeconds', 'How long Kubernetes waits after starting termination before SIGKILL. Default 30 s, includes preStop.'],
      ['preStop hook', 'Runs before SIGTERM. A short sleep here lets routing catch up.'],
      ['Liveness probe', 'Failing means "restart me". Only the app\'s own state.'],
      ['Readiness probe', 'Failing means "do not send me traffic for now".'],
      ['REFUSING_TRAFFIC', 'Spring\'s readiness state during shutdown or when the app is not ready.'],
    ],
    example: {
      title: 'Smallest example',
      code: `# application.yaml
server.shutdown: graceful                     # default
spring.lifecycle.timeout-per-shutdown-phase: 20s

# deployment.yaml
spec:
  terminationGracePeriodSeconds: 40          # > 10 s preStop + 20 s Spring + headroom
  containers:
    - name: orders
      lifecycle:
        preStop:
          sleep: { seconds: 10 }
      livenessProbe:
        httpGet: { path: /actuator/health/liveness, port: 8080 }
      readinessProbe:
        httpGet: { path: /actuator/health/readiness, port: 8080 }`,
    },
    readMore: [
      { title: 'Graceful shutdown', url: 'https://docs.spring.io/spring-boot/reference/web/graceful-shutdown.html', note: 'Spring Boot reference: server.shutdown and the shutdown timeout' },
      { title: 'Kubernetes probes', url: 'https://docs.spring.io/spring-boot/reference/actuator/endpoints.html', note: 'Spring Boot reference: liveness and readiness groups, behavior during shutdown' },
      { title: 'Deploying to the cloud', url: 'https://docs.spring.io/spring-boot/how-to/deployment/cloud.html', note: 'Spring Boot how-to: Kubernetes container lifecycle and preStop' },
      { title: 'Termination of Pods', url: 'https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/', note: 'Kubernetes docs: preStop, SIGTERM, grace period, endpoint removal' },
    ],
  },
  sayIt: 'When Kubernetes deletes a pod it runs the preStop hook, then sends SIGTERM, and sends SIGKILL if the pod is still running when the grace period ends, 30 seconds by default. In parallel it removes the pod from the endpoints, which takes a moment to reach every router, so I add a short preStop sleep to keep serving until traffic stops. On SIGTERM, Spring Boot flips readiness to REFUSING_TRAFFIC, stops taking new requests, lets in-flight ones finish within the shutdown phase timeout, then closes pools and consumers. The grace period has to cover the sleep plus that timeout. For probes, liveness only reflects the app itself, never the database, so a dependency outage takes pods out of rotation through readiness instead of restarting them all.',
  demoTitle: 'Follow the pod',
  demoIntro: 'Pick a scenario and step through a pod being stopped or probed, and see where requests get lost.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Shutdown and probe scenarios'),
  code: [
    {
      label: 'Probes',
      note: 'Liveness restarts, readiness removes from traffic. Choose carefully what each one checks.',
      bad: { title: 'Full health for liveness', code: `livenessProbe:
  httpGet: { path: /actuator/health, port: 8080 }   # includes db, redis, kafka
# a shared dependency fails: every pod restarts` },
      good: { title: 'Probe groups', code: `livenessProbe:
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  periodSeconds: 10
  failureThreshold: 3
readinessProbe:
  httpGet: { path: /actuator/health/readiness, port: 8080 }
  periodSeconds: 5
startupProbe:                                  # for slow starters
  httpGet: { path: /actuator/health/liveness, port: 8080 }
  failureThreshold: 30
  periodSeconds: 2` },
    },
    {
      label: 'Time budget',
      note: 'The grace period is one clock for everything.',
      bad: { title: 'Budgets that do not add up', code: `terminationGracePeriodSeconds: 30
preStop sleep: 10 s
spring.lifecycle.timeout-per-shutdown-phase: 30s   # 40 s needed` },
      good: { title: 'Fits with headroom', code: `terminationGracePeriodSeconds: 45
preStop sleep: 10 s
spring.lifecycle.timeout-per-shutdown-phase: 25s   # 35 s + headroom` },
    },
    {
      label: 'Timeline',
      lang: 'text',
      code: `t=0     pod deleted
        ├─ control plane: remove from EndpointSlices (routers update over a few s)
        └─ kubelet: run preStop (sleep 10)           app still serving
t=10    SIGTERM to PID 1
        Spring: readiness REFUSING_TRAFFIC, stop accepting
        in-flight requests finish (≤ timeout-per-shutdown-phase)
        Kafka consumers leave group, pools close
t=14    JVM exits                                    pod gone
t=45    (would be) SIGKILL if still running`,
    },
  ],
  misconceptions: [
    { wrong: 'Kubernetes stops sending traffic before it sends SIGTERM.', right: 'Endpoint removal and termination start at the same time, and routers update a little later. A preStop sleep covers the gap.' },
    { wrong: 'The grace period starts after preStop.', right: 'It starts when deletion begins and includes the preStop hook.' },
    { wrong: 'Liveness should check everything the app needs.', right: 'Then a dependency outage restarts every pod. Liveness reflects only whether this process is broken.' },
    { wrong: 'SIGKILL still lets Spring clean up.', right: 'SIGKILL cannot be caught. No shutdown hooks, no @PreDestroy, no graceful anything.' },
    { wrong: 'A shell script that starts java is fine as the entrypoint.', right: 'Only if it uses exec. Otherwise the shell is PID 1 and SIGTERM may never reach the JVM.' },
  ],
  followUps: [
    { q: 'What should go in the readiness probe?', a: 'What this instance needs to serve requests that is specific to it, such as finished startup or a warmed cache. Shared dependencies are a judgement call: if the database is down for everyone, taking every pod out of rotation may not help users.' },
    { q: 'When do you need a startup probe?', a: 'When the app can take longer to start than the liveness probe allows. The startup probe holds off liveness checks until it succeeds, so a slow start is not mistaken for a hung container.' },
    { q: 'How do Kafka consumers behave on shutdown?', a: 'When the context closes, listener containers stop, finish the current records, commit offsets and leave the group, which triggers a rebalance. With SIGKILL they just disappear, and the group waits for the session timeout before reassigning.' },
    { q: 'What about long-running jobs?', a: 'They need to be resumable or interruptible: save progress, stop at a checkpoint on shutdown, and continue on another pod. A grace period of hours is rarely a good answer.' },
    { q: 'Does a separate management port change probes?', a: 'Then probes can succeed while the main server is broken. Spring Boot can also expose the liveness and readiness groups on the main port with management.endpoint.health.probes.add-additional-paths=true.' },
  ],
  quiz: [
    {
      q: 'What does Kubernetes do first when a pod with a preStop hook is deleted?',
      options: ['Sends SIGKILL', 'Runs the preStop hook, then sends SIGTERM', 'Sends SIGTERM, then runs preStop', 'Waits for the readiness probe to fail'],
      answer: 1,
      explain: 'The kubelet runs the preStop hook and then sends SIGTERM to process 1. Endpoint removal happens in parallel.',
    },
    {
      q: 'preStop sleeps 15 s and Spring\'s shutdown phase timeout is 30 s. What is the smallest safe terminationGracePeriodSeconds?',
      options: ['15', '30', '35', 'More than 45'],
      answer: 3,
      explain: 'The grace period includes the preStop hook, so it must exceed 15 + 30 = 45 seconds, with some headroom.',
    },
    {
      q: 'Which endpoint should a Spring Boot liveness probe call?',
      options: ['/actuator/health/liveness', '/actuator/health', '/actuator/info', '/actuator/health/db'],
      answer: 0,
      explain: 'The liveness group reflects the app\'s own state. The full health endpoint includes external checks that should not restart pods.',
    },
    {
      q: 'What is Spring Boot\'s readiness state during graceful shutdown?',
      options: ['ACCEPTING_TRAFFIC', 'BROKEN', 'REFUSING_TRAFFIC', 'CORRECT'],
      answer: 2,
      explain: 'Readiness changes to REFUSING_TRAFFIC while liveness stays CORRECT, and new requests are rejected.',
    },
    {
      q: 'Every pod takes exactly 30 s to stop and logs show no shutdown messages. What is the likely cause?',
      options: ['The database is slow', 'The JVM is not process 1, so SIGTERM never reaches it and SIGKILL ends it', 'Graceful shutdown is on', 'The readiness probe is too strict'],
      answer: 1,
      explain: 'A wrapper shell that does not exec java swallows SIGTERM. The JVM runs until SIGKILL at the end of the grace period.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
