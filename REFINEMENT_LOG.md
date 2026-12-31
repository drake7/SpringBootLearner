# Refinement log

## 2026-11-30 · Phase 0 (ingest and plan)
- Extracted the zip into an isolated folder (102 files, 6,704 PDF pages); text pulled with pdftotext; nothing from the zip executed.
- Built `content/source-index.json` (3,447 items, keyword-mapped to 83 lessons, near-duplicates flagged), `inventory.md`, `coverage.json`.
- Wrote `PLAN.md`: 13 chapters / 83 lessons, gaps, build order, open questions. Source index gitignored pending licence decision.

## 2026-11-30 · Phase 0 decisions
- Baseline moved to Java 25 LTS + Spring Boot 4.x; private repo, so source-index.json is now committed.
- Added .vercelignore so content/, scripts/, tests/ and planning docs never deploy.

## 2026-11-30 · Batch 0 (shell + @Transactional flagship)
- Shell: History-API router, 83-lesson registry with `tier`/`ready` flags, quiz + predict engine, scored review engine with partial credit, seeded PRNG, tiny highlighter, safe localStorage (XP only on best-score gains, daily streak, badges).
- Flagship `data-transactional`: computed model of the transaction interceptor (8 controls, 6 presets, live log, DB state, peak connections), 4 code tabs, 5 misconceptions, 6 follow-ups, 3 predict-the-output, 3 scored scenarios.
- Prerender (16 pages + sitemap + robots), smoke test at 390px (console errors, overflow, labels, focus, demo→predict→review→XP), `tests/tx-model.mjs` (15 Spring-behaviour assertions). Remapped 16 false-positive "transaction" source items to their real lessons.

- Added `scripts/serve.mjs` (`npm run serve`): zero-dependency local preview with the same routing as Vercel.

## 2026-11-30 · Rework: flow diagrams + code windows
- Replaced the @Transactional control panel with `lib/flow.js`: 6 scenario tabs, Play/Step/Back/End, active-node highlight, caption, DB state per step (incl. "pending"). Driven by the same `simulate()` model.
- Every code block now has a Copy button and wraps to width; snippets rewritten to short lines. Smoke test checks copy + clipboard, no sideways code scroll, flow stepping.

## 2026-11-30 — Flow chart arrows
- flow.js now draws SVG arrows between nodes. The scenario's whole route shows faintly, travelled hops turn solid, and the current hop is bold with a dot travelling along it.
- Jumps that skip nodes (proxy → transaction manager, returns to the controller) curve through the side gutters, and longer jumps nest outside shorter ones. The old static ↓ markers are gone.
- Smoke test now checks that every scenario draws an arrow for the current hop.

## 2026-11-30 — Horizontal flow + Basics first
- Flow chart is horizontal at ≥640px wide: the call chain runs left to right, and the transaction manager is a full-width bar below it with arrows dropping to it. Hops that skip nodes arc over the row. Phones keep the vertical layout.
- New "Basics first" section (kit.js `lesson.basics`) gives a definition, how it works, key terms, the smallest example and official Spring doc links. @Transactional is the first lesson to have it, and the links were checked and load.

## 2026-11-30 — Spring core: IoC and DI
- New lesson spring-ioc-di. It has Basics first, 6 flow scenarios (one candidate, two candidates, @Primary, @Qualifier over @Primary, missing bean, List injection), 3 code tabs, 5 gotchas, 6 follow-ups and a 6-question quiz.
- New shared simple-flow.js for scripted flow demos. The smoke test now reads its routes from the registry. New mark-covered.mjs refreshes coverage (52/52 source items for this lesson).

## 2026-11-30 — Spring core: Bean scopes
- New lesson spring-scopes. It has Basics, 6 flow scenarios (singleton, prototype, prototype in a singleton, ObjectProvider fix, @RequestScope proxy, outside a request), 3 code tabs, 5 gotchas, 5 follow-ups, 3 predict items and a 5-question quiz. Covers 11/11 source items.

## 2026-11-30 — Spring core: Lifecycle and BeanPostProcessor
- New lesson spring-lifecycle. It has Basics, 5 phase-by-phase flows (full lifecycle, field used in the constructor, @Transactional inside @PostConstruct, a BPP proxy, a BPP with early dependencies), 3 code tabs, 2 predict items and a 5-question quiz. Covers 14/14 source items.

## 2026-11-30 — Spring core: Circular dependencies
- New lesson spring-circular. It has Basics, 5 flows (constructor cycle, field cycle under the Boot default, allowed with an early reference, @Lazy, extract a third bean), 3 code tabs and 2 scored reviews (a Boot upgrade failure, @Async in a cycle).
- game.js now shows review options in a stable shuffled order, so the best answer is no longer always first.

