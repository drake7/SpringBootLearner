// JVM: garbage collection basics. The demo follows reachability from GC roots, young and
// old collections, stop-the-world pauses, premature promotion and reading a GC log.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const ROOTS = { id: 'roots', lane: 'side', label: 'GC roots', sub: 'stacks, statics, JNI' };

const SCENARIOS = [
  {
    id: 'reach', label: 'What counts as garbage',
    intro: 'A request built a Payment, a list of fee lines and an audit object. The audit object was also added to a static queue.',
    nodes: [
      { id: 'mark', label: 'mark reachable', sub: 'follow references' },
      { id: 'audit', label: 'audit object', sub: 'in a static queue' },
      { id: 'payment', label: 'Payment + fees', sub: 'only the stack referred to them' },
      { id: 'free', label: 'space reused', sub: 'unmarked = garbage' },
      ROOTS,
    ],
    steps: [
      { node: 'roots', text: 'Tracing starts from roots: live thread stacks, static fields, JNI references and a few JVM internals.' },
      { node: 'mark', text: 'The collector follows every reference from the roots and marks what it reaches.' },
      { node: 'audit', text: 'The audit object is reachable from a static field, so it stays.' },
      { node: 'payment', text: 'The request has finished, so nothing reaches the Payment or its fee lines.' },
      { node: 'free', text: 'Unreachable objects are garbage, even if they point at each other in a cycle.', kind: 'ok' },
    ],
    outcome: { text: 'Unreachable means collectable', ok: true, facts: [['Not', 'reference counting'], ['Cycles', 'collected fine']] },
    code: `static final Queue<Audit> AUDIT = new ConcurrentLinkedQueue<>();   // a root: everything in it stays`,
  },
  {
    id: 'young', label: 'A young collection',
    intro: 'Eden fills every few seconds under load. Each young collection takes a few milliseconds.',
    nodes: [
      { id: 'full', label: 'eden full', sub: 'allocation fails' },
      { id: 'pause', label: 'short pause', sub: 'app threads stop' },
      { id: 'copy', label: 'copy survivors', sub: 'to survivor / old' },
      { id: 'empty', label: 'eden empty again', sub: 'allocation continues' },
      ROOTS,
    ],
    steps: [
      { node: 'full', text: 'A thread cannot get a new buffer in eden, which triggers a young collection.' },
      { node: 'pause', text: 'Application threads stop at a safepoint.' },
      { node: 'roots', text: 'Live objects are found from roots plus old-to-young references tracked by a card table or remembered set.' },
      { node: 'copy', text: 'Survivors are copied (evacuated) and compacted; their age goes up.' },
      { node: 'empty', text: 'All of eden is free again in one go. The pause depends on how much survived.', kind: 'ok' },
    ],
    outcome: { text: 'Few survivors, short pause', ok: true, facts: [['Algorithm', 'copying, compacting'], ['Pause scales with', 'live data']] },
    code: `[gc] GC(42) Pause Young (Normal) (G1 Evacuation Pause) 812M->96M(2048M) 6.1ms`,
  },
  {
    id: 'stw', label: 'Stop-the-world and latency',
    intro: 'Payment authorisation must answer within 300 ms. Occasionally a request takes 900 ms with no slow query in the trace.',
    nodes: [
      { id: 'safepoint', label: 'safepoint', sub: 'all threads parked' },
      { id: 'long', label: 'long pause', sub: 'old gen full, compacting' },
      { id: 'requests', label: 'in-flight requests', sub: 'all wait' },
      { id: 'log', label: 'GC log', sub: 'Pause Full 640ms' },
      ROOTS,
    ],
    steps: [
      { node: 'safepoint', text: 'Some GC work needs every application thread stopped at a safepoint.' },
      { node: 'roots', text: 'With an old generation nearly full, the collector falls back to a full collection of everything.' },
      { node: 'long', text: 'Marking and compacting the whole heap with threads stopped takes hundreds of milliseconds.', kind: 'bad' },
      { node: 'requests', text: 'Every request in flight waits, so they all show the same extra latency.', kind: 'bad' },
      { node: 'log', text: 'The GC log shows the pause at exactly the time of the slow requests. Always enable it in production.' },
    ],
    outcome: { text: 'Full GC pauses every request', ok: false, facts: [['Proof', 'GC log timestamps'], ['Fix', 'reduce live data, right collector']] },
    code: `-Xlog:gc*:file=/logs/gc.log:time,uptime,level,tags:filecount=5,filesize=20m`,
  },
  {
    id: 'premature', label: 'Premature promotion',
    intro: 'A batch job loads 50,000 rows per chunk. Each chunk lives about two seconds, longer than several young collections.',
    nodes: [
      { id: 'chunk', label: 'chunk objects', sub: 'live for 2 s' },
      { id: 'promoted', label: 'promoted to old', sub: 'survived N young GCs' },
      { id: 'dies', label: 'die soon after', sub: 'garbage in old gen' },
      { id: 'oldgc', label: 'frequent old GCs', sub: 'expensive' },
      ROOTS,
    ],
    steps: [
      { node: 'chunk', text: 'The chunk is referenced from the batch step while it is processed.' },
      { node: 'roots', text: 'Young collections keep finding it reachable from the worker thread\'s stack.' },
      { node: 'promoted', text: 'It survives past the tenuring threshold and is copied into the old generation.' },
      { node: 'dies', text: 'Right after, the chunk is done and becomes garbage, but now in the old generation.', kind: 'bad' },
      { node: 'oldgc', text: 'Old space fills with dead medium-lived objects, causing more old collections. Smaller chunks or a larger young gen help.', kind: 'bad' },
    ],
    outcome: { text: 'Medium-lived data fills old gen', ok: false, facts: [['Cause', 'survives too many young GCs'], ['Fix', 'smaller chunks, stream']] },
    code: `@Bean Step settle(JobRepository repo, PlatformTransactionManager tx) {
    return new StepBuilder("settle", repo).<Txn, Entry>chunk(500, tx)   // was 50_000
        .reader(reader()).processor(processor()).writer(writer()).build();
}`,
  },
  {
    id: 'systemgc', label: 'Calling System.gc()',
    intro: 'A library calls System.gc() after each report "to free memory". Latency spikes line up with reports.',
    nodes: [
      { id: 'call', label: 'System.gc()', sub: 'from a library' },
      { id: 'full', label: 'full collection', sub: 'stop-the-world' },
      { id: 'flag', label: '-XX:+DisableExplicitGC', sub: 'or fix the caller' },
      { id: 'smooth', label: 'no extra pauses', sub: 'GC runs when needed' },
      ROOTS,
    ],
    steps: [
      { node: 'call', text: 'The library asks the JVM for a collection.' },
      { node: 'roots', text: 'The JVM traces the whole heap from roots, not just young objects.' },
      { node: 'full', text: 'That is a full GC with its long pause, for no benefit: the JVM already collects when it needs space.', kind: 'bad' },
      { node: 'flag', text: 'Remove the call, or disable explicit GC with the flag.' },
      { node: 'smooth', text: 'Collections now happen only when eden or old space actually needs them.', kind: 'ok' },
    ],
    outcome: { text: 'Explicit GC removed', ok: true, facts: [['System.gc()', 'a hint, usually full GC'], ['Flag', 'DisableExplicitGC']] },
    code: `-XX:+DisableExplicitGC`,
  },
  {
    id: 'throughput', label: 'Throughput vs latency',
    intro: 'The nightly reconciliation job and the real-time payments API run on the same JVM settings. One cares about total time, the other about pauses.',
    nodes: [
      { id: 'batch', label: 'nightly batch', sub: 'total CPU time' },
      { id: 'api', label: 'payments API', sub: 'p99 latency' },
      { id: 'parallel', label: 'Parallel GC', sub: 'max throughput' },
      { id: 'lowpause', label: 'G1 or ZGC', sub: 'bounded pauses' },
      ROOTS,
    ],
    steps: [
      { node: 'batch', text: 'The batch job does not care about individual pauses, only how fast the whole job finishes.' },
      { node: 'parallel', text: 'A throughput collector stops the world but uses all cores, minimising total GC time.', kind: 'ok' },
      { node: 'api', text: 'The API needs every request fast, so pauses matter more than total GC CPU.' },
      { node: 'roots', text: 'Concurrent collectors do most marking while the app runs, costing some CPU and memory.' },
      { node: 'lowpause', text: 'G1 (the default) targets a pause goal; ZGC keeps pauses under a millisecond. Choose by goal, then measure.', kind: 'ok' },
    ],
    outcome: { text: 'Pick the collector by goal', ok: true, facts: [['Batch', 'throughput'], ['API', 'latency']] },
    code: `# batch:  -XX:+UseParallelGC
# API:    default G1, or -XX:+UseZGC for very low pauses`,
  },
];

