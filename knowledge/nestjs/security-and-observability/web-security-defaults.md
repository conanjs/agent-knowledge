---
schema: knowledge-doc/v1
type: reference
topic: nestjs/security-and-observability
status: verified
applies-to: ["NestJS 12.6.3 on Express (useSecurityHeaders and enableCsrfProtection need 12.1+)", "@nestjs/throttler 6.8.0", "Node.js 24.22.1", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/security-and-observability/security-reliability-observability-deep-dive.md]
tags: [nestjs, security-headers, helmet, cors, csrf, rate-limiting, throttler, encryption, hashing]
ranked-sources: true
---

# NestJS web security defaults: headers, CORS, CSRF, rate limiting and hashing

## Summary
**TL;DR:** The values NestJS 12 uses for the browser-facing protections and what each call does when misused: `app.useSecurityHeaders()` (Helmet 8 defaults, no package), `app.enableCors()`, `app.enableCsrfProtection()` (Fetch Metadata check, no token), `@nestjs/throttler`, and `node:crypto` for encryption and hashing ✅[^docs-helmet][^docs-cors][^docs-csrf][^docs-throttle][^docs-crypto]. Every row marked lab was observed on Express on 2026-12-04 ✅[^lab].
**Use this when:** you configure these protections, read a `403` or `429` from a NestJS service, or migrate from the `helmet` and `csurf`-style middleware.
**Not this doc:** sign-in and permissions → `nestjs/security-and-observability/authentication-and-authorization.md`.

## Scope
NestJS 12.6.3 with `@nestjs/platform-express`; Fastify differences only where the docs state them. **CORS** (cross-origin resource sharing) lets a browser page read responses from another origin; **CSRF** (cross-site request forgery) is a hostile page making the user's browser send a state-changing request with the user's cookies; **Fetch Metadata** is the `Sec-Fetch-Site` request header browsers send.

