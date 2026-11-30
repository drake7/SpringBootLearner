// Modern Java: Optional. The demo follows a value (or its absence) through an Optional pipeline,
// including the classic traps: orElse runs eagerly, Optional.of(null), get() on empty, nested Optionals.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const OPT = { id: 'opt', lane: 'side', label: 'Optional', sub: 'a box: one value, or empty' };

const SCENARIOS = [
  {
    id: 'chain', label: 'Safe chain with map',
    intro: 'order.customer().address() is null for this order. Find the city: Optional.ofNullable(order).map(Order::customer).map(Customer::address).map(Address::city).orElse("Unknown")',
    nodes: [
      { id: 'order', label: 'ofNullable(order)', sub: 'Optional[order]' },
      { id: 'cust', label: 'map(customer)', sub: 'Optional[customer]' },
      { id: 'addr', label: 'map(address)', sub: 'returns null' },
      { id: 'city', label: 'map(city)', sub: 'skipped' },
      { id: 'end', label: 'orElse("Unknown")' },
      OPT,
    ],
    steps: [
      { node: 'order', text: 'The order exists, so we get a box holding it.' },
      { node: 'cust', text: 'map applies Order::customer and boxes the result.', kind: 'ok' },
      { node: 'addr', text: 'Customer::address returns null. map turns a null result into an empty Optional, no exception.', kind: 'warn' },
      { node: 'opt', text: 'From here on, the box is empty.', kind: 'tx' },
      { node: 'city', text: 'map on an empty Optional does nothing, so Address::city is never called.' },
      { node: 'end', text: 'orElse supplies the fallback: "Unknown".', kind: 'ok' },
    ],
    outcome: { text: 'Unknown', ok: true, facts: [['Null checks written', '0'], ['Methods skipped', 'Address::city']] },
    code: `String city = Optional.ofNullable(order)
    .map(Order::customer)
    .map(Customer::address)   // null here -> empty
    .map(Address::city)       // skipped
    .orElse("Unknown");
// "Unknown"`,
  },
  {
    id: 'eager', label: 'orElse runs eagerly',
    intro: 'The cache has a value. Compare cache.find(id).orElse(loadFromDb(id)) with cache.find(id).orElseGet(() -> loadFromDb(id)).',
    nodes: [
      { id: 'find', label: 'cache.find(id)', sub: 'Optional[cached]' },
      { id: 'arg', label: 'loadFromDb(id)', sub: 'argument of orElse' },
      { id: 'orelse', label: 'orElse(...)', sub: 'returns cached' },
      { id: 'get', label: 'orElseGet(supplier)', sub: 'supplier not called' },
      OPT,
    ],
    steps: [
      { node: 'find', text: 'The cache hit gives Optional[cached].', kind: 'ok' },
      { node: 'arg', text: 'Java evaluates method arguments before the call, so loadFromDb runs and queries the database anyway.', kind: 'bad' },
      { node: 'orelse', text: 'orElse sees a value and returns "cached". The database result is thrown away.', kind: 'warn' },
      { node: 'opt', text: 'Now the orElseGet version on the same Optional.', kind: 'tx' },
      { node: 'get', text: 'orElseGet only calls the supplier when the box is empty. No database call.', kind: 'ok' },
    ],
    outcome: { text: 'Database called even though the value was present', ok: false, facts: [['Fix', 'orElseGet(() -> loadFromDb(id))'], ['orElse is fine for', 'constants and cheap values']] },
    code: `String a = cache.find(id).orElse(loadFromDb(id));          // always queries
String b = cache.find(id).orElseGet(() -> loadFromDb(id)); // only when empty`,
  },
  {
    id: 'ofnull', label: 'Optional.of(null)',
    intro: 'user.nickname() can be null. Code calls Optional.of(user.nickname()).',
    nodes: [
      { id: 'val', label: 'user.nickname()', sub: 'null' },
      { id: 'of', label: 'Optional.of(value)', sub: 'requires non-null' },
      { id: 'ofn', label: 'Optional.ofNullable(value)', sub: 'null -> empty' },
      OPT,
    ],
    steps: [
      { node: 'val', text: 'The nickname is null.' },
      { node: 'of', text: 'Optional.of checks its argument right away and throws NullPointerException.', kind: 'bad' },
      { node: 'opt', text: 'Optional.of is for values you know are present. It fails fast if they are not.', kind: 'tx' },
      { node: 'ofn', text: 'Optional.ofNullable is the right call here: it returns Optional.empty().', kind: 'ok' },
    ],
    outcome: { text: 'NullPointerException', ok: false, facts: [['Fix', 'Optional.ofNullable(user.nickname())']] },
    code: `Optional.of(user.nickname());          // NullPointerException
Optional.ofNullable(user.nickname());  // Optional.empty`,
  },
  {
    id: 'get', label: 'get() on empty',
    intro: 'repo.findById(42) finds nothing, and the code calls .get() on the result.',
    nodes: [
      { id: 'find', label: 'repo.findById(42)', sub: 'Optional.empty' },
      { id: 'get', label: 'get()', sub: 'no value to return' },
      { id: 'throw', label: 'orElseThrow(() -> new NotFound(42))' },
      OPT,
    ],
    steps: [
      { node: 'find', text: 'No row with id 42, so the repository returns Optional.empty().' },
      { node: 'get', text: 'get() has nothing to return and throws NoSuchElementException: No value present.', kind: 'bad' },
      { node: 'opt', text: 'Calling get() without a check is just a null dereference with a different exception.', kind: 'tx' },
      { node: 'throw', text: 'Better: orElseThrow with your own exception, which a handler can turn into a 404.', kind: 'ok' },
    ],
    outcome: { text: 'NoSuchElementException: No value present', ok: false, facts: [['Fix', 'orElseThrow(() -> new NotFoundException(id))'], ['Java 10+', 'orElseThrow() is the clearer name for get()']] },
    code: `User u = repo.findById(42).get();  // NoSuchElementException

User u = repo.findById(42)
    .orElseThrow(() -> new UserNotFoundException(42));`,
  },
  {
    id: 'flat', label: 'map vs flatMap',
    intro: 'customer.address() already returns Optional<Address>. Compare map(Customer::address) with flatMap(Customer::address).',
    nodes: [
      { id: 'cust', label: 'Optional[customer]' },
      { id: 'map', label: 'map(address)', sub: 'Optional[Optional[addr]]' },
      { id: 'flat', label: 'flatMap(address)', sub: 'Optional[addr]' },
      { id: 'city', label: 'map(city)', sub: 'Optional[Lisbon]' },
      OPT,
    ],
    steps: [
      { node: 'cust', text: 'We start with a present customer.' },
      { node: 'map', text: 'map wraps whatever the function returns. The function already returns an Optional, so we get a box inside a box.', kind: 'warn' },
      { node: 'opt', text: 'flatMap expects a function that returns Optional and does not wrap it again.', kind: 'tx' },
      { node: 'flat', text: 'flatMap gives Optional[address], one level only.', kind: 'ok' },
      { node: 'city', text: 'Now map(Address::city) works normally: Optional[Lisbon].', kind: 'ok' },
    ],
    outcome: { text: 'Optional[Lisbon]', ok: true, facts: [['With map', 'Optional[Optional[...]]'], ['Rule', 'function returns Optional -> use flatMap']] },
    code: `record Customer(String name, Optional<Address> address) { }

customer.map(Customer::address);          // Optional<Optional<Address>>
customer.flatMap(Customer::address)       // Optional<Address>
        .map(Address::city);              // Optional[Lisbon]`,
  },
  {
    id: 'stream', label: 'Optional.stream()',
    intro: 'ids = [1, 2, 3], and only 1 and 3 exist. ids.stream().map(repo::find).flatMap(Optional::stream).toList()',
    nodes: [
      { id: 'ids', label: 'ids', sub: '1, 2, 3' },
      { id: 'find', label: 'map(repo::find)', sub: 'Optional per id' },
      { id: 'flat', label: 'flatMap(Optional::stream)', sub: 'empty -> 0 elements' },
      { id: 'list', label: 'toList()' },
      OPT,
    ],
    steps: [
      { node: 'ids', text: 'Three ids enter the stream.' },
      { node: 'find', text: 'Each id becomes an Optional: [ana], empty, [cy].' },
      { node: 'opt', text: 'Optional.stream() (Java 9) turns a present Optional into a stream of one, and an empty one into an empty stream.', kind: 'tx' },
      { node: 'flat', text: 'flatMap joins those small streams, so the missing id simply disappears.', kind: 'ok' },
      { node: 'list', text: 'Result: [ana, cy]. No filter(isPresent) and no get().', kind: 'ok' },
    ],
    outcome: { text: '[ana, cy]', ok: true, facts: [['Before Java 9', '.filter(Optional::isPresent).map(Optional::get)']] },
    code: `List<String> names = ids.stream()
    .map(repo::find)            // Stream<Optional<String>>
    .flatMap(Optional::stream)  // drops the empties
    .toList();
// [ana, cy]`,
  },
];

