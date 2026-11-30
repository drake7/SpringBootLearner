// Data: JPA mapping and relationships. The demo follows how a mapping decision turns into SQL:
// owning sides, id generation, default fetch types, enum storage, orphan removal, and equals/hashCode.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const MAP = { id: 'map', lane: 'side', label: 'Mapping metadata', sub: 'what Hibernate reads from your annotations' };

const SCENARIOS = [
  {
    id: 'owning', label: 'Only the inverse side set',
    intro: 'Order has @OneToMany(mappedBy = "order") items; Item has @ManyToOne order. Code: order.getItems().add(item) but never item.setOrder(order). Then commit.',
    nodes: [
      { id: 'add', label: 'order.getItems().add(item)', sub: 'inverse side' },
      { id: 'owner', label: 'item.order', sub: 'still null' },
      { id: 'flush', label: 'flush', sub: 'reads the owning side' },
      { id: 'sql', label: 'INSERT item (order_id = null)' },
      { id: 'fix', label: 'order.addItem(item)', sub: 'sets both sides' },
      MAP,
    ],
    steps: [
      { node: 'add', text: 'The item is added to the Order\'s collection in Java.' },
      { node: 'owner', text: 'The Item\'s order field was never set.', kind: 'warn' },
      { node: 'map', text: 'mappedBy means "the other side owns this relationship". The foreign key lives in the item table and is written from Item.order.', kind: 'tx' },
      { node: 'flush', text: 'At flush, Hibernate ignores the inverse collection when writing the foreign key.' },
      { node: 'sql', text: 'The item is stored with order_id = null, or fails if the column is NOT NULL.', kind: 'bad' },
      { node: 'fix', text: 'Use a helper method on the parent that updates both sides, so Java and the database agree.', kind: 'ok' },
    ],
    outcome: { text: 'order_id saved as null', ok: false, facts: [['Owning side', 'the @ManyToOne (has the foreign key)'], ['Inverse side', 'mappedBy, ignored for writes']] },
    code: `@Entity class Order {
    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Item> items = new ArrayList<>();

    public void addItem(Item i)    { items.add(i); i.setOrder(this); }
    public void removeItem(Item i) { items.remove(i); i.setOrder(null); }
}

@Entity class Item {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Order order;     // owning side: writes order_id
}`,
  },
  {
    id: 'identity', label: 'IDENTITY vs SEQUENCE ids',
    intro: 'An import persists 1,000 items with hibernate.jdbc.batch_size=50. Compare @GeneratedValue(strategy = IDENTITY) with a SEQUENCE generator (allocationSize 50).',
    nodes: [
      { id: 'persist', label: 'persist(item)', sub: 'needs an id now' },
      { id: 'ident', label: 'IDENTITY', sub: 'INSERT at once to get the id' },
      { id: 'seq', label: 'SEQUENCE, pooled', sub: '1 nextval per 50 ids' },
      { id: 'batch', label: 'batched INSERTs', sub: '20 round trips' },
      MAP,
    ],
    steps: [
      { node: 'persist', text: 'A managed entity must have an id, because the persistence context is keyed by id.' },
      { node: 'ident', text: 'With IDENTITY, only the database knows the id, so Hibernate must run the INSERT right away for each entity. JDBC insert batching is impossible.', kind: 'warn' },
      { node: 'map', text: 'With a sequence, Hibernate can get ids before inserting.', kind: 'tx' },
      { node: 'seq', text: 'The pooled optimizer reserves 50 ids per call to the sequence.', kind: 'ok' },
      { node: 'batch', text: 'INSERTs wait until flush and are sent 50 at a time: 1,000 rows in 20 batches plus 20 sequence calls.', kind: 'ok' },
    ],
    outcome: { text: 'IDENTITY disables insert batching', ok: false, facts: [['IDENTITY', '1,000 single INSERTs'], ['SEQUENCE (50)', '20 batches + 20 sequence calls']] },
    code: `@Id
@GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "item_seq")
@SequenceGenerator(name = "item_seq", sequenceName = "item_seq", allocationSize = 50)
private Long id;   // the DB sequence must INCREMENT BY 50 to match`,
  },
  {
    id: 'eager', label: 'Default fetch type',
    intro: 'Item has @ManyToOne Order order with no fetch attribute. A JPQL query loads 100 items that belong to 100 different orders.',
    nodes: [
      { id: 'query', label: 'select i from Item i', sub: '1 SELECT' },
      { id: 'default', label: '@ManyToOne default', sub: 'EAGER' },
      { id: 'extra', label: 'load each order', sub: '100 more SELECTs' },
      { id: 'fix', label: 'fetch = LAZY', sub: 'join fetch when needed' },
      MAP,
    ],
    steps: [
      { node: 'query', text: 'The JPQL query selects only items.' },
      { node: 'map', text: 'To-one associations (@ManyToOne, @OneToOne) are EAGER by default. To-many ones are LAZY.', kind: 'tx' },
      { node: 'default', text: 'EAGER means the order must be loaded too, but the query did not join it.', kind: 'warn' },
      { node: 'extra', text: 'So Hibernate loads each order with its own SELECT: 1 + 100 queries. That is the N+1 problem.', kind: 'bad' },
      { node: 'fix', text: 'Mark to-one associations LAZY and fetch them explicitly in the queries that need them.', kind: 'ok' },
    ],
    outcome: { text: '101 SELECTs', ok: false, facts: [['EAGER by default', '@ManyToOne, @OneToOne'], ['LAZY by default', '@OneToMany, @ManyToMany']] },
    code: `@ManyToOne(fetch = FetchType.LAZY)       // say it explicitly
private Order order;

@Query("select i from Item i join fetch i.order where i.sku = :sku")
List<Item> findWithOrder(String sku);`,
  },
  {
    id: 'ordinal', label: 'Enum stored as a number',
    intro: 'enum Status { NEW, PAID, SHIPPED } is mapped with plain @Enumerated (ORDINAL). A developer adds CANCELLED between NEW and PAID.',
    nodes: [
      { id: 'old', label: 'existing rows', sub: 'status = 1 (PAID)' },
      { id: 'change', label: 'new enum order', sub: 'NEW, CANCELLED, PAID, SHIPPED' },
      { id: 'read', label: 'read row', sub: '1 → CANCELLED' },
      { id: 'fix', label: 'EnumType.STRING', sub: 'stores the name' },
      MAP,
    ],
    steps: [
      { node: 'old', text: 'The database stores each status as its position: PAID was 1.' },
      { node: 'change', text: 'Inserting a constant shifts every later position by one.', kind: 'warn' },
      { node: 'map', text: 'ORDINAL is the default for @Enumerated. Nothing checks that positions keep their meaning.', kind: 'tx' },
      { node: 'read', text: 'Every paid order now reads as CANCELLED. No error, just wrong data.', kind: 'bad' },
      { node: 'fix', text: 'Store the name with EnumType.STRING, or a stable code with an AttributeConverter.', kind: 'ok' },
    ],
    outcome: { text: 'Paid orders read as CANCELLED', ok: false, facts: [['Fix', '@Enumerated(EnumType.STRING)'], ['Stable codes', 'AttributeConverter<Status, String>']] },
    code: `@Enumerated(EnumType.STRING)    // 'PAID', not 1
@Column(length = 20)
private Status status;`,
  },
  {
    id: 'orphan', label: 'Remove an item from the list',
    intro: 'order.removeItem(item) inside a transaction. The @OneToMany has cascade = ALL and orphanRemoval = true.',
    nodes: [
      { id: 'remove', label: 'order.removeItem(item)', sub: 'both sides updated' },
      { id: 'orphan', label: 'orphanRemoval = true', sub: 'item has no parent' },
      { id: 'delete', label: 'DELETE item' },
      { id: 'without', label: 'without orphanRemoval', sub: 'UPDATE order_id = null' },
      MAP,
    ],
    steps: [
      { node: 'remove', text: 'The item leaves the collection and its order field is set to null.' },
      { node: 'map', text: 'orphanRemoval says an item cannot live without its order.', kind: 'tx' },
      { node: 'orphan', text: 'At flush, Hibernate sees the item has been removed from its parent.' },
      { node: 'delete', text: 'It deletes the item row.', kind: 'ok' },
      { node: 'without', text: 'Without orphanRemoval, the row stays and its order_id is set to null (or the flush fails on a NOT NULL column).', kind: 'warn' },
    ],
    outcome: { text: 'DELETE item', ok: true, facts: [['cascade = REMOVE', 'deletes children when the parent is deleted'], ['orphanRemoval', 'also deletes a child removed from the collection']] },
    code: `@OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
private List<Item> items = new ArrayList<>();

@Transactional
void dropItem(long orderId, long itemId) {
    Order o = orders.findById(orderId).orElseThrow();
    o.removeItem(o.item(itemId));     // DELETE item at flush
}`,
  },
  {
    id: 'hash', label: 'equals/hashCode on the id',
    intro: 'Item.equals and hashCode use the generated id. A new item (id null) is added to a HashSet, then persisted. Then set.contains(item)?',
    nodes: [
      { id: 'add', label: 'set.add(item)', sub: 'hash of id = null' },
      { id: 'persist', label: 'persist + flush', sub: 'id = 42' },
      { id: 'lookup', label: 'set.contains(item)', sub: 'hash of 42' },
      { id: 'miss', label: 'false', sub: 'wrong bucket' },
      { id: 'fix', label: 'stable equality', sub: 'natural key, or constant hashCode' },
      MAP,
    ],
    steps: [
      { node: 'add', text: 'The HashSet stores the item in the bucket for the hash of a null id.' },
      { node: 'persist', text: 'Persisting assigns id 42. The object changed its hash code while inside a set.', kind: 'warn' },
      { node: 'lookup', text: 'contains looks in the bucket for the hash of 42.' },
      { node: 'miss', text: 'The item is there, in the old bucket, but contains returns false and remove does nothing.', kind: 'bad' },
      { node: 'map', text: 'Hibernate does not require equals/hashCode, but sets of entities and detached copies do.', kind: 'tx' },
      { node: 'fix', text: 'Use a natural business key (like a SKU) or compare ids with a hashCode that stays constant for the class.', kind: 'ok' },
    ],
    outcome: { text: 'contains() is false', ok: false, facts: [['Rule', 'hashCode must not change while in a set'], ['Common choice', 'equals on id when non-null, hashCode = getClass().hashCode()']] },
    code: `@Override public boolean equals(Object o) {
    return this == o
        || (o instanceof Item other && id != null && id.equals(other.id));
}
@Override public int hashCode() {
    return Item.class.hashCode();   // constant: safe before and after persist
}`,
  },
];

