// Microservices: running Spring Boot in containers on Kubernetes. The demo follows the JVM inside a
// container limit: default heap sizing, OOM kills, CPU throttling, layered images and startup with
// an AOT cache.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CG = { id: 'cg', lane: 'side', label: 'cgroup limits', sub: 'what the container may use' };

const SCENARIOS = [
  {
    id: 'heap', label: 'Default heap size',
    intro: 'A Spring Boot service runs in a container with a 1 GiB memory limit and no JVM memory flags. Under load it needs about 400 MB of live heap.',
    nodes: [
      { id: 'detect', label: 'JVM starts', sub: 'sees 1 GiB limit' },
      { id: 'default', label: 'MaxRAMPercentage 25', sub: 'heap max 256 MB' },
      { id: 'gc', label: 'GC runs constantly', sub: 'OutOfMemoryError: Java heap space' },
      { id: 'tuned', label: 'MaxRAMPercentage 70', sub: 'heap max about 700 MB' },
      CG,
    ],
    steps: [
      { node: 'detect', text: 'Container support is on by default on Linux, so the JVM reads the container\'s memory limit instead of the host\'s memory.', kind: 'ok' },
      { node: 'default', text: 'By default the maximum heap is 25% of that: 256 MB, leaving most of the container unused.', kind: 'warn' },
      { node: 'gc', text: 'The app needs more heap than that. Garbage collection takes more and more time, then the JVM throws OutOfMemoryError while 700 MB sit idle.', kind: 'bad' },
      { node: 'tuned', text: 'Setting -XX:MaxRAMPercentage to about 70-75 gives the heap most of the limit and leaves room for everything else.', kind: 'ok' },
      { node: 'cg', text: 'Size the heap from the container limit with a percentage, not a fixed -Xmx that drifts from the limit over time.', kind: 'tx' },
    ],
    outcome: { text: 'Heap capped at 256 MB of 1 GiB', ok: false, facts: [['MaxRAMPercentage default', '25%'], ['Typical', '60-75% in a container']] },
    code: `# Kubernetes container env
env:
  - name: JAVA_TOOL_OPTIONS
    value: "-XX:MaxRAMPercentage=70"
resources:
  requests: { memory: 1Gi, cpu: "1" }
  limits:   { memory: 1Gi }`,
  },
  {
    id: 'oomkill', label: 'Heap set too high',
    intro: 'To avoid heap errors, someone sets -XX:MaxRAMPercentage=95 in the same 1 GiB container. The app also uses about 200 MB outside the heap.',
    nodes: [
      { id: 'heap', label: 'heap up to 970 MB' },
      { id: 'native', label: 'non-heap memory', sub: 'metaspace, threads, buffers, JIT' },
      { id: 'over', label: 'total > 1 GiB', sub: 'kernel steps in' },
      { id: 'killed', label: 'OOMKilled', sub: 'exit code 137' },
      CG,
    ],
    steps: [
      { node: 'heap', text: 'The heap is allowed to grow to almost the whole limit.' },
      { node: 'native', text: 'The JVM also needs memory outside the heap: class metadata, thread stacks, direct buffers, the JIT, GC structures.', kind: 'warn' },
      { node: 'over', text: 'Together they pass 1 GiB. The kernel enforces memory limits by killing the process when it is over and memory is under pressure.', kind: 'bad' },
      { node: 'killed', text: 'The container dies with OOMKilled and exit code 137. There is no Java OutOfMemoryError, no heap dump, often no log line.', kind: 'bad' },
      { node: 'cg', text: 'The memory limit covers the whole process, not just the heap. Leave a quarter or more for non-heap memory.', kind: 'tx' },
    ],
    outcome: { text: 'OOMKilled, exit code 137', ok: false, facts: [['Limit covers', 'heap + everything else'], ['Clue', 'no Java OOM error, exit 137']] },
    code: `$ kubectl describe pod orders-6c8d-qp2x
    Last State:  Terminated
      Reason:    OOMKilled
      Exit Code: 137

# see where non-heap memory goes
java -XX:NativeMemoryTracking=summary ...
jcmd 1 VM.native_memory summary`,
  },
  {
    id: 'cpu', label: 'CPU limit',
    intro: 'The service has a CPU limit of 1 core. Most requests are fast, but traffic arrives in bursts and the JVM runs GC and JIT threads alongside request threads.',
    nodes: [
      { id: 'burst', label: 'burst of requests', sub: 'needs 3 cores briefly' },
      { id: 'quota', label: 'quota used up', sub: 'early in the period' },
      { id: 'throttle', label: 'throttled', sub: 'all threads paused' },
      { id: 'p99', label: 'p99 spikes', sub: 'CPU average looks low' },
      CG,
    ],
    steps: [
      { node: 'burst', text: 'For a moment, many threads want CPU at once: request handling, garbage collection, JIT compilation.' },
      { node: 'quota', text: 'A CPU limit is a time quota per scheduling period. Three busy threads use up one core\'s quota in a third of the period.', kind: 'warn' },
      { node: 'throttle', text: 'The kernel then stops the container until the next period. Every thread, including ones serving fast requests, waits.', kind: 'bad' },
      { node: 'p99', text: 'Latency spikes in bursts, while average CPU use on the dashboard looks fine.', kind: 'bad' },
      { node: 'cg', text: 'Watch the throttling metrics. Set CPU requests from real use; many teams set no CPU limit, or a generous one, for latency-sensitive JVMs.', kind: 'tx' },
    ],
    outcome: { text: 'p99 spikes from CPU throttling', ok: false, facts: [['CPU limit', 'enforced by throttling'], ['Memory limit', 'enforced by OOM kill']] },
    code: `# cAdvisor metrics, per container
container_cpu_cfs_throttled_periods_total
container_cpu_cfs_periods_total
# throttled / total periods well above a few % = limit too tight`,
  },
  {
    id: 'layers', label: 'Layered image',
    intro: 'A service jar is 80 MB, of which 200 KB is the application\'s own code. A fix changes one class. The image is rebuilt and pulled by 20 nodes.',
    nodes: [
      { id: 'fat', label: 'fat jar in one layer', sub: '80 MB changes every build' },
      { id: 'extract', label: 'jarmode tools extract', sub: 'split into layers' },
      { id: 'cache', label: 'dependencies layer', sub: 'unchanged, cached' },
      { id: 'small', label: 'application layer', sub: '200 KB pushed and pulled' },
      CG,
    ],
    steps: [
      { node: 'fat', text: 'Copying the whole jar as one image layer means any change produces a new 80 MB layer to push and pull.', kind: 'warn' },
      { node: 'extract', text: 'Spring Boot jars carry a layer index. java -Djarmode=tools -jar app.jar extract --layers splits the jar into dependencies, the loader, snapshot dependencies and application.' },
      { node: 'cache', text: 'Each part is copied in its own Dockerfile step. Dependencies rarely change, so that layer is reused from cache.', kind: 'ok' },
      { node: 'small', text: 'Only the small application layer is new. Builds, pushes and node pulls get much faster.', kind: 'ok' },
      { node: 'cg', text: 'Cloud Native Buildpacks (the Maven and Gradle build-image goals) produce layered images without a Dockerfile.', kind: 'tx' },
    ],
    outcome: { text: 'Only the 200 KB application layer changes', ok: true, facts: [['Layers', 'dependencies, spring-boot-loader, snapshot-dependencies, application'], ['No Dockerfile', 'mvn spring-boot:build-image']] },
    code: `FROM eclipse-temurin:25-jre AS builder
WORKDIR /builder
COPY target/app.jar app.jar
RUN java -Djarmode=tools -jar app.jar extract --layers --destination extracted

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=builder /builder/extracted/dependencies/ ./
COPY --from=builder /builder/extracted/spring-boot-loader/ ./
COPY --from=builder /builder/extracted/snapshot-dependencies/ ./
COPY --from=builder /builder/extracted/application/ ./
ENTRYPOINT ["java", "-jar", "app.jar"]`,
  },
  {
    id: 'startup', label: 'Startup with an AOT cache',
    intro: 'During a traffic spike, new pods take a long time before they are ready, mostly loading and linking classes. The image is on Java 25.',
    nodes: [
      { id: 'cold', label: 'cold JVM start', sub: 'load, link, init classes' },
      { id: 'train', label: 'training run at build', sub: '-XX:AOTCacheOutput' },
      { id: 'cache', label: 'start with -XX:AOTCache', sub: 'classes ready to use' },
      { id: 'ready', label: 'ready sooner', sub: 'scales out faster' },
      CG,
    ],
    steps: [
      { node: 'cold', text: 'Each new JVM loads, verifies and links thousands of classes before Spring has even created its beans.', kind: 'warn' },
      { node: 'train', text: 'At image build time, a training run starts the app until the context is refreshed and writes an AOT cache of the loaded classes.' },
      { node: 'cache', text: 'At runtime the JVM maps that cache and skips much of the class loading work.', kind: 'ok' },
      { node: 'ready', text: 'Pods become ready faster, which matters most when autoscaling during a spike.', kind: 'ok' },
      { node: 'cg', text: 'Startup also depends on CPU: a pod that is throttled while starting starts slowly. Give startup room through requests.', kind: 'tx' },
    ],
    outcome: { text: 'Pods ready sooner during scale-out', ok: true, facts: [['Java 25', '-XX:AOTCacheOutput / -XX:AOTCache'], ['Older', 'CDS archives']] },
    code: `# build stage: training run that exits once the context is refreshed
RUN java -XX:AOTCacheOutput=app.aot -Dspring.context.exit=onRefresh -jar app.jar

# runtime
ENTRYPOINT ["java", "-XX:AOTCache=app.aot", "-jar", "app.jar"]`,
  },
];

