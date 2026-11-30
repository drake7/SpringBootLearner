// Modern Java: lambdas and functional interfaces. The demo follows what javac and the JVM actually do
// with a lambda: an invokedynamic call site, LambdaMetafactory, and the object you end up holding.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const NODES = [
  { id: 'src', label: 'Source', sub: 'the lambda expression' },
  { id: 'javac', label: 'javac', sub: 'body → private method' },
  { id: 'site', label: 'invokedynamic', sub: 'call site in the bytecode' },
  { id: 'obj', label: 'Function object', sub: 'what your variable holds' },
  { id: 'body', label: 'Lambda body', sub: 'runs on apply()' },
  { id: 'meta', lane: 'side', label: 'LambdaMetafactory', sub: 'builds a hidden class at first use' },
];

const SCENARIOS = [
  {
    id: 'plain', label: 'Non-capturing',
    intro: 'Function<String, Integer> len = s -> s.length(); runs inside a loop 1,000 times.',
    nodes: NODES,
    steps: [
      { node: 'src', text: 's -> s.length() uses only its parameter. It captures nothing.' },
      { node: 'javac', text: 'javac moves the body into a private static method, lambda$main$0(String), and emits an invokedynamic instruction where the lambda was.' },
      { node: 'site', text: 'First time the loop reaches the call site, the JVM runs its bootstrap method.' },
      { node: 'meta', text: 'LambdaMetafactory generates a hidden class that implements Function and calls lambda$main$0.', kind: 'tx' },
      { node: 'site', text: 'The call site is linked. Later iterations skip the bootstrap entirely.', kind: 'ok' },
      { node: 'obj', text: 'Nothing is captured, so OpenJDK returns the same instance every time. No allocation per iteration.', kind: 'ok' },
      { node: 'body', text: 'len.apply("hello") calls the hidden class, which calls lambda$main$0 and returns 5.', kind: 'ok' },
    ],
    outcome: { text: 'One instance, reused', ok: true, facts: [['Allocations per evaluation', '0 (OpenJDK)'], ['Guaranteed by the JLS?', 'no, allowed but not required', 'warn']] },
    code: `Function<String, Integer> len = s -> s.length();

// Roughly what javac generates:
private static Integer lambda$main$0(String s) {
  return s.length();
}
// ...and at the lambda's position:
// invokedynamic apply()Ljava/util/function/Function;
//   bootstrap: LambdaMetafactory.metafactory`,
  },
  {
    id: 'capture', label: 'Capturing',
    intro: 'The lambda uses a local variable: String prefix = user.name(); Function<String, String> tag = s -> prefix + s;',
    nodes: NODES,
    steps: [
      { node: 'src', text: 'The body reads prefix, a local variable of the enclosing method.' },
      { node: 'javac', text: 'javac checks that prefix is effectively final, then generates lambda$main$1(String prefix, String s): the captured value becomes an extra parameter.' },
      { node: 'site', text: 'The bootstrap runs once, on first use, as before.' },
      { node: 'meta', text: 'The hidden class gets a final field for prefix.', kind: 'tx' },
      { node: 'obj', text: 'Each evaluation allocates a new instance holding the current prefix value. In a hot loop that is one small allocation per iteration.', kind: 'warn' },
      { node: 'body', text: 'tag.apply("x") calls lambda$main$1(prefix, "x").', kind: 'ok' },
    ],
    outcome: { text: 'New instance per evaluation', ok: true, facts: [['Captured', 'a copy of the value, not the variable']] },
    code: `String prefix = user.name();            // effectively final
Function<String, String> tag = s -> prefix + s;

// Generated, roughly:
private static String lambda$main$1(String prefix, String s) {
  return prefix + s;
}`,
  },
  {
    id: 'mutate', label: 'Changing a captured local',
    intro: 'A developer tries to count matches with a local int inside forEach.',
    nodes: NODES,
    steps: [
      { node: 'src', text: 'int count = 0; list.forEach(x -> { if (x > 10) count++; });' },
      { node: 'javac', text: 'count is assigned inside the lambda, so it is not effectively final.', kind: 'bad' },
      { node: 'javac', text: 'Compile error: local variables referenced from a lambda expression must be final or effectively final. Nothing reaches the JVM.', kind: 'bad' },
    ],
    outcome: { text: 'Compile error', ok: false, facts: [['Fix', 'list.stream().filter(x -> x > 10).count()']] },
    code: `int count = 0;
list.forEach(x -> {
  if (x > 10) count++;    // does not compile
});

// The lambda gets a copy of count, so changing it could
// never affect the variable. Compute the value instead:
long count2 = list.stream().filter(x -> x > 10).count();`,
  },
  {
    id: 'mref', label: 'Method ref with null',
    intro: 'List<String> items = null; then Supplier<Integer> a = () -> items.size(); and Supplier<Integer> b = items::size;',
    nodes: [
      { id: 'src', label: 'Source', sub: 'lambda vs bound method ref' },
      { id: 'lam', label: '() -> items.size()', sub: 'reads items when called' },
      { id: 'ref', label: 'items::size', sub: 'evaluates items now' },
      { id: 'body', label: 'get()', sub: 'calling the supplier' },
      { id: 'meta', lane: 'side', label: 'JVM', sub: 'evaluates the receiver of a bound reference immediately' },
    ],
    steps: [
      { node: 'src', text: 'items is null. Both forms look equivalent.' },
      { node: 'lam', text: 'The lambda only captures the reference. Creating it succeeds.', kind: 'ok' },
      { node: 'ref', text: 'A bound method reference evaluates its receiver (items) at the point where the reference is created.' },
      { node: 'meta', text: 'The receiver is null, so creating the reference throws NullPointerException right away.', kind: 'bad' },
      { node: 'body', text: 'With the lambda, the NullPointerException would only happen later, on a.get(). Same bug, different line in the stack trace.', kind: 'warn' },
    ],
    outcome: { text: 'NullPointerException at creation', ok: false, facts: [['Lambda form', 'fails later, on get()', 'warn']] },
    code: `List<String> items = null;

Supplier<Integer> a = () -> items.size();  // OK so far
Supplier<Integer> b = items::size;         // NPE here

a.get();                                   // NPE here`,
  },
];

