// Security: the security filter chain. The demo follows requests through DelegatingFilterProxy and
// FilterChainProxy: the normal path, chain order, filters registered twice, custom filter placement,
// web.ignoring() and TRACE logging.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const FCP = { id: 'fcp', lane: 'side', label: 'FilterChainProxy', sub: 'picks one chain' };

const SCENARIOS = [
  {
    id: 'walk', label: 'One request, end to end',
    intro: 'The mobile app calls POST /api/transfers with a bearer token. The app has one API chain for /api/** and one web chain for everything else.',
    nodes: [
      { id: 'dfp', label: 'DelegatingFilterProxy', sub: 'servlet container filter' },
      { id: 'ctxf', label: 'SecurityContextHolderFilter', sub: 'empty context' },
      { id: 'bearer', label: 'BearerTokenAuthenticationFilter', sub: 'JWT verified' },
      { id: 'authz', label: 'AuthorizationFilter', sub: 'SCOPE check' },
      { id: 'mvc', label: 'DispatcherServlet', sub: 'controller runs' },
      FCP,
    ],
    steps: [
      { node: 'dfp', text: 'The servlet container calls one filter, DelegatingFilterProxy, which hands off to the Spring bean springSecurityFilterChain.' },
      { node: 'fcp', text: 'FilterChainProxy tries each SecurityFilterChain in order and uses only the first whose matcher fits: /api/**.' },
      { node: 'ctxf', text: 'The chain starts with an empty SecurityContext for this request.' },
      { node: 'bearer', text: 'The token is validated and an authenticated JwtAuthenticationToken is stored in the context.' },
      { node: 'authz', text: 'AuthorizationFilter, near the end, checks the rules for this path.' },
      { node: 'mvc', text: 'Only now does Spring MVC see the request. The context is cleared when the request finishes.', kind: 'ok' },
    ],
    outcome: { text: 'Request passes every layer', ok: true, facts: [['Entry', 'one container filter'], ['Chains', 'first match only']] },
    code: `Security filter chain (abridged, log at DEBUG):
DisableEncodeUrlFilter, SecurityContextHolderFilter, HeaderWriterFilter,
CorsFilter, LogoutFilter, BearerTokenAuthenticationFilter, RequestCacheAwareFilter,
SecurityContextHolderAwareRequestFilter, AnonymousAuthenticationFilter,
SessionManagementFilter, ExceptionTranslationFilter, AuthorizationFilter`,
  },
  {
    id: 'order', label: 'Chains in the wrong order',
    intro: 'The web chain (form login, no securityMatcher, so it matches everything) was given @Order(1). The API chain for /api/** got @Order(2).',
    nodes: [
      { id: 'req', label: 'GET /api/balance', sub: 'bearer token' },
      { id: 'web', label: 'web chain', sub: 'matches any request' },
      { id: 'login', label: 'not authenticated', sub: 'form login entry point' },
      { id: 'resp', label: '302 to /login', sub: 'app gets HTML' },
      FCP,
    ],
    steps: [
      { node: 'req', text: 'The app sends a valid bearer token.' },
      { node: 'fcp', text: 'FilterChainProxy checks chains in order. The web chain comes first and matches every URL.', kind: 'bad' },
      { node: 'web', text: 'The web chain has no bearer token filter, so the token is ignored.' },
      { node: 'login', text: 'The caller looks anonymous, and form login\'s entry point redirects.' },
      { node: 'resp', text: 'The API chain is never used. Give specific chains a securityMatcher and a lower @Order than the catch-all.', kind: 'bad' },
    ],
    outcome: { text: 'API answered with a login redirect', ok: false, facts: [['Rule', 'first matching chain wins'], ['Catch-all', 'last']] },
    code: `@Bean @Order(1)
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**") ... ;     // specific chain first
    return http.build();
}
@Bean @Order(2)
SecurityFilterChain web(HttpSecurity http) throws Exception { ... }   // no matcher: everything else`,
  },
  {
    id: 'twice', label: 'A custom filter that runs twice',
    intro: 'A WebhookSignatureFilter verifies the HMAC on partner callbacks by reading the request body. It is a plain Filter, a @Component, and is also added to the security chain.',
    nodes: [
      { id: 'boot', label: 'Boot registers bean', sub: 'in the container' },
      { id: 'first', label: 'first run', sub: 'reads the body' },
      { id: 'second', label: 'second run', sub: 'body already read' },
      { id: 'resp', label: '401 for valid webhooks', sub: 'empty body hashed' },
      FCP,
    ],
    steps: [
      { node: 'boot', text: 'Spring Boot registers every Filter bean with the servlet container automatically.' },
      { node: 'fcp', text: 'The same instance was also added with addFilterBefore, so it sits in the security chain too.' },
      { node: 'first', text: 'One run consumes the input stream to compute the HMAC.' },
      { node: 'second', text: 'The other run reads an empty stream and computes a different HMAC.', kind: 'bad' },
      { node: 'resp', text: 'Genuine payment notifications are rejected. Disable the container registration with a FilterRegistrationBean.', kind: 'bad' },
    ],
    outcome: { text: 'Valid webhooks rejected', ok: false, facts: [['Cause', 'container + chain registration'], ['Fix', 'FilterRegistrationBean enabled=false']] },
    code: `@Bean
FilterRegistrationBean<WebhookSignatureFilter> webhookFilterRegistration(WebhookSignatureFilter f) {
    FilterRegistrationBean<WebhookSignatureFilter> r = new FilterRegistrationBean<>(f);
    r.setEnabled(false);           // only Spring Security runs it
    return r;
}`,
  },
  {
    id: 'apikey', label: 'Adding an API-key filter',
    intro: 'A legacy partner can only send an X-Api-Key header. You add a filter that turns a valid key into an Authentication with the partner\'s authorities.',
    nodes: [
      { id: 'req', label: 'POST /partner/settlements', sub: 'X-Api-Key' },
      { id: 'key', label: 'ApiKeyAuthenticationFilter', sub: 'before AuthorizationFilter' },
      { id: 'set', label: 'context set', sub: 'ROLE_PARTNER' },
      { id: 'authz', label: 'AuthorizationFilter', sub: 'hasRole(PARTNER)' },
      FCP,
    ],
    steps: [
      { node: 'req', text: 'The partner sends its key.' },
      { node: 'fcp', text: 'The /partner/** chain contains the custom filter, placed with addFilterBefore(..., AuthorizationFilter.class).' },
      { node: 'key', text: 'The filter looks up a hash of the key (never the raw key) and loads the partner.' },
      { node: 'set', text: 'It creates a new SecurityContext with an authenticated token and sets it on the holder.' },
      { node: 'authz', text: 'Authorization sees an authenticated partner and allows the call.', kind: 'ok' },
    ],
    outcome: { text: 'Partner authenticated by API key', ok: true, facts: [['Place', 'before AuthorizationFilter'], ['Store', 'hashed keys only']] },
    code: `http.securityMatcher("/partner/**")
    .addFilterBefore(new ApiKeyAuthenticationFilter(partnerKeys), AuthorizationFilter.class)
    .authorizeHttpRequests(auth -> auth.anyRequest().hasRole("PARTNER"))
    .csrf(csrf -> csrf.disable());`,
  },
  {
    id: 'ignoring', label: 'Ignoring paths entirely',
    intro: 'To make health checks work, someone added web.ignoring().requestMatchers("/actuator/**"). Actuator exposes env and heapdump.',
    nodes: [
      { id: 'cfg', label: 'web.ignoring()', sub: '/actuator/**' },
      { id: 'req', label: 'GET /actuator/heapdump', sub: 'from anywhere' },
      { id: 'skip', label: 'no security chain', sub: 'zero filters' },
      { id: 'leak', label: 'heap dump downloaded', sub: 'tokens, card data in memory' },
      FCP,
    ],
    steps: [
      { node: 'cfg', text: 'Ignored paths get a chain with no filters at all: no authentication, no authorization, no security headers.' },
      { node: 'req', text: 'An attacker probes common actuator paths.' },
      { node: 'fcp', text: 'FilterChainProxy finds the empty chain for this path.' },
      { node: 'skip', text: 'Nothing checks the caller.', kind: 'bad' },
      { node: 'leak', text: 'The heap dump contains secrets and customer data. Use permitAll for health only, and require a role for the rest.', kind: 'bad' },
    ],
    outcome: { text: 'Every actuator endpoint exposed', ok: false, facts: [['ignoring()', 'no security at all'], ['Prefer', 'permitAll on exact paths']] },
    code: `.requestMatchers("/actuator/health", "/actuator/health/**").permitAll()
.requestMatchers("/actuator/**").hasRole("OPS")`,
  },
  {
    id: 'trace', label: 'Finding which filter said no',
    intro: 'A new endpoint returns 403 and nobody knows why. You turn on TRACE logging for Spring Security in a test environment.',
    nodes: [
      { id: 'log', label: 'TRACE logging on', sub: 'org.springframework.security' },
      { id: 'chain', label: 'chain chosen', sub: 'logged' },
      { id: 'each', label: 'each filter invoked', sub: 'logged in order' },
      { id: 'cause', label: 'CsrfFilter rejects', sub: 'missing token' },
      FCP,
    ],
    steps: [
      { node: 'log', text: 'Set logging.level.org.springframework.security=TRACE (not in production).' },
      { node: 'fcp', text: 'The log shows which chain matched the request.' },
      { node: 'chain', text: 'It lists the filters in that chain.' },
      { node: 'each', text: 'Each filter logs as it runs, so you can see where processing stopped.' },
      { node: 'cause', text: 'The answer is plain: the POST had no CSRF token. The fix is in the client, not a permitAll.', kind: 'ok' },
    ],
    outcome: { text: 'Log shows which filter said no', ok: true, facts: [['Setting', 'TRACE for org.springframework.security'], ['Where', 'never in production']] },
    code: `logging:
  level:
    org.springframework.security: TRACE`,
  },
];

