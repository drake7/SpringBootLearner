// Java core: strings and the string pool. The demo follows strings through the heap: literals in the
// pool, new String, == versus equals, concatenation in a loop, compact strings, locale-sensitive
// case conversion, and passwords held in strings.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const HEAP = { id: 'heap', lane: 'side', label: 'Heap and string pool', sub: 'String objects live here' };

const SCENARIOS = [
  {
    id: 'pool', label: 'Literals share one object',
    intro: 'Two classes both contain the literal "ACTIVE". The code compares them with ==.',
    nodes: [
      { id: 'load', label: 'class loaded', sub: 'literal "ACTIVE"' },
      { id: 'intern', label: 'interned in the pool', sub: 'one String object' },
      { id: 'second', label: 'second literal "ACTIVE"', sub: 'same pool entry' },
      { id: 'same', label: 'a == b is true', sub: 'same reference' },
      HEAP,
    ],
    steps: [
      { node: 'load', text: 'String literals are constants in the class file.' },
      { node: 'intern', text: 'When a literal is first used, the JVM looks it up in the string pool and creates the String once.' },
      { node: 'heap', text: 'Since Java 7 the pool lives in the normal heap, so pooled strings can be garbage collected when unreachable.' },
      { node: 'second', text: 'Every other "ACTIVE" literal, in any class, resolves to that same object.', kind: 'ok' },
      { node: 'same', text: '== happens to be true, but only because both are literals. Code should still use equals.', kind: 'tx' },
    ],
    outcome: { text: 'Same literal, same object', ok: true, facts: [['Pool', 'one instance per distinct literal'], ['Still use', 'equals']] },
    code: `String a = "ACTIVE";
String b = "ACTIVE";
a == b;        // true: both from the pool
a.equals(b);   // true: always the right check`,
  },
  {
    id: 'newstring', label: '== on strings',
    intro: 'A status read from JSON is compared with if (status == "ACTIVE"). Tests with literals pass; production fails.',
    nodes: [
      { id: 'parse', label: 'Jackson builds "ACTIVE"', sub: 'new object at runtime' },
      { id: 'compare', label: 'status == "ACTIVE"', sub: 'compares references' },
      { id: 'false', label: 'false', sub: 'branch skipped' },
      { id: 'equals', label: '"ACTIVE".equals(status)', sub: 'compares characters' },
      HEAP,
    ],
    steps: [
      { node: 'parse', text: 'Strings created at runtime, by parsing, concatenation or new String, are new objects.' },
      { node: 'heap', text: 'The parsed "ACTIVE" and the pooled literal are two different objects with the same characters.' },
      { node: 'compare', text: '== checks whether two references point at the same object.', kind: 'warn' },
      { node: 'false', text: 'They do not, so the comparison is false and the order is treated as inactive.', kind: 'bad' },
      { node: 'equals', text: 'equals compares contents. Putting the literal first also avoids a NullPointerException when status is null.', kind: 'ok' },
    ],
    outcome: { text: '== false for equal text', ok: false, facts: [['==', 'same object?'], ['equals', 'same characters?']] },
    code: `String s = new String("ACTIVE");
s == "ACTIVE";            // false
s.intern() == "ACTIVE";   // true, but do not rely on it
"ACTIVE".equals(s);       // true`,
  },
  {
    id: 'loop', label: 'Concatenation in a loop',
    intro: 'A CSV export builds a 50,000 line report with csv += line + "\\n" inside a loop.',
    nodes: [
      { id: 'iter', label: 'each += makes a new String', sub: 'copies everything so far' },
      { id: 'growth', label: 'copies grow each time', sub: 'O(n²) characters' },
      { id: 'gc', label: 'garbage and slowness', sub: 'seconds instead of ms' },
      { id: 'builder', label: 'StringBuilder', sub: 'one growing buffer' },
      HEAP,
    ],
    steps: [
      { node: 'iter', text: 'Strings are immutable, so csv += line creates a new String containing all previous text plus the line.' },
      { node: 'growth', text: 'Iteration 10,000 copies about 10,000 lines; iteration 50,000 copies 50,000. Total work grows with the square of the size.', kind: 'warn' },
      { node: 'heap', text: 'Every intermediate string becomes garbage immediately.', kind: 'bad' },
      { node: 'gc', text: 'The export takes seconds and the garbage collector works hard.', kind: 'bad' },
      { node: 'builder', text: 'StringBuilder appends into one resizable buffer. A single expression like a + b + c is fine; the loop is the problem.', kind: 'ok' },
    ],
    outcome: { text: 'Quadratic copying', ok: false, facts: [['Loop +=', 'O(n²) copying'], ['Use', 'StringBuilder or String.join']] },
    code: `StringBuilder sb = new StringBuilder(lines.size() * 64);
for (String line : lines) sb.append(line).append('\\n');
String csv = sb.toString();

// or
String csv = String.join("\\n", lines);`,
  },
  {
    id: 'compact', label: 'Compact strings',
    intro: 'A service holds 10 million product codes like "SKU-123456" in memory and wonders how big each one is.',
    nodes: [
      { id: 'latin', label: 'all Latin-1 characters', sub: '1 byte per char' },
      { id: 'coder', label: 'coder = LATIN1', sub: 'byte[] value' },
      { id: 'utf16', label: '"SKU-€12"', sub: '2 bytes per char' },
      { id: 'dedup', label: 'many equal strings', sub: 'G1 deduplication' },
      HEAP,
    ],
    steps: [
      { node: 'latin', text: 'Since Java 9, a String stores its characters in a byte[] plus a coder flag.' },
      { node: 'coder', text: 'If every character fits in Latin-1, each takes one byte. ASCII codes like these use half the memory of Java 8.', kind: 'ok' },
      { node: 'utf16', text: 'A single character outside Latin-1, such as €, switches that string to UTF-16, two bytes per char.' },
      { node: 'heap', text: 'Each String also has an object header and fields, so short strings cost more than their characters.' },
      { node: 'dedup', text: 'With many equal strings, G1 can deduplicate their arrays (-XX:+UseStringDeduplication), or the code can intern or map them.', kind: 'tx' },
    ],
    outcome: { text: 'Latin-1 strings use 1 byte per char', ok: true, facts: [['Since', 'Java 9 compact strings'], ['Mixed text', 'UTF-16, 2 bytes per char']] },
    code: `// JVM flag to deduplicate String byte arrays with G1
-XX:+UseG1GC -XX:+UseStringDeduplication`,
  },
  {
    id: 'locale', label: 'Case conversion and locale',
    intro: 'A header check does name.toUpperCase().equals("TITLE"). It works everywhere except on a server whose default locale is Turkish.',
    nodes: [
      { id: 'lower', label: '"title".toUpperCase()', sub: 'default locale: tr' },
      { id: 'dotted', label: '"TİTLE"', sub: 'dotted capital I' },
      { id: 'mismatch', label: 'equals("TITLE") false' },
      { id: 'root', label: 'toUpperCase(Locale.ROOT)', sub: 'or equalsIgnoreCase' },
      HEAP,
    ],
    steps: [
      { node: 'lower', text: 'toUpperCase() with no argument uses the JVM\'s default locale.' },
      { node: 'dotted', text: 'In Turkish, lowercase i becomes İ (capital I with a dot), not I.', kind: 'warn' },
      { node: 'heap', text: 'The resulting string has different characters from "TITLE".' },
      { node: 'mismatch', text: 'The comparison fails only on servers with that locale, which is very hard to reproduce.', kind: 'bad' },
      { node: 'root', text: 'For identifiers and protocol values use Locale.ROOT, or equalsIgnoreCase. Use a user locale only for text shown to people.', kind: 'ok' },
    ],
    outcome: { text: 'Comparison fails in one locale', ok: false, facts: [['Cause', 'default locale in toUpperCase'], ['Fix', 'Locale.ROOT for machine text']] },
    code: `"title".toUpperCase(Locale.forLanguageTag("tr"));   // "TİTLE"
"title".toUpperCase(Locale.ROOT);                    // "TITLE"
"Title".equalsIgnoreCase("TITLE");                   // true`,
  },
  {
    id: 'secret', label: 'Passwords in strings',
    intro: 'A login handler keeps the submitted password in a String. Later a heap dump is taken to debug a memory issue.',
    nodes: [
      { id: 'hold', label: 'password as String', sub: 'immutable' },
      { id: 'stay', label: 'stays until GC', sub: 'cannot be cleared' },
      { id: 'dump', label: 'heap dump contains it', sub: 'readable text' },
      { id: 'char', label: 'char[] cleared after use', sub: 'and never log it' },
      HEAP,
    ],
    steps: [
      { node: 'hold', text: 'The password arrives and is stored in a String.' },
      { node: 'stay', text: 'A String cannot be overwritten. It stays in memory until the garbage collector reclaims it, which may be much later.', kind: 'warn' },
      { node: 'heap', text: 'Copies may exist in several places: request buffers, logs, exception messages.' },
      { node: 'dump', text: 'Anyone with the heap dump can read it.', kind: 'bad' },
      { node: 'char', text: 'APIs like Console.readPassword return char[] so it can be filled with zeros after use. Above all, never log secrets or put them in exception messages.', kind: 'ok' },
    ],
    outcome: { text: 'Secrets linger in memory', ok: false, facts: [['String', 'cannot be wiped'], ['char[]', 'can be cleared']] },
    code: `char[] pw = console.readPassword("Password: ");
try {
    authenticate(user, pw);
} finally {
    Arrays.fill(pw, '\\0');
}`,
  },
];