export const lesson = {
  prefix: 'lm',
  description: 'Java lambdas and functional interfaces: what a lambda compiles to, capturing and effectively final, method reference kinds, the java.util.function types, default methods and their conflicts.',
  versions: ['Java 25', 'since Java 8'],
  basics: {
    what: [
      'A lambda expression is a short way to write a piece of behavior as a value: (a, b) -> a + b. You can pass it to a method, store it in a variable, or return it.',
      'A lambda always has a target type: a functional interface, which is an interface with exactly one abstract method, such as Runnable, Comparator<T> or Function<T, R>. The lambda becomes an implementation of that one method.',
    ],
    how: [
      'The compiler checks the lambda against the target interface: parameter types, return type, and checked exceptions.',
      'It moves the body into a private method of the enclosing class, and puts an invokedynamic instruction where the lambda was written.',
      'The first time that instruction runs, LambdaMetafactory generates a hidden class implementing the interface. Later runs reuse the linked call site.',
      'Values the lambda uses from the enclosing method are copied into the object. That is why those variables must be effectively final.',
      'Calling the interface method (apply, test, accept, get, run...) runs the body.',
    ],
    terms: [
      ['Functional interface', 'An interface with one abstract method. @FunctionalInterface makes the compiler enforce it, but it is optional.'],
      ['Effectively final', 'A local variable that is never reassigned after it is initialized. Lambdas and inner classes may only capture these.'],
      ['Method reference', 'Shorthand for a lambda that only calls one method: String::length, System.out::println, ArrayList::new.'],
      ['java.util.function', 'The standard interfaces: Function, BiFunction, Supplier, Consumer, Predicate, UnaryOperator, BinaryOperator, plus primitive versions like IntPredicate.'],
      ['Default method', 'An interface method with a body, marked default. It lets interfaces grow (like Iterable.forEach) without breaking existing implementations.'],
    ],
    example: {
      title: 'Smallest example',
      code: `List<String> names = new ArrayList<>(List.of("ola", "Bo", "ana"));

// Comparator is a functional interface:
names.sort((a, b) -> a.compareToIgnoreCase(b));

// Same thing with a method reference:
names.sort(String::compareToIgnoreCase);

Predicate<String> shortName = s -> s.length() <= 2;
names.removeIf(shortName);         // [ana, ola]`,
    },
    readMore: [
      { title: 'Lambda expressions (Java tutorial)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/lambdaexpressions.html', note: 'Oracle' },
      { title: 'Method references (Java tutorial)', url: 'https://docs.oracle.com/javase/tutorial/java/javaOO/methodreferences.html', note: 'Oracle' },
      { title: 'java.util.function package', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/function/package-summary.html', note: 'Java 25 API' },
      { title: 'JLS 15.27: Lambda expressions', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.27', note: 'language spec' },
      { title: 'LambdaMetafactory', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/invoke/LambdaMetafactory.html', note: 'how lambdas are linked' },
    ],
  },
  sayIt: 'A lambda is an implementation of a functional interface, which is an interface with one abstract method. javac puts the body into a private method and emits an invokedynamic call, and on first use LambdaMetafactory builds a class for it, so it is not an anonymous inner class. A lambda can only capture effectively final locals, because it captures their values. Inside a lambda, this means the enclosing object, and a non-capturing lambda is typically reused rather than allocated each time.',
  demoTitle: 'Follow a lambda from source to call',
  demoIntro: 'Pick a scenario and step through what the compiler and the JVM do with it.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Lambda scenarios'),
  code: [
    {
      label: 'Lambda vs anonymous class',
      note: 'They look similar, but this, scoping and compilation differ.',
      bad: { title: 'Anonymous class: new scope, own this', code: `class Report {
  String name = "report";

  Runnable task() {
    return new Runnable() {
      String name = "inner";
      public void run() {
        // "inner": this is the
        // anonymous object
        System.out.println(this.name);
      }
    };
  }
}` },
      good: { title: 'Lambda: no new scope, this is the outer object', code: `class Report {
  String name = "report";

  Runnable task() {
    // "report": this is the
    // enclosing Report
    return () ->
        System.out.println(this.name);
  }
}` },
    },
    {
      label: 'Four method reference kinds',
      lang: 'java',
      code: `// 1. Static method
Function<String, Integer> parse = Integer::parseInt;

// 2. Instance method of a particular object (bound)
PrintStream out = System.out;
Consumer<String> print = out::println;

// 3. Instance method of an arbitrary object (unbound):
//    the first parameter becomes the receiver
Function<String, Integer> len = String::length;
BiPredicate<String, String> eq = String::equalsIgnoreCase;

// 4. Constructor
Supplier<List<String>> make = ArrayList::new;
Function<Integer, int[]> arr = int[]::new;`,
    },
    {
      label: 'Default method conflicts',
      lang: 'java',
      code: `interface Camera { default String start() { return "camera"; } }
interface Phone  { default String start() { return "phone"; } }

// Two defaults with the same signature: compile error
// unless the class overrides the method.
class SmartPhone implements Camera, Phone {
  @Override
  public String start() {
    return Phone.super.start() + "+" + Camera.super.start();
  }
}
// Rules: a class method always wins over a default;
// a more specific interface wins over its parent.`,
    },
    {
      label: 'Checked exceptions',
      lang: 'java',
      code: `// Function.apply cannot throw IOException, so this fails:
// paths.stream().map(p -> Files.readString(p))

@FunctionalInterface
interface IOFunction<T, R> { R apply(T t) throws IOException; }

static <T, R> Function<T, R> unchecked(IOFunction<T, R> f) {
  return t -> {
    try { return f.apply(t); }
    catch (IOException e) { throw new UncheckedIOException(e); }
  };
}

List<String> texts = paths.stream()
    .map(unchecked(Files::readString))
    .toList();`,
    },
  ],
  misconceptions: [
    { wrong: 'A lambda is just compiled to an anonymous inner class.', right: 'javac generates a private method and an invokedynamic call. There is no Outer$1.class file. At runtime LambdaMetafactory creates a hidden class on first use, which is cheaper and lets non-capturing lambdas be reused.' },
    { wrong: 'A lambda can change a local variable if you are careful.', right: 'It only gets a copy of the value, so the variable must be effectively final. To accumulate, compute a result (count, sum, collect) or use a field or an AtomicInteger, keeping thread safety in mind.' },
    { wrong: 'this inside a lambda refers to the lambda.', right: 'A lambda does not introduce a new scope. this, and any name you use, means the same as in the enclosing method.' },
    { wrong: 'list::size and () -> list.size() are always the same.', right: 'A bound method reference evaluates its receiver immediately, so a null list throws when the reference is created. The lambda reads list each time it runs, and so fails later, or sees a changed field.' },
    { wrong: 'An interface with two abstract methods can be a lambda target if one has a default.', right: 'Only abstract methods count, and there must be exactly one. Default and static methods do not count, and neither do public methods of Object such as equals, which is why Comparator is still functional.' },
  ],
  followUps: [
    { q: 'Do lambdas have a performance cost compared to plain loops?', a: 'The first evaluation of each lambda pays a one-time bootstrap cost. After that, calls go through an interface method that the JIT usually inlines, so the steady-state cost is close to a direct call. Capturing lambdas allocate a small object per evaluation, which escape analysis often removes. Boxing in Function<Integer, Integer> is usually a bigger cost than the lambda itself; use IntUnaryOperator and friends.' },
    { q: 'How do you handle checked exceptions inside a lambda?', a: 'The standard interfaces do not declare checked exceptions. Either handle the exception inside the lambda, wrap it in an unchecked exception (UncheckedIOException for I/O), or define your own functional interface that throws it plus a small adapter. Do not swallow it silently.' },
    { q: 'Why were default methods added?', a: 'So that interfaces like Collection and Iterable could gain stream(), forEach() and removeIf() in Java 8 without breaking every existing implementation. They are for evolving APIs, not for multiple inheritance of state: interfaces still have no instance fields.' },
    { q: 'What happens if a class inherits two default methods with the same signature?', a: 'It is a compile error unless the class overrides the method. Inside the override it can call a specific one with Phone.super.start(). If one interface extends the other, the more specific one wins, and a method from a superclass always beats an interface default.' },
    { q: 'What is the difference between Function.andThen and compose?', a: 'f.andThen(g) applies f first and then g: g(f(x)). f.compose(g) applies g first: f(g(x)). With f = x -> x + 1 and g = x -> x * 2, f.andThen(g).apply(3) is 8 and f.compose(g).apply(3) is 7.' },
    { q: 'Can a lambda be serialized?', a: 'Only if its target type is Serializable, for example with a cast to (Runnable & Serializable). It is fragile: the serialized form depends on the synthetic method name, which changes when the code changes. Avoid serializing lambdas.' },
  ],
  quiz: [
    {
      q: 'Which of these is NOT a functional interface?',
      options: ['Runnable', 'Comparator<T>', 'Callable<V>', 'Collection<E>'],
      answer: 3,
      explain: 'Collection has many abstract methods. Comparator declares equals too, but public Object methods do not count, so it still has one abstract method.',
    },
    {
      q: 'Which snippet compiles?',
      code: `// A
int n = 0;
Runnable r = () -> n++;

// B
int n = 0;
n = 5;
Runnable r = () -> System.out.println(n);

// C
int n = 5;
Runnable r = () -> System.out.println(n);

// D
int n;
Runnable r = () -> System.out.println(n);
n = 5;`,
      options: ['A', 'B', 'C', 'D'],
      answer: 2,
      explain: 'Only C captures an effectively final, definitely assigned local. A modifies it, B reassigns it, and D reads it before it is assigned.',
    },
    {
      q: 'f = x -> x + 1 and g = x -> x * 2. What is f.andThen(g).apply(3)?',
      options: ['8', '7', '6', '4'],
      answer: 0,
      explain: 'andThen applies f first: (3 + 1) * 2 = 8. compose would give 3 * 2 + 1 = 7.',
    },
    {
      q: 'What kind of method reference is String::length used as a Function<String, Integer>?',
      options: ['Static method reference', 'Unbound instance method reference: the argument becomes the receiver', 'Bound instance method reference', 'Constructor reference'],
      answer: 1,
      explain: 'There is no specific String object yet. apply(s) calls s.length().',
    },
    {
      q: 'Why use IntPredicate instead of Predicate<Integer> in a hot path?',
      options: ['IntPredicate is thread-safe', 'Predicate<Integer> cannot be used with streams', 'IntPredicate avoids boxing each int into an Integer', 'IntPredicate supports checked exceptions'],
      answer: 2,
      explain: 'The primitive specializations take and return primitives, so no Integer objects are created.',
    },
    {
      q: 'Inside a lambda written in an instance method, what does this refer to?',
      options: ['The enclosing object', 'The lambda object', 'The functional interface', 'It is a compile error to use this'],
      answer: 0,
      explain: 'Lambdas do not create a new scope. In an anonymous class, this would be the anonymous object.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
