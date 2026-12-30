// Security: method security. The demo follows calls through Spring Security's method proxies:
// a pre-check with an ownership bean, self-invocation, post-checks, writes before post-checks,
// a missing @EnableMethodSecurity, and masking with @HandleAuthorizationDenied.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CTX = { id: 'ctx', lane: 'side', label: 'SecurityContext', sub: 'current caller' };

const SCENARIOS = [
  {
    id: 'pre', label: '@PreAuthorize with an ownership check',
    intro: 'TransferService.transfer(fromId, toId, amount) is annotated so the caller needs payments:write and must own the source account.',
    nodes: [
      { id: 'ctrl', label: 'controller', sub: 'calls transferService' },
      { id: 'proxy', label: 'security proxy', sub: '@PreAuthorize' },
      { id: 'guard', label: '@accountGuard.owns', sub: '#fromId, caller' },
      { id: 'method', label: 'transfer() runs', sub: 'after the check' },
      CTX,
    ],
    steps: [
      { node: 'ctrl', text: 'The controller calls the service bean, which is really a Spring proxy.' },
      { node: 'proxy', text: 'The @PreAuthorize interceptor evaluates the expression before the method body.' },
      { node: 'ctx', text: 'The expression reads the caller\'s authorities from the SecurityContext.' },
      { node: 'guard', text: 'A bean method checks in the database that the caller owns account fromId.' },
      { node: 'method', text: 'Both checks pass, so the transfer runs. If either failed, nothing would run and the caller would get 403.', kind: 'ok' },
    ],
    outcome: { text: 'Checked before any work', ok: true, facts: [['Where', 'service layer, every caller'], ['Rule', 'scope and ownership']] },
    code: `@PreAuthorize("hasAuthority('SCOPE_payments:write') and @accountGuard.owns(#fromId, authentication)")
public Transfer transfer(long fromId, long toId, BigDecimal amount) { ... }`,
  },
  {
    id: 'selfcall', label: 'A call inside the same class',
    intro: 'RefundService.processBatch() loops over refunds and calls this.approve(id), which is annotated @PreAuthorize("hasRole(\'SUPERVISOR\')"). A clerk triggers the batch.',
    nodes: [
      { id: 'ctrl', label: 'clerk calls processBatch', sub: 'no annotation' },
      { id: 'proxy', label: 'proxy', sub: 'nothing to check' },
      { id: 'inner', label: 'this.approve(id)', sub: 'plain Java call' },
      { id: 'done', label: 'refunds approved', sub: 'by a clerk' },
      CTX,
    ],
    steps: [
      { node: 'ctrl', text: 'The clerk calls processBatch through the proxy.' },
      { node: 'proxy', text: 'processBatch has no security annotation, so the proxy lets it through.' },
      { node: 'inner', text: 'Inside the object, this.approve(id) is a direct call. It never goes through the proxy, so @PreAuthorize is not evaluated.', kind: 'bad' },
      { node: 'ctx', text: 'The context says ROLE_CLERK, but nobody asks.' },
      { node: 'done', text: 'A clerk approves refunds meant for supervisors. Put the check on the entry method or move approve() to another bean.', kind: 'bad' },
    ],
    outcome: { text: 'Check skipped on internal call', ok: false, facts: [['Cause', 'self-invocation bypasses the proxy'], ['Same as', '@Transactional']] },
    code: `@PreAuthorize("hasRole('SUPERVISOR')")
public void processBatch(List<Long> ids) {   // check the entry point
    ids.forEach(this::approve);
}`,
  },
  {
    id: 'post', label: '@PostAuthorize on a read',
    intro: 'StatementService.find(id) is annotated @PostAuthorize("returnObject.customerId == authentication.name"). A customer asks for someone else\'s statement.',
    nodes: [
      { id: 'proxy', label: 'proxy', sub: 'lets the call run' },
      { id: 'method', label: 'find(id)', sub: 'loads statement' },
      { id: 'check', label: '@PostAuthorize', sub: 'owner ≠ caller' },
      { id: 'resp', label: 'AccessDenied', sub: 'nothing returned' },
      CTX,
    ],
    steps: [
      { node: 'proxy', text: 'A post check has nothing to look at yet, so the method runs.' },
      { node: 'method', text: 'The statement is loaded from the database.' },
      { node: 'check', text: 'The expression compares returnObject.customerId with the caller.' },
      { node: 'ctx', text: 'The caller is a different customer.' },
      { node: 'resp', text: 'The result is withheld and AuthorizationDeniedException is thrown.', kind: 'ok' },
    ],
    outcome: { text: 'Result withheld from non-owner', ok: true, facts: [['Good for', 'reads'], ['Cost', 'the query still ran']] },
    code: `@PostAuthorize("returnObject.customerId == authentication.name")
public Statement find(long id) { return statements.findById(id).orElseThrow(); }`,
  },
  {
    id: 'postwrite', label: '@PostAuthorize on a write',
    intro: 'Someone reused the post-check pattern on cancelStandingOrder(id), which is also @Transactional. A customer cancels another customer\'s standing order.',
    nodes: [
      { id: 'proxy', label: 'security proxy', sub: 'outer' },
      { id: 'tx', label: 'transaction', sub: 'inner' },
      { id: 'method', label: 'cancel and save', sub: 'UPDATE' },
      { id: 'check', label: '@PostAuthorize', sub: 'fails' },
      CTX,
    ],
    steps: [
      { node: 'proxy', text: 'The security interceptors sit outside the transaction interceptor, which has the lowest precedence by default.' },
      { node: 'tx', text: 'The transaction starts.' },
      { node: 'method', text: 'The order is cancelled and the transaction commits as the inner call returns.', kind: 'bad' },
      { node: 'check', text: 'Only now does the post-check run and fail.' },
      { node: 'ctx', text: 'The caller gets 403, but the other customer\'s order is already cancelled. Use @PreAuthorize for anything that changes data.', kind: 'bad' },
    ],
    outcome: { text: 'Write committed, then 403', ok: false, facts: [['Rule', 'post checks only for reads'], ['Writes', 'check before']] },
    code: `@PreAuthorize("@standingOrderGuard.owns(#id, authentication)")
@Transactional
public void cancelStandingOrder(long id) { ... }`,
  },
  {
    id: 'disabled', label: 'Annotations that do nothing',
    intro: 'A new service copied @PreAuthorize annotations from another project. Nobody added @EnableMethodSecurity.',
    nodes: [
      { id: 'ctrl', label: 'call limitService.raise', sub: '@PreAuthorize OPS' },
      { id: 'bean', label: 'plain bean', sub: 'no security proxy' },
      { id: 'method', label: 'raise() runs', sub: 'for anyone' },
      { id: 'test', label: 'tests pass', sub: 'only happy paths' },
      CTX,
    ],
    steps: [
      { node: 'ctrl', text: 'A customer reaches the endpoint, which is only authenticated() at URL level.' },
      { node: 'bean', text: 'Without @EnableMethodSecurity, no interceptor is registered, so the annotation is just metadata.', kind: 'bad' },
      { node: 'ctx', text: 'The context holds the customer, but nothing reads it.' },
      { node: 'method', text: 'The customer raises their own transfer limit.', kind: 'bad' },
      { node: 'test', text: 'No test tried a forbidden caller, so nobody noticed. Add @EnableMethodSecurity and a test with @WithMockUser that expects denial.' },
    ],
    outcome: { text: 'Annotations silently ignored', ok: false, facts: [['Needs', '@EnableMethodSecurity'], ['Test', 'the denied case']] },
    code: `@Configuration
@EnableMethodSecurity
class MethodSecurityConfig { }`,
  },
  {
    id: 'mask', label: 'Masking instead of failing',
    intro: 'Support agents may see a customer profile, but only fraud analysts may see the full card number.',
    nodes: [
      { id: 'call', label: 'getCardNumber()', sub: 'agent calls' },
      { id: 'check', label: '@PreAuthorize', sub: 'needs card:read' },
      { id: 'handler', label: 'denied handler', sub: 'masks value' },
      { id: 'resp', label: '**** **** **** 4821', sub: 'page still loads' },
      CTX,
    ],
    steps: [
      { node: 'call', text: 'The profile page asks for the card number.' },
      { node: 'ctx', text: 'The agent has profile:read but not card:read.' },
      { node: 'check', text: 'The pre-check fails.' },
      { node: 'handler', text: '@HandleAuthorizationDenied sends the denial to a handler instead of throwing.' },
      { node: 'resp', text: 'The handler returns a masked value, so the page works and the full number never leaves the service.', kind: 'ok' },
    ],
    outcome: { text: 'Masked value instead of error', ok: true, facts: [['Annotation', '@HandleAuthorizationDenied'], ['Use for', 'field-level data']] },
    code: `@PreAuthorize("hasAuthority('card:read')")
@HandleAuthorizationDenied(handlerClass = MaskCardHandler.class)
public String getCardNumber() { return cardNumber; }`,
  },
];

