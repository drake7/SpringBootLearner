// Modern Java: records and sealed types. The demo follows what the compiler generates for a record,
// how a compact constructor validates, why records are only shallowly immutable, and how a sealed
// hierarchy lets the compiler check a switch for missing cases.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const JAVAC = { id: 'javac', lane: 'side', label: 'javac', sub: 'generates and checks at compile time' };

const SCENARIOS = [
  {
    id: 'equals', label: 'What a record generates',
    intro: 'record Point(int x, int y) { }  then  p = new Point(1, 2); q = new Point(1, 2); p.equals(q)?',
    nodes: [
      { id: 'decl', label: 'record Point(int x, int y)' },
      { id: 'gen', label: 'generated members', sub: 'fields · constructor · x() · y()' },
      { id: 'eq', label: 'equals / hashCode', sub: 'compare every component' },
      { id: 'str', label: 'toString', sub: 'Point[x=1, y=2]' },
      JAVAC,
    ],
    steps: [
      { node: 'decl', text: 'One line declares the components x and y.' },
      { node: 'javac', text: 'The compiler makes Point a final class that extends java.lang.Record.', kind: 'tx' },
      { node: 'gen', text: 'It adds private final fields, a canonical constructor, and accessors x() and y(), without a "get" prefix.' },
      { node: 'eq', text: 'equals compares components, so p.equals(q) is true and both hash codes match. p == q is still false: two objects.', kind: 'ok' },
      { node: 'str', text: 'toString prints Point[x=1, y=2].', kind: 'ok' },
    ],
    outcome: { text: 'true', ok: true, facts: [['p == q', 'false'], ['toString', 'Point[x=1, y=2]']] },
    code: `record Point(int x, int y) { }

var p = new Point(1, 2);
var q = new Point(1, 2);
p.equals(q);                    // true
p.hashCode() == q.hashCode();   // true
p == q;                         // false
p;                              // Point[x=1, y=2]`,
  },
  {
    id: 'compact', label: 'Validate in a compact constructor',
    intro: 'record Range(int start, int end) has a compact constructor that rejects start > end. Code calls new Range(5, 1).',
    nodes: [
      { id: 'call', label: 'new Range(5, 1)' },
      { id: 'compact', label: 'compact constructor', sub: 'Range { if (start > end) throw ... }' },
      { id: 'assign', label: 'field assignment', sub: 'this.start = start' },
      JAVAC,
    ],
    steps: [
      { node: 'call', text: 'The caller passes start 5 and end 1.' },
      { node: 'javac', text: 'A compact constructor has no parameter list. The compiler adds the parameters and the field assignments at its end.', kind: 'tx' },
      { node: 'compact', text: 'Our check runs first: 5 > 1, so it throws IllegalArgumentException.', kind: 'bad' },
      { node: 'assign', text: 'The generated assignments never run, so no invalid Range can exist.', kind: 'ok' },
    ],
    outcome: { text: 'IllegalArgumentException: start > end', ok: false, facts: [['Why it is good', 'invalid objects cannot be created'], ['Also used for', 'normalizing, e.g. List.copyOf']] },
    code: `record Range(int start, int end) {
    Range {                                   // compact constructor
        if (start > end)
            throw new IllegalArgumentException("start > end");
    }                                         // fields assigned here
}`,
  },
  {
    id: 'shallow', label: 'Shallow immutability',
    intro: 'record Team(List<String> members). Code: list = new ArrayList<>(List.of("ana")); team = new Team(list); list.add("bo"); team.members()?',
    nodes: [
      { id: 'list', label: 'ArrayList', sub: '[ana]' },
      { id: 'team', label: 'new Team(list)', sub: 'stores the same reference' },
      { id: 'add', label: 'list.add("bo")' },
      { id: 'read', label: 'team.members()' },
      JAVAC,
    ],
    steps: [
      { node: 'list', text: 'The caller builds a mutable list.' },
      { node: 'team', text: 'The record field is final, but final only fixes the reference. It points at the caller\'s list.', kind: 'warn' },
      { node: 'add', text: 'The caller adds "bo" to its own list later.', kind: 'bad' },
      { node: 'read', text: 'The record now returns [ana, bo]. Its state changed without anyone touching the record.', kind: 'bad' },
      { node: 'javac', text: 'The compiler cannot help here. Copy defensively: members = List.copyOf(members) in a compact constructor.', kind: 'tx' },
    ],
    outcome: { text: '[ana, bo]', ok: false, facts: [['Fix', 'Team { members = List.copyOf(members); }'], ['After the fix', '[ana], and add() on it throws']] },
    code: `record Team(List<String> members) {
    Team {
        members = List.copyOf(members);  // unmodifiable copy
    }
}`,
  },
  {
    id: 'exhaustive', label: 'Exhaustive switch',
    intro: 'sealed interface Shape permits Circle, Square. A switch over Shape has a case for each and no default.',
    nodes: [
      { id: 'sealed', label: 'sealed Shape', sub: 'permits Circle, Square' },
      { id: 'circle', label: 'case Circle c' },
      { id: 'square', label: 'case Square s' },
      { id: 'ok', label: 'switch expression', sub: 'no default' },
      JAVAC,
    ],
    steps: [
      { node: 'sealed', text: 'The permits clause lists every allowed subtype.' },
      { node: 'javac', text: 'Because the list is closed, the compiler knows all the possible types of a Shape.', kind: 'tx' },
      { node: 'circle', text: 'The switch handles Circle.', kind: 'ok' },
      { node: 'square', text: 'And Square.', kind: 'ok' },
      { node: 'ok', text: 'Every permitted type is covered, so no default branch is needed and the switch compiles.', kind: 'ok' },
    ],
    outcome: { text: 'Compiles, no default needed', ok: true, facts: [['Since', 'Java 21 (pattern matching for switch)']] },
    code: `sealed interface Shape permits Circle, Square { }
record Circle(double r) implements Shape { }
record Square(double side) implements Shape { }

double area(Shape s) {
    return switch (s) {
        case Circle c -> Math.PI * c.r() * c.r();
        case Square q -> q.side() * q.side();
    };                                   // no default
}`,
  },
  {
    id: 'newtype', label: 'Add a new subtype',
    intro: 'Someone adds record Triangle(...) implements Shape and lists it in permits. The area switch was not changed.',
    nodes: [
      { id: 'sealed', label: 'sealed Shape', sub: 'permits Circle, Square, Triangle' },
      { id: 'sw', label: 'switch in area()', sub: 'Circle, Square only' },
      { id: 'err', label: 'compile error', sub: 'does not cover all values' },
      { id: 'fix', label: 'add case Triangle' },
      JAVAC,
    ],
    steps: [
      { node: 'sealed', text: 'The hierarchy now has three permitted types.' },
      { node: 'javac', text: 'javac rechecks every switch over Shape that has no default.', kind: 'tx' },
      { node: 'sw', text: 'This one only handles two of them.', kind: 'warn' },
      { node: 'err', text: 'error: the switch expression does not cover all possible input values.', kind: 'bad' },
      { node: 'fix', text: 'The build points to every place that needs a Triangle case. A default branch would have hidden this.', kind: 'ok' },
    ],
    outcome: { text: 'Compile error', ok: false, facts: [['Message', 'the switch expression does not cover all possible input values'], ['Lesson', 'avoid default on sealed switches']] },
    code: `sealed interface Shape permits Circle, Square, Triangle { }
record Triangle(double b, double h) implements Shape { }

// area(): error: the switch expression does not
// cover all possible input values`,
  },
  {
    id: 'outside', label: 'Unlisted subclass',
    intro: 'sealed interface Shape permits Circle. Another class, final class Hex implements Shape, is not in the list.',
    nodes: [
      { id: 'sealed', label: 'sealed Shape', sub: 'permits Circle' },
      { id: 'hex', label: 'final class Hex', sub: 'implements Shape' },
      { id: 'err', label: 'compile error', sub: 'not listed in permits' },
      JAVAC,
    ],
    steps: [
      { node: 'sealed', text: 'Shape allows only Circle.' },
      { node: 'hex', text: 'Hex tries to implement Shape anyway.' },
      { node: 'javac', text: 'The compiler checks every direct subtype against the permits clause.', kind: 'tx' },
      { node: 'err', text: 'error: class is not allowed to extend sealed class: Shape. The JVM checks it again at class loading time.', kind: 'bad' },
    ],
    outcome: { text: 'Compile error: not allowed to extend sealed class', ok: false, facts: [['Each permitted subtype must be', 'final, sealed or non-sealed']] },
    code: `sealed interface Shape permits Circle { }
record Circle(double r) implements Shape { }

final class Hex implements Shape { }
// error: class is not allowed to extend sealed class: Shape
//   (as it is not listed in its 'permits' clause)`,
  },
];