export const lesson = {
  prefix: 'gk',
  description: 'Java garbage collection fundamentals for Java 25: reachability from GC roots, young and old generations, copying young collections, stop-the-world pauses and safepoints, full GCs, premature promotion, System.gc(), GC logging and throughput vs latency.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Garbage collection finds objects the program can no longer reach and reuses their memory. You never free objects yourself.',
      'HotSpot collectors are generational: they collect young objects often and cheaply, and old objects less often.',
    ],
    how: [
      'An object is live if a chain of references leads to it from a GC root: thread stacks, static fields, JNI handles. Everything else is garbage, cycles included.',
      'Young collections copy the few survivors out of eden, so their cost depends on live data, not on how much garbage there is.',
      'Objects that survive several young collections are promoted to the old generation, which is collected by slower, larger work.',
      'Some phases stop all application threads at a safepoint. A full GC that stops the world for the whole heap is the pause to avoid.',
      'Turn on GC logging with -Xlog:gc* in every environment; it is cheap and it is your evidence.',
    ],
    terms: [
      ['GC root', 'Starting point for tracing, like a stack slot or static field.'],
      ['Reachable', 'Can be found by following references from a root.'],
      ['Minor / young GC', 'Collects eden and survivor spaces.'],
      ['Full GC', 'Collects the whole heap, usually stop-the-world.'],
      ['Safepoint', 'A point where all threads are paused for the JVM.'],
      ['Promotion', 'Moving a survivor into the old generation.'],
    ],
    example: {
      title: 'Turning on GC logs',
      lang: 'text',
      code: `java -XX:MaxRAMPercentage=75 \\
     -Xlog:gc*:file=/logs/gc.log:time,uptime,level,tags:filecount=5,filesize=20m \\
     -jar payments.jar

# quick live view
jcmd <pid> GC.heap_info
jstat -gcutil <pid> 1000`,
    },
    readMore: [
      { title: 'Garbage Collection Tuning Guide', url: 'https://docs.oracle.com/en/java/javase/25/gctuning/', note: 'Oracle: generations, ergonomics, collectors' },
      { title: 'The java command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html', note: 'Oracle: -Xlog and GC options' },
      { title: 'The jcmd command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html', note: 'Oracle: GC.heap_info and diagnostics' },
    ],
  },
  sayIt: 'The GC decides liveness by tracing from roots, meaning thread stacks, static fields and JNI references, so anything unreachable is garbage, even cycles. HotSpot is generational because most objects die young: new objects go into eden, young collections copy only the survivors, and objects that keep surviving are promoted to the old generation. Young GCs are short because their cost is the live data. The pauses that hurt are full collections, where the whole heap is processed with every thread stopped, and they hit every in-flight request at once. I keep GC logging on in production so I can match latency spikes to pauses, avoid System.gc(), size batch chunks so data does not get promoted just to die, and choose a throughput collector for batch and G1 or ZGC for latency-sensitive APIs.',
  demoTitle: 'Follow the collector',
  demoIntro: 'Pick a scenario and step through what the collector finds from the roots and what it costs.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Garbage collection scenarios'),
  code: [
    {
      label: 'Reading a GC log line',
      lang: 'log',
      code: `[2026-11-30T10:15:02.114+0530][12.345s][info][gc] GC(42) Pause Young (Normal) (G1 Evacuation Pause) 812M->96M(2048M) 6.1ms
#                                                     ^ type                 ^ cause               ^ before->after(heap size) ^ pause
[...][info][gc] GC(97) Pause Full (G1 Compaction Pause) 1990M->1710M(2048M) 640.2ms   <- little freed, long pause: live set too big`,
    },
    {
      label: 'Avoiding unnecessary references',
      note: 'Holding references longer than needed promotes objects that should die young.',
      bad: { title: 'Collect everything first', code: `List<Txn> all = repo.findAll();          // whole table live at once
all.forEach(this::reconcile);` },
      good: { title: 'Stream and drop', code: `try (Stream<Txn> s = repo.streamAll()) {  // each row garbage after use
    s.forEach(this::reconcile);
}` },
    },
    {
      label: 'Collector choice',
      lang: 'text',
      code: `Serial     single thread, tiny heaps / small containers
Parallel   max throughput, longer pauses       batch jobs
G1         default, pause goal (200 ms)         most services
ZGC        sub-millisecond pauses, more CPU     latency-critical APIs`,
    },
  ],
  misconceptions: [
    { wrong: 'Setting a reference to null frees memory immediately.', right: 'It only makes the object unreachable. Memory is reclaimed at the next collection of that area.' },
    { wrong: 'Java uses reference counting, so cycles leak.', right: 'HotSpot traces from roots; cycles with no path from a root are collected.' },
    { wrong: 'More garbage means longer young pauses.', right: 'Young pauses scale with survivors. Lots of short-lived garbage is cheap.' },
    { wrong: 'System.gc() is a good way to clean up after big jobs.', right: 'It usually triggers a full stop-the-world collection the JVM did not need.' },
  ],
  followUps: [
    { q: 'What are soft, weak and phantom references?', a: 'Weak references do not keep objects alive; soft ones are cleared under memory pressure; phantom ones signal after an object is collected, used for cleanup (Cleaner).' },
    { q: 'Why are finalizers bad?', a: 'They delay collection, run on an unpredictable thread and are deprecated for removal. Use try-with-resources or Cleaner.' },
    { q: 'What is a card table?', a: 'A record of which old-generation areas point into the young generation, so a young GC does not scan the whole old generation.' },
    { q: 'What does "GC overhead limit exceeded" mean?', a: 'The JVM spends almost all its time collecting while freeing very little: effectively out of heap.' },
  ],
  quiz: [
    {
      q: 'Two objects reference each other but nothing else references either. What happens?',
      options: ['They leak forever', 'They are collected because no root reaches them', 'Only one is collected', 'A full GC is needed'],
      answer: 1,
      explain: 'Tracing collectors ignore cycles that roots cannot reach.',
    },
    {
      q: 'What mainly determines how long a young collection pauses?',
      options: ['The amount of garbage in eden', 'The number of classes', 'The old generation size', 'How many objects survive and must be copied'],
      answer: 3,
      explain: 'Copying collectors pay for live data only.',
    },
    {
      q: 'Every request in a 200 ms window got 600 ms slower at the same time. What do you check first?',
      options: ['The GC log for a long pause at that time', 'The database index', 'The thread pool size', 'The JIT log'],
      answer: 0,
      explain: 'A stop-the-world pause delays all in-flight requests together.',
    },
    {
      q: 'Batch chunks live about two seconds and the old generation fills with dead objects. Why?',
      options: ['Metaspace leak', 'Too many GC roots', 'The chunks survive several young GCs, get promoted, then die in old space', 'Escape analysis failed'],
      answer: 2,
      explain: 'This is premature promotion. Shorten object lifetimes or adjust the young generation.',
    },
    {
      q: 'Which collector fits a nightly batch job that only cares about finishing fast?',
      options: ['ZGC', 'Parallel GC', 'No GC', 'Serial GC with a tiny heap'],
      answer: 1,
      explain: 'Parallel GC maximises throughput at the cost of longer pauses.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
