// Security: authentication vs authorization. The demo follows requests through Spring Security:
// anonymous 401, authenticated 403, an ownership hole, password checks, the ROLE_ prefix and rule order.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const CTX = { id: 'ctx', lane: 'side', label: 'SecurityContext', sub: 'who is calling' };

const SCENARIOS = [
  {
    id: 'anonymous', label: 'No credentials: 401',
    intro: 'A script calls GET /api/payments with no Authorization header and no session.',
    nodes: [
      { id: 'req', label: 'GET /api/payments', sub: 'no token' },
      { id: 'anon', label: 'AnonymousAuthenticationFilter', sub: 'anonymous user' },
      { id: 'authz', label: 'AuthorizationFilter', sub: 'needs authenticated' },
      { id: 'etf', label: 'ExceptionTranslationFilter', sub: 'not authenticated' },
      { id: 'resp', label: '401 Unauthorized', sub: 'entry point' },
      CTX,
    ],
    steps: [
      { node: 'req', text: 'The request passes the authentication filters without matching any of them.' },
      { node: 'anon', text: 'Spring Security fills the context with an anonymous token, so later code never sees null.' },
      { node: 'ctx', text: 'The SecurityContext now holds AnonymousAuthenticationToken.' },
      { node: 'authz', text: 'The rule for /api/** is authenticated(). Anonymous does not count, so it throws AccessDeniedException.' },
      { node: 'etf', text: 'Because the caller is not authenticated, the exception is treated as "start authentication", not as access denied.' },
      { node: 'resp', text: 'The AuthenticationEntryPoint answers 401 (for a resource server, with a WWW-Authenticate header).', kind: 'ok' },
    ],
    outcome: { text: '401: identify yourself first', ok: true, facts: [['Meaning', 'we do not know who you are'], ['Sent by', 'AuthenticationEntryPoint']] },
    code: `HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer`,
  },
  {
    id: 'forbidden', label: 'Known user, wrong rights: 403',
    intro: 'A signed-in retail customer calls POST /api/admin/fees/waive, which only operations staff may use.',
    nodes: [
      { id: 'req', label: 'POST /api/admin/fees/waive', sub: 'valid token' },
      { id: 'auth', label: 'authentication filter', sub: 'token verified' },
      { id: 'authz', label: 'AuthorizationFilter', sub: 'hasRole("OPS")' },
      { id: 'etf', label: 'ExceptionTranslationFilter', sub: 'authenticated user' },
      { id: 'resp', label: '403 Forbidden', sub: 'AccessDeniedHandler' },
      CTX,
    ],
    steps: [
      { node: 'req', text: 'The request carries a valid token.' },
      { node: 'auth', text: 'The token is verified and an Authentication with ROLE_CUSTOMER is built.' },
      { node: 'ctx', text: 'The SecurityContext now holds the customer.' },
      { node: 'authz', text: 'The rule needs ROLE_OPS. The customer does not have it, so AccessDeniedException is thrown.' },
      { node: 'etf', text: 'This time the caller is authenticated, so asking them to log in again would not help.' },
      { node: 'resp', text: 'The AccessDeniedHandler answers 403.', kind: 'ok' },
    ],
    outcome: { text: '403: known, but not allowed', ok: true, facts: [['Meaning', 'we know you; the answer is no'], ['Sent by', 'AccessDeniedHandler']] },
    code: `http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/api/admin/**").hasRole("OPS")
    .anyRequest().authenticated());`,
  },
  {
    id: 'ownership', label: 'Role is right, account is not',
    intro: 'Customer Asha calls GET /api/accounts/9001. The URL rule says any customer may read accounts. Account 9001 belongs to someone else.',
    nodes: [
      { id: 'req', label: 'GET /api/accounts/9001', sub: 'Asha\'s token' },
      { id: 'authz', label: 'URL rule', sub: 'hasRole("CUSTOMER")' },
      { id: 'ctrl', label: 'controller', sub: 'findById(9001)' },
      { id: 'resp', label: '200 OK', sub: 'someone else\'s balance' },
      CTX,
    ],
    steps: [
      { node: 'req', text: 'Asha is a real customer with a valid token. She changes the id in the URL.' },
      { node: 'ctx', text: 'The context correctly says: Asha, ROLE_CUSTOMER.' },
      { node: 'authz', text: 'The URL rule only checks the role, and Asha has it.' },
      { node: 'ctrl', text: 'The controller loads account 9001 by id without checking who owns it.', kind: 'bad' },
      { node: 'resp', text: 'Another customer\'s balance and transactions are returned. This is an insecure direct object reference (IDOR).', kind: 'bad' },
    ],
    outcome: { text: 'Another customer\'s balance returned', ok: false, facts: [['Missing', 'ownership check'], ['Fix', 'query by id and owner, or @PreAuthorize']] },
    code: `// fix: scope the query to the caller
Account account = accounts.findByIdAndOwnerId(id, currentUser.id())
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));`,
  },
  {
    id: 'password', label: 'Checking a password',
    intro: 'A user signs in to the back-office portal with a username and password.',
    nodes: [
      { id: 'form', label: 'login request', sub: 'username + password' },
      { id: 'pm', label: 'ProviderManager', sub: 'picks a provider' },
      { id: 'dao', label: 'DaoAuthenticationProvider', sub: 'loads UserDetails' },
      { id: 'enc', label: 'DelegatingPasswordEncoder', sub: '{bcrypt} prefix' },
      { id: 'ok', label: 'authenticated', sub: 'context saved' },
      CTX,
    ],
    steps: [
      { node: 'form', text: 'The filter turns the credentials into an unauthenticated token.' },
      { node: 'pm', text: 'ProviderManager asks each AuthenticationProvider in turn until one supports the token.' },
      { node: 'dao', text: 'The DAO provider loads the user. For an unknown username it still runs a dummy hash check, so timing does not reveal which usernames exist.' },
      { node: 'enc', text: 'The stored value starts with {bcrypt}, so BCrypt checks the password. It is deliberately slow.' },
      { node: 'ok', text: 'On success a fully authenticated token replaces the request token.', kind: 'ok' },
      { node: 'ctx', text: 'The new SecurityContext is saved for the rest of the request (and the session, if there is one).' },
    ],
    outcome: { text: 'Password verified against a slow hash', ok: true, facts: [['Storage', '{bcrypt}$2a$10$…'], ['Tune', 'about 1 s per check']] },
    code: `@Bean
PasswordEncoder passwordEncoder() {
    return PasswordEncoderFactories.createDelegatingPasswordEncoder();  // encodes with {bcrypt}
}`,
  },
  {
    id: 'prefix', label: 'The ROLE_ prefix trap',
    intro: 'Authorities are loaded from a table that stores "ADMIN". The rule says hasRole("ADMIN"). A real administrator gets 403.',
    nodes: [
      { id: 'load', label: 'load authorities', sub: '"ADMIN"' },
      { id: 'rule', label: 'hasRole("ADMIN")', sub: 'looks for ROLE_ADMIN' },
      { id: 'cmp', label: 'compare', sub: 'ADMIN ≠ ROLE_ADMIN' },
      { id: 'resp', label: '403 Forbidden', sub: 'for an admin' },
      CTX,
    ],
    steps: [
      { node: 'load', text: 'The user details service maps the column straight to a GrantedAuthority "ADMIN".' },
      { node: 'ctx', text: 'The context holds authorities ["ADMIN"].' },
      { node: 'rule', text: 'hasRole adds the ROLE_ prefix, so it looks for "ROLE_ADMIN".' },
      { node: 'cmp', text: 'The strings differ, so the check fails.', kind: 'bad' },
      { node: 'resp', text: 'The administrator is refused. Either store ROLE_ADMIN or use hasAuthority("ADMIN").', kind: 'bad' },
    ],
    outcome: { text: 'Admin refused with 403', ok: false, facts: [['hasRole', 'adds ROLE_'], ['hasAuthority', 'exact string']] },
    code: `.requestMatchers("/api/admin/**").hasAuthority("ADMIN")   // matches "ADMIN"
// or store "ROLE_ADMIN" and keep hasRole("ADMIN")`,
  },
  {
    id: 'order', label: 'Rules in the wrong order',
    intro: 'A new rule was added at the top: requestMatchers("/api/**").authenticated(). The admin rule stayed below it.',
    nodes: [
      { id: 'req', label: 'POST /api/admin/limits', sub: 'customer token' },
      { id: 'r1', label: 'rule 1: /api/**', sub: 'authenticated() — match' },
      { id: 'r2', label: 'rule 2: /api/admin/**', sub: 'never reached' },
      { id: 'resp', label: '200 OK', sub: 'customer changed limits' },
      CTX,
    ],
    steps: [
      { node: 'req', text: 'A customer calls an admin endpoint.' },
      { node: 'ctx', text: 'The context says ROLE_CUSTOMER.' },
      { node: 'r1', text: 'AuthorizationFilter checks rules in order and applies only the first match. /api/** matches, and the customer is authenticated.', kind: 'bad' },
      { node: 'r2', text: 'The admin rule is never evaluated.' },
      { node: 'resp', text: 'A customer changes transfer limits. Specific rules must come before general ones, and end with a default of denyAll or authenticated.', kind: 'bad' },
    ],
    outcome: { text: 'Customer reaches admin endpoint', ok: false, facts: [['Rule', 'first match wins'], ['Order', 'specific → general']] },
    code: `http.authorizeHttpRequests(auth -> auth
    .requestMatchers("/api/admin/**").hasRole("OPS")    // specific first
    .requestMatchers("/api/**").authenticated()
    .anyRequest().denyAll());`,
  },
];

