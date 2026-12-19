---
schema: knowledge-doc/v1
type: concept
topic: nestjs/security-and-observability
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/authentication 0.1.8 (run)", "@nestjs/authentication 1.0.0 and Next.js 16.5.2 (an app, 2026-12-16, and two harness probes with next dev, 2026-12-19, one of them in Chromium 161.0.8219.4 with Playwright 1.66.1; the rewrite edge case)", "@nestjs/authorization (docs only)", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-19
derived-from: [nestjs/security-and-observability/security-reliability-observability-deep-dive.md]
tags: [nestjs, authentication, authorization, sessions, jwt, guards, csrf]
ranked-sources: true
---

# Authentication and authorization with @nestjs/authentication and @nestjs/authorization

## Summary
**TL;DR:** `@nestjs/authentication` registers a global guard: every route needs a signed-in user unless marked `@Public()`, and credential providers you write (session cookie, JWT bearer, API key) tell the guard who the caller is ✅[^docs-authn]. It ships sessions, password hashing, tokens and more on Node.js built-ins, keeps state in stores you register, and refuses to start without them when `NODE_ENV` is `production` (unless `allowInMemoryStorage: true`) ✅[^docs-authn][^lab]. (Corrected on 2026-12-04: this read "refuses to start in production without them"; the check reads `NODE_ENV` only, as the Edge cases table shows.) `@nestjs/authorization` adds policies, provider classes that answer "may this user do this?", and denies any handler that declares no check ✅[^docs-authz].
**Use this when:** you add sign-in, bearer tokens or permissions to a NestJS 12 service, or replace a Passport-based setup.
**Not this doc:** security headers, CORS, CSRF and rate limiting → `nestjs/security-and-observability/web-security-defaults.md`; guard order in the request pipeline → `nestjs/request-pipeline/request-lifecycle.md`.

