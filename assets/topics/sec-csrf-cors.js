// Security: CSRF and CORS. The demo follows browser requests across sites: a forged transfer,
// the CSRF token stopping it, SPAs, bearer-token APIs, preflights and over-wide CORS.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const BROWSER = { id: 'browser', lane: 'side', label: 'Browser', sub: 'cookies + same-origin policy' };

const SCENARIOS = [
  {
    id: 'forged', label: 'A forged transfer',
    intro: 'Meera is signed in to the bank\'s web app (session cookie). In another tab she opens a prize page on evil.example. CSRF protection was disabled "because it broke a form".',
    nodes: [
      { id: 'evil', label: 'evil.example page', sub: 'hidden auto-submit form' },
      { id: 'post', label: 'POST /transfer', sub: 'to bank.example' },
      { id: 'session', label: 'session cookie', sub: 'attached automatically' },
      { id: 'done', label: 'transfer executed', sub: '₹50,000 out' },
      BROWSER,
    ],
    steps: [
      { node: 'evil', text: 'The page contains a form that posts to the bank, filled in with the attacker\'s account, and submits it with JavaScript.' },
      { node: 'browser', text: 'Browsers attach cookies to requests for their site, whoever started the request (subject to SameSite).' },
      { node: 'post', text: 'The bank receives a normal-looking form POST.' },
      { node: 'session', text: 'Meera\'s session cookie authenticates it as her.', kind: 'bad' },
      { node: 'done', text: 'Nothing proves the request came from the bank\'s own page, so the transfer runs.', kind: 'bad' },
    ],
    outcome: { text: 'Forged transfer goes through', ok: false, facts: [['Needs', 'ambient credentials (cookies)'], ['Missing', 'CSRF token']] },
    code: `<!-- on evil.example -->
<form action="https://bank.example/transfer" method="post">
  <input name="to" value="ATTACKER-ACC"><input name="amount" value="50000">
</form>
<script>document.forms[0].submit()</script>`,
  },
  {
    id: 'token', label: 'The CSRF token stops it',
    intro: 'Same attack, with Spring Security\'s default CSRF protection left on.',
    nodes: [
      { id: 'evil', label: 'evil.example form', sub: 'no token' },
      { id: 'csrf', label: 'CsrfFilter', sub: 'POST needs a token' },
      { id: 'reject', label: '403 Forbidden', sub: 'invalid CSRF token' },
      { id: 'real', label: 'bank\'s own form', sub: 'hidden _csrf field' },
      BROWSER,
    ],
    steps: [
      { node: 'evil', text: 'The attacker\'s form posts, and the cookie is attached as before.' },
      { node: 'csrf', text: 'CsrfFilter requires a token on unsafe methods (POST, PUT, PATCH, DELETE) that matches the one in the session.' },
      { node: 'browser', text: 'The same-origin policy stops evil.example from reading the bank\'s pages, so it cannot learn the token.' },
      { node: 'reject', text: 'No token, so the request is rejected before any controller runs.', kind: 'ok' },
      { node: 'real', text: 'The bank\'s real form includes the token in a hidden field (or header), so genuine requests pass.', kind: 'ok' },
    ],
    outcome: { text: 'Forged request rejected', ok: true, facts: [['Default', 'on for unsafe methods'], ['Token', 'random, not a cookie alone']] },
    code: `<input type="hidden" name="_csrf" value="\${_csrf.token}">   <!-- added by Thymeleaf automatically -->`,
  },
  {
    id: 'spa', label: 'An SPA sending the token',
    intro: 'The bank\'s React app is served from the same site and uses the session cookie. It must send the CSRF token itself.',
    nodes: [
      { id: 'cookie', label: 'XSRF-TOKEN cookie', sub: 'readable by JS' },
      { id: 'js', label: 'app reads cookie', sub: 'same site only' },
      { id: 'header', label: 'X-XSRF-TOKEN header', sub: 'on each POST' },
      { id: 'ok', label: 'request accepted', sub: 'token matches' },
      BROWSER,
    ],
    steps: [
      { node: 'cookie', text: 'With csrf.spa(), Spring Security writes the token to an XSRF-TOKEN cookie that scripts on the bank\'s site may read.' },
      { node: 'browser', text: 'Only pages from the bank\'s origin can read that cookie. evil.example cannot.' },
      { node: 'js', text: 'The app (or Axios automatically) copies the value.' },
      { node: 'header', text: 'It sends the value in the X-XSRF-TOKEN header.' },
      { node: 'ok', text: 'An attacker can make the browser send the cookie, but not set the header with the right value.', kind: 'ok' },
    ],
    outcome: { text: 'SPA sends the token in a header', ok: true, facts: [['Config', 'csrf.spa()'], ['Pattern', 'cookie to header']] },
    code: `http.csrf(csrf -> csrf.spa());`,
  },
  {
    id: 'bearer', label: 'A bearer-token API',
    intro: 'The mobile app and partners call /api/** with Authorization: Bearer tokens. There are no session cookies.',
    nodes: [
      { id: 'evil', label: 'evil.example form', sub: 'posts to /api' },
      { id: 'noauth', label: 'no Authorization header', sub: 'browser never adds it' },
      { id: 'resp', label: '401', sub: 'anonymous' },
      { id: 'cfg', label: 'CSRF off for this chain', sub: 'stateless' },
      BROWSER,
    ],
    steps: [
      { node: 'evil', text: 'A forged form posts to the API.' },
      { node: 'browser', text: 'Browsers attach cookies automatically, but never an Authorization header that a script on another site set.' },
      { node: 'noauth', text: 'The request has no credentials at all.' },
      { node: 'resp', text: 'It is rejected as unauthenticated.', kind: 'ok' },
      { node: 'cfg', text: 'Because nothing is ambient, CSRF protection can be disabled on this stateless chain only, not on the cookie-based web chain.', kind: 'ok' },
    ],
    outcome: { text: 'No ambient credential, no CSRF', ok: true, facts: [['Safe when', 'token in a header, no cookies'], ['Scope', 'only that filter chain']] },
    code: `@Bean @Order(1)
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.securityMatcher("/api/**")
        .csrf(csrf -> csrf.disable())                         // bearer tokens only
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
        .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()));
    return http.build();
}`,
  },
  {
    id: 'preflight', label: 'Preflight blocked by security',
    intro: 'The SPA moved to app.bank.example and calls api.bank.example with PUT and a JSON body. Security was set up, but CORS was only configured in a controller with @CrossOrigin.',
    nodes: [
      { id: 'options', label: 'OPTIONS preflight', sub: 'no credentials' },
      { id: 'sec', label: 'security filters', sub: 'not authenticated' },
      { id: 'resp', label: '401, no CORS headers', sub: 'browser blocks' },
      { id: 'fix', label: 'http.cors(...)', sub: 'CorsFilter first' },
      BROWSER,
    ],
    steps: [
      { node: 'browser', text: 'A cross-origin PUT with JSON is not a "simple" request, so the browser first asks permission with OPTIONS.' },
      { node: 'options', text: 'Preflight requests carry no cookies or Authorization header.' },
      { node: 'sec', text: 'The security filters run before the controller, see an unauthenticated request, and reject it.', kind: 'bad' },
      { node: 'resp', text: 'The response has no Access-Control-Allow-Origin, so the browser refuses to send the real request.', kind: 'bad' },
      { node: 'fix', text: 'Configure http.cors() with a CorsConfigurationSource so CORS is handled first and preflights get a proper answer.' },
    ],
    outcome: { text: 'Preflight blocked with 401', ok: false, facts: [['Cause', 'CORS handled after security'], ['Fix', 'http.cors + config source']] },
    code: `http.cors(Customizer.withDefaults());   // uses the CorsConfigurationSource bean`,
  },
  {
    id: 'wildcard', label: 'CORS opened to every site',
    intro: 'To "fix CORS errors", someone set allowedOriginPatterns("*") with allowCredentials(true) on the cookie-based web API.',
    nodes: [
      { id: 'evil', label: 'evil.example script', sub: 'fetch with credentials' },
      { id: 'api', label: 'GET /accounts', sub: 'session cookie sent' },
      { id: 'headers', label: 'CORS headers', sub: 'echo evil.example' },
      { id: 'leak', label: 'script reads data', sub: 'balances, IBANs' },
      BROWSER,
    ],
    steps: [
      { node: 'evil', text: 'A script on evil.example calls the bank\'s API with credentials: \'include\'.' },
      { node: 'api', text: 'The victim\'s session cookie is attached, and the API returns their accounts.' },
      { node: 'headers', text: 'The pattern * matches any origin, so the server echoes Access-Control-Allow-Origin: https://evil.example with Allow-Credentials: true.', kind: 'bad' },
      { node: 'browser', text: 'The browser sees permission granted and hands the response to the script.' },
      { node: 'leak', text: 'Any website the customer visits can read their account data. List exact origins instead.', kind: 'bad' },
    ],
    outcome: { text: 'Any site reads account data', ok: false, facts: [['Rule', 'credentials need exact origins'], ['CORS', 'relaxes, never protects']] },
    code: `config.setAllowedOrigins(List.of("https://app.bank.example"));
config.setAllowCredentials(true);`,
  },
];

