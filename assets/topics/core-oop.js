// Java core: OOP mechanics. The demo follows method calls through the compiler and the JVM: overloading
// chosen at compile time, overriding chosen at run time, fields that are not polymorphic, an
// overridable call from a constructor, default method conflicts, and inheritance versus composition.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DISPATCH = { id: 'dispatch', lane: 'side', label: 'Method selection', sub: 'compile time, then run time' };

const SCENARIOS = [
  {
    id: 'overload', label: 'Overloading',
    intro: 'A class has log(Object o) and log(String s). The code calls log(x) where x is declared as Object but holds a String.',
    nodes: [
      { id: 'call', label: 'log(x)', sub: 'x declared Object' },
      { id: 'compile', label: 'compiler picks log(Object)', sub: 'by declared type' },
      { id: 'run', label: 'runs log(Object)', sub: 'even though x is a String' },
      { id: 'fix', label: 'cast or rename', sub: 'logText(String)' },
      DISPATCH,
    ],
    steps: [
      { node: 'call', text: 'Overloads are methods with the same name and different parameter lists.' },
      { node: 'dispatch', text: 'The compiler chooses among overloads using the declared (static) types of the arguments.', kind: 'tx' },
      { node: 'compile', text: 'x is declared as Object, so log(Object) is chosen and written into the bytecode.' },
      { node: 'run', text: 'At run time the choice is not revisited. The String version never runs.', kind: 'warn' },
      { node: 'fix', text: 'If behaviour depends on the runtime type, use overriding or pattern matching, not overloads.', kind: 'ok' },
    ],
    outcome: { text: 'Overload chosen by declared type', ok: true, facts: [['Overloading', 'compile time'], ['Uses', 'declared argument types']] },
    code: `static String log(Object o) { return "obj"; }
static String log(String s) { return "str"; }

Object x = "hi";
log(x);              // "obj"
log((String) x);     // "str"`,
  },
  {
    id: 'override', label: 'Overriding',
    intro: 'Shape has area(); Circle and Square override it. A List<Shape> is summed by calling shape.area().',
    nodes: [
      { id: 'call', label: 'shape.area()', sub: 'declared Shape' },
      { id: 'compile', label: 'compiler checks Shape.area exists' },
      { id: 'run', label: 'JVM looks at the object', sub: 'Circle or Square' },
      { id: 'result', label: 'correct area each time' },
      DISPATCH,
    ],
    steps: [
      { node: 'call', text: 'The variable\'s type is Shape, but each element is a concrete subclass.' },
      { node: 'compile', text: 'The compiler only checks that Shape declares area() with a compatible signature.' },
      { node: 'dispatch', text: 'At run time the JVM uses the actual class of the object to find the override, called dynamic dispatch.', kind: 'tx' },
      { node: 'run', text: 'A Circle runs Circle.area, a Square runs Square.area.', kind: 'ok' },
      { node: 'result', text: 'New shapes work without changing the summing code. That is polymorphism.', kind: 'ok' },
    ],
    outcome: { text: 'Override chosen by the object', ok: true, facts: [['Overriding', 'run time'], ['Uses', 'actual class of the receiver']] },
    code: `sealed interface Shape permits Circle, Square { double area(); }
record Circle(double r) implements Shape { public double area() { return Math.PI * r * r; } }
record Square(double s) implements Shape { public double area() { return s * s; } }

double total = shapes.stream().mapToDouble(Shape::area).sum();`,
  },
  {
    id: 'fields', label: 'Fields are not polymorphic',
    intro: 'A declares String name = "A" and name() returning "A". B extends A, declares its own name = "B" and overrides name(). Code holds A a = new B().',
    nodes: [
      { id: 'decl', label: 'A a = new B()' },
      { id: 'field', label: 'a.name → "A"', sub: 'by declared type' },
      { id: 'method', label: 'a.name() → "B"', sub: 'by object' },
      { id: 'fix', label: 'private fields, accessors' },
      DISPATCH,
    ],
    steps: [
      { node: 'decl', text: 'The object is a B, which contains two fields called name: A\'s and B\'s.' },
      { node: 'field', text: 'Field access is resolved at compile time from the declared type, so a.name reads A\'s field.', kind: 'warn' },
      { node: 'dispatch', text: 'Only instance methods are dispatched dynamically. Fields and static methods are hidden, not overridden.' },
      { node: 'method', text: 'a.name() runs B\'s override.', kind: 'ok' },
      { node: 'fix', text: 'Keep fields private and expose behaviour through methods; never redeclare a parent\'s field.', kind: 'tx' },
    ],
    outcome: { text: 'Field hidden, method overridden', ok: false, facts: [['Fields, static methods', 'hidden'], ['Instance methods', 'overridden']] },
    code: `A a = new B();
a.name;      // "A"  field from the declared type
a.name();    // "B"  method from the object`,
  },
  {
    id: 'constructor', label: 'Overridable call in a constructor',
    intro: 'Base\'s constructor calls describe(). Sub overrides describe() to print its field name, initialised to "sub".',
    nodes: [
      { id: 'new', label: 'new Sub()' },
      { id: 'base', label: 'Base() runs first', sub: 'calls describe()' },
      { id: 'early', label: 'Sub.describe runs', sub: 'name not set yet' },
      { id: 'null', label: 'prints null' },
      DISPATCH,
    ],
    steps: [
      { node: 'new', text: 'Creating a Sub first runs the superclass constructor, then Sub\'s field initialisers and constructor body.' },
      { node: 'base', text: 'Base\'s constructor calls describe().' },
      { node: 'dispatch', text: 'Dispatch uses the real class, Sub, even during construction.', kind: 'warn' },
      { node: 'early', text: 'Sub.describe runs before Sub\'s field initialisers, so name is still null.', kind: 'bad' },
      { node: 'null', text: 'It prints null. Do not call overridable methods from constructors; make them private or final.', kind: 'tx' },
    ],
    outcome: { text: 'Subclass method sees null field', ok: false, facts: [['Order', 'super constructor before subclass fields'], ['Rule', 'no overridable calls in constructors']] },
    code: `class Base { Base() { describe(); } void describe() {} }
class Sub extends Base {
    String name = "sub";
    @Override void describe() { System.out.println(name); }
}
new Sub();   // prints null`,
  },
  {
    id: 'defaults', label: 'Default method conflict',
    intro: 'A class implements Greeter and Polite. Both interfaces have a default method greet().',
    nodes: [
      { id: 'two', label: 'two defaults: greet()' },
      { id: 'error', label: 'compile error', sub: 'class must choose' },
      { id: 'override', label: 'override greet()', sub: 'X.super.greet()' },
      { id: 'rules', label: 'class wins, then specific', sub: 'resolution rules' },
      DISPATCH,
    ],
    steps: [
      { node: 'two', text: 'Default methods let interfaces carry behaviour, which brings back a form of multiple inheritance.' },
      { node: 'error', text: 'With two unrelated defaults of the same signature, the compiler refuses to guess.', kind: 'warn' },
      { node: 'override', text: 'The class overrides greet() and can call either one with Greeter.super.greet().', kind: 'ok' },
      { node: 'dispatch', text: 'Rules: a method from a class always beats an interface default, and a more specific interface beats its parent.' },
      { node: 'rules', text: 'Interfaces have no state, so only behaviour conflicts, never fields.', kind: 'tx' },
    ],
    outcome: { text: 'Class must resolve the conflict', ok: true, facts: [['Rule 1', 'classes win over interfaces'], ['Rule 2', 'more specific interface wins']] },
    code: `class Both implements Greeter, Polite {
    @Override public String greet() {
        return Greeter.super.greet() + "/" + Polite.super.greet();
    }
}`,
  },
  {
    id: 'composition', label: 'Inheritance versus composition',
    intro: 'CountingSet extends HashSet and overrides add and addAll to count insertions. addAll(List.of("a", "b", "c")) reports 6.',
    nodes: [
      { id: 'addall', label: 'addAll(3 items)', sub: 'count += 3' },
      { id: 'super', label: 'super.addAll calls add()', sub: 'for each item' },
      { id: 'double', label: 'count is 6' },
      { id: 'wrap', label: 'wrap a Set instead', sub: 'forwarding class' },
      DISPATCH,
    ],
    steps: [
      { node: 'addall', text: 'The override adds the collection size to the counter, then calls super.addAll.' },
      { node: 'super', text: 'HashSet\'s inherited addAll is implemented by calling add for each element.', kind: 'warn' },
      { node: 'dispatch', text: 'Those calls dispatch to CountingSet.add, which counts again.', kind: 'bad' },
      { node: 'double', text: 'The subclass depends on an internal detail of its parent. This is the fragile base class problem.', kind: 'bad' },
      { node: 'wrap', text: 'Composition, holding a Set and forwarding to it, only sees the public contract and stays correct.', kind: 'ok' },
    ],
    outcome: { text: 'Count doubled by inherited code', ok: false, facts: [['Problem', 'fragile base class'], ['Prefer', 'composition and delegation']] },
    code: `final class CountingSet<E> {
    private final Set<E> inner = new HashSet<>();
    private int added;
    boolean add(E e) { added++; return inner.add(e); }
    boolean addAll(Collection<? extends E> c) { added += c.size(); return inner.addAll(c); }
}`,
  },
];

