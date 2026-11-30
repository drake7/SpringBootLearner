// Web and REST: global exception handling. The demo follows an exception out of a controller through
// the HandlerExceptionResolver chain: @RestControllerAdvice with ProblemDetail, nothing handling it,
// @ResponseStatus, which handler wins, leaking internals, and exceptions thrown in a filter.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CHAIN = { id: 'chain', lane: 'side', label: 'Exception resolvers', sub: '@ExceptionHandler, @ResponseStatus, defaults' };

const SCENARIOS = [
  {
    id: 'advice', label: 'Handled in advice',
    intro: 'GET /orders/42 throws OrderNotFoundException from the service. A @RestControllerAdvice has an @ExceptionHandler for it that returns a ProblemDetail.',
    nodes: [
      { id: 'throw', label: 'OrderNotFoundException', sub: 'from the service' },
      { id: 'match', label: '@ExceptionHandler found', sub: 'in the advice' },
      { id: 'body', label: 'ProblemDetail', sub: 'type, title, status, detail' },
      { id: 'resp', label: '404 application/problem+json' },
      CHAIN,
    ],
    steps: [
      { node: 'throw', text: 'The exception travels up out of the controller method into DispatcherServlet.' },
      { node: 'chain', text: 'DispatcherServlet asks its exception resolvers in order. The first is the one that looks for @ExceptionHandler methods.' },
      { node: 'match', text: 'It checks the controller itself first, then @ControllerAdvice beans, and finds the handler for this type.', kind: 'ok' },
      { node: 'body', text: 'The handler builds a ProblemDetail, the RFC 9457 error format, and can add custom properties such as orderId.' },
      { node: 'resp', text: 'The client gets 404 with Content-Type application/problem+json and a stable, documented shape.', kind: 'ok' },
    ],
    outcome: { text: '404 with a ProblemDetail body', ok: true, facts: [['Format', 'RFC 9457 problem details'], ['Media type', 'application/problem+json']] },
    code: `@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler
    ProblemDetail notFound(OrderNotFoundException e) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Order " + e.id() + " does not exist");
        pd.setTitle("Order not found");
        pd.setProperty("orderId", e.id());
        return pd;
    }
}`,
  },
  {
    id: 'nohandler', label: 'Nobody handles it',
    intro: 'A NullPointerException escapes the controller. There is no handler for it anywhere.',
    nodes: [
      { id: 'throw', label: 'NullPointerException' },
      { id: 'none', label: 'no resolver handles it', sub: 'rethrown' },
      { id: 'error', label: 'container error page', sub: 'forwards to /error' },
      { id: 'resp', label: '500, generic JSON', sub: 'no message by default' },
      CHAIN,
    ],
    steps: [
      { node: 'throw', text: 'The exception leaves the controller.' },
      { node: 'chain', text: 'No @ExceptionHandler matches, it has no @ResponseStatus, and it is not a standard Spring MVC exception.', kind: 'warn' },
      { node: 'none', text: 'DispatcherServlet rethrows it to the servlet container.', kind: 'warn' },
      { node: 'error', text: 'Spring Boot registered /error as the global error page, so the container forwards there and BasicErrorController answers.' },
      { node: 'resp', text: 'An API client gets 500 with timestamp, status, error and path. The exception message is left out by default, which is the safe choice.', kind: 'tx' },
    ],
    outcome: { text: '500 from Boot\'s /error', ok: false, facts: [['Answered by', 'BasicErrorController'], ['Message shown', 'no, by default']] },
    code: `{
  "timestamp": "2026-11-30T10:15:02.114Z",
  "status": 500,
  "error": "Internal Server Error",
  "path": "/orders/42"
}`,
  },
  {
    id: 'responsestatus', label: '@ResponseStatus on the exception',
    intro: 'The team annotates the exception class with @ResponseStatus(HttpStatus.CONFLICT) instead of writing a handler.',
    nodes: [
      { id: 'throw', label: 'DuplicateEmailException', sub: '@ResponseStatus(CONFLICT)' },
      { id: 'nohandler', label: 'no @ExceptionHandler' },
      { id: 'status', label: 'status resolver', sub: 'reads the annotation' },
      { id: 'resp', label: '409 Conflict', sub: 'little control over the body' },
      CHAIN,
    ],
    steps: [
      { node: 'throw', text: 'The service throws an exception whose class carries @ResponseStatus.' },
      { node: 'nohandler', text: 'No @ExceptionHandler method matches it.' },
      { node: 'chain', text: 'The next resolver in the chain looks for @ResponseStatus on the exception and its superclasses.' },
      { node: 'status', text: 'It sets 409 and lets the error page render the body.', kind: 'ok' },
      { node: 'resp', text: 'Simple, but the domain exception now knows about HTTP, and you cannot add fields to the body. A handler is usually better for APIs.', kind: 'tx' },
    ],
    outcome: { text: '409 from the annotation', ok: true, facts: [['Good for', 'quick status mapping'], ['Limit', 'no custom body, HTTP in the domain']] },
    code: `@ResponseStatus(HttpStatus.CONFLICT)
class DuplicateEmailException extends RuntimeException { ... }

// or, without touching the domain class
throw new ResponseStatusException(HttpStatus.CONFLICT, "Email already registered");`,
  },
  {
    id: 'specificity', label: 'Which handler wins',
    intro: 'The advice has handlers for Exception and for DataAccessException. The controller has its own handler for IllegalArgumentException. The repository throws DuplicateKeyException.',
    nodes: [
      { id: 'throw', label: 'DuplicateKeyException', sub: 'a DataAccessException' },
      { id: 'local', label: 'controller handlers first', sub: 'none match' },
      { id: 'closest', label: 'closest type wins', sub: 'DataAccessException' },
      { id: 'resp', label: 'specific handler runs', sub: 'not the catch-all' },
      CHAIN,
    ],
    steps: [
      { node: 'throw', text: 'DuplicateKeyException extends DataAccessException, which extends RuntimeException.' },
      { node: 'local', text: 'Handlers in the controller class are checked before any advice. IllegalArgumentException does not match.' },
      { node: 'chain', text: 'Within the advice, both Exception and DataAccessException match.' },
      { node: 'closest', text: 'Spring picks the handler whose declared type is closest to the thrown type in the class hierarchy.', kind: 'ok' },
      { node: 'resp', text: 'The DataAccessException handler runs. Several advice beans are ordered with @Order, so keep the catch-all in the lowest priority one.', kind: 'tx' },
    ],
    outcome: { text: 'Closest match wins', ok: true, facts: [['First', 'handlers in the controller'], ['Then', 'advice, closest type, @Order']] },
    code: `@RestControllerAdvice
class ApiErrors {
    @ExceptionHandler ProblemDetail data(DataAccessException e) { ... }   // chosen
    @ExceptionHandler ProblemDetail any(Exception e) { ... }              // fallback
}`,
  },
  {
    id: 'leak', label: 'Leaking internals',
    intro: 'A catch-all handler returns e.getMessage() to the client. A query fails with a SQLException.',
    nodes: [
      { id: 'throw', label: 'SQLException', sub: 'table and column names' },
      { id: 'catchall', label: 'catch-all handler', sub: 'detail = e.getMessage()' },
      { id: 'body', label: 'SQL in the response', kind: 'bad' },
      { id: 'safe', label: 'generic detail + log id', sub: 'details in the logs' },
      CHAIN,
    ],
    steps: [
      { node: 'throw', text: 'The driver\'s message includes the SQL, table and constraint names.' },
      { node: 'chain', text: 'Only the catch-all handler matches.' },
      { node: 'catchall', text: 'It copies the raw message into the response detail.', kind: 'warn' },
      { node: 'body', text: 'Anyone can now learn the schema, and sometimes data values. This is a common security finding.', kind: 'bad' },
      { node: 'safe', text: 'For unexpected errors return a generic message and a correlation id, and log the full exception on the server.', kind: 'ok' },
    ],
    outcome: { text: 'Internal details leaked', ok: false, facts: [['Client sees', 'generic text + trace id'], ['Logs keep', 'the full stack trace']] },
    code: `@ExceptionHandler
ProblemDetail unexpected(Exception e) {
    String id = Span.current().getSpanContext().getTraceId();
    log.error("Unhandled error, trace {}", id, e);
    ProblemDetail pd = ProblemDetail.forStatusAndDetail(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error");
    pd.setProperty("traceId", id);
    return pd;
}`,
  },
  {
    id: 'filter', label: 'Exception in a filter',
    intro: 'A custom servlet filter that checks an API key throws InvalidApiKeyException. The advice has a handler for it that returns 401.',
    nodes: [
      { id: 'filter', label: 'ApiKeyFilter throws', sub: 'before DispatcherServlet' },
      { id: 'skip', label: 'advice not involved', sub: 'MVC never ran' },
      { id: 'error', label: 'forwarded to /error' },
      { id: 'resp', label: '500, not 401' },
      CHAIN,
    ],
    steps: [
      { node: 'filter', text: 'Filters run in the servlet container before DispatcherServlet sees the request.' },
      { node: 'chain', text: 'The exception resolvers belong to DispatcherServlet, so they are never asked.', kind: 'warn' },
      { node: 'skip', text: 'The @ExceptionHandler in the advice does not run, however well it matches.', kind: 'bad' },
      { node: 'error', text: 'The container treats it as an unhandled error and forwards to /error.' },
      { node: 'resp', text: 'The client gets 500. In a filter, write the error response yourself, or let Spring Security\'s entry point handle authentication failures.', kind: 'tx' },
    ],
    outcome: { text: 'Advice never sees filter errors', ok: false, facts: [['Advice covers', 'controllers only'], ['In filters', 'write the response directly']] },
    code: `// inside the filter
if (!valid(key)) {
    response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
    response.setContentType("application/problem+json");
    response.getWriter().write("{\\"title\\":\\"Invalid API key\\",\\"status\\":401}");
    return;   // do not call chain.doFilter
}`,
  },
];

