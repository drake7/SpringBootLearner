// Lesson registry. Pure data (no DOM) so scripts/prerender.mjs can import it in Node.
// tier: 'free' | 'paid' — reserved for a later paywall; nothing reads it yet.
// ready: false renders a "coming soon" page and is skipped by prerender and smoke tests.
export const SITE = {
  name: 'SpringBootJavaInterviewPrep',
  tagline: 'Java 25 and Spring Boot 4 interview prep you can poke at.',
  baseline: 'Java 25 LTS · Spring Boot 4.x',
};

export const XP = { assessment: 100, predict: 20 };

export const GLOBAL_BADGES = [
  { id: 'first-lesson', name: 'First Commit', rule: 'Finish any lesson assessment' },
  { id: 'streak-3', name: 'Warm Cache', rule: '3-day streak' },
  { id: 'streak-7', name: 'Hot Path', rule: '7-day streak' },
];

export const CHAPTERS = [
  {
    id: "java-core",
    n: 1,
    title: "Java core",
    blurb: "The contracts every other topic leans on.",
    lessons: [
      {
        id: "core-equals-hashcode",
        title: "equals/hashCode contract",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "core-immutability",
        title: "Immutability and final",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "core-strings",
        title: "String pool and strings",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "core-pass-by-value",
        title: "Pass-by-value",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "core-exceptions",
        title: "Exceptions and try-with-resources",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "core-generics",
        title: "Generics and type erasure",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "core-oop",
        title: "OOP: overloading, overriding, interfaces",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "core-reflection",
        title: "Annotations and reflection",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "core-io-serialization",
        title: "I/O, NIO and serialization",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "core-design-patterns",
        title: "Design patterns in Java and Spring",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "collections",
    n: 2,
    title: "Collections internals",
    blurb: "What the JDK collections do under the hood, and what it costs.",
    lessons: [
      {
        id: "col-hashmap",
        title: "HashMap internals",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "col-concurrenthashmap",
        title: "ConcurrentHashMap",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "col-list-costs",
        title: "ArrayList vs LinkedList and friends",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "col-iterators",
        title: "Fail-fast vs fail-safe iterators",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "col-treemap-comparator",
        title: "TreeMap, Comparable and Comparator",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "concurrency",
    n: 3,
    title: "Concurrency",
    blurb: "Threads, locks, memory visibility, pools and virtual threads.",
    lessons: [
      {
        id: "cc-thread-lifecycle",
        title: "Thread lifecycle",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "cc-locks",
        title: "synchronized vs ReentrantLock",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "cc-volatile-jmm",
        title: "volatile and happens-before",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "cc-sync-utilities",
        title: "Latches, barriers, semaphores, queues",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "cc-thread-pools",
        title: "ExecutorService, pool sizing, rejection",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "cc-completablefuture",
        title: "CompletableFuture",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "cc-deadlock",
        title: "Deadlock and livelock",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "cc-virtual-threads",
        title: "Virtual threads (Java 21)",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "jvm",
    n: 4,
    title: "JVM and memory",
    blurb: "Memory areas, class loading, GC and diagnosing a sick JVM.",
    lessons: [
      {
        id: "jvm-memory",
        title: "Heap, stack, metaspace, JIT",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "jvm-classloading",
        title: "Class loading",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "jvm-gc",
        title: "GC generations",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "jvm-g1-zgc",
        title: "G1, ZGC and choosing a collector",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "jvm-leaks",
        title: "Memory leaks",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "jvm-oom",
        title: "OOM types",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "jvm-dumps",
        title: "Reading heap and thread dumps",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "modern-java",
    n: 5,
    title: "Modern Java (8 → 21)",
    blurb: "Lambdas and streams through records, sealed types and patterns.",
    lessons: [
      {
        id: "mj-lambdas",
        title: "Lambdas and functional interfaces",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "mj-streams",
        title: "Streams: laziness and parallel pitfalls",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "mj-collectors",
        title: "Collectors",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "mj-optional",
        title: "Optional",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "mj-records-sealed",
        title: "Records and sealed classes",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mj-pattern-matching",
        title: "Pattern matching and switch expressions",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "spring-core",
    n: 6,
    title: "Spring core",
    blurb: "The container, bean lifecycle and the proxies behind the magic.",
    lessons: [
      {
        id: "spring-ioc-di",
        title: "IoC and dependency injection",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "spring-scopes",
        title: "Bean scopes",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "spring-lifecycle",
        title: "Bean lifecycle and BeanPostProcessor",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "spring-circular",
        title: "Circular dependencies",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "spring-proxies",
        title: "Proxies: JDK vs CGLIB",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "spring-aop",
        title: "AOP",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "spring-boot",
    n: 7,
    title: "Spring Boot",
    blurb: "Auto-configuration, config precedence, startup and Actuator.",
    lessons: [
      {
        id: "boot-auto-config",
        title: "Auto-configuration and @Conditional",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "boot-starters-startup",
        title: "Starters and startup sequence",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "boot-config-profiles",
        title: "Externalized config, profiles, precedence",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "boot-actuator",
        title: "Actuator",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "web-rest",
    n: 8,
    title: "Web and REST",
    blurb: "The request path, errors, validation and API contracts.",
    lessons: [
      {
        id: "web-request-flow",
        title: "Request flow: filters, DispatcherServlet, interceptors",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "web-validation",
        title: "Validation",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "web-exception-handling",
        title: "Global exception handling",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "web-idempotency",
        title: "Idempotency",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "web-api-design",
        title: "Versioning and pagination",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "web-webflux",
        title: "WebFlux vs MVC",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "data",
    n: 9,
    title: "Data",
    blurb: "JPA, Hibernate, transactions, pooling and locking.",
    lessons: [
      {
        id: "data-jdbc",
        title: "JDBC fundamentals",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "data-persistence-context",
        title: "Persistence context and dirty checking",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "data-jpa-mapping",
        title: "JPA mapping and relationships",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "data-spring-data",
        title: "Spring Data repositories and queries",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "data-n-plus-one",
        title: "Lazy vs eager, N+1, LazyInitializationException",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "data-transactional",
        title: "@Transactional deep dive",
        kind: "review",
        predict: true,
        tier: "free",
        ready: true,
        flagship: true,
        badge: {
          id: "proxy-whisperer",
          name: "Proxy Whisperer",
          rule: "Score 80%+ on the @Transactional review"
        }
      },
      {
        id: "data-isolation",
        title: "Isolation levels and anomalies",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "data-hikari",
        title: "Connection pooling (HikariCP)",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "data-locking",
        title: "Optimistic vs pessimistic locking",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "security",
    n: 10,
    title: "Security",
    blurb: "Filter chain, tokens, CORS/CSRF and method security.",
    lessons: [
      {
        id: "sec-filter-chain",
        title: "Security filter chain",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "sec-authn-authz",
        title: "Authentication vs authorization",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "sec-jwt-oauth2",
        title: "JWT and OAuth2 flows",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "sec-csrf-cors",
        title: "CSRF and CORS",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "sec-method-security",
        title: "Method security",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "testing",
    n: 11,
    title: "Testing",
    blurb: "Choosing the right test slice and avoiding mock traps.",
    lessons: [
      {
        id: "test-slices",
        title: "Unit vs slice vs integration tests",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "test-mockito",
        title: "Mockito pitfalls",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: false
      },
      {
        id: "test-testcontainers",
        title: "Testcontainers",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "microservices",
    n: 12,
    title: "Microservices and production",
    blurb: "Resilience, Kafka, caching, observability and shutdown.",
    lessons: [
      {
        id: "mp-timeouts-retries",
        title: "Timeouts, retries, backoff, bulkheads",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-circuit-breaker",
        title: "Circuit breaker",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-kafka",
        title: "Kafka consumer groups and offsets",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-kafka-delivery",
        title: "Kafka delivery: commits, retries, DLT, exactly-once",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-caching",
        title: "Caching",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-observability",
        title: "Observability (Micrometer, tracing)",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-graceful-shutdown",
        title: "Graceful shutdown and health probes",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "mp-platform",
        title: "Containers, Kubernetes and the JVM",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  },
  {
    id: "incidents",
    n: 13,
    title: "Production incidents (capstone)",
    blurb: "Timed production incidents: read the evidence, find the fix.",
    lessons: [
      {
        id: "inc-p99-after-deploy",
        title: "API p99 jumped after deploy",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "inc-pool-exhausted",
        title: "Connection pool exhausted",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "inc-duplicate-payments",
        title: "Duplicate payments after retry",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "inc-oom-every-6h",
        title: "OOM every 6 hours",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "inc-tx-not-rolling-back",
        title: "@Transactional not rolling back",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      },
      {
        id: "inc-kafka-lag",
        title: "Kafka consumer lag growing",
        kind: "review",
        predict: false,
        tier: "free",
        ready: false
      }
    ]
  }
];

export const allLessons = () => CHAPTERS.flatMap((c) => c.lessons.map((l) => ({ ...l, chapter: c })));
export const findLesson = (id) => allLessons().find((l) => l.id === id);
export const findChapter = (id) => CHAPTERS.find((c) => c.id === id);
