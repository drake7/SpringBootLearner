// JVM: OutOfMemoryError types. The demo follows the memory areas of a JVM in a container: heap,
// metaspace, native threads, direct buffers, the container limit itself, and capturing evidence.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const JVM = { id: 'jvm', lane: 'side', label: 'JVM process', sub: 'heap + native memory' };

const SCENARIOS = [
  {
    id: 'heap', label: 'Java heap space',
    intro: 'An operations user exports a year of transactions as CSV. The endpoint loads every row into a List before writing the file.',
    nodes: [
      { id: 'req', label: 'GET /export?year=2026', sub: '4.1 million rows' },
      { id: 'list', label: 'findAll() into a List', sub: 'entities + strings' },
      { id: 'gc', label: 'GC cannot free it', sub: 'all reachable' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'Java heap space' },
      JVM,
    ],
    steps: [
      { node: 'req', text: 'One request asks for millions of rows.' },
      { node: 'list', text: 'Every row becomes an entity object held in one list, several gigabytes in total.' },
      { node: 'jvm', text: 'The heap is capped at -Xmx (or a share of container memory).' },
      { node: 'gc', text: 'Everything is still referenced, so garbage collection frees nothing.' },
      { node: 'oom', text: 'Allocation fails with "Java heap space". Other requests on the same JVM fail too.', kind: 'bad' },
    ],
    outcome: { text: 'Heap exhausted by one request', ok: false, facts: [['Area', 'heap'], ['Fix', 'stream or page, bound the size']] },
    code: `java.lang.OutOfMemoryError: Java heap space
    at java.base/java.util.Arrays.copyOf(Arrays.java:...)
    at java.base/java.util.ArrayList.grow(ArrayList.java:...)`,
  },
  {
    id: 'metaspace', label: 'Metaspace',
    intro: 'A fee-rules engine compiles a Groovy script for every request instead of caching it. Each compile creates new classes.',
    nodes: [
      { id: 'req', label: 'each request', sub: 'compiles a script' },
      { id: 'classes', label: 'new classes', sub: 'new class loader each time' },
      { id: 'grow', label: 'metaspace grows', sub: 'loaders still referenced' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'Metaspace' },
      JVM,
    ],
    steps: [
      { node: 'req', text: 'Every call generates and loads fresh classes.' },
      { node: 'classes', text: 'Class metadata lives in metaspace, outside the heap.' },
      { node: 'jvm', text: 'Class metadata is freed only when its whole class loader becomes unreachable.' },
      { node: 'grow', text: 'A cache keeps references to old scripts, so their loaders are never collected.' },
      { node: 'oom', text: 'With MaxMetaspaceSize set, the JVM fails with "Metaspace"; without it, native memory grows until the container is killed.', kind: 'bad' },
    ],
    outcome: { text: 'Metaspace fills with generated classes', ok: false, facts: [['Area', 'class metadata, native'], ['Fix', 'compile once, cache by rule version']] },
    code: `java.lang.OutOfMemoryError: Metaspace
# jcmd <pid> VM.classloader_stats   -> thousands of GroovyClassLoader instances`,
  },
  {
    id: 'threads', label: 'Unable to create native thread',
    intro: 'A notification service starts new Thread(...) for every webhook to a merchant. A slow merchant makes threads pile up.',
    nodes: [
      { id: 'req', label: 'webhook per payment', sub: 'new Thread each' },
      { id: 'pile', label: 'threads block', sub: 'slow merchant' },
      { id: 'limit', label: 'OS or container limit', sub: 'pids / memory' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'unable to create native thread' },
      JVM,
    ],
    steps: [
      { node: 'req', text: 'Each payment starts a platform thread to send a webhook.' },
      { node: 'pile', text: 'Calls to a slow merchant hang without timeouts, so threads never finish.' },
      { node: 'jvm', text: 'Each platform thread needs an OS thread and its own native stack.' },
      { node: 'limit', text: 'The process hits the container\'s process limit or runs out of native memory.' },
      { node: 'oom', text: 'Thread creation fails with "unable to create native thread", even though the heap is mostly empty.', kind: 'bad' },
    ],
    outcome: { text: 'No more native threads', ok: false, facts: [['Area', 'native threads, not heap'], ['Fix', 'bounded executor or virtual threads + timeouts']] },
    code: `java.lang.OutOfMemoryError: unable to create native thread: possible out of memory or process/resource limits reached`,
  },
  {
    id: 'direct', label: 'Direct buffer memory',
    intro: 'A file-upload gateway allocates a ByteBuffer.allocateDirect(8 MB) per upload and keeps buffers in a map until the upload is "confirmed".',
    nodes: [
      { id: 'alloc', label: 'allocateDirect per upload', sub: 'off-heap' },
      { id: 'hold', label: 'kept in a map', sub: 'confirmations lost' },
      { id: 'limit', label: 'MaxDirectMemorySize', sub: 'defaults to heap max' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'Direct buffer memory' },
      JVM,
    ],
    steps: [
      { node: 'alloc', text: 'Direct buffers live outside the heap, which avoids copying during I/O.' },
      { node: 'hold', text: 'Some confirmations never arrive, so buffers stay referenced.' },
      { node: 'jvm', text: 'The heap looks small and healthy, so dashboards show nothing wrong.' },
      { node: 'limit', text: 'Direct memory is capped separately, by default at about the maximum heap size.' },
      { node: 'oom', text: 'New allocations fail with "Direct buffer memory".', kind: 'bad' },
    ],
    outcome: { text: 'Off-heap buffers exhausted', ok: false, facts: [['Area', 'direct (off-heap) memory'], ['Watch', 'jvm.buffer.memory.used']] },
    code: `java.lang.OutOfMemoryError: Cannot reserve 8388608 bytes of direct buffer memory (allocated: ..., limit: ...)`,
  },
  {
    id: 'container', label: 'Killed by the container, not the JVM',
    intro: 'A pod has a 2 GiB memory limit and the JVM runs with -Xmx2g. Under load the pod restarts with no OutOfMemoryError in the logs.',
    nodes: [
      { id: 'cfg', label: '-Xmx2g in a 2 GiB pod', sub: 'no room for the rest' },
      { id: 'native', label: 'plus metaspace, threads,', sub: 'code cache, buffers, GC' },
      { id: 'kill', label: 'kernel OOM killer', sub: 'SIGKILL' },
      { id: 'gone', label: 'exit code 137', sub: 'no dump, no Java error' },
      JVM,
    ],
    steps: [
      { node: 'cfg', text: 'The heap alone is allowed to use the whole container limit.' },
      { node: 'jvm', text: 'The JVM also needs native memory: metaspace, thread stacks, code cache, GC structures, direct buffers.' },
      { node: 'native', text: 'Heap plus native memory crosses 2 GiB.' },
      { node: 'kill', text: 'The kernel kills the process. The JVM gets no chance to throw or dump.', kind: 'bad' },
      { node: 'gone', text: 'Kubernetes shows OOMKilled, exit 137. Size the heap as a share of the limit (for example MaxRAMPercentage=75) and leave headroom.', kind: 'bad' },
    ],
    outcome: { text: 'Pod killed, no Java error', ok: false, facts: [['Signal', 'OOMKilled, exit 137'], ['Fix', 'heap ≈ 70–75% of limit']] },
    code: `kubectl describe pod payments-7d9f
    Last State: Terminated   Reason: OOMKilled   Exit Code: 137`,
  },
  {
    id: 'capture', label: 'Capturing the evidence',
    intro: 'After the incidents, every service starts with flags that save a heap dump and restart cleanly on OutOfMemoryError.',
    nodes: [
      { id: 'flags', label: 'JVM flags', sub: 'dump + exit' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'Java heap space' },
      { id: 'dump', label: 'heap dump written', sub: 'to a volume' },
      { id: 'restart', label: 'process exits', sub: 'pod restarted' },
      JVM,
    ],
    steps: [
      { node: 'flags', text: 'HeapDumpOnOutOfMemoryError and a HeapDumpPath on a persistent volume are set.' },
      { node: 'oom', text: 'The heap runs out.' },
      { node: 'jvm', text: 'The JVM writes an .hprof file before anything else happens.' },
      { node: 'dump', text: 'The dump survives the restart, ready for Eclipse MAT or a similar analyser.' },
      { node: 'restart', text: 'ExitOnOutOfMemoryError stops the half-broken process so the platform restarts it, instead of limping on.', kind: 'ok' },
    ],
    outcome: { text: 'Dump saved, process restarted cleanly', ok: true, facts: [['Dump', 'HeapDumpOnOutOfMemoryError'], ['Then', 'ExitOnOutOfMemoryError']] },
    code: `JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+HeapDumpOnOutOfMemoryError
  -XX:HeapDumpPath=/dumps -XX:+ExitOnOutOfMemoryError"`,
  },
];

