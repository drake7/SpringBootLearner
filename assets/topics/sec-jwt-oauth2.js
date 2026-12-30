// Security: JWT and OAuth2. The demo follows bearer tokens through a Spring resource server:
// local validation, wrong audience, expiry, revocation lag, authorization code with PKCE, and key rotation.
import { simpleFlow } from '../lib/simple-flow.js';
import { renderLesson } from '../lib/kit.js';

const IDP = { id: 'idp', lane: 'side', label: 'Authorization server', sub: 'issuer + JWKS' };

const SCENARIOS = [
  {
    id: 'validate', label: 'Validating a JWT',
    intro: 'The mobile app calls POST /api/transfers with Authorization: Bearer eyJ… . The payments API is a Spring resource server configured with issuer-uri.',
    nodes: [
      { id: 'req', label: 'POST /api/transfers', sub: 'Bearer token' },
      { id: 'filter', label: 'BearerTokenAuthenticationFilter', sub: 'extracts token' },
      { id: 'decoder', label: 'JwtDecoder', sub: 'signature, iss, exp' },
      { id: 'conv', label: 'scopes to authorities', sub: 'SCOPE_payments:write' },
      { id: 'ok', label: 'controller runs', sub: 'jwt.getSubject()' },
      IDP,
    ],
    steps: [
      { node: 'req', text: 'The token travels in the Authorization header.' },
      { node: 'filter', text: 'The filter pulls out the bearer token and hands it to the JwtDecoder.' },
      { node: 'idp', text: 'Public keys come from the issuer\'s JWKS endpoint and are cached. The token itself is never sent back to the issuer.' },
      { node: 'decoder', text: 'The decoder checks the signature with the key named by kid, then the iss claim, then exp and nbf with 60 seconds of clock skew.' },
      { node: 'conv', text: 'Each scope becomes an authority with the SCOPE_ prefix.' },
      { node: 'ok', text: 'The request is authenticated without a database or network call per request.', kind: 'ok' },
    ],
    outcome: { text: 'Token verified locally', ok: true, facts: [['Checked', 'signature, iss, exp, nbf'], ['Per request', 'no call to the issuer']] },
    code: `spring:
  security:
    oauth2:
      resourceserver:
        jwt:
          issuer-uri: https://login.bank.example/realms/retail
          audiences: payments-api`,
  },
  {
    id: 'audience', label: 'A token for another API',
    intro: 'A token was issued to the reporting service (aud: reporting-api). An attacker who obtained it replays it against the payments API, which never set audiences.',
    nodes: [
      { id: 'steal', label: 'reporting token', sub: 'aud: reporting-api' },
      { id: 'req', label: 'POST /api/transfers', sub: 'same token' },
      { id: 'decoder', label: 'JwtDecoder', sub: 'signature and iss OK' },
      { id: 'resp', label: '201 Created', sub: 'transfer made' },
      IDP,
    ],
    steps: [
      { node: 'steal', text: 'The token is genuine and signed by the same issuer.' },
      { node: 'idp', text: 'Both APIs trust the same issuer and keys.' },
      { node: 'req', text: 'It is sent to the payments API.' },
      { node: 'decoder', text: 'Signature, issuer and expiry are all fine. Nothing checks who the token was meant for.', kind: 'bad' },
      { node: 'resp', text: 'A token meant for a read-only service moves money. Set audiences (and require payment scopes) so it would get 401.', kind: 'bad' },
    ],
    outcome: { text: 'Token for another API accepted', ok: false, facts: [['Missing', 'aud check'], ['Fix', 'audiences + scope rules']] },
    code: `.requestMatchers(HttpMethod.POST, "/api/transfers").hasAuthority("SCOPE_payments:write")`,
  },
  {
    id: 'expired', label: 'Expired token',
    intro: 'A token expired four minutes ago. The app sends it anyway.',
    nodes: [
      { id: 'req', label: 'GET /api/balance', sub: 'exp 4 min ago' },
      { id: 'decoder', label: 'JwtTimestampValidator', sub: '60 s skew' },
      { id: 'resp', label: '401', sub: 'invalid_token' },
      { id: 'refresh', label: 'client refreshes', sub: 'new access token' },
      IDP,
    ],
    steps: [
      { node: 'req', text: 'The request carries the old token.' },
      { node: 'decoder', text: 'Four minutes is beyond the 60 seconds of allowed clock skew, so validation fails.' },
      { node: 'resp', text: 'The resource server answers 401 with WWW-Authenticate: Bearer error="invalid_token".', kind: 'ok' },
      { node: 'idp', text: 'The client uses its refresh token at the authorization server.' },
      { node: 'refresh', text: 'With a fresh access token, the retry succeeds.', kind: 'ok' },
    ],
    outcome: { text: 'Expired token rejected', ok: true, facts: [['Skew', '60 s by default'], ['Client', 'refresh, then retry']] },
    code: `HTTP/1.1 401 Unauthorized
WWW-Authenticate: Bearer error="invalid_token", error_description="Jwt expired at ..."`,
  },
  {
    id: 'revoked', label: 'Blocked user, valid token',
    intro: 'Fraud operations block a customer at 10:00. Their access token was issued at 09:50 with a 60-minute lifetime.',
    nodes: [
      { id: 'block', label: 'account blocked', sub: '10:00' },
      { id: 'req', label: 'POST /api/transfers', sub: '10:20, old token' },
      { id: 'decoder', label: 'JwtDecoder', sub: 'still valid' },
      { id: 'resp', label: 'transfer accepted', sub: 'until 10:50' },
      IDP,
    ],
    steps: [
      { node: 'block', text: 'The customer is blocked in the identity provider.' },
      { node: 'idp', text: 'New tokens and refreshes are refused from now on.' },
      { node: 'req', text: 'But the access token already issued is still in the attacker\'s hands.' },
      { node: 'decoder', text: 'JWT validation is local: signature and expiry are fine, and nothing asks whether the user is still allowed.', kind: 'bad' },
      { node: 'resp', text: 'Transfers keep working for 50 minutes. Use short lifetimes (minutes) and check account status, or introspection, on money-moving calls.', kind: 'bad' },
    ],
    outcome: { text: 'Blocked user still accepted', ok: false, facts: [['Cause', 'self-contained tokens'], ['Limit', 'short expiry, status check']] },
    code: `// for high-risk calls, check live status as well as the token
if (!customers.isActive(jwt.getSubject())) {
    throw new AccessDeniedException("Customer blocked");
}`,
  },
  {
    id: 'pkce', label: 'Authorization code with PKCE',
    intro: 'The mobile banking app signs a user in. It cannot keep a client secret, so it uses the authorization code flow with PKCE.',
    nodes: [
      { id: 'verifier', label: 'app makes verifier', sub: 'random, kept private' },
      { id: 'login', label: 'user logs in', sub: 'sends challenge' },
      { id: 'code', label: 'code returned', sub: 'via redirect' },
      { id: 'token', label: 'code + verifier', sub: 'exchanged for tokens' },
      IDP,
    ],
    steps: [
      { node: 'verifier', text: 'The app creates a random code verifier and sends only its SHA-256 hash, the code challenge.' },
      { node: 'login', text: 'The browser goes to the authorization server, where the user logs in and consents.' },
      { node: 'idp', text: 'The server remembers the challenge and redirects back with a one-time code.' },
      { node: 'code', text: 'If malware intercepts the redirect, it gets the code, but not the verifier.' },
      { node: 'token', text: 'Only the app can present the verifier that matches the challenge, so only it can exchange the code for tokens.', kind: 'ok' },
    ],
    outcome: { text: 'Stolen code is useless', ok: true, facts: [['Method', 'S256'], ['Use for', 'every authorization code client']] },
    code: `spring:
  security:
    oauth2:
      client:
        registration:
          bank:
            client-id: mobile-app
            client-authentication-method: none     # public client: PKCE used
            authorization-grant-type: authorization_code`,
  },
  {
    id: 'rotation', label: 'The issuer rotates its key',
    intro: 'At midnight the authorization server starts signing with a new key (kid: k2). The payments API has only k1 cached.',
    nodes: [
      { id: 'req', label: 'token signed by k2', sub: 'kid: k2' },
      { id: 'cache', label: 'JWKS cache', sub: 'k1 only' },
      { id: 'refetch', label: 'refetch JWKS', sub: 'k1 + k2' },
      { id: 'ok', label: 'validated', sub: 'no restart' },
      IDP,
    ],
    steps: [
      { node: 'req', text: 'A token arrives naming a key id the service has not seen.' },
      { node: 'cache', text: 'The cached key set does not contain k2.' },
      { node: 'idp', text: 'The decoder fetches the JWKS again; the issuer publishes both keys during rotation.' },
      { node: 'refetch', text: 'k2 is now known and cached.' },
      { node: 'ok', text: 'The token validates and nobody had to redeploy. Hard-coding a public key would have caused an outage.', kind: 'ok' },
    ],
    outcome: { text: 'New signing key picked up', ok: true, facts: [['Keys', 'looked up by kid'], ['Avoid', 'pinned keys in config']] },
    code: `{"keys":[
  {"kid":"k1","kty":"RSA","alg":"RS256","n":"…","e":"AQAB"},
  {"kid":"k2","kty":"RSA","alg":"RS256","n":"…","e":"AQAB"}]}`,
  },
];

