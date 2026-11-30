// Java core: the equals/hashCode contract. The demo follows a key into a HashMap: a correct key,
// equals without hashCode, a key mutated after insertion, records, JPA entities with generated ids,
// and symmetry broken by inheritance.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BUCKETS = { id: 'buckets', lane: 'side', label: 'HashMap buckets', sub: 'hashCode picks, equals confirms' };

const SCENARIOS = [
  {
    id: 'contract', label: 'Both methods correct',
    intro: 'Money(amount, currency) overrides equals and hashCode using both fields. The code puts new Money(10, "EUR") in a HashMap, then looks up a different but equal instance.',
    nodes: [
      { id: 'put', label: 'put(new Money(10, EUR))' },
      { id: 'hash', label: 'hashCode → bucket 5' },
      { id: 'get', label: 'get(another Money(10, EUR))', sub: 'same hash, same bucket' },
      { id: 'equals', label: 'equals → true', sub: 'value found' },
      BUCKETS,
    ],
    steps: [
      { node: 'put', text: 'The map calls hashCode on the key to decide where to store it.' },
      { node: 'hash', text: 'The hash, spread and masked to the table size, selects a bucket.' },
      { node: 'get', text: 'A separate instance with the same values produces the same hash, so the lookup goes to the same bucket.', kind: 'ok' },
      { node: 'buckets', text: 'A bucket can hold several keys. The map compares the hash first, then calls equals.' },
      { node: 'equals', text: 'equals returns true and the value is found. Equal objects must have equal hash codes; that is the whole contract in one line.', kind: 'ok' },
    ],
    outcome: { text: 'Equal keys find the value', ok: true, facts: [['hashCode', 'chooses the bucket'], ['equals', 'confirms the match']] },
    code: `record Money(BigDecimal amount, String currency) {}   // equals and hashCode generated`,
  },
  {
    id: 'nohashcode', label: 'equals without hashCode',
    intro: 'Point overrides equals to compare x and y, but not hashCode. Two equal points go into a HashSet.',
    nodes: [
      { id: 'first', label: 'add(new Point(1, 2))', sub: 'identity hash A' },
      { id: 'second', label: 'add(new Point(1, 2))', sub: 'identity hash B' },
      { id: 'differ', label: 'hashes differ', sub: 'equals never called' },
      { id: 'dup', label: 'size() == 2', sub: 'duplicate stored' },
      BUCKETS,
    ],
    steps: [
      { node: 'first', text: 'hashCode comes from Object, so it is based on identity, not on x and y.' },
      { node: 'second', text: 'The second, equal point gets a different identity hash.', kind: 'warn' },
      { node: 'buckets', text: 'It almost always lands in another bucket, and even in the same bucket a different stored hash rules it out.' },
      { node: 'differ', text: 'equals is never consulted, so the set does not notice they are equal.', kind: 'bad' },
      { node: 'dup', text: 'The set now holds two "equal" points, and contains(new Point(1, 2)) returns false.', kind: 'bad' },
    ],
    outcome: { text: 'Duplicates in a HashSet', ok: false, facts: [['Rule broken', 'equal objects, different hashes'], ['Fix', 'override both, or use a record']] },
    code: `final class Point {
    final int x, y;
    @Override public boolean equals(Object o) { return o instanceof Point p && p.x == x && p.y == y; }
    // no hashCode: Object's identity hash is used
}`,
  },
  {
    id: 'mutable', label: 'Mutating a key',
    intro: 'A mutable Key(id) has correct equals and hashCode. It is put in a map with id 1, then the code changes key.id to 2.',
    nodes: [
      { id: 'put', label: 'put(key id=1)', sub: 'stored in bucket for 1' },
      { id: 'mutate', label: 'key.id = 2', sub: 'hash changes' },
      { id: 'lookup', label: 'get(key) → null', sub: 'searches bucket for 2' },
      { id: 'stuck', label: 'entry unreachable', sub: 'size() still 1' },
      BUCKETS,
    ],
    steps: [
      { node: 'put', text: 'The entry is stored in the bucket for hash 1, and the map remembers that hash.' },
      { node: 'mutate', text: 'Changing a field used by hashCode changes the key\'s hash. The map is not told.', kind: 'warn' },
      { node: 'lookup', text: 'get(key) now looks in the bucket for hash 2 and finds nothing.', kind: 'bad' },
      { node: 'buckets', text: 'A lookup with new Key(1) reaches the right bucket, but the stored key now has id 2, so equals fails there too.', kind: 'bad' },
      { node: 'stuck', text: 'The entry is lost but still counted, a classic memory leak. Use immutable keys.', kind: 'tx' },
    ],
    outcome: { text: 'Entry lost in the map', ok: false, facts: [['get(key)', 'null'], ['size()', 'still 1']] },
    code: `Key k = new Key(1);
map.put(k, "v");
k.id = 2;
map.get(k);             // null
map.get(new Key(1));    // null
map.size();             // 1`,
  },
  {
    id: 'record', label: 'Records',
    intro: 'A team replaces hand-written value classes with records. One record holds an int[] of scores.',
    nodes: [
      { id: 'gen', label: 'equals/hashCode generated', sub: 'from all components' },
      { id: 'value', label: 'Money(10, EUR) equal', sub: 'value semantics' },
      { id: 'array', label: 'Scores(int[]) not equal', sub: 'arrays compare by reference' },
      { id: 'fix', label: 'use List<Integer>', sub: 'or override' },
      BUCKETS,
    ],
    steps: [
      { node: 'gen', text: 'A record gets equals, hashCode and toString based on all of its components.' },
      { node: 'value', text: 'Two records with equal components are equal and hash the same. Most value types need nothing more.', kind: 'ok' },
      { node: 'array', text: 'Components are compared with their own equals. Arrays do not override it, so two arrays with the same contents are different.', kind: 'warn' },
      { node: 'buckets', text: 'The same applies to hashing: two Scores with equal arrays hash differently.', kind: 'bad' },
      { node: 'fix', text: 'Use an immutable List, or override equals and hashCode with Arrays.equals and Arrays.hashCode.', kind: 'ok' },
    ],
    outcome: { text: 'Records compare arrays by reference', ok: false, facts: [['Records', 'equals from components'], ['Arrays', 'reference equality']] },
    code: `record Scores(int[] values) {}
new Scores(new int[]{1}).equals(new Scores(new int[]{1}));   // false

record Scores(List<Integer> values) {}                         // true for equal lists`,
  },
  {
    id: 'entity', label: 'JPA entity with a generated id',
    intro: 'Customer is a JPA entity whose equals and hashCode use the generated id. A new customer is added to a HashSet, then saved.',
    nodes: [
      { id: 'add', label: 'set.add(customer)', sub: 'id is null' },
      { id: 'save', label: 'persist: id = 101', sub: 'hash changes' },
      { id: 'lost', label: 'set.contains(customer) false' },
      { id: 'fix', label: 'id-based equals,', sub: 'constant hashCode' },
      BUCKETS,
    ],
    steps: [
      { node: 'add', text: 'Before saving, the id is null, so hashCode is computed from null.' },
      { node: 'save', text: 'Persisting assigns id 101. The hash code of the same object now differs.', kind: 'warn' },
      { node: 'buckets', text: 'The set stored it under the old hash.' },
      { node: 'lost', text: 'contains(customer) returns false for the very same object, exactly like a mutated key.', kind: 'bad' },
      { node: 'fix', text: 'Compare by id only when it is not null, and return a constant hashCode (for example getClass().hashCode()), or use a natural business key.', kind: 'ok' },
    ],
    outcome: { text: 'Entity vanishes from a Set after save', ok: false, facts: [['Cause', 'hash based on a changing id'], ['Fix', 'stable hashCode']] },
    code: `@Override public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Customer other)) return false;
    return id != null && id.equals(other.id);
}
@Override public int hashCode() { return getClass().hashCode(); }   // stable across persist`,
  },
  {
    id: 'symmetry', label: 'Inheritance breaks symmetry',
    intro: 'ColorPoint extends Point and overrides equals to also compare color. Point\'s equals uses instanceof.',
    nodes: [
      { id: 'a', label: 'point.equals(colorPoint)', sub: 'true' },
      { id: 'b', label: 'colorPoint.equals(point)', sub: 'false' },
      { id: 'broken', label: 'not symmetric', sub: 'collections misbehave' },
      { id: 'fix', label: 'composition or final', sub: 'or getClass()' },
      BUCKETS,
    ],
    steps: [
      { node: 'a', text: 'Point.equals sees a Point (a ColorPoint is one) with the same x and y, and returns true.' },
      { node: 'b', text: 'ColorPoint.equals sees an object that is not a ColorPoint, and returns false.', kind: 'warn' },
      { node: 'broken', text: 'a.equals(b) differs from b.equals(a), breaking the contract. Results now depend on which object a collection compares from.', kind: 'bad' },
      { node: 'buckets', text: 'A set may or may not treat them as duplicates depending on insertion order.', kind: 'bad' },
      { node: 'fix', text: 'There is no way to add a value field in a subclass and keep the contract with instanceof. Prefer composition, final value classes or records.', kind: 'ok' },
    ],
    outcome: { text: 'Symmetry broken', ok: false, facts: [['Contract', 'reflexive, symmetric, transitive, consistent'], ['Fix', 'composition or final classes']] },
    code: `record ColorPoint(Point point, Color color) {}   // composition: no inheritance problem`,
  },
];

