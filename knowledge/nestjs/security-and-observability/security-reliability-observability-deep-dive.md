---
schema: deep-dive/v1
topic: nestjs/security-and-observability
status: verified
applies-to: ["NestJS 12.6.3 (security headers and CSRF protection need 12.1+)", "@nestjs/authentication 0.1.8, @nestjs/throttler 6.8.0", "@nestjs/resilience 0.0.3, @nestjs/terminus 12.2.0", "@opentelemetry/sdk-node 0.302.0, @opentelemetry/auto-instrumentations-node 0.84.1", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "@nestjs/authorization, @nestjs/workflows, @nestjs/observe: docs only", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: nestjs/security-and-observability/authentication-and-authorization.md, on: 2026-12-04 }
  - { path: nestjs/security-and-observability/web-security-defaults.md, on: 2026-12-04 }
  - { path: nestjs/security-and-observability/resilience-health-and-tracing.md, on: 2026-12-04 }
tags: [nestjs, security, authentication, authorization, csrf, cors, helmet, rate-limiting, resilience, terminus, health-checks, workflows, observability, opentelemetry]
ranked-sources: true
---

# Security, reliability and observability in NestJS 12: a deep dive

## Summary
**TL;DR:** NestJS 12 moved much of what used to need third-party middleware into the framework and first-party packages: `app.useSecurityHeaders()` and `app.enableCsrfProtection()` (12.1+) replace Helmet and CSRF middleware, `@nestjs/authentication` and `@nestjs/authorization` replace hand-written Passport guards, `@nestjs/resilience` adds timeouts, retries and circuit breakers as decorators, and `@nestjs/observe` instruments the framework from the inside ✅[^docs-helmet][^docs-csrf][^docs-authn][^docs-authz][^docs-resilience][^docs-observe]. In the lab each of these behaved as documented, and OpenTelemetry's auto-instrumentation recorded HTTP and Express spans but no Nest spans on NestJS 12 ✅[^lab][^docs-otel].
**Use this when:** you secure, harden or instrument a NestJS 12 service, or upgrade one from Passport, Helmet or the pre-v12 Terminus API.
**Depth:** authentication (sessions, JWT access tokens, the global guard, production stores) and authorization (policies) from the docs, with the authentication flow run; security headers, CORS, CSRF, rate limiting and hashing, run; resilience decorators and Terminus 12 health states, run; durable workflows from the docs; NestJS Observe from the docs and OpenTelemetry run on a CommonJS build.

## 1. Mental model
**Analogy:** a building with layers. The front door checks who you are (authentication, a global guard that turns everyone away unless a route is marked `@Public()`), each room checks what you may do (authorization policies), the walls carry rules for visitors' browsers (security headers, CORS, CSRF), a turnstile limits how often anyone comes in (throttler), the wiring has fuses (timeouts, circuit breakers), a caretaker answers "is the building open?" (health checks), and a logbook records each visit (traces).

**Artifact:**
```ts
const app = await NestFactory.create(AppModule);
app.useSecurityHeaders();                                   // Helmet 8 defaults, no package
app.enableCsrfProtection({ trustedOrigins: ['https://admin.example.com'] });
app.enableCors({ origin: ['https://app.example.com'] });
await app.listen(3000);
```

## 2. Concept architecture
| Layer | Mechanism | Runs |
|---|---|---|
| Security headers, CSRF check | Framework-level middleware (Express) or `onRequest` hook (Fastify), registered where you call the method ✅[^docs-helmet][^docs-csrf] | Before Nest middleware, guards and body parsing; CSRF rejections skip controller-scoped filters ✅[^docs-csrf] |
| CORS | The Express `cors` or `@fastify/cors` package ✅[^docs-cors] | Preflight and response headers |
| Authentication | A global `AuthenticationGuard` asking registered credential providers in `order`; the first that returns a user wins ✅[^docs-authn] | Every route, unless `@Public()` ✅[^docs-authn][^lab] |
| Authorization | A guard that runs `@Can()` checks against policy classes; a handler without a check is denied ✅[^docs-authz] | After authentication; import order matters ✅[^docs-authn] |
| Rate limiting | `ThrottlerGuard`, in-memory counters by default ✅[^docs-throttle] | Where the guard is bound |
| Resilience | One global interceptor applying `@Timeout()`, `@Retry()`, `@CircuitBreaker()`, `@Bulkhead()`, `@Fallback()` ✅[^docs-resilience] | Around controllers, resolvers, message handlers, gateways |
| Health | `HealthCheckService.check([...indicators])` ✅[^docs-terminus] | On the health routes |
| Tracing | `@nestjs/observe` through `NestFactory.create(…, { instrument })`; or the OpenTelemetry SDK loaded before the app ✅[^docs-observe][^docs-otel] | Whole process |