export const lesson = {
  prefix: 'ot',
  description: 'Java OutOfMemoryError types explained for Spring Boot services: Java heap space, Metaspace, unable to create native thread, Direct buffer memory, GC overhead limit, container OOMKilled (exit 137), heap sizing in containers, and capturing heap dumps.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'OutOfMemoryError means the JVM could not get memory for something. The message tells you which kind of memory ran out, and each kind has different causes and fixes.',
      'In containers there is a fifth outcome: the kernel kills the whole process before the JVM can throw anything.',
    ],
    how: [
      'Heap: objects. Limited by -Xmx or MaxRAMPercentage. "Java heap space" means live objects filled it.',
      'Metaspace: class metadata. Grows with generated or reloaded classes; freed only when class loaders are unreachable.',
      'Native threads: each platform thread needs an OS thread and stack. Too many gives "unable to create native thread".',
      'Direct memory: NIO buffers off the heap, capped separately. Leaks show as "Direct buffer memory".',
      'Container limit: heap plus all native memory must fit. Over the limit, the process is OOMKilled with exit code 137.',
    ],
    terms: [
      ['Heap', 'Memory for Java objects.'],
      ['Metaspace', 'Native memory for class metadata.'],
      ['Direct buffer', 'Off-heap memory used by NIO.'],
      ['RSS', 'Total memory the OS sees the process using.'],
      ['OOMKilled', 'Process killed by the kernel for exceeding its limit.'],
      ['Heap dump', 'Snapshot of all objects, for analysis.'],
    ],
    example: {
      title: 'Smallest example',
      code: `# container-friendly JVM options
JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75
  -XX:+HeapDumpOnOutOfMemoryError -XX:HeapDumpPath=/dumps
  -XX:+ExitOnOutOfMemoryError"

# inspect a running JVM
jcmd <pid> GC.heap_info
jcmd <pid> VM.native_memory summary     # needs -XX:NativeMemoryTracking=summary`,
    },
    readMore: [
      { title: 'Troubleshooting memory leaks', url: 'https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html', note: 'Oracle Java SE 25 troubleshooting guide: OutOfMemoryError messages' },
      { title: 'The java command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html', note: 'Java SE 25: -XX options such as MaxRAMPercentage and HeapDumpOnOutOfMemoryError' },
      { title: 'Native Memory Tracking', url: 'https://docs.oracle.com/en/java/javase/25/vm/native-memory-tracking.html', note: 'Java SE 25: measuring non-heap memory' },
    ],
  },
  sayIt: 'The first thing I read is the OutOfMemoryError message, because each points to a different memory area. "Java heap space" means live objects filled the heap, often one unbounded query or a cache, and I stream or page instead. "Metaspace" means classes keep being generated or class loaders leak. "Unable to create native thread" is about OS threads, so I bound executors or use virtual threads with timeouts. "Direct buffer memory" is off-heap NIO buffers. In Kubernetes, an OOMKilled pod with exit 137 is not a Java OOM at all: heap plus native memory exceeded the container limit, so I size the heap at about 75% with MaxRAMPercentage. Every service runs with HeapDumpOnOutOfMemoryError to a persistent volume and ExitOnOutOfMemoryError so we get evidence and a clean restart.',
  demoTitle: 'Follow the memory',
  demoIntro: 'Pick a scenario and step through which memory area fills up and what the error says.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'OutOfMemoryError scenarios'),
  code: [
    {
      label: 'Large exports',
      note: 'Never materialise an unbounded result.',
      bad: { title: 'Load all', code: `List<Txn> all = txns.findByYear(2026);    // millions of entities
csv.write(all, response.getOutputStream());` },
      good: { title: 'Stream in a read-only transaction', code: `@Transactional(readOnly = true)
public void export(int year, OutputStream out) {
    try (Stream<TxnRow> rows = txns.streamByYear(year)) {   // fetch size set on the query
        rows.forEach(r -> csv.writeRow(r, out));
    }
}` },
    },
    {
      label: 'Error to area',
      lang: 'text',
      code: `Message                                   Area            First check
Java heap space                           heap            heap dump: biggest retainers
GC overhead limit exceeded                heap            (Parallel GC) heap nearly full
Metaspace                                 class metadata  class loader counts
unable to create native thread            OS threads      thread count, pids limit
Direct buffer memory                      off-heap NIO    jvm.buffer.memory.used
Requested array size exceeds VM limit     heap            one huge array
(no Java error) OOMKilled, exit 137       container       heap % vs limit, NMT`,
    },
  ],
  misconceptions: [
    { wrong: 'Every OutOfMemoryError means "increase -Xmx".', right: 'Only heap errors relate to -Xmx, and even then the cause is usually a bug, not a small heap.' },
    { wrong: 'Setting -Xmx to the container limit uses memory fully.', right: 'The JVM needs native memory too. The pod is killed when the total crosses the limit.' },
    { wrong: 'Catching OutOfMemoryError lets the service recover.', right: 'State may be half-updated. Dump, exit and restart.' },
    { wrong: 'Metaspace cannot run out.', right: 'It is unlimited by default, so leaks grow native memory until the container kills the process; with a cap you get an OOM.' },
  ],
  followUps: [
    { q: 'What is the default maximum heap in a container?', a: 'A quarter of the container\'s memory (MaxRAMPercentage=25), which is often too small for a dedicated service; 70–75% is a common setting.' },
    { q: 'How do you see non-heap memory?', a: 'Enable Native Memory Tracking and run jcmd VM.native_memory summary, and watch the jvm.memory and jvm.buffer metrics in Actuator.' },
    { q: 'Do virtual threads prevent native thread OOMs?', a: 'They avoid one OS thread per task, so they help, but unbounded work still needs limits and timeouts.' },
    { q: 'Where should heap dumps go in Kubernetes?', a: 'To a mounted volume that survives restarts, large enough for the heap, and handled as sensitive data because dumps contain secrets and customer data.' },
  ],
  review: [
    {
      title: 'Service dies during month-end exports',
      brief: 'On the first of each month, the reporting service throws OutOfMemoryError and every endpoint fails for a few minutes.',
      evidence: [
        { label: 'Log', lang: 'log', code: `java.lang.OutOfMemoryError: Java heap space
  at java.util.ArrayList.grow
  at org.hibernate...ListResultsConsumer
  at com.acme.report.ExportService.exportMonth(ExportService.java:41)` },
        { label: 'ExportService.java', code: `public byte[] exportMonth(YearMonth m) {
    List<Txn> txns = repo.findByMonth(m);          // 3.8 million rows at month end
    return csvWriter.toBytes(txns);                // whole file in memory too
}` },
      ],
      diagnosis: {
        prompt: 'What is filling the heap?',
        options: [
          { text: 'The export loads every row as an entity into one list and then builds the whole CSV as a byte array, so millions of live objects fill the heap.', points: 50, why: 'Right. The stack trace points at the list growing in exportMonth.' },
          { text: 'A memory leak elsewhere.', points: 10, why: 'It only happens during exports and recovers afterwards.' },
          { text: 'Metaspace is too small.', points: 0, why: 'The message says Java heap space.' },
          { text: 'The GC is misconfigured.', points: 5, why: 'All objects are live; no collector can free them.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Stream rows from the database with a fetch size and write them straight to the response (or to object storage), and limit the date range per request.', points: 50, why: 'Best. Memory use stays flat whatever the size.' },
          { text: 'Double -Xmx.', points: 15, why: 'Works until next year\'s volume.' },
          { text: 'Run exports at night.', points: 10, why: 'Still fails, just when nobody is watching.' },
          { text: 'Catch OutOfMemoryError and retry.', points: 0, why: 'Retries the same failure.' },
        ],
      },
      explain: 'Bound memory per request: stream large results instead of loading them.',
    },
    {
      title: 'Pods restart with no error',
      brief: 'Payment pods restart several times a day. Application logs end abruptly with no exception.',
      evidence: [
        { label: 'kubectl describe', lang: 'text', code: `Limits: memory: 2Gi
Last State: Terminated  Reason: OOMKilled  Exit Code: 137` },
        { label: 'Startup', lang: 'text', code: `JAVA_TOOL_OPTIONS=-Xmx2g -Xss1m
threads (Actuator): ~450 platform threads` },
      ],
      diagnosis: {
        prompt: 'Why do the pods die without a Java error?',
        options: [
          { text: 'The heap may use the entire 2 GiB limit, and metaspace, ~450 thread stacks, code cache and buffers need native memory on top, so the kernel kills the process.', points: 50, why: 'Right. OOMKilled with exit 137 means the container limit, not the Java heap.' },
          { text: 'A Java heap leak.', points: 15, why: 'A heap OOM would be logged by the JVM.' },
          { text: 'The liveness probe kills them.', points: 10, why: 'That shows as probe failures, not OOMKilled.' },
          { text: 'A segmentation fault in the JVM.', points: 5, why: 'That would leave an hs_err file and a different exit code.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Replace -Xmx2g with -XX:MaxRAMPercentage=75, measure native memory with NMT, cut thread count (bounded pools or virtual threads), and alert on container memory.', points: 50, why: 'Best. Leaves headroom and reduces native usage.' },
          { text: 'Raise the limit to 4 GiB and keep -Xmx2g.', points: 25, why: 'Stops the kills but wastes memory without understanding usage.' },
          { text: 'Set -Xmx4g.', points: 0, why: 'Makes it worse.' },
          { text: 'Disable the OOM killer.', points: 0, why: 'Not possible per pod, and unsafe.' },
        ],
      },
      explain: 'In containers, heap plus native memory must fit the limit.',
    },
    {
      title: 'Webhook sender cannot start threads',
      brief: 'During a merchant\'s outage, the webhook service fails with OutOfMemoryError while heap usage is only 30%.',
      evidence: [
        { label: 'Log', lang: 'log', code: `java.lang.OutOfMemoryError: unable to create native thread: possible out of memory or process/resource limits reached
  at java.lang.Thread.start0(Native Method)
  at com.acme.webhook.Dispatcher.dispatch(Dispatcher.java:22)` },
        { label: 'Dispatcher.java', code: `void dispatch(Webhook w) {
    new Thread(() -> http.post(w.url(), w.body())).start();   // no timeout
}` },
      ],
      diagnosis: {
        prompt: 'What ran out?',
        options: [
          { text: 'OS threads: every webhook starts a platform thread, calls to the down merchant hang with no timeout, and the process hits its thread or native memory limit.', points: 50, why: 'Right. Heap is fine; Thread.start0 fails.' },
          { text: 'Heap memory.', points: 5, why: 'Heap is at 30%.' },
          { text: 'Metaspace.', points: 0, why: 'The message is about native threads.' },
          { text: 'The merchant\'s server.', points: 10, why: 'It is slow, but our process ran out of threads.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Send webhooks through a bounded executor or virtual threads with a concurrency limit per merchant, connect and read timeouts, and a retry queue.', points: 50, why: 'Best. Thread count is bounded and slow merchants cannot hold everything.' },
          { text: 'Raise the container\'s pids limit.', points: 10, why: 'Delays the failure.' },
          { text: 'Lower -Xss.', points: 10, why: 'Smaller stacks; threads still pile up.' },
          { text: 'Increase -Xmx.', points: 0, why: 'Heap is not the problem.' },
        ],
      },
      explain: 'Bound concurrency and time out remote calls; threads are not free.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