export const lesson = {
  prefix: 'eh',
  description: 'Spring Boot global exception handling explained: @RestControllerAdvice and @ExceptionHandler, ProblemDetail and RFC 9457, the HandlerExceptionResolver chain, @ResponseStatus and ResponseStatusException, which handler wins, Boot\'s /error and BasicErrorController, not leaking internals, and why advice never sees exceptions from filters.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Global exception handling turns exceptions into consistent HTTP responses in one place, instead of try/catch in every controller.',
      'Spring supports the RFC 9457 "problem details" format through the ProblemDetail class, so every error can share one documented JSON shape.',
    ],
    how: [
      'When a controller throws, DispatcherServlet asks a chain of HandlerExceptionResolvers in order until one handles it.',
      'The first looks for @ExceptionHandler methods, in the controller itself and then in @ControllerAdvice beans, choosing the closest matching exception type.',
      'Next come @ResponseStatus on the exception class, and a default resolver that maps standard Spring MVC exceptions (bad media type, missing parameter, validation) to 4xx codes.',
      'If none handles it, the exception reaches the servlet container, and Spring Boot\'s /error mapping (BasicErrorController) renders a generic response.',
      'Extend ResponseEntityExceptionHandler, or set spring.mvc.problemdetails.enabled=true, so Spring\'s own exceptions also render as ProblemDetail.',
    ],
    terms: [
      ['@ExceptionHandler', 'A method that handles one or more exception types.'],
      ['@RestControllerAdvice', 'A bean whose handlers apply to all controllers, with bodies written as JSON.'],
      ['ProblemDetail', 'Spring\'s class for an RFC 9457 error body: type, title, status, detail, instance.'],
      ['ErrorResponse', 'Interface for exceptions that carry their own status and ProblemDetail.'],
      ['ResponseStatusException', 'An exception you throw with a status and reason.'],
      ['BasicErrorController', 'Boot\'s fallback controller behind /error.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@RestControllerAdvice
class ApiErrors extends ResponseEntityExceptionHandler {   // Spring MVC exceptions as ProblemDetail

    @ExceptionHandler
    ProblemDetail notFound(OrderNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
}`,
    },
    readMore: [
      { title: 'Exceptions', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-servlet/exceptionhandlers.html', note: 'Spring Framework reference: HandlerExceptionResolver chain' },
      { title: 'Error responses', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html', note: 'Spring Framework reference: ProblemDetail, ErrorResponse, ResponseEntityExceptionHandler' },
      { title: 'Servlet web applications', url: 'https://docs.spring.io/spring-boot/reference/web/servlet.html', note: 'Spring Boot reference: error handling and /error' },
      { title: 'RFC 9457', url: 'https://www.rfc-editor.org/rfc/rfc9457.html', note: 'IETF: Problem Details for HTTP APIs' },
    ],
  },
  sayIt: 'I handle exceptions centrally with a @RestControllerAdvice that extends ResponseEntityExceptionHandler, so both my own exceptions and Spring MVC\'s built-in ones come back as RFC 9457 ProblemDetail with application/problem+json. When a controller throws, DispatcherServlet runs its resolver chain: @ExceptionHandler methods first, with handlers in the controller before advice and the closest exception type winning, then @ResponseStatus, then the defaults for standard MVC exceptions. Anything left falls through to Spring Boot\'s /error page, which hides the message by default. For unexpected errors I return a generic message with a trace id and log the stack trace, so nothing internal leaks. And I remember that advice only covers controllers; exceptions thrown in filters never reach it.',
  demoTitle: 'Follow the exception',
  demoIntro: 'Pick a scenario and step through which resolver handles the exception and what the client receives.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Exception handling scenarios'),
  code: [
    {
      label: 'Handler',
      note: 'Map domain exceptions in one place, not in each controller.',
      bad: { title: 'try/catch in every controller', code: `@GetMapping("/{id}")
ResponseEntity<?> get(@PathVariable long id) {
    try {
        return ResponseEntity.ok(service.find(id));
    } catch (Exception e) {
        return ResponseEntity.status(500).body(e.getMessage());   // leaks, inconsistent
    }
}` },
      good: { title: 'Throw, and map centrally', code: `@GetMapping("/{id}")
OrderDto get(@PathVariable long id) {
    return service.find(id);                // throws OrderNotFoundException
}

@ExceptionHandler
ProblemDetail notFound(OrderNotFoundException e) {
    return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "Order " + e.id() + " does not exist");
}` },
    },
    {
      label: 'Own exception type',
      note: 'An exception can carry its own status and body.',
      code: `class QuotaExceededException extends ErrorResponseException {
    QuotaExceededException(int limit) {
        super(HttpStatus.TOO_MANY_REQUESTS, problem(limit), null);
    }
    private static ProblemDetail problem(int limit) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.TOO_MANY_REQUESTS);
        pd.setType(URI.create("https://api.example.com/problems/quota"));
        pd.setTitle("Quota exceeded");
        pd.setProperty("limit", limit);
        return pd;
    }
}`,
    },
    {
      label: 'Settings',
      lang: 'yaml',
      code: `spring:
  mvc:
    problemdetails:
      enabled: true          # Spring MVC exceptions as ProblemDetail without a custom advice
