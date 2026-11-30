// Java core: immutability and final. The demo follows changes leaking into objects that look
// immutable: a final list, a constructor without a copy, a getter that exposes internals, an
// unmodifiable view, a record with a list, and final fields for safe publication.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STATE = { id: 'state', lane: 'side', label: 'Object state', sub: 'what other code can reach' };

const SCENARIOS = [
  {
    id: 'finalref', label: 'final is not immutable',
    intro: 'Team has a field private final List<String> members = new ArrayList<>(). A developer assumes final means the list cannot change.',
    nodes: [
      { id: 'decl', label: 'final List members', sub: 'reference fixed' },
      { id: 'reassign', label: 'members = other', sub: 'compile error' },
      { id: 'add', label: 'members.add("eve")', sub: 'allowed' },
      { id: 'fix', label: 'immutable list inside', sub: 'List.copyOf / List.of' },
      STATE,
    ],
    steps: [
      { node: 'decl', text: 'final applies to the variable: it must be assigned exactly once.' },
      { node: 'reassign', text: 'Assigning a different list to the field does not compile.', kind: 'ok' },
      { node: 'add', text: 'The list object itself is still an ArrayList and can be changed by anyone holding the reference.', kind: 'warn' },
      { node: 'state', text: 'So the Team\'s state can change even though every field is final.', kind: 'bad' },
      { node: 'fix', text: 'An immutable object needs final fields and immutable (or never exposed) contents.', kind: 'tx' },
    ],
    outcome: { text: 'final fixes the reference, not the object', ok: false, facts: [['final', 'no reassignment'], ['Contents', 'still mutable']] },
    code: `private final List<String> members = new ArrayList<>();
members = new ArrayList<>();   // compile error
members.add("eve");            // fine: the list is mutable`,
  },
  {
    id: 'nocopy', label: 'Constructor without a copy',
    intro: 'new Team(names) stores the caller\'s list directly. Later the caller clears its list to reuse it.',
    nodes: [
      { id: 'create', label: 'new Team(names)', sub: 'stores the same list' },
      { id: 'shared', label: 'caller and Team share it' },
      { id: 'clear', label: 'caller: names.clear()' },
      { id: 'empty', label: 'team is now empty' },
      STATE,
    ],
    steps: [
      { node: 'create', text: 'The constructor assigns the parameter to the field: this.members = names.' },
      { node: 'shared', text: 'Both the caller and the Team now point at one ArrayList.', kind: 'warn' },
      { node: 'clear', text: 'The caller reuses its list for the next team and clears it.' },
      { node: 'state', text: 'The Team\'s field sees the same change.', kind: 'bad' },
      { node: 'empty', text: 'A Team that was valid when created is now empty. Copy on the way in: this.members = List.copyOf(names).', kind: 'tx' },
    ],
    outcome: { text: 'Caller changed the object', ok: false, facts: [['Cause', 'shared mutable argument'], ['Fix', 'defensive copy in the constructor']] },
    code: `Team(List<String> names) {
    this.members = List.copyOf(names);   // own copy, unmodifiable, rejects nulls
}`,
  },
  {
    id: 'getter', label: 'Getter exposes internals',
    intro: 'Account keeps a private ArrayList<Transaction> and has getTransactions() that returns it.',
    nodes: [
      { id: 'get', label: 'getTransactions()', sub: 'returns the field' },
      { id: 'caller', label: 'caller removes one', sub: 'to "filter" a view' },
      { id: 'balance', label: 'history changed', sub: 'balance no longer adds up' },
      { id: 'fix', label: 'return a copy or view', sub: 'or a stream' },
      STATE,
    ],
    steps: [
      { node: 'get', text: 'The getter hands out the internal list itself.' },
      { node: 'caller', text: 'A report removes refunds from the returned list to show only charges.', kind: 'warn' },
      { node: 'state', text: 'It removed them from the account.', kind: 'bad' },
      { node: 'balance', text: 'The account\'s own invariant, balance equals the sum of transactions, is now broken.', kind: 'bad' },
      { node: 'fix', text: 'Return List.copyOf(transactions) or an unmodifiable view, or store an immutable list from the start.', kind: 'ok' },
    ],
    outcome: { text: 'Invariant broken from outside', ok: false, facts: [['Leak', 'returning a mutable field'], ['Fix', 'copy or unmodifiable on the way out']] },
    code: `List<Transaction> getTransactions() {
    return List.copyOf(transactions);      // or Collections.unmodifiableList(transactions)
}`,
  },
  {
    id: 'view', label: 'Unmodifiable view',
    intro: 'A service returns Collections.unmodifiableList(items). Another thread iterates the returned list while the service adds a new item.',
    nodes: [
      { id: 'wrap', label: 'unmodifiableList(items)', sub: 'a view, not a copy' },
      { id: 'blocked', label: 'view.add(...) throws', sub: 'callers cannot modify' },
      { id: 'backing', label: 'service adds to items', sub: 'view changes too' },
      { id: 'cme', label: 'reader fails', sub: 'ConcurrentModificationException' },
      STATE,
    ],
    steps: [
      { node: 'wrap', text: 'unmodifiableList wraps the original list. It is cheap because nothing is copied.' },
      { node: 'blocked', text: 'Callers get UnsupportedOperationException if they try to change it.', kind: 'ok' },
      { node: 'backing', text: 'But the owner can still change the list underneath, and the view shows every change.', kind: 'warn' },
      { node: 'state', text: 'The "read only" result is not a snapshot.', kind: 'warn' },
      { node: 'cme', text: 'A reader iterating while the owner modifies gets ConcurrentModificationException, or worse, inconsistent data. List.copyOf gives a real snapshot.', kind: 'bad' },
    ],
    outcome: { text: 'Read-only view still changes', ok: false, facts: [['unmodifiableList', 'view of live data'], ['List.copyOf', 'independent snapshot']] },
    code: `List<Item> view = Collections.unmodifiableList(items);   // reflects later changes
List<Item> snapshot = List.copyOf(items);                // never changes`,
  },
  {
    id: 'record', label: 'Records are shallow',
    intro: 'record Order(String id, List<Line> lines) is created from a mutable ArrayList that the caller keeps adding to.',
    nodes: [
      { id: 'create', label: 'new Order(id, lines)', sub: 'fields final' },
      { id: 'shared', label: 'lines is the caller\'s list' },
      { id: 'grows', label: 'order gains lines', sub: 'after creation' },
      { id: 'compact', label: 'compact constructor', sub: 'List.copyOf' },
      STATE,
    ],
    steps: [
      { node: 'create', text: 'Record fields are private and final, and there are no setters.' },
      { node: 'shared', text: 'But the record stores the exact list it was given.', kind: 'warn' },
      { node: 'state', text: 'Records are shallowly immutable: their components can still be mutable objects.', kind: 'warn' },
      { node: 'grows', text: 'When the caller adds a line, order.lines() shows it, and the order\'s hashCode changes.', kind: 'bad' },
      { node: 'compact', text: 'Copy in a compact constructor: lines = List.copyOf(lines). Now the record is deeply immutable for this field.', kind: 'ok' },
    ],
    outcome: { text: 'Record changed through its list', ok: false, facts: [['Records', 'final fields, shallow'], ['Fix', 'copy in the compact constructor']] },
    code: `record Order(String id, List<Line> lines) {
    Order {
        lines = List.copyOf(lines);
    }
}`,
  },
  {
    id: 'publish', label: 'final fields and threads',
    intro: 'An immutable Config object is built by one thread and stored in a non-volatile static field that other threads read.',
    nodes: [
      { id: 'build', label: 'new Config(...)', sub: 'all fields final' },
      { id: 'store', label: 'stored without sync' },
      { id: 'read', label: 'other threads read it', sub: 'see full values' },
      { id: 'escape', label: 'unless this escapes', sub: 'during construction' },
      STATE,
    ],
    steps: [
      { node: 'build', text: 'The constructor sets every field, and all of them are final.' },
      { node: 'store', text: 'A reference is written to a plain static field, with no volatile or lock.' },
      { node: 'state', text: 'The Java memory model guarantees that any thread seeing the reference also sees the final fields as set by the constructor.', kind: 'ok' },
      { node: 'read', text: 'So immutable objects with final fields are safe to share between threads without synchronization.', kind: 'ok' },
      { node: 'escape', text: 'The guarantee is lost if the constructor leaks this, for example by registering a listener, before it finishes.', kind: 'warn' },
    ],
    outcome: { text: 'Safe to share across threads', ok: true, facts: [['Guarantee', 'final fields visible after construction'], ['Condition', 'this does not escape']] },
    code: `final class Config {
    private final String url;
    private final Duration timeout;
    Config(String url, Duration timeout) { this.url = url; this.timeout = timeout; }
}`,
  },
];