## 3. How it works
### 3.1 Authentication and authorization
1. `AuthenticationModule.forRoot()` takes plain values only; credential providers (`SessionCookieProvider`, `JwtBearerProvider`, `ApiKeyProvider` subclasses) register themselves with `AuthenticationRegistry` from their constructors ✅[^docs-authn]. The lab's startup log listed `providers SessionAuth, JwtAuth` ✅[^lab].
2. `SignInService.signIn()` creates the session, sets the cookie, deletes the browser's previous session and refuses a sign-in posted from another site ✅[^docs-authn]; in the lab, the sign-up cookie stopped working after a sign-in that sent it, and a cross-site sign-in got `403 Cross-origin sign-in refused` ✅[^lab].
3. `TokenService.issue()` returns an access and a refresh token; with a secret key the access token is HS256 and carries `iss`, `aud` and `exp` checked on each request ✅[^docs-authn][^lab].
4. Without a registered store, state is in memory; with `NODE_ENV=production` the module refuses to start, unless `allowInMemoryStorage: true` is set ✅[^docs-authn][^lab]. (Corrected on 2026-12-04: the `allowInMemoryStorage` exception was missing.)
5. `@nestjs/authorization` policies are providers; the guard denies handlers with no check, `@Public()` counts as one ✅[^docs-authn][^docs-authz].

### 3.2 Browser-facing defaults
- `useSecurityHeaders()` sends Helmet 8's defaults, removes `X-Powered-By`, also on `404` and error responses; options are validated at the call; calling it after `listen()` or twice throws ✅[^docs-helmet][^lab].
- `enableCors()` without `origin` answers every origin with `*` ✅[^docs-cors][^lab].
- `enableCsrfProtection()` allows `GET`, `HEAD`, `OPTIONS`; checks `Sec-Fetch-Site`, else `Origin` against `Host`; lets requests with neither through ✅[^docs-csrf][^lab].
- The throttler counts per process and answers `429` with `Retry-After` ✅[^docs-throttle][^lab].

### 3.3 Reliability
- `@nestjs/resilience` errors map to HTTP: timeout `504`, open circuit `503` with `Retry-After` ✅[^docs-resilience][^lab]. The timeout aborts the attempt's `AbortSignal`; code that ignores it keeps running ✅[^docs-resilience].
- Terminus 12 removed the `HealthIndicator` base class and `HealthCheckError`: indicators return `up()`, `down()` or `degraded()`, or wrap work in `attempt()` ✅[^docs-migration][^docs-terminus]. A degraded indicator keeps `200` ✅[^docs-terminus][^lab].
- `@nestjs/workflows` journals each step of an `async` method in your database; after a restart the method reruns and completed steps return their recorded results ✅[^docs-workflows].

### 3.4 Observability
- NestJS Observe is a hosted APM (application performance monitoring) service; its SDK plugs into `NestFactory.create()` through `instrument` and names spans after your classes and methods ✅[^docs-observe].
- OpenTelemetry instruments from the outside. Its Nest instrumentation supports `@nestjs/core` below 12, so on NestJS 12 traces have HTTP and database spans only; on a CommonJS build Express is instrumented only with the loader flag ✅[^docs-otel][^lab].

## 4. Worked examples
| Probe | Request | Result ✅[^lab] |
|---|---|---|
| CSRF | `POST` with `Sec-Fetch-Site: cross-site` | `403 Cross-origin request detected from Sec-Fetch-Site header`, with `X-Frame-Options: SAMEORIGIN` |
| CSRF | `POST` with only `Origin` matching `Host` | `201` |
| Authentication | `GET /me` with nothing | `401`, `errorCode: missing_credentials`, `WWW-Authenticate: Bearer realm="lab"` |
| Authentication | bearer token with two characters changed | `401 invalid signature` |
| Throttler | 4th request in 2 s with `limit: 3` | `429`, `Retry-After: 2` |
| Resilience | 5th call after 4 failures (`minimumCalls: 4`, 50 %) | `503 CIRCUIT_OPEN`, `Retry-After: 1`, handler not run |
| Terminus | `down()` next to `degraded()` | `503`, `status: error` |
| Terminus | indicator throws instead of returning | `500 Internal server error` |
| OpenTelemetry | `--require` only, `GET /orders/42` | server span `GET`; no Express or Nest spans |
| OpenTelemetry | plus `--experimental-loader=@opentelemetry/instrumentation/hook.mjs` | server span `GET /orders/:id`; Express spans; still no Nest spans |

