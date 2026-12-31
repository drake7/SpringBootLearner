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
        ready: true
      },
      {
        id: "core-immutability",
        title: "Immutability and final",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "core-strings",
        title: "String pool and strings",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "core-pass-by-value",
        title: "Pass-by-value",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "core-exceptions",
        title: "Exceptions and try-with-resources",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "core-generics",
        title: "Generics and type erasure",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "core-oop",
        title: "OOP: overloading, overriding, interfaces",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "core-reflection",
        title: "Annotations and reflection",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "core-io-serialization",
        title: "I/O, NIO and serialization",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "core-design-patterns",
        title: "Design patterns in Java and Spring",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "col-concurrenthashmap",
        title: "ConcurrentHashMap",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "col-list-costs",
        title: "ArrayList vs LinkedList and friends",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "col-iterators",
        title: "Fail-fast vs fail-safe iterators",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "col-treemap-comparator",
        title: "TreeMap, Comparable and Comparator",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "cc-locks",
        title: "synchronized vs ReentrantLock",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-volatile-jmm",
        title: "volatile and happens-before",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "cc-sync-utilities",
        title: "Latches, barriers, semaphores, queues",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-thread-pools",
        title: "ExecutorService, pool sizing, rejection",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-completablefuture",
        title: "CompletableFuture",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "cc-deadlock",
        title: "Deadlock and livelock",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-virtual-threads",
        title: "Virtual threads (Java 21)",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "jvm-classloading",
        title: "Class loading",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "jvm-gc",
        title: "GC generations",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "jvm-g1-zgc",
        title: "G1, ZGC and choosing a collector",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "jvm-leaks",
        title: "Memory leaks",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "jvm-oom",
        title: "OOM types",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "jvm-dumps",
        title: "Reading heap and thread dumps",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "modern-java",
    n: 5,
    title: "Modern Java (8 → 25)",
    blurb: "Lambdas and streams through records, sealed types and patterns.",
    lessons: [
      {
        id: "mj-lambdas",
        title: "Lambdas and functional interfaces",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "mj-streams",
        title: "Streams: laziness and parallel pitfalls",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "mj-collectors",
        title: "Collectors",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "mj-optional",
        title: "Optional",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "mj-records-sealed",
        title: "Records and sealed classes",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "mj-pattern-matching",
        title: "Pattern matching and switch expressions",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "spring-scopes",
        title: "Bean scopes",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "spring-lifecycle",
        title: "Bean lifecycle and BeanPostProcessor",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "spring-circular",
        title: "Circular dependencies",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "spring-proxies",
        title: "Proxies: JDK vs CGLIB",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "spring-aop",
        title: "AOP",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "boot-starters-startup",
        title: "Starters and startup sequence",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "boot-config-profiles",
        title: "Externalized config, profiles, precedence",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "boot-actuator",
        title: "Actuator",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "web-validation",
        title: "Validation",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "web-exception-handling",
        title: "Global exception handling",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "web-idempotency",
        title: "Idempotency",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "web-api-design",
        title: "Versioning and pagination",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "web-webflux",
        title: "WebFlux vs MVC",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "data-persistence-context",
        title: "Persistence context and dirty checking",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "data-jpa-mapping",
        title: "JPA mapping and relationships",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "data-spring-data",
        title: "Spring Data repositories and queries",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "data-n-plus-one",
        title: "Lazy vs eager, N+1, LazyInitializationException",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "data-hikari",
        title: "Connection pooling (HikariCP)",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "data-locking",
        title: "Optimistic vs pessimistic locking",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "sec-authn-authz",
        title: "Authentication vs authorization",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sec-jwt-oauth2",
        title: "JWT and OAuth2 flows",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sec-csrf-cors",
        title: "CSRF and CORS",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sec-method-security",
        title: "Method security",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "test-mockito",
        title: "Mockito pitfalls",
        kind: "quiz",
        predict: true,
        tier: "free",
        ready: true
      },
      {
        id: "test-testcontainers",
        title: "Testcontainers",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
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
        ready: true
      },
      {
        id: "mp-circuit-breaker",
        title: "Circuit breaker",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "mp-kafka",
        title: "Kafka consumer groups and offsets",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "mp-kafka-delivery",
        title: "Kafka delivery: commits, retries, DLT, exactly-once",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "mp-caching",
        title: "Caching",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "mp-observability",
        title: "Observability (Micrometer, tracing)",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "mp-graceful-shutdown",
        title: "Graceful shutdown and health probes",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "mp-platform",
        title: "Containers, Kubernetes and the JVM",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "batch-files",
    n: 13,
    title: "Batch and file transfer",
    blurb: "Spring Batch jobs that restart cleanly, and SFTP transfers that are reliable and secure.",
    lessons: [
      {
        id: "batch-basics",
        title: "Jobs, steps and chunks",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "batch-restart",
        title: "Restart, skip and retry",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "batch-scaling",
        title: "Scaling batch jobs",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sftp-transfer",
        title: "SFTP with Spring Integration",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sftp-reliability",
        title: "Reliable file transfer",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sftp-security",
        title: "Securing SFTP",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "incidents",
    n: 14,
    title: "Production incidents (capstone)",
    blurb: "Timed production incidents: read the evidence, find the fix.",
    lessons: [
      {
        id: "inc-p99-after-deploy",
        title: "API p99 jumped after deploy",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "inc-pool-exhausted",
        title: "Connection pool exhausted",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "inc-duplicate-payments",
        title: "Duplicate payments after retry",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "inc-oom-every-6h",
        title: "OOM every 6 hours",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "inc-tx-not-rolling-back",
        title: "@Transactional not rolling back",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "inc-kafka-lag",
        title: "Kafka consumer lag growing",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "system-design",
    n: 15,
    title: "System design",
    blurb: "The building blocks of large systems, then seven case studies from requirements to failure.",
    lessons: [
      {
        id: "sd-requirements",
        title: "Requirements: from vague to clear",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-quality",
        title: "Speed, scale and uptime",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-apis",
        title: "Choosing an API style",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-edge",
        title: "CDN, load balancer and gateway",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-architecture",
        title: "Monolith, services and events",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-databases",
        title: "Choosing a database",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-scale-data",
        title: "Indexes, replicas, shards and CAP",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-big-data",
        title: "Batch and stream processing",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-forum",
        title: "Case: discussion forum",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-marketplace",
        title: "Case: online marketplace",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-image-sharing",
        title: "Case: image sharing network",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-video",
        title: "Case: video streaming",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-chat",
        title: "Case: instant messaging",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-typeahead",
        title: "Case: search suggestions",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "sd-ride-sharing",
        title: "Case: ride sharing",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "ai",
    n: 16,
    title: "AI engineering with Claude",
    blurb: "Build AI features you can trust, with Java and fintech examples: from the first call to evaluations, security, cost and leading the work.",
    lessons: [
      {
        id: "ai-llm",
        title: "How language models work",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-first-call",
        title: "Your first Claude call in Java",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-prompts",
        title: "Prompts as part of your code",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-structured",
        title: "Structured output you can trust",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-tools",
        title: "Tool use: let the model call your code",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-rag",
        title: "Retrieval: answers from your documents",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-agents",
        title: "Workflows and agents",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-mcp",
        title: "MCP: share tools between teams",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-evals",
        title: "Evaluations: prove that it works",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-cost",
        title: "Cost and speed",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-reliability",
        title: "When the model is slow, down or wrong",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-security",
        title: "Prompt injection and data leaks",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-when-not",
        title: "When not to use AI",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-governance",
        title: "Regulation, audit and human review",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-case-disputes",
        title: "Case: an assistant for card disputes",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-case-alerts",
        title: "Case: fraud alerts",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ai-lead",
        title: "Leading AI work as a staff engineer",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "fintech",
    n: 17,
    title: "Fintech engineering",
    blurb: "Ledgers, payment flows, Canadian rails, sagas, reconciliation, compliance and reliability.",
    lessons: [
      {
        id: "ft-ledger",
        title: "Double-entry ledgers and money amounts",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ft-payment-flows",
        title: "Card payments: authorize, capture, refund, chargeback",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ft-canada-rails",
        title: "Canadian payment rails: EFT, Lynx, Interac and RTR",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ft-saga-outbox",
        title: "Sagas and the outbox for money",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ft-reconciliation",
        title: "Reconciliation and audit trails",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ft-risk-compliance",
        title: "Fraud, KYC, AML and PCI scope",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ft-reliability",
        title: "SLOs and disaster recovery for payments",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "staff",
    n: 18,
    title: "Staff engineer skills",
    blurb: "The role and its interview rounds, design docs, migrations across teams, and leadership stories.",
    lessons: [
      {
        id: "st-role",
        title: "What staff means and how interviews test it",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "st-design-doc",
        title: "Design docs and defending trade-offs",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "st-migration",
        title: "Leading a migration across teams",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "st-stories",
        title: "Stories that show leadership",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "distributed-systems",
    n: 19,
    title: "Distributed systems",
    blurb: "How many servers work together: choosing a leader, finding each other, sharing data and surviving a region failure.",
    lessons: [
      {
        id: "ds-leader-election",
        title: "Leader election and fencing",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ds-service-discovery",
        title: "Service discovery and health checks",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ds-wire-formats",
        title: "JSON, Protobuf and safe changes",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ds-document-search",
        title: "Distributed document search",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ds-consistent-hashing",
        title: "Consistent hashing",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "ds-cloud-regions",
        title: "Zones, regions and failover",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  },
  {
    id: "claude-code-tdd",
    n: 20,
    title: "Spring Boot with Claude Code",
    blurb: "Build with an AI agent and stay in control: spec first, tests before code, a well prepared project, careful review.",
    lessons: [
      {
        id: "cc-spec-first",
        title: "Spec first: rules and examples",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-acceptance-tests",
        title: "Acceptance tests, ports and adapters",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-tdd-loop",
        title: "The TDD loop with an agent",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-project-setup",
        title: "CLAUDE.md, skills and hooks",
        kind: "quiz",
        predict: false,
        tier: "free",
        ready: true
      },
      {
        id: "cc-review",
        title: "Reviewing AI-written code",
        kind: "review",
        predict: false,
        tier: "free",
        ready: true
      }
    ]
  }
];

export const allLessons = () => CHAPTERS.flatMap((c) => c.lessons.map((l) => ({ ...l, chapter: c })));
export const findLesson = (id) => allLessons().find((l) => l.id === id);
export const findChapter = (id) => CHAPTERS.find((c) => c.id === id);