## Problem
Hand-written authentication gets the details wrong: routes left open because a guard was forgotten, session fixation, login CSRF (a hostile page signing the victim into the attacker's account), tokens whose issuer or audience nobody checks, and state kept in one process's memory so a restart signs everyone out ✅[^docs-authn].

## Mental model
**Analogy:** a hotel. The front desk (global guard) asks each identification method in turn (credential providers in `order`): a room key card (session cookie), a booking code (JWT), a partner badge (API key). The first that recognises you wins. Without any, only the lobby (`@Public()`) is open. Floor staff (policies) then decide which rooms you may enter.

**Artifact:**
```ts
@Injectable() class SessionAuth extends SessionCookieProvider<User> {
  constructor(private users: Users, registry: AuthenticationRegistry) { super(); registry.registerProvider(this); }
  validate(s: SessionRecord) { return this.users.byId(s.userId); }   // null ends the session
}
@Module({ imports: [AuthenticationModule.forRoot({ session: { absoluteTtl: '14d', idleTtl: '3d' } })],
          providers: [Users, SessionAuth] })
class AppModule {}
```

## How it works
1. **Global guard.** Importing `AuthenticationModule` registers `AuthenticationGuard` globally (`globalGuard: true` by default); every route answers `401` to anonymous callers unless it has `@Public()` ✅[^docs-authn]. In the lab: `401` with `errorCode: missing_credentials` and `WWW-Authenticate: Bearer realm="lab"` ✅[^lab].
2. **Providers.** Each provider returns a user or `null`; the guard asks them in ascending `order` and the first user wins ✅[^docs-authn]. `validate()` runs on every authenticated request, so a deleted user loses access at once ✅[^docs-authn].
3. **Sign-in.** `SignInService.signIn(userId, { method })` creates the session and sets the `__Host-sid` cookie (`HttpOnly`, `Secure`, `SameSite=Lax`, a 256-bit token of which only the SHA-256 hash is stored), deletes the browser's previous session, and refuses a sign-in posted from another site with `403` ✅[^docs-authn]. With `cookie.secure: false` the cookie is `sid` ✅[^docs-authn][^lab].
4. **Writes from other origins.** The module ignores the session cookie on `POST`, `PUT`, `PATCH`, `DELETE` and WebSocket handshakes from another origin; clients that send neither `Sec-Fetch-Site` nor `Origin` are unaffected ✅[^docs-authn].
5. **Passwords.** `PasswordHasher.hash()` and `verify(password, hash)` use scrypt from `node:crypto` at OWASP's parameters (N=2^17, about 128 MiB per hash) on the libuv thread pool ✅[^docs-hashing][^docs-authn].
6. **Tokens.** With `accessToken.key` (at least 32 bytes; HS256 for a secret), `TokenService.issue()` returns an access token and a rotating refresh token; `JwtBearerProvider` checks signature, `exp`, `iss`, `aud` ✅[^docs-authn][^lab].
7. **Stores.** Sessions and tokens live in memory until a provider registers a store; with `NODE_ENV=production` startup fails unless `allowInMemoryStorage: true` ✅[^docs-authn][^lab].
8. **Authorization.** Policies are providers; `@Can()` on a route calls a policy method; record checks go in services after loading the record; a handler without a check is denied and `@Public()` counts as a check; import `AuthenticationModule` first ✅[^docs-authz][^docs-authn].

## Worked example
One application with `SessionAuth` (order 0) and `JwtAuth` (order 1), `accessToken.ttl: '5m'` and a random 32-byte key per run ✅[^lab]:

| Step | Result |
|---|---|
| `GET /me`, nothing sent | `401 {"message":"Unauthorized","statusCode":401,"errorCode":"missing_credentials"}` |
| `GET /catalog` (`@Public()`) | `200` |
| `POST /auth/sign-up` | `201`; `Set-Cookie: sid=<value>; Max-Age=3600; Path=/; HttpOnly; SameSite=Lax` |
| `GET /me` with that cookie | `200` with the user |
| `POST /auth/sign-in`, `Sec-Fetch-Site: cross-site` | `403 Cross-origin sign-in refused` |
| `POST /auth/sign-in` sending the old cookie | `200`; the old cookie then gets `401` |
| `POST /auth/token` | `accessToken`, `refreshToken`, `expiresIn`; header `{"alg":"HS256","typ":"JWT"}`; claims `iss`, `aud`, `jti`, `amr`, `sub`, `iat`, `exp`, with `exp − iat` = 300 |
| `GET /me`, bearer token / tampered token | `200` / `401 invalid signature` |
| Same app, `NODE_ENV=production`, `app.init()` | throws `AuthenticationStorage: no store is registered for sessions (SessionStore) and refreshTokens (RefreshTokenStore) …` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `NODE_ENV` unset in production | Runs on in-memory stores; only a startup log line says so ✅[^docs-authn][^lab] | The refusal checks `NODE_ENV` only |
| `AuthorizationModule` imported first | Fails at startup with `AuthenticationGuard` ✅[^docs-authn]; with another authentication guard, such as a subclass of Passport's `AuthGuard()`, it only logs an error, the app starts, and every `@Can()` check sees a guest ✅[^docs-authz] (corrected on 2026-12-04: said "Fails at startup" with no condition) | Global guards run in import order; authorization needs the user |
| Two apps share users, only one configures `mfa` | A user signs in to the other with a password alone ✅[^docs-authn] | Each app decides from its own options |
| Cached response on a route with record checks | Serves one user's record to another ✅[^docs-authz] | The cache answers before the policy runs |
| `accessToken.key` missing | The application refuses to start, naming `accessToken.key` ✅[^docs-authn] | The key (at least 32 bytes) is required with `accessToken` ✅[^docs-authn] |
| The browser reaches the API only through a Next.js rewrite (web app on `http://localhost:3000`, `/api/:path*` rewritten to `http://localhost:4000/api/:path*`) | In Next.js 16.5.2, a rewrite whose destination has a protocol (an external rewrite) ends route resolution with that URL, and the router server hands it to `proxyRequest` ✅[^next-resolve][^next-router]; `proxyRequest` proxies with `changeOrigin: true`, which changes the `Host` header to match the target URL, and adds `x-forwarded-host` with the original host ✅[^next-proxy][^httpxy]. In the recorded 2026-12-19 probe with Chromium 161.0.8219.4 (Playwright 1.66.1), a browser sign-in through this rewrite to `@nestjs/authentication` 1.0.0 (NestJS 12.6.3) behind `next dev` 16.5.2 reached the API with `Origin: http://localhost:3000`, the web app's origin, under both `cookie.secure: false` and the default cookie settings ✅[^probe-05]. The docs say to list the web app's origin in `session.trustedOrigins`, and behind a proxy that rewrites `Host` the public origin too ✅[^docs-authn]. In a probe on `@nestjs/authentication` 1.0.0 (NestJS 12.6.3, `cookie.secure: false`) behind `next dev` 16.5.2 with that rewrite, the API saw `Host: localhost:4000` and `x-forwarded-host: localhost:3000`, and requests sent through the rewrite with an `Origin` header and no `Sec-Fetch-Site` got: with `http://localhost:3000` in `session.trustedOrigins`, sign-in 200 and a session-cookie `PATCH` 200 with `Origin: http://localhost:3000`, 401 with `Origin: http://evil.example`; without the entry, sign-in 403 and the `PATCH` 401 with `Origin: http://localhost:3000`, while the same cookie sent with no `Origin` got 200 ✅[^probe-04]. An app on `@nestjs/authentication` 1.0.0 also listed the origin: its writes sent with `Origin: http://localhost:3000` answered 200 and with `Origin: http://evil.example` 401, and in Microsoft Edge every write through the rewrite worked ✅[^app] | The module judges a write's origin by `Sec-Fetch-Site`, `Origin` and `Host`, and ignores the session cookie on cross-origin writes ✅[^docs-authn]. The cookie is named `__Host-sid` by default (`session.cookieName`), or `sid` when the `session.cookie` attributes (`secure`, `sameSite`, `path`, `domain`) rule out the `__Host-` prefix, for example with `cookie.secure: false` ✅[^docs-authn]. In a probe in which Chromium 161.0.8219.4 (Playwright 1.66.1) signed in through that rewrite to `@nestjs/authentication` 1.0.0 behind `next dev` 16.5.2 on `http://localhost:3000`, the browser stored `sid` with `cookie.secure: false` and `__Host-sid` (`Secure`) with the default cookie settings, and a Next.js Proxy check that only looks for whether the cookie exists opened the page when it accepted the name in use and otherwise redirected to sign-in: one that accepts `__Host-sid` or `sid` opened it both times, one that accepts only `__Host-sid` redirected with `sid`, and one that accepts only `sid` redirected with `__Host-sid` ✅[^probe-05]. The app's Proxy accepts both names, and in Microsoft Edge it found `sid` in development ✅[^app] |

## Takeaways
- Keep the global guard on and mark open routes with `@Public()`; never add authentication route by route. [rule-candidate]
- Register database stores and set `NODE_ENV=production` in every deployment. [rule-candidate]
- Put record-level permission checks in services, after loading the record.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/security-observability-2026-12-04/`](../../../research/nestjs/security-observability-2026-12-04/README.md) — the lab of 2026-12-04, `@nestjs/authentication` 0.1.8 on NestJS 12.6.3; raw outputs `out/probe-auth.txt`, `out/probe-auth-production.txt`, source `src/probe-auth.ts`. [^lab]
- [Authentication](https://docs.nestjs.com/security/authentication) — NestJS, living. Rank 1. Backs: the guard, providers, sign-in, cookies, tokens, stores, production checklist, module options. [^docs-authn]
- [Authorization](https://docs.nestjs.com/security/authorization) — NestJS, living. Rank 1. Backs: policies, denial without a check, caching warning. [^docs-authz]
- [Encryption and Hashing](https://docs.nestjs.com/security/encryption-and-hashing) — NestJS, living. Rank 1. Backs: `PasswordHasher` parameters. [^docs-hashing]
- [proxy-request.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/lib/router-utils/proxy-request.ts) — Vercel / Next.js, 2026. Rank 1. Backs: Edge cases, how `proxyRequest` proxies a request: `changeOrigin` and `x-forwarded-host`. [^next-proxy]
- [resolve-routes.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/lib/router-utils/resolve-routes.ts) — Vercel / Next.js, 2026. Rank 1. Backs: Edge cases, a rewrite destination with a protocol ends route resolution. [^next-resolve]
- [router-server.ts at v16.5.2](https://github.com/vercel/next.js/blob/v16.5.2/packages/next/src/server/lib/router-server.ts) — Vercel / Next.js, 2026. Rank 1. Backs: Edge cases, a resolved URL with a protocol is passed to `proxyRequest`. [^next-router]
- [httpxy README](https://github.com/unjs/httpxy) — UnJS, living. Rank 1. Backs: Edge cases, what `changeOrigin` does (the proxy library Next.js compiles in). [^httpxy]
- [`research/social-network-app-2026-12-16/`](../../../research/social-network-app-2026-12-16/README.md) — findings from building an app on Next.js 16.5.2 and `@nestjs/authentication` 1.0.0 (entry E4). [^app]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-04/probes/probe-04.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-04/probes/probe-04.js) — the `probe-04` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-04/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-browser1:1.66.1`, used for its NestJS and Next.js packages, with no browser started (`@nestjs/authentication` 1.0.0, NestJS 12.6.3, next 16.5.2, Node.js 24.22.1, loopback only). Its `result:` line, which `expect=` checks whole, carries the `Host`, `x-forwarded-host` and `Sec-Fetch-Site` headers the API saw through the rewrite and the status of each request, with and without the web origin in `session.trustedOrigins`; the harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-04/verdicts/round-1.harness.json`. An earlier run of the same requests in the image `kb-probe-nestauth1:1.0.0` (`research/judge-leftovers-2026-12-19/harness-probes/`) printed the same `Host`, `x-forwarded-host` and statuses, but its `expect=` checked only the statuses. [^probe-04]
- [`research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-05/probes/probe-05.js`](../../../research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-05/probes/probe-05.js) — the `probe-05` block of `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-05/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-browser1:1.66.1` (Playwright 1.66.1 with its Chromium 161.0.8219.4 headless shell, `@nestjs/authentication` 1.0.0, NestJS 12.6.3, next 16.5.2, Node.js 24.22.1, loopback only). Its `result:` line, which `expect=` checks whole, carries for each cookie setting the sign-in status, the `Origin` and `Sec-Fetch-Site` headers the API's sign-in handler received, the cookies the browser stored and whether each Proxy check opened the private page; it also prints the `Set-Cookie` the browser received. The harness result is in `research/judge-leftovers-2026-12-19/fix-t5-nextjs-claude/probe-05/verdicts/round-1.harness.json`; the first run, which did not check the headers, is in `research/judge-leftovers-2026-12-19/browser-probe-claude/`. [^probe-05]
- `nestjs/security-and-observability/security-reliability-observability-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/security-and-observability/security-reliability-observability-deep-dive.md`
- `nestjs/security-and-observability/web-security-defaults.md`
- `nestjs/request-pipeline/request-lifecycle.md` — where guards run.