export const lesson = {
  prefix: 'oo',
  description: 'Java OOP mechanics for interviews: overloading resolved at compile time versus overriding at run time, field hiding, static methods, calling overridable methods from constructors, default method conflicts, sealed interfaces, and composition over inheritance.',
  versions: ['Java 25'],
  basics: {
    what: [
      'Object-oriented Java rests on encapsulation (hide state behind methods), inheritance (extend a class), and polymorphism (one call, behaviour chosen by the object).',
      'Interviews focus on the mechanics: which method actually runs, and why a design breaks.',
    ],
    how: [
      'Overloading means same name, different parameters. The compiler picks the overload from the declared argument types.',
      'Overriding means a subclass redefines an instance method with the same signature. The JVM picks the version from the object\'s actual class at run time.',
      'Fields and static methods are not overridden; a subclass declaring the same name only hides them.',
      'Interfaces can have default, static and private methods. If two defaults clash, the class must override and choose.',
      'Sealed classes and interfaces restrict which classes may extend them, which pairs well with records and pattern matching.',
    ],
    terms: [
      ['Overloading', 'Same method name, different parameter list.'],
      ['Overriding', 'Redefining an inherited instance method.'],
      ['Dynamic dispatch', 'Choosing the method at run time from the receiver\'s class.'],
      ['Hiding', 'A subclass field or static method with the same name as the parent\'s.'],
      ['Abstract class', 'A class that cannot be instantiated and may have abstract methods and state.'],
      ['Sealed', 'A type that lists which classes may extend or implement it.'],
    ],
    example: {
      title: 'Smallest example',
      code: `sealed interface Payment permits Card, Transfer {}
record Card(String last4) implements Payment {}
record Transfer(String iban) implements Payment {}

String describe(Payment p) {
    return switch (p) {                  // exhaustive: the compiler knows all subtypes
        case Card c     -> "card ending " + c.last4();
        case Transfer t -> "transfer from " + t.iban();
    };
}`,
    },
    readMore: [
      { title: 'Inheritance', url: 'https://docs.oracle.com/javase/tutorial/java/IandI/subclasses.html', note: 'The Java Tutorials: overriding, hiding and polymorphism' },
      { title: 'Default methods', url: 'https://docs.oracle.com/javase/tutorial/java/IandI/defaultmethods.html', note: 'The Java Tutorials: interfaces with default methods' },
      { title: 'JLS 15.12 Method invocation', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-15.html#jls-15.12', note: 'Java Language Specification: choosing the method to invoke' },
    ],
  },
  sayIt: 'Overloading and overriding are resolved at different times. The compiler picks an overload from the declared types of the arguments, while the JVM picks an override from the actual class of the object, which is dynamic dispatch and the basis of polymorphism. Only instance methods are dispatched this way; fields and static methods are merely hidden by subclasses. Dispatch works even inside constructors, so calling an overridable method from a constructor can run subclass code before its fields are initialised. With default methods, a class beats an interface and a more specific interface beats its parent, and real conflicts must be resolved explicitly with X.super.method(). I prefer composition over inheritance, because subclasses depend on their parent\'s internals, as in the classic HashSet counting bug, and I use sealed interfaces with records when I want a closed set of types.',
  demoTitle: 'Follow the method call',
  demoIntro: 'Pick a scenario and step through what the compiler decides and what the JVM decides at run time.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'OOP scenarios'),
  code: [
    {
      label: 'Overriding rules',
      note: 'What an override may and may not change.',
      code: `class Repo {
    protected Number find(long id) throws IOException { ... }
}
class OrderRepo extends Repo {
    @Override                                   // compiler checks it really overrides
    public Integer find(long id) { ... }        // wider access, covariant return, fewer exceptions: OK
}
// Not allowed: narrower access, unrelated return type, broader checked exceptions`,
    },
    {
      label: 'Design',
      note: 'Delegate instead of inheriting implementation.',
      bad: { title: 'Extending a concrete class', code: `class AuditedList<E> extends ArrayList<E> {
    @Override public boolean add(E e) { audit(e); return super.add(e); }
    // addAll, add(int, E), ListIterator.add ... bypass or double the audit
}` },
      good: { title: 'Composition', code: `final class AuditedList<E> {
    private final List<E> items = new ArrayList<>();
    void add(E e) { audit(e); items.add(e); }
    List<E> view() { return Collections.unmodifiableList(items); }
}` },
    },
    {
      label: 'Abstract class or interface',
      lang: 'text',
      code: `                    Interface                       Abstract class
State (fields)      constants only                  any
Constructors        no                              yes
Multiple            a class can implement many      only one superclass
Methods             abstract, default, static,      any
                    private
Use for             capabilities and contracts      shared base with state
                    (Comparable, Repository)        (template method)`,
    },
  ],
  misconceptions: [
    { wrong: 'Overloads are chosen by the runtime type of the argument.', right: 'They are chosen at compile time from the declared types. Only the receiver of an overridden method is checked at run time.' },
    { wrong: 'Subclasses can override fields.', right: 'A field with the same name hides the parent\'s field; access depends on the declared type.' },
    { wrong: 'Static methods are polymorphic.', right: 'They are bound at compile time to the declared type. Calling them through an instance is misleading.' },
    { wrong: 'Inheritance is the main way to reuse code.', right: 'Composition is usually safer; inheritance couples the subclass to the parent\'s implementation.' },
    { wrong: 'Interfaces cannot contain code.', right: 'Since Java 8 they can have default and static methods, and since Java 9 private methods.' },
  ],
  followUps: [
    { q: 'What is the Liskov substitution principle?', a: 'A subtype must be usable wherever its parent is expected without breaking the caller\'s assumptions. A Square that breaks Rectangle\'s setWidth contract violates it.' },
    { q: 'Can you override a private method?', a: 'No. Private methods are not inherited; a method with the same name in a subclass is a new, unrelated method.' },
    { q: 'What is covariant return?', a: 'An override may return a subtype of the parent\'s return type, such as Integer instead of Number.' },
    { q: 'Why mark classes final?', a: 'To prevent subclassing you did not design for, which protects invariants and lets you change internals safely. Records and enums are implicitly final.' },
    { q: 'How do sealed types help with pattern matching?', a: 'The compiler knows every permitted subtype, so a switch over them can be exhaustive without a default, and adding a subtype makes missing cases a compile error.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `static String m(Object o) { return "obj"; }
static String m(String s) { return "str"; }

Object x = "hi";
System.out.println(m(x));`,
      options: ['str', 'hi', 'It does not compile', 'obj'],
      answer: 3,
      explain: 'The overload is chosen at compile time from x\'s declared type, Object.',
    },
    {
      q: 'B extends A. Both declare a field n and a method name(); B overrides name(). What is printed?',
      code: `class A { String n = "A"; String name() { return "A"; } }
class B extends A { String n = "B"; String name() { return "B"; } }

A a = new B();
System.out.println(a.n + a.name());`,
      options: ['AB', 'BB', 'AA', 'BA'],
      answer: 0,
      explain: 'The field comes from the declared type A; the method is dispatched to B.',
    },
    {
      q: 'What is printed?',
      code: `class Base { Base() { describe(); } void describe() {} }
class Sub extends Base {
    String name = "sub";
    @Override void describe() { System.out.println(name); }
}

new Sub();`,
      options: ['sub', 'Nothing', 'null', 'An exception'],
      answer: 2,
      explain: 'Base\'s constructor dispatches to Sub.describe before Sub\'s field initialiser has run.',
    },
  ],
  quiz: [
    {
      q: 'When is the overridden method to call chosen?',
      options: ['At compile time from the declared type', 'At run time from the object\'s actual class', 'At class loading time', 'By the order methods are declared'],
      answer: 1,
      explain: 'Dynamic dispatch uses the receiver\'s runtime class.',
    },
    {
      q: 'Which of these is resolved by the declared type, not the object?',
      options: ['An overridden instance method', 'A default method', 'An abstract method', 'A field access'],
      answer: 3,
      explain: 'Fields are not polymorphic; a.field uses a\'s declared type.',
    },
    {
      q: 'A class implements two interfaces with the same default method. What must it do?',
      options: ['Override the method and choose, e.g. with X.super.m()', 'Nothing; the first interface wins', 'Nothing; the second interface wins', 'Mark the class abstract'],
      answer: 0,
      explain: 'The compiler requires the class to resolve the conflict.',
    },
    {
      q: 'Why can a HashSet subclass that counts in both add and addAll report double counts?',
      options: ['HashSet is synchronised', 'addAll is final', 'HashSet\'s addAll calls add, which is overridden too', 'Generics erase the count'],
      answer: 2,
      explain: 'The subclass depends on how the parent implements addAll, the fragile base class problem.',
    },
    {
      q: 'Which change is allowed when overriding a method?',
      options: ['Making it less visible', 'Returning a subtype of the original return type', 'Adding a broader checked exception', 'Changing the parameter types'],
      answer: 1,
      explain: 'Covariant returns are allowed; changing parameters creates an overload instead.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