export const lesson = {
  prefix: 'eq',
  description: 'The Java equals and hashCode contract explained: how HashMap uses hashCode and equals, what goes wrong when only equals is overridden, mutable keys, records and arrays, JPA entities with generated ids, and symmetry broken by inheritance.',
  versions: ['Java 25'],
  basics: {
    what: [
      'equals decides whether two objects mean the same value. hashCode gives a number used by hash-based collections such as HashMap and HashSet to find objects quickly.',
      'The two are linked by a contract: if two objects are equal, they must return the same hash code. Breaking it makes collections lose or duplicate entries.',
    ],
    how: [
      'By default, Object.equals compares identity (the same object) and Object.hashCode is identity based.',
      'Value classes override both, using the same fields. Objects.equals and Objects.hash help, and records generate both from their components.',
      'A HashMap uses hashCode to pick a bucket, then compares hashes and calls equals within that bucket to find the exact key.',
      'equals must be reflexive, symmetric, transitive, consistent and return false for null. Unequal objects may share a hash code; that only costs speed.',
      'Fields used in hashCode must not change while the object is a key in a map or a member of a set, so keys should be immutable.',
    ],
    terms: [
      ['equals', 'Logical equality: do two objects represent the same value?'],
      ['hashCode', 'An int summary of the value, consistent with equals.'],
      ['Bucket', 'A slot in a hash table holding keys with matching hash bits.'],
      ['Collision', 'Two different keys in the same bucket; handled, but slower.'],
      ['Identity', 'Being the very same object, tested with ==.'],
      ['Value object', 'An object defined by its values, like Money or a date.'],
    ],
    example: {
      title: 'Smallest example',
      code: `public final class Isbn {
    private final String value;
    public Isbn(String value) { this.value = Objects.requireNonNull(value); }

    @Override public boolean equals(Object o) {
        return o instanceof Isbn other && value.equals(other.value);
    }
    @Override public int hashCode() { return value.hashCode(); }
}

// or simply
public record Isbn(String value) {}`,
    },
    readMore: [
      { title: 'Object', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Object.html', note: 'Java 25 API: the equals and hashCode contracts' },
      { title: 'Record', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Record.html', note: 'Java 25 API: generated equals and hashCode for records' },
      { title: 'HashMap', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/HashMap.html', note: 'Java 25 API: how keys are hashed' },
    ],
  },
  sayIt: 'equals defines logical equality and hashCode must agree with it: equal objects must have equal hash codes, while unequal ones may collide. Hash collections rely on that, using hashCode to find the bucket and equals to confirm the key, so overriding equals without hashCode gives duplicates in a HashSet and failed lookups. equals must be reflexive, symmetric, transitive and consistent, which is hard to keep with inheritance, so I prefer final value classes, composition or records, which generate both methods from their components; I watch for array components, which compare by reference. Keys must be immutable, because a key whose hash changes is lost inside the map. For JPA entities I compare by id when it is set and keep hashCode constant, so the entity does not vanish from a set after it is persisted.',
  demoTitle: 'Follow the key',
  demoIntro: 'Pick a scenario and step through how hashCode and equals decide whether a key is found.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'equals and hashCode scenarios'),
  code: [
    {
      label: 'Value class',
      note: 'Override both methods with the same fields.',
      bad: { title: 'equals only', code: `class Email {
    private String value;                         // mutable too
    public boolean equals(Object o) {
        return o instanceof Email e && value.equalsIgnoreCase(e.value);
    }
}` },
      good: { title: 'Record with normalisation', code: `record Email(String value) {
    Email {
        value = value.strip().toLowerCase(Locale.ROOT);   // equals and hashCode agree on the normalised value
    }
}` },
    },
    {
      label: 'Hand-written',
      note: 'When you cannot use a record.',
      code: `@Override
public boolean equals(Object o) {
    if (this == o) return true;
    if (!(o instanceof Order other)) return false;      // final class, so instanceof is safe
    return number.equals(other.number) && Objects.equals(customerId, other.customerId);
}

@Override
public int hashCode() {
    return Objects.hash(number, customerId);            // same fields as equals
}`,
    },
    {
      label: 'Checklist',
      lang: 'text',
      code: `Same fields in equals and hashCode
Class final (or a record), or equals uses getClass()
Fields used are immutable while the object is in a map or set
Arrays: Arrays.equals / Arrays.hashCode, or use a List
BigDecimal: equals compares scale (2.0 != 2.00); normalise or use compareTo
JPA entities: id-based equals when id != null, constant hashCode`,
    },
  ],
  misconceptions: [
    { wrong: 'Equal hash codes mean the objects are equal.', right: 'Different objects can share a hash code. Only the reverse is required: equal objects share a hash code.' },
    { wrong: 'Overriding equals is enough for HashSet.', right: 'Without hashCode, equal objects get different identity hashes and end up stored twice.' },
    { wrong: 'Records always give correct value equality.', right: 'They compare components with their own equals, so array components compare by reference.' },
    { wrong: 'Including the generated id in an entity\'s hashCode is fine.', right: 'The id changes on persist, so the hash changes while the entity may be in a set.' },
    { wrong: 'new BigDecimal("2.0").equals(new BigDecimal("2.00")) is true.', right: 'It is false because equals compares scale. compareTo returns 0 for them.' },
  ],
  followUps: [
    { q: 'What happens if hashCode always returns 1?', a: 'It is legal and correct, but every key lands in one bucket. HashMap then degrades from about O(1) to a tree of colliding keys, O(log n) at best if keys are Comparable.' },
    { q: 'Why use instanceof versus getClass() in equals?', a: 'instanceof allows subclasses to be equal to the parent, which breaks symmetry if subclasses add fields. getClass() keeps strict types. With final classes or records the question does not arise.' },
    { q: 'Is String a good map key?', a: 'Yes. It is immutable, has a well-distributed hashCode, and caches the hash after the first call.' },
    { q: 'What does consistent mean in the contract?', a: 'Repeated calls return the same result as long as the fields used do not change. equals must not depend on time, randomness or external state.' },
    { q: 'How do you test equals and hashCode?', a: 'Check equal pairs, unequal pairs, null, symmetry and hash equality for equal pairs; libraries such as EqualsVerifier automate the contract checks.' },
  ],
  predict: [
    {
      q: 'Point overrides equals (comparing x and y) but not hashCode. What is printed?',
      code: `Set<Point> set = new HashSet<>();
set.add(new Point(1, 2));
set.add(new Point(1, 2));
System.out.println(set.size());`,
      options: ['0', '1', '2', 'It throws an exception'],
      answer: 2,
      explain: 'Each point keeps its identity hash, so the set never calls equals and stores both.',
    },
    {
      q: 'What is printed?',
      code: `record Scores(int[] values) {}

System.out.println(new Scores(new int[]{1}).equals(new Scores(new int[]{1})));`,
      options: ['false', 'true', 'It does not compile', 'It throws an exception'],
      answer: 0,
      explain: 'The generated equals compares components with their equals, and arrays use reference equality.',
    },
    {
      q: 'Key has correct equals and hashCode based on its mutable id. What is printed?',
      code: `Map<Key, String> map = new HashMap<>();
Key k = new Key(1);
map.put(k, "v");
k.id = 2;
System.out.println(map.get(k) + " " + map.size());`,
      options: ['v 1', 'null 0', 'v 0', 'null 1'],
      answer: 3,
      explain: 'The lookup uses the new hash and finds nothing, but the old entry is still in the map.',
    },
  ],
  quiz: [
    {
      q: 'Which statement is required by the hashCode contract?',
      options: ['Unequal objects must have different hash codes', 'Equal objects must have the same hash code', 'Hash codes must be unique', 'hashCode must use every field'],
      answer: 1,
      explain: 'Only equal → same hash is required. Collisions between unequal objects are allowed.',
    },
    {
      q: 'In what order does HashMap use the two methods during get(key)?',
      options: ['equals on every key, then hashCode', 'Only equals', 'Only hashCode', 'hashCode to find the bucket, then hash comparison and equals inside it'],
      answer: 3,
      explain: 'The hash narrows the search; equals confirms the exact key.',
    },
    {
      q: 'What is the safest kind of map key?',
      options: ['An immutable value type, such as a record of immutable fields', 'A JPA entity', 'A mutable bean with setters', 'An array'],
      answer: 0,
      explain: 'Immutable keys keep their hash code for as long as they are in the map.',
    },
    {
      q: 'ColorPoint extends Point and adds a color to equals. Point.equals uses instanceof. Which property breaks?',
      options: ['Reflexivity', 'Consistency', 'Symmetry', 'Non-nullity'],
      answer: 2,
      explain: 'point.equals(colorPoint) is true but colorPoint.equals(point) is false.',
    },
    {
      q: 'Why should a JPA entity not use its generated id in hashCode?',
      options: ['Ids are always unique, so hashCode is unused', 'The id is assigned on persist, so the hash changes after the entity is in a set', 'Hibernate forbids it', 'Ids are strings'],
      answer: 1,
      explain: 'A changing hash makes the entity unreachable in hash-based collections, like a mutated key.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
