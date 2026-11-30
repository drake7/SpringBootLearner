// Web and REST: the life of a request in Spring MVC. The demo follows an HTTP request through
// filters, DispatcherServlet, handler mapping, interceptors, argument resolution, the controller,
// message converters and exception resolvers, and shows where each kind of failure comes from.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const DS = { id: 'ds', lane: 'side', label: 'DispatcherServlet', sub: 'front controller for Spring MVC' };

const SCENARIOS = [
  {
    id: 'happy', label: 'POST /orders',
    intro: 'A client sends POST /orders with a JSON body and Content-Type: application/json. The controller method takes @RequestBody CreateOrder and returns ResponseEntity<OrderDto>.',
    nodes: [
      { id: 'filters', label: 'servlet filters', sub: 'security, logging, CORS' },
      { id: 'mapping', label: 'HandlerMapping', sub: 'finds the method' },
      { id: 'pre', label: 'interceptor preHandle' },
      { id: 'args', label: 'argument resolution', sub: 'JSON → CreateOrder' },
      { id: 'ctrl', label: 'controller method' },
      { id: 'write', label: 'message converter', sub: 'OrderDto → JSON' },
      DS,
    ],
    steps: [
      { node: 'filters', text: 'The servlet container runs the filter chain first, before Spring MVC is involved. Spring Security lives here.' },
      { node: 'ds', text: 'The DispatcherServlet receives the request and coordinates everything that follows.', kind: 'tx' },
      { node: 'mapping', text: 'A HandlerMapping matches method, path, headers and content type to @PostMapping("/orders").' },
      { node: 'pre', text: 'Interceptors run preHandle. Returning false would stop the request here.' },
      { node: 'args', text: 'Argument resolvers build each parameter. For @RequestBody, an HttpMessageConverter (Jackson) reads the JSON into CreateOrder, then @Valid runs.' },
      { node: 'ctrl', text: 'The controller method runs and returns a ResponseEntity.' },
      { node: 'write', text: 'A message converter writes the body as JSON, chosen from the Accept header, and the response is committed.', kind: 'ok' },
    ],
    outcome: { text: '201 with a JSON body', ok: true, facts: [['Before MVC', 'servlet filters'], ['Inside MVC', 'mapping, interceptors, resolvers, converters']] },
    code: `@RestController
@RequestMapping("/orders")
class OrderController {
    @PostMapping
    ResponseEntity<OrderDto> create(@Valid @RequestBody CreateOrder cmd) {
        OrderDto dto = service.create(cmd);
        return ResponseEntity.created(URI.create("/orders/" + dto.id())).body(dto);
    }
}`,
  },
  {
    id: 'media', label: 'Wrong Content-Type',
    intro: 'A client posts the same JSON but sends Content-Type: text/plain.',
    nodes: [
      { id: 'mapping', label: 'HandlerMapping', sub: 'path matches' },
      { id: 'consumes', label: 'no converter for text/plain', sub: 'into CreateOrder' },
      { id: 'resolver', label: 'DefaultHandlerExceptionResolver', sub: 'maps the exception' },
      { id: 'status', label: '415 Unsupported Media Type' },
      DS,
    ],
    steps: [
      { node: 'mapping', text: 'The path and method match the controller.' },
      { node: 'consumes', text: 'No message converter can read text/plain into a CreateOrder, so Spring raises HttpMediaTypeNotSupportedException.', kind: 'bad' },
      { node: 'resolver', text: 'Exception resolvers run in order. The default one maps standard Spring MVC exceptions to status codes.' },
      { node: 'status', text: 'The client gets 415. The controller never ran.', kind: 'warn' },
      { node: 'ds', text: 'Many 4xx answers come from the framework before your code: 404, 405, 406, 415 and 400 for unreadable bodies.', kind: 'tx' },
    ],
    outcome: { text: '415 Unsupported Media Type', ok: false, facts: [['Content-Type', 'what the client sends'], ['Accept', 'what the client wants back (406 if impossible)']] },
    code: `POST /orders
Content-Type: text/plain

HTTP/1.1 415 Unsupported Media Type`,
  },
  {
    id: 'filtervsinterceptor', label: 'Filter or interceptor',
    intro: 'Unauthenticated requests should be rejected. One team does it in a servlet filter (Spring Security), another in a HandlerInterceptor.',
    nodes: [
      { id: 'filter', label: 'servlet filter', sub: 'before DispatcherServlet' },
      { id: 'early', label: 'rejected early', sub: 'any URL, even unmapped' },
      { id: 'interceptor', label: 'HandlerInterceptor', sub: 'after handler mapping' },
      { id: 'gaps', label: 'path matching gaps', sub: 'not for security' },
      DS,
    ],
    steps: [
      { node: 'filter', text: 'A filter sees every request that reaches the application, before Spring MVC does anything.' },
      { node: 'early', text: 'Spring Security in the filter chain rejects the request before any controller logic or argument binding runs.', kind: 'ok' },
      { node: 'interceptor', text: 'An interceptor runs only after a handler has been chosen and knows which controller method will run, which is useful for things like per-handler metrics or locale.' },
      { node: 'gaps', text: 'The Spring docs warn interceptors are not ideal for security, because their path patterns can differ from how controllers are matched.', kind: 'warn' },
      { node: 'ds', text: 'Rule of thumb: cross-cutting HTTP concerns in filters, handler-aware concerns in interceptors, security in Spring Security.', kind: 'tx' },
    ],
    outcome: { text: 'Security belongs in the filter chain', ok: true, facts: [['Filter', 'servlet level, every request'], ['Interceptor', 'MVC level, knows the handler']] },
    code: `// Spring Security: filter chain
@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    return http.authorizeHttpRequests(a -> a.anyRequest().authenticated())
               .oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))
               .build();
}`,
  },
  {
    id: 'posthandle', label: 'Header in postHandle',
    intro: 'An interceptor adds an X-Api-Version header in postHandle. The endpoints are @RestController methods returning objects.',
    nodes: [
      { id: 'ctrl', label: 'controller returns DTO' },
      { id: 'written', label: 'body written', sub: 'response committed' },
      { id: 'post', label: 'postHandle adds header', sub: 'too late' },
      { id: 'missing', label: 'header missing', sub: 'in every response' },
      DS,
    ],
    steps: [
      { node: 'ctrl', text: 'The controller returns the DTO.' },
      { node: 'written', text: 'For @ResponseBody and ResponseEntity methods, the body is written and the response committed inside the handler adapter.', kind: 'warn' },
      { node: 'post', text: 'postHandle runs after that. Headers set now are ignored, because the status line and headers have already been sent.', kind: 'bad' },
      { node: 'missing', text: 'Clients never see the header.', kind: 'bad' },
      { node: 'ds', text: 'Use a ResponseBodyAdvice, a filter that sets the header before calling the chain, or set it in the controller.', kind: 'tx' },
    ],
    outcome: { text: 'Header added too late', ok: false, facts: [['@ResponseBody', 'committed before postHandle'], ['Use', 'ResponseBodyAdvice or a filter']] },
    code: `@ControllerAdvice
class VersionHeaderAdvice implements ResponseBodyAdvice<Object> {
    public boolean supports(MethodParameter m, Class<? extends HttpMessageConverter<?>> c) { return true; }
    public Object beforeBodyWrite(Object body, MethodParameter m, MediaType t,
            Class<? extends HttpMessageConverter<?>> c, ServerHttpRequest req, ServerHttpResponse res) {
        res.getHeaders().add("X-Api-Version", "2");
        return body;
    }
}`,
  },
  {
    id: 'error', label: 'Exception in the controller',
    intro: 'The service throws OrderNotFoundException. A @RestControllerAdvice has an @ExceptionHandler for it that returns a ProblemDetail.',
    nodes: [
      { id: 'throw', label: 'controller throws' },
      { id: 'resolvers', label: 'exception resolvers', sub: 'in order' },
      { id: 'handler', label: '@ExceptionHandler', sub: 'in @RestControllerAdvice' },
      { id: 'problem', label: '404 application/problem+json' },
      DS,
    ],
    steps: [
      { node: 'throw', text: 'The exception propagates out of the controller method.', kind: 'warn' },
      { node: 'resolvers', text: 'The DispatcherServlet asks its HandlerExceptionResolvers in turn: first @ExceptionHandler methods, then @ResponseStatus, then standard Spring exceptions.' },
      { node: 'handler', text: 'The advice method matches the exception type and builds a ProblemDetail.', kind: 'ok' },
      { node: 'problem', text: 'The client gets 404 with a standard RFC 9457 problem body.', kind: 'ok' },
      { node: 'ds', text: 'If no resolver handles it, the exception reaches the servlet container, and Spring Boot\'s /error handling renders a generic response.', kind: 'tx' },
    ],
    outcome: { text: '404 with a ProblemDetail body', ok: true, facts: [['First', 'ExceptionHandlerExceptionResolver'], ['Format', 'RFC 9457 problem details']] },
    code: `@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler
    ProblemDetail notFound(OrderNotFoundException e) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
        pd.setTitle("Order not found");
        return pd;
    }
}`,
  },
  {
    id: 'slash', label: 'Trailing slash',
    intro: 'A partner calls GET /orders/42/ with a trailing slash. The controller maps /orders/{id}. The service was upgraded to Spring Framework 7.',
    nodes: [
      { id: 'req', label: 'GET /orders/42/' },
      { id: 'nomatch', label: 'no match', sub: 'trailing slash matching removed' },
      { id: 'notfound', label: '404' },
      { id: 'filter', label: 'UrlHandlerFilter', sub: 'redirect or strip the slash' },
      DS,
    ],
    steps: [
      { node: 'req', text: 'The partner has always sent a trailing slash.' },
      { node: 'nomatch', text: 'Trailing slash matching was deprecated in Spring Framework 6.0 for security reasons and removed in 7.0, so /orders/42/ no longer matches /orders/{id}.', kind: 'warn' },
      { node: 'notfound', text: 'The partner gets 404 after the upgrade.', kind: 'bad' },
      { node: 'filter', text: 'UrlHandlerFilter can redirect to, or rewrite to, the path without the slash, so security rules and controller mappings see the same path.', kind: 'ok' },
      { node: 'ds', text: 'Upgrades change matching rules. Contract tests with real client URLs catch this before production.', kind: 'tx' },
    ],
    outcome: { text: '404 for a trailing slash after upgrade', ok: false, facts: [['Since 7.0', 'no trailing slash matching'], ['Option', 'UrlHandlerFilter']] },
    code: `@Bean
FilterRegistrationBean<UrlHandlerFilter> trailingSlash() {
    UrlHandlerFilter filter = UrlHandlerFilter
        .trailingSlashHandler("/orders/**").wrapRequest()
        .build();
    return new FilterRegistrationBean<>(filter);
}`,
  },
];

