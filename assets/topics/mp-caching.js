// Microservices: caching with Spring's cache abstraction. The demo follows a lookup through the cache
// proxy and shows the common failures: self-invocation, stampedes on expiry, stale local caches across
// pods, unbounded default caches, and a shared Redis cache with a TTL.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CM = { id: 'cm', lane: 'side', label: 'CacheManager', sub: 'Caffeine, Redis, or a plain map' };

const SCENARIOS = [
  {
    id: 'hit', label: 'Miss, then hit',
    intro: 'ProductService.find(id) is annotated with @Cacheable("products"). Caching is enabled and Caffeine is on the classpath. A controller asks for product 42 twice.',
    nodes: [
      { id: 'call', label: 'find(42)', sub: 'through the proxy' },
      { id: 'miss', label: 'cache miss', sub: 'key 42 not found' },
      { id: 'db', label: 'method runs', sub: 'database query, 15 ms' },
      { id: 'hit', label: 'second call: hit', sub: 'returned from memory' },
      CM,
    ],
    steps: [
      { node: 'call', text: 'The controller calls the bean, which is really a proxy. The proxy builds the cache key from the arguments: 42.' },
      { node: 'miss', text: 'The products cache has no entry for 42.', kind: 'warn' },
      { node: 'db', text: 'The real method runs and queries the database. The proxy stores the result under key 42.' },
      { node: 'hit', text: 'The second call finds key 42 in the cache. The method does not run at all.', kind: 'ok' },
      { node: 'cm', text: 'The annotation decides when to cache. The CacheManager decides where: a local Caffeine cache, Redis, or another provider.', kind: 'tx' },
    ],
    outcome: { text: 'Second call served from cache', ok: true, facts: [['Key', 'built from the method arguments'], ['Needs', '@EnableCaching']] },
    code: `@Configuration
@EnableCaching
class CacheConfig { }

@Service
class ProductService {
    @Cacheable("products")
    public Product find(long id) {
        return repo.findById(id).orElseThrow();
    }
}`,
  },
  {
    id: 'self', label: 'Calling it from the same class',
    intro: 'ProductService.page(ids) loops over ids and calls this.find(id) for each one. find is @Cacheable.',
    nodes: [
      { id: 'outer', label: 'page(ids)', sub: 'through the proxy' },
      { id: 'inner', label: 'this.find(id)', sub: 'inside the object' },
      { id: 'skip', label: 'no proxy', sub: 'no cache lookup' },
      { id: 'db', label: 'database every time', sub: 'cache stays empty' },
      CM,
    ],
    steps: [
      { node: 'outer', text: 'The controller calls page() through the proxy. page() is not cached, so it simply runs.' },
      { node: 'inner', text: 'Inside page(), find(id) is called on this, the real object, not on the proxy.', kind: 'warn' },
      { node: 'skip', text: 'Caching is done by the proxy. A call that does not pass through it is a plain Java call.', kind: 'bad' },
      { node: 'db', text: 'Every product is read from the database on every request, and nothing is ever written to the cache.', kind: 'bad' },
      { node: 'cm', text: 'Same rule as @Transactional: move the cached method to another bean, or call it through the bean\'s proxy.', kind: 'tx' },
    ],
    outcome: { text: 'Cache never used', ok: false, facts: [['Cause', 'self-invocation skips the proxy'], ['Fix', 'cached method in another bean']] },
    code: `public List<Product> page(List<Long> ids) {
    return ids.stream().map(this::find).toList();   // bypasses the cache
}

// Fix: call a separate bean
public List<Product> page(List<Long> ids) {
    return ids.stream().map(productCache::find).toList();
}`,
  },
  {
    id: 'stampede', label: 'Popular entry expires',
    intro: 'The homepage entry is cached with expireAfterWrite of 10 minutes and is read about 500 times a second. Building it takes a 2 s database query.',
    nodes: [
      { id: 'expire', label: 'entry expires', sub: 'at 10:00:00' },
      { id: 'rush', label: '500 requests', sub: 'all miss together' },
      { id: 'db', label: '500 identical queries', sub: 'database overloaded' },
      { id: 'sync', label: 'sync = true', sub: 'one load, others wait' },
      CM,
    ],
    steps: [
      { node: 'expire', text: 'The entry is removed on schedule.' },
      { node: 'rush', text: 'During the next 2 seconds, about 1,000 requests arrive. Each finds no entry.', kind: 'warn' },
      { node: 'db', text: 'Each request runs the same expensive query. The database slows down, the query takes longer, and even more requests miss.', kind: 'bad' },
      { node: 'sync', text: 'With @Cacheable(sync = true), the provider locks the entry while one caller computes it; the others wait and then read the result.', kind: 'ok' },
      { node: 'cm', text: 'sync works per cache instance, so each pod still loads once. Refreshing popular entries before they expire avoids the gap entirely.', kind: 'tx' },
    ],
    outcome: { text: 'Hundreds of identical queries at once', ok: false, facts: [['Name', 'cache stampede'], ['Fixes', 'sync = true, refresh ahead, jittered TTLs']] },
    code: `@Cacheable(cacheNames = "homepage", sync = true)
public Homepage homepage() {
    return buildFromDatabase();      // 2 s, now run once per pod
}

# Caffeine can also reload entries in the background before they go stale
spring.cache.caffeine.spec: maximumSize=1000,expireAfterWrite=10m`,
  },
  {
    id: 'stale', label: 'Local caches, many pods',
    intro: 'The catalog service runs 4 pods, each with its own Caffeine cache (TTL 1 hour). An admin changes the price of product 42. The request lands on pod A.',
    nodes: [
      { id: 'update', label: 'price update', sub: 'on pod A' },
      { id: 'evict', label: '@CacheEvict on pod A', sub: 'only its own cache' },
      { id: 'others', label: 'pods B, C, D', sub: 'still old price' },
      { id: 'mix', label: 'users see both prices', sub: 'for up to an hour' },
      CM,
    ],
    steps: [
      { node: 'update', text: 'Pod A saves the new price in the database.' },
      { node: 'evict', text: '@CacheEvict removes product 42 from pod A\'s cache. That is the only cache it can reach.', kind: 'warn' },
      { node: 'others', text: 'Pods B, C and D still hold the old price and will keep serving it until their entries expire.', kind: 'bad' },
      { node: 'mix', text: 'Depending on which pod answers, a customer sees the new price or the old one, and checkout may disagree with the product page.', kind: 'bad' },
      { node: 'cm', text: 'Local caches suit data that can be stale for the TTL. Otherwise use a shared cache, short TTLs, or broadcast evictions (for example over Kafka).', kind: 'tx' },
    ],
    outcome: { text: '3 pods show the old price', ok: false, facts: [['Local cache', 'one copy per pod'], ['Options', 'shared cache, short TTL, eviction events']] },
    code: `@CacheEvict(cacheNames = "products", key = "#p.id")
public void updatePrice(Product p) {
    repo.save(p);                   // evicts on this pod only
}`,
  },
  {
    id: 'unbounded', label: 'No provider configured',
    intro: 'A service adds @EnableCaching and @Cacheable on lookups by customer id, but no cache library is on the classpath. 3 million customers use it over a week.',
    nodes: [
      { id: 'simple', label: 'simple provider', sub: 'ConcurrentHashMap' },
      { id: 'grow', label: 'entries pile up', sub: 'no size limit, no expiry' },
      { id: 'heap', label: 'heap full', sub: 'GC runs constantly' },
      { id: 'oom', label: 'OutOfMemoryError', sub: 'pod killed' },
      CM,
    ],
    steps: [
      { node: 'simple', text: 'With no provider found, Spring Boot falls back to a simple cache backed by a ConcurrentHashMap.' },
      { node: 'grow', text: 'A map never removes anything by itself. Every customer looked up stays in memory.', kind: 'warn' },
      { node: 'heap', text: 'Days later the heap is mostly cache. Garbage collection runs non-stop and latency climbs.', kind: 'bad' },
      { node: 'oom', text: 'The JVM runs out of memory and the pod restarts, emptying the cache, and the cycle begins again.', kind: 'bad' },
      { node: 'cm', text: 'The Spring Boot docs do not recommend the simple provider for production. Use Caffeine with a maximum size and expiry.', kind: 'tx' },
    ],
    outcome: { text: 'Heap fills up, OutOfMemoryError', ok: false, facts: [['Fallback', 'simple ConcurrentHashMap cache'], ['Fix', 'Caffeine with maximumSize and expiry']] },
    code: `<!-- add a real provider -->
<dependency>
  <groupId>com.github.ben-manes.caffeine</groupId>
  <artifactId>caffeine</artifactId>
</dependency>

spring.cache.caffeine.spec: maximumSize=50000,expireAfterWrite=15m`,
  },
  {
    id: 'redis', label: 'Shared Redis cache',
    intro: 'The catalog moves its products cache to Redis with a 10-minute TTL. All 4 pods use the same Redis. An admin updates product 42 on pod A.',
    nodes: [
      { id: 'update', label: 'update on pod A', sub: '@CacheEvict' },
      { id: 'shared', label: 'Redis entry removed', sub: 'one copy for all pods' },
      { id: 'next', label: 'next read, any pod', sub: 'miss, loads new price' },
      { id: 'cost', label: 'network hop', sub: 'about 1 ms, serialization' },
      CM,
    ],
    steps: [
      { node: 'update', text: 'Pod A saves the new price and evicts product 42.' },
      { node: 'shared', text: 'The eviction goes to Redis, which every pod reads from.', kind: 'ok' },
      { node: 'next', text: 'Whichever pod handles the next request misses, loads the new price and stores it for everyone.', kind: 'ok' },
      { node: 'cost', text: 'Every lookup is now a network call, values must be serializable, and Redis becomes a dependency that needs timeouts too.', kind: 'warn' },
      { node: 'cm', text: 'Some systems use both: a small local cache with a short TTL in front of a shared cache.', kind: 'tx' },
    ],
    outcome: { text: 'All pods see the same value', ok: true, facts: [['TTL', 'spring.cache.redis.time-to-live'], ['Cost', 'a network call per lookup']] },
    code: `spring:
  cache:
    type: redis
    redis:
      time-to-live: 10m
  data:
    redis:
      host: redis
      timeout: 200ms`,
  },
];

