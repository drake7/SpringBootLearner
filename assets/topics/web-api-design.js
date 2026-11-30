// Web and REST: API versioning and pagination. The demo follows requests through Spring Framework 7
// API versioning (header, baseline versions, missing version, deprecation) and through offset versus
// keyset pagination.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const STRATEGY = { id: 'strategy', lane: 'side', label: 'ApiVersionStrategy', sub: 'resolve, parse, validate' };
const DB = { id: 'db', lane: 'side', label: 'Database', sub: 'orders(id, created_at, ...)' };

const SCENARIOS = [
  {
    id: 'header', label: 'Version from a header',
    intro: 'Versioning is enabled with the header API-Version. A client calls GET /accounts/7 with API-Version: 1.1. The controller has methods for version 1.1 and 2.0.',
    nodes: [
      { id: 'req', label: 'GET /accounts/7', sub: 'API-Version: 1.1' },
      { id: 'parse', label: 'parsed as 1.1.0', sub: 'semantic version' },
      { id: 'match', label: 'version = "1.1"', sub: 'method selected' },
      { id: 'resp', label: '200, v1.1 shape' },
      STRATEGY,
    ],
    steps: [
      { node: 'req', text: 'The client says which version it expects, outside the path.' },
      { node: 'strategy', text: 'The configured resolver reads the header. Other built-in options read a query parameter, a path segment or a media type parameter.' },
      { node: 'parse', text: 'The default parser treats it as a semantic version, so 1.1 means 1.1.0 and versions compare correctly.' },
      { node: 'match', text: 'Request mapping now includes the version, so the same path can map to different methods.', kind: 'ok' },
      { node: 'resp', text: 'The v1.1 method answers. A v2 client on the same URL gets the v2 method.', kind: 'ok' },
    ],
    outcome: { text: 'Same path, chosen by version', ok: true, facts: [['Resolvers', 'header, query, path, media type'], ['Parser', 'semantic by default']] },
    code: `spring:
  mvc:
    apiversion:
      use:
        header: API-Version

@GetMapping(path = "/accounts/{id}", version = "1.1")
AccountV1 getV1(@PathVariable long id) { ... }

@GetMapping(path = "/accounts/{id}", version = "2.0")
AccountV2 getV2(@PathVariable long id) { ... }`,
  },
  {
    id: 'baseline', label: 'Baseline versions',
    intro: 'A controller maps GET /accounts/{id} with no version, version "1.1", version "1.2+" and version "1.5". A client sends 1.3.',
    nodes: [
      { id: 'req', label: 'API-Version: 1.3' },
      { id: 'candidates', label: 'candidates ≤ 1.3', sub: 'none, 1.1, 1.2+' },
      { id: 'pick', label: '"1.2+" chosen', sub: 'closest at or below' },
      { id: 'why', label: 'fewer methods', sub: 'only add one when it changes' },
      STRATEGY,
    ],
    steps: [
      { node: 'req', text: 'Version 1.3 has no method of its own.' },
      { node: 'strategy', text: '1.3 must be a supported version: one declared in a mapping or configured explicitly. Otherwise the request is rejected with 400.' },
      { node: 'candidates', text: 'A fixed version matches only itself, so "1.5" and "1.1" do not match 1.3. "1.2+" matches 1.2 and every supported version above, and no value matches any version.' },
      { node: 'pick', text: 'Spring picks the highest matching version at or below the request, so "1.2+" handles 1.3.', kind: 'ok' },
      { node: 'why', text: 'You add a new method only when an endpoint actually changes, not for every release.', kind: 'tx' },
    ],
    outcome: { text: '"1.2+" serves 1.3', ok: true, facts: [['"1.2"', 'exactly 1.2'], ['"1.2+"', '1.2 and above']] },
    code: `@GetMapping                     Account get()       // any version, least specific
@GetMapping(version = "1.1")    Account get1_1()    // exactly 1.1
@GetMapping(version = "1.2+")   Account get1_2()    // 1.2, 1.3, 1.4 ...
@GetMapping(version = "1.5")    Account get1_5()    // exactly 1.5`,
  },
  {
    id: 'missing', label: 'No version sent',
    intro: 'Versioning is enabled with a header. An old script calls GET /accounts/7 without any API-Version header.',
    nodes: [
      { id: 'req', label: 'no API-Version header' },
      { id: 'required', label: 'version required', sub: 'the default' },
      { id: 'error', label: '400 Bad Request', sub: 'MissingApiVersionException' },
      { id: 'default', label: 'or a default version', sub: 'spring.mvc.apiversion.default' },
      STRATEGY,
    ],
    steps: [
      { node: 'req', text: 'The client sends no version.' },
      { node: 'strategy', text: 'Once versioning is enabled, a version is required by default.', kind: 'warn' },
      { node: 'required', text: 'There is nothing to choose a method with.' },
      { node: 'error', text: 'Spring raises MissingApiVersionException, which becomes a 400.', kind: 'bad' },
      { node: 'default', text: 'If old clients must keep working, configure a default version, which is used when none is sent.', kind: 'ok' },
    ],
    outcome: { text: '400 without a version', ok: false, facts: [['Default', 'version required'], ['Option', 'set a default version']] },
    code: `spring:
  mvc:
    apiversion:
      default: 1.0.0
      use:
        header: API-Version`,
  },
  {
    id: 'deprecated', label: 'Retiring a version',
    intro: 'Version 1.x will be switched off on 1 June 2027. Clients must hear about it long before.',
    nodes: [
      { id: 'req', label: 'API-Version: 1.1' },
      { id: 'handler', label: 'deprecation handler', sub: 'built in' },
      { id: 'headers', label: 'Deprecation, Sunset, Link', sub: 'on every 1.x response' },
      { id: 'track', label: 'watch traffic by version', sub: 'then switch off' },
      STRATEGY,
    ],
    steps: [
      { node: 'req', text: 'A client still on 1.1 makes a normal call.' },
      { node: 'strategy', text: 'An ApiVersionDeprecationHandler is configured for versions below 2.0.' },
      { node: 'handler', text: 'The built-in StandardApiVersionDeprecationHandler adds standard headers to the response.' },
      { node: 'headers', text: 'Deprecation (RFC 9745) says the version is deprecated, Sunset (RFC 8594) gives the end date, and Link can point to the migration guide.', kind: 'ok' },
      { node: 'track', text: 'Record a metric tagged with the version, and contact remaining clients before the sunset date.', kind: 'tx' },
    ],
    outcome: { text: 'Clients warned in every response', ok: true, facts: [['Headers', 'Deprecation, Sunset, Link'], ['Then', 'measure usage, then remove']] },
    code: `HTTP/1.1 200
Deprecation: @1764460800
Sunset: Tue, 01 Jun 2027 00:00:00 GMT
Link: <https://api.example.com/migrate-v2>; rel="deprecation"`,
  },
  {
    id: 'offset', label: 'Deep offset pages',
    intro: 'GET /orders?page=5000&size=20 on a table with 3 million orders, sorted by created_at. New orders arrive every second.',
    nodes: [
      { id: 'req', label: 'page 5000, size 20' },
      { id: 'scan', label: 'OFFSET 100000', sub: 'read and discard' },
      { id: 'count', label: 'count(*) for Page', sub: 'another full scan' },
      { id: 'drift', label: 'rows shift', sub: 'duplicates and gaps' },
      DB,
    ],
    steps: [
      { node: 'req', text: 'Spring Data turns page and size into a Pageable, which becomes LIMIT 20 OFFSET 100000.' },
      { node: 'db', text: 'The database must find and skip 100,000 rows before returning 20. Cost grows with the page number.', kind: 'warn' },
      { node: 'scan', text: 'Deep pages get slower and slower, and scrapers love them.', kind: 'bad' },
      { node: 'count', text: 'Returning a Page also runs a count query for the total. A Slice skips it.', kind: 'warn' },
      { node: 'drift', text: 'When new rows arrive between requests, items move between pages, so clients see duplicates or miss items.', kind: 'bad' },
    ],
    outcome: { text: 'Slow deep pages, shifting results', ok: false, facts: [['Cost', 'grows with offset'], ['Plus', 'count query for Page']] },
    code: `@GetMapping("/orders")
Page<OrderDto> list(@PageableDefault(size = 20, sort = "createdAt") Pageable pageable) {
    return orders.findAll(pageable).map(OrderDto::from);   // LIMIT + OFFSET + count
}`,
  },
  {
    id: 'keyset', label: 'Keyset pagination',
    intro: 'The same list uses a cursor: the client sends the created_at and id of the last order it saw.',
    nodes: [
      { id: 'req', label: 'GET /orders?after=...', sub: 'opaque cursor' },
      { id: 'seek', label: 'WHERE (created_at, id) < ...', sub: 'index seek' },
      { id: 'page', label: '20 rows + next cursor' },
      { id: 'stable', label: 'stable under inserts', sub: 'no total, no jumps' },
      DB,
    ],
    steps: [
      { node: 'req', text: 'The cursor encodes the sort key of the last row, usually base64 so clients treat it as opaque.' },
      { node: 'db', text: 'With an index on (created_at, id), the database jumps straight to that position.', kind: 'ok' },
      { node: 'seek', text: 'Page 5000 costs the same as page 1. The id breaks ties between equal timestamps.', kind: 'ok' },
      { node: 'page', text: 'The response returns the items and the cursor for the next page.' },
      { node: 'stable', text: 'New rows do not shift what comes next. The trade-off: no total count and no jumping to page 4,000.', kind: 'tx' },
    ],
    outcome: { text: 'Constant cost, stable pages', ok: true, facts: [['Needs', 'unique, indexed sort key'], ['Gives up', 'total and random page access']] },
    code: `Window<Order> findFirst20ByOrderByCreatedAtDescIdDesc(ScrollPosition position);

Window<Order> w = orders.findFirst20ByOrderByCreatedAtDescIdDesc(ScrollPosition.keyset());
ScrollPosition next = w.positionAt(w.size() - 1);   // encode as the next cursor`,
  },
];

