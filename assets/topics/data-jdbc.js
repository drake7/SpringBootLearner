// Data: JDBC fundamentals. The demo follows one query from the connection pool through a
// PreparedStatement and a ResultSet and back, then shows the classic failures: SQL injection,
// leaked connections, auto-commit in the middle of a transfer, row-by-row inserts, and empty results.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DB = { id: 'db', lane: 'side', label: 'Database', sub: 'parses, plans, executes, returns rows' };

const SCENARIOS = [
  {
    id: 'prepared', label: 'One query, end to end',
    intro: 'Find the customers in city ?, with try-with-resources: Connection, PreparedStatement, ResultSet.',
    nodes: [
      { id: 'pool', label: 'dataSource.getConnection()', sub: 'borrow from pool' },
      { id: 'ps', label: 'prepareStatement(sql)', sub: 'where city = ?' },
      { id: 'bind', label: 'setString(1, "Pune")' },
      { id: 'rs', label: 'ResultSet', sub: 'next() row by row' },
      { id: 'close', label: 'close()', sub: 'connection back to pool' },
      DB,
    ],
    steps: [
      { node: 'pool', text: 'The DataSource hands out a connection from the pool. No new TCP connection is opened.' },
      { node: 'ps', text: 'The SQL text has a ? placeholder. The structure of the query is fixed here.' },
      { node: 'bind', text: 'The value is sent separately from the SQL, as data. It can never change the query\'s structure.', kind: 'ok' },
      { node: 'db', text: 'The database executes the statement and streams rows back in batches (the fetch size).', kind: 'tx' },
      { node: 'rs', text: 'rs.next() moves the cursor; rs.getString("name") reads a column of the current row.', kind: 'ok' },
      { node: 'close', text: 'try-with-resources closes ResultSet, statement and connection in reverse order. For a pooled connection, close() means "give it back".', kind: 'ok' },
    ],
    outcome: { text: '2 rows', ok: true, facts: [['Connections opened', '0 (borrowed)'], ['Closed by', 'try-with-resources']] },
    code: `String sql = "select id, name from customer where city = ?";
try (Connection con = dataSource.getConnection();
     PreparedStatement ps = con.prepareStatement(sql)) {
    ps.setString(1, "Pune");
    try (ResultSet rs = ps.executeQuery()) {
        while (rs.next()) {
            list.add(new Customer(rs.getLong("id"), rs.getString("name")));
        }
    }
}`,
  },
  {
    id: 'injection', label: 'String concatenation',
    intro: 'A search box value is concatenated into the SQL. A user types:  x\' OR \'1\'=\'1',
    nodes: [
      { id: 'input', label: 'user input', sub: "x' OR '1'='1" },
      { id: 'concat', label: 'SQL built by +', sub: "where name = 'x' OR '1'='1'" },
      { id: 'exec', label: 'statement.executeQuery' },
      { id: 'leak', label: 'every row returned' },
      { id: 'fix', label: 'PreparedStatement', sub: 'value bound as data' },
      DB,
    ],
    steps: [
      { node: 'input', text: 'The input contains a quote, which ends the string literal early.', kind: 'warn' },
      { node: 'concat', text: 'After concatenation, the input has become part of the SQL: OR \'1\'=\'1\' is always true.', kind: 'bad' },
      { node: 'exec', text: 'The database cannot tell which part came from the user.' },
      { node: 'db', text: 'It runs exactly what it received.', kind: 'tx' },
      { node: 'leak', text: 'The query returns every customer. Other inputs could update or delete data.', kind: 'bad' },
      { node: 'fix', text: 'With a ? placeholder and setString, the whole input is just a name to compare with. No row matches.', kind: 'ok' },
    ],
    outcome: { text: 'All customers returned', ok: false, facts: [['Fix', 'placeholders, never string concatenation'], ['Cannot be bound', 'table or column names: use an allow-list']] },
    code: `// Vulnerable
String sql = "select * from customer where name = '" + name + "'";
ResultSet rs = con.createStatement().executeQuery(sql);

// Safe
PreparedStatement ps = con.prepareStatement(
    "select * from customer where name = ?");
ps.setString(1, name);`,
  },
  {
    id: 'leak', label: 'Connection never closed',
    intro: 'A method gets a connection and closes it at the end, but not in finally. The query throws for a bad input. The pool has 10 connections.',
    nodes: [
      { id: 'get', label: 'getConnection()', sub: '1 of 10 in use' },
      { id: 'throw', label: 'executeQuery throws', sub: 'close() skipped' },
      { id: 'repeat', label: '10 such requests', sub: '10 of 10 in use' },
      { id: 'wait', label: 'next getConnection()', sub: 'waits 30 s' },
      { id: 'fail', label: 'pool exhausted' },
      DB,
    ],
    steps: [
      { node: 'get', text: 'The request borrows a connection.' },
      { node: 'throw', text: 'An exception jumps past con.close(). The connection is never returned.', kind: 'bad' },
      { node: 'repeat', text: 'After ten bad requests, every connection in the pool is leaked.', kind: 'bad' },
      { node: 'db', text: 'The database still sees ten idle sessions. Nothing looks wrong from its side.', kind: 'tx' },
      { node: 'wait', text: 'Every new request waits for a free connection until connectionTimeout.', kind: 'warn' },
      { node: 'fail', text: 'SQLTransientConnectionException: Connection is not available, request timed out after 30000ms. The whole service is down.', kind: 'bad' },
    ],
    outcome: { text: 'Pool exhausted', ok: false, facts: [['Fix', 'try-with-resources, or JdbcTemplate/JdbcClient'], ['Detect', 'HikariCP leakDetectionThreshold']] },
    code: `// Leaks on exception
Connection con = dataSource.getConnection();
PreparedStatement ps = con.prepareStatement(sql);
ResultSet rs = ps.executeQuery();      // throws -> close() never runs
con.close();

// Always returned
try (Connection con = dataSource.getConnection();
     PreparedStatement ps = con.prepareStatement(sql);
     ResultSet rs = ps.executeQuery()) { ... }`,
  },
  {
    id: 'autocommit', label: 'Transfer with auto-commit on',
    intro: 'Transfer 100 from account A to B with two UPDATE statements. The connection is in its default auto-commit mode. The second UPDATE fails.',
    nodes: [
      { id: 'debit', label: 'UPDATE A - 100', sub: 'committed at once' },
      { id: 'credit', label: 'UPDATE B + 100', sub: 'fails' },
      { id: 'state', label: 'A lost 100, B got nothing' },
      { id: 'tx', label: 'setAutoCommit(false)', sub: 'commit or rollback' },
      DB,
    ],
    steps: [
      { node: 'debit', text: 'In auto-commit mode, every statement is its own transaction. The debit is committed immediately.', kind: 'warn' },
      { node: 'credit', text: 'The credit fails, for example on a constraint or a lost connection.', kind: 'bad' },
      { node: 'db', text: 'There is nothing to roll back: the debit is already durable.', kind: 'tx' },
      { node: 'state', text: 'Money has disappeared.', kind: 'bad' },
      { node: 'tx', text: 'Turn auto-commit off, run both statements, then commit. On any exception, rollback undoes the debit too.', kind: 'ok' },
    ],
    outcome: { text: 'Debit kept, credit missing', ok: false, facts: [['Fix', 'one transaction: setAutoCommit(false), commit, rollback'], ['In Spring', '@Transactional does this for you']] },
    code: `con.setAutoCommit(false);
try {
    debit.executeUpdate();
    credit.executeUpdate();
    con.commit();
} catch (SQLException e) {
    con.rollback();
    throw e;
} finally {
    con.setAutoCommit(true);   // pooled connections are reused
}`,
  },
  {
    id: 'batch', label: 'Insert 10,000 rows',
    intro: 'An import inserts 10,000 rows. Version 1 calls executeUpdate per row. Version 2 uses addBatch and executeBatch every 1,000 rows.',
    nodes: [
      { id: 'loop', label: 'executeUpdate per row', sub: '10,000 round trips' },
      { id: 'add', label: 'addBatch()', sub: 'queued on the client' },
      { id: 'exec', label: 'executeBatch()', sub: 'every 1,000 rows' },
      { id: 'done', label: 'one transaction', sub: 'commit at the end' },
      DB,
    ],
    steps: [
      { node: 'loop', text: 'One network round trip per row. With 1 ms latency, that is 10 seconds of pure waiting.', kind: 'warn' },
      { node: 'add', text: 'addBatch keeps the bound parameters on the client instead of sending them.' },
      { node: 'exec', text: 'executeBatch sends 1,000 rows at once and returns one update count per row.', kind: 'ok' },
      { node: 'db', text: 'The database receives 10 requests instead of 10,000.', kind: 'tx' },
      { node: 'done', text: 'Run the batches with auto-commit off and commit once, so a failure halfway leaves nothing half-imported.', kind: 'ok' },
    ],
    outcome: { text: '10 round trips', ok: true, facts: [['Row by row', '10,000 round trips'], ['In Spring', 'jdbcTemplate.batchUpdate(sql, args)']] },
    code: `try (PreparedStatement ps = con.prepareStatement(
        "insert into price(sku, cents) values (?, ?)")) {
    int n = 0;
    for (Price p : prices) {
        ps.setString(1, p.sku());
        ps.setLong(2, p.cents());
        ps.addBatch();
        if (++n % 1000 == 0) ps.executeBatch();
    }
    ps.executeBatch();          // the rest
}`,
  },
  {
    id: 'empty', label: 'Query for one row, none found',
    intro: 'jdbcTemplate.queryForObject("select name from customer where id = ?", String.class, 42), and customer 42 does not exist.',
    nodes: [
      { id: 'call', label: 'queryForObject(...)', sub: 'expects exactly 1 row' },
      { id: 'rows', label: 'result', sub: '0 rows' },
      { id: 'ex', label: 'EmptyResultDataAccessException' },
      { id: 'client', label: 'JdbcClient ... .optional()', sub: 'Optional.empty()' },
      DB,
    ],
    steps: [
      { node: 'call', text: 'queryForObject is meant for queries that always return exactly one row.' },
      { node: 'db', text: 'The query returns no rows.', kind: 'tx' },
      { node: 'rows', text: 'Zero rows is a different size than expected.', kind: 'warn' },
      { node: 'ex', text: 'Spring throws EmptyResultDataAccessException, a subclass of IncorrectResultSizeDataAccessException. It is unchecked.', kind: 'bad' },
      { node: 'client', text: 'For a row that may not exist, JdbcClient\'s query(...).optional() returns Optional.empty() instead.', kind: 'ok' },
    ],
    outcome: { text: 'EmptyResultDataAccessException', ok: false, facts: [['Two rows', 'IncorrectResultSizeDataAccessException'], ['Optional result', 'jdbcClient.sql(...).param(id).query(String.class).optional()']] },
    code: `// Throws when there is no row
String name = jdbcTemplate.queryForObject(
    "select name from customer where id = ?", String.class, 42);

// Optional when the row may be missing (Spring 6.1+)
Optional<String> name = jdbcClient
    .sql("select name from customer where id = ?")
    .param(42)
    .query(String.class)
    .optional();`,
  },
];