export const lesson = {
  prefix: 'ca',
  description: 'Caching in Spring Boot: @Cacheable, @CachePut and @CacheEvict, cache keys, the self-invocation trap, cache stampedes and sync = true, Caffeine sizes and TTLs, stale local caches across pods, the simple fallback provider, and shared Redis caches.',
  versions: ['Spring Boot 4.x', 'Spring Framework 7', 'Caffeine', 'Redis'],
  basics: {
    what: [
      'A cache keeps the results of expensive work, such as database queries or remote calls, so that repeated requests can be answered from memory.',
      'Spring\'s cache abstraction adds caching with annotations. The annotations describe when to read, write or remove entries; a CacheManager, such as Caffeine or Redis, stores them.',
    ],
    how: [
      'Turn caching on with @EnableCaching on a configuration class. Spring then wraps beans that use cache annotations in a proxy.',
      '@Cacheable checks the cache first and runs the method only on a miss. @CachePut always runs the method and stores the result. @CacheEvict removes entries, after the method by default.',
      'The key is built from the method arguments unless you give one, for example key = "#id". condition and unless decide whether a call is cached at all.',
      'Spring Boot picks a provider from the classpath, for example Redis or Caffeine. If it finds none, it uses a simple map with no size limit or expiry, which is not meant for production.',
      'Every cache needs a size limit and an expiry, and a decision about how stale the data may be, especially when each pod has its own local cache.',
    ],
    terms: [
      ['Hit / miss', 'The value was in the cache / it had to be computed.'],
      ['TTL', 'Time to live: how long an entry is kept before it expires.'],
      ['Eviction', 'Removing entries, by size limit, by expiry, or explicitly with @CacheEvict.'],
      ['Local cache', 'In the JVM\'s memory, one copy per pod. Very fast, can be stale across pods.'],
      ['Shared cache', 'A separate store such as Redis that all pods use. Consistent across pods, but a network call.'],
      ['Cache stampede', 'Many requests miss the same entry at once and all compute it.'],
      ['Cache-aside', 'Read from the cache, on a miss load from the source and store it. What @Cacheable does.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Configuration
@EnableCaching
class CacheConfig { }

@Service
class ProductService {
    @Cacheable(cacheNames = "products", key = "#id", unless = "#result == null")
    public Product find(long id) { return repo.findById(id).orElse(null); }

    @CacheEvict(cacheNames = "products", key = "#p.id")
    public void update(Product p) { repo.save(p); }
}

# application.yaml (Caffeine on the classpath)
spring:
  cache:
    cache-names: products
    caffeine:
      spec: maximumSize=10000,expireAfterWrite=10m`,
    },
    readMore: [
      { title: 'Caching', url: 'https://docs.spring.io/spring-boot/reference/io/caching.html', note: 'Spring Boot reference: providers, Caffeine and Redis settings' },
      { title: 'Declarative annotation-based caching', url: 'https://docs.spring.io/spring-framework/reference/integration/cache/annotations.html', note: 'Spring Framework reference: @Cacheable, keys, sync, proxies' },
      { title: 'Caffeine wiki', url: 'https://github.com/ben-manes/caffeine/wiki', note: 'Caffeine: eviction, expiry and refresh' },
    ],
  },
  sayIt: 'Spring\'s cache abstraction is a proxy: @Cacheable checks the cache and only runs the method on a miss, @CacheEvict removes entries, and the provider behind it is chosen by the CacheManager. Like @Transactional, it does not work for calls inside the same class. I always set a size limit and a TTL, because Boot\'s fallback is a plain map that grows forever. With local caches like Caffeine each pod has its own copy, so I only cache data that may be stale for the TTL, or use a shared cache like Redis. For hot entries I use sync = true or refresh ahead to avoid stampedes, and I treat the cache as an optimization: the service must still work, more slowly, if the cache is empty.',
  demoTitle: 'Follow the lookup',
  demoIntro: 'Pick a scenario and step through a cached call: when the cache is used, when it is skipped, and when it serves the wrong answer.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Caching scenarios'),
  code: [
    {
      label: 'Keys',
      note: 'Name the key explicitly when only some arguments matter.',
      bad: { title: 'Request object as key', code: `@Cacheable("prices")
public Price price(String sku, RequestContext ctx) { ... }
// the key includes ctx (new object per request): every call is a miss` },
      good: { title: 'Only what decides the result', code: `@Cacheable(cacheNames = "prices", key = "#sku")
public Price price(String sku, RequestContext ctx) { ... }` },
    },
    {
      label: 'Bounded cache',
      note: 'Every cache needs a maximum size and an expiry.',
      bad: { title: 'Fallback simple cache', code: `@EnableCaching    // and no cache library on the classpath
// ConcurrentHashMap: no limit, no expiry` },
      good: { title: 'Caffeine with limits', code: `@Bean
CacheManager cacheManager() {
    var cm = new CaffeineCacheManager("products", "prices");
    cm.setCaffeine(Caffeine.newBuilder()
        .maximumSize(10_000)
        .expireAfterWrite(Duration.ofMinutes(10))
        .recordStats());            // hit rate as a metric
    return cm;
}` },
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `Local (Caffeine)     nanoseconds, no network, one copy per pod
                     good for: reference data, config, data that may be stale for the TTL

Shared (Redis)       about a millisecond, one copy for all pods
                     good for: data that changes and must look the same everywhere

Both                 small local cache, short TTL, in front of Redis

Always               size limit, TTL, metrics on hit rate,
                     and the service still works when the cache is empty`,
    },
  ],
  misconceptions: [
    { wrong: '@Cacheable works on any method call.', right: 'Only calls that go through the Spring proxy. A call from another method in the same class is not cached.' },
    { wrong: 'Spring Boot gives me a production-ready cache by default.', right: 'Without a provider it uses a simple map with no size limit or expiry. Add Caffeine or Redis and configure limits.' },
    { wrong: '@CacheEvict keeps every pod consistent.', right: 'It evicts from the cache this pod talks to. With local caches, other pods keep their copies until they expire.' },
    { wrong: 'A higher TTL is always better.', right: 'It raises the hit rate and the staleness. Choose the TTL from how stale the data may be, not from performance alone.' },
    { wrong: 'sync = true prevents every stampede.', right: 'It makes callers of one cache instance wait for a single load. Each pod with its own cache still loads once, and it only works if the provider supports it.' },
  ],
  followUps: [
    { q: 'What is the difference between @Cacheable and @CachePut?', a: '@Cacheable skips the method on a hit. @CachePut always runs the method and puts the result in the cache, which is useful for updates that return the new value.' },
    { q: 'How do you decide what to cache?', a: 'Data that is read far more than it changes, expensive to produce, and acceptable to serve slightly stale. Measure the hit rate after: a cache with a low hit rate only adds memory use and staleness.' },
    { q: 'How do you cache null or missing results?', a: 'By default a null result can be stored, which protects the database from repeated lookups of missing ids. Use unless = "#result == null" if you would rather not, or cache a dedicated "not found" marker with a short TTL.' },
    { q: 'Should the service work without its cache?', a: 'Yes. After a restart or a Redis outage the cache is empty, and the database must survive the load, perhaps slowly. If it cannot, the cache has become a critical dependency and needs to be treated like one.' },
    { q: 'What is the difference between expireAfterWrite and refreshAfterWrite in Caffeine?', a: 'expireAfterWrite removes the entry, so the next caller waits for a reload. refreshAfterWrite keeps serving the old value while it reloads in the background, so callers never wait, at the price of slightly older data.' },
  ],
  quiz: [
    {
      q: 'OrderService.total() calls this.price(sku), which is @Cacheable. Why is the database still queried on every call?',
      options: ['The cache has expired', 'The call does not go through the proxy, so no caching happens', 'Caching needs @Transactional too', 'Keys are not set'],
      answer: 1,
      explain: 'Cache annotations are applied by the proxy. Calls inside the same object bypass it.',
    },
    {
      q: 'You add @EnableCaching and @Cacheable but no cache library. What does Spring Boot use?',
      options: ['Nothing: caching is off', 'Redis on localhost', 'Caffeine with a default size', 'A simple ConcurrentHashMap-based cache'],
      answer: 3,
      explain: 'The simple provider is the fallback. It has no size limit or expiry and is not recommended for production.',
    },
    {
      q: 'The catalog runs 6 pods with local Caffeine caches. A price update calls @CacheEvict on one pod. What do the other 5 serve?',
      options: ['The old price, until their entries expire', 'The new price', 'An error', 'Nothing until they restart'],
      answer: 0,
      explain: 'Each pod has its own local cache. The eviction only reaches the cache of the pod that handled the update.',
    },
    {
      q: 'A popular entry expires and hundreds of requests compute it at the same moment. Which attribute helps?',
      options: ['unless', 'condition', 'sync = true', 'beforeInvocation = true'],
      answer: 2,
      explain: 'sync = true asks the provider to lock the entry while one caller computes it; the others wait for that result.',
    },
    {
      q: '@Cacheable("prices") is on price(String sku, RequestContext ctx). The hit rate is 0%. Why?',
      options: ['Prices change too often', 'The default key includes ctx, a new object on every request', 'Caffeine is misconfigured', 'Strings cannot be keys'],
      answer: 1,
      explain: 'By default the key is built from all arguments. Use key = "#sku" so only the SKU decides.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