export const lesson = {
  prefix: 'jw',
  description: 'JWT and OAuth2 in Spring Boot 4 with Spring Security 7: resource server validation (signature, issuer, audience, expiry), scopes as SCOPE_ authorities, revocation limits of self-contained tokens, refresh tokens, authorization code with PKCE, key rotation, and token storage in browsers.',
  versions: ['Java 25', 'Spring Boot 4.x', 'Spring Security 7.x'],
  basics: {
    what: [
      'OAuth2 is a way to let an app act for a user without seeing their password. An authorization server issues tokens; your API, the resource server, accepts them.',
      'A JWT is a signed JSON token: header, claims and signature. Anyone can read it; only the issuer can create a valid signature.',
    ],
    how: [
      'Clients get tokens through a flow. For users, use authorization code with PKCE. For service-to-service calls, use client credentials.',
      'A Spring resource server validates each token locally: signature against the issuer\'s published keys (JWKS), then iss, exp and nbf. Set audiences to check aud as well.',
      'Scopes in the token become SCOPE_ authorities, which your rules check.',
      'Because validation is local, a token stays valid until it expires even if the user is blocked. Keep access tokens short-lived and use refresh tokens for new ones.',
      'Never trust a JWT you have only decoded. Decoding is base64; verification is what makes it safe.',
    ],
    terms: [
      ['Access token', 'Short-lived token sent to APIs.'],
      ['Refresh token', 'Longer-lived token used only with the authorization server.'],
      ['Scope', 'What the token allows, e.g. payments:write.'],
      ['aud', 'Claim naming the API the token is for.'],
      ['JWKS', 'The issuer\'s public keys, by key id (kid).'],
      ['PKCE', 'Proof key that ties a code to the app that asked for it.'],
    ],
    example: {
      title: 'Smallest example',
      code: `@Bean
SecurityFilterChain api(HttpSecurity http) throws Exception {
    http.authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.POST, "/api/transfers").hasAuthority("SCOPE_payments:write")
            .requestMatchers("/api/**").hasAuthority("SCOPE_payments:read")
            .anyRequest().denyAll())
        .oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()))
        .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
    return http.build();
}
// application.yml: spring.security.oauth2.resourceserver.jwt.issuer-uri and audiences`,
    },
    readMore: [
      { title: 'OAuth 2.0 Resource Server JWT', url: 'https://docs.spring.io/spring-security/reference/servlet/oauth2/resource-server/jwt.html', note: 'Spring Security reference: issuer, audiences, clock skew, scopes' },
      { title: 'Spring Security in Spring Boot', url: 'https://docs.spring.io/spring-boot/reference/web/spring-security.html', note: 'Spring Boot reference: resource server and client properties' },
      { title: 'RFC 9700: OAuth 2.0 Security Best Current Practice', url: 'https://datatracker.ietf.org/doc/html/rfc9700', note: 'IETF: PKCE, token lifetimes, audience restriction' },
      { title: 'RFC 7636: PKCE', url: 'https://datatracker.ietf.org/doc/html/rfc7636', note: 'IETF: proof key for code exchange' },
    ],
  },
  sayIt: 'Our payment APIs are OAuth2 resource servers. Each request carries a bearer JWT that Spring validates locally: the signature against the issuer\'s JWKS keys looked up by kid, so key rotation needs no redeploy, then issuer, expiry with a small clock skew, and audience, which Spring Boot checks once I set the audiences property. Scopes map to SCOPE_ authorities, and each endpoint requires the specific scope, for example payments:write. Because JWTs are self-contained, a blocked user\'s token keeps working until it expires, so access tokens live minutes and money-moving calls also check account status. Users sign in with authorization code plus PKCE; services use client credentials. In browsers I avoid long-lived tokens in localStorage and prefer a backend-for-frontend with an HttpOnly session cookie.',
  demoTitle: 'Follow the token',
  demoIntro: 'Pick a scenario and step through what is checked, where, and what slips through.',
  demo: (root) => simpleFlow(root, SCENARIOS, 'JWT and OAuth2 scenarios'),
  code: [
    {
      label: 'Token checks',
      note: 'Decoding is not verifying.',
      bad: { title: 'Hand-rolled parsing', code: `String payload = new String(Base64.getUrlDecoder()
        .decode(token.split("\\\\.")[1]));
Claims claims = json.readValue(payload, Claims.class);   // signature never checked
setAuthentication(claims.sub(), claims.roles());` },
      good: { title: 'Resource server', code: `http.oauth2ResourceServer(rs -> rs.jwt(Customizer.withDefaults()));
// spring.security.oauth2.resourceserver.jwt.issuer-uri: ...
// spring.security.oauth2.resourceserver.jwt.audiences: payments-api` },
    },
    {
      label: 'Roles from a custom claim',
      code: `@Bean
JwtAuthenticationConverter jwtAuthenticationConverter() {
    JwtGrantedAuthoritiesConverter roles = new JwtGrantedAuthoritiesConverter();
    roles.setAuthoritiesClaimName("roles");
    roles.setAuthorityPrefix("ROLE_");
    JwtAuthenticationConverter converter = new JwtAuthenticationConverter();
    converter.setJwtGrantedAuthoritiesConverter(roles);
    return converter;
}`,
    },
    {
      label: 'Which flow',
      lang: 'text',
      code: `Caller                               Flow
User in a web or mobile app          authorization code + PKCE
Backend service calling an API       client credentials
Device without a keyboard (TV)       device authorization
Never                                implicit, password grant`,
    },
  ],
  misconceptions: [
    { wrong: 'JWTs are encrypted.', right: 'Normal JWTs are only signed. Anyone can read the claims, so never put secrets or full card numbers in them.' },
    { wrong: 'A valid signature means the token is for my API.', right: 'Check aud too, or any token from the same issuer works everywhere.' },
    { wrong: 'Logging out invalidates the JWT.', right: 'A self-contained token stays valid until exp. Keep lifetimes short or check status on sensitive calls.' },
    { wrong: 'PKCE is only for mobile apps.', right: 'Current best practice (RFC 9700) recommends PKCE for every authorization code client.' },
  ],
  followUps: [
    { q: 'JWT or opaque tokens with introspection?', a: 'JWTs scale with no per-request call; opaque tokens can be revoked instantly but each request asks the issuer. Some teams use JWTs generally and introspection for high-risk operations.' },
    { q: 'How do refresh tokens stay safe?', a: 'Send them only to the authorization server, rotate them on every use, and detect reuse of an old one as theft, revoking the whole family.' },
    { q: 'How does one service call another for a user?', a: 'Use token exchange or pass a token with the right audience, never forward a token meant for a different API.' },
    { q: 'Why not HS256 with a shared secret?', a: 'Every service that can verify can also forge. Asymmetric keys (RS256, ES256) let many services verify while only the issuer signs.' },
  ],
  review: [
    {
      title: 'Forged admin token accepted',
      brief: 'A penetration tester edited a JWT\'s payload to add "roles": ["ADMIN"], kept the old signature, and could approve refunds.',
      evidence: [
        { label: 'JwtFilter.java', code: `String[] parts = token.split("\\\\.");
Map<String, Object> claims = mapper.readValue(
        Base64.getUrlDecoder().decode(parts[1]), Map.class);
var auth = new UsernamePasswordAuthenticationToken(
        claims.get("sub"), null, toAuthorities(claims.get("roles")));
SecurityContextHolder.getContext().setAuthentication(auth);` },
        { label: 'Test', lang: 'log', code: `POST /api/refunds/77/approve  Authorization: Bearer <edited token>
200 OK` },
      ],
      diagnosis: {
        prompt: 'Why was the edited token accepted?',
        options: [
          { text: 'The filter decodes the payload and trusts it without ever verifying the signature, so anyone can write any claims.', points: 50, why: 'Right. Base64 decoding is not validation.' },
          { text: 'The signing key is too short.', points: 10, why: 'The key is never used.' },
          { text: 'The token had not expired.', points: 5, why: 'Expiry is not checked either, but that is not why edits work.' },
          { text: 'CSRF is disabled.', points: 0, why: 'Unrelated to bearer token forgery.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Delete the custom filter and use oauth2ResourceServer().jwt() with issuer-uri and audiences, so signature, issuer, audience and expiry are all verified.', points: 50, why: 'Best. Uses the tested decoder and checks every claim that matters.' },
          { text: 'Add a check that roles cannot contain ADMIN.', points: 5, why: 'The tester can still change sub to any customer.' },
          { text: 'Verify the signature in the custom filter by hand.', points: 25, why: 'Better, but easy to get wrong (algorithms, expiry, audience).' },
          { text: 'Encrypt the JWT.', points: 15, why: 'Does not fix the missing verification.' },
        ],
      },
      explain: 'Never trust a token you have only decoded.',
    },
    {
      title: 'Reporting token moves money',
      brief: 'A token leaked from the read-only reporting dashboard was used to create transfers on the payments API.',
      evidence: [
        { label: 'application.yml (payments-api)', lang: 'yaml', code: `spring.security.oauth2.resourceserver.jwt:
  issuer-uri: https://login.bank.example/realms/internal` },
        { label: 'Leaked token claims', lang: 'text', code: `{"sub":"svc-reporting","aud":"reporting-api","scope":"reports:read","iss":"https://login.bank.example/realms/internal"}` },
        { label: 'Rules', code: `.requestMatchers("/api/**").authenticated()` },
      ],
      diagnosis: {
        prompt: 'Why did payments accept it?',
        options: [
          { text: 'Payments does not check the audience, and its rules only require authentication, not a payment scope. Any token from the issuer works.', points: 50, why: 'Right. aud is reporting-api and scope is reports:read, and neither is checked.' },
          { text: 'The token was forged.', points: 5, why: 'It is genuine; it is just for another API.' },
          { text: 'The issuer is misconfigured.', points: 10, why: 'Issuer matches and validates correctly.' },
          { text: 'The clock skew is too large.', points: 0, why: 'Unrelated.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Set audiences: payments-api and require SCOPE_payments:write on transfer endpoints and SCOPE_payments:read elsewhere.', points: 50, why: 'Best. Tokens must be meant for this API and carry the right scope.' },
          { text: 'Block the svc-reporting subject.', points: 15, why: 'Fixes one client, not the class of problem.' },
          { text: 'Use a separate issuer for every service.', points: 20, why: 'Heavy, and still misses scope checks.' },
          { text: 'Shorten token lifetimes.', points: 10, why: 'Reduces the window but tokens still work across APIs.' },
        ],
      },
      explain: 'Validate who the token is for and what it allows, not just who issued it.',
    },
    {
      title: 'Session hijack through the SPA',
      brief: 'After an XSS bug in a third-party widget, attackers made transfers from customers\' accounts for days.',
      evidence: [
        { label: 'auth.ts', lang: 'text', code: `localStorage.setItem("access_token", token);   // lifetime: 30 days
fetch("/api/transfers", { headers: { Authorization: "Bearer " + localStorage.getItem("access_token") } });` },
        { label: 'Token', lang: 'text', code: `"exp": issued + 2,592,000 s    (30 days), no refresh token` },
      ],
      diagnosis: {
        prompt: 'What made the damage so large?',
        options: [
          { text: 'Any script on the page can read localStorage, and the stolen access token stays valid for 30 days with no way to revoke it.', points: 50, why: 'Right. XSS plus a long-lived readable token.' },
          { text: 'The API lacks CORS.', points: 10, why: 'CORS does not stop scripts running on your own origin.' },
          { text: 'The token is signed with RS256.', points: 0, why: 'The algorithm is fine.' },
          { text: 'HTTPS was not used.', points: 5, why: 'Theft happened in the browser, not on the wire.' },
        ],
      },
      fix: {
        prompt: 'What do you ship?',
        options: [
          { text: 'Move to a backend-for-frontend: the server holds tokens and the browser gets an HttpOnly, Secure, SameSite session cookie; keep access tokens to minutes, add a strict Content Security Policy, and fix the XSS.', points: 50, why: 'Best. Scripts cannot read the session, and any stolen token expires quickly.' },
          { text: 'Store the token in sessionStorage.', points: 15, why: 'Still readable by scripts.' },
          { text: 'Shorten the token to 1 day.', points: 20, why: 'Smaller window, same exposure.' },
          { text: 'Base64 encode the token twice.', points: 0, why: 'Not protection.' },
        ],
      },
      explain: 'In browsers, keep tokens out of JavaScript\'s reach and keep their lifetime short.',
    },
  ],
};

export function mount(root, ctx) {
  return renderLesson(root, lesson, ctx);
}