## Catalog
### `app.useSecurityHeaders(options?)`
| Header | Default | Option | Lab |
|---|---|---|---|
| `Content-Security-Policy` | `default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';frame-ancestors 'self';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' https: 'unsafe-inline';upgrade-insecure-requests` | `contentSecurityPolicy` ✅[^docs-helmet] | seen ✅[^lab] |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` | `strictTransportSecurity` ✅[^docs-helmet] | seen ✅[^lab] |
| `X-Frame-Options` | `SAMEORIGIN` | `xFrameOptions` ✅[^docs-helmet] | seen, also on `404` ✅[^lab] |
| `X-Content-Type-Options` | `nosniff` | `xContentTypeOptions` ✅[^docs-helmet] | seen ✅[^lab] |
| `Referrer-Policy` | `no-referrer` | `referrerPolicy` ✅[^docs-helmet] | seen ✅[^lab] |
| `Cross-Origin-Opener-Policy`, `Cross-Origin-Resource-Policy` | `same-origin` | `crossOriginOpenerPolicy`, `crossOriginResourcePolicy` ✅[^docs-helmet] | COOP seen ✅[^lab] |
| `Cross-Origin-Embedder-Policy` | not sent | `crossOriginEmbedderPolicy` ✅[^docs-helmet] | — |
| `Origin-Agent-Cluster`, `X-DNS-Prefetch-Control`, `X-Download-Options`, `X-Permitted-Cross-Domain-Policies`, `X-XSS-Protection` | `?1`, `off`, `noopen`, `none`, `0` | one option each ✅[^docs-helmet] | — |
| `X-Powered-By` | removed | `xPoweredBy` ✅[^docs-helmet] | absent (baseline: `Express`) ✅[^lab] |

| Rule | Behaviour |
|---|---|
| When to call | Before `init()`/`listen()`, once; otherwise it throws ✅[^docs-helmet][^lab] |
| Bad option | Throws at the call, for example `unknown option "hsts" (helmet's legacy name, use "strictTransportSecurity")` ✅[^docs-helmet][^lab] |
| Per-route override | `@Header()` on the handler ✅[^docs-helmet] |

### `app.enableCors(options?)`
| Setting | Express | Fastify |
|---|---|---|
| No `origin` | `Access-Control-Allow-Origin: *` for any origin ✅[^docs-cors][^lab] | the same ✅[^docs-cors] |
| Default methods | `GET,HEAD,PUT,PATCH,POST,DELETE` ✅[^docs-cors][^lab] | `GET,HEAD,POST` ✅[^docs-cors] |
| `origin: [list]` | Listed origin echoed; others get no `Access-Control-Allow-Origin` ✅[^lab] | — |
| `origin: true` with `credentials: true` | Any site can send authenticated requests and read the answers; do not combine ✅[^docs-cors] | the same |

### `app.enableCsrfProtection({ trustedOrigins?, exclude? })`
| Request | Result |
|---|---|
| `GET`, `HEAD`, `OPTIONS` | allowed ✅[^docs-csrf][^lab] |
| `Sec-Fetch-Site: same-origin` or `none` | allowed ✅[^docs-csrf][^lab] |
| `Sec-Fetch-Site: same-site` or `cross-site` | `403 Cross-origin request detected from Sec-Fetch-Site header` ✅[^docs-csrf][^lab] |
| No `Sec-Fetch-Site`, no `Origin` (server-to-server, curl) | allowed ✅[^docs-csrf][^lab] |
| No `Sec-Fetch-Site`, `Origin` host ≠ `Host` | `403 Cross-origin request detected, and/or browser is out of date: …` ✅[^docs-csrf][^lab] |
| `Origin` in `trustedOrigins` (exact `scheme://host[:port]`) | allowed ✅[^docs-csrf][^lab] |
| Matches `exclude` | allowed ✅[^docs-csrf] |

The check runs before Nest middleware, body parsing and guards, so controller-scoped filters do not see rejections; options are validated at the call (`unknown option "trustedOrigin"`, `Invalid trusted origin "https://example.test/"`) ✅[^docs-csrf][^lab].

### `@nestjs/throttler`
| Item | Value |
|---|---|
| Registration | `ThrottlerModule.forRoot({ throttlers: [{ ttl, limit }] })` plus `ThrottlerGuard` (for example as `APP_GUARD`); `ttl` in milliseconds ✅[^docs-throttle] |
| Over the limit | `429 {"statusCode":429,"message":"ThrottlerException: Too Many Requests"}` with `Retry-After` in seconds ✅[^lab] |
| Under the limit | `X-RateLimit-Limit`, `X-RateLimit-Remaining` ✅[^lab] |
| `@SkipThrottle()` / `@Throttle({ default: { limit, ttl } })` | not counted / per-route limit ✅[^lab] |
| Storage | in memory per process; a `ThrottlerStorage` implementation (for example Redis) for several instances ✅[^docs-throttle] |
| Helpers | `seconds()`, `minutes()`, `hours()`, `days()`, `weeks()` return milliseconds ✅[^docs-throttle] |

### Encryption and hashing
| Need | Tool |
|---|---|
| Encrypt and decrypt | `node:crypto` directly, for example `aes-256-ctr` with a key from `scrypt`; Nest adds no package ✅[^docs-crypto] |
| Hash passwords | `PasswordHasher` from `@nestjs/authentication` (scrypt, N=2^17, r=8, p=1) ✅[^docs-crypto] |

## Lookup notes
- Origins allowed by CORS are not CSRF-trusted; list them in `trustedOrigins` too ✅[^docs-csrf].
- With the default `abortOnError`, a misplaced `useSecurityHeaders()` ends the process with exit code 1 instead of throwing to your code ✅[^lab].
- Browsers ignore `Strict-Transport-Security` over plain HTTP ✅[^docs-helmet].

## Takeaways
- Call `useSecurityHeaders()` and `enableCsrfProtection()` right after `NestFactory.create()`. [rule-candidate]
- Always pass an explicit `origin` list to `enableCors()`. [rule-candidate]
- Use shared throttler storage when more than one instance serves traffic.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/security-observability-2026-12-04/`](../../../research/nestjs/security-observability-2026-12-04/README.md) — the lab of 2026-12-04 (NestJS 12.6.3 on Express, `@nestjs/throttler` 6.8.0); raw outputs `out/probe-web.txt`, `out/probe-throttle.txt`. [^lab]
- [Security headers](https://docs.nestjs.com/security/helmet) — NestJS, living. Rank 1. Backs: header defaults, options, call rules. [^docs-helmet]
- [CORS](https://docs.nestjs.com/security/cors) — NestJS, living. Rank 1. Backs: default origin and methods per platform, the `origin: true` warning. [^docs-cors]
- [CSRF Protection](https://docs.nestjs.com/security/csrf) — NestJS, living. Rank 1. Backs: the check order, messages, options. [^docs-csrf]
- [Rate limiting](https://docs.nestjs.com/security/rate-limiting) — NestJS, living. Rank 1. Backs: registration, storage, time helpers. [^docs-throttle]
- [Encryption and Hashing](https://docs.nestjs.com/security/encryption-and-hashing) — NestJS, living. Rank 1. Backs: `node:crypto` encryption, `PasswordHasher`. [^docs-crypto]
- `nestjs/security-and-observability/security-reliability-observability-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/security-and-observability/security-reliability-observability-deep-dive.md`
- `nestjs/security-and-observability/authentication-and-authorization.md`