export const lesson = {
  prefix: 'az',
  description: 'Authentication vs authorization in Spring Security 7 for Spring Boot 4: 401 vs 403, the SecurityContext, ProviderManager and DaoAuthenticationProvider, password hashing with BCrypt and DelegatingPasswordEncoder, roles vs authorities, rule order, and object-level (ownership) checks.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Security 7.x'],
  basics: {
    what: [
      'Authentication answers "who are you?". Authorization answers "are you allowed to do this?". Payments systems need both on every request.',
      'Failing the first gives 401 Unauthorized; failing the second gives 403 Forbidden. The names are historical: 401 really means "unauthenticated".',
    ],
    how: [
      'Spring Security runs as a chain of servlet filters. Authentication filters read credentials (a session, a form login, a bearer token) and put an Authentication into the SecurityContext.',
      'ProviderManager delegates to AuthenticationProviders. For passwords, DaoAuthenticationProvider loads the user and checks the password with a PasswordEncoder.',
      'AuthorizationFilter matches the request against your rules in order, applies the first match, and throws AccessDeniedException if it fails.',
      'ExceptionTranslationFilter turns that into 401 (not authenticated, via the AuthenticationEntryPoint) or 403 (authenticated, via the AccessDeniedHandler).',
      'URL rules check roles. Whether this user may touch this account is a separate, object-level check that you write in the query or with method security.',
    ],
    terms: [
      ['Authentication', 'Who the caller is, plus their authorities.'],
      ['SecurityContext', 'Holds the current Authentication, per thread by default.'],
      ['GrantedAuthority', 'A permission string such as ROLE_OPS or payments:write.'],
      ['Role', 'An authority with the ROLE_ prefix.'],
      ['PasswordEncoder', 'Hashes and checks passwords.'],
      ['IDOR', 'Reaching another user\'s object by changing an id.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Configuration
class SecurityConfig {
    @Bean
    SecurityFilterChain api(HttpSecurity http) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health").permitAll()
                .requestMatchers("/api/admin/**").hasRole("OPS")
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll())
            .httpBasic(Customizer.withDefaults());
        return http.build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }
}`,
    },
    readMore: [
      { title: 'Servlet authentication architecture', url: 'https://docs.spring.io/spring-security/reference/servlet/authentication/architecture.html', note: 'Spring Security reference: SecurityContextHolder, ProviderManager' },
      { title: 'Authorize HTTP requests', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html', note: 'Spring Security reference: rule order, hasRole vs hasAuthority' },
      { title: 'Handling security exceptions', url: 'https://docs.spring.io/spring-security/reference/servlet/architecture.html', note: 'Spring Security reference: filter chain and ExceptionTranslationFilter' },
      { title: 'Password storage', url: 'https://docs.spring.io/spring-security/reference/features/authentication/password-storage.html', note: 'Spring Security reference: DelegatingPasswordEncoder, BCrypt, Argon2' },
    ],
  },
  sayIt: 'Authentication establishes who the caller is; authorization decides what they may do. In Spring Security, authentication filters put an Authentication into the SecurityContext; for passwords, ProviderManager hands off to DaoAuthenticationProvider, which checks a slow adaptive hash through the DelegatingPasswordEncoder, BCrypt by default. AuthorizationFilter evaluates URL rules in order, first match wins, so specific rules go first and I finish with denyAll. A failure becomes 401 if the caller is not authenticated and 403 if they are. hasRole adds the ROLE_ prefix while hasAuthority matches exactly. Most importantly in fintech, a role check is not enough: every account or payment lookup is scoped to the caller, either in the query or with method security, otherwise changing an id in the URL exposes someone else\'s money.',
  demoTitle: 'Follow the request',
  demoIntro: 'Pick a scenario and step through which filter decides, and what the caller gets back.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Authentication and authorization scenarios'),
  code: [
    {
      label: 'Ownership',
      note: 'The role check passes for every customer. The data check is yours.',
      bad: { title: 'Load by id only', code: `@GetMapping("/api/accounts/{id}")
AccountView get(@PathVariable long id) {
    return accounts.findById(id).map(AccountView::of).orElseThrow();
}` },
      good: { title: 'Scope to the caller', code: `@GetMapping("/api/accounts/{id}")
AccountView get(@PathVariable long id, @AuthenticationPrincipal Jwt jwt) {
    return accounts.findByIdAndOwnerId(id, jwt.getSubject())
        .map(AccountView::of)
        .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
}` },
    },
    {
      label: 'Custom 401 and 403 bodies',
      code: `http.exceptionHandling(ex -> ex
    .authenticationEntryPoint((req, res, e) ->
        problem(res, HttpStatus.UNAUTHORIZED, "Authentication required"))
    .accessDeniedHandler((req, res, e) ->
        problem(res, HttpStatus.FORBIDDEN, "Not allowed")));`,
    },
    {
      label: '401 vs 403 vs 404',
      lang: 'text',
      code: `Situation                                    Answer
No or invalid credentials                    401
Valid user, missing role or scope            403
Valid user, object belongs to someone else   404 (do not confirm it exists)
                                             or 403 if existence is not secret`,
    },
  ],
  misconceptions: [
    { wrong: '401 means "not allowed".', right: '401 means "not authenticated". A known user without rights gets 403.' },
    { wrong: 'hasRole("ADMIN") and hasAuthority("ADMIN") are the same.', right: 'hasRole looks for ROLE_ADMIN; hasAuthority looks for the exact string.' },
    { wrong: 'If the URL rule checks the role, the endpoint is secure.', right: 'Roles do not say which accounts a user owns. Object-level checks are separate.' },
    { wrong: 'Spring Security picks the most specific matching rule.', right: 'It applies the first rule that matches, in the order you wrote them.' },
    { wrong: 'A fast hash like SHA-256 is fine for passwords.', right: 'Passwords need slow, salted, adaptive hashing such as BCrypt or Argon2, tuned to about a second.' },
  ],
  followUps: [
    { q: 'Where is the SecurityContext stored, and what about async code?', a: 'In a ThreadLocal by default. Work on other threads needs it propagated, for example with DelegatingSecurityContextExecutor or Spring\'s context propagation.' },
    { q: 'How do you migrate old SHA-1 password hashes?', a: 'Keep them under a {sha1}-style id in DelegatingPasswordEncoder and re-encode on next successful login using a UserDetailsPasswordService.' },
    { q: 'How do you add step-up authentication for large payments?', a: 'Require a stronger factor (OTP, WebAuthn) for those endpoints and check for it in authorization, so a stolen session alone cannot move money.' },
    { q: 'How do you protect login from brute force?', a: 'Rate limit by account and IP, lock or slow down after repeated failures, and alert on spikes, without revealing which usernames exist.' },
    { q: 'What are role hierarchies?', a: 'A RoleHierarchy bean such as ROLE_ADMIN > ROLE_OPS lets higher roles inherit lower ones, so rules do not have to list every role.' },
  ],
  quiz: [
    {
      q: 'An anonymous caller hits an endpoint that requires authentication. What do they get?',
      options: ['403 Forbidden', '401 Unauthorized', '404 Not Found', '500'],
      answer: 1,
      explain: 'Not authenticated means start authentication, so the entry point sends 401.',
    },
    {
      q: 'Authorities contain "ADMIN". Which rule lets this user in?',
      options: ['hasRole("ROLE_ADMIN")', 'hasRole("ADMIN")', 'authenticated() on admin paths only', 'hasAuthority("ADMIN")'],
      answer: 3,
      explain: 'hasRole adds ROLE_, so only hasAuthority matches the stored string exactly.',
    },
    {
      q: 'Rules are /api/** authenticated(), then /api/admin/** hasRole("OPS"). What happens to a customer calling /api/admin/x?',
      options: ['Allowed, because the first matching rule wins', 'Denied with 403', 'Denied with 401', 'Spring picks the more specific rule'],
      answer: 0,
      explain: 'AuthorizationFilter stops at the first match, so the admin rule is never checked.',
    },
    {
      q: 'Any customer can read any account by changing the id in the URL. What is missing?',
      options: ['CSRF protection', 'A longer token expiry', 'An ownership check on the account', 'HTTPS'],
      answer: 2,
      explain: 'This is IDOR: the role is right but the object is not theirs.',
    },
    {
      q: 'Why does DaoAuthenticationProvider hash a dummy password when the username does not exist?',
      options: ['To warm the cache', 'So response time does not reveal which usernames exist', 'To upgrade old hashes', 'Because BCrypt needs a salt'],
      answer: 1,
      explain: 'Without it, unknown users would be answered much faster than known ones.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