## 2026-11-30 — Spring core: Proxies, JDK vs CGLIB
- New lesson spring-proxies. It has Basics, 5 call-path flows (JDK proxy, CGLIB proxy, final method on the proxy, injecting by class with JDK proxies, final class), 3 code tabs, 3 predict items and a 5-question quiz. Covers 22/22 source items. Flow labels can now break after "$$".

## 2026-11-30 — Spring core: AOP (chapter complete)
- New lesson spring-aop. It has Basics, 5 advice-chain flows (success, exception, @Around without return, two aspects with @Order, self-invocation), 3 code tabs, 3 predict items and a 5-question quiz. Covers 9/9 source items.
- In horizontal flows, long mono labels can now break anywhere, as a last resort after the dot and "$$" break points.

## 2026-11-30 — Modern Java: Lambdas
- New lesson mj-lambdas. It has Basics, 4 flows (non-capturing, capturing, changing a captured local, method ref on null), 4 code tabs (lambda vs anonymous class, method reference kinds, default-method conflicts, checked exceptions) and a 6-question quiz. Covers 22/22 source items. The chapter is renamed 'Modern Java (8 → 25)'.

## 2026-11-30 — Modern Java: Streams
- New lesson mj-streams. It has Basics, 5 element-by-element flows (lazy short-circuit, no terminal op, sorted() barrier, reuse, parallel side effects), 4 code tabs (incl. gatherers), 4 predict items run on a real JDK, and a 5-question quiz. Covers 110/110 source items.

## 2026-11-30 — Modern Java: Collectors
- Added the Collectors lesson: groupingBy, toMap duplicates and merge, null values, parallel combiner. Intro text now wraps long code on phones.

## 2026-11-30 — Modern Java: Optional
- Added the Optional lesson: safe map chains, orElse vs orElseGet, of(null), get() on empty, map vs flatMap, Optional.stream(). Predicts checked on a JDK; links verified.

## 2026-11-30 — Modern Java: Records and sealed
- Added the Records and sealed lesson: generated members, compact constructor, shallow immutability, exhaustive switch, new subtype, unlisted subclass. Compiler messages checked on a JDK.

## 2026-11-30 — Modern Java: Pattern matching
- Added the Pattern matching lesson: guards, case null, dominance, nested record patterns, old switch fall-through, instanceof flow scoping. Modern Java chapter complete.

## 2026-11-30 — Spring Boot: Auto-configuration
- Added the Auto-configuration review lesson: 6 condition scenarios and 3 incident reviews, facts checked against the Boot 4.2 reference. Long identifiers in text now wrap on phones.

## 2026-11-30 — Spring Boot: Starters and startup
- Added the Starters and startup lesson: run() phases and events, failing runner, non-web app, port in use, early listeners, lazy init. Facts checked against the Boot 4.2 reference.

## 2026-11-30 — Spring Boot: Config and profiles
- Added the Config and profiles lesson: precedence, profile files, outside-jar files, env var naming, required imports, validated properties. Precedence and locations checked against the Boot 4.2 reference.

## 2026-11-30 — Spring Boot: Actuator
- Added the Actuator lesson: exposure, health details, DOWN to 503, database in liveness, masked env values, management port. Spring Boot chapter complete; fact labels no longer break mid-word.

## 2026-11-30 — Data: JDBC
- Added the JDBC lesson: query lifecycle, SQL injection, leaked connections, auto-commit transfer, batching, empty queryForObject. JdbcClient API checked against the Spring Framework 7.1 Javadoc.

## 2026-11-30 — Data: Persistence context
- Added the Persistence context lesson: first-level cache, dirty checking, detached edits, lazy loading after the transaction, auto flush, bulk flush/clear. Links checked: Jakarta Persistence 3.2, Hibernate 7.0 guide.

## 2026-11-30 — Data: JPA mapping
- Added the JPA mapping lesson: owning side, IDENTITY vs SEQUENCE, EAGER to-one default, ORDINAL enums, orphanRemoval, entity equals/hashCode.

## 2026-11-30 — Data: Spring Data
- Added the Spring Data lesson: derived queries, startup validation, save() with assigned ids, Page vs Slice, stale reads after @Modifying, derived deletes.

## 2026-11-30 — Data: N+1
- Added the N+1 review lesson: lazy loop, join fetch, batch fetching, paging over a collection fetch, multiple bags, DTO projection, plus 3 incident reviews.

