// Modern Java: pattern matching and switch expressions. The demo walks a value down the case labels
// of a switch, top to bottom, and shows the compile-time checks (dominance, exhaustiveness) and the
// classic traps (null, fall-through).
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const JAVAC = { id: 'javac', lane: 'side', label: 'javac', sub: 'checks order and coverage at compile time' };

const SCENARIOS = [
  {
    id: 'guard', label: 'Type patterns and guards',
    intro: 'describe(42) with: case null, case Integer i when i > 10, case Integer i, case String s, default.',
    nodes: [
      { id: 'in', label: 'value', sub: 'Integer 42' },
      { id: 'cnull', label: 'case null' },
      { id: 'cbig', label: 'case Integer i when i > 10' },
      { id: 'csmall', label: 'case Integer i', sub: 'not reached' },
      { id: 'out', label: 'result', sub: '"big 42"' },
      JAVAC,
    ],
    steps: [
      { node: 'in', text: 'The switch receives an Object that holds Integer 42.' },
      { node: 'cnull', text: 'Cases are tried from top to bottom. The value is not null.' },
      { node: 'cbig', text: 'It is an Integer, so i is bound to 42. Then the guard runs: 42 > 10 is true.', kind: 'ok' },
      { node: 'out', text: 'The first matching case wins: "big 42". Later cases are not tried.', kind: 'ok' },
      { node: 'javac', text: 'describe(7) would fail the guard and fall to case Integer i: "small 7".', kind: 'tx' },
    ],
    outcome: { text: 'big 42', ok: true, facts: [['describe(7)', 'small 7'], ['describe("hey")', 'text 3']] },
    code: `static String describe(Object o) {
    return switch (o) {
        case null                  -> "null";
        case Integer i when i > 10 -> "big " + i;
        case Integer i             -> "small " + i;
        case String s              -> "text " + s.length();
        default                    -> "other";
    };
}
describe(42);   // "big 42"`,
  },
  {
    id: 'null', label: 'null without case null',
    intro: 'switch (o) { case String s -> "s"; default -> "d"; } is called with o = null.',
    nodes: [
      { id: 'in', label: 'value', sub: 'null' },
      { id: 'sw', label: 'switch (o)', sub: 'no case null' },
      { id: 'def', label: 'default', sub: 'does not match null' },
      { id: 'fix', label: 'case null, default ->' },
      JAVAC,
    ],
    steps: [
      { node: 'in', text: 'The value is null.' },
      { node: 'sw', text: 'Without a case null label, a switch throws NullPointerException before trying any case.', kind: 'bad' },
      { node: 'def', text: 'default does not catch null. That keeps old switches behaving as they always did.', kind: 'warn' },
      { node: 'javac', text: 'Since Java 21 you can handle null inside the switch.', kind: 'tx' },
      { node: 'fix', text: 'Add case null -> ..., or combine it: case null, default -> "d".', kind: 'ok' },
    ],
    outcome: { text: 'NullPointerException', ok: false, facts: [['Fix', 'case null, default -> ...'], ['default matches null?', 'no']] },
    code: `String r = switch (o) {           // o == null
    case String s -> "s";
    default       -> "d";
};                                 // NullPointerException

String r2 = switch (o) {
    case String s       -> "s";
    case null, default  -> "d";    // handles null too
};`,
  },
  {
    id: 'dominance', label: 'Case order matters',
    intro: 'switch (o) { case CharSequence c -> "cs"; case String s -> "s"; default -> "d"; }',
    nodes: [
      { id: 'c1', label: 'case CharSequence c' },
      { id: 'c2', label: 'case String s', sub: 'can never match' },
      { id: 'err', label: 'compile error', sub: 'dominated case label' },
      { id: 'fix', label: 'more specific first', sub: 'String, then CharSequence' },
      JAVAC,
    ],
    steps: [
      { node: 'c1', text: 'Every String is a CharSequence, so this case catches all Strings.' },
      { node: 'javac', text: 'javac checks whether an earlier case already matches everything a later one could.', kind: 'tx' },
      { node: 'c2', text: 'case String s is unreachable.', kind: 'warn' },
      { node: 'err', text: 'error: this case label is dominated by a preceding case label.', kind: 'bad' },
      { node: 'fix', text: 'Put the specific type first. The same rule applies to guards: case Integer i when ... must come before case Integer i.', kind: 'ok' },
    ],
    outcome: { text: 'Compile error: dominated case label', ok: false, facts: [['Rule', 'specific before general, guarded before unguarded']] },
    code: `switch (o) {
    case CharSequence c -> "cs";
    case String s       -> "s";   // error: this case label is dominated
    default             -> "d";   //        by a preceding case label
}`,
  },
  {
    id: 'record', label: 'Record patterns',
    intro: 'Shape is sealed: Circle(Point c, int r) or Rect(Point tl, Point br). area(new Rect(new Point(0, 0), new Point(3, 4)))',
    nodes: [
      { id: 'in', label: 'Rect', sub: 'Point(0,0), Point(3,4)' },
      { id: 'circle', label: 'case Circle(...)', sub: 'type does not match' },
      { id: 'rect', label: 'case Rect(Point(x1, y1), Point(x2, y2))', sub: 'nested deconstruction' },
      { id: 'out', label: 'result', sub: '12' },
      JAVAC,
    ],
    steps: [
      { node: 'in', text: 'A Rect arrives.' },
      { node: 'circle', text: 'It is not a Circle, so the first case is skipped.' },
      { node: 'rect', text: 'It is a Rect. The pattern calls the accessors and takes both Points apart: x1=0, y1=0, x2=3, y2=4.', kind: 'ok' },
      { node: 'out', text: '|3 × 4| = 12. No casts and no getter calls written by hand.', kind: 'ok' },
      { node: 'javac', text: 'Both permitted types are covered, so the switch needs no default.', kind: 'tx' },
    ],
    outcome: { text: '12', ok: true, facts: [['Since', 'Java 21'], ['var allowed', 'case Circle(Point(var x, var y), int r)']] },
    code: `int area(Shape s) {
    return switch (s) {
        case Circle(Point c, int r) -> 3 * r * r;
        case Rect(Point(int x1, int y1), Point(int x2, int y2))
            -> Math.abs((x2 - x1) * (y2 - y1));
    };
}
area(new Rect(new Point(0, 0), new Point(3, 4)));  // 12`,
  },
  {
    id: 'fall', label: 'Old switch fall-through',
    intro: 'd = 2. Old style: case 1: r = "one"; case 2: r = "two"; case 3: r = "three"; break; There is no break after case 2.',
    nodes: [
      { id: 'in', label: 'd = 2' },
      { id: 'c2', label: 'case 2:', sub: 'r = "two"' },
      { id: 'c3', label: 'case 3:', sub: 'r = "three"; break' },
      { id: 'arrow', label: 'case 2 ->', sub: 'no fall-through' },
      JAVAC,
    ],
    steps: [
      { node: 'in', text: 'The old switch jumps to the label case 2:.' },
      { node: 'c2', text: 'It sets r = "two". There is no break.', kind: 'warn' },
      { node: 'c3', text: 'Execution falls through into case 3 and overwrites r with "three", then breaks.', kind: 'bad' },
      { node: 'javac', text: 'javac allows this silently. That is why the arrow form was added in Java 14.', kind: 'tx' },
      { node: 'arrow', text: 'With case 2 -> "two", each case runs only its own code, and the switch is an expression that returns a value.', kind: 'ok' },
    ],
    outcome: { text: 'three', ok: false, facts: [['Arrow switch result', 'two'], ['Block in an arrow case', 'use yield to return a value']] },
    code: `switch (d) {                 // d == 2
    case 1: r = "one";
    case 2: r = "two";       // no break: falls through
    case 3: r = "three"; break;
    default: r = "?";
}                             // r == "three"

String q = switch (d) {
    case 1 -> "one";
    case 2 -> { String t = "tw"; yield t + "o"; }
    default -> "?";
};                            // "two"`,
  },
  {
    id: 'scope', label: 'instanceof and scope',
    intro: 'int len(Object o) { if (!(o instanceof String s)) return -1; return s.length(); } called with "abcd".',
    nodes: [
      { id: 'in', label: 'o = "abcd"' },
      { id: 'test', label: 'o instanceof String s', sub: 'true, s bound' },
      { id: 'neg', label: 'if (!...) return -1', sub: 'not taken' },
      { id: 'use', label: 's.length()', sub: 's still in scope' },
      JAVAC,
    ],
    steps: [
      { node: 'in', text: 'A String arrives as an Object.' },
      { node: 'test', text: 'The type test succeeds and binds s, already cast to String.', kind: 'ok' },
      { node: 'neg', text: 'The negated condition is false, so we do not return early.' },
      { node: 'javac', text: 'Flow scoping: javac knows that after this if, the test must have been true, so s is usable below it.', kind: 'tx' },
      { node: 'use', text: 's.length() returns 4. With || instead, s would not be in scope and the code would not compile.', kind: 'ok' },
    ],
    outcome: { text: '4', ok: true, facts: [['len(5)', '-1'], ['o instanceof String s && s.isEmpty()', 'compiles'], ['o instanceof String s || s.isEmpty()', 'cannot find symbol s']] },
    code: `int len(Object o) {
    if (!(o instanceof String s)) return -1;
    return s.length();        // s in scope here
}

if (o instanceof String s && !s.isEmpty()) { }   // fine
if (o instanceof String s || s.isEmpty()) { }    // error: cannot find symbol`,
  },
];

