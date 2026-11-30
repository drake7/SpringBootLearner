// Java core: pass-by-value. The demo follows arguments into methods: a primitive, a reference whose
// object is changed, a reassigned parameter, a swap that cannot work, a boxed Integer, and a
// mutable argument changed by a Spring service.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const MEMORY = { id: 'memory', lane: 'side', label: 'Stack and heap', sub: 'variables vs objects' };

const SCENARIOS = [
  {
    id: 'primitive', label: 'A primitive argument',
    intro: 'int stock = 10; reserve(stock); where reserve(int qty) does qty = qty - 1.',
    nodes: [
      { id: 'call', label: 'reserve(stock)', sub: 'value 10 copied' },
      { id: 'param', label: 'qty = 10', sub: 'its own variable' },
      { id: 'change', label: 'qty becomes 9' },
      { id: 'after', label: 'stock is still 10' },
      MEMORY,
    ],
    steps: [
      { node: 'call', text: 'Java copies the value of the argument into the parameter. For an int, that value is the number itself.' },
      { node: 'param', text: 'qty is a separate local variable in reserve\'s stack frame.' },
      { node: 'change', text: 'Changing qty changes only that copy.' },
      { node: 'memory', text: 'The caller\'s stock variable is in a different frame and is never touched.', kind: 'tx' },
      { node: 'after', text: 'After the call, stock is still 10. To change it, return the new value and assign it.', kind: 'ok' },
    ],
    outcome: { text: 'Caller\'s int unchanged', ok: true, facts: [['Copied', 'the number'], ['To change it', 'return a value']] },
    code: `int reserve(int qty) { return qty - 1; }

stock = reserve(stock);   // assign the result`,
  },
  {
    id: 'mutate', label: 'Changing the object',
    intro: 'List<String> tags = new ArrayList<>(List.of("a")); addTag(tags); where addTag does list.add("b").',
    nodes: [
      { id: 'call', label: 'addTag(tags)', sub: 'reference copied' },
      { id: 'two', label: 'two variables, one list' },
      { id: 'add', label: 'list.add("b")', sub: 'through the copy' },
      { id: 'after', label: 'tags is [a, b]' },
      MEMORY,
    ],
    steps: [
      { node: 'call', text: 'The value of a reference variable is the reference: something like an address of the object. That value is copied.' },
      { node: 'two', text: 'tags in the caller and list in the method now hold the same reference.' },
      { node: 'memory', text: 'There is still only one ArrayList on the heap.' },
      { node: 'add', text: 'Calling a method through either reference changes that one object.', kind: 'warn' },
      { node: 'after', text: 'The caller sees [a, b]. This is why people mistakenly say objects are passed by reference.', kind: 'tx' },
    ],
    outcome: { text: 'Shared object changed', ok: true, facts: [['Copied', 'the reference'], ['Shared', 'the object']] },
    code: `void addTag(List<String> list) { list.add("b"); }

addTag(tags);   // tags is now [a, b]`,
  },
  {
    id: 'reassign', label: 'Reassigning the parameter',
    intro: 'The method does list = new ArrayList<>(); list.add("c"); expecting the caller to get the new list.',
    nodes: [
      { id: 'call', label: 'edit(tags)', sub: 'reference copied' },
      { id: 'assign', label: 'list = new ArrayList<>()', sub: 'only the copy changes' },
      { id: 'add', label: 'list.add("c")', sub: 'goes to the new list' },
      { id: 'after', label: 'caller\'s tags unchanged' },
      MEMORY,
    ],
    steps: [
      { node: 'call', text: 'list starts with a copy of the caller\'s reference.' },
      { node: 'assign', text: 'Assigning to list overwrites the method\'s copy. The caller\'s variable still points to the original list.', kind: 'warn' },
      { node: 'memory', text: 'There are now two lists on the heap: the caller\'s and the new one only the method can see.' },
      { node: 'add', text: 'Adding "c" changes the new list, which is thrown away when the method returns.', kind: 'bad' },
      { node: 'after', text: 'With true pass-by-reference the caller would see the new list. In Java it never does.', kind: 'tx' },
    ],
    outcome: { text: 'Reassignment invisible to caller', ok: false, facts: [['Proves', 'Java is pass-by-value'], ['Fix', 'return the new object']] },
    code: `void edit(List<String> list) {
    list.add("b");               // caller sees this
    list = new ArrayList<>();    // caller does not see this
    list.add("c");               // or this
}`,
  },
  {
    id: 'swap', label: 'The swap test',
    intro: 'A classic interview question: can you write swap(Point a, Point b) that swaps the caller\'s variables?',
    nodes: [
      { id: 'call', label: 'swap(p, q)', sub: 'two references copied' },
      { id: 'inside', label: 'tmp = a; a = b; b = tmp', sub: 'copies swapped' },
      { id: 'after', label: 'p and q unchanged' },
      { id: 'works', label: 'swap contents instead', sub: 'or return a pair' },
      MEMORY,
    ],
    steps: [
      { node: 'call', text: 'a and b receive copies of the references held by p and q.' },
      { node: 'inside', text: 'Swapping a and b swaps the method\'s copies.' },
      { node: 'memory', text: 'p and q in the caller\'s frame still hold their original references.', kind: 'warn' },
      { node: 'after', text: 'After the call nothing has changed for the caller. In a pass-by-reference language, the swap would work.', kind: 'bad' },
      { node: 'works', text: 'You can swap what is inside a shared object, such as two elements of an array, because the array itself is shared.', kind: 'ok' },
    ],
    outcome: { text: 'Variables cannot be swapped', ok: false, facts: [['Works', 'swapping array elements'], ['Fails', 'swapping parameters']] },
    code: `static void swap(int[] a) { int t = a[0]; a[0] = a[1]; a[1] = t; }   // works on the shared array

int[] pair = {1, 2};
swap(pair);              // [2, 1]`,
  },
  {
    id: 'boxed', label: 'Integer and other immutables',
    intro: 'A counter is passed as Integer to inc(Integer i), which does i++. The developer expects the caller\'s count to go up.',
    nodes: [
      { id: 'call', label: 'inc(count)', sub: 'reference to Integer 5' },
      { id: 'unbox', label: 'i++ means i = i + 1', sub: 'unbox, add, box' },
      { id: 'newobj', label: 'i points to Integer 6', sub: 'new object' },
      { id: 'after', label: 'count is still 5' },
      MEMORY,
    ],
    steps: [
      { node: 'call', text: 'i receives a copy of the reference to an Integer object holding 5.' },
      { node: 'unbox', text: 'Integer is immutable. i++ unboxes to 5, adds 1, and boxes 6 into a different Integer.' },
      { node: 'newobj', text: 'i is reassigned to the new object, which is just like reassigning any parameter.', kind: 'warn' },
      { node: 'memory', text: 'The caller\'s count still points to the Integer 5.', kind: 'bad' },
      { node: 'after', text: 'Immutable objects such as String, Integer and records cannot be changed through a parameter at all. Return the new value.', kind: 'tx' },
    ],
    outcome: { text: 'Boxed value unchanged', ok: false, facts: [['Integer', 'immutable'], ['Use', 'return value or AtomicInteger']] },
    code: `static void inc(Integer i) { i++; }   // has no effect for the caller

AtomicInteger counter = new AtomicInteger();
static void inc(AtomicInteger c) { c.incrementAndGet(); }   // shared mutable object`,
  },
  {
    id: 'service', label: 'A service changes your object',
    intro: 'A controller passes the request DTO to pricing.apply(order), which sets order.setTotal(...) and also clears order.getCoupons() after using them. The controller then logs the coupons.',
    nodes: [
      { id: 'pass', label: 'pricing.apply(order)', sub: 'shared reference' },
      { id: 'side', label: 'coupons cleared inside', sub: 'side effect' },
      { id: 'log', label: 'controller logs coupons', sub: 'empty list' },
      { id: 'fix', label: 'return a result', sub: 'keep inputs unchanged' },
      MEMORY,
    ],
    steps: [
      { node: 'pass', text: 'The service gets a copy of the reference, so it can change the controller\'s object.' },
      { node: 'side', text: 'It clears the coupon list as a "cleanup" step.', kind: 'warn' },
      { node: 'memory', text: 'There is only one DTO and one list, shared by both.' },
      { node: 'log', text: 'The controller\'s audit log shows no coupons, and nobody knows why.', kind: 'bad' },
      { node: 'fix', text: 'Prefer methods that return a new result (a record) and leave their arguments alone. Immutable inputs make this automatic.', kind: 'ok' },
    ],
    outcome: { text: 'Hidden side effect on the caller', ok: false, facts: [['Risk', 'methods mutating arguments'], ['Prefer', 'immutable inputs, returned results']] },
    code: `record PricedOrder(Order order, Money total, List<Coupon> applied) {}

PricedOrder apply(Order order) { ... }   // does not modify order`,
  },
];