export const lesson = {
  prefix: 'fc',
  description: 'The Spring Security filter chain in Spring Boot 4: DelegatingFilterProxy, FilterChainProxy, multiple SecurityFilterChain beans with securityMatcher and @Order, the order of built-in filters, adding custom filters, filters registered twice, web.ignoring() vs permitAll, and debugging with TRACE logs.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Security 7.x'],
  basics: {
    what: [
      'Spring Security is a set of servlet filters that run before your controllers. Every login, token check, CSRF check and access decision happens in this chain.',
      'Knowing the chain explains most "why is this 401/403/302?" questions, and is how you add things like partner API keys safely.',
    ],
    how: [
      'The container calls one DelegatingFilterProxy, which delegates to the FilterChainProxy bean.',
      'FilterChainProxy holds one or more SecurityFilterChain beans and uses the first one whose securityMatcher matches the request.',
      'Inside a chain, filters run in a fixed order: context set-up, headers, CORS, CSRF, logout, authentication filters, anonymous, exception translation, then authorization last.',
      'You add custom filters relative to built-in ones with addFilterBefore or addFilterAfter.',
      'Spring Boot also registers any Filter bean with the container, so a custom security filter declared as a bean can run twice unless you disable that registration.',
    ],
    terms: [
      ['DelegatingFilterProxy', 'Container filter that hands off to a Spring bean.'],
      ['FilterChainProxy', 'Spring Security\'s entry point; picks a chain.'],
      ['SecurityFilterChain', 'Matcher plus an ordered list of filters.'],
      ['securityMatcher', 'Which requests a chain handles.'],
      ['ExceptionTranslationFilter', 'Turns security exceptions into 401 or 403.'],
      ['AuthorizationFilter', 'Last filter; applies access rules.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean @Order(1)
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()))
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .csrf(csrf -> csrf.disable());
    return http.build();
}

