// Java core: generics and type erasure. The demo follows generic types from compile time to run time:
// erasure, raw types and heap pollution, PECS wildcards, invariance versus covariant arrays, why
// new T() is impossible, and type tokens such as ParameterizedTypeReference.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const COMPILER = { id: 'compiler', lane: 'side', label: 'Compiler vs runtime', sub: 'types checked, then erased' };

const SCENARIOS = [
  {
    id: 'erasure', label: 'Type erasure',
    intro: 'The code creates a List<String> and a List<Integer> and compares their getClass() at run time.',
    nodes: [
      { id: 'source', label: 'List<String>, List<Integer>', sub: 'in source' },
      { id: 'check', label: 'compiler checks types', sub: 'inserts casts' },
      { id: 'erase', label: 'both become List', sub: 'in bytecode' },
      { id: 'same', label: 'getClass() equal', sub: 'ArrayList.class' },
      COMPILER,
    ],
    steps: [
      { node: 'source', text: 'Type arguments document and enforce what each list may contain.' },
      { node: 'check', text: 'The compiler rejects list.add(42) on a List<String>, and inserts casts where values are read.', kind: 'ok' },
      { node: 'compiler', text: 'Then it erases type arguments: List<String> becomes plain List, and T becomes its bound, usually Object.', kind: 'tx' },
      { node: 'erase', text: 'At run time there is one ArrayList class with no memory of its element type.' },
      { node: 'same', text: 'So both getClass() calls return ArrayList.class, and instanceof List<String> is not allowed.', kind: 'warn' },
    ],
    outcome: { text: 'Generic types vanish at run time', ok: true, facts: [['Checked', 'at compile time'], ['At run time', 'raw classes only']] },
    code: `List<String> a = new ArrayList<>();
List<Integer> b = new ArrayList<>();
a.getClass() == b.getClass();      // true
// if (a instanceof List<String>)  // compile error: cannot check at run time`,
  },
  {
    id: 'raw', label: 'Raw types and heap pollution',
    intro: 'Legacy code takes a raw List and adds an Integer. The caller passed its List<String>.',
    nodes: [
      { id: 'raw', label: 'void legacy(List list)', sub: 'raw type' },
      { id: 'add', label: 'list.add(42)', sub: 'unchecked warning' },
      { id: 'polluted', label: 'List<String> holds 42' },
      { id: 'boom', label: 'ClassCastException', sub: 'far away, on read' },
      COMPILER,
    ],
    steps: [
      { node: 'raw', text: 'A raw type turns off generic checks for that variable.' },
      { node: 'add', text: 'Adding an Integer compiles with only an "unchecked" warning.', kind: 'warn' },
      { node: 'compiler', text: 'At run time nothing checks the element type, because it was erased.' },
      { node: 'polluted', text: 'The caller\'s List<String> now contains an Integer. This is called heap pollution.', kind: 'bad' },
      { node: 'boom', text: 'The failure appears only when someone reads it as a String, in unrelated code. Never use raw types; treat unchecked warnings as errors.', kind: 'bad' },
    ],
    outcome: { text: 'ClassCastException far from the bug', ok: false, facts: [['Cause', 'raw type'], ['Detect', 'unchecked warnings, Collections.checkedList']] },
    code: `List<String> names = new ArrayList<>();
legacy(names);                 // adds 42 through a raw List
String first = names.get(0);   // ClassCastException here`,
  },
  {
    id: 'pecs', label: 'extends and super',
    intro: 'A utility copies items: copy(dst, src). It should copy a List<Integer> into a List<Number> and also into a List<Object>.',
    nodes: [
      { id: 'exact', label: 'copy(List<T>, List<T>)', sub: 'too strict' },
      { id: 'producer', label: 'src: ? extends T', sub: 'we read from it' },
      { id: 'consumer', label: 'dst: ? super T', sub: 'we write to it' },
      { id: 'works', label: 'Integer → Number works' },
      COMPILER,
    ],
    steps: [
      { node: 'exact', text: 'With exact types, List<Integer> and List<Number> are unrelated, so the call does not compile.', kind: 'warn' },
      { node: 'producer', text: 'The source produces T values. ? extends T lets it be a list of any subtype of T; you can read T, but cannot add.' },
      { node: 'consumer', text: 'The destination consumes T values. ? super T lets it be a list of T or any supertype; you can add T.' },
      { node: 'compiler', text: 'Producer extends, consumer super: "PECS". The compiler infers T = Integer here.', kind: 'tx' },
      { node: 'works', text: 'Now copy(numbers, integers) and copy(objects, integers) both compile, safely.', kind: 'ok' },
    ],
    outcome: { text: 'Flexible and type safe', ok: true, facts: [['Read from', '? extends T'], ['Write to', '? super T']] },
    code: `static <T> void copy(List<? super T> dst, List<? extends T> src) {
    for (T item : src) dst.add(item);
}`,
  },
  {
    id: 'invariance', label: 'Lists versus arrays',
    intro: 'Someone tries List<Number> nums = integers; and, separately, Number[] arr = new Integer[2]; arr[0] = 1.5;',
    nodes: [
      { id: 'list', label: 'List<Number> = List<Integer>', sub: 'compile error' },
      { id: 'array', label: 'Number[] = Integer[]', sub: 'compiles' },
      { id: 'store', label: 'arr[0] = 1.5', sub: 'ArrayStoreException' },
      { id: 'why', label: 'generics are invariant', sub: 'arrays are covariant' },
      COMPILER,
    ],
    steps: [
      { node: 'list', text: 'If a List<Integer> could be used as a List<Number>, you could add a Double to it. So the compiler forbids it.', kind: 'ok' },
      { node: 'array', text: 'Arrays are covariant: an Integer[] is a Number[]. This compiles.', kind: 'warn' },
      { node: 'compiler', text: 'Arrays keep their element type at run time, so the JVM checks every store.' },
      { node: 'store', text: 'Storing a Double into what is really an Integer[] fails with ArrayStoreException at run time.', kind: 'bad' },
      { node: 'why', text: 'Generics catch the same mistake at compile time. Prefer lists, and use wildcards when you need flexibility.', kind: 'tx' },
    ],
    outcome: { text: 'Arrays fail at run time, generics at compile time', ok: true, facts: [['Generics', 'invariant'], ['Arrays', 'covariant, checked at run time']] },
    code: `List<? extends Number> view = integers;   // read-only view of numbers: allowed
Number n = view.get(0);
// view.add(1.5);                           // compile error`,
  },
  {
    id: 'newt', label: 'new T() is impossible',
    intro: 'A generic repository wants to create instances: T entity = new T(); and to log T.class.',
    nodes: [
      { id: 'try', label: 'new T()', sub: 'compile error' },
      { id: 'erased', label: 'T is erased', sub: 'no class at run time' },
      { id: 'token', label: 'pass Class<T>', sub: 'or Supplier<T>' },
      { id: 'works', label: 'factory works' },
      COMPILER,
    ],
    steps: [
      { node: 'try', text: 'The compiler rejects new T(), T.class and new T[10].', kind: 'warn' },
      { node: 'compiler', text: 'After erasure there is no T at run time to instantiate.' },
      { node: 'erased', text: 'The generic code has no idea whether T was Order or Customer.' },
      { node: 'token', text: 'Pass the information explicitly: a Class<T> (a type token) or, better, a Supplier<T> like Order::new.', kind: 'ok' },
      { node: 'works', text: 'This is why APIs such as EntityManager.find(Order.class, id) take a Class argument.', kind: 'tx' },
    ],
    outcome: { text: 'Pass the type in explicitly', ok: true, facts: [['Not allowed', 'new T(), T.class'], ['Use', 'Class<T> or Supplier<T>']] },
    code: `class Pool<T> {
    private final Supplier<T> factory;
    Pool(Supplier<T> factory) { this.factory = factory; }
    T create() { return factory.get(); }
}

new Pool<>(StringBuilder::new);`,
  },
  {
    id: 'typetoken', label: 'Generic responses in Spring',
    intro: 'A RestClient call should return List<OrderDto>. body(List.class) gives a list of LinkedHashMap instead.',
    nodes: [
      { id: 'raw', label: 'body(List.class)', sub: 'element type unknown' },
      { id: 'maps', label: 'List<LinkedHashMap>', sub: 'Jackson default' },
      { id: 'token', label: 'ParameterizedTypeReference', sub: 'anonymous subclass' },
      { id: 'typed', label: 'List<OrderDto>' },
      COMPILER,
    ],
    steps: [
      { node: 'raw', text: 'List.class cannot say what is inside the list.' },
      { node: 'maps', text: 'Jackson does not know the element type, so it builds maps. A cast to OrderDto fails later.', kind: 'bad' },
      { node: 'compiler', text: 'Erasure removes type arguments from objects, but a class\'s declared supertype keeps them in its signature.' },
      { node: 'token', text: 'new ParameterizedTypeReference<List<OrderDto>>() {} creates an anonymous subclass whose supertype records List<OrderDto>.', kind: 'ok' },
      { node: 'typed', text: 'Spring reads that generic supertype by reflection and Jackson builds OrderDto objects.', kind: 'ok' },
    ],
    outcome: { text: 'Type kept through a subclass', ok: true, facts: [['Trick', 'super type token'], ['Spring', 'ParameterizedTypeReference']] },
    code: `List<OrderDto> orders = restClient.get().uri("/orders")
    .retrieve()
    .body(new ParameterizedTypeReference<List<OrderDto>>() {});`,
  },
];