export const lesson = {
  prefix: 'pv',
  description: 'Is Java pass-by-value or pass-by-reference? Explained with primitives, references to mutable objects, reassigned parameters, the swap test, immutable Integer and String arguments, and side effects on shared objects in services.',
  versions: ['Java 25'],
  basics: {
    what: [
      'Java is always pass-by-value. When you call a method, the value of each argument is copied into the parameter.',
      'For primitives the value is the number or boolean itself. For objects the value is a reference to the object, so the reference is copied, not the object.',
    ],
    how: [
      'Changing a primitive parameter never affects the caller.',
      'Calling methods on an object through a parameter changes the same object the caller sees, because both references point to it.',
      'Assigning a new object to a parameter only changes the method\'s copy of the reference. The caller\'s variable is unaffected.',
      'Immutable objects such as String, Integer and most records cannot be changed through a parameter at all.',
      'To give a new value back, return it. Avoid methods that silently change their arguments.',
    ],
    terms: [
      ['Pass-by-value', 'The callee gets a copy of the argument\'s value.'],
      ['Pass-by-reference', 'The callee gets an alias to the caller\'s variable (Java does not have this).'],
      ['Reference', 'A value that points to an object on the heap.'],
      ['Stack frame', 'The storage for a method call\'s parameters and local variables.'],
      ['Side effect', 'A change a method makes outside its own local variables.'],
      ['Aliasing', 'Two references pointing to the same object.'],
    ],
    example: {
      title: 'Smallest example',
      code: `static void touch(StringBuilder sb) {
    sb.append("!");                  // changes the shared object
    sb = new StringBuilder("new");   // changes only the local copy
}

StringBuilder s = new StringBuilder("hi");
touch(s);
System.out.println(s);               // hi!`,
    },
    readMore: [
      { title: 'Passing information to a method', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/arguments.html', note: 'The Java Tutorials: primitive and reference arguments' },
      { title: 'JLS 15.12.4 Run-time evaluation of method invocation', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12.4', note: 'Java Language Specification: how arguments are evaluated and passed' },
    ],
  },
  sayIt: 'Java is strictly pass-by-value. For primitives the number is copied; for objects the reference is copied, so the method and the caller point at the same object. That means a method can change the object, for example add to a list, and the caller sees it, but if the method assigns a new object to its parameter, the caller never sees that, which is the proof that it is not pass-by-reference; a swap method on two parameters cannot work. Immutable arguments like String or Integer cannot be changed at all, so i++ on an Integer parameter has no effect outside. In my own code I avoid mutating arguments and return new results instead, because hidden side effects are hard to track.',
  demoTitle: 'Follow the argument',
  demoIntro: 'Pick a scenario and step through what is copied into the method and what the caller sees afterwards.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Pass-by-value scenarios'),
  code: [
    {
      label: 'Return, do not mutate',
      note: 'Make the data flow visible.',
      bad: { title: 'Hidden change to the argument', code: `void normalise(Customer c) {
    c.setEmail(c.getEmail().toLowerCase(Locale.ROOT));
    c.getTags().removeIf(String::isBlank);
}` },
      good: { title: 'New value returned', code: `Customer normalised(Customer c) {
    return new Customer(c.name(),
                        c.email().toLowerCase(Locale.ROOT),
                        c.tags().stream().filter(t -> !t.isBlank()).toList());
}` },
    },
    {
      label: 'Out values',
      note: 'When a method needs to report more than one thing.',
      code: `// return a record instead of "out parameters"
record ParseResult(List<Row> rows, List<String> errors) {}

ParseResult parse(Path file) { ... }

var result = parse(file);
result.rows();
result.errors();`,
    },
    {
      label: 'Lambdas',
      note: 'Captured locals must be effectively final; that is also about copies.',
      code: `int total = 0;
orders.forEach(o -> total += o.qty());          // does not compile

int total = orders.stream().mapToInt(Order::qty).sum();   // compute instead

// a lambda captures a copy of the value, so Java forbids changing the original`,
    },
  ],
  misconceptions: [
    { wrong: 'Java passes objects by reference.', right: 'It passes references by value. The object is shared, but the caller\'s variable cannot be rebound by the method.' },
    { wrong: 'A method cannot change an object it receives.', right: 'It can, if the object is mutable, because both sides hold references to the same object.' },
    { wrong: 'final on a parameter makes the argument immutable.', right: 'It only stops the method from reassigning its own parameter. The object can still be changed.' },
    { wrong: 'i++ on an Integer parameter updates the caller\'s Integer.', right: 'Integer is immutable; i++ creates a new Integer and assigns it to the local parameter.' },
    { wrong: 'Arrays are passed by reference.', right: 'Arrays are objects, so the reference is copied. Changing elements is visible; assigning a new array is not.' },
  ],
  followUps: [
    { q: 'Why do lambdas require captured variables to be effectively final?', a: 'The lambda gets a copy of the value. If the variable could change afterwards, the copy and the variable would silently differ, so Java forbids it.' },
    { q: 'How does this relate to defensive copies?', a: 'Because callers share the objects they pass in, a class that stores a mutable argument should copy it, or the caller can change the class\'s state later.' },
    { q: 'Is a Spring bean passed by reference to the classes that inject it?', a: 'Every injection point gets a copy of the reference to the same singleton (or its proxy), so all of them share one instance and its state.' },
    { q: 'Does String s = "a"; change(s) ever change s?', a: 'No. Strings are immutable, and reassigning the parameter only changes the method\'s copy.' },
    { q: 'What is the cost of passing a large object?', a: 'Only the reference is copied, a few bytes, no matter how big the object is.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `static void change(StringBuilder sb) {
    sb.append("!");
    sb = new StringBuilder("new");
    sb.append("?");
}

StringBuilder sb = new StringBuilder("hi");
change(sb);
System.out.println(sb);`,
      options: ['hi', 'new?', 'hi!', 'hi!new?'],
      answer: 2,
      explain: 'The append before reassignment changes the shared builder. After reassignment, the method works on a new one.',
    },
    {
      q: 'What is printed?',
      code: `static void inc(Integer i) { i++; }

Integer n = 5;
inc(n);
System.out.println(n);`,
      options: ['5', '6', 'null', 'It does not compile'],
      answer: 0,
      explain: 'i++ creates a new Integer and assigns it to the local parameter. n still refers to 5.',
    },
    {
      q: 'What is printed?',
      code: `static void edit(List<String> l) {
    l.add("b");
    l = new ArrayList<>();
    l.add("c");
}

List<String> list = new ArrayList<>(List.of("a"));
edit(list);
System.out.println(list);`,
      options: ['[a]', '[c]', '[a, b, c]', '[a, b]'],
      answer: 3,
      explain: '"b" is added to the shared list. "c" goes to the new list that only the method can see.',
    },
  ],
  quiz: [
    {
      q: 'What does Java copy when you pass an object to a method?',
      options: ['The whole object', 'The reference to the object', 'Nothing; it passes an alias to the variable', 'The object\'s fields'],
      answer: 1,
      explain: 'The reference value is copied. The object itself is shared.',
    },
    {
      q: 'Why can\'t you write a method that swaps two of the caller\'s variables?',
      options: ['Java has no temporary variables', 'Objects are immutable', 'Methods cannot have two parameters of the same type', 'The method only has copies of the references'],
      answer: 3,
      explain: 'Swapping the copies does not affect the caller\'s variables.',
    },
    {
      q: 'A method receives an ArrayList and calls clear() on it. What does the caller see?',
      options: ['An empty list', 'The original elements', 'A NullPointerException', 'A copy of the list'],
      answer: 0,
      explain: 'Both references point to the same list, which is now empty.',
    },
    {
      q: 'What does final on a parameter guarantee?',
      options: ['The object cannot change', 'The caller\'s variable cannot change', 'The parameter cannot be reassigned inside the method', 'The argument is copied deeply'],
      answer: 2,
      explain: 'It only applies to the local parameter variable.',
    },
    {
      q: 'Which is the clearest way for a method to give back a changed value?',
      options: ['Modify a static field', 'Return the new value', 'Change a parameter of type Integer', 'Throw an exception carrying it'],
      answer: 1,
      explain: 'Returning makes the data flow explicit and works for immutable types.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