export const lesson = {
  prefix: 'im',
  description: 'Immutability and final in Java explained: final variables versus immutable objects, defensive copies in constructors and getters, Collections.unmodifiableList versus List.copyOf, records as shallowly immutable, compact constructors, and final field guarantees for thread safety.',
  versions: ['Java 25'],
  basics: {
    what: [
      'An immutable object cannot change after it is created. String, Integer, LocalDate and records of immutable values are examples.',
      'Immutable objects are simpler to reason about, safe to share between threads, safe as map keys and easy to cache.',
    ],
    how: [
      'final on a field or variable means it is assigned once. It does not make the referenced object immutable.',
      'To make a class immutable: make it final (or a record), make all fields private and final, provide no setters, and set everything in the constructor.',
      'Copy mutable inputs on the way in and never hand out mutable internals on the way out. List.copyOf, Set.copyOf and Map.copyOf make unmodifiable copies.',
      'Collections.unmodifiableList creates a read-only view of a list that can still change underneath. List.copyOf creates an independent snapshot.',
      'Prefer immutable types for fields, such as java.time types instead of Date, so there is nothing to copy.',
    ],
    terms: [
      ['final', 'A variable or field that can be assigned only once.'],
      ['Immutable', 'An object whose observable state never changes.'],
      ['Defensive copy', 'Copying a mutable argument or return value to protect internal state.'],
      ['Unmodifiable view', 'A wrapper that blocks writes but reflects changes to the original.'],
      ['Shallow vs deep', 'Whether only the fields, or also the objects they point to, are fixed.'],
      ['Safe publication', 'Making an object visible to other threads with its state fully seen.'],
    ],
    example: {
      title: 'Smallest example',
      code: `public record Team(String name, List<String> members) {
    public Team {
        Objects.requireNonNull(name);
        members = List.copyOf(members);     // own unmodifiable copy
    }
}

Team t = new Team("core", names);
t.members().add("eve");                     // UnsupportedOperationException`,
    },
    readMore: [
      { title: 'Collections', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Collections.html', note: 'Java 25 API: unmodifiable views' },
      { title: 'List', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/List.html', note: 'Java 25 API: unmodifiable lists, List.of and List.copyOf' },
      { title: 'Record', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/Record.html', note: 'Java 25 API: record classes' },
      { title: 'JLS 17.5 final field semantics', url: 'https://docs.oracle.com/javase/specs/jls/se25/html/jls-17.html#jls-17.5', note: 'Java Language Specification: visibility of final fields' },
    ],
  },
  sayIt: 'final only means a variable is assigned once; it says nothing about the object it points to, so a final ArrayList can still change. A truly immutable class is final or a record, has private final fields, no setters, copies mutable inputs on the way in with List.copyOf, and never returns mutable internals. I prefer immutable field types such as java.time instead of Date, so there is nothing to copy. I know the difference between Collections.unmodifiableList, a read-only view that still reflects changes to the original, and List.copyOf, a real snapshot. Records are only shallowly immutable, so I copy list components in a compact constructor. The payoff is thread safety: final fields set in the constructor are visible to every thread, as long as this does not escape during construction.',
  demoTitle: 'Follow the change',
  demoIntro: 'Pick a scenario and step through how an object that looks immutable gets changed, or stays safe.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Immutability scenarios'),
  code: [
    {
      label: 'Class',
      note: 'Final fields are not enough; guard the contents.',
      bad: { title: 'Looks immutable, is not', code: `public final class Schedule {
    private final List<LocalDate> days;
    private final Date created;
    public Schedule(List<LocalDate> days, Date created) { this.days = days; this.created = created; }
    public List<LocalDate> days() { return days; }
    public Date created() { return created; }          // Date is mutable
}` },
      good: { title: 'Actually immutable', code: `public record Schedule(List<LocalDate> days, Instant created) {
    public Schedule {
        days = List.copyOf(days);                       // copy in
        Objects.requireNonNull(created);                // Instant is immutable
    }
}` },
    },
    {
      label: 'Views and copies',
      note: 'Choose deliberately.',
      code: `List<String> source = new ArrayList<>(List.of("a", "b"));

List<String> view = Collections.unmodifiableList(source);  // read-only, live
List<String> copy = List.copyOf(source);                   // read-only, snapshot

source.add("c");
view.size();   // 3
copy.size();   // 2`,
    },
    {
      label: 'Withers',
      note: 'Change by creating a new instance.',
      code: `record Price(BigDecimal amount, Currency currency) {
    Price withAmount(BigDecimal newAmount) {
        return new Price(newAmount, currency);   // original untouched
    }
}

Price p2 = p1.withAmount(p1.amount().add(BigDecimal.TEN));`,
    },
  ],
  misconceptions: [
    { wrong: 'A final field makes the object it holds immutable.', right: 'It only prevents reassigning the field. The referenced object can still change.' },
    { wrong: 'Collections.unmodifiableList returns an immutable copy.', right: 'It returns a view. Changes to the original list show through it.' },
    { wrong: 'Records are deeply immutable.', right: 'Their fields are final, but a List or array component can still be changed unless you copy it.' },
    { wrong: 'Immutability is too expensive because of copying.', right: 'Copies are usually small and cheap, unmodifiable lists can be shared freely, and you save on locks and defensive code elsewhere.' },
    { wrong: 'Immutable objects need synchronization to share between threads.', right: 'Properly constructed objects with final fields are safe to share without locks.' },
  ],
  followUps: [
    { q: 'Why is String immutable?', a: 'So it can be shared freely: in the string pool, as map keys with a cached hash, across threads, and in security-sensitive places like class names and file paths, without anyone changing it later.' },
    { q: 'What does List.copyOf do with an already unmodifiable list?', a: 'If it is one of the unmodifiable lists from List.of or List.copyOf, it may return the same instance instead of copying. It rejects null elements.' },
    { q: 'How do you build an immutable object with many optional fields?', a: 'Use a builder that collects values and creates the object once, or a record with withX methods for small changes.' },
    { q: 'Is an enum immutable?', a: 'Enum constants are singletons and should be immutable; mutable fields in an enum are shared global state and a common source of bugs.' },
    { q: 'How do Spring beans relate to immutability?', a: 'Use constructor injection into final fields, and keep singletons stateless or immutable, since every request thread shares them.' },
  ],
  review: [
    {
      title: 'One customer\'s discount appears for everyone',
      brief: 'Prices for all customers suddenly include a 15% discount meant for one customer. A restart fixes it until it happens again.',
      evidence: [
        { label: 'PricingRules.java', code: `@Component
class PricingRules {
  private final Map<String, BigDecimal> defaults = loadDefaults();
  Map<String, BigDecimal> rulesFor(Customer c) {
    Map<String, BigDecimal> rules = defaults;            // "start from defaults"
    if (c.isVip()) rules.put("discount", new BigDecimal("0.15"));
    return rules;
  }
}` },
        { label: 'Log', lang: 'log', code: `10:02:14 rulesFor(c-81, vip=true)  discount=0.15
10:02:15 rulesFor(c-22, vip=false) discount=0.15` },
      ],
      diagnosis: {
        prompt: 'What causes it?',
        options: [
          { text: 'rules is the same map object as the singleton\'s defaults. The VIP put modifies the shared defaults for every later caller.', points: 50, why: 'Right. Assignment copies the reference, not the map.' },
          { text: 'A caching layer returns stale values.', points: 10, why: 'No cache is involved; the shared state is in the bean.' },
          { text: 'BigDecimal rounding is wrong.', points: 0, why: 'The value is exactly the VIP discount.' },
          { text: 'The bean is prototype scoped.', points: 5, why: 'It is a singleton, which is why the change is shared.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Store defaults as Map.copyOf(loadDefaults()) so any write fails fast, and build a new map per call: var rules = new HashMap<>(defaults).', points: 50, why: 'Best. Shared state cannot be changed, and each caller gets its own copy.' },
          { text: 'Remove the discount after returning.', points: 5, why: 'Races with other requests.' },
          { text: 'Make rulesFor synchronized.', points: 10, why: 'Still mutates the shared map.' },
          { text: 'Reload defaults on each call.', points: 25, why: 'Works but slow, and hides the real bug.' },
        ],
      },
      explain: 'Shared state in a singleton must be immutable. Copy before you modify.',
    },
    {
      title: 'Booking dates change after they were saved',
      brief: 'Some confirmed bookings show a start date different from what the customer chose. The domain object is a record, so the team believed it was immutable.',
      evidence: [
        { label: 'Booking.java', code: `record Booking(String id, Date start, Date end) {}` },
        { label: 'ReminderJob.java', code: `Date d = booking.start();
d.setTime(d.getTime() - Duration.ofDays(1).toMillis());   // reminder one day before
scheduler.at(d, () -> remind(booking));` },
      ],
      diagnosis: {
        prompt: 'Why does the booking change?',
        options: [
          { text: 'Date is mutable. The record returns the same Date object, and the job changes it in place, so the booking\'s start moves one day earlier.', points: 50, why: 'Right. A record is only as immutable as its components.' },
          { text: 'The database converts time zones.', points: 15, why: 'Would shift by hours, and affect all bookings.' },
          { text: 'Records generate setters.', points: 0, why: 'They do not.' },
          { text: 'The scheduler modifies the booking.', points: 10, why: 'It only receives the date; the job changed it.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Use immutable java.time types (LocalDate or Instant) in the record, and compute the reminder with start.minusDays(1).', points: 50, why: 'Best. Nothing to copy, and the bug becomes impossible.' },
          { text: 'Copy the Date in the accessor.', points: 35, why: 'Works, but leaves a mutable type to guard forever.' },
          { text: 'Tell developers not to call setTime.', points: 5, why: 'Will happen again.' },
          { text: 'Clone the booking in the job.', points: 15, why: 'Shallow clone still shares the Date.' },
        ],
      },
      explain: 'Immutable components make immutable records. Prefer java.time over Date.',
    },
    {
      title: 'Intermittent ConcurrentModificationException in the dashboard',
      brief: 'The dashboard endpoint sometimes fails with ConcurrentModificationException while iterating active alerts. The alert service says it only returns a read-only list.',
      evidence: [
        { label: 'AlertService.java', code: `private final List<Alert> active = new ArrayList<>();
synchronized void raise(Alert a) { active.add(a); }
List<Alert> active() { return Collections.unmodifiableList(active); }` },
        { label: 'Stack trace', lang: 'log', code: `java.util.ConcurrentModificationException
  at java.util.ArrayList$Itr.checkForComodification
  at DashboardController.render(DashboardController.java:41)` },
      ],
      diagnosis: {
        prompt: 'Why does it fail?',
        options: [
          { text: 'The unmodifiable list is a view over the live ArrayList. raise() adds to it while the dashboard iterates the view on another thread.', points: 50, why: 'Right. Read-only does not mean unchanging.' },
          { text: 'The dashboard modifies the list.', points: 10, why: 'It cannot; the view would throw UnsupportedOperationException.' },
          { text: 'synchronized is missing on raise().', points: 15, why: 'It is there; the reader is the unsynchronised side.' },
          { text: 'Alert has a broken equals.', points: 0, why: 'Unrelated to iteration.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Return a snapshot taken under the same lock: synchronized List<Alert> active() { return List.copyOf(active); }', points: 50, why: 'Best. Readers get a stable list; writers are unaffected.' },
          { text: 'Switch to CopyOnWriteArrayList.', points: 40, why: 'Good for rare writes and many reads; check the write rate.' },
          { text: 'Catch the exception and retry.', points: 5, why: 'Hides the race.' },
          { text: 'Iterate with an index instead.', points: 10, why: 'Can still skip or repeat items, or go out of bounds.' },
        ],
      },
      explain: 'An unmodifiable view is not a snapshot. Copy when handing state to other threads.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
