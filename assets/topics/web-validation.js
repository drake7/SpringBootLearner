// Web and REST: validation. The demo follows a request through Bean Validation in Spring MVC:
// @Valid on a body, a forgotten @Valid, nested objects, constraints on parameters (method validation),
// validation in the service layer, and a cross-field rule.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const VALIDATOR = { id: 'validator', lane: 'side', label: 'Bean Validation', sub: 'Hibernate Validator' };

const SCENARIOS = [
  {
    id: 'body', label: 'Invalid JSON body',
    intro: 'POST /customers sends {"name": "", "email": "not-an-email"}. The method takes @Valid @RequestBody NewCustomer, a record with @NotBlank name and @Email email.',
    nodes: [
      { id: 'read', label: 'JSON → NewCustomer', sub: 'message converter' },
      { id: 'check', label: '@Valid runs', sub: '2 violations' },
      { id: 'ex', label: 'MethodArgumentNotValidException', sub: 'controller never runs' },
      { id: 'resp', label: '400 Bad Request', sub: 'field errors' },
      VALIDATOR,
    ],
    steps: [
      { node: 'read', text: 'Jackson reads the body into the NewCustomer record first. Validation runs on the object, not on raw JSON.' },
      { node: 'validator', text: '@Valid asks the Bean Validation provider to check every constraint on the record.' },
      { node: 'check', text: 'name breaks @NotBlank and email breaks @Email. Both violations are collected; it does not stop at the first.', kind: 'warn' },
      { node: 'ex', text: 'Spring throws MethodArgumentNotValidException before the method body runs, so no bad data reaches the service.', kind: 'ok' },
      { node: 'resp', text: 'The default resolver turns it into 400. With a handler or ProblemDetail you can list each field and message.', kind: 'tx' },
    ],
    outcome: { text: '400 with two field errors', ok: true, facts: [['Exception', 'MethodArgumentNotValidException'], ['Controller ran', 'no']] },
    code: `record NewCustomer(@NotBlank String name, @NotBlank @Email String email) {}

@PostMapping("/customers")
CustomerDto create(@Valid @RequestBody NewCustomer body) { ... }`,
  },
  {
    id: 'missingvalid', label: 'Forgotten @Valid',
    intro: 'The same record and request, but the method is create(@RequestBody NewCustomer body) without @Valid.',
    nodes: [
      { id: 'read', label: 'JSON → NewCustomer' },
      { id: 'skip', label: 'no @Valid', sub: 'constraints not checked' },
      { id: 'saved', label: 'blank name saved', sub: '201 Created' },
      { id: 'later', label: 'fails later', sub: 'DB error or bad data' },
      VALIDATOR,
    ],
    steps: [
      { node: 'read', text: 'The body is read into the record as before.' },
      { node: 'skip', text: 'Constraint annotations on a class do nothing by themselves. Something has to trigger validation, and here nothing does.', kind: 'warn' },
      { node: 'validator', text: 'The validator is never called.', kind: 'bad' },
      { node: 'saved', text: 'The customer with an empty name is saved and the client gets 201.', kind: 'bad' },
      { node: 'later', text: 'The problem shows up later as a database constraint error or a broken report. Add @Valid, and test the 400 path.', kind: 'tx' },
    ],
    outcome: { text: 'Constraints silently ignored', ok: false, facts: [['Cause', 'no @Valid on the parameter'], ['Catch it with', 'a test for the 400 case']] },
    code: `// constraints exist but nothing triggers them
CustomerDto create(@RequestBody NewCustomer body)

// fixed
CustomerDto create(@Valid @RequestBody NewCustomer body)`,
  },
  {
    id: 'nested', label: 'Nested objects',
    intro: 'NewOrder has @NotEmpty List<OrderLine> lines, and OrderLine has @Positive int qty. A client sends one line with qty -3. The method has @Valid.',
    nodes: [
      { id: 'outer', label: 'NewOrder checked', sub: 'lines not empty: ok' },
      { id: 'inner', label: 'OrderLine not checked', sub: 'no cascade' },
      { id: 'saved', label: 'qty -3 accepted' },
      { id: 'cascade', label: '@Valid on the field', sub: 'cascades into lines' },
      VALIDATOR,
    ],
    steps: [
      { node: 'outer', text: '@Valid on the parameter checks the constraints declared on NewOrder itself. The list is not empty, so that passes.' },
      { node: 'validator', text: 'Bean Validation only goes into a nested object or collection when that field is marked for cascading.', kind: 'warn' },
      { node: 'inner', text: 'Without it, the constraints on each OrderLine are never checked.', kind: 'bad' },
      { node: 'saved', text: 'A negative quantity gets through.', kind: 'bad' },
      { node: 'cascade', text: 'Write List<@Valid OrderLine> lines (or @Valid on the field). Now -3 fails with a path like lines[0].qty.', kind: 'ok' },
    ],
    outcome: { text: 'Nested lines not checked', ok: false, facts: [['Rule', 'cascade with @Valid'], ['Error path', 'lines[0].qty']] },
    code: `record NewOrder(@NotEmpty List<@Valid OrderLine> lines) {}   // cascades
record OrderLine(@NotBlank String sku, @Positive int qty) {}`,
  },
  {
    id: 'params', label: 'Constraints on parameters',
    intro: 'GET /customers?size=0 hits list(@RequestParam @Min(1) @Max(100) int size). The controller has no class-level annotations for validation.',
    nodes: [
      { id: 'bind', label: 'size = 0', sub: 'type conversion ok' },
      { id: 'method', label: 'method validation', sub: 'Spring MVC built in' },
      { id: 'ex', label: 'HandlerMethodValidationException' },
      { id: 'resp', label: '400 Bad Request' },
      VALIDATOR,
    ],
    steps: [
      { node: 'bind', text: 'The query string converts to an int without trouble.' },
      { node: 'method', text: 'Because a constraint sits directly on a method parameter, Spring MVC applies method validation to the whole call.', kind: 'tx' },
      { node: 'validator', text: '@Min(1) fails for 0.', kind: 'warn' },
      { node: 'ex', text: 'Spring raises HandlerMethodValidationException, a different exception from the @RequestBody case.', kind: 'warn' },
      { node: 'resp', text: 'It also maps to 400 by default. A global handler should cover both exceptions.', kind: 'ok' },
    ],
    outcome: { text: '400 from method validation', ok: true, facts: [['Exception', 'HandlerMethodValidationException'], ['Handle', 'both validation exceptions']] },
    code: `@GetMapping("/customers")
Page<CustomerDto> list(@RequestParam @Min(1) @Max(100) int size,
                       @RequestParam(defaultValue = "0") @PositiveOrZero int page) { ... }`,
  },
  {
    id: 'service', label: 'Validation in the service',
    intro: 'A @Validated @Service has transfer(@Positive BigDecimal amount). A controller passes -50 to it. No handler exists for ConstraintViolationException.',
    nodes: [
      { id: 'call', label: 'transfer(-50)', sub: 'through the proxy' },
      { id: 'proxy', label: 'MethodValidationPostProcessor', sub: 'AOP proxy' },
      { id: 'ex', label: 'ConstraintViolationException' },
      { id: 'resp', label: '500 Internal Server Error' },
      VALIDATOR,
    ],
    steps: [
      { node: 'call', text: 'The controller calls the service bean, which is really a proxy.' },
      { node: 'proxy', text: '@Validated on the class makes Spring wrap it in a proxy that validates arguments. Spring Boot registers this post processor for you.' },
      { node: 'validator', text: '@Positive fails for -50.', kind: 'warn' },
      { node: 'ex', text: 'The proxy throws jakarta.validation.ConstraintViolationException, which Spring MVC does not map to a status by default.', kind: 'bad' },
      { node: 'resp', text: 'Without a handler the client gets 500 for a client mistake. Map it to 400 in your @RestControllerAdvice.', kind: 'tx' },
    ],
    outcome: { text: '500 instead of 400', ok: false, facts: [['Exception', 'ConstraintViolationException'], ['Fix', 'handle it in advice, or validate earlier']] },
    code: `@Service
@Validated
class TransferService {
    void transfer(@NotNull Account to, @Positive BigDecimal amount) { ... }
}`,
  },
  {
    id: 'crossfield', label: 'Cross-field rule',
    intro: 'A booking has checkIn and checkOut dates. checkOut must be after checkIn. Field annotations alone cannot express that.',
    nodes: [
      { id: 'fields', label: 'field checks pass', sub: 'both dates present' },
      { id: 'classlevel', label: '@ValidStay on the record', sub: 'class-level constraint' },
      { id: 'validatorimpl', label: 'ConstraintValidator', sub: 'compares the two' },
      { id: 'resp', label: '400, object error' },
      VALIDATOR,
    ],
    steps: [
      { node: 'fields', text: '@NotNull on each date passes. Each field is fine on its own.' },
      { node: 'classlevel', text: 'A custom constraint placed on the type sees the whole object.' },
      { node: 'validatorimpl', text: 'Its ConstraintValidator implements isValid(booking, ctx) and returns false when checkOut is not after checkIn.' },
      { node: 'validator', text: 'Bean Validation runs it together with the field constraints, so all errors come back in one response.', kind: 'tx' },
      { node: 'resp', text: 'The error is an object error rather than a field error; you can attach it to checkOut through the context if clients expect that.', kind: 'ok' },
    ],
    outcome: { text: '400 from a custom constraint', ok: true, facts: [['Tool', 'class-level @Constraint'], ['Error type', 'object error']] },
    code: `@ValidStay
record Booking(@NotNull LocalDate checkIn, @NotNull LocalDate checkOut) {}

class ValidStayValidator implements ConstraintValidator<ValidStay, Booking> {
    public boolean isValid(Booking b, ConstraintValidatorContext ctx) {
        return b.checkIn() == null || b.checkOut() == null || b.checkOut().isAfter(b.checkIn());
    }
}`,
  },
];