export const lesson = {
  prefix: 'pf',
  description: 'Running Spring Boot on containers and Kubernetes: how the JVM reads container limits, MaxRAMPercentage and heap sizing, OOMKilled and exit code 137, CPU limits and throttling, requests versus limits, layered images with jarmode tools, buildpacks, and faster startup with an AOT cache.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Kubernetes'],
  basics: {
    what: [
      'In a container, the JVM runs inside limits set by Linux cgroups: a memory limit that the kernel enforces by killing the process, and a CPU limit that it enforces by pausing it.',
      'Most container problems with Java come from the JVM and the platform disagreeing about resources: a heap that is too small or too big for the limit, or GC and request threads squeezed by a tight CPU quota.',
    ],
    how: [
      'On Linux the JVM detects container limits by default (UseContainerSupport). It sizes the default maximum heap as 25% of the memory limit (MaxRAMPercentage) and derives thread pool sizes from the CPUs it sees.',
      'Set -XX:MaxRAMPercentage, often to 60-75, so the heap uses most of the limit while leaving room for metaspace, thread stacks, direct buffers and the JIT.',
      'If the whole process goes over the memory limit, the kernel kills it: the pod shows OOMKilled with exit code 137, and Java never gets to throw an error.',
      'A CPU limit is a quota per scheduling period. Bursts of GC, JIT and request threads can use it up early, and the container is throttled until the next period, which shows up as latency spikes.',
      'Build images in layers (Spring Boot\'s jarmode tools or buildpacks) so that deploys only ship changed code, and consider an AOT cache on Java 25 to start faster.',
    ],
    terms: [
      ['cgroup', 'The Linux feature that limits a container\'s memory and CPU.'],
      ['MaxRAMPercentage', 'Maximum heap as a percentage of available memory. Default 25%.'],
      ['OOMKilled / exit 137', 'The kernel killed the process for exceeding its memory limit.'],
      ['CPU throttling', 'The container is paused for the rest of a period after using its CPU quota.'],
      ['Request', 'What the scheduler reserves for the pod on a node.'],
      ['Limit', 'The most the container may use: CPU is throttled at it, memory is killed above it.'],
      ['Layered jar', 'A Spring Boot jar with an index that splits it into image layers that change at different rates.'],
    ],
    example: {
      title: 'Smallest example',
      code: `# deployment.yaml (excerpt)
containers:
  - name: orders
    image: registry.example/orders:1.42
    env:
      - name: JAVA_TOOL_OPTIONS
        value: "-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError"
    resources:
      requests: { memory: 1Gi, cpu: "1" }
      limits:   { memory: 1Gi }          # memory limit = request; no tight CPU limit

# check what the JVM sees inside the container
$ java -XX:+PrintFlagsFinal -version | grep -E "MaxHeapSize|UseContainerSupport"
$ java -Xlog:os+container=info -version`,
    },
    readMore: [
      { title: 'The java command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html', note: 'JDK 25 docs: MaxRAMPercentage, UseContainerSupport, ActiveProcessorCount' },
      { title: 'Resource management for pods', url: 'https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/', note: 'Kubernetes docs: requests, limits, throttling and OOM kills' },
      { title: 'Efficient container images', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/efficient-images.html', note: 'Spring Boot reference: layered jars' },
      { title: 'Container images', url: 'https://docs.spring.io/spring-boot/reference/packaging/container-images/index.html', note: 'Spring Boot reference: Dockerfiles and Cloud Native Buildpacks' },
    ],
  },
  sayIt: 'Inside a container, the JVM reads the cgroup limits and by default gives the heap only 25% of the memory limit, so I set MaxRAMPercentage to around 70 and leave the rest for metaspace, threads, buffers and the JIT, because the limit covers the whole process. If the process goes over, the kernel kills it, which shows up as OOMKilled with exit code 137 and no Java error. CPU limits are enforced by throttling, so bursty JVMs can see latency spikes even at low average CPU; I set requests from real usage and keep CPU limits generous or off for latency-sensitive services, and I watch the throttling metrics. For images I use layered jars or buildpacks so deploys only ship changed code, and on Java 25 an AOT cache helps pods start faster when scaling out.',
  demoTitle: 'Follow the JVM in its container',
  demoIntro: 'Pick a scenario and step through how memory and CPU limits shape the JVM, and how images and startup are built.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Container and JVM scenarios'),
  code: [
    {
      label: 'Memory',
      note: 'Size the heap as a share of the limit, and leave room for everything else.',
      bad: { title: 'Fixed heap equal to the limit', code: `resources.limits.memory: 1Gi
JAVA_TOOL_OPTIONS: "-Xmx1g"
# heap alone can fill the limit; non-heap memory pushes it over: OOMKilled` },
      good: { title: 'Percentage with headroom', code: `resources:
  requests: { memory: 1Gi }
  limits:   { memory: 1Gi }
JAVA_TOOL_OPTIONS: "-XX:MaxRAMPercentage=70 -XX:+ExitOnOutOfMemoryError"
# heap about 700 MB, about 300 MB for metaspace, threads, buffers, JIT` },
    },
    {
      label: 'Image',
      note: 'Separate layers that change at different rates, and start java as PID 1.',
      bad: { title: 'One layer, shell entrypoint', code: `FROM eclipse-temurin:25-jre
COPY target/app.jar /app.jar
ENTRYPOINT java -jar /app.jar     # shell form: sh is PID 1` },
      good: { title: 'Layered, exec form', code: `RUN java -Djarmode=tools -jar app.jar extract --layers --destination extracted
COPY --from=builder /builder/extracted/dependencies/ ./
COPY --from=builder /builder/extracted/application/ ./
ENTRYPOINT ["java", "-jar", "app.jar"]

# or, with no Dockerfile at all
$ ./mvnw spring-boot:build-image` },
    },
    {
      label: 'Diagnose',
      lang: 'text',
      code: `Symptom                               Likely cause
OOMKilled, exit 137, no Java error    process over the memory limit (heap + non-heap)
OutOfMemoryError: Java heap space     heap too small for the work, or a leak
p99 spikes, low average CPU           CPU throttling: check cfs_throttled_periods
Slow start, readiness late            class loading and CPU at startup: AOT cache, more CPU
Pod evicted                           node under memory pressure, pod used more than its request`,
    },
  ],
  misconceptions: [
    { wrong: 'The JVM uses all the memory the container allows.', right: 'By default the maximum heap is only 25% of the limit. Set MaxRAMPercentage.' },
    { wrong: 'If the heap fits in the limit, the container is safe.', right: 'The limit covers the whole process. Metaspace, thread stacks, direct buffers and the JIT need memory too.' },
    { wrong: 'OOMKilled means the Java heap ran out.', right: 'It means the kernel killed the process for exceeding the container limit. A Java heap error is a different thing, thrown by the JVM.' },
    { wrong: 'Low average CPU means the CPU limit is fine.', right: 'Throttling happens within short periods. Bursts can be throttled while the average stays low.' },
    { wrong: 'Older JVMs and newer ones behave the same in containers.', right: 'Container awareness arrived in Java 10 and was backported to 8u191. Very old JVMs read the host\'s memory and CPUs.' },
  ],
  followUps: [
    { q: 'Should memory requests equal limits?', a: 'For JVMs, usually yes. The heap grows toward its maximum and rarely gives memory back, so a request lower than the limit invites eviction when the node is under pressure.' },
    { q: 'How many CPUs does the JVM think it has?', a: 'It derives a count from the container\'s CPU settings, which sizes GC threads and the common ForkJoinPool. You can override it with -XX:ActiveProcessorCount when the detected value is not what you want.' },
    { q: 'Why add -XX:+ExitOnOutOfMemoryError?', a: 'After a heap OutOfMemoryError the JVM may be in a broken state but still running. Exiting lets Kubernetes restart the container cleanly. Add a heap dump on OOM to a volume if you need to investigate.' },
    { q: 'Buildpacks or a Dockerfile?', a: 'Buildpacks give a layered, regularly patched image with no Dockerfile to maintain, and set JVM memory options for you. A Dockerfile gives full control. Both can use Spring Boot\'s layers.' },
    { q: 'What about GraalVM native images?', a: 'They start in milliseconds and use less memory, which suits scale-to-zero and short-lived workloads. The costs are longer builds, reflection configuration, and usually lower peak throughput than a warmed-up JVM.' },
  ],
  quiz: [
    {
      q: 'A container has a 2 GiB memory limit and no JVM flags. What is the default maximum heap?',
      options: ['2 GiB', 'About 512 MB (25%)', '1 GiB (50%)', 'The host\'s memory divided by 4'],
      answer: 1,
      explain: 'With container support on, the JVM uses the container limit, and MaxRAMPercentage defaults to 25%.',
    },
    {
      q: 'A pod restarts with OOMKilled and exit code 137, and the logs show no OutOfMemoryError. What happened?',
      options: ['The heap filled up', 'Kubernetes evicted the node', 'The liveness probe failed', 'The whole process went over the container memory limit and the kernel killed it'],
      answer: 3,
      explain: 'The kernel enforces memory limits by killing the process. Java gets no chance to throw or log anything.',
    },
    {
      q: 'Latency spikes every few seconds while average CPU use is 30% of the limit. What do you check first?',
      options: ['CPU throttling metrics', 'Heap size', 'Image layers', 'The readiness probe'],
      answer: 0,
      explain: 'A CPU limit is a quota per period. Bursts can use it up early and pause the container, which averages hide.',
    },
    {
      q: 'Which command splits a Spring Boot jar into layers for a Dockerfile?',
      options: ['jar --split app.jar', 'mvn package -Dlayers', 'java -Djarmode=tools -jar app.jar extract --layers', 'docker layer app.jar'],
      answer: 2,
      explain: 'The jarmode tools extract command uses the jar\'s layer index to write one directory per layer.',
    },
    {
      q: 'Why should the heap not take 95% of the container memory limit?',
      options: ['GC needs exactly 5%', 'The JVM also uses memory outside the heap, and the limit covers the whole process', 'Kubernetes reserves 5%', 'It makes startup slower'],
      answer: 1,
      explain: 'Metaspace, thread stacks, direct buffers, code cache and GC structures all count toward the limit.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
