// JVM: G1, ZGC and choosing a collector. The demo follows G1 regions and mixed collections,
// humongous objects, ZGC's concurrent work, allocation stalls and the collector picked in a small pod.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const WORKERS = { id: 'workers', lane: 'side', label: 'GC threads', sub: 'concurrent workers' };

const SCENARIOS = [
  {
    id: 'g1', label: 'G1 meets a pause goal',
    intro: 'A payments API runs with the default collector, G1, on an 8 GB heap. Nobody tuned anything.',
    nodes: [
      { id: 'regions', label: 'equal-sized regions', sub: 'eden, survivor, old, humongous' },
      { id: 'goal', label: 'pause goal', sub: 'MaxGCPauseMillis=200' },
      { id: 'pick', label: 'choose regions', sub: 'that fit the goal' },
      { id: 'pause', label: 'evacuation pause', sub: 'copy live data out' },
      WORKERS,
    ],
    steps: [
      { node: 'regions', text: 'G1 splits the heap into many equal regions. Each region plays a role: eden, survivor, old or humongous.' },
      { node: 'goal', text: 'It aims to keep pauses under the goal, 200 ms by default.' },
      { node: 'pick', text: 'From past pauses it predicts how many regions it can evacuate in time, and sizes the young generation to fit.' },
      { node: 'workers', text: 'Parallel GC threads copy live objects out of the chosen regions.' },
      { node: 'pause', text: 'Freed regions return to the free list. Pauses stay near the goal without hand tuning.', kind: 'ok' },
    ],
    outcome: { text: 'Pauses kept near the goal', ok: true, facts: [['Default', 'G1'], ['Goal', '200 ms (a target, not a promise)']] },
    code: `# usually all you set
-XX:MaxRAMPercentage=75
-XX:MaxGCPauseMillis=100     # only if you need a tighter goal`,
  },
  {
    id: 'mixed', label: 'Cleaning the old generation',
    intro: 'Old regions slowly fill with data from expired sessions and caches.',
    nodes: [
      { id: 'threshold', label: 'occupancy threshold', sub: 'adaptive IHOP' },
      { id: 'mark', label: 'concurrent marking', sub: 'while the app runs' },
      { id: 'mixed', label: 'mixed collections', sub: 'young + garbage-rich old' },
      { id: 'full', label: 'full GC', sub: 'only if G1 falls behind' },
      WORKERS,
    ],
    steps: [
      { node: 'threshold', text: 'When old occupancy passes a threshold that G1 adjusts itself, it starts a marking cycle.' },
      { node: 'workers', text: 'Background threads mark live objects concurrently, with only short pauses at the start and end.' },
      { node: 'mark', text: 'Marking shows how much garbage each old region holds.' },
      { node: 'mixed', text: 'Following young pauses also evacuate the old regions with the most garbage first, hence "Garbage-First".', kind: 'ok' },
      { node: 'full', text: 'If allocation outruns this, G1 falls back to a full GC. Seeing those means the live set or allocation rate is too high.', kind: 'bad' },
    ],
    outcome: { text: 'Old regions cleaned in pieces', ok: true, facts: [['Mark', 'concurrent'], ['Reclaim', 'mixed pauses']] },
    code: `[gc] GC(310) Pause Young (Mixed) (G1 Evacuation Pause) 5120M->3790M(8192M) 48.3ms`,
  },
  {
    id: 'humongous', label: 'Humongous allocations',
    intro: 'An export endpoint builds a 40 MB byte array per request. The heap has 4 MB regions.',
    nodes: [
      { id: 'big', label: 'byte[40 MB]', sub: '≥ half a region' },
      { id: 'contig', label: 'contiguous regions', sub: 'allocated directly in old' },
      { id: 'frag', label: 'fragmentation', sub: 'free space in pieces' },
      { id: 'fail', label: 'to-space exhausted', sub: 'then full GC' },
      WORKERS,
    ],
    steps: [
      { node: 'big', text: 'Any object of at least half a region is humongous.' },
      { node: 'contig', text: 'G1 must find enough contiguous free regions and places it straight in the old generation.' },
      { node: 'workers', text: 'Short-lived humongous objects can be reclaimed early, but heavy use still churns regions.' },
      { node: 'frag', text: 'Under load, free regions become scattered, so big arrays no longer fit.', kind: 'bad' },
      { node: 'fail', text: 'G1 runs out of space to evacuate into and falls back to a long full GC. Stream the export instead of buffering it.', kind: 'bad' },
    ],
    outcome: { text: 'Huge arrays force full GCs', ok: false, facts: [['Humongous', '≥ 50% of a region'], ['Fix', 'stream, or larger regions']] },
    code: `// stream rows to the response instead of building one big byte[]
@GetMapping(value = "/exports/{month}", produces = "text/csv")
StreamingResponseBody export(@PathVariable YearMonth month) {
    return out -> exporter.writeCsv(month, out);
}`,
  },
  {
    id: 'zgc', label: 'ZGC for very low pauses',
    intro: 'A card-authorisation service has a 50 ms end-to-end budget. G1 pauses of 30 to 80 ms are too much.',
    nodes: [
      { id: 'flag', label: '-XX:+UseZGC', sub: 'generational' },
      { id: 'concurrent', label: 'mark and relocate', sub: 'concurrently' },
      { id: 'barrier', label: 'load barriers', sub: 'fix references on read' },
      { id: 'pauses', label: 'sub-ms pauses', sub: 'independent of heap size' },
      WORKERS,
    ],
    steps: [
      { node: 'flag', text: 'ZGC is enabled with one flag. Since JDK 23 its generational mode is the default (JEP 474).' },
      { node: 'workers', text: 'GC threads mark and move objects while application threads keep running.' },
      { node: 'concurrent', text: 'Even compaction happens concurrently, so the heap size barely affects pause times.' },
      { node: 'barrier', text: 'When the app reads a reference to a moved object, a load barrier fixes it on the spot.' },
      { node: 'pauses', text: 'Stop-the-world pauses are typically well under a millisecond. The price is extra CPU and memory headroom.', kind: 'ok' },
    ],
    outcome: { text: 'Pauses under a millisecond', ok: true, facts: [['Cost', 'more CPU, more headroom'], ['Mode', 'generational by default']] },
    code: `-XX:+UseZGC -XX:MaxRAMPercentage=75`,
  },
  {
    id: 'stall', label: 'ZGC allocation stalls',
    intro: 'After switching to ZGC, the team kept the heap small to save memory. During a spike, some requests take seconds.',
    nodes: [
      { id: 'rate', label: 'allocation spike', sub: 'promo traffic' },
      { id: 'behind', label: 'GC falls behind', sub: 'heap nearly full' },
      { id: 'stalls', label: 'allocation stall', sub: 'threads wait for memory' },
      { id: 'fix', label: 'more headroom', sub: 'or less allocation' },
      WORKERS,
    ],
    steps: [
      { node: 'rate', text: 'Allocation rate triples during a promotion.' },
      { node: 'workers', text: 'Concurrent GC threads cannot free memory as fast as it is being used.' },
      { node: 'behind', text: 'The heap fills before the cycle finishes.' },
      { node: 'stalls', text: 'Threads that need memory block until the GC frees some. Pauses are tiny, but these stalls are not.', kind: 'bad' },
      { node: 'fix', text: 'Give ZGC more heap headroom or CPU, and cut allocation. Watch for "Allocation Stall" in the GC log.' },
    ],
    outcome: { text: 'Requests stall waiting for memory', ok: false, facts: [['Log', 'Allocation Stall'], ['Fix', 'headroom, CPU, less garbage']] },
    code: `-Xlog:gc*:file=/logs/gc.log   # look for "Allocation Stall" lines`,
  },
  {
    id: 'smallpod', label: 'The collector in a tiny pod',
    intro: 'A small notification service runs with a 1 CPU, 1 GiB container limit. Nobody set a collector, yet the logs do not mention G1.',
    nodes: [
      { id: 'detect', label: 'container detected', sub: '1 CPU, 1 GiB' },
      { id: 'ergo', label: 'ergonomics', sub: 'not a "server class" machine' },
      { id: 'serial', label: 'Serial GC chosen', sub: 'single-threaded' },
      { id: 'check', label: 'check what you run', sub: '-Xlog:gc at startup' },
      WORKERS,
    ],
    steps: [
      { node: 'detect', text: 'The JVM reads the container\'s CPU and memory limits.' },
      { node: 'ergo', text: 'With fewer than 2 CPUs or less than about 1792 MB, it does not treat the machine as server class.' },
      { node: 'serial', text: 'It picks Serial GC instead of G1.' },
      { node: 'workers', text: 'Only one GC thread exists, which is fine for a tiny heap but surprising if you expected G1.' },
      { node: 'check', text: 'Log which collector is in use at startup, and set it explicitly if it matters.', kind: 'ok' },
    ],
    outcome: { text: 'Small containers get Serial GC', ok: true, facts: [['Rule', 'ergonomics read container limits'], ['Advice', 'set the collector explicitly']] },
    code: `java -Xlog:gc -version          # first line names the collector
java -XX:+PrintFlagsFinal -version | grep -E "Use(Serial|G1|Z|Parallel)GC "`,
  },
];