export const lesson = {
  prefix: 'cs',
  description: 'CSRF and CORS in Spring Security 7 for Spring Boot 4: how cross-site request forgery works, CSRF tokens and the default protection, SPAs with csrf.spa(), when disabling CSRF is safe, SameSite cookies, CORS preflights, CorsConfigurationSource, and dangerous wildcard origins.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Security 7.x'],
  basics: {
    what: [
      'CSRF (cross-site request forgery): another site makes the user\'s browser send a request to your app, and the browser adds the user\'s cookies. The attacker cannot read the reply, but the action happens.',
      'CORS (cross-origin resource sharing): the browser\'s rules for letting a script on one origin read responses from another. It loosens the same-origin policy; it does not protect your server.',
    ],
    how: [
      'Spring Security enables CSRF protection by default for unsafe methods. Requests must carry a token that another site cannot read.',
      'Server-rendered forms get the token in a hidden field. SPAs use csrf.spa(): the token is in a cookie their own script reads and sends back as a header.',
      'CSRF only matters when credentials are sent automatically (cookies, basic auth). Pure bearer-token APIs can disable it on that chain.',
      'SameSite=Lax or Strict session cookies add a second layer by not sending cookies on most cross-site requests.',
      'For CORS, define a CorsConfigurationSource with exact origins, methods and headers, and enable http.cors() so preflights are answered before authentication.',
    ],
    terms: [
      ['Origin', 'Scheme + host + port, e.g. https://app.bank.example.'],
      ['Same-origin policy', 'Scripts can only read responses from their own origin.'],
      ['CSRF token', 'Secret value the real page sends with each change.'],
      ['Preflight', 'OPTIONS request a browser sends before some cross-origin calls.'],
      ['SameSite', 'Cookie attribute limiting cross-site sending.'],
      ['Ambient credential', 'Sent by the browser automatically, like a cookie.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
SecurityFilterChain web(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(auth -> auth.anyRequest().authenticated())
        .formLogin(Customizer.withDefaults())
        .csrf(csrf -> csrf.spa())                 // cookie-to-header for the SPA
        .cors(Customizer.withDefaults());
    return http.build();
}

@Bean
UrlBasedCorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration config = new CorsConfiguration();
    config.setAllowedOrigins(List.of("https://app.bank.example"));
    config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE"));
    config.setAllowedHeaders(List.of("Content-Type", "X-XSRF-TOKEN"));
    config.setAllowCredentials(true);
    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/**", config);
    return source;
}`,
    },
    readMore: [
      { title: 'Cross Site Request Forgery', url: 'https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html', note: 'Spring Security reference: tokens, SPAs, disabling' },
      { title: 'CORS', url: 'https://docs.spring.io/spring-security/reference/servlet/integrations/cors.html', note: 'Spring Security reference: CorsConfigurationSource and filter order' },
      { title: 'Security HTTP response headers', url: 'https://docs.spring.io/spring-security/reference/servlet/exploits/headers.html', note: 'Spring Security reference: HSTS, CSP, frame options' },
    ],
  },
  sayIt: 'CSRF exploits the browser sending cookies automatically: another site triggers a request and the user\'s session authenticates it. Spring Security blocks that by default by requiring a token on unsafe methods that other sites cannot read; for SPAs I use csrf.spa(), which puts the token in a cookie the app reads and returns as a header. I disable CSRF only on stateless chains that authenticate with bearer tokens, since browsers never add those automatically, and I set SameSite on session cookies as extra defence. CORS is the opposite direction: it lets chosen origins read our responses. I configure a CorsConfigurationSource with exact origins and enable http.cors so preflights are answered before authentication. Never combine credentials with a wildcard origin, because then any website can read a customer\'s data.',
  demoTitle: 'Follow the browser',
  demoIntro: 'Pick a scenario and step through what the browser sends, what the server checks, and who can read the reply.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'CSRF and CORS scenarios'),
  code: [
    {
      label: 'Disabling CSRF',
      note: 'Disable it where credentials are not ambient, not everywhere.',
      bad: { title: 'Global switch', code: `http.csrf(csrf -> csrf.disable());   // also covers the cookie-based web UI` },
      good: { title: 'Per chain', code: `// API chain: bearer tokens, stateless
http.securityMatcher("/api/**").csrf(csrf -> csrf.disable());
// Web chain: session cookies, keep protection
http.csrf(csrf -> csrf.spa());` },
    },
    {
      label: 'Session cookie hardening',
      lang: 'yaml',
      code: `server:
  servlet:
    session:
      cookie:
        secure: true
        http-only: true
        same-site: lax`,
    },
    {
      label: 'CSRF vs CORS',
      lang: 'text',
      code: `                CSRF                              CORS
Threat          other site triggers an action     other site reads a response
Who enforces    your server (token check)         the browser (headers you send)
Default         protection on                     cross-origin reads blocked
Mistake         disabling it for cookie apps      "*" with credentials`,
    },
  ],
  misconceptions: [
    { wrong: 'CORS protects my API from other sites.', right: 'CORS only tells browsers who may read responses. Forms and server-side clients ignore it; CSRF and authentication protect the server.' },
    { wrong: 'REST APIs never need CSRF protection.', right: 'They do if they authenticate with cookies. They do not if they only accept bearer tokens in headers.' },
    { wrong: 'Putting the CSRF token in a cookie is enough.', right: 'The browser sends cookies automatically. The token must also come back in a header or form field.' },
    { wrong: 'GET requests need CSRF tokens.', right: 'Safe methods should not change state, so they are not checked. Never change data on GET.' },
  ],
  followUps: [
    { q: 'How do you test endpoints with CSRF enabled?', a: 'In MockMvc add .with(csrf()) from spring-security-test; a test without it should expect 403.' },
    { q: 'Why is XSS worse than CSRF?', a: 'XSS runs on your own origin, so it can read CSRF tokens and act fully as the user. CSRF protection assumes no XSS.' },
    { q: 'What is BREACH protection on CSRF tokens?', a: 'Spring Security masks the token with fresh randomness on each request so compressed HTTPS responses do not leak it.' },
    { q: 'Which other headers matter for a banking web app?', a: 'HSTS, a strict Content-Security-Policy, X-Content-Type-Options and frame-ancestors to prevent clickjacking.' },
  ],
  quiz: [
    {
      q: 'Why does a forged form on evil.example authenticate as the victim at the bank?',
      options: ['It steals the password', 'The browser attaches the bank\'s session cookie automatically', 'CORS allows it', 'The bank trusts the Referer header'],
      answer: 1,
      explain: 'Cookies are ambient credentials, which is what CSRF exploits.',
    },
    {
      q: 'When is it safe to disable CSRF on a filter chain?',
      options: ['When the app uses HTTPS', 'When CORS is configured', 'When all endpoints are JSON', 'When it authenticates only with bearer tokens in a header and uses no cookies'],
      answer: 3,
      explain: 'Without ambient credentials, a forged request has nothing to authenticate it.',
    },
    {
      q: 'Cross-origin PUT requests fail with a 401 on OPTIONS. What is the usual fix?',
      options: ['Enable http.cors() with a CorsConfigurationSource so preflights are handled first', 'Disable CSRF', 'Permit all requests', 'Add @CrossOrigin to the controller'],
      answer: 0,
      explain: 'Security rejects the credential-less preflight unless CORS handles it first.',
    },
    {
      q: 'What is wrong with allowedOriginPatterns("*") plus allowCredentials(true) on a cookie-based API?',
      options: ['Nothing, it is the default', 'It disables CSRF', 'Any website can read responses made with the user\'s cookies', 'It blocks preflights'],
      answer: 2,
      explain: 'Credentialed CORS should list exact trusted origins.',
    },
    {
      q: 'How does csrf.spa() deliver the token to a single-page app?',
      options: ['In the JWT', 'In a readable XSRF-TOKEN cookie, sent back as the X-XSRF-TOKEN header', 'In the URL query string', 'It turns CSRF off for SPAs'],
      answer: 1,
      explain: 'Only scripts from your origin can read the cookie and copy it to the header.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
