// JVM: memory areas and the JIT. The demo follows one request's data through the JVM:
// eden allocation, promotion, the thread stack, metaspace, escape analysis and JIT warm-up.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const GC = { id: 'gc', lane: 'side', label: 'Garbage collector', sub: 'frees unreachable objects' };
const JIT = { id: 'jit', lane: 'side', label: 'JIT compiler', sub: 'C1 then C2' };

const SCENARIOS = [
  {
    id: 'alloc', label: 'A request allocates objects',
    intro: 'POST /payments parses JSON into a PaymentRequest, builds a few strings and returns a response. Most of these objects are dead within milliseconds.',
    nodes: [
      { id: 'tlab', label: 'TLAB in eden', sub: 'per-thread chunk' },
      { id: 'objs', label: 'request objects', sub: 'DTOs, strings, lists' },
      { id: 'done', label: 'request finished', sub: 'no references left' },
      { id: 'minor', label: 'young collection', sub: 'copies survivors only' },
      GC,
    ],
    steps: [
      { node: 'tlab', text: 'Each thread gets a private buffer in eden, so allocating is just moving a pointer, with no locking.' },
      { node: 'objs', text: 'The DTO, strings and lists for the request are created there.' },
      { node: 'done', text: 'After the response is written, nothing points at them any more.' },
      { node: 'gc', text: 'When eden fills, a young collection starts from the roots (stacks, statics) and finds what is still reachable.' },
      { node: 'minor', text: 'Only live objects are copied out. Dead ones cost nothing to free, so short-lived garbage is cheap.', kind: 'ok' },
    ],
    outcome: { text: 'Short-lived objects die young', ok: true, facts: [['Allocate', 'pointer bump in a TLAB'], ['Cost of a young GC', 'live objects, not garbage']] },
    code: `PaymentRequest req = mapper.readValue(body, PaymentRequest.class);   // eden
String ref = "PAY-" + req.id();                                       // eden
return new PaymentResponse(ref, "ACCEPTED");                          // eden`,
  },
  {
    id: 'promote', label: 'A cache entry gets promoted',
    intro: 'A currency-rate cache keeps entries for an hour. Each entry starts in eden like any other object.',
    nodes: [
      { id: 'eden', label: 'eden', sub: 'new entry' },
      { id: 'survivor', label: 'survivor space', sub: 'age counts up' },
      { id: 'old', label: 'old generation', sub: 'long-lived data' },
      { id: 'cost', label: 'collected rarely', sub: 'by mixed or full GC' },
      GC,
    ],
    steps: [
      { node: 'eden', text: 'The rate object is created in eden.' },
      { node: 'gc', text: 'It is still referenced from the cache at the next young collection.' },
      { node: 'survivor', text: 'It is copied to a survivor space, and its age goes up with each collection it survives.' },
      { node: 'old', text: 'Past the tenuring threshold it is promoted to the old generation.' },
      { node: 'cost', text: 'Old objects are not copied on every young GC. They are only reclaimed by the less frequent old-generation work.', kind: 'ok' },
    ],
    outcome: { text: 'Long-lived data moves to old gen', ok: true, facts: [['Rule', 'weak generational hypothesis'], ['Flag', '-XX:MaxTenuringThreshold']] },
    code: `// see ages and promotion in the GC log
-Xlog:gc*,gc+age=trace:file=gc.log`,
  },
  {
    id: 'stack', label: 'Recursion and the thread stack',
    intro: 'A rule engine walks a nested approval tree recursively. A badly configured tree loops back on itself.',
    nodes: [
      { id: 'frame', label: 'stack frame', sub: 'locals, return address' },
      { id: 'deep', label: 'thousands of frames', sub: 'tree loops' },
      { id: 'soe', label: 'StackOverflowError', sub: 'thread stack full' },
      { id: 'heap', label: 'objects on the heap', sub: 'frames hold references' },
      JIT,
    ],
    steps: [
      { node: 'frame', text: 'Each method call pushes a frame on the thread\'s own stack, holding primitives and references.' },
      { node: 'heap', text: 'The objects those references point to live on the shared heap, not on the stack.' },
      { node: 'deep', text: 'The cycle makes the recursion never end.' },
      { node: 'jit', text: 'Compiled frames can be smaller than interpreted ones, so the exact depth varies, but it is always finite.' },
      { node: 'soe', text: 'The stack (sized by -Xss, often 1 MB) runs out and the thread gets StackOverflowError.', kind: 'bad' },
    ],
    outcome: { text: 'Stack overflow from a cycle', ok: false, facts: [['Per thread', '-Xss'], ['Fix', 'detect cycles, iterate']] },
    code: `void walk(Node n, Set<Node> seen) {
    if (!seen.add(n)) throw new IllegalStateException("cycle at " + n.id());
    n.children().forEach(c -> walk(c, seen));
}`,
  },
  {
    id: 'metaspace', label: 'Where classes live',
    intro: 'At startup Spring Boot loads thousands of classes and creates proxies for @Transactional beans.',
    nodes: [
      { id: 'load', label: 'class loaded', sub: 'from the JAR' },
      { id: 'meta', label: 'metaspace', sub: 'native memory' },
      { id: 'proxy', label: 'generated proxies', sub: 'CGLIB / JDK' },
      { id: 'cap', label: 'MaxMetaspaceSize', sub: 'unlimited by default' },
      GC,
    ],
    steps: [
      { node: 'load', text: 'Each class\'s structure (methods, fields, bytecode) is read by a class loader.' },
      { node: 'meta', text: 'Its metadata is stored in metaspace, outside the Java heap.' },
      { node: 'proxy', text: 'Proxies generated at runtime are classes too, and also use metaspace.' },
      { node: 'gc', text: 'Metaspace is only freed when the class loader that loaded the classes becomes unreachable.' },
      { node: 'cap', text: 'With no cap it grows until the machine or container runs out. Set a limit so a leak fails clearly.' },
    ],
    outcome: { text: 'Class metadata lives off-heap', ok: true, facts: [['Area', 'metaspace (native)'], ['Freed when', 'its class loader dies']] },
    code: `-XX:MaxMetaspaceSize=256m
jcmd <pid> VM.metaspace`,
  },
  {
    id: 'escape', label: 'Objects that never reach the heap',
    intro: 'A hot method creates a small Money value just to add two amounts and returns a primitive.',
    nodes: [
      { id: 'code', label: 'new Money(a).plus(b)', sub: 'in a hot loop' },
      { id: 'analysis', label: 'escape analysis', sub: 'does it leave the method?' },
      { id: 'scalar', label: 'scalar replacement', sub: 'fields in registers' },
      { id: 'result', label: 'no allocation', sub: 'nothing for GC' },
      JIT,
    ],
    steps: [
      { node: 'code', text: 'The source code says new, so you might expect a heap allocation every time.' },
      { node: 'jit', text: 'After the method is hot, the C2 compiler analyses it.' },
      { node: 'analysis', text: 'The Money object is never stored or returned, so it does not escape.' },
      { node: 'scalar', text: 'The compiler keeps its fields in registers instead of creating the object.' },
      { node: 'result', text: 'No allocation happens at all. Measure before "optimising" small objects away by hand.', kind: 'ok' },
    ],
    outcome: { text: 'Allocation removed by the JIT', ok: true, facts: [['Needs', 'hot code, no escape'], ['Lesson', 'profile, do not guess']] },
    code: `long total(long a, long b) {
    return new Money(a).plus(new Money(b)).cents();   // often no heap allocation once compiled
}`,
  },
  {
    id: 'warmup', label: 'Slow first requests after deploy',
    intro: 'A new pod joins the load balancer and immediately takes full traffic. Its first requests are several times slower.',
    nodes: [
      { id: 'interp', label: 'interpreter', sub: 'bytecode one by one' },
      { id: 'c1', label: 'C1 compiled', sub: 'quick, with profiling' },
      { id: 'c2', label: 'C2 compiled', sub: 'optimised for the profile' },
      { id: 'slow', label: 'slow first minute', sub: 'p99 spike' },
      JIT,
    ],
    steps: [
      { node: 'interp', text: 'Methods start interpreted, which is much slower than machine code.' },
      { node: 'slow', text: 'Under full traffic straight away, cold code and cold caches show up as a latency spike.', kind: 'bad' },
      { node: 'jit', text: 'Tiered compilation counts calls and loop iterations to find hot methods.' },
      { node: 'c1', text: 'C1 compiles them quickly and keeps collecting a profile.' },
      { node: 'c2', text: 'C2 recompiles the hottest code using that profile. Warm-up traffic or a gradual ramp hides this from users.', kind: 'ok' },
    ],
    outcome: { text: 'Cold JIT slows the first requests', ok: false, facts: [['Tiers', 'interpreter, C1, C2'], ['Fix', 'warm up, ramp traffic']] },
    code: `# readiness only after a warm-up run, then slow-start in the load balancer
management.endpoint.health.probes.enabled=true`,
  },
];