export const lesson = {
  prefix: 'jm',
  description: 'JPA mapping explained: entities and ids, IDENTITY vs SEQUENCE generation, owning and inverse sides, default fetch types, cascade and orphanRemoval, enums, embeddables, inheritance, and equals/hashCode for entities.',
  versions: ['Spring Boot 4.x', 'Hibernate 7', 'Jakarta Persistence 3.2'],
  basics: {
    what: [
      'JPA mapping describes how a Java class corresponds to tables: which class is an entity, which field is the id, how columns are named and typed, and how entities refer to each other.',
      'Hibernate reads these annotations at startup and uses them to generate every INSERT, UPDATE, SELECT and join. Most JPA performance and data bugs are mapping decisions made early and forgotten.',
    ],
    how: [
      '@Entity marks a class, @Id its primary key, and @GeneratedValue how keys are created. Each persistent field becomes a column; @Column, @Enumerated, @Embedded and converters control how.',
      'Relationships are @ManyToOne, @OneToMany, @OneToOne and @ManyToMany. In a bidirectional relationship one side owns it, the side with the foreign key, and the other side says mappedBy.',
      'To-one associations are EAGER by default and to-many are LAZY. Most teams make everything LAZY and fetch explicitly per query.',
      'cascade passes operations such as persist and remove from parent to child. orphanRemoval deletes a child that is removed from its parent\'s collection.',
      'Inheritance can be mapped as SINGLE_TABLE (one table, a discriminator column), JOINED (a table per class, joined), or TABLE_PER_CLASS. @MappedSuperclass shares fields without being an entity itself.',
    ],
    terms: [
      ['Owning side', 'The side whose field is written to the foreign key column. For one-to-many, the @ManyToOne side.'],
      ['mappedBy', 'Marks the inverse side, which mirrors the owner and is ignored for writes.'],
      ['IDENTITY', 'The database assigns the id on INSERT. Simple, but forces immediate inserts and prevents insert batching.'],
      ['SEQUENCE', 'Ids come from a database sequence, ideally pooled (allocationSize). Works with batching.'],
      ['@Embeddable', 'A value type, like Address or Money, stored in the owning entity\'s table.'],
      ['orphanRemoval', 'Deletes a child row when the child is removed from the parent\'s collection.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Entity
@Table(name = "orders")
class Order {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
    private Long id;

    @Enumerated(EnumType.STRING)
    private Status status;

    @Embedded
    private Address shipTo;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<Item> items = new ArrayList<>();
}

@Entity
class Item {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    private Order order;
}`,
    },
    readMore: [
      { title: 'Jakarta Persistence 3.2', url: 'https://jakarta.ee/specifications/persistence/3.2/', note: 'the specification: mapping annotations and defaults' },
      { title: 'Hibernate ORM 7.0 User Guide', url: 'https://docs.hibernate.org/orm/7.0/userguide/html_single/', note: 'see Domain Model: identifiers, associations, inheritance' },
      { title: 'SQL databases in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/data/sql.html', note: 'Spring Boot reference: JPA and Hibernate setup' },
    ],
  },
  sayIt: 'A JPA mapping tells Hibernate how classes map to tables. In a bidirectional relationship the @ManyToOne side owns the foreign key and the collection side uses mappedBy, so I keep both sides in sync with helper methods. I make associations LAZY, because to-one defaults to EAGER and causes extra queries, and fetch per use case. I prefer pooled SEQUENCE ids over IDENTITY so inserts can be batched, store enums as strings, use cascade and orphanRemoval only for true parent-child aggregates, and write equals and hashCode so they stay stable before and after persist.',
  demoTitle: 'See what a mapping does',
  demoIntro: 'Pick a scenario and step through how one mapping decision turns into SQL, or into a bug.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'JPA mapping scenarios'),
  code: [
    {
      label: 'Many-to-many',
      note: '@ManyToMany hides the join table, so you cannot add columns to it later. A join entity is easier to evolve.',
      bad: { title: 'Plain @ManyToMany with a List', code: `@ManyToMany
private List<Tag> tags;
// no place for "added_at" or "added_by"
// removing one tag from a List can delete and reinsert all rows` },
      good: { title: 'Join entity', code: `@Entity
class ArticleTag {
    @EmbeddedId ArticleTagId id;
    @ManyToOne(fetch = LAZY) @MapsId("articleId") Article article;
    @ManyToOne(fetch = LAZY) @MapsId("tagId")     Tag tag;
    Instant addedAt;
}` },
    },
    {
      label: 'Cascades',
      note: 'Cascade only inside an aggregate. A Customer does not own the Country it lives in.',
      bad: { title: 'Cascade ALL to a shared entity', code: `@ManyToOne(cascade = CascadeType.ALL)
private Country country;
// deleting a customer tries to delete the country,
// which every other customer still references` },
      good: { title: 'Cascade from parent to owned children only', code: `@ManyToOne(fetch = FetchType.LAZY)
private Country country;                       // no cascade

@OneToMany(mappedBy = "customer", cascade = CascadeType.ALL, orphanRemoval = true)
private List<Address> addresses = new ArrayList<>();` },
    },
    {
      label: 'Value types and inheritance',
      lang: 'java',
      code: `@Embeddable
record Money(long cents, String currency) { }   // records work as embeddables

@Entity
class Invoice {
    @Embedded
    @AttributeOverride(name = "cents", column = @Column(name = "total_cents"))
    private Money total;

    @Convert(converter = YearMonthConverter.class)
    private YearMonth period;
}

@Entity
@Inheritance(strategy = InheritanceType.SINGLE_TABLE)
@DiscriminatorColumn(name = "kind")
abstract class Payment { @Id @GeneratedValue Long id; long cents; }

@Entity @DiscriminatorValue("CARD") class CardPayment extends Payment { String last4; }
@Entity @DiscriminatorValue("BANK") class BankPayment extends Payment { String iban; }`,
    },
  ],
  misconceptions: [
    { wrong: 'Adding a child to the parent\'s collection is enough to save the relationship.', right: 'Only the owning side, usually the @ManyToOne, is written. Set both sides, ideally through a helper method on the parent.' },
    { wrong: 'All associations are lazy by default.', right: '@ManyToOne and @OneToOne are EAGER by default. Mark them LAZY explicitly.' },
    { wrong: 'IDENTITY is the best id strategy because it is the simplest.', right: 'It forces Hibernate to insert immediately to learn the id, which disables JDBC insert batching. A pooled sequence is faster for bulk inserts.' },
    { wrong: 'cascade = REMOVE and orphanRemoval do the same thing.', right: 'REMOVE deletes children when the parent is deleted. orphanRemoval also deletes a child that is just removed from the collection.' },
    { wrong: 'Lombok @Data is fine on entities.', right: 'Its equals, hashCode and toString touch every field, including lazy associations, which can trigger queries, LazyInitializationException or infinite recursion between parent and child.' },
  ],
  followUps: [
    { q: 'SINGLE_TABLE, JOINED or TABLE_PER_CLASS?', a: 'SINGLE_TABLE is fastest (no joins) but subclass columns must be nullable. JOINED is normalized and allows NOT NULL per subclass, at the cost of joins. TABLE_PER_CLASS makes polymorphic queries use UNION, so it is rarely the right choice.' },
    { q: 'What is the difference between @MappedSuperclass and an entity superclass?', a: '@MappedSuperclass only shares mapped fields such as id and audit columns; it has no table and cannot be queried. An entity superclass takes part in an inheritance strategy and polymorphic queries.' },
    { q: 'How do you map a composite primary key?', a: 'With an @Embeddable key class used as @EmbeddedId, or with @IdClass. The key class needs equals and hashCode. @MapsId links key parts to @ManyToOne associations.' },
    { q: 'What is a natural id?', a: 'A business key such as an ISBN or email that is unique and rarely changes. Hibernate\'s @NaturalId lets you load by it efficiently, and it is a good basis for equals and hashCode.' },
    { q: 'When do you use an AttributeConverter?', a: 'To store a type JPA does not know, or to store a known type differently: an enum as a stable code, a YearMonth as a string, or a value object as a single column.' },
  ],
  quiz: [
    {
      q: 'In a bidirectional @OneToMany / @ManyToOne, which side writes the foreign key?',
      options: ['The @OneToMany side', 'The @ManyToOne side', 'Both sides', 'Whichever was changed last'],
      answer: 1,
      explain: 'The @ManyToOne side owns the relationship. The collection side has mappedBy.',
    },
    {
      q: 'What is the default fetch type of @ManyToOne?',
      options: ['LAZY', 'It depends on the database', 'There is no default', 'EAGER'],
      answer: 3,
      explain: 'To-one associations default to EAGER, to-many to LAZY.',
    },
    {
      q: 'Why can IDENTITY ids hurt bulk inserts?',
      options: ['Hibernate must INSERT immediately to learn each id, so inserts cannot be batched', 'They are slower to compare', 'They overflow quickly', 'They require a sequence'],
      answer: 0,
      explain: 'Use a pooled SEQUENCE when batching matters.',
    },
    {
      q: 'A plain @Enumerated field stores what by default?',
      options: ['The enum name', 'A hash of the name', 'The ordinal position', 'A foreign key to an enum table'],
      answer: 2,
      explain: 'ORDINAL is the default, which breaks when constants are reordered. Use EnumType.STRING.',
    },
    {
      q: 'An item is removed from order.items. With orphanRemoval = true, what happens at flush?',
      options: ['Nothing', 'The item row is deleted', 'The order is deleted', 'An exception is thrown'],
      answer: 1,
      explain: 'orphanRemoval deletes children that no longer belong to the parent.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
