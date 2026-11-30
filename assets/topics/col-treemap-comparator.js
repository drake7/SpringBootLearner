// Collections: TreeMap, Comparable and Comparator. The demo follows keys through a red-black tree:
// ordered inserts and navigation, a comparator inconsistent with equals, subtraction overflow,
// mutating keys, multi-field comparators, and BigDecimal scale.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const TREE = { id: 'tree', lane: 'side', label: 'Red-black tree', sub: 'ordered by compare' };

const SCENARIOS = [
  {
    id: 'navigate', label: 'Ordered map and navigation',
    intro: 'Shipping rates are stored in a TreeMap keyed by maximum weight: 10, 20 and 30 kg. A 25 kg parcel needs the right rate.',
    nodes: [
      { id: 'insert', label: 'put 10, 20, 30', sub: 'kept sorted' },
      { id: 'ceiling', label: 'ceilingKey(25) = 30', sub: 'smallest ≥ 25' },
      { id: 'floor', label: 'floorKey(25) = 20', sub: 'largest ≤ 25' },
      { id: 'range', label: 'headMap, tailMap, subMap', sub: 'range views' },
      TREE,
    ],
    steps: [
      { node: 'insert', text: 'Every put walks down the tree comparing keys, then rebalances so the height stays O(log n).' },
      { node: 'tree', text: 'TreeMap never calls hashCode or equals for lookup; compareTo or the Comparator decides everything.', kind: 'tx' },
      { node: 'ceiling', text: 'ceilingKey finds the smallest key at or above 25: the 30 kg band applies.', kind: 'ok' },
      { node: 'floor', text: 'floorKey, lowerKey and higherKey answer the other "nearest" questions in O(log n).' },
      { node: 'range', text: 'headMap(20) gives keys below 20, as a live view. This is what HashMap cannot do.', kind: 'ok' },
    ],
    outcome: { text: 'Sorted keys with nearest-match lookups', ok: true, facts: [['Operations', 'O(log n)'], ['Extra', 'floor, ceiling, ranges']] },
    code: `NavigableMap<Integer, Money> rates = new TreeMap<>(Map.of(10, m(5), 20, m(8), 30, m(12)));
rates.ceilingEntry(25).getValue();   // rate for up to 30 kg
rates.headMap(20).keySet();          // [10]`,
  },
  {
    id: 'inconsistent', label: 'Comparator inconsistent with equals',
    intro: 'Products are kept in a TreeSet sorted by price only. Two different products both cost 9.99.',
    nodes: [
      { id: 'first', label: 'add(shampoo 9.99)' },
      { id: 'second', label: 'add(soap 9.99)', sub: 'compare = 0' },
      { id: 'dropped', label: 'soap not added', sub: 'treated as duplicate' },
      { id: 'tiebreak', label: 'add a tie-breaker', sub: 'thenComparing(id)' },
      TREE,
    ],
    steps: [
      { node: 'first', text: 'The first product goes into the tree.' },
      { node: 'second', text: 'The comparator says the second one compares equal (0), because the prices match.' },
      { node: 'tree', text: 'Sorted sets and maps treat compare = 0 as "same element", whatever equals says.', kind: 'warn' },
      { node: 'dropped', text: 'add returns false and soap silently disappears from the catalogue.', kind: 'bad' },
      { node: 'tiebreak', text: 'Make the comparator consistent with equals by adding a unique tie-breaker, such as the product id.', kind: 'ok' },
    ],
    outcome: { text: 'Distinct items silently dropped', ok: false, facts: [['Rule', 'compare = 0 means duplicate'], ['Fix', 'tie-breaker on a unique field']] },
    code: `Comparator<Product> byPrice = Comparator.comparing(Product::price)
                                        .thenComparing(Product::id);   // unique tie-breaker`,
  },
  {
    id: 'overflow', label: 'Comparing by subtraction',
    intro: 'A comparator is written as (a, b) -> a - b. The data includes very negative numbers, such as Integer.MIN_VALUE used as a placeholder.',
    nodes: [
      { id: 'compare', label: 'MIN_VALUE - 1', sub: 'overflows' },
      { id: 'positive', label: 'result is positive', sub: 'claims MIN > 1' },
      { id: 'wrong', label: 'sort order wrong', sub: '[1, MIN_VALUE]' },
      { id: 'fix', label: 'Integer.compare', sub: 'or comparingInt' },
      TREE,
    ],
    steps: [
      { node: 'compare', text: 'Integer.MIN_VALUE - 1 does not fit in an int and wraps around to Integer.MAX_VALUE.', kind: 'warn' },
      { node: 'positive', text: 'A positive result tells the sort that MIN_VALUE is larger than 1.', kind: 'bad' },
      { node: 'tree', text: 'Inconsistent answers can also break sort invariants; TimSort may throw "Comparison method violates its general contract".', kind: 'bad' },
      { node: 'wrong', text: 'The sorted list is [1, -2147483648].', kind: 'bad' },
      { node: 'fix', text: 'Use Integer.compare(a, b) or Comparator.comparingInt, which never overflow.', kind: 'ok' },
    ],
    outcome: { text: 'Overflow reverses the order', ok: false, facts: [['Bug', 'a - b can overflow'], ['Fix', 'Integer.compare']] },
    code: `list.sort((a, b) -> a - b);            // wrong for large magnitudes
list.sort(Integer::compare);            // right
people.sort(Comparator.comparingInt(Person::age));`,
  },
  {
    id: 'mutate', label: 'Changing a key\'s sort field',
    intro: 'Tasks sit in a TreeSet ordered by due date. Code changes a task\'s due date while it is in the set.',
    nodes: [
      { id: 'placed', label: 'task placed by old date' },
      { id: 'change', label: 'task.setDue(later)' },
      { id: 'lost', label: 'contains(task) false', sub: 'search goes the wrong way' },
      { id: 'fix', label: 'remove, change, add back' },
      TREE,
    ],
    steps: [
      { node: 'placed', text: 'The task\'s position in the tree was decided by its due date at insertion.' },
      { node: 'change', text: 'Changing the date does not move the node.', kind: 'warn' },
      { node: 'tree', text: 'A later search compares against the new date and walks down the wrong branch.', kind: 'bad' },
      { node: 'lost', text: 'contains and remove fail for that task, and iteration order is no longer sorted.', kind: 'bad' },
      { node: 'fix', text: 'Remove the element, change it, and add it back, or use immutable elements.', kind: 'ok' },
    ],
    outcome: { text: 'Element lost in the tree', ok: false, facts: [['Same as', 'mutating a HashMap key'], ['Fix', 'remove, update, re-add']] },
    code: `tasks.remove(task);
task = task.withDue(later);   // immutable record
tasks.add(task);`,
  },
  {
    id: 'multifield', label: 'Multi-field ordering',
    intro: 'An order list must sort by status (open first), then newest first, with customers missing a name at the end.',
    nodes: [
      { id: 'primary', label: 'comparing(status)' },
      { id: 'secondary', label: 'thenComparing(created, reverseOrder())' },
      { id: 'nulls', label: 'nullsLast(...)', sub: 'for missing names' },
      { id: 'done', label: 'one readable comparator' },
      TREE,
    ],
    steps: [
      { node: 'primary', text: 'Comparator.comparing builds a comparator from a key extractor. Enums compare by declaration order.' },
      { node: 'secondary', text: 'thenComparing breaks ties. reverseOrder() applies only to that key.' },
      { node: 'nulls', text: 'nullsLast wraps a comparator so null values sort after everything instead of throwing NullPointerException.' },
      { node: 'tree', text: 'The same comparator can drive a sort, a TreeMap, or a stream sorted() step.' },
      { node: 'done', text: 'Avoid calling reversed() at the end by accident: it reverses the whole chain, not just the last key.', kind: 'tx' },
    ],
    outcome: { text: 'Composed comparator', ok: true, facts: [['Build with', 'comparing, thenComparing'], ['Nulls', 'nullsFirst / nullsLast']] },
    code: `Comparator<Order> order = Comparator.comparing(Order::status)
    .thenComparing(Order::created, Comparator.reverseOrder())
    .thenComparing(Order::customerName, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER));`,
  },
  {
    id: 'bigdecimal', label: 'HashSet versus TreeSet with BigDecimal',
    intro: 'Prices 1.0 and 1.00 arrive as BigDecimal. One code path puts them in a HashSet, another in a TreeSet.',
    nodes: [
      { id: 'equals', label: 'equals: false', sub: 'scale differs' },
      { id: 'hash', label: 'HashSet size 2' },
      { id: 'compare', label: 'compareTo: 0', sub: 'same value' },
      { id: 'treeset', label: 'TreeSet size 1' },
      TREE,
    ],
    steps: [
      { node: 'equals', text: 'BigDecimal.equals compares value and scale, so 1.0 and 1.00 are not equal.' },
      { node: 'hash', text: 'A HashSet uses equals and hashCode, so it keeps both.', kind: 'warn' },
      { node: 'compare', text: 'compareTo compares only the numeric value and returns 0.' },
      { node: 'tree', text: 'A TreeSet uses compareTo, so it treats them as the same element.' },
      { node: 'treeset', text: 'The two sets disagree about the same data. Normalise with stripTrailingZeros or a fixed scale before storing.', kind: 'tx' },
    ],
    outcome: { text: 'Sets disagree on duplicates', ok: false, facts: [['HashSet', 'equals: scale matters'], ['TreeSet', 'compareTo: value only']] },
    code: `new HashSet<>(List.of(new BigDecimal("1.0"), new BigDecimal("1.00"))).size();   // 2
new TreeSet<>(List.of(new BigDecimal("1.0"), new BigDecimal("1.00"))).size();   // 1`,
  },
];