## 2026-11-30 — Data: Isolation levels
- Added the Isolation lesson: dirty, non-repeatable and phantom reads, lost update, write skew. Defaults and PostgreSQL/MySQL behavior checked against their docs.

## 2026-11-30 — Data: HikariCP
- Added the HikariCP review lesson: borrow/return, HTTP call inside a transaction, leak detection, oversized pools, stale connections, pool-locking, plus 3 incident reviews. Defaults checked against the HikariCP README.

## 2026-11-30 — Data: Locking
- Added the Locking review lesson: @Version conflicts, retries, SELECT FOR UPDATE, deadlocks, SKIP LOCKED queues, plus 3 incident reviews. Data chapter complete.

## 2026-11-30 — Design patterns
- Added the design patterns lesson: Spring's own uses of singleton, strategy, template, proxy, observer and decorator, plus three code-review cases.

## 2026-11-30 — Timeouts and retries
- Added the timeouts, retries, backoff and bulkheads lesson with six flows and three review cases.

## 2026-11-30 — Circuit breaker
- Added the circuit breaker lesson: states, slow-call and low-traffic defaults, which exceptions count, plus three review cases.

## 2026-11-30 — Kafka consumer groups
- Added the Kafka consumer groups and offsets lesson with six flows (partitions, idle consumers, keys, replay, poll timeouts, auto.offset.reset) and three review cases.

## 2026-11-30 — Kafka delivery
- Added the Kafka delivery lesson: default error handling, DLT, retry topics, dual write vs outbox, exactly-once, plus three review cases.

## 2026-11-30 — Caching
- Added the caching lesson: @Cacheable proxies, self-invocation, stampedes and sync, stale local caches, the simple fallback, Redis, plus a 5-question quiz.

## 2026-11-30 — Observability
- Added the observability lesson: traces across services, broken propagation, trace ids in logs, cardinality, percentiles, sampling, plus a 5-question quiz.

## 2026-11-30 — Graceful shutdown and probes
- Added the graceful shutdown and health probes lesson: SIGTERM flow, endpoint race and preStop, grace period budget, liveness vs readiness, PID 1, plus a quiz. Facts checked against Kubernetes and Spring Boot doc sources.

## 2026-11-30 — Containers and the JVM
- Added the containers, Kubernetes and JVM lesson: heap sizing, OOMKilled, CPU throttling, layered images, AOT cache, plus a quiz. Microservices chapter complete.

## 2026-11-30 — Thread lifecycle
- Added the thread lifecycle lesson: six states, run vs start, BLOCKED vs WAITING, wait/notify, interrupts, daemon threads, plus a quiz. Snippets checked on a JDK.

## 2026-11-30 — Locks
- Added the locks lesson: lost updates, synchronized, wrong lock object, unlock in finally, tryLock, read-write upgrade deadlock, plus three review cases.

## 2026-11-30 — Volatile and the memory model
- Added the volatile and Java memory model lesson: stale flags, happens-before, safe publication, double-checked locking, final fields, plus predict and quiz. Stop-flag and volatile counter behavior checked on a JDK.

## 2026-11-30 — Synchronizers
- Added the synchronizers lesson: CountDownLatch and the never-opening latch, Semaphore, CyclicBarrier, bounded BlockingQueue backpressure, plus a quiz.

## 2026-11-30 — Thread pools
- Added the thread pools lesson: core-queue-max-reject order, unbounded queues, ignored max size, CallerRunsPolicy, exceptions hidden by submit, shutdown, plus three review cases. Pool rules checked on a JDK; Boot executor defaults checked in Boot source.

## 2026-11-30 — CompletableFuture
- Added the CompletableFuture lesson: thenApply vs thenCompose, allOf, the common pool trap, failures, timeouts, lost errors, plus predict and quiz. Snippets checked on a JDK.

## 2026-11-30 — Deadlocks
- Added the deadlock lesson: opposite lock order, global ordering, tryLock back off, thread dumps, slow calls and listeners under a lock, plus three review cases.

## 2026-11-30 — Virtual threads
- Added the virtual threads lesson: carriers and unmounting, CPU work, explicit limits, no pooling, pinning, ThreadLocal vs ScopedValue, plus a quiz. Concurrency chapter complete.

## 2026-11-30 — Web request flow
- Added the Spring MVC request flow review lesson: DispatcherServlet path, filters vs interceptors, postHandle timing, exception resolvers, trailing slash removal in Spring 7.

## 2026-11-30 — Validation
- Added the validation lesson: @Valid bodies, the two MVC validation exceptions, cascading, parameter constraints, @Validated services, groups and cross-field rules.