@Bean @Order(2)
SecurityFilterChain web(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(auth -> auth
            .requestMatchers("/login", "/css/**").permitAll()
            .anyRequest().authenticated())
        .formLogin(Customizer.withDefaults());
    return http.build();
}`,
    },
    readMore: [
      { title: 'Servlet security architecture', url: 'https://docs.spring.io/spring-security/reference/servlet/architecture.html', note: 'Spring Security reference: DelegatingFilterProxy, FilterChainProxy, filter order, custom filters' },
      { title: 'Spring Security in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/web/spring-security.html', note: 'Spring Boot reference: auto-configured chains and Actuator security' },
      { title: 'Authorize HTTP requests', url: 'https://docs.spring.io/spring-security/reference/servlet/authorization/authorize-http-requests.html', note: 'Spring Security reference: permitAll and rule order' },
    ],
  },
  sayIt: 'Spring Security is a servlet filter chain. The container calls DelegatingFilterProxy, which hands off to FilterChainProxy; that holds several SecurityFilterChain beans and uses only the first whose securityMatcher fits, so specific chains like /api/** get a lower @Order than the catch-all web chain. Inside a chain the order is fixed: context set-up, headers, CORS, CSRF, the authentication filters, anonymous, ExceptionTranslationFilter, and AuthorizationFilter last. I add custom filters, such as a partner API-key filter, with addFilterBefore relative to a built-in filter, and if the filter is a Spring bean I disable Boot\'s automatic container registration so it does not run twice. I prefer permitAll on exact paths to web.ignoring(), which removes all security, and I debug with TRACE logging for org.springframework.security.',
  demoTitle: 'Follow the filters',
  demoIntro: 'Pick a scenario and step through which chain and which filter handles the request.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'Security filter chain scenarios'),
  code: [
    {
      label: 'Custom filter as a bean',
      note: 'A Filter bean is registered with the container as well as wherever you add it.',
      bad: { title: 'Registered twice', code: `@Component