export const lesson = {
  prefix: 'rs',
  description: 'Java records and sealed classes explained: what a record generates, compact constructors, shallow immutability, records as DTOs, sealed hierarchies, permits, and exhaustive switch.',
  versions: ['Java 25', 'records since Java 16', 'sealed since Java 17'],
  basics: {
    what: [
      'A record is a class whose job is to carry data. You list its components, record Point(int x, int y), and the compiler writes the fields, constructor, accessors, equals, hashCode and toString for you.',
      'A sealed class or interface lists exactly which classes may extend it. That turns an open hierarchy into a closed set of cases, which the compiler can then check, for example in a switch.',
      'Together they model data as "one of these shapes, each with these fields", often called algebraic data types.',
    ],
    how: [
      'A record is implicitly final, extends java.lang.Record, and cannot declare extra instance fields. It can implement interfaces and have static fields, static methods, instance methods and extra constructors.',
      'The canonical constructor takes all components. A compact constructor, written without a parameter list, lets you validate or normalize the parameters before the compiler assigns the fields.',
      'A sealed type names its subtypes in permits. Each permitted subtype must be final, sealed, or non-sealed. Records and enums are final already.',
      'Permitted subtypes must be in the same module, or the same package if there is no named module. If they are in the same file, permits can be left out.',
    ],
    terms: [
      ['Component', 'One item in the record header. Each becomes a private final field plus an accessor of the same name, like x().'],
      ['Compact constructor', 'Point { ... } without parentheses. Runs before the generated field assignments.'],
      ['Shallow immutability', 'The fields are final, but objects they point to, like a List, can still change unless you copy them.'],
      ['permits', 'The closed list of direct subtypes of a sealed type.'],
      ['non-sealed', 'Reopens one branch of a sealed hierarchy so anyone can extend that branch.'],
      ['Exhaustive switch', 'A switch that covers every permitted subtype, so no default is needed and a new subtype causes a compile error.'],
    ],
    example: {
      title: 'Smallest example',
      code: `record Money(long cents, String currency) {
    Money {
        if (cents < 0) throw new IllegalArgumentException("negative");
        Objects.requireNonNull(currency);
    }
    Money plus(Money o) { return new Money(cents + o.cents, currency); }
}

sealed interface Payment permits Card, Bank { }
record Card(String last4) implements Payment { }
record Bank(String iban) implements Payment { }`,
    },
    readMore: [
      { title: 'Record classes', url: 'https://docs.oracle.com/en/java/javase/25/language/records.html', note: 'Java 25 language guide' },
      { title: 'java.lang.Record', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Record.html', note: 'Java 25 API' },
      { title: 'JEP 395: Records', url: 'https://openjdk.org/jeps/395', note: 'design goals and non-goals' },
      { title: 'JEP 409: Sealed Classes', url: 'https://openjdk.org/jeps/409', note: 'design goals and rules' },
    ],
  },
  sayIt: 'A record is a transparent carrier for data: I declare the components, and the compiler generates final fields, the constructor, accessors, equals, hashCode and toString. I validate in a compact constructor and copy mutable inputs, because records are only shallowly immutable. A sealed type lists its allowed subtypes, so the compiler knows every case. Combined with records and pattern matching, a switch over a sealed type needs no default, and adding a new subtype breaks the build exactly where a case is missing.',
  demoTitle: 'Watch the compiler work',
  demoIntro: 'Pick a scenario and step through what javac generates for a record, or what it checks for a sealed hierarchy.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Record and sealed scenarios'),
  code: [
    {
      label: 'DTO as a record',
      note: 'Spring MVC and Jackson (2.12+) bind JSON to records through the canonical constructor.',
      bad: { title: 'Classic DTO class', code: `public class OrderDto {
    private String id;
    private long cents;

    public OrderDto() { }
    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public long getCents() { return cents; }
    public void setCents(long cents) { this.cents = cents; }
    // plus equals, hashCode, toString...
}` },
      good: { title: 'Record DTO', code: `public record OrderDto(String id, long cents) {
    public OrderDto {
        Objects.requireNonNull(id);
        if (cents < 0) throw new IllegalArgumentException("cents < 0");
    }
}

@PostMapping("/orders")
OrderDto create(@RequestBody @Valid OrderDto dto) { ... }` },
    },
    {
      label: 'Sealed instead of a type flag',
      note: 'A sealed hierarchy carries different data per case, and the compiler checks every switch.',
      bad: { title: 'Enum flag plus nullable fields', code: `class Payment {
    PaymentType type;       // CARD or BANK
    String last4;           // only for CARD
    String iban;            // only for BANK
}

switch (p.type) {
    case CARD -> charge(p.last4);
    default  -> transfer(p.iban);   // a new type lands here silently
}` },
      good: { title: 'Sealed records', code: `sealed interface Payment permits Card, Bank { }
record Card(String last4) implements Payment { }
record Bank(String iban) implements Payment { }

switch (p) {
    case Card c -> charge(c.last4());
    case Bank b -> transfer(b.iban());
}   // add Wallet and this stops compiling` },
    },
    {
      label: 'Typed config with records',
      lang: 'java',
      code: `// application.yml
// payments:
//   timeout: 2s
//   retries: 3

@ConfigurationProperties("payments")
public record PaymentsProperties(
        Duration timeout,
        @DefaultValue("3") int retries) { }

@SpringBootApplication
@ConfigurationPropertiesScan
class App { }`,
    },
  ],
  misconceptions: [
    { wrong: 'Records are fully immutable.', right: 'Only the fields are final. A List or array component can still be changed through the reference. Copy with List.copyOf in a compact constructor and return unmodifiable views.' },
    { wrong: 'A record can be a JPA entity.', right: 'Entities need a no-arg constructor, mutable state and non-final classes for proxies, and records have none of those. Use records for DTOs, projections and value objects instead.' },
    { wrong: 'Record accessors are getX() and getY().', right: 'They are x() and y(), named after the components. Frameworks such as Jackson and Spring know this convention.' },
    { wrong: 'Sealed classes are just enums with fields.', right: 'An enum has a fixed set of instances. A sealed type has a fixed set of subtypes, and each can have many instances with different fields.' },
    { wrong: 'Add a default to every switch over a sealed type to be safe.', right: 'A default removes the compiler check. Without it, adding a new permitted subtype shows every switch that needs a new case.' },
  ],
  followUps: [
    { q: 'Can a record extend another class or be extended?', a: 'No to both. A record already extends java.lang.Record and is implicitly final. It can implement interfaces, which is how records join a sealed hierarchy.' },
    { q: 'Can you add fields or methods to a record?', a: 'You can add static fields, static methods, instance methods and extra constructors that delegate to the canonical one. You cannot add instance fields beyond the components.' },
    { q: 'How do records behave with Java serialization?', a: 'Records are deserialized through their canonical constructor rather than by setting fields directly, so the validation in a compact constructor also runs on deserialization.' },
    { q: 'When would you use non-sealed?', a: 'When one branch of a closed hierarchy should be open for extension, for example a sealed Event with a non-sealed CustomEvent for plugins. Switches then need a case for CustomEvent itself.' },
    { q: 'Do permitted subclasses have to be in the same package?', a: 'They must be in the same module. If the code is not in a named module, they must be in the same package. If they are in the same source file, the permits clause can be inferred.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `record Point(int x, int y) { }

var p = new Point(1, 2);
var q = new Point(1, 2);
System.out.println(p.equals(q) + " " + (p == q) + " " + p);`,
      options: ['false false Point@1b6d3586', 'true true Point[x=1, y=2]', 'true false Point[x=1, y=2]', 'true false Point(x=1, y=2)'],
      answer: 2,
      explain: 'equals compares the components, == compares references, and toString uses the Name[component=value] format.',
    },
    {
      q: 'What is printed?',
      code: `record Team(List<String> members) { }

var list = new ArrayList<>(List.of("ana"));
var team = new Team(list);
list.add("bo");
System.out.println(team.members());`,
      options: ['[ana, bo]', '[ana]', 'UnsupportedOperationException', 'Compile error: record fields are final'],
      answer: 0,
      explain: 'The record stores a reference to the same ArrayList, so the later add shows up. Records are shallowly immutable.',
    },
    {
      q: 'Shape is sealed and permits Circle, Square and Triangle. What happens?',
      code: `double area(Shape s) {
    return switch (s) {
        case Circle c -> Math.PI * c.r() * c.r();
        case Square q -> q.side() * q.side();
    };
}`,
      options: ['Returns 0 for a Triangle', 'MatchException at run time for a Triangle', 'Compiles with a warning', 'Compile error: the switch does not cover all possible input values'],
      answer: 3,
      explain: 'A switch expression must be exhaustive. With Triangle permitted and no default, javac rejects it.',
    },
  ],
  quiz: [
    {
      q: 'Which class does every record implicitly extend?',
      options: ['Object, directly', 'java.lang.Record', 'java.io.Serializable', 'java.lang.Enum'],
      answer: 1,
      explain: 'Records extend java.lang.Record, so they cannot extend anything else. Serializable is an interface they may implement.',
    },
    {
      q: 'A permitted subclass of a sealed class must be declared as...',
      options: ['public', 'abstract', 'static', 'final, sealed or non-sealed'],
      answer: 3,
      explain: 'Each permitted subtype must say how the hierarchy continues. Records and enums are implicitly final.',
    },
    {
      q: 'Where do you put validation for a record?',
      options: ['A compact constructor', 'The accessor methods', 'A static initializer', 'An instance initializer block'],
      answer: 0,
      explain: 'The compact constructor runs before the fields are assigned, so invalid instances never exist. Records cannot have instance initializers.',
    },
    {
      q: 'What is the accessor for the component "total" in record Invoice(long total)?',
      options: ['getTotal()', 'total', 'total()', 'getTotal() and total()'],
      answer: 2,
      explain: 'Accessors use the component name with no prefix.',
    },
    {
      q: 'Why avoid a default branch in a switch over a sealed type?',
      options: ['It is slower', 'It hides missing cases when a new subtype is added', 'It is not allowed', 'It makes the switch non-exhaustive'],
      answer: 1,
      explain: 'Without default, the compiler reports every switch that does not handle a new permitted subtype.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