export const lesson = {
  prefix: 'mz',
  description: 'JVM memory areas for Java 25: heap (eden, survivor, old generation), thread stacks, metaspace, code cache and direct memory, TLAB allocation, promotion, escape analysis, and JIT tiered compilation with C1 and C2.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'The JVM splits memory into areas: the heap for objects, one stack per thread for method calls, metaspace for class metadata, the code cache for compiled code, and other native memory such as direct buffers and GC structures.',
      'The JIT (just-in-time) compiler turns hot bytecode into machine code while the program runs.',
    ],
    how: [
      'New objects are allocated in eden, usually inside a thread-local allocation buffer (TLAB), which is very cheap.',
      'Most objects die young. Those that survive a few young collections move to survivor spaces and then to the old generation.',
      'Each thread has its own stack of frames. Frames hold primitives and references; the objects themselves are on the heap.',
      'Metaspace holds class metadata in native memory and is not limited unless you set MaxMetaspaceSize.',
      'Code starts interpreted. Tiered compilation compiles hot methods first with C1, then with the optimising C2, which can inline and remove allocations through escape analysis.',
    ],
    terms: [
      ['Eden', 'Where new objects are allocated.'],
      ['Survivor spaces', 'Hold young objects that survived a collection.'],
      ['Old generation', 'Holds long-lived objects.'],
      ['TLAB', 'A thread\'s private slice of eden.'],
      ['Metaspace', 'Native memory for class metadata.'],
      ['Escape analysis', 'JIT check whether an object leaves its method.'],
    ],
    example: {
      title: 'Seeing the areas',
      lang: 'text',
      code: `jcmd <pid> GC.heap_info                 # heap regions and usage
jcmd <pid> VM.metaspace                 # class metadata
jcmd <pid> VM.native_memory summary     # every area (start with -XX:NativeMemoryTracking=summary)
jcmd <pid> Compiler.codecache           # compiled code`,
    },
    readMore: [
      { title: 'Garbage Collection Tuning Guide', url: 'https://docs.oracle.com/en/java/javase/25/gctuning/', note: 'Oracle: generations, heap sizing, collectors' },
      { title: 'Native Memory Tracking', url: 'https://docs.oracle.com/en/java/javase/25/vm/native-memory-tracking.html', note: 'Oracle: measuring non-heap memory' },
      { title: 'The java command', url: 'https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html', note: 'Oracle: -Xss, -Xmx and memory options' },
    ],
  },
  sayIt: 'Objects live on the heap, which is split into a young generation (eden and survivor spaces) and an old generation. New objects are allocated in eden through thread-local buffers, which is almost free, and since most die young, young collections only pay for the survivors. Objects that keep surviving are promoted to the old generation. Each thread has its own stack holding frames with primitives and references, sized by -Xss, and deep recursion overflows it. Class metadata lives in metaspace in native memory, which is unbounded by default. The JIT starts with the interpreter, compiles hot methods with C1 and then C2, and C2 can inline and use escape analysis to avoid allocations entirely. That is also why a cold pod is slow for its first minute.',
  demoTitle: 'Follow the memory',
  demoIntro: 'Pick a scenario and step through where the data lives and what the GC or JIT does with it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'JVM memory scenarios'),
  code: [
    {
      label: 'Memory map',
      lang: 'text',
      code: `Java heap      eden | survivor | old         -Xmx, MaxRAMPercentage
Thread stacks  one per platform thread       -Xss
Metaspace      class metadata                -XX:MaxMetaspaceSize
Code cache     JIT output                    -XX:ReservedCodeCacheSize
Direct memory  NIO buffers (Netty, Kafka)    -XX:MaxDirectMemorySize
Other native   GC structures, symbols, ...   see NMT`,
    },
    {
      label: 'Stack vs heap',
      note: 'Locals are on the stack; the objects they point to are not.',
      code: `void pay(long amountCents) {          // amountCents: in the frame
    Payment p = new Payment(amountCents); // p (reference): in the frame
                                          // the Payment object: on the heap
}`,
    },
    {
      label: 'Container sizing',
      lang: 'text',
      code: `# heap as a share of the container limit, leaving room for native areas
JAVA_TOOL_OPTIONS=-XX:MaxRAMPercentage=75 -XX:MaxMetaspaceSize=256m`,
    },
  ],
  misconceptions: [
    { wrong: 'Objects created in a method live on the stack.', right: 'Objects are on the heap. Only primitives and references are in the frame, although the JIT may remove some allocations entirely.' },
    { wrong: 'Metaspace is part of the heap.', right: 'It is native memory. -Xmx does not limit it.' },
    { wrong: 'Creating many small objects is always expensive.', right: 'Allocation is a pointer bump and dead young objects cost nothing to collect. Long-lived or huge objects are what cost.' },
    { wrong: 'Process memory equals -Xmx.', right: 'Stacks, metaspace, code cache, direct buffers and GC data are added on top.' },
  ],
  followUps: [
    { q: 'What is a TLAB?', a: 'A thread-local allocation buffer: a piece of eden owned by one thread so it can allocate without synchronising with others.' },
    { q: 'What are compressed oops?', a: 'With heaps under about 32 GB, the JVM stores references in 32 bits instead of 64, saving memory and cache space.' },
    { q: 'Where do string literals live?', a: 'Interned strings are ordinary heap objects referenced from the string table; they moved out of PermGen long ago.' },
    { q: 'Why does a 1 MB stack per thread matter less with virtual threads?', a: 'Virtual thread stacks are stored as heap objects that grow and shrink as needed, so millions can exist.' },
  ],
  quiz: [
    {
      q: 'Where is a new PaymentRequest object normally allocated?',
      options: ['On the thread stack', 'In eden, usually in a TLAB', 'In metaspace', 'In the old generation'],
      answer: 1,
      explain: 'New objects start in eden. The JIT may remove some allocations, but they never go into metaspace.',
    },
    {
      q: 'What limits the size of metaspace by default?',
      options: ['-Xmx', '-Xss', 'The young generation size', 'Nothing unless MaxMetaspaceSize is set'],
      answer: 3,
      explain: 'Metaspace is native memory and unbounded by default.',
    },
    {
      q: 'Why are young collections usually fast?',
      options: ['They only copy live objects, and most young objects are already dead', 'They skip the roots', 'They run without stopping threads', 'They only scan metaspace'],
      answer: 0,
      explain: 'Their cost is proportional to survivors, not to garbage.',
    },
    {
      q: 'A deeply recursive method fails with StackOverflowError. Which setting controls the limit?',
      options: ['-Xmx', 'MaxMetaspaceSize', '-Xss (thread stack size)', 'MaxRAMPercentage'],
      answer: 2,
      explain: 'Each thread\'s stack size is set by -Xss. Fix the recursion first.',
    },
    {
      q: 'What can C2 do with an object that never escapes its method?',
      options: ['Store it in metaspace', 'Replace it with its fields in registers, so no heap allocation happens', 'Promote it to the old generation', 'Nothing'],
      answer: 1,
      explain: 'Escape analysis enables scalar replacement.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