export const lesson = {
  prefix: 'av',
  description: 'REST API versioning and pagination in Spring Boot 4: Spring Framework 7 built-in API versioning with header, query, path or media type resolvers, fixed and baseline versions, required and default versions, deprecation with Deprecation and Sunset headers, and offset versus keyset pagination with Pageable, Page, Slice and Window.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Versioning lets an API change without breaking existing clients: old clients keep calling version 1 while new ones move to version 2.',
      'Pagination returns large lists in pieces, so neither the server nor the client has to handle millions of rows at once.',
    ],
    how: [
      'Spring Framework 7 has built-in API versioning. You choose where the version comes from (a header, a query parameter, a path segment or a media type parameter) through properties or WebMvcConfigurer.configureApiVersioning.',
      'Controller methods declare a version, either fixed ("1.1") or a baseline ("1.2+") that also covers later versions. Unsupported or missing versions are rejected with 400 unless you set a default.',
      'Deprecated versions can announce themselves with standard Deprecation, Sunset and Link headers.',
      'Offset pagination (page and size, LIMIT and OFFSET) is simple and supports jumping to any page, but gets slower on deep pages and shifts when data changes.',
      'Keyset (cursor) pagination continues from the last row seen, using an index, so every page costs the same and stays stable. Spring Data supports it with Window and ScrollPosition.',
    ],
    terms: [
      ['API version', 'A label for a version of the contract, such as 1.2.'],
      ['Baseline version', 'A mapping like "1.2+" that serves that version and later ones.'],
      ['Sunset', 'A header giving the date a version stops working.'],
      ['Pageable', 'Spring Data request for page number, size and sort.'],
      ['Page vs Slice', 'Page includes a total count; Slice only knows if there is a next page.'],
      ['Cursor', 'An opaque token marking where the next page starts.'],
    ],
    example: {
      title: 'Smallest example',
      code: `# application.yaml
spring.mvc.apiversion.use.header: API-Version

@RestController
@RequestMapping("/accounts")
class AccountController {
    @GetMapping(path = "/{id}", version = "1.0")  AccountV1 v1(@PathVariable long id) { ... }
    @GetMapping(path = "/{id}", version = "2.0+") AccountV2 v2(@PathVariable long id) { ... }

    @GetMapping
    Slice<AccountV2> list(Pageable pageable) { ... }      // ?page=0&size=20&sort=name
}`,
    },
    readMore: [
      { title: 'API versioning', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc-versioning.html', note: 'Spring Framework reference: resolvers, parser, deprecation' },
      { title: 'Mapping requests', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-requestmapping.html', note: 'Spring Framework reference: the version attribute' },
      { title: 'Servlet web applications', url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html', note: 'Spring Boot reference: spring.mvc.apiversion properties' },
      { title: 'Spring Data JPA', url: 'https://docs.spring.io/spring-data/jpa/reference/', note: 'Spring Data reference: paging, Slice and scrolling' },
    ],
  },
  sayIt: 'For versioning I prefer a header or media type over the path, and in Spring Boot 4 I use the built-in API versioning from Spring Framework 7: I configure where the version comes from, then map methods with version = "1.1", or a baseline like "1.2+" that also serves later versions, so I only add a method when an endpoint really changes. A missing or unsupported version is a 400 unless I configure a default. When retiring a version I send Deprecation and Sunset headers and watch traffic per version before removing it. For pagination, offset with Pageable is fine for small, admin-style lists, and I return a Slice if no one needs the total. For large or fast-changing feeds I use keyset pagination with an opaque cursor, which costs the same on every page and does not skip or repeat items.',
  demoTitle: 'Follow the request',
  demoIntro: 'Pick a scenario and step through how a version is chosen, or how a page is fetched.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Versioning and pagination scenarios'),
  code: [
    {
      label: 'Versioning',
      note: 'Configure once, map by version.',
      bad: { title: 'Copied controllers per version', code: `@RestController @RequestMapping("/v1/accounts") class AccountControllerV1 { ... }
@RestController @RequestMapping("/v2/accounts") class AccountControllerV2 { ... }   // everything duplicated` },
      good: { title: 'Built-in versioning', code: `@Configuration
class ApiVersions implements WebMvcConfigurer {
    @Override
    public void configureApiVersioning(ApiVersionConfigurer c) {
        c.useRequestHeader("API-Version")
         .addSupportedVersions("1.0", "1.1", "2.0")
         .setDefaultVersion("1.0");
    }
}

@GetMapping(path = "/accounts/{id}", version = "2.0+")
AccountV2 get(@PathVariable long id) { ... }      // only the endpoints that changed` },
    },
    {
      label: 'Pages',
      note: 'Return a stable DTO, not Spring Data\'s internal PageImpl.',
      bad: { title: 'Serialising PageImpl directly', code: `@GetMapping("/orders")
Page<Order> list(Pageable p) { return orders.findAll(p); }   // entity + unstable JSON shape` },
      good: { title: 'DTO page shape', code: `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)
@Configuration class WebConfig {}

@GetMapping("/orders")
Page<OrderDto> list(@PageableDefault(size = 20) Pageable p) {
    return orders.findAll(p).map(OrderDto::from);   // serialised as content + page metadata
}` },
    },
    {
      label: 'Choosing',
      lang: 'text',
      code: `                 Offset (page, size)        Keyset (cursor)
Jump to page N   yes                        no
Total count      yes (Page), extra query    no
Deep pages       slower and slower          constant cost
Data changes     duplicates or gaps         stable
Needs            any sort                   unique indexed sort key
Fits             admin tables, small lists  feeds, exports, infinite scroll`,
    },
  ],
  misconceptions: [
    { wrong: 'Every release needs a new API version.', right: 'Only breaking changes do. Adding optional fields or endpoints is backward compatible.' },
    { wrong: 'Versioning in the path is the only correct way.', right: 'Path, header, query and media type all work. The path is visible and cache friendly; headers keep URLs stable. Be consistent.' },
    { wrong: 'Page and Slice cost the same.', right: 'Page runs an extra count query for the total; Slice fetches one extra row to know whether a next page exists.' },
    { wrong: 'Offset pagination is always fine with an index.', right: 'The database still walks past every skipped row, so deep pages get slower, and results shift when rows are inserted.' },
    { wrong: 'A client can send size=1000000 safely.', right: 'Spring Data caps the page size (2000 by default); set a lower limit that fits your API.' },
  ],
  followUps: [
    { q: 'What counts as a breaking change?', a: 'Removing or renaming a field, changing a type or meaning, making an optional field required, changing status codes or error shapes clients rely on, and tightening validation.' },
    { q: 'How do you evolve without versioning at all?', a: 'Only add, never remove or change meaning; make clients ignore unknown fields; and use expand-and-contract migrations where both shapes exist for a while.' },
    { q: 'Why does keyset pagination need a tie breaker?', a: 'If many rows share the same sort value, a cursor on that value alone can skip or repeat rows. Adding the unique id makes the order total.' },
    { q: 'What are Spring Data\'s pageable defaults?', a: 'Page 0, size 20 when nothing is given, and a maximum size of 2000. Both can be changed with spring.data.web.pageable properties.' },
    { q: 'How do REST clients send the version?', a: 'Spring\'s RestClient and WebClient can be configured with an API version inserter that adds it to every request as a header, query parameter or path segment.' },
  ],
  quiz: [
    {
      q: 'Mappings exist for "1.1", "1.2+" and "1.5". A request asks for 1.3. Which method handles it?',
      options: ['"1.1"', '"1.2+"', '"1.5"', 'None, 400 is returned'],
      answer: 1,
      explain: 'A baseline version covers itself and later supported versions; the closest one at or below 1.3 wins.',
    },
    {
      q: 'Versioning is enabled and a request carries no version. No default is configured. What happens?',
      options: ['The newest version is used', 'The oldest version is used', 'A random matching method runs', 'A 400 response from MissingApiVersionException'],
      answer: 3,
      explain: 'By default a version is required once versioning is enabled.',
    },
    {
      q: 'Which pair of headers does Spring\'s standard deprecation handler use to announce a retiring version?',
      options: ['Deprecation and Sunset', 'Warning and Expires', 'Retry-After and Age', 'X-Deprecated and X-End'],
      answer: 0,
      explain: 'Deprecation (RFC 9745) and Sunset (RFC 8594), with Link for documentation.',
    },
    {
      q: 'Why does page 5000 of an offset-paginated list get slow?',
      options: ['Jackson serialises all pages', 'The JDBC driver caches results', 'The database must walk past all skipped rows', 'Spring Data loads every page into memory'],
      answer: 2,
      explain: 'OFFSET still has to find and discard every row before the requested page.',
    },
    {
      q: 'You need "has next page" but never the total. Which return type avoids an extra count query?',
      options: ['Page', 'Slice', 'List with a count header', 'Stream'],
      answer: 1,
      explain: 'A Slice fetches one extra row to know if more exist, without counting all rows.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