export const lesson = {
  prefix: 'ms',
  description: 'Method security in Spring Security 7 with Spring Boot 4: @EnableMethodSecurity, @PreAuthorize and @PostAuthorize, ownership checks with beans in SpEL, self-invocation, ordering with @Transactional, meta-annotations, @PreFilter/@PostFilter and @HandleAuthorizationDenied.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Security 7.x'],
  basics: {
    what: [
      'URL rules protect endpoints. Method security protects the business methods behind them, whoever calls them: a controller, a message listener or a scheduled job.',
      'It is where "may this user act on this account?" checks belong, because the method has the ids and objects to check.',
    ],
    how: [
      'Add @EnableMethodSecurity. Spring then wraps beans that have security annotations in a proxy.',
      '@PreAuthorize checks an expression before the method runs. @PostAuthorize checks after, against returnObject. @PreFilter and @PostFilter filter collections.',
      'Expressions can call beans, such as @accountGuard.owns(#id, authentication), so complex rules live in tested Java code.',
      'Like @Transactional, checks only run when the call goes through the proxy. A call to this.method() inside the class skips them.',
      'Multiple annotations on one method are all required. Wrap common rules in your own meta-annotations such as @IsAccountOwner.',
    ],
    terms: [
      ['@EnableMethodSecurity', 'Turns method security on.'],
      ['@PreAuthorize', 'Check before the method runs.'],
      ['@PostAuthorize', 'Check the returned value.'],
      ['#param', 'A method argument in SpEL.'],
      ['@bean', 'Calls a Spring bean from SpEL.'],
      ['Meta-annotation', 'Your own annotation that carries a security rule.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Configuration
@EnableMethodSecurity
class MethodSecurityConfig { }

@Component("accountGuard")
class AccountGuard {
    private final AccountRepository accounts;
    AccountGuard(AccountRepository accounts) { this.accounts = accounts; }

    boolean owns(long accountId, Authentication auth) {
        return accounts.existsByIdAndOwnerId(accountId, auth.getName());
    }
}

@Service
class PaymentService {
    @PreAuthorize("@accountGuard.owns(#accountId, authentication)")
    public Page<Payment> history(long accountId, Pageable page) { ... }
}`,
    },
    readMore: [
      { title: 'Method security', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/method-security.html', note: 'Spring Security reference: annotations, beans in SpEL, meta-annotations, denied handlers' },
      { title: 'Authorize HTTP requests', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html', note: 'Spring Security reference: request-level rules to combine with method rules' },
    ],
  },
  sayIt: 'I use URL rules for coarse access and method security for business rules. With @EnableMethodSecurity, @PreAuthorize runs before the method, and in fintech it usually combines a scope or role with an ownership check delegated to a bean, like @accountGuard.owns(#accountId, authentication), so the rule is plain tested Java. @PostAuthorize suits reads, checking returnObject, but never writes: the transaction interceptor sits inside the security one, so the write commits before the post-check fails. Because it is proxy-based, self-invocation skips the check, the same trap as @Transactional. I wrap common rules in meta-annotations like @IsAccountOwner, use @HandleAuthorizationDenied to mask fields instead of failing, and always test the denied path.',
  demoTitle: 'Follow the call',
  demoIntro: 'Pick a scenario and step through where the check happens, and when it is skipped.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Method security scenarios'),
  code: [
    {
      label: 'Readable rules',
      note: 'Long SpEL strings get copied and drift. Name the rule once.',
      bad: { title: 'Copied expressions', code: `@PreAuthorize("hasAuthority('SCOPE_payments:read') and @accountGuard.owns(#accountId, authentication)")
public Balance balance(long accountId) { ... }

@PreAuthorize("hasAuthority('SCOPE_payments:read') and @accountGuard.own(#accountId, authentication)")  // typo
public Page<Payment> history(long accountId, Pageable p) { ... }` },
      good: { title: 'Meta-annotation', code: `@Target(ElementType.METHOD)
@Retention(RetentionPolicy.RUNTIME)
@PreAuthorize("hasAuthority('SCOPE_payments:read') and @accountGuard.owns(#accountId, authentication)")
public @interface CanReadAccount { }

@CanReadAccount public Balance balance(long accountId) { ... }
@CanReadAccount public Page<Payment> history(long accountId, Pageable p) { ... }` },
    },
    {
      label: 'Testing the denied path',
      code: `@SpringBootTest
class PaymentServiceSecurityTest {
    @Autowired PaymentService payments;

    @Test
    @WithMockUser(username = "asha")
    void cannotReadSomeoneElsesAccount() {
        assertThatExceptionOfType(AccessDeniedException.class)
            .isThrownBy(() -> payments.history(9001L, Pageable.ofSize(20)));
    }
}`,
    },
    {
      label: 'Which annotation',
      lang: 'text',
      code: `Need                                        Use
Block the call unless allowed               @PreAuthorize
Check the loaded object (reads only)        @PostAuthorize
Drop items the caller may not see           @PostFilter (small lists only)
Return a masked value instead of failing    @HandleAuthorizationDenied
Role-only legacy annotations                @Secured, @RolesAllowed`,
    },
  ],
  misconceptions: [
    { wrong: 'Annotating a method is enough.', right: 'Without @EnableMethodSecurity the annotations do nothing.' },
    { wrong: 'Calling an annotated method from the same class is checked.', right: 'Self-invocation bypasses the proxy, so no check runs.' },
    { wrong: '@PostAuthorize can protect updates.', right: 'The method has already run, and the transaction may already have committed.' },
    { wrong: '@PostFilter is a good way to page results.', right: 'It loads everything and filters in memory. Filter in the query instead.' },
  ],
  followUps: [
    { q: 'URL rules or method security?', a: 'Both: URL rules give a coarse, default-deny outer layer; method rules enforce business and ownership checks close to the data.' },
    { q: 'Does method security work for @KafkaListener or @Scheduled code?', a: 'Only if there is an Authentication in the context. Listeners usually run as a system identity, so set one explicitly or authorize on message data.' },
    { q: 'How do you return 404 instead of 403 for other people\'s objects?', a: 'Scope the query to the caller so the object is simply not found, or translate the denial into 404 in an exception handler.' },
    { q: 'What changed from @EnableGlobalMethodSecurity?', a: '@EnableMethodSecurity replaces it, uses AuthorizationManager instead of voters, and turns on pre/post annotations by default.' },
  ],
  quiz: [
    {
      q: 'You add @PreAuthorize to a service method but forget @EnableMethodSecurity. What happens?',
      options: ['The app fails to start', 'The annotation is ignored and anyone can call the method', 'Every call is denied', 'Only the URL rule applies, and it denies'],
      answer: 1,
      explain: 'No interceptor is registered, so the annotation is never evaluated.',
    },
    {
      q: 'Which rule is right for "the caller must own the source account"?',
      options: ['@PostFilter on the account list', '@Secured("ROLE_OWNER")', '@PostAuthorize on the transfer method', '@PreAuthorize("@accountGuard.owns(#fromId, authentication)")'],
      answer: 3,
      explain: 'Check before the transfer runs, with a bean that queries ownership.',
    },
    {
      q: 'processAll() calls this.approve(), which has @PreAuthorize. Is approve() checked?',
      options: ['No, the call does not go through the proxy', 'Yes, always', 'Only if approve() is public', 'Only in tests'],
      answer: 0,
      explain: 'Self-invocation bypasses Spring\'s proxy, just like with @Transactional.',
    },
    {
      q: 'Why avoid @PostAuthorize on a @Transactional update method?',
      options: ['It is slower', 'It cannot read returnObject', 'The update may commit before the check fails', 'It disables the transaction'],
      answer: 2,
      explain: 'The post-check runs after the method, outside the inner transaction.',
    },
    {
      q: 'How do you show a masked card number to callers without card:read, instead of failing?',
      options: ['@PostFilter', '@HandleAuthorizationDenied with a handler that returns a masked value', 'catch AccessDeniedException in the controller', '@Secured'],
      answer: 1,
      explain: 'The handler turns the denial into a safe fallback value.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