export const lesson = {
  prefix: 'bv',
  description: 'Spring Boot validation explained: Jakarta Bean Validation with @Valid on @RequestBody, MethodArgumentNotValidException versus HandlerMethodValidationException, cascading into nested objects, constraints on request parameters, @Validated services and ConstraintViolationException, validation groups and custom cross-field constraints.',
  versions: ['Java 25', 'Spring Boot 4.x'],
  basics: {
    what: [
      'Validation checks that incoming data follows your rules (not blank, a valid email, a positive amount) before your code uses it. Spring uses the Jakarta Bean Validation standard, with Hibernate Validator as the implementation.',
      'You declare rules as annotations on fields or parameters, and Spring triggers the check at the edge of your application so bad input becomes a clear 400 instead of a crash later.',
    ],
    how: [
      'Add spring-boot-starter-validation. Annotate fields with constraints from jakarta.validation.constraints, such as @NotBlank, @Size, @Email, @Positive, @Min and @Max.',
      'Put @Valid on a @RequestBody parameter. A failure throws MethodArgumentNotValidException and the method body never runs.',
      'Put constraints directly on @RequestParam or @PathVariable parameters. Spring MVC then validates the whole method call and throws HandlerMethodValidationException on failure.',
      'Nested objects and collection elements are checked only when cascaded with @Valid, for example List<@Valid OrderLine>.',
      'For service methods, put @Validated on the class. Spring Boot validates arguments through a proxy and throws ConstraintViolationException, which you should map to 400 yourself.',
    ],
    terms: [
      ['Constraint', 'An annotation describing a rule, like @NotBlank.'],
      ['@Valid', 'Standard annotation that triggers validation and cascading.'],
      ['@Validated', 'Spring annotation; on a class enables method validation, on a parameter selects groups.'],
      ['Method validation', 'Checking all parameters (and the return value) of a method call together.'],
      ['Group', 'A marker interface that selects which constraints apply, such as Create vs Update.'],
      ['ConstraintValidator', 'The class that implements a custom constraint.'],
    ],
    example: {
      title: 'Smallest example',
      code: `record NewCustomer(@NotBlank @Size(max = 80) String name,
                   @NotBlank @Email String email) {}

@RestController
class CustomerController {
    @PostMapping("/customers")
    ResponseEntity<CustomerDto> create(@Valid @RequestBody NewCustomer body) { ... }   // 400 if invalid
}`,
    },
    readMore: [
      { title: 'Validation (Spring MVC)', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-controller/ann-validation.html', note: 'Spring Framework reference: the two validation exceptions and method validation' },
      { title: 'Error responses', url: 'https://docs.spring.io/spring-framework/reference/web/webmvc/mvc-ann-rest-exceptions.html', note: 'Spring Framework reference: ProblemDetail and ErrorResponse' },
      { title: 'Validation (Spring Boot)', url: 'https://docs.spring.io/spring-boot/reference/io/validation.html', note: 'Spring Boot reference: method validation with @Validated' },
      { title: 'Jakarta Validation', url: 'https://jakarta.ee/specifications/bean-validation/', note: 'Jakarta EE: the Bean Validation specification' },
    ],
  },
  sayIt: 'I validate at the edge with Jakarta Bean Validation. Request bodies are records with constraints like @NotBlank and @Email, and I put @Valid on the @RequestBody parameter, which makes Spring throw MethodArgumentNotValidException before my code runs. Constraints directly on request params or path variables trigger Spring MVC method validation, which throws HandlerMethodValidationException, so my global handler covers both and returns a 400 ProblemDetail listing each field. Nested objects need @Valid to cascade. For business rules that span fields I write a class-level custom constraint. Inside services I use @Validated, and since that throws ConstraintViolationException I map it to 400 so client errors never show up as 500.',
  demoTitle: 'Follow the validation',
  demoIntro: 'Pick a scenario and step through where validation runs, what it catches and what slips through.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Validation scenarios'),
  code: [
    {
      label: 'Body',
      note: 'Constraints do nothing until something triggers them.',
      bad: { title: 'No @Valid, no cascade', code: `record NewOrder(@NotEmpty List<OrderLine> lines) {}

@PostMapping("/orders")
OrderDto create(@RequestBody NewOrder body) { ... }` },
      good: { title: 'Triggered and cascaded', code: `record NewOrder(@NotEmpty List<@Valid OrderLine> lines) {}

@PostMapping("/orders")
OrderDto create(@Valid @RequestBody NewOrder body) { ... }` },
    },
    {
      label: 'Errors',
      note: 'One advice, three exceptions, one response shape.',
      code: `@RestControllerAdvice
class ValidationAdvice extends ResponseEntityExceptionHandler {
    // MethodArgumentNotValidException and HandlerMethodValidationException
    // are already handled by the base class; override to customise the body.

    @ExceptionHandler(ConstraintViolationException.class)
    ProblemDetail onServiceValidation(ConstraintViolationException e) {
        ProblemDetail pd = ProblemDetail.forStatus(HttpStatus.BAD_REQUEST);
        pd.setTitle("Invalid request");
        pd.setProperty("errors", e.getConstraintViolations().stream()
            .map(v -> v.getPropertyPath() + ": " + v.getMessage()).toList());
        return pd;
    }
}`,
    },
    {
      label: 'Groups',
      note: 'Different rules for create and update of the same type.',
      code: `interface OnCreate {}
interface OnUpdate {}

record ProductForm(@Null(groups = OnCreate.class) @NotNull(groups = OnUpdate.class) Long id,
                   @NotBlank(groups = {OnCreate.class, OnUpdate.class}) String name) {}

@PostMapping  ProductDto create(@Validated(OnCreate.class) @RequestBody ProductForm f) { ... }
@PutMapping   ProductDto update(@Validated(OnUpdate.class) @RequestBody ProductForm f) { ... }`,
    },
  ],
  misconceptions: [
    { wrong: 'Constraint annotations on a DTO validate it automatically.', right: 'Something must trigger validation: @Valid or @Validated on the parameter, or method validation.' },
    { wrong: '@Valid on a parent object validates everything inside it.', right: 'Nested objects and collection elements are checked only when they are cascaded with @Valid.' },
    { wrong: 'Every validation failure in Spring MVC is MethodArgumentNotValidException.', right: 'Constraints on parameters raise HandlerMethodValidationException, and @Validated services raise ConstraintViolationException.' },
    { wrong: 'Validating in the controller is enough for all rules.', right: 'Format rules belong at the edge. Rules that need data, like "email not already used", belong in the service and are checked there.' },
    { wrong: '@NotNull, @NotEmpty and @NotBlank are interchangeable.', right: '@NotNull allows "", @NotEmpty rejects "" but allows "  ", and @NotBlank (for text) rejects both.' },
  ],
  followUps: [
    { q: 'Where should "email already registered" be checked?', a: 'In the service, against the database, and backed by a unique index. A Bean Validation constraint that queries the database is possible but racy and hard to test.' },
    { q: 'How do you validate a list sent as the body?', a: '@Valid alone does not validate a collection parameter. Add a constraint such as @NotEmpty to the parameter, which turns on method validation, and write List<@Valid Item> so each element is checked.' },
    { q: 'How do you return field errors in a useful shape?', a: 'Override handleMethodArgumentNotValid in a ResponseEntityExceptionHandler and add a list of {field, message} entries to the ProblemDetail.' },
    { q: 'Can you validate configuration properties?', a: 'Yes. Put @Validated on a @ConfigurationProperties class and constraints on its fields; the application fails to start when a value is invalid.' },
    { q: 'Why should a class-level @Validated not be added to controllers any more?', a: 'Since Spring Framework 6.1, Spring MVC has built-in method validation. A class-level @Validated switches the controller to AOP proxy validation instead, which throws ConstraintViolationException rather than the MVC exceptions. The reference docs say to remove it.' },
  ],
  quiz: [
    {
      q: 'A @RequestBody parameter has @Valid and the body breaks a @NotBlank rule. What does Spring throw?',
      options: ['ConstraintViolationException', 'MethodArgumentNotValidException', 'HttpMessageNotReadableException', 'IllegalArgumentException'],
      answer: 1,
      explain: 'Validation of a single @Valid argument fails with MethodArgumentNotValidException, which maps to 400.',
    },
    {
      q: 'NewOrder has List<OrderLine> lines without @Valid. What is checked when the body has @Valid?',
      options: ['Everything, recursively', 'Only the OrderLine constraints', 'Nothing at all', 'Only the constraints declared on NewOrder itself'],
      answer: 3,
      explain: 'Without cascading, Bean Validation does not go into the list elements.',
    },
    {
      q: 'Which exception does @RequestParam @Min(1) int size raise for size=0 in Spring MVC?',
      options: ['HandlerMethodValidationException', 'MethodArgumentNotValidException', 'MissingServletRequestParameterException', 'NumberFormatException'],
      answer: 0,
      explain: 'Constraints declared directly on method parameters trigger method validation.',
    },
    {
      q: 'A @Validated service rejects an argument and no handler exists. What does the client get?',
      options: ['400 Bad Request', '422 Unprocessable Content', '500 Internal Server Error', '409 Conflict'],
      answer: 2,
      explain: 'ConstraintViolationException is not mapped by Spring MVC, so it surfaces as 500 until you handle it.',
    },
    {
      q: 'Which constraint rejects null, "" and "   " for a String?',
      options: ['@NotNull', '@NotBlank', '@NotEmpty', '@Size(min = 1)'],
      answer: 1,
      explain: '@NotBlank requires at least one non-whitespace character.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