## 5. Reference & invariants
- Security headers and CSRF protection: call once, before `init()`/`listen()`, right after `NestFactory.create()` ✅[^docs-helmet][^docs-csrf].
- Import `AuthenticationModule` before `AuthorizationModule` ✅[^docs-authn].
- Resilience time values are milliseconds or strings such as `'2s'`; `@Retry()` defaults to 3 attempts including the first ✅[^docs-resilience].
- Terminus `gracefulShutdownTimeoutMs` defaults to `0` and applies only on `SIGTERM` ✅[^docs-terminus].
The option tables are in the three synthesized docs.

## 6. Trade-offs, pitfalls & misconceptions
| Pitfall | What happens |
|---|---|
| `enableCors()` with no options | Any site reads your API from a visitor's browser ✅[^docs-cors][^lab] |
| Assuming CORS origins are CSRF-trusted | They are not; list them in `trustedOrigins` too ✅[^docs-csrf] |
| Calling `useSecurityHeaders()` after `listen()` with default `abortOnError` | The process exits with code 1 ✅[^lab] |
| In-memory throttler on several instances | Each counts on its own ✅[^docs-throttle][^docs-authn] |
| Forgetting `NODE_ENV=production` | `@nestjs/authentication` runs on in-memory stores with only a log line ✅[^docs-authn][^lab] |
| Throwing from a Terminus indicator built on `up()`/`down()` | `500` instead of `503` ✅[^docs-terminus][^lab] |
| A `@CacheKey()`/URL cache in front of record-level authorization | Serves one user's record to another ✅[^docs-authz] |
| Expecting Nest spans from OpenTelemetry on NestJS 12 | Not recorded ✅[^docs-otel][^lab] |

## References
- [`research/nestjs/security-observability-2026-12-04/`](../../../research/nestjs/security-observability-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3, `@nestjs/authentication` 0.1.8, `@nestjs/throttler` 6.8.0, `@nestjs/resilience` 0.0.3, `@nestjs/terminus` 12.2.0, OpenTelemetry `sdk-node` 0.302.0 with `auto-instrumentations-node` 0.84.1, in `node:24.22.1-bookworm-slim` with `postgres:18`, Docker 29.9.2 on Windows 11 x64; raw outputs in `out/`. [^lab]
- [Authentication](https://docs.nestjs.com/security/authentication) — NestJS, living. Rank 1. Backs: `@nestjs/authentication`. [^docs-authn]
- [Authorization](https://docs.nestjs.com/security/authorization) — NestJS, living. Rank 1. Backs: `@nestjs/authorization`. [^docs-authz]
- [Security headers](https://docs.nestjs.com/security/helmet) — NestJS, living. Rank 1. Backs: `useSecurityHeaders()`. [^docs-helmet]
- [CORS](https://docs.nestjs.com/security/cors) — NestJS, living. Rank 1. Backs: `enableCors()` defaults. [^docs-cors]
- [CSRF Protection](https://docs.nestjs.com/security/csrf) — NestJS, living. Rank 1. Backs: `enableCsrfProtection()`. [^docs-csrf]
- [Rate limiting](https://docs.nestjs.com/security/rate-limiting) — NestJS, living. Rank 1. Backs: `@nestjs/throttler`. [^docs-throttle]
- [Resilience](https://docs.nestjs.com/reliability/resilience) — NestJS, living. Rank 1. Backs: `@nestjs/resilience`. [^docs-resilience]
- [Durable workflows](https://docs.nestjs.com/reliability/workflows) — NestJS, living. Rank 1. Backs: `@nestjs/workflows`. [^docs-workflows]
- [Health checks](https://docs.nestjs.com/reliability/terminus) — NestJS, living. Rank 1. Backs: Terminus 12. [^docs-terminus]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: Terminus v12 changes. [^docs-migration]
- [Observability overview](https://docs.nestjs.com/observability/overview) — NestJS, living. Rank 1. Backs: NestJS Observe. [^docs-observe]
- [OpenTelemetry](https://docs.nestjs.com/observability/opentelemetry) — NestJS, living. Rank 1. Backs: OpenTelemetry on NestJS 12. [^docs-otel]

## Related
- `nestjs/security-and-observability/authentication-and-authorization.md`
- `nestjs/security-and-observability/web-security-defaults.md`
- `nestjs/security-and-observability/resilience-health-and-tracing.md`
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — locks, idempotency keys and the outbox.