class WebhookSignatureFilter implements Filter { ... }   // plain Filter: no once-per-request guard

http.addFilterBefore(webhookSignatureFilter, AuthorizationFilter.class);
// Boot also adds it to the servlet container, in a different position` },
      good: { title: 'Chain only', code: `@Bean
FilterRegistrationBean<WebhookSignatureFilter> webhookRegistration(WebhookSignatureFilter f) {
    var r = new FilterRegistrationBean<>(f);
    r.setEnabled(false);
    return r;
}
http.addFilterBefore(webhookSignatureFilter, AuthorizationFilter.class);` },
    },
    {
      label: 'API-key filter sketch',
      code: `class ApiKeyAuthenticationFilter extends OncePerRequestFilter {
    private final PartnerKeys keys;
    ApiKeyAuthenticationFilter(PartnerKeys keys) { this.keys = keys; }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        String key = req.getHeader("X-Api-Key");
        if (key != null) {
            keys.findByHash(sha256(key)).ifPresent(partner -> {
                SecurityContext ctx = SecurityContextHolder.createEmptyContext();
                ctx.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                        partner.id(), null, List.of(new SimpleGrantedAuthority("ROLE_PARTNER"))));
                SecurityContextHolder.setContext(ctx);
            });
        }
        chain.doFilter(req, res);
    }
}`,
    },
  ],
  misconceptions: [
    { wrong: 'Every matching SecurityFilterChain runs.', right: 'Only the first chain whose matcher fits runs.' },
    { wrong: 'web.ignoring() is the same as permitAll().', right: 'ignoring skips all security filters, including headers. permitAll still runs the chain but allows everyone.' },
    { wrong: 'Declaring a filter as @Component only adds it where I put it.', right: 'Spring Boot also registers it with the container, so it may run twice.' },
    { wrong: 'Controllers run before authentication.', right: 'All security filters run before DispatcherServlet; a rejected request never reaches your code.' },
  ],
  followUps: [
    { q: 'Where would you put request logging with the user id?', a: 'After the authentication filters (for example after AnonymousAuthenticationFilter), so the SecurityContext is populated.' },
    { q: 'How do you secure Actuator separately?', a: 'A dedicated chain with securityMatcher(EndpointRequest.toAnyEndpoint()) that permits health and requires an ops role for the rest.' },
    { q: 'How do you test which filter rejects?', a: 'MockMvc with spring-security-test, plus TRACE logging in the test, and assertions on status codes for each case.' },
    { q: 'Why does a session-based login need to save the context?', a: 'Setting SecurityContextHolder only lasts for the request. Login flows save it with a SecurityContextRepository so later requests see it.' },
  ],
  quiz: [
    {
      q: 'Two SecurityFilterChain beans both match /api/x. Which runs?',
      options: ['Both, in order', 'Only the first one by @Order', 'The more specific one', 'The last one declared'],
      answer: 1,
      explain: 'FilterChainProxy invokes only the first matching chain.',
    },
    {
      q: 'Which built-in filter decides access rules last in the chain?',
      options: ['CsrfFilter', 'SecurityContextHolderFilter', 'ExceptionTranslationFilter', 'AuthorizationFilter'],
      answer: 3,
      explain: 'AuthorizationFilter is near the end; ExceptionTranslationFilter wraps it to produce 401/403.',
    },
    {
      q: 'Your custom Filter is a @Component and is added with addFilterBefore. Why might it run twice?',
      options: ['Spring Boot also registers Filter beans with the servlet container', 'OncePerRequestFilter is broken', 'addFilterBefore adds two copies', 'The chain is applied to forwards'],
      answer: 0,
      explain: 'Disable the container registration with a FilterRegistrationBean.',
    },
    {
      q: 'An API chain for /api/** returns 302 to /login. What is the likely cause?',
      options: ['The JWT expired', 'CSRF is on', 'A catch-all web chain has a lower @Order and matches first', 'CORS is missing'],
      answer: 2,
      explain: 'The web chain handled the request with form login.',
    },
    {
      q: 'What is the risk of web.ignoring() for /actuator/**?',
      options: ['Health checks get slower', 'Every actuator endpoint skips all security', 'It disables CORS only', 'None if HTTPS is used'],
      answer: 1,
      explain: 'Ignored paths have no filters at all. Use permitAll for health only.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