export const lesson = {
  prefix: 'gz',
  description: 'G1 and ZGC in Java 25: G1 regions, pause goal, concurrent marking, mixed collections and humongous objects; generational ZGC with concurrent relocation, load barriers and allocation stalls; and how to choose a collector, including the Serial GC default in small containers.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'G1 is the default HotSpot collector. It divides the heap into regions and tries to keep pauses under a goal.',
      'ZGC is a concurrent collector that does almost all its work while the application runs, keeping pauses below a millisecond.',
    ],
    how: [
      'G1 collects young regions in short evacuation pauses and sizes the young generation to meet MaxGCPauseMillis (200 ms by default).',
      'When the old generation fills past a threshold, G1 marks concurrently and then reclaims the old regions with the most garbage in mixed collections.',
      'Objects of at least half a region are humongous and go straight into contiguous old regions; too many of them cause full GCs.',
      'ZGC marks and relocates concurrently, using load barriers to fix references. Generational mode is the default since JDK 23.',
      'ZGC needs headroom: if allocation outpaces it, threads hit allocation stalls. Choose a collector by goal, then confirm with GC logs.',
    ],
    terms: [
      ['Region', 'A fixed-size piece of the G1 heap.'],
      ['Pause goal', 'MaxGCPauseMillis: the pause G1 aims for.'],
      ['Mixed collection', 'Young pause that also cleans some old regions.'],
      ['Humongous object', 'At least half a region in size.'],
      ['Load barrier', 'Code ZGC adds when references are read.'],
      ['Allocation stall', 'A thread waiting because ZGC has not freed memory yet.'],
    ],
    example: {
      title: 'Picking a collector',
      lang: 'text',
      code: `# default: G1, nothing to set
java -XX:MaxRAMPercentage=75 -jar payments.jar

# latency-critical: ZGC
java -XX:+UseZGC -XX:MaxRAMPercentage=75 -jar auth.jar

# batch throughput: Parallel
java -XX:+UseParallelGC -jar reconcile.jar`,
    },
    readMore: [
      { title: 'Garbage-First (G1) Garbage Collector', url: 'https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-g1-garbage-collector1.html', note: 'Oracle: regions, pause goal, humongous objects' },
      { title: 'JEP 439: Generational ZGC', url: 'https://openjdk.org/jeps/439', note: 'OpenJDK: why ZGC became generational' },
      { title: 'JEP 474: ZGC generational mode by default', url: 'https://openjdk.org/jeps/474', note: 'OpenJDK: the default switch' },
    ],
  },
  sayIt: 'G1 is the default and fits most services. It splits the heap into equal regions, collects young regions in short evacuation pauses, and sizes its work to a pause goal of 200 ms by default. When the old generation fills, it marks concurrently and then cleans the old regions with the most garbage in mixed collections. The main trap is humongous objects, anything half a region or larger, which can fragment the heap and force full GCs, so I stream big payloads. When pauses must be tiny, I use ZGC, which is generational by default now and does marking and compaction concurrently with load barriers, giving sub-millisecond pauses. It costs CPU and headroom, and if the heap is too tight you get allocation stalls instead of pauses. I always log which collector is running, because small containers can silently get Serial GC.',
  demoTitle: 'Follow the collector',
  demoIntro: 'Pick a scenario and step through what G1 or ZGC does and where it struggles.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'G1 and ZGC scenarios'),
  code: [
    {
      label: 'Tuning G1',
      note: 'Over-tuning usually makes things worse. Start from defaults and one goal.',
      bad: { title: 'Fixed young size', code: `-XX:+UseG1GC -Xmn2g -XX:NewRatio=2 -XX:MaxGCPauseMillis=50
# -Xmn overrides G1's adaptive sizing, so it can no longer meet the pause goal` },
      good: { title: 'Goal only', code: `-XX:MaxRAMPercentage=75
-XX:MaxGCPauseMillis=100
-Xlog:gc*:file=/logs/gc.log` },
    },
    {
      label: 'Comparing collectors',
      lang: 'text',
      code: `            Pauses           CPU overhead   Heap headroom   Best for
Serial      long             lowest         small           tiny containers
Parallel    long             low            normal          batch throughput
G1          ~goal (200 ms)   moderate       normal          most services
ZGC         < 1 ms           higher         more            latency-critical`,
    },
    {
      label: 'What to watch',
      lang: 'text',
      code: `G1:  "Pause Full", "To-space exhausted", humongous allocation counts
ZGC: "Allocation Stall", GC CPU time, heap usage at cycle start
All: GC time as % of wall time, p99 latency vs pause times`,
    },
  ],
  misconceptions: [
    { wrong: 'MaxGCPauseMillis guarantees the pause time.', right: 'It is a goal. G1 adapts to try to meet it, but a large live set or humongous churn can still cause long pauses.' },
    { wrong: 'ZGC has no downsides.', right: 'It uses more CPU and needs heap headroom; without it, threads hit allocation stalls.' },
    { wrong: 'Setting -Xmn helps G1.', right: 'A fixed young size stops G1 from adapting to the pause goal.' },
    { wrong: 'The JVM always uses G1 unless told otherwise.', right: 'On machines or containers with very little CPU or memory, ergonomics picks Serial GC.' },
  ],
  followUps: [
    { q: 'How do you decide between G1 and ZGC?', a: 'Start with G1. Switch to ZGC when measured GC pauses break a latency target and you can spare CPU and memory, then compare p99 under load.' },
    { q: 'What is the region size in G1?', a: 'A power of two between 1 MB and a larger maximum, chosen from the heap size; it can be set with G1HeapRegionSize.' },
    { q: 'What is Shenandoah?', a: 'Another concurrent low-pause collector in OpenJDK, similar in goal to ZGC, with a different design.' },
    { q: 'Why is a GC log better than heap graphs from metrics?', a: 'It records each collection\'s type, cause, before and after sizes and pause, so you can match pauses to slow requests exactly.' },
  ],
  quiz: [
    {
      q: 'What is G1\'s default pause-time goal?',
      options: ['10 ms', '200 ms', '1 second', 'None'],
      answer: 1,
      explain: 'MaxGCPauseMillis defaults to 200. It is a target, not a guarantee.',
    },
    {
      q: 'Which objects does G1 treat as humongous?',
      options: ['Arrays only', 'Objects in the old generation', 'Objects older than the tenuring threshold', 'Objects at least half a region in size'],
      answer: 3,
      explain: 'They are allocated in contiguous regions directly in the old generation.',
    },
    {
      q: 'How does ZGC keep pauses so short?',
      options: ['It marks and relocates objects concurrently, fixing references with load barriers', 'It never collects the old generation', 'It uses a tiny heap', 'It disables compaction'],
      answer: 0,
      explain: 'Almost all work runs alongside the application.',
    },
    {
      q: 'After moving to ZGC with a tight heap, some requests take seconds during spikes. What is happening?',
      options: ['Full GCs', 'Humongous allocations', 'Allocation stalls: threads wait because the GC cannot keep up', 'JIT deoptimisation'],
      answer: 2,
      explain: 'Give ZGC headroom and CPU, or reduce allocation.',
    },
    {
      q: 'A 1 CPU, 1 GiB pod logs no G1 activity. Why?',
      options: ['G1 is disabled in containers', 'Ergonomics chose Serial GC because the machine is not server class', 'ZGC is the default now', 'GC logging is broken'],
      answer: 1,
      explain: 'Check and set the collector explicitly for small pods.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