server:
  error:
    include-message: never   # defaults: keep internals out of /error responses
    include-stacktrace: never`,
    },
  ],
  misconceptions: [
    { wrong: '@ControllerAdvice catches every exception in the application.', right: 'It handles exceptions from controller methods dispatched by DispatcherServlet. Filters, async threads and scheduled jobs are outside it.' },
    { wrong: 'The first matching @ExceptionHandler in the file wins.', right: 'Handlers in the controller come first; within advice the closest exception type wins, and advice beans are ordered with @Order.' },
    { wrong: 'Returning e.getMessage() is harmless.', right: 'Messages from drivers and libraries often contain SQL, paths or data. Return a generic detail and log the rest.' },
    { wrong: 'Every error should be 500 or 400.', right: 'Use the status that tells the client what to do: 404, 409, 422, 429 and 503 each mean something different.' },
    { wrong: 'ProblemDetail requires a library.', right: 'It is part of Spring Framework since 6.0 and implements RFC 9457, which replaced RFC 7807.' },
  ],
  followUps: [
    { q: 'What goes in the "type" field of a ProblemDetail?', a: 'A URI that identifies the kind of problem, ideally a page documenting it. Clients branch on type, not on the human-readable title. The default is about:blank.' },
    { q: 'How do you localise error messages?', a: 'Spring resolves ProblemDetail title and detail through a MessageSource using message codes, so you can provide translations in resource bundles.' },
    { q: 'How do you test exception handling?', a: 'With MockMvc (or MockMvcTester) in a @WebMvcTest slice: trigger the exception, then assert the status, content type and JSON fields.' },
    { q: 'What happens to exceptions in @Async methods?', a: 'A void @Async method\'s exception goes to an AsyncUncaughtExceptionHandler; a CompletableFuture result carries it. No HTTP advice is involved.' },
    { q: 'Should you return 422 or 400 for validation errors?', a: 'Spring uses 400 by default. Some teams use 422 for well-formed but semantically invalid input. Pick one and document it.' },
  ],
  quiz: [
    {
      q: 'Which mechanism does DispatcherServlet consult first when a controller throws?',
      options: ['Boot\'s /error page', '@ExceptionHandler methods', '@ResponseStatus on the exception', 'The servlet container'],
      answer: 1,
      explain: 'The resolver for @ExceptionHandler methods runs first; @ResponseStatus and the defaults follow.',
    },
    {
      q: 'Advice has handlers for Exception and DataAccessException. DuplicateKeyException is thrown. Which runs?',
      options: ['The Exception handler', 'Both, in order', 'Neither; it goes to /error', 'The DataAccessException handler'],
      answer: 3,
      explain: 'The handler with the closest matching type in the class hierarchy is chosen.',
    },
    {
      q: 'A servlet filter throws an exception that an @ExceptionHandler in advice would match. What happens?',
      options: ['The advice is not used; the container\'s error handling takes over', 'The advice handles it', 'The request is retried', 'Spring logs it and returns 200'],
      answer: 0,
      explain: 'Filters run before DispatcherServlet, so its exception resolvers and advice never see the exception.',
    },
    {
      q: 'What media type does a ProblemDetail response use?',
      options: ['application/json', 'text/problem', 'application/problem+json', 'application/error+json'],
      answer: 2,
      explain: 'RFC 9457 defines application/problem+json.',
    },
    {
      q: 'Which setting makes Spring MVC\'s built-in exceptions render as ProblemDetail without writing an advice?',
      options: ['server.error.include-message=always', 'spring.mvc.problemdetails.enabled=true', 'spring.web.errors=rfc9457', 'server.error.whitelabel.enabled=false'],
      answer: 1,
      explain: 'Spring Boot then registers a ResponseEntityExceptionHandler for you.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