export const lesson = {
  prefix: 'gn',
  description: 'Java generics and type erasure explained: compile-time checks, erasure to raw classes, raw types and heap pollution, PECS with ? extends and ? super, invariance versus covariant arrays, why new T() is impossible, and super type tokens like ParameterizedTypeReference.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Generics let classes and methods work with many types while keeping type safety, such as List<String> or Optional<Order>.',
      'They are a compile-time feature. The compiler checks the types, then erases them, so at run time a List<String> is just a List.',
    ],
    how: [
      'Type parameters like <T> are declared on classes, interfaces or methods. The compiler infers them in most calls.',
      'Bounds restrict them: <T extends Comparable<T>> means T must be comparable.',
      'Generic types are invariant: List<Integer> is not a List<Number>. Wildcards add flexibility: ? extends T for reading (producer), ? super T for writing (consumer).',
      'Because of erasure you cannot write new T(), T.class, or instanceof List<String>. Pass a Class<T> or Supplier<T> instead.',
      'Raw types switch off the checks and can pollute collections, so avoid them and take unchecked warnings seriously.',
    ],
    terms: [
      ['Type parameter', 'A placeholder like T in class Box<T>.'],
      ['Type argument', 'The actual type, like String in Box<String>.'],
      ['Erasure', 'Removing type arguments when compiling to bytecode.'],
      ['Wildcard', '? , ? extends T or ? super T in a type.'],
      ['PECS', 'Producer extends, consumer super.'],
      ['Raw type', 'Using a generic type without arguments, like List.'],
    ],
    example: {
      title: 'Smallest example',
      code: `static <T extends Comparable<? super T>> T max(Collection<? extends T> items) {
    T best = null;
    for (T item : items)
        if (best == null || item.compareTo(best) > 0) best = item;
    return best;
}

Integer top = max(List.of(3, 9, 4));   // T inferred as Integer`,
    },
    readMore: [
      { title: 'Generics', url: 'https://docs.oracle.com/javase/tutorial/java/generics/index.html', note: 'The Java Tutorials: generics, wildcards and erasure' },
      { title: 'JLS 4.6 Type erasure', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html#jls-4.6', note: 'Java Language Specification: what erasure does' },
      { title: 'REST clients', url: 'https://docs.spring.io/spring-framework/reference/integration/rest-clients.html', note: 'Spring Framework reference: ParameterizedTypeReference with RestClient' },
    ],
  },
  sayIt: 'Generics give compile-time type safety: the compiler checks that a List<String> only gets strings and inserts the casts. Then it erases the type arguments, so at run time there is only a raw List; that is why new T(), T.class and instanceof List<String> are impossible, and why APIs ask for a Class<T> or a Supplier. Generic types are invariant, so List<Integer> is not a List<Number>, unlike arrays, which are covariant and fail at run time with ArrayStoreException. For flexible APIs I use PECS: ? extends T for sources I read from, ? super T for destinations I write to. I avoid raw types because they cause heap pollution and ClassCastExceptions far from the bug, and for generic responses in Spring I use ParameterizedTypeReference, which keeps the type in an anonymous subclass\'s signature.',
  demoTitle: 'Follow the type',
  demoIntro: 'Pick a scenario and step through what the compiler checks, what is erased, and what happens at run time.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Generics scenarios'),
  code: [
    {
      label: 'API design',
      note: 'Wildcards make methods accept more callers.',
      bad: { title: 'Too strict', code: `double total(List<Number> items) { ... }

total(List.of(1, 2, 3));      // compile error: List<Integer> is not List<Number>` },
      good: { title: 'Producer extends', code: `double total(Collection<? extends Number> items) {
    return items.stream().mapToDouble(Number::doubleValue).sum();
}

total(List.of(1, 2, 3));      // fine` },
    },
    {
      label: 'Bounded types',
      note: 'Require capabilities from T.',
      code: `record Range<T extends Comparable<? super T>>(T from, T to) {
    Range {
        if (from.compareTo(to) > 0) throw new IllegalArgumentException("from > to");
    }
    boolean contains(T value) {
        return value.compareTo(from) >= 0 && value.compareTo(to) <= 0;
    }
}

new Range<>(LocalDate.of(2026, 1, 1), LocalDate.of(2026, 12, 31));`,
    },
    {
      label: 'Erasure checklist',
      lang: 'text',
      code: `Not allowed                  Use instead
new T()                      Supplier<T> factory
T.class                      Class<T> parameter
new T[n]                     List<T>, or Array.newInstance(type, n)
instanceof List<String>      instanceof List<?>, then check elements
overloads differing only     different method names
  by type argument
static T field               static fields cannot use the class's T`,
    },
  ],
  misconceptions: [
    { wrong: 'List<Integer> is a subtype of List<Number>.', right: 'Generics are invariant. Use List<? extends Number> to accept both.' },
    { wrong: 'Generic type information is available at run time.', right: 'It is erased from objects. It survives only in declarations (fields, method signatures, superclasses) readable by reflection.' },
    { wrong: 'Raw types are fine for old code.', right: 'They disable checks and allow heap pollution. Use List<?> if you do not care about the element type.' },
    { wrong: 'You can add elements to a List<? extends Number>.', right: 'No, except null. The compiler does not know which subtype the list really holds.' },
    { wrong: 'Generics slow code down because of boxing and casts.', right: 'Casts are cheap, and erasure means no extra classes. Boxing of primitives is the real cost, which is why IntStream and similar exist.' },
  ],
  followUps: [
    { q: 'What is a bridge method?', a: 'A synthetic method the compiler generates when a generic method is overridden with a specific type, so that calls through the erased signature still reach the override.' },
    { q: 'Why can\'t you overload m(List<String>) and m(List<Integer>)?', a: 'After erasure both have the signature m(List), which would clash.' },
    { q: 'What is the difference between List<?> and List<Object>?', a: 'List<Object> accepts any object to add but only a List<Object> can be passed. List<?> accepts a list of any type but you cannot add to it.' },
    { q: 'What does @SafeVarargs mean?', a: 'It promises that a generic varargs method does not store or expose the generic array unsafely, suppressing heap pollution warnings at call sites.' },
    { q: 'How does Spring resolve generic types for injection?', a: 'It reads generic information from declarations with ResolvableType, so you can inject Repository<Order> and get the matching bean.' },
  ],
  quiz: [
    {
      q: 'What does List<String>.getClass() return at run time?',
      options: ['List<String>.class', 'The same class as for List<Integer>, e.g. ArrayList.class', 'String.class', 'A synthetic subclass'],
      answer: 1,
      explain: 'Type arguments are erased; all ArrayList instances share one class.',
    },
    {
      q: 'Which parameter type lets a method read Numbers from a List<Integer> or a List<Double>?',
      options: ['List<Number>', 'List<? super Number>', 'List<Object>', 'List<? extends Number>'],
      answer: 3,
      explain: 'The list produces values, so use extends.',
    },
    {
      q: 'Why does new T() not compile?',
      options: ['T is erased, so the type is unknown at run time', 'T might be abstract', 'Constructors cannot be generic', 'It requires reflection permissions'],
      answer: 0,
      explain: 'There is no T at run time to instantiate. Pass a Supplier<T> or Class<T>.',
    },
    {
      q: 'Number[] arr = new Integer[1]; arr[0] = 1.5; What happens?',
      options: ['Compile error', 'It works and stores 1.5', 'ArrayStoreException at run time', 'The value is rounded to 1'],
      answer: 2,
      explain: 'Arrays are covariant and check stores at run time.',
    },
    {
      q: 'Why does ParameterizedTypeReference need {} at the end?',
      options: ['It is a lambda', 'It creates an anonymous subclass whose generic supertype is kept in its signature', 'It disables erasure', 'It makes the object immutable'],
      answer: 1,
      explain: 'The subclass declaration preserves List<OrderDto>, which Spring reads by reflection.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