export const lesson = {
  prefix: 'op',
  description: 'Java Optional explained: of vs ofNullable, map and flatMap chains, orElse vs orElseGet, orElseThrow, Optional.stream(), and where Optional should and should not be used.',
  versions: ['Java 25', 'since Java 8'],
  basics: {
    what: [
      'Optional<T> is a small container that either holds one non-null value or is empty. It is a way for a method to say in its return type: "there may be no result, and you have to decide what to do then."',
      'It was added in Java 8 so that APIs such as Stream.findFirst() and max() could return "nothing" without returning null. Spring Data repositories use it too: findById returns Optional<T>.',
    ],
    how: [
      'You create one with Optional.of(value) when the value is certainly non-null, Optional.ofNullable(value) when it might be null, or Optional.empty().',
      'You transform it with map, flatMap and filter. Each of these does nothing on an empty Optional, so a chain stops quietly at the first missing value.',
      'At the end, you get the value out with a fallback: orElse(value), orElseGet(supplier), orElseThrow(...), or act on it with ifPresent / ifPresentOrElse.',
      'Optional is a value-based class: compare with equals, never with ==, and do not synchronize on it.',
    ],
    terms: [
      ['of / ofNullable', 'of throws NullPointerException on null; ofNullable turns null into an empty Optional.'],
      ['map / flatMap', 'map wraps the function result (a null result becomes empty). flatMap is for functions that already return an Optional.'],
      ['orElse / orElseGet', 'orElse takes an already computed value. orElseGet takes a supplier that runs only when the Optional is empty.'],
      ['orElseThrow', 'Returns the value or throws: NoSuchElementException with no arguments (Java 10+), or your own exception from a supplier.'],
      ['or / stream / isEmpty', 'Java 9: or(supplier) falls back to another Optional, stream() gives zero or one element. Java 11: isEmpty().'],
      ['OptionalInt, OptionalLong, OptionalDouble', 'Primitive versions that avoid boxing, returned by IntStream.max() and similar.'],
    ],
    example: {
      title: 'Smallest example',
      code: `Optional<User> found = repo.findById(id);

String name = found
    .map(User::displayName)
    .filter(n -> !n.isBlank())
    .orElse("Guest");

found.ifPresentOrElse(
    u -> audit.log("seen " + u.id()),
    () -> audit.log("unknown " + id));`,
    },
    readMore: [
      { title: 'Optional', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/Optional.html', note: 'Java 25 API, with the "since" version of each method' },
      { title: 'OptionalInt', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/OptionalInt.html', note: 'Java 25 API, the primitive version' },
    ],
  },
  sayIt: 'Optional is a return type that makes "no result" explicit, so the caller has to handle it instead of forgetting a null check. I create it with ofNullable when null is possible, chain map, flatMap and filter, which skip everything once it is empty, and finish with orElse for cheap defaults, orElseGet when the default is expensive, or orElseThrow to fail with a meaningful exception. I do not use it for fields, parameters or collections, and I never call get() without knowing a value is there.',
  demoTitle: 'Follow the value through the box',
  demoIntro: 'Pick a scenario and step through what each Optional call does with a value, or with its absence.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Optional scenarios'),
  code: [
    {
      label: 'Unwrapping',
      note: 'isPresent plus get is a null check in disguise. Let the Optional do the branching.',
      bad: { title: 'Check, then get', code: `Optional<User> user = repo.findById(id);
if (user.isPresent()) {
    return user.get().email();
} else {
    throw new UserNotFoundException(id);
}` },
      good: { title: 'One expression', code: `return repo.findById(id)
    .map(User::email)
    .orElseThrow(() -> new UserNotFoundException(id));` },
    },
    {
      label: 'Where to use it',
      note: 'Optional is meant for return values. It is not Serializable and adds an object per field.',
      bad: { title: 'Optional fields and parameters', code: `class Customer {
    private Optional<String> phone;          // not Serializable, may itself be null
}

void notify(Optional<String> phone) { }      // callers now pass null, empty or a value` },
      good: { title: 'Nullable field, Optional getter', code: `class Customer {
    private String phone;                    // may be null inside the class

    Optional<String> phone() {
        return Optional.ofNullable(phone);
    }
}

void notify(String phone) { }               // overload, or check for null` },
    },
    {
      label: 'Java 9+ helpers',
      lang: 'java',
      code: `// or: fall back to another source that also returns Optional
Optional<Price> price = cache.find(sku)
    .or(() -> db.find(sku));

// ifPresentOrElse: act on both cases
price.ifPresentOrElse(
    p -> view.show(p),
    () -> view.showUnavailable());

// stream: drop empties inside a pipeline
List<Price> found = skus.stream()
    .map(cache::find)
    .flatMap(Optional::stream)
    .toList();

// isEmpty (Java 11)
if (price.isEmpty()) metrics.miss();

// Primitive version, no boxing
OptionalInt longest = words.stream().mapToInt(String::length).max();`,
    },
  ],
  misconceptions: [
    { wrong: 'Optional removes NullPointerException from the code base.', right: 'It only documents and handles absence where it is used. Optional.of(null) throws NPE, and an Optional variable can itself be null if someone assigns null to it. Never return null from a method declared to return Optional.' },
    { wrong: 'orElse and orElseGet are the same.', right: 'orElse(x) evaluates x before the call, every time. orElseGet(supplier) only runs the supplier when the Optional is empty. Use orElseGet for database calls, object creation or anything with side effects.' },
    { wrong: 'map on Optional fails if the function returns null.', right: 'map turns a null result into an empty Optional. That is what makes a chain of getters safe.' },
    { wrong: 'Optional is a good type for entity fields and method parameters.', right: 'It was designed as a return type. It is not Serializable, JPA does not map it as a column, and an Optional parameter gives callers three choices (null, empty, value) instead of two.' },
    { wrong: 'Wrapping a collection in Optional is a clean way to say "maybe no results".', right: 'Return an empty collection instead. Optional<List<T>> forces two checks for the same idea.' },
  ],
  followUps: [
    { q: 'Why is Optional not Serializable?', a: 'It was designed only as a return type, not as a stored value. Keeping it non-serializable discourages using it in fields of DTOs and entities. Store the nullable value and expose an Optional from the getter.' },
    { q: 'What does Spring Data return from findById, and how do you turn that into a 404?', a: 'Optional<T>. In the service, call orElseThrow(() -> new NotFoundException(id)) and map that exception to 404 in a @ControllerAdvice or with @ResponseStatus.' },
    { q: 'How do you return the first non-empty result of several lookups?', a: 'Chain or(): cache.find(k).or(() -> db.find(k)).or(() -> remote.find(k)). Each supplier only runs when the previous Optional was empty.' },
    { q: 'Why does IntStream.max() return OptionalInt instead of Optional<Integer>?', a: 'To avoid boxing. OptionalInt holds a primitive int and has getAsInt(), orElse(int) and similar methods.' },
    { q: 'Is it fine to compare Optionals with ==?', a: 'No. Optional is a value-based class: two Optionals with equal content may or may not be the same instance. Use equals, which compares the contained values.' },
  ],
  predict: [
    {
      q: 'What is printed?',
      code: `static String load() {
    System.out.println("load");
    return "default";
}

String a = Optional.of("cached").orElse(load());
String b = Optional.of("cached").orElseGet(() -> load());
System.out.println(a + " " + b);`,
      options: ['load\ncached cached', 'cached cached', 'load\nload\ncached cached', 'load\ndefault cached'],
      answer: 0,
      explain: 'orElse evaluates its argument before the call, so load runs once. orElseGet never calls the supplier because a value is present. Both return "cached".',
    },
    {
      q: 'What is printed?',
      code: `int len = Optional.<String>ofNullable(null)
    .map(String::length)
    .orElse(-1);
boolean present = Optional.of("abc")
    .map(s -> (String) null)
    .isPresent();
System.out.println(len + " " + present);`,
      options: ['NullPointerException', '0 true', '-1 true', '-1 false'],
      answer: 3,
      explain: 'map on an empty Optional is skipped, so the fallback -1 is used. A map function that returns null gives an empty Optional, so isPresent is false.',
    },
    {
      q: 'What is printed?',
      code: `try {
    System.out.println(Optional.of(5)
        .filter(v -> v > 10)
        .orElseThrow());
} catch (NoSuchElementException e) {
    System.out.println(e.getMessage());
}`,
      options: ['5', 'No value present', 'null', 'Optional.empty'],
      answer: 1,
      explain: 'filter empties the Optional because 5 is not above 10. orElseThrow() with no arguments throws NoSuchElementException("No value present").',
    },
  ],
  quiz: [
    {
      q: 'You need the value or a NoSuchElementException. Which method reads best (Java 10+)?',
      options: ['get()', 'orElseThrow()', 'orElse(null)', 'isPresent()'],
      answer: 1,
      explain: 'orElseThrow() behaves like get() but its name says what happens when the value is missing.',
    },
    {
      q: 'Where is Optional intended to be used?',
      options: ['Entity fields', 'Method parameters', 'Elements of a List', 'Return types that may have no result'],
      answer: 3,
      explain: 'It was designed as a return type. Fields and parameters should stay plain, possibly null, values.',
    },
    {
      q: 'Optional.of("a").map(s -> null) gives what?',
      options: ['Optional.empty', 'NullPointerException', 'Optional[null]', 'NoSuchElementException'],
      answer: 0,
      explain: 'map wraps the result with ofNullable, so a null result means empty. An Optional can never hold null.',
    },
    {
      q: 'IntStream.of(3, 9).max() returns which type?',
      options: ['Optional<Integer>', 'int', 'OptionalInt', 'Integer'],
      answer: 2,
      explain: 'Primitive streams return OptionalInt, OptionalLong or OptionalDouble to avoid boxing.',
    },
    {
      q: 'A function already returns Optional<Address>. How do you apply it to an Optional<Customer>?',
      options: ['map', 'flatMap', 'filter', 'or'],
      answer: 1,
      explain: 'map would give Optional<Optional<Address>>. flatMap does not wrap the result again.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