## 2026-11-30 — Idempotency
- Added the idempotency review lesson: retries and double charges, Idempotency-Key with stored responses, concurrent retries (409), key reuse (422), expiry, and consumer deduplication.

## 2026-11-30 — Global exception handling
- Added the global exception handling lesson: resolver chain, @RestControllerAdvice with ProblemDetail, @ResponseStatus, handler precedence, /error fallback, leaks, and filter exceptions.

## 2026-11-30 — Versioning and pagination
- Added the versioning and pagination lesson: Spring Framework 7 API versioning (resolvers, baseline versions, defaults, deprecation headers) and offset vs keyset pagination.

## 2026-11-30 — WebFlux vs MVC
- Added the WebFlux vs MVC lesson: event loops, blocking, boundedElastic, subscribe semantics, backpressure, and choosing MVC with virtual threads. Web and REST chapter complete.

## 2026-11-30 — equals and hashCode
- Added the equals/hashCode lesson: HashMap buckets, equals without hashCode, mutable keys, records with arrays, JPA entity ids, symmetry, plus predict and quiz.

## 2026-11-30 — Immutability and final
- Added the immutability review lesson: final vs immutable, defensive copies, unmodifiable views vs List.copyOf, shallow records, final field publication.

## 2026-11-30 — Strings and the string pool
- Added the strings lesson: pool and interning, == vs equals, constant folding, StringBuilder, compact strings, locale, secrets, plus predict and quiz.

## 2026-11-30 — Pass-by-value
- Added the pass-by-value lesson: primitives, shared objects, reassigned parameters, the swap test, Integer, side effects, plus predict and quiz.

## 2026-11-30 — Exceptions and try-with-resources
- Added the exceptions lesson: checked vs unchecked and rollback, swallowing, causes, try-with-resources and suppressed, finally, interrupts, plus predict and quiz.

## 2026-11-30 — Generics and type erasure
- Added the generics lesson: erasure, raw types, PECS, invariance vs arrays, new T(), type tokens.

## 2026-11-30 — OOP mechanics
- Added the OOP lesson: overloading vs overriding, field hiding, constructor calls, default method conflicts, composition over inheritance, plus predict and quiz.

## 2026-11-30 — Annotations and reflection
- Added the annotations and reflection lesson: retention, Spring scanning and meta-annotations, @AliasFor, strong encapsulation, MethodHandles, records.

## 2026-11-30 — I/O, NIO and serialization
- Added the I/O review lesson: buffering, charsets, large files, atomic moves, serialVersionUID, unsafe deserialization. Java core chapter complete.

## 2026-11-30 — HashMap internals
- Added the HashMap internals lesson: hashing and index, collisions, resize, tree bins, presizing, concurrency, plus predict and quiz.

## 2026-11-30 — ConcurrentHashMap
- Added the ConcurrentHashMap lesson: CAS and bin locks, atomic compute methods, slow loaders, nulls, weak iteration, counters.

## 2026-11-30 — ArrayList vs LinkedList
- Added the list costs lesson: indexed access, front inserts, growth, ArrayDeque, removeIf, CopyOnWriteArrayList, sequenced collections.

## 2026-11-30 — Fail-fast vs fail-safe iterators
- Added the iterators lesson: modCount and CME, the second-to-last case, Iterator.remove, threads, snapshots, weak consistency, plus predict and quiz.

## 2026-11-30 — TreeMap, Comparable and Comparator
- Added the TreeMap lesson: navigation, comparator consistency, overflow, mutable keys, composed comparators, BigDecimal. Collections chapter complete.

## 2026-11-30 — Spring Batch basics
- New chapter Batch and file transfer. Added the jobs, steps and chunks lesson: chunk processing, tasklets, job parameters and instances, Boot launching, filtering.

## 2026-11-30 — Restart, skip and retry
- Added the batch restart review lesson: ExecutionContext, resourceless repository, skip limits, retry, chunk scanning, idempotent writers.

## 2026-11-30 — Scaling batch jobs
- Added the batch scaling lesson: multi-threaded steps, partitioning, parallel flows, remote workers, connection pool sizing.

## 2026-11-30 — SFTP with Spring Integration
- Added the SFTP lesson: session factories, inbound polling and filters, metadata stores, uploads with temp names, gateways, streaming.

## 2026-11-30 — Reliable file transfer
- Added the reliable transfer review lesson: completion signals, marker files, checksums, duplicate files, archiving, retries. Prefix ft, because sr is the screen-reader CSS class.

## 2026-11-30 — Securing SFTP
- Added the SFTP security lesson: host keys, key auth, mounted secrets, session limits, key rotation. Batch and file transfer chapter complete.