export const lesson = {
  prefix: 'tm',
  description: 'TreeMap, Comparable and Comparator explained: red-black tree ordering, floor and ceiling navigation, comparators inconsistent with equals, subtraction overflow, mutating sort keys, building comparators with comparing and thenComparing, and BigDecimal in hash versus tree sets.',
  versions: ['Java 25'],
  basics: {
    what: [
      'TreeMap and TreeSet keep their keys sorted. Comparable defines a type\'s natural order (compareTo); a Comparator defines any other order from outside.',
      'Sorting, sorted collections and priority queues all depend on comparisons being correct and consistent.',
    ],
    how: [
      'TreeMap is a red-black tree: get, put and remove are O(log n), and iteration is in key order.',
      'It never uses hashCode, and uses compareTo or the Comparator instead of equals: a comparison result of 0 means the keys are the same.',
      'Navigation methods such as floorKey, ceilingKey, headMap and subMap answer range questions that a HashMap cannot.',
      'Build comparators with Comparator.comparing, thenComparing, reversed, nullsFirst and nullsLast instead of hand-written arithmetic.',
      'Elements must not change their sort fields while inside a sorted collection.',
    ],
    terms: [
      ['Comparable', 'Interface for a type\'s natural ordering, compareTo.'],
      ['Comparator', 'A separate object that compares two values.'],
      ['Consistent with equals', 'compare(a, b) == 0 exactly when a.equals(b).'],
      ['Red-black tree', 'A self-balancing binary search tree.'],
      ['NavigableMap', 'A sorted map with nearest-key and range methods.'],
      ['Total order', 'Every pair of elements is comparable, consistently.'],
    ],
    example: {
      title: 'Smallest example',
      code: `record Employee(String name, Dept dept, int salary) {}

List<Employee> staff = ...;
staff.sort(Comparator.comparing(Employee::dept)
                     .thenComparingInt(Employee::salary).reversed());   // reverses both keys!

staff.sort(Comparator.comparing(Employee::dept)
                     .thenComparing(Employee::salary, Comparator.reverseOrder()));   // dept asc, salary desc`,
    },
    readMore: [
      { title: 'TreeMap', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/TreeMap.html', note: 'Java 25 API: sorted map, consistency with equals' },
      { title: 'Comparator', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Comparator.html', note: 'Java 25 API: comparing, thenComparing, nullsFirst' },
      { title: 'Comparable', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Comparable.html', note: 'Java 25 API: natural ordering' },
    ],
  },
  sayIt: 'Comparable gives a type its natural order through compareTo, and a Comparator gives any other order. TreeMap and TreeSet are red-black trees ordered purely by those comparisons: operations are O(log n), iteration is sorted, and I get navigation like floorKey, ceilingKey and subMap. Because they never use equals or hashCode, a comparison of 0 means duplicate, so a comparator on price alone silently drops products with the same price; I always add a unique tie-breaker. I build comparators with comparing and thenComparing, use nullsLast for missing values, and never subtract to compare, because a - b can overflow. Sort fields must not change while an element is in a tree, and I watch for types like BigDecimal where compareTo and equals disagree, which makes a HashSet and a TreeSet treat the same data differently.',
  demoTitle: 'Follow the comparison',
  demoIntro: 'Pick a scenario and step through how comparisons place, find or lose elements.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'TreeMap and Comparator scenarios'),
  code: [
    {
      label: 'Comparable',
      note: 'Natural order for a value type.',
      bad: { title: 'Subtraction', code: `record Version(int major, int minor) implements Comparable<Version> {
    public int compareTo(Version o) {
        return major != o.major ? major - o.major : minor - o.minor;   // may overflow
    }
}` },
      good: { title: 'Comparator helpers', code: `record Version(int major, int minor) implements Comparable<Version> {
    private static final Comparator<Version> ORDER =
        Comparator.comparingInt(Version::major).thenComparingInt(Version::minor);
    public int compareTo(Version o) { return ORDER.compare(this, o); }
}` },
    },
    {
      label: 'Navigation',
      code: `NavigableMap<LocalDate, Price> history = new TreeMap<>();
history.floorEntry(date);                 // price in effect on that date
history.subMap(from, true, to, false);    // a date range, as a view
history.descendingMap().firstEntry();     // latest entry
history.pollFirstEntry();                 // remove and return the oldest`,
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `TreeMap / TreeSet          sorted, O(log n), navigation, no null keys with natural order
PriorityQueue              only the smallest is ordered, O(log n) offer/poll
ConcurrentSkipListMap      sorted and thread safe
LinkedHashMap              insertion order, not sorted
List + sort                sort once, then read: often fastest for static data`,
    },
  ],
  misconceptions: [
    { wrong: 'TreeSet uses equals to detect duplicates.', right: 'It uses compareTo or the Comparator; a result of 0 means duplicate.' },
    { wrong: 'a - b is a fine comparator for ints.', right: 'It overflows for large magnitudes. Use Integer.compare or comparingInt.' },
    { wrong: 'reversed() at the end of a chain reverses only the last key.', right: 'It reverses the whole comparator. Pass reverseOrder() to the specific thenComparing instead.' },
    { wrong: 'TreeMap allows a null key like HashMap.', right: 'With natural ordering a null key throws NullPointerException; a comparator must handle null explicitly.' },
    { wrong: 'A PriorityQueue iterates in sorted order.', right: 'Only poll returns elements in order; iteration order is the heap layout.' },
  ],
  followUps: [
    { q: 'What contract must compare follow?', a: 'Antisymmetric (sign of compare(a, b) is the opposite of compare(b, a)), transitive, and consistent: if compare(a, b) == 0 then a and b compare the same against every c.' },
    { q: 'What does "Comparison method violates its general contract" mean?', a: 'TimSort detected an inconsistent comparator, typically from overflow, randomness, or comparing mutable state.' },
    { q: 'Why is TreeMap O(log n)?', a: 'A red-black tree keeps itself balanced with rotations and colour flips, so its height stays at most about 2 log n.' },
    { q: 'How would you find the top 10 of a million items?', a: 'Keep a PriorityQueue (min-heap) of size 10, replacing the smallest when a bigger item arrives: O(n log 10) time and constant memory.' },
    { q: 'How do you sort strings for people to read?', a: 'With a java.text.Collator for their locale, which handles accents and language rules, rather than String\'s natural order by UTF-16 code units.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `Set<String> set = new TreeSet<>(Comparator.comparingInt(String::length));
set.add("ab");
set.add("cd");
System.out.println(set.size() + " " + set);`,
      options: ['2 [ab, cd]', '2 [cd, ab]', '1 [cd]', '1 [ab]'],
      answer: 3,
      explain: 'Both strings have length 2, so the comparator returns 0 and "cd" is treated as a duplicate.',
    },
    {
      q: 'What is printed?',
      code: `List<Integer> list = new ArrayList<>(List.of(Integer.MIN_VALUE, 1));
list.sort((a, b) -> a - b);
System.out.println(list);`,
      options: ['[-2147483648, 1]', '[1, -2147483648]', 'An ArithmeticException', 'An IllegalArgumentException'],
      answer: 1,
      explain: 'MIN_VALUE - 1 overflows to a positive number, so MIN_VALUE is treated as larger.',
    },
    {
      q: 'What is printed?',
      code: `TreeMap<Integer, String> m = new TreeMap<>(Map.of(10, "a", 20, "b", 30, "c"));
System.out.println(m.floorKey(25) + " " + m.ceilingKey(25) + " " + m.headMap(20).keySet());`,
      options: ['30 20 [10, 20]', '20 30 [10, 20]', '20 30 [10]', '25 25 [10]'],
      answer: 2,
      explain: 'floor is the largest key ≤ 25, ceiling the smallest ≥ 25, and headMap excludes its bound by default.',
    },
  ],
  quiz: [
    {
      q: 'How does TreeMap decide that two keys are the same?',
      options: ['equals returns true', 'compareTo or the Comparator returns 0', 'hashCode matches', 'They are the same object'],
      answer: 1,
      explain: 'Sorted collections rely only on comparisons.',
    },
    {
      q: 'Which method returns the largest key less than or equal to a given key?',
      options: ['ceilingKey', 'higherKey', 'firstKey', 'floorKey'],
      answer: 3,
      explain: 'floorKey(k) returns the greatest key ≤ k, or null.',
    },
    {
      q: 'What is the problem with sorting products in a TreeSet by price only?',
      options: ['Products with the same price are dropped as duplicates', 'It is O(n²)', 'Prices are not Comparable', 'TreeSet cannot hold records'],
      answer: 0,
      explain: 'A comparison of 0 means "already present". Add a unique tie-breaker.',
    },
    {
      q: 'Which comparator sorts by department ascending, then salary descending?',
      options: ['comparing(dept).thenComparing(salary).reversed()', 'comparing(dept).reversed().thenComparing(salary)', 'comparing(dept).thenComparing(salary, reverseOrder())', 'comparing(salary).thenComparing(dept)'],
      answer: 2,
      explain: 'reverseOrder() on the second key reverses only that key.',
    },
    {
      q: 'Why can (a, b) -> a - b produce a wrong order?',
      options: ['It is too slow', 'Integer subtraction can overflow', 'It ignores nulls', 'It is not transitive for positive numbers'],
      answer: 1,
      explain: 'Overflow flips the sign for values far apart. Use Integer.compare.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