export const lesson = {
  prefix: 'jd',
  description: 'JDBC fundamentals explained: DataSource and connection pools, PreparedStatement and SQL injection, ResultSet, closing resources, transactions with auto-commit, batching, and Spring\'s JdbcTemplate and JdbcClient.',
  versions: ['Java 25', 'Spring Framework 7', 'Spring Boot 4.x'],
  basics: {
    what: [
      'JDBC is the standard Java API for talking to relational databases. Every database ships a JDBC driver, and your code uses the same interfaces for all of them: DataSource, Connection, PreparedStatement and ResultSet.',
      'JPA, Spring Data and most other data tools are built on top of JDBC. When something goes wrong with them (a slow query, an exhausted pool, a missing transaction), you are usually looking at a JDBC problem.',
    ],
    how: [
      'A DataSource gives you connections. In a Spring Boot app it is a connection pool (HikariCP), so getConnection() borrows an open connection and close() returns it.',
      'A PreparedStatement holds SQL with ? placeholders. You bind values with setString, setLong and so on, then call executeQuery (returns a ResultSet) or executeUpdate (returns a row count).',
      'A ResultSet is a cursor over the rows. next() moves to the next row and returns false at the end; getters read columns by name or index.',
      'A connection starts in auto-commit mode: each statement is committed on its own. For several statements that must succeed together, turn it off and call commit or rollback.',
      'Spring\'s JdbcTemplate and JdbcClient do the boilerplate: they borrow and return connections, close resources, join Spring transactions, and translate SQLException into unchecked DataAccessExceptions.',
    ],
    terms: [
      ['DataSource', 'A factory for connections, usually backed by a pool. Preferred over DriverManager.'],
      ['PreparedStatement', 'Precompiled SQL with ? parameters. Values are sent as data, which prevents SQL injection.'],
      ['ResultSet', 'The rows returned by a query, read with a forward-moving cursor.'],
      ['Auto-commit', 'The default mode where each statement is its own transaction.'],
      ['Batch', 'addBatch / executeBatch: send many parameter sets in one round trip.'],
      ['DataAccessException', 'Spring\'s unchecked exception hierarchy that replaces SQLException, with subtypes such as DuplicateKeyException.'],
    ],
    example: {
      title: 'Smallest example (Spring JdbcClient)',
      code: `record Customer(long id, String name, String city) { }

@Repository
class CustomerDao {
    private final JdbcClient jdbc;
    CustomerDao(JdbcClient jdbc) { this.jdbc = jdbc; }

    List<Customer> inCity(String city) {
        return jdbc.sql("select id, name, city from customer where city = :city")
                   .param("city", city)
                   .query(Customer.class)
                   .list();
    }

    int rename(long id, String name) {
        return jdbc.sql("update customer set name = ? where id = ?")
                   .params(name, id)
                   .update();
    }
}`,
    },
    readMore: [
      { title: 'Data access with JDBC', url: 'https://docs.spring.io/spring-framework/reference/data-access/jdbc.html', note: 'Spring Framework reference' },
      { title: 'JdbcTemplate and JdbcClient', url: 'https://docs.spring.io/spring-framework/reference/data-access/jdbc/core.html', note: 'Spring Framework reference' },
      { title: 'Batch operations', url: 'https://docs.spring.io/spring-framework/reference/data-access/jdbc/advanced.html', note: 'Spring Framework reference' },
      { title: 'PreparedStatement', url: 'https://docs.oracle.com/en/java/javase/25/docs/api/java.sql/java/sql/PreparedStatement.html', note: 'Java 25 API' },
    ],
  },
  sayIt: 'JDBC is the low-level API under every Java data tool. I get connections from a pooled DataSource and always return them with try-with-resources, use PreparedStatement with placeholders so input can never change the SQL, and read rows through a ResultSet cursor. Connections auto-commit each statement by default, so work that must be atomic runs with auto-commit off and an explicit commit or rollback. For bulk writes I batch. In Spring I use JdbcClient or JdbcTemplate, which handle resources, join @Transactional transactions, and translate SQLException into DataAccessException.',
  demoTitle: 'Follow a query through JDBC',
  demoIntro: 'Pick a scenario and step through what happens between your code, the connection pool and the database.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'JDBC scenarios'),
  code: [
    {
      label: 'Plain JDBC vs JdbcClient',
      note: 'Spring removes the resource handling and the checked exceptions, not the SQL.',
      bad: { title: 'Hand-written JDBC', code: `List<Customer> inCity(String city) throws SQLException {
    List<Customer> out = new ArrayList<>();
    try (Connection con = ds.getConnection();
         PreparedStatement ps = con.prepareStatement(
             "select id, name, city from customer where city = ?")) {
        ps.setString(1, city);
        try (ResultSet rs = ps.executeQuery()) {
            while (rs.next()) {
                out.add(new Customer(rs.getLong(1), rs.getString(2), rs.getString(3)));
            }
        }
    }
    return out;
}` },
      good: { title: 'JdbcClient', code: `List<Customer> inCity(String city) {
    return jdbc.sql("select id, name, city from customer where city = ?")
               .param(city)
               .query(Customer.class)     // maps columns to record components
               .list();
}` },
    },
    {
      label: 'Dynamic sorting safely',
      note: 'Placeholders only work for values. Identifiers such as column names need an allow-list.',
      bad: { title: 'Column name from the request', code: `String sql = "select * from orders order by " + sortParam;
// sortParam = "id; drop table orders" -> injection` },
      good: { title: 'Allow-list', code: `private static final Map<String, String> SORT = Map.of(
    "date", "created_at", "total", "total_cents");

String column = SORT.getOrDefault(sortParam, "created_at");
String sql = "select * from orders order by " + column;` },
    },
    {
      label: 'Batch and errors in Spring',
      lang: 'java',
      code: `// Batch insert, one round trip per batch
jdbcTemplate.batchUpdate(
    "insert into price(sku, cents) values (?, ?)",
    prices.stream().map(p -> new Object[] { p.sku(), p.cents() }).toList());

// Exceptions are translated and unchecked
try {
    jdbc.sql("insert into customer(email) values (?)").param(email).update();
} catch (DuplicateKeyException e) {
    throw new EmailTakenException(email);
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Closing a pooled connection closes the physical database connection.', right: 'close() returns it to the pool. Not calling close() is what causes trouble: the connection is leaked and the pool runs dry.' },
    { wrong: 'PreparedStatement is only about performance.', right: 'Its main benefit is safety: parameters are sent separately from the SQL, so input cannot change the query. Statement reuse and server-side plan caching are a bonus.' },
    { wrong: 'Escaping quotes in user input is enough to stop SQL injection.', right: 'Escaping rules differ per database and encoding, and are easy to get wrong. Bind parameters, and use an allow-list for identifiers that cannot be parameters.' },
    { wrong: 'Each JDBC statement is part of a transaction until you commit.', right: 'Connections start in auto-commit mode, so each statement commits immediately. Turn it off, or use @Transactional, for work that must be atomic.' },
    { wrong: 'JdbcTemplate swallows SQL errors.', right: 'It rethrows them as unchecked DataAccessException subclasses, such as DuplicateKeyException or DataIntegrityViolationException, which are easier to handle by meaning.' },
  ],
  followUps: [
    { q: 'DriverManager or DataSource?', a: 'DataSource. It can be pooled, configured outside the code, and swapped in tests. DriverManager opens a new physical connection every time, which is slow and unbounded.' },
    { q: 'What is the fetch size, and when does it matter?', a: 'How many rows the driver fetches from the server per round trip while you iterate. For large exports, a sensible fetch size streams rows instead of loading everything into memory. Some drivers, like PostgreSQL\'s, only stream when auto-commit is off.' },
    { q: 'How does JdbcTemplate take part in @Transactional?', a: 'It gets its connection through DataSourceUtils, which returns the connection already bound to the current Spring transaction. So all queries in one @Transactional method share one connection and commit together.' },
    { q: 'What is a Savepoint?', a: 'A marker inside a transaction you can roll back to without undoing everything. Spring uses savepoints for Propagation.NESTED.' },
    { q: 'How do you read a huge result without running out of memory?', a: 'Stream it: set a fetch size, process rows as you go with a RowCallbackHandler or JdbcClient\'s stream() inside try-with-resources, and keep the transaction open while reading.' },
  ],
  quiz: [
    {
      q: 'What does close() do on a connection from HikariCP?',
      options: ['Closes the TCP connection to the database', 'Returns the connection to the pool', 'Commits the transaction', 'Nothing, pooled connections must not be closed'],
      answer: 1,
      explain: 'The pool wraps the real connection, and close() hands it back for reuse.',
    },
    {
      q: 'Which method runs an UPDATE and returns the number of affected rows?',
      options: ['executeQuery()', 'execute()', 'getUpdateCount()', 'executeUpdate()'],
      answer: 3,
      explain: 'executeQuery returns a ResultSet. execute returns a boolean and is for statements of unknown type.',
    },
    {
      q: 'Why is a PreparedStatement safe against SQL injection?',
      options: ['Parameter values are sent separately from the SQL and treated only as data', 'It escapes quotes in the input', 'It validates input with a regular expression', 'It runs with fewer database privileges'],
      answer: 0,
      explain: 'The query structure is fixed when it is prepared. Bound values cannot add SQL.',
    },
    {
      q: 'Two UPDATEs must succeed or fail together. With plain JDBC, what do you do?',
      options: ['Nothing, JDBC groups statements automatically', 'Use executeBatch', 'setAutoCommit(false), then commit or rollback', 'Use two connections'],
      answer: 2,
      explain: 'In auto-commit mode each statement commits on its own.',
    },
    {
      q: 'queryForObject finds no row. What happens?',
      options: ['It returns null', 'It throws EmptyResultDataAccessException', 'It returns Optional.empty()', 'It throws SQLException'],
      answer: 1,
      explain: 'It expects exactly one row. JdbcClient with optional() is the choice for a row that may be missing.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