export const lesson = {
  prefix: 'rf',
  description: 'The life of a request in Spring MVC: servlet filters, DispatcherServlet, HandlerMapping, HandlerInterceptor, argument resolvers and HttpMessageConverters, return value handling, exception resolvers and ProblemDetail, plus 415 and 406 errors, postHandle limits and trailing slash matching.',
  versions: ['Spring Framework 7', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Spring MVC is built around one servlet, the DispatcherServlet, which receives every request for the application and hands it to the right controller method.',
      'Knowing the steps a request passes through explains most web bugs: why a 415 appears before your code runs, why a header set in an interceptor is missing, or why an exception produces a particular response.',
    ],
    how: [
      'The servlet container first runs the filter chain (Spring Security, CORS, logging). Then the DispatcherServlet takes over.',
      'A HandlerMapping finds the handler for the method, path and headers. HandlerInterceptors can run preHandle before it, postHandle after it, and afterCompletion at the very end.',
      'Argument resolvers build the method parameters: path variables, query parameters, headers, and @RequestBody through an HttpMessageConverter such as Jackson. Validation runs here.',
      'The return value is written by a message converter chosen from the Accept header. For @ResponseBody and ResponseEntity, the response is committed before postHandle.',
      'Exceptions go to HandlerExceptionResolvers: @ExceptionHandler methods first, then @ResponseStatus, then the default mapping of standard Spring exceptions to status codes.',
    ],
    terms: [
      ['DispatcherServlet', 'The front controller that routes every request in Spring MVC.'],
      ['Filter', 'Servlet-level code that wraps every request, before Spring MVC.'],
      ['HandlerMapping', 'Finds the controller method for a request.'],
      ['HandlerInterceptor', 'Code that runs around a handler, inside Spring MVC.'],
      ['HttpMessageConverter', 'Reads request bodies and writes response bodies (JSON, XML, text).'],
      ['HandlerExceptionResolver', 'Turns exceptions into responses.'],
      ['ProblemDetail', 'The RFC 9457 standard error body, built into Spring.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@RestController
@RequestMapping("/orders")
class OrderController {
    private final OrderService service;
    OrderController(OrderService service) { this.service = service; }

    @GetMapping("/{id}")
    OrderDto get(@PathVariable long id) {            // path variable → long
        return service.find(id);                      // DTO → JSON by Jackson
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    OrderDto create(@Valid @RequestBody CreateOrder cmd) {   // JSON → record, validated
        return service.create(cmd);
    }
}`,
    },
    readMore: [
      { title: 'DispatcherServlet', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet.html', note: 'Spring Framework reference: special beans and processing' },
      { title: 'Interception', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/handlermapping-interceptor.html', note: 'Spring Framework reference: preHandle, postHandle, afterCompletion' },
      { title: 'Exceptions', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/exceptionhandlers.html', note: 'Spring Framework reference: the exception resolver chain' },
      { title: 'Servlet web applications', url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html', note: 'Spring Boot reference: auto-configured Spring MVC and error handling' },
    ],
  },
  sayIt: 'A request first passes the servlet filter chain, where Spring Security, CORS and logging live, and then reaches the DispatcherServlet. A HandlerMapping picks the controller method, interceptors run preHandle, argument resolvers build the parameters, with HttpMessageConverters reading JSON for @RequestBody and validation running, and then the method runs. The return value is written by a converter chosen from the Accept header, and for @ResponseBody the response is committed before postHandle, so headers must be set earlier, for example in a ResponseBodyAdvice. Exceptions go through the resolver chain, @ExceptionHandler first, and I return RFC 9457 ProblemDetail bodies. Errors like 404, 405, 406 and 415 come from the framework before my code runs.',
  demoTitle: 'Follow the request',
  demoIntro: 'Pick a scenario and step through a request in Spring MVC, from filters to the written response or error.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Request flow scenarios'),
  code: [
    {
      label: 'Where to put it',
      note: 'Choose the layer by what the code needs to know.',
      bad: { title: 'Everything in an interceptor', code: `class EverythingInterceptor implements HandlerInterceptor {
    // checks JWTs, logs bodies, adds headers in postHandle
}` },
      good: { title: 'Right layer for each concern', code: `SecurityFilterChain          // authentication, authorization
OncePerRequestFilter         // request id, access log, MDC
HandlerInterceptor           // handler-aware: per-endpoint metrics, locale
ResponseBodyAdvice           // change JSON bodies or headers before writing
@RestControllerAdvice        // map exceptions to ProblemDetail` },
    },
    {
      label: 'Status codes',
      note: 'Let the framework answer what it can, and map your own exceptions explicitly.',
      bad: { title: 'Everything is 500', code: `@ExceptionHandler(Exception.class)
ResponseEntity<String> all(Exception e) {
    return ResponseEntity.status(500).body(e.getMessage());   // leaks internals, hides 4xx
}` },
      good: { title: 'Specific handlers', code: `@ExceptionHandler
ProblemDetail notFound(OrderNotFoundException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
}
// extend ResponseEntityExceptionHandler to keep Spring's standard 4xx mappings` },
    },
    {
      label: 'Pipeline',
      lang: 'text',
      code: `client
  → servlet filters (Security, CORS, logging)
  → DispatcherServlet
      → HandlerMapping          404 / 405 if nothing matches
      → interceptor preHandle
      → argument resolvers      415 wrong Content-Type, 400 bad JSON or validation
      → controller method
      → return value handler    406 if Accept cannot be produced
      → interceptor postHandle  (response already committed for @ResponseBody)
      → exception resolvers     on any exception
      → interceptor afterCompletion
  → filters (unwinding)
→ client`,
    },
  ],
  misconceptions: [
    { wrong: 'Interceptors are a good place for security checks.', right: 'The Spring docs recommend Spring Security or filters; interceptor path patterns can disagree with controller matching.' },
    { wrong: 'postHandle can change any response.', right: 'For @ResponseBody and ResponseEntity, the response is already committed. Use ResponseBodyAdvice.' },
    { wrong: 'A 415 or 400 means my controller threw an error.', right: 'These usually come from Spring before the controller runs: unsupported Content-Type, unreadable JSON, failed validation.' },
    { wrong: '/orders/ and /orders are the same path.', right: 'Since Spring Framework 7, trailing slash matching is gone. Use UrlHandlerFilter if clients send both.' },
    { wrong: 'Filters and interceptors are the same thing.', right: 'Filters are servlet-level and see every request; interceptors run inside Spring MVC and know the chosen handler.' },
  ],
  followUps: [
    { q: 'How does Spring choose JSON or XML for the response?', a: 'Content negotiation: it looks at the Accept header (and optionally other strategies) and the media types the method produces, then picks a converter that can write the return type in that format.' },
    { q: 'What is the difference between @Controller and @RestController?', a: '@RestController is @Controller plus @ResponseBody on every method, so return values are written to the body by message converters instead of being resolved as view names.' },
    { q: 'How do you log request and response bodies?', a: 'In a filter, wrapping the request and response with ContentCachingRequestWrapper and ContentCachingResponseWrapper, logging after the chain runs, and copying the cached body back to the response. Mask secrets and limit sizes.' },
    { q: 'Where does Spring Boot\'s /error come from?', a: 'Exceptions not handled by Spring MVC reach the servlet container, which forwards to /error, handled by Boot\'s BasicErrorController. It returns JSON or a whitelabel page depending on the client.' },
    { q: 'How does API versioning work in Spring Framework 7?', a: 'It has built-in support: configure how the version is read (header, query parameter, media type parameter or path), then map methods with a version attribute on @RequestMapping.' },
  ],
  review: [
    {
      title: 'Response header missing on JSON endpoints',
      brief: 'A new X-Request-Id response header is present on HTML error pages but missing on every JSON response from the REST controllers.',
      evidence: [
        { label: 'RequestIdInterceptor.java', code: `public void postHandle(HttpServletRequest req, HttpServletResponse res,
                       Object handler, ModelAndView mv) {
  res.setHeader("X-Request-Id", (String) req.getAttribute("requestId"));
}` },
        { label: 'curl', lang: 'text', code: `$ curl -i localhost:8080/orders/42
HTTP/1.1 200
Content-Type: application/json
(no X-Request-Id)` },
      ],
      diagnosis: {
        prompt: 'Why is the header missing?',
        options: [
          { text: 'For @RestController methods, the body is written and the response committed inside the handler adapter, before postHandle runs, so the header is set too late.', points: 50, why: 'Right. That is documented behavior for @ResponseBody and ResponseEntity.' },
          { text: 'The interceptor is not registered for /orders.', points: 15, why: 'Possible in general, but it works for error pages, and the cause is timing.' },
          { text: 'Jackson removes custom headers.', points: 0, why: 'Message converters do not remove headers.' },
          { text: 'Tomcat strips headers starting with X-.', points: 0, why: 'It does not.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Set the header in a OncePerRequestFilter before calling chain.doFilter, which also gives every response, including errors, the same id.', points: 50, why: 'Best. Headers set before the response is committed are always sent.' },
          { text: 'Set it in preHandle instead.', points: 40, why: 'Works for mapped handlers; requests that fail before a handler is found still miss it.' },
          { text: 'Use a ResponseBodyAdvice.', points: 35, why: 'Works for bodies written by converters, but not for every response.' },
          { text: 'Add the header in each controller.', points: 10, why: 'Repetitive and easy to forget.' },
        ],
      },
      explain: 'For @ResponseBody methods, postHandle runs after the response is committed. Set headers earlier.',
    },
    {
      title: 'Controllers receive empty bodies after adding request logging',
      brief: 'After a filter that logs request bodies was added, POST endpoints started failing with 400: "Required request body is missing".',
      evidence: [
        { label: 'BodyLoggingFilter.java', code: `protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                FilterChain chain) throws IOException, ServletException {
  String body = new String(req.getInputStream().readAllBytes(), UTF_8);
  log.info("{} {} {}", req.getMethod(), req.getRequestURI(), body);
  chain.doFilter(req, res);
}` },
        { label: 'Log', lang: 'log', code: `INFO  POST /orders {"sku":"TV-55","qty":1}
WARN  Resolved [HttpMessageNotReadableException: Required request body is missing ...]` },
      ],
      diagnosis: {
        prompt: 'Why is the body missing?',
        options: [
          { text: 'The request input stream can only be read once. The filter read it to the end, so Jackson later finds nothing to read.', points: 50, why: 'Right. The log shows the body in the filter and then a missing body.' },
          { text: 'The filter changes the Content-Type.', points: 5, why: 'It does not touch headers.' },
          { text: 'Jackson cannot parse the JSON.', points: 10, why: 'The error says the body is missing, not invalid.' },
          { text: 'The filter runs after the controller.', points: 0, why: 'It runs before, which is exactly the problem.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Wrap the request in a ContentCachingRequestWrapper, pass the wrapper down the chain, and log its cached content after chain.doFilter, with masking and a size limit.', points: 50, why: 'Best. The controller reads the stream normally, and the wrapper keeps a copy for logging.' },
          { text: 'Log only headers.', points: 25, why: 'Avoids the bug, loses the information.' },
          { text: 'Read the body in an interceptor instead.', points: 5, why: 'Same single-read stream.' },
          { text: 'Disable the filter for POST.', points: 10, why: 'Removes the feature where it matters most.' },
        ],
      },
      explain: 'A servlet request body is a stream. Read it once, or cache it with a wrapper.',
    },
    {
      title: 'Partner integration broke after the framework upgrade',
      brief: 'After moving to Spring Boot 4 (Spring Framework 7), a partner\'s calls started returning 404. Internal clients are fine.',
      evidence: [
        { label: 'Access log', lang: 'text', code: `GET /api/orders/88121/   404
GET /api/orders/88121    200   (internal client)` },
        { label: 'Controller', code: `@GetMapping("/api/orders/{id}")
OrderDto get(@PathVariable long id) { ... }` },
      ],
      diagnosis: {
        prompt: 'What changed?',
        options: [
          { text: 'Spring Framework 7 removed trailing slash matching. The partner sends a trailing slash, which used to match /api/orders/{id} and now does not.', points: 50, why: 'Right. Only the requests with a trailing slash fail.' },
          { text: 'The partner\'s credentials expired.', points: 5, why: 'That would be 401 or 403.' },
          { text: 'The path variable type changed.', points: 10, why: 'Same id works without the slash.' },
          { text: 'The order was deleted.', points: 0, why: 'The internal client gets 200 for the same id.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Register a UrlHandlerFilter for /api/** that strips the trailing slash (or redirects), and ask the partner to drop it. Add a contract test with the partner\'s exact URLs.', points: 50, why: 'Best. Works now, keeps security and mappings consistent, and prevents a repeat.' },
          { text: 'Add a second mapping with a trailing slash to every method.', points: 20, why: 'Works but doubles every mapping.' },
          { text: 'Roll back the upgrade.', points: 10, why: 'Avoids the problem rather than fixing it.' },
          { text: 'Ask the partner to change and wait.', points: 25, why: 'Right long term, but the integration is down meanwhile.' },
        ],
      },
      explain: 'Framework upgrades can change URL matching. Test real client URLs, and normalise paths explicitly with UrlHandlerFilter.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