export const lesson = {
  prefix: 'sp',
  description: 'Java strings explained: immutability, the string pool and interning, == versus equals, compile-time constant folding, StringBuilder versus concatenation in loops, compact strings, locale-safe case conversion, split surprises, and handling secrets.',
  versions: ['Java 25'],
  basics: {
    what: [
      'A String is an immutable sequence of characters. Once created it never changes; methods like toUpperCase or replace return new strings.',
      'Because strings are immutable, the JVM can share them. Literals are stored once in the string pool and reused everywhere.',
    ],
    how: [
      'Literals and compile-time constants are interned: every occurrence refers to the same pooled object. Strings built at runtime are new objects unless you call intern().',
      'Always compare text with equals (or equalsIgnoreCase). == only checks whether two references are the same object.',
      'Concatenation with + is fine in a single expression; the compiler optimises it. In loops, use StringBuilder or String.join to avoid copying everything each time.',
      'Since Java 9, strings that contain only Latin-1 characters use one byte per character (compact strings).',
      'Case conversion depends on locale. Use Locale.ROOT for identifiers and protocol values.',
    ],
    terms: [
      ['Immutable', 'Cannot be changed after creation.'],
      ['String pool', 'A JVM table of unique string instances for literals and interned strings.'],
      ['intern()', 'Returns the pooled instance for a string\'s contents.'],
      ['Constant folding', 'The compiler joins constant expressions like "a" + "b" into one literal.'],
      ['StringBuilder', 'A mutable buffer for building strings efficiently.'],
      ['Compact strings', 'Storing Latin-1 strings as one byte per char.'],
    ],
    example: {
      title: 'Smallest example',
      code: `String a = "order";
String b = new StringBuilder("ord").append("er").toString();

a == b;                 // false: different objects
a.equals(b);            // true: same characters
a.toUpperCase();        // returns "ORDER"; a is still "order"`,
    },
    readMore: [
      { title: 'String', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/String.html', note: 'Java 25 API: methods, intern, locale-sensitive operations' },
      { title: 'StringBuilder', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/StringBuilder.html', note: 'Java 25 API: building strings' },
      { title: 'JEP 254', url: 'https://openjdk.org/jeps/254', note: 'OpenJDK: compact strings' },
    ],
  },
  sayIt: 'Strings are immutable, which lets the JVM share them: literals and compile-time constants are interned in the string pool, so equal literals are the same object, while strings built at runtime are new objects. That is why I always compare with equals; == only compares references and works by accident with literals. Immutability also means += in a loop copies the whole string every time, so I use StringBuilder or String.join there, although a single a + b + c expression is fine. Since Java 9 compact strings store Latin-1 text in one byte per character. I use Locale.ROOT for case conversion of identifiers to avoid the Turkish i problem, and I keep secrets out of strings and logs where I can, because strings cannot be wiped.',
  demoTitle: 'Follow the string',
  demoIntro: 'Pick a scenario and step through where strings live, when they are shared, and where comparisons go wrong.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'String scenarios'),
  code: [
    {
      label: 'Compare',
      note: 'Compare contents, null-safely.',
      bad: { title: 'Reference comparison', code: `if (status == "ACTIVE") { ... }           // false for parsed strings
if (status.equals("ACTIVE")) { ... }       // NPE when status is null` },
      good: { title: 'Contents, null-safe', code: `if ("ACTIVE".equals(status)) { ... }
if (Objects.equals(a, b)) { ... }
if (code.equalsIgnoreCase("eur")) { ... }` },
    },
    {
      label: 'Build',
      note: 'One buffer instead of many copies.',
      bad: { title: '+= in a loop', code: `String out = "";
for (Order o : orders) out += o.id() + ",";` },
      good: { title: 'Joining', code: `String out = orders.stream().map(Order::id).collect(Collectors.joining(","));

// or
StringBuilder sb = new StringBuilder();
for (Order o : orders) sb.append(o.id()).append(',');` },
    },
    {
      label: 'Useful methods',
      code: `"  hi  ".strip();            // "hi" (Unicode aware; trim() only removes <= ' ')
"   ".isBlank();             // true
"ab".repeat(3);              // "ababab"
"a\\nb\\n".lines().count();  // 2
"Hi %s".formatted(name);     // like String.format
"""
    {"id": 1}
    """;                     // text block`,
    },
  ],
  misconceptions: [
    { wrong: '== works for strings because they are pooled.', right: 'Only literals and constants are pooled automatically. Strings from parsing, I/O or concatenation at runtime are new objects.' },
    { wrong: 'Any use of + for strings is slow.', right: 'A single expression is compiled efficiently. The cost comes from += inside loops.' },
    { wrong: 'Calling s.toUpperCase() changes s.', right: 'It returns a new string. s is unchanged unless you assign the result.' },
    { wrong: 'Interning everything saves memory.', right: 'The pool has a cost too. Intern only many repeated values, or let G1 deduplicate.' },
    { wrong: 'split(",") returns one element per comma-separated field.', right: 'Trailing empty strings are removed. Use split(",", -1) to keep them.' },
  ],
  followUps: [
    { q: 'How is a + b compiled in modern Java?', a: 'Since Java 9 it compiles to an invokedynamic call to StringConcatFactory, which picks an efficient strategy at runtime. Before that, javac generated StringBuilder code.' },
    { q: 'Why is String final?', a: 'So no subclass can break its immutability, which the pool, hash caching, security checks and thread safety all depend on.' },
    { q: 'What is the difference between StringBuilder and StringBuffer?', a: 'StringBuffer synchronises every method; StringBuilder does not and is the normal choice. A builder is rarely shared between threads.' },
    { q: 'Why does String cache its hash code?', a: 'Strings are common map keys. Since the contents never change, the hash is computed once on first use and stored.' },
    { q: 'What do text blocks do with indentation?', a: 'They remove the common leading whitespace, determined by the least indented line including the closing delimiter, and normalise line endings to \\n.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `String a = "hi";
String b = "hi";
String c = new String("hi");
System.out.println((a == b) + " " + (a == c) + " " + (a == c.intern()));`,
      options: ['true true true', 'true false false', 'true false true', 'false false true'],
      answer: 2,
      explain: 'Literals share the pooled object, new String creates another one, and intern() returns the pooled one.',
    },
    {
      q: 'What is printed?',
      code: `System.out.println("a,b,,c,,".split(",").length);`,
      options: ['4', '6', '5', '3'],
      answer: 0,
      explain: 'split keeps the empty field between b and c but removes trailing empty strings: a, b, "", c.',
    },
    {
      q: 'What is printed?',
      code: `final String x = "a";
String y = "a";
System.out.println(((x + "b") == "ab") + " " + ((y + "b") == "ab"));`,
      options: ['false false', 'true false', 'true true', 'false true'],
      answer: 1,
      explain: 'x is a compile-time constant, so x + "b" is folded into the literal "ab". y is not final, so y + "b" is built at runtime.',
    },
  ],
  quiz: [
    {
      q: 'Which comparison should you use to check whether a string from a request equals "EUR"?',
      options: ['currency == "EUR"', '"EUR".equals(currency)', 'currency.hashCode() == "EUR".hashCode()', 'currency.compareTo("EUR") > 0'],
      answer: 1,
      explain: 'equals compares contents, and calling it on the literal handles null.',
    },
    {
      q: 'Why is s += x inside a loop of 100,000 iterations slow?',
      options: ['The pool fills up', 'Strings are synchronised', 'Each += needs a lock', 'Each += copies all previous characters into a new String'],
      answer: 3,
      explain: 'Immutability means every concatenation builds a new string from scratch, which is quadratic overall.',
    },
    {
      q: 'Where does the string pool live in modern JVMs?',
      options: ['In the regular heap', 'In PermGen', 'On each thread\'s stack', 'In native memory outside the JVM'],
      answer: 0,
      explain: 'Since Java 7 interned strings are in the heap and can be garbage collected.',
    },
    {
      q: 'What does "title".toUpperCase() return when the default locale is Turkish?',
      options: ['"TITLE"', '"Title"', '"TİTLE" with a dotted capital I', 'It throws an exception'],
      answer: 2,
      explain: 'Turkish maps i to İ. Use Locale.ROOT for machine-readable text.',
    },
    {
      q: 'How much memory does each character of "SKU-123" take in a Java 25 String?',
      options: ['Two bytes', 'One byte', 'Four bytes', 'It depends on the file encoding'],
      answer: 1,
      explain: 'Compact strings store Latin-1 text with one byte per character.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