## 2026-11-30 — Authentication vs authorization
- Added the authn vs authz lesson: 401 vs 403, SecurityContext, password hashing, ROLE_ prefix, rule order, ownership (IDOR) checks.

## 2026-11-30 — JWT and OAuth2
- Added the JWT and OAuth2 review lesson: resource server validation, audience, expiry, revocation lag, PKCE, key rotation, browser token storage.

## 2026-11-30 — Method security
- Added the method security lesson: @PreAuthorize with ownership beans, self-invocation, @PostAuthorize with transactions, meta-annotations, masking.

## 2026-11-30 — CSRF and CORS
- Added the CSRF and CORS lesson: forged transfers, tokens, csrf.spa(), bearer APIs, preflights, wildcard origins with credentials.

## 2026-11-30 — Security filter chain
- Added the filter chain lesson: FilterChainProxy, chain order, custom filters registered twice, API-key filter, ignoring vs permitAll, TRACE logs. Security chapter complete.

## 2026-11-30 — Duplicate payments after retry
- Added the duplicate payments incident: timeouts as unknown outcomes, idempotency keys end to end, reconciliation, safe retries, idempotent consumers.

## 2026-11-30 — @Transactional not rolling back
- Added the rollback incident: checked exceptions, rollbackOn ALL_EXCEPTIONS, self-invocation, swallowed errors, rollback-only, after-commit events.

## 2026-11-30 — Connection pool exhausted
- Added the pool exhausted incident: remote calls in transactions, open-in-view, pool budget, leak detection, Hikari alerts.

## 2026-11-30 — Kafka consumer lag growing
- Added the Kafka lag incident: poll interval loops, partitions vs consumers, poison records and DLT, hot keys, lag alerts.

## 2026-11-30 — Testcontainers
- Added the Testcontainers lesson: @ServiceConnection, shared containers, container beans and the context cache, Kafka listener tests, local dev, CI pitfalls.

## 2026-11-30 — Unit vs slice vs integration tests
- Added the test slices lesson: unit vs slice vs full tests, @WebMvcTest, @MockitoBean, real DB slices, flushing, RANDOM_PORT, context caching.

## 2026-11-30 — Mockito pitfalls
- Added the Mockito pitfalls lesson: strict stubs, matchers, BigDecimal stubs, spies, over-mocking, captors. Testing chapter complete.

## 2026-11-30 — OutOfMemoryError types
- Added the OutOfMemoryError lesson: heap, metaspace, native threads, direct buffers, OOMKilled pods, heap dumps on OOM.

## 2026-11-30 — Finding memory leaks
- Added the memory leaks lesson: rising floor after GC, static caches, ThreadLocals, listeners, bounded caches, GC root paths.

## 2026-11-30 — Reading thread and heap dumps
- Added the dumps lesson: taking thread dumps, blocked threads, deadlocks, hot CPU loops, virtual threads, reading heap dumps.

## 2026-11-30 — Heap, stack, metaspace, JIT
- Added the JVM memory lesson: eden and TLABs, promotion, stacks, metaspace, escape analysis, tiered JIT.

## 2026-11-30 — Class loading
- Added the class loading lesson: delegation, link and init phases, static init failures, version conflicts, loader leaks, Boot fat JARs.

## 2026-11-30 — GC generations
- Added the GC lesson: roots and reachability, young collections, stop-the-world pauses, premature promotion, System.gc, collector choice.

## 2026-11-30 — G1, ZGC and choosing a collector
- Added the G1 and ZGC lesson: regions and pause goal, mixed collections, humongous objects, generational ZGC, allocation stalls, small pods. JVM chapter complete.

## 2026-11-30 — OOM every six hours
- Added the OOM every six hours incident: rising live set, class histograms, metric tag cardinality, MeterFilter limits.

## 2026-11-30 — API p99 jumped after deploy
- Added the p99 after deploy incident: tail vs median, slow vs fast traces, N+1 from a mapper, rollback first, warm-up spikes.

## 2026-12-30 — System design, distributed systems, Spring Boot with Claude Code
- Added chapter 15 "System design" (8 foundations, 7 case studies), chapter 19 "Distributed systems" (6 lessons) and chapter 20 "Spring Boot with Claude Code" (5 lessons). Chapter 16 is the AI course; 17 and 18 are reserved for chapters on another branch.
- Topics chosen from public outlines of four courses; all text, diagrams and code are our own. Java snippets for search suggestions, retry waits, scatter and gather, the hash ring and the fee rule were run on JDK 21.
- Lesson ids of chapter 20 start with cc-, like the older concurrency lessons; the ids do not overlap.
