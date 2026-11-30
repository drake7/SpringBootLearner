# PLAN: SpringBootJavaInterviewPrep (Phase 0)

Status: **approved 30 Nov 2026** (decisions recorded in section 6).

## 1. What's in the zip

- **102 files**: 99 PDFs (6,704 pages), 2 DOCX, 1 TXT licence note. Full list with page counts and one-line summaries: [`content/inventory.md`](content/inventory.md).
- Two halves:
  - **JAVA/** (40 files, 5,678 pages): 19 chapters, each a *theory Q&A* file plus a *scenario* file, and a 379-page "Most Asked Questions". The Spring chapter is the biggest (519 Q&A + 194 scenarios).
  - **System design guide** (61 files, 1,026 pages): HLD/LLD case studies (URL shortener, Uber, chess, Splitwise…). Not Java/Spring interview material.
- **3,447 items** extracted to [`content/source-index.json`](content/source-index.json) (2,916 unique Java/Spring + 273 system design, 258 near-duplicates flagged with `dupOf`).
  - By type: 2,163 concept, 1,273 scenario, 9 coding, 2 output-prediction.
  - Difficulty comes from the kit's own L1–L4 tables (L3 and L4 → 3) where present, else 1 for theory, 2 for scenarios.
- Extraction is automatic: headings are found per page (`Scenario N:` / `N. Question`), mapped to lessons by keyword rules, and spot-checked (roughly 85–90% land on the right lesson by my sampling). I'll re-check each lesson's mapped items by hand when I build it. That's already a definition-of-done item.
- Per-lesson counts: [`content/coverage.json`](content/coverage.json).

**Licence note in the zip:** "personal use only, no redistribution". See open question 2.

**Dated content in the kit** that the site will correct and label: `WebSecurityConfigurerAdapter` (19 mentions, removed in Spring Security 6), `antMatchers` (28, now `requestMatchers`), `javax.*` (217, now `jakarta.*` since Boot 3), `@MockBean` (13, deprecated in Boot 3.4 for `@MockitoBean`), Sleuth/Zuul/Hystrix/Ribbon (EOL; now Micrometer Tracing, Spring Cloud Gateway, Resilience4j, Spring Cloud LoadBalancer), PermGen/CMS (removed in JDK 8 and JDK 14).

## 2. Versions (checked 30 Nov 2026)

- **Spring Boot 4.2.0** is the current GA (released 19 Nov 2026; 4.1.3 is the latest patch on the previous line). Boot 4 is built on Spring Framework 7 and Jakarta EE 11.
- **Java 25 LTS** is the baseline (decided). Features finalized after 21 that matter here are labelled, for example JEP 491 (no virtual-thread pinning on `synchronized`, JDK 24), and Scoped Values and Compact Source Files (final in JDK 25). Lessons say "since JDK 21" etc. where interviewers on older JDKs would see different behaviour.
- The rule I'll use: wherever behaviour differs, the lesson shows a version badge, such as "Boot 3.x vs 4.x", "JDK 21 vs 24+", or "Boot 2.6+" (circular references banned by default). I'll recheck each version claim against official docs when I build that lesson.

## 3. Chapters and lessons

83 lessons in 13 chapters. **Src** = unique source items mapped to the lesson. ⚠️ = thin in the zip (≤5 items), so I'll write most of that lesson from scratch. Every lesson gets the full anatomy (say-it line, demo, code panel, misconceptions, follow-ups, assessment). "+ predict" means it also gets a "Predict the output" block.

### 1. Java core

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **equals/hashCode contract** `core-equals-hashcode` | quiz + predict | HashSet lookup lab: toggle equals/hashCode overrides, mutate a key after insert, watch contains() fail and see which bucket it probes. | 11 |
| **Immutability and final** `core-immutability` | review | Leak finder: build a class from toggles (final fields, defensive copies, unmodifiable views) and see which mutation paths still escape. | 18 |
| **String pool and strings** `core-strings` | quiz + predict | Pool vs heap diagram: literals, new String, intern(), compile-time vs runtime concat; == and equals results update live. | 96 |
| **Pass-by-value** `core-pass-by-value` | quiz + predict | Stack/heap stepper for swap() and mutate(): reassigning a parameter vs changing the object it points to. | 2 ⚠️ |
| **Exceptions and try-with-resources** `core-exceptions` | quiz + predict | Control-flow stepper: try/catch/finally with return in finally, resource close order, suppressed exceptions. | 93 |
| **Generics and type erasure** `core-generics` | quiz | Erasure viewer (source vs erased signature) plus a PECS checker: which get/put compiles for ? extends / ? super. | 6 |
| **OOP: overloading, overriding, interfaces** `core-oop` | quiz + predict | Dispatch resolver: overload picked at compile time from the static type, override picked at runtime from the object. | 241 |
| **Annotations and reflection** `core-reflection` | quiz | Retention lab: SOURCE/CLASS/RUNTIME annotations and what getAnnotations() can see; how frameworks scan them. | 102 |
| **I/O, NIO and serialization** `core-io-serialization` | review | Serialization round-trip: change a field or serialVersionUID, mark transient, and see the result or InvalidClassException. | 114 |
| **Design patterns in Java and Spring** `core-design-patterns` | review | Smell-to-pattern matcher: pick a pattern for a code smell, then see where Spring itself uses it (Template, Proxy, Factory, Strategy). | 129 |

### 2. Collections internals

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **HashMap internals** `col-hashmap` | quiz + predict | HashMap visualizer: insert keys, buckets fill, resize at 0.75 load, treeify at 8 (when capacity ≥ 64); 'bad hashCode' toggle. | 6 |
| **ConcurrentHashMap** `col-concurrenthashmap` | quiz | Contention sim: Hashtable/synchronizedMap single lock vs CHM per-bin CAS/locking; computeIfAbsent atomicity vs get-then-put race. | 9 |
| **ArrayList vs LinkedList and friends** `col-list-costs` | quiz | Cost racer: add at index, get(i), iterate; counts element shifts and node hops computed in code, plus resize copies. | 94 |
| **Fail-fast vs fail-safe iterators** `col-iterators` | quiz + predict | modCount stepper: remove inside for-each throws CME; iterator.remove() works; CopyOnWriteArrayList iterates a snapshot. | 9 |
| **TreeMap, Comparable and Comparator** `col-treemap-comparator` | quiz + predict | Red-black insert view; a comparator inconsistent with equals makes TreeSet 'lose' elements. | 36 |

### 3. Concurrency

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Thread lifecycle** `cc-thread-lifecycle` | quiz | State machine: fire start/sleep/wait/lock/notify/interrupt and watch NEW → RUNNABLE → BLOCKED/WAITING/TIMED_WAITING → TERMINATED. | 60 |
| **synchronized vs ReentrantLock** `cc-locks` | review | Contention timeline (seeded): intrinsic lock vs tryLock(timeout), fairness on/off, Condition signalling. | 52 |
| **volatile and happens-before** `cc-volatile-jmm` | quiz + predict | Two-thread visibility demo with and without volatile; happens-before edges drawn between actions. | 20 |
| **Latches, barriers, semaphores, queues** `cc-sync-utilities` | quiz | Gates view: CountDownLatch, CyclicBarrier, Semaphore permits and a bounded BlockingQueue with producers/consumers. | 21 |
| **ExecutorService, pool sizing, rejection** `cc-thread-pools` | review | Thread-pool simulator: core/max/queue, fire a burst, watch queue → grow to max → reject; pick the rejection policy. | 18 |
| **CompletableFuture** `cc-completablefuture` | quiz + predict | Pipeline graph: thenApply vs thenCompose, allOf, exception path through exceptionally/handle, and which thread runs each stage. | 30 |
| **Deadlock and livelock** `cc-deadlock` | review | Deadlock builder: order lock acquisitions for two threads, cycle detected in a wait-for graph; fix with global ordering or tryLock. | 10 |
| **Virtual threads (Java 21)** `cc-virtual-threads` | quiz | 10k blocking tasks on platform vs virtual threads; carriers, mounting, and a pinning toggle (synchronized pinning, fixed in JDK 24). | 1 ⚠️ |

### 4. JVM and memory

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Heap, stack, metaspace, JIT** `jvm-memory` | quiz | Runtime data areas map: run a snippet and see where each value lives; escape analysis note. | 40 |
| **Class loading** `jvm-classloading` | quiz | Delegation stepper: bootstrap → platform → app → custom; ClassNotFoundException vs NoClassDefFoundError. | 23 |
| **GC generations** `jvm-gc` | quiz | Allocate objects, watch eden → survivor → old promotion, minor vs major pauses; leak toggle. | 8 |
| **G1, ZGC and choosing a collector** `jvm-g1-zgc` | quiz | Region map: G1 regions and mixed collections vs ZGC concurrent phases; pick a collector for a latency/throughput brief. | 4 ⚠️ |
| **Memory leaks** `jvm-leaks` | review | Heap-after-GC chart: static caches, ThreadLocal in pools, listeners; the sawtooth floor climbs when a leak is on. | 4 ⚠️ |
| **OOM types** `jvm-oom` | review | Error-to-cause matcher: Java heap space, Metaspace, GC overhead, unable to create native thread, direct buffer. | 0 ⚠️ |
| **Reading heap and thread dumps** `jvm-dumps` | review | Read a synthetic thread dump to find the BLOCKED chain; read a histogram/dominator view to find the retainer. | 1 ⚠️ |

### 5. Modern Java (8 → 25)

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Lambdas and functional interfaces** `mj-lambdas` | quiz + predict | Capture checker: effectively-final rule, method-reference forms, which functional interface a lambda targets. | 22 |
| **Streams: laziness and parallel pitfalls** `mj-streams` | quiz + predict | Laziness tracer: elements flow one at a time through filter/map/limit; short-circuiting; parallel with shared mutable state. | 107 |
| **Collectors** `mj-collectors` | quiz + predict | Collector playground: groupingBy with downstreams, toMap duplicate-key failure and merge function, partitioningBy. | 16 |
| **Optional** `mj-optional` | quiz + predict | orElse vs orElseGet evaluation counter; map/flatMap chains; where Optional does not belong (fields, params). | 16 |
| **Records and sealed classes** `mj-records-sealed` | quiz | Sealed hierarchy builder plus an exhaustiveness checker for a switch over it; record canonical/compact constructors. | 16 |
| **Pattern matching and switch expressions** `mj-pattern-matching` | quiz + predict | Switch evaluator: type patterns, record patterns, guards (when), null handling, dominance errors. | 24 |

### 6. Spring core

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **IoC and dependency injection** `spring-ioc-di` | quiz | Wiring graph: constructor vs field injection; resolve NoUniqueBeanDefinitionException with @Primary/@Qualifier. | 52 |
| **Bean scopes** `spring-scopes` | quiz + predict | Singleton holding a prototype: same instance every call; fix with ObjectProvider, @Lookup or a scoped proxy. | 11 |
| **Bean lifecycle and BeanPostProcessor** `spring-lifecycle` | quiz | Lifecycle stepper: instantiate → populate → Aware → BPP before → init → BPP after (proxy created) → ready → destroy. | 14 |
| **Circular dependencies** `spring-circular` | review | Dependency graph with cycle detection; constructor cycle fails at startup; Boot 2.6+ forbids cycles by default. | 4 ⚠️ |
| **Proxies: JDK vs CGLIB** `spring-proxies` | quiz + predict | Proxy picker: interface or not, proxyTargetClass, final methods, self-invocation; see which calls get advised. | 22 |
| **AOP** `spring-aop` | quiz + predict | Advice order around a join point and a pointcut matcher over sample method signatures. | 9 |

### 7. Spring Boot

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Auto-configuration and @Conditional** `boot-auto-config` | review | Auto-config evaluator: toggle classpath entries and properties; see which @ConditionalOn… beans are created (mini conditions report). | 12 |
| **Starters and startup sequence** `boot-starters-startup` | quiz | Startup stepper: SpringApplication.run → environment → context → refresh → runners → ready events. | 23 |
| **Externalized config, profiles, precedence** `boot-config-profiles` | quiz + predict | Property precedence resolver: set one key in several sources and profiles; see the winning value and why. | 25 |
| **Actuator** `boot-actuator` | quiz | Endpoint explorer: exposure and security settings decide what is reachable; liveness/readiness health groups. | 5 ⚠️ |

### 8. Web and REST

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Request flow: filters, DispatcherServlet, interceptors** `web-request-flow` | review | Request flow: filter chain → DispatcherServlet → interceptor → controller → advice, with an exception thrown at a chosen step. | 82 |
| **Validation** `web-validation` | quiz | Payload editor: @Valid vs @Validated, groups, nested objects; see the 400 body produced. | 46 |
| **Global exception handling** `web-exception-handling` | quiz | Handler resolver: which @ExceptionHandler wins (local vs advice, most specific type), ProblemDetail output. | 12 |
| **Idempotency** `web-idempotency` | review | Client retry sequence with and without an idempotency key; count duplicate charges and stored responses. | 2 ⚠️ |
| **Versioning and pagination** `web-api-design` | quiz | Offset vs keyset pagination: rows scanned per page and duplicates when rows are inserted mid-scroll. | 94 |
| **WebFlux vs MVC** `web-webflux` | quiz | Thread-per-request vs event loop; a 'blocking call on event loop' toggle collapses throughput. | 22 |

### 9. Data

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **JDBC fundamentals** `data-jdbc` | quiz | Statement vs PreparedStatement injection demo; batch size vs round-trips computed. | 109 |
| **Persistence context and dirty checking** `data-persistence-context` | quiz + predict | Entity state machine (transient/managed/detached/removed) with a SQL log showing what flush emits. | 150 |
| **JPA mapping and relationships** `data-jpa-mapping` | quiz | Owning side vs mappedBy, cascade and orphanRemoval; see the SQL each change emits. | 35 |
| **Spring Data repositories and queries** `data-spring-data` | quiz | Derived-query parser: method name → JPQL; projections and @Modifying pitfalls. | 31 |
| **Lazy vs eager, N+1, LazyInitializationException** `data-n-plus-one` | review | N+1 counter: load 50 orders with lazy items, SQL log counts queries; fix with JOIN FETCH, entity graph or batch size. | 28 |
| **@Transactional deep dive (flagship)** `data-transactional` | review + predict | Proxy trap: call-path diagram, self-invocation toggle, REQUIRED/REQUIRES_NEW/NESTED selector, checked vs unchecked rollback. | 28 |
| **Isolation levels and anomalies** `data-isolation` | quiz | Two-transaction timeline: dirty, non-repeatable and phantom reads allowed or blocked per isolation level. | 3 ⚠️ |
| **Connection pooling (HikariCP)** `data-hikari` | review | Hikari pool: size vs concurrency vs query time → wait time and timeouts from a queueing model computed in code. | 7 |
| **Optimistic vs pessimistic locking** `data-locking` | review | Two-user timeline: lost update, @Version conflict, PESSIMISTIC_WRITE blocking. | 9 |

### 10. Security

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Security filter chain** `sec-filter-chain` | quiz | Filter-chain stepper: which filter rejects and whether it is 401 or 403. | 9 |
| **Authentication vs authorization** `sec-authn-authz` | quiz | 401 vs 403 sorter, plus password hashing: BCrypt cost factor vs hash time (computed estimate, labelled). | 170 |
| **JWT and OAuth2 flows** `sec-jwt-oauth2` | review | JWT inspector with tamper/expiry checks; authorization code + PKCE flow stepper. | 24 |
| **CSRF and CORS** `sec-csrf-cors` | quiz | CORS preflight simulator: origin, method, headers, credentials → browser allows or blocks; when CSRF protection matters. | 16 |
| **Method security** `sec-method-security` | quiz + predict | @PreAuthorize evaluator, including the self-invocation case where the check is skipped. | 2 ⚠️ |

### 11. Testing

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Unit vs slice vs integration tests** `test-slices` | quiz | Slice picker: which beans load in @WebMvcTest, @DataJpaTest, @SpringBootTest; context-cache hits. | 75 |
| **Mockito pitfalls** `test-mockito` | quiz + predict | Stub/spy lab: when() on a spy calls the real method, matcher mixing, strict stubs; @MockBean → @MockitoBean. | 17 |
| **Testcontainers** `test-testcontainers` | quiz | Container lifecycle per test vs shared; @ServiceConnection wiring. | 7 |

### 12. Microservices and production

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **Timeouts, retries, backoff, bulkheads** `mp-timeouts-retries` | review | Retry storm: retries with no backoff vs exponential backoff with jitter; downstream load chart (seeded). | 31 |
| **Circuit breaker** `mp-circuit-breaker` | review | State machine: failure rate, window, wait duration; feed traffic and watch closed → open → half-open. | 8 |
| **Kafka consumer groups and offsets** `mp-kafka` | review | Consumer group: add/remove consumers and partitions, watch the rebalance and per-partition lag. | 28 |
| **Kafka delivery: commits, retries, DLT, exactly-once** `mp-kafka-delivery` | review | Commit-before vs commit-after processing → loss vs duplicates; retry topics and DLT; where exactly-once stops. | 5 ⚠️ |
| **Caching** `mp-caching` | quiz | Cache-aside: hit ratio vs TTL, stampede on expiry, @Cacheable self-invocation. | 44 |
| **Observability (Micrometer, tracing)** `mp-observability` | quiz | Trace waterfall across three services; metric-tag cardinality explosion counter. | 33 |
| **Graceful shutdown and health probes** `mp-graceful-shutdown` | quiz | SIGTERM timeline: readiness down → drain in-flight → shutdown timeout → kill. | 11 |
| **Containers, Kubernetes and the JVM** `mp-platform` | quiz | Container memory calculator: limit vs heap (MaxRAMPercentage) vs metaspace/threads/direct memory. | 142 |

### 13. Production incidents (capstone)

| Lesson (id) | Kind | Demo | Src |
|---|---|---|---|
| **API p99 jumped after deploy** `inc-p99-after-deploy` | review | Incident Mode: metrics, logs, thread dump; pick hypotheses, then the fix. | 0 |
| **Connection pool exhausted** `inc-pool-exhausted` | review | Incident Mode built on the Hikari model. | 0 |
| **Duplicate payments after retry** `inc-duplicate-payments` | review | Incident Mode built on the idempotency and retry demos. | 0 |
| **OOM every 6 hours** `inc-oom-every-6h` | review | Incident Mode built on the leak/GC demo and a heap histogram. | 0 |
| **@Transactional not rolling back** `inc-tx-not-rolling-back` | review | Incident Mode built on the proxy trap demo. | 0 |
| **Kafka consumer lag growing** `inc-kafka-lag` | review | Incident Mode built on the consumer-group demo. | 0 |

### Lessons I added beyond your curriculum (because the zip covers them heavily)

`core-oop` (241 items), `core-reflection` (102), `core-io-serialization` (114, also absorbs Java networking), `core-design-patterns` (129), `cc-sync-utilities`, `jvm-oom`/`jvm-dumps` split, `mj-lambdas`, `mj-collectors`, `data-jdbc` (108), `data-jpa-mapping`, `data-spring-data`, `data-isolation`, `mp-kafka-delivery`, `mp-platform` (142: Docker/K8s/cloud).

### Doesn't fit (parked)

- **System design guide**: 61 files, 273 unique items (HLD/LLD case studies). This is a different interview round, so I suggest a separate later track (open question 5). They're kept in the index with `topic: "System design"` and `lesson: null`.
- **Legacy web** (JSP directives, `web.xml`, ServletContext, JSP config): these fold into `web-request-flow` as one "what replaced this" follow-up, not their own lessons.
- **Niche items** (Vector API, JPMS module design, Hibernate Envers/multi-tenancy, Spring Boot CLI, TestNG DataProvider) stay mapped to their nearest lesson as follow-up questions only.

### Gaps: interviewers ask these, but the zip is thin or silent

| Gap | Zip coverage | Where it goes |
|---|---|---|
| HashMap treeify threshold, resize mechanics | treeify 1 mention, load factor 6 | `col-hashmap` |
| Virtual threads, pinning, structured concurrency | 27 mentions, 1 heading | `cc-virtual-threads` |
| Thread/heap dump reading | 7 / 13 mentions | `jvm-dumps` |
| OOM types (Metaspace, native thread, direct buffer) | 0 headings | `jvm-oom` |
| Pass-by-value, type erasure | 6 / 5 mentions | `core-pass-by-value`, `core-generics` |
| Self-invocation trap, NESTED vs REQUIRES_NEW | 7 / 11 mentions | `data-transactional` |
| Idempotency keys | 2 headings | `web-idempotency`, incident |
| Consumer groups, rebalance, exactly-once caveats | 10 / 25 mentions | `mp-kafka*` |
| Spring Boot 4 / Framework 7 changes (API versioning, Jackson 3, null-safety) | 0 mentions | version badges + `web-api-design` |
| Record patterns (Java 21) | 0 mentions | `mj-pattern-matching` |
| Method security, Actuator exposure | 2 / 5 headings | `sec-method-security`, `boot-actuator` |
| All six capstone incidents | inspiration only (~16 "duplicate", ~10 OOM/leak, ~8 latency scenarios) | written from scratch |

## 4. Build order

Each batch is its own branch off `main`, smoke-tested, with a `REFINEMENT_LOG.md` entry. You review after Batch 0.

| Batch | Contents |
|---|---|
| **0** | Shell: `index.html`, router (`app.js`), `lessons.js` registry (with a `tier: 'free'` field ready for paid later), `quiz.js`, `game.js` (scored review with partial credit), `lib/` (seeded PRNG, DOM helpers, tiny highlighter, safe localStorage), XP/streak/badges, `prerender.mjs` + sitemap, `tests/smoke.mjs`, and the **`data-transactional` flagship**. **Stop for review.** |
| 1 | `col-hashmap`, `core-equals-hashcode`, `col-concurrenthashmap`, `cc-thread-pools` |
| 2 | `spring-proxies`, `spring-lifecycle`, `spring-ioc-di`, `spring-scopes` |
| 3 | `data-n-plus-one`, `data-persistence-context`, `data-hikari`, `data-locking` |
| 4 | `cc-volatile-jmm`, `cc-locks`, `cc-deadlock`, `cc-completablefuture` |
| 5 | `cc-virtual-threads`, `cc-thread-lifecycle`, `cc-sync-utilities`, `data-isolation` |
| 6 | `boot-auto-config`, `boot-config-profiles`, `boot-starters-startup`, `boot-actuator` |
| 7 | `web-request-flow`, `web-exception-handling`, `web-validation`, `web-idempotency` |
| 8 | `mp-timeouts-retries`, `mp-circuit-breaker`, `mp-kafka`, `mp-kafka-delivery` |
| 9 | `jvm-gc`, `jvm-g1-zgc`, `jvm-leaks`, `jvm-oom` |
| 10 | `jvm-dumps`, `jvm-memory`, `jvm-classloading`, `mp-platform` |
| 11 | `mj-streams`, `mj-collectors`, `mj-optional`, `mj-lambdas` |
| 12 | `mj-records-sealed`, `mj-pattern-matching`, `core-strings`, `core-immutability` |
| 13 | `sec-filter-chain`, `sec-authn-authz`, `sec-jwt-oauth2`, `sec-csrf-cors` |
| 14 | `sec-method-security`, `test-slices`, `test-mockito`, `test-testcontainers` |
| 15 | `mp-caching`, `mp-observability`, `mp-graceful-shutdown`, `web-api-design` |
| 16 | `web-webflux`, `data-jdbc`, `data-jpa-mapping`, `data-spring-data` |
| 17 | `core-pass-by-value`, `core-exceptions`, `core-generics`, `core-oop` |
| 18 | `core-reflection`, `core-io-serialization`, `core-design-patterns`, `col-list-costs` |
| 19 | `col-iterators`, `col-treemap-comparator`, `spring-circular`, `spring-aop` |
| 20 | Incident Mode engine + `inc-tx-not-rolling-back`, `inc-pool-exhausted`, `inc-duplicate-payments` |
| 21 | `inc-oom-every-6h`, `inc-kafka-lag`, `inc-p99-after-deploy` + Mock interview mode |

The order is most-asked first, then grouped so demos can share engines (proxy diagram → Spring; queue model → pools/Hikari; timeline → locks/isolation).

## 5. Open questions (history)

1. **Hosting:** which GitHub repo should this live in (name, public or private)? Until you say, everything stays in a local git repo on branch `phase-0-plan`, and nothing has been pushed.
2. **Source licence:** the kit says "personal use only, no redistribution". The site will be all my own words, but `source-index.json` holds the kit's question headings verbatim. I've **gitignored it by default** so it can't be deployed to Vercel. The committed `coverage.json` holds only counts. OK, or do you want it committed (for example, in a private repo)?
3. **Java baseline:** keep **Java 21** as the baseline with "JDK 24/25" badges where behaviour changed (my recommendation, since most interviewers still run 17/21), or move the baseline to Java 25 LTS?
4. **Spring Boot baseline:** use **Boot 4.x** (current GA) as the baseline, with "3.x differs" notes where it matters (my recommendation, since many candidates' day jobs are on 3.x)?
5. **System design:** skip it, or plan a separate track later (about 1,000 pages in the zip)?
6. **Scope:** 83 lessons is about 21 batches. Is that fine, or should I cut to a "core 50" first and add the rest later?
7. **Highlighter:** I plan a tiny hand-written Java/YAML highlighter (~2 KB, no dependency). Is that OK, or would you prefer Prism from a CDN?
8. **Site title:** keep "SpringBootJavaInterviewPrep", or use a shorter display name?

## 6. Decisions (30 Nov 2026)

1. Hosting: **local git only for now**; a private GitHub repo comes later. Nothing is pushed until you say so.
2. Licence: personal use only. The repo is private, so `content/source-index.json` **is committed**. Vercel deploys must exclude `content/` (handled with `.vercelignore` in Batch 0).
3. Baseline: **Java 25 LTS**.
4. Baseline: **Spring Boot 4.x** (4.2 at the time of writing), with "3.x differs" notes.
5–8 are still open and don't block anything. Defaults until you say otherwise: system design is parked, all 83 lessons, a hand-written highlighter, and the title "SpringBootJavaInterviewPrep".

### Direction change (30 Nov 2026)

6. **Demos are step-through flow diagrams**, not control-panel simulations. Each lesson has fixed scenario tabs with Play / Step / Back / End. Each step lights up one component and shows a caption plus the resulting state. Steps still come from a model computed in code where one exists (for example `@Transactional`). The "Demo" column above now describes the diagram's subject.
7. **Code windows** have a Copy button and wrap to the container width, with no sideways scroll. Snippets are written with lines of about 44 characters or less.
8. **In-browser Run** (CheerpJ, plain Java only, starting with predict-the-output) is a later, separate step. Spring code stays copy-only.

### Lesson standard (30 Nov 2026)
- Every lesson opens with **Basics first**: a definition, how it works, key terms, the smallest example, and 3–5 official-doc links (vendor reference docs and Javadoc only, no blogs). The content is our own; the links are optional depth.
- Flow diagrams are horizontal when the diagram is at least 640px wide and vertical on phones. Infrastructure nodes (`lane: 'side'`) sit in a full-width bar under the call chain.