export const lesson = {
  prefix: 'pm',
  description: 'Java pattern matching explained: instanceof patterns, switch expressions, type patterns with guards, case null, dominance, record patterns and exhaustive switches over sealed types.',
  versions: ['Java 25', 'switch expressions since 14', 'patterns in switch since 21'],
  basics: {
    what: [
      'Pattern matching lets you test a value\'s shape and pull data out of it in one step. Instead of "check the type, cast, then call getters", you write a pattern such as String s or Point(int x, int y) and the compiler does the test, the cast and the extraction.',
      'It arrived in pieces: switch expressions with arrow cases (Java 14), instanceof patterns (Java 16), and patterns in switch plus record patterns (Java 21). Java 22 added the unnamed pattern _ for parts you do not need.',
    ],
    how: [
      'A switch expression returns a value. Arrow cases (case X ->) never fall through, and a block case returns its value with yield.',
      'A switch with patterns tries cases from top to bottom, and the first match wins. A guard, case Integer i when i > 10, adds a boolean condition to a pattern.',
      'The compiler rejects a case that an earlier case already covers (dominance), and requires a switch expression or pattern switch to cover every possible value (exhaustiveness).',
      'A switch throws NullPointerException on null unless it has a case null label.',
      'A record pattern calls the record\'s accessors and can nest, so case Rect(Point(var x1, var y1), Point p2) takes a whole object tree apart.',
    ],
    terms: [
      ['Type pattern', 'String s: matches when the value is a String and binds it to s, already cast.'],
      ['Guard', 'when condition after a pattern. The case only matches if the condition is true.'],
      ['Record pattern', 'Point(int x, int y): matches a Point and binds its components.'],
      ['Dominance', 'A case that can never match because an earlier case catches everything it would. A compile error.'],
      ['Exhaustive', 'Covers every possible value: every permitted subtype of a sealed type, every enum constant, or a default.'],
      ['Flow scoping', 'A pattern variable is in scope wherever the compiler can prove the match succeeded.'],
    ],
    example: {
      title: 'Smallest example',
      code: `// instanceof pattern (Java 16)
if (obj instanceof String s && !s.isBlank()) {
    System.out.println(s.toUpperCase());
}

// switch expression with patterns (Java 21)
String label = switch (obj) {
    case null                -> "none";
    case Integer i when i < 0 -> "negative";
    case Integer i           -> "int " + i;
    case String s            -> "text";
    default                  -> "other";
};`,
    },
    readMore: [
      { title: 'Pattern matching', url: 'https://docs.oracle.com/en/java/javase/25/language/pattern-matching.html', note: 'Java 25 language guide' },
      { title: 'Pattern matching with switch', url: 'https://docs.oracle.com/en/java/javase/25/language/pattern-matching-switch.html', note: 'Java 25 language guide' },
      { title: 'Record patterns', url: 'https://docs.oracle.com/en/java/javase/25/language/record-patterns.html', note: 'Java 25 language guide' },
      { title: 'JEP 441: Pattern Matching for switch', url: 'https://openjdk.org/jeps/441', note: 'final in Java 21' },
      { title: 'JEP 440: Record Patterns', url: 'https://openjdk.org/jeps/440', note: 'final in Java 21' },
      { title: 'JEP 456: Unnamed Variables and Patterns', url: 'https://openjdk.org/jeps/456', note: 'final in Java 22' },
    ],
  },
  sayIt: 'Pattern matching combines a type test, a cast and data extraction into one construct. With instanceof I bind a variable directly, and in a switch I can match types, add guards with when, and deconstruct records, even nested ones. Cases are tried top to bottom, the compiler rejects cases that are dominated by earlier ones, and a switch over a sealed type is checked for exhaustiveness, so no default is needed. I add case null when null is possible, because otherwise the switch throws NullPointerException. Arrow cases never fall through.',
  demoTitle: 'Walk the value down the cases',
  demoIntro: 'Pick a scenario and step through how a value is matched against each case, and what the compiler checks.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Pattern matching scenarios'),
  code: [
    {
      label: 'instanceof',
      note: 'The pattern does the test and the cast together, so the two cannot drift apart.',
      bad: { title: 'Test, then cast', code: `if (obj instanceof Order) {
    Order o = (Order) obj;
    if (o.total() > 100) {
        vip(o);
    }
}` },
      good: { title: 'Pattern with a condition', code: `if (obj instanceof Order o && o.total() > 100) {
    vip(o);
}` },
    },
    {
      label: 'equals',
      note: 'A pattern also makes equals shorter and safer.',
      bad: { title: 'Classic equals', code: `@Override
public boolean equals(Object other) {
    if (!(other instanceof Money)) return false;
    Money m = (Money) other;
    return cents == m.cents && currency.equals(m.currency);
}` },
      good: { title: 'With a pattern', code: `@Override
public boolean equals(Object other) {
    return other instanceof Money m
        && cents == m.cents
        && currency.equals(m.currency);
}` },
    },
    {
      label: 'Handling a sealed result',
      lang: 'java',
      code: `sealed interface Result<T> permits Ok, Err { }
record Ok<T>(T value) implements Result<T> { }
record Err<T>(String code, Throwable cause) implements Result<T> { }

ResponseEntity<?> toResponse(Result<Order> r) {
    return switch (r) {
        case Ok<Order>(var order)              -> ResponseEntity.ok(order);
        case Err<Order>(var code, var cause)
                when code.equals("NOT_FOUND")  -> ResponseEntity.notFound().build();
        case Err<Order>(var code, var cause)   -> ResponseEntity.internalServerError().body(code);
    };   // exhaustive: no default
}

// Java 22+: unnamed pattern for parts you ignore
// case Err<Order>(var code, _) -> ...`,
    },
  ],
  misconceptions: [
    { wrong: 'default also handles null in a pattern switch.', right: 'It does not. A switch without case null throws NullPointerException on null. Write case null, default -> ... to handle both.' },
    { wrong: 'The order of cases does not matter, like in a lookup table.', right: 'Cases are tried top to bottom and the first match wins. The compiler rejects a case dominated by an earlier one, such as String after CharSequence, or an unguarded Integer i before a guarded one.' },
    { wrong: 'switch on objects is slow compared to an if-else chain.', right: 'The compiler and the JVM can use type checks and invokedynamic-based dispatch. Choose it for clarity and the compiler checks, not to save nanoseconds.' },
    { wrong: 'A pattern variable is in scope after an if that uses ||.', right: 'Only where the match is guaranteed. With &&, the variable is usable on the right side and in the if body. With ||, it is not, because the left test may have failed.' },
    { wrong: 'Switch expressions still fall through.', right: 'Arrow cases never fall through. Only the old colon form does, and that form is still legal, so mixing styles in one codebase invites bugs.' },
  ],
  followUps: [
    { q: 'What is the difference between a switch statement and a switch expression?', a: 'A switch expression produces a value, must be exhaustive, and uses -> or yield. A statement runs code for its side effects, and an old-style statement over an int or String does not need to cover every value.' },
    { q: 'What does yield do?', a: 'It returns a value from a block inside a switch expression, case X -> { ...; yield v; }. return would leave the whole method, so it is not allowed there.' },
    { q: 'What happens at run time if a new subtype appears that a compiled switch does not know?', a: 'If a sealed hierarchy changes and only the switch\'s class is not recompiled, the switch throws MatchException at run time. Recompiling turns that into a compile error.' },
    { q: 'How do record patterns work with generics?', a: 'You can write the type argument, case Box<String>(var s), or let it be inferred: case Box(var s). var in a record pattern takes the component\'s declared type.' },
    { q: 'When would you still use the visitor pattern?', a: 'When the hierarchy is open to other teams or plugins, so it cannot be sealed, or when you need double dispatch across two hierarchies. For a closed hierarchy you own, a sealed type with a pattern switch is usually simpler.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `static String describe(Object o) {
    return switch (o) {
        case Integer i when i > 10 -> "big";
        case Integer i             -> "small";
        case String s              -> "text";
        default                    -> "other";
    };
}
System.out.println(describe(7) + " " + describe(42) + " " + describe(2.0));`,
      options: ['small big other', 'big big other', 'small big text', 'Compile error'],
      answer: 0,
      explain: '7 fails the guard and matches the plain Integer case. 42 passes the guard. 2.0 is a Double and goes to default.',
    },
    {
      q: 'What is printed?',
      code: `int d = 2;
String r = "";
switch (d) {
    case 1: r = "one";
    case 2: r = "two";
    case 3: r = "three"; break;
    default: r = "?";
}
System.out.println(r);`,
      options: ['two', '?', 'three', 'onetwothree'],
      answer: 2,
      explain: 'There is no break after case 2, so execution falls through into case 3, which overwrites r.',
    },
    {
      q: 'What happens?',
      code: `Object o = null;
String r = switch (o) {
    case String s -> "string";
    default       -> "default";
};
System.out.println(r);`,
      options: ['Prints default', 'Throws NullPointerException', 'Prints string', 'Compile error: missing case null'],
      answer: 1,
      explain: 'A switch without case null throws NullPointerException on null. default does not match null.',
    },
  ],
  quiz: [
    {
      q: 'How do you return a value from a block in an arrow case of a switch expression?',
      options: ['return', 'yield', 'break value', 'The last expression is returned automatically'],
      answer: 1,
      explain: 'yield returns the value of the switch expression. return would leave the method.',
    },
    {
      q: 'Which case order compiles?',
      options: ['case Object o, then case String s', 'case CharSequence c, then case String s', 'case Integer i, then case Integer i when i > 0', 'case Integer i when i > 0, then case Integer i'],
      answer: 3,
      explain: 'The more specific, guarded case must come first. The other orders contain a dominated case label.',
    },
    {
      q: 'When does a switch over a sealed interface need no default?',
      options: ['When it has a case for every permitted subtype', 'Never', 'Only for switch statements', 'When it has case null'],
      answer: 0,
      explain: 'Covering every permitted subtype makes the switch exhaustive.',
    },
    {
      q: 'What does case Point(int x, int y) do?',
      options: ['Creates a new Point', 'Compares to Point(0, 0)', 'Matches a Point and binds its components to x and y', 'Calls setX and setY'],
      answer: 2,
      explain: 'A record pattern tests the type and calls the accessors to bind each component.',
    },
    {
      q: 'In "if (o instanceof String s || s.isEmpty())", what happens?',
      options: ['It works when o is a String', 'Compile error: s cannot be found', 'NullPointerException', 'It always returns false'],
      answer: 1,
      explain: 'With ||, the right side runs only when the type test failed, so s is not in scope there.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
