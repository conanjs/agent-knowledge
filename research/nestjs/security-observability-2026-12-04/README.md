# NestJS security, reliability and observability lab (2026-12-04)

Sources and raw outputs behind the `[^lab]` claims in `knowledge/nestjs/security-and-observability/`: NestJS 12's built-in security headers, CORS and CSRF protection, `@nestjs/throttler`, `@nestjs/authentication` (sessions and JWT access tokens), `@nestjs/resilience`, `@nestjs/terminus` 12 and OpenTelemetry's Node.js auto-instrumentation on a NestJS 12 CommonJS build. Functional checks only; nothing is timed.

## Versions

| Item | Version |
|---|---|
| NestJS | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` 12.6.3 |
| Security | `@nestjs/authentication` 0.1.8, `@nestjs/throttler` 6.8.0 |
| Reliability | `@nestjs/resilience` 0.0.3, `@nestjs/terminus` 12.2.0 with `@nestjs/typeorm` 12.0.3, `typeorm` 1.1.4, `pg` 8.23.1 |
| Observability | `@opentelemetry/api` 1.10.0, `@opentelemetry/sdk-node` 0.302.0, `@opentelemetry/auto-instrumentations-node` 0.84.1 (which brought `@opentelemetry/instrumentation-nestjs-core` 0.73.1 and `@opentelemetry/instrumentation-express` 0.74.1) |
| Build | TypeScript 6.0.3 emitting CommonJS (`tsconfig.json` as in `knowledge/nestjs/lab-setup.md` Step 2, plus `"include": ["src"]`), `@types/node` 24.19.4 |
| Containers | Docker Engine 29.9.2 (Linux engine) on Windows 11 x64; `node:24.22.1-bookworm-slim` (sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c); `postgres:18` (sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328), PostgreSQL 18.7 |
| Docs | docs.nestjs.com `security/*`, `reliability/resilience`, `reliability/workflows`, `reliability/terminus`, `observability/overview`, `observability/opentelemetry` and the migration guide, read on 2026-12-04 from the docs repository at commit `6c3251a` (2026-12-02) |

## How to run

Everything runs in containers; nothing is installed on the host. From this folder, in Git Bash:

```bash
export MSYS_NO_PATHCONV=1
docker volume create e2-npm-cache
docker run --rm --name e2-install -v e2-npm-cache:/root/.npm -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim \
  sh -c 'npm install --ignore-scripts --no-audit --no-fund; npm ls --depth=0'      # out/npm-install.txt
bash run-lab.sh                      # smoke, build, every probe
PROBES="probe-web probe-auth" bash run-lab.sh build probes   # re-run some probes (skips the two OpenTelemetry runs)
```

`run-lab.sh` creates the network `e2-net` and the container `e2-pg`, runs the smoke probe first and stops unless it prints `200 {"msg":"hello"}`, runs the probes (each in its own `node` container), and removes the container and network on exit. Each `out/<name>.txt` starts with a `#` line (UTC time, image digests), then `## node <arguments>`, the output and `exit=<code>`. JWT secrets are generated per run with `randomBytes(32)` and never printed; cookie and token values are never printed either.

## Results

| File | What it shows |
|---|---|
| `out/probe-web.txt` | 1: without `useSecurityHeaders()`, no security headers and `X-Powered-By: Express`. 2: with it, Helmet-style headers (CSP, `Strict-Transport-Security: max-age=31536000; includeSubDomains`, `X-Frame-Options: SAMEORIGIN`, …), also on a `404`; no `X-Powered-By`; a second call after `listen()` throws `app.useSecurityHeaders() must be called before app.init() / app.listen().` 3: `{ hsts: true }` throws with a hint to `strictTransportSecurity`. 4: `enableCors()` without options answers a preflight from any origin with `Access-Control-Allow-Origin: *` and `GET,HEAD,PUT,PATCH,POST,DELETE`; with an origin list, an unlisted origin gets no `Access-Control-Allow-Origin`. 5: `enableCsrfProtection()`: a `POST` with no `Sec-Fetch-Site` and no `Origin` passes, `same-origin` passes, `cross-site` and `same-site` get `403` (with the security headers), an `Origin` that does not match `Host` gets `403`, a matching one passes, a trusted origin passes, `GET` is never checked; option errors at the call. 6: with the default `abortOnError`, calling `useSecurityHeaders()` after `listen()` ends the process with exit code 1 (so this file ends with `exit=1` on purpose) |
| `out/probe-throttle.txt` | Global `ThrottlerGuard`, `{ ttl: 2000, limit: 3 }`: requests 1 to 3 `200` with `X-RateLimit-Limit 3` and `Remaining` 2, 1, 0; requests 4 and 5 `429` `ThrottlerException: Too Many Requests` with `Retry-After: 2`; `@SkipThrottle()` route never limited and without rate-limit headers; `@Throttle({ default: { limit: 1, ttl: 2000 } })` limits after one; `200` again after 2.1 s |
| `out/probe-auth.txt` | `@nestjs/authentication` with a session provider and a JWT bearer provider: `GET /me` without credentials `401` with `errorCode: missing_credentials` and `WWW-Authenticate: Bearer realm="lab"`; `@Public()` route `200`; sign-up sets `sid=…; Max-Age=3600; Path=/; HttpOnly; SameSite=Lax` (`cookie.secure: false`, so not `__Host-sid`); `/me` with the cookie `200`; wrong password `401`; sign-in with `Sec-Fetch-Site: cross-site` `403 Cross-origin sign-in refused`; sign-in that sends the old cookie replaces the session (old cookie then `401`); `POST /auth/token` returns `accessToken`, `refreshToken`, `expiresIn`; the access token is HS256 with `iss`, `aud`, `jti`, `amr`, `sub`, `iat`, `exp` (`exp − iat` = 300 s for `ttl: '5m'`); bearer `200`, tampered token `401 invalid signature` |
| `out/probe-auth-production.txt` | `NODE_ENV=production`, no store registered: `app.init()` throws `AuthenticationStorage: no store is registered for \`sessions\` (SessionStore) and \`refreshTokens\` (RefreshTokenStore), and NODE_ENV is "production" …` |
| `out/probe-resilience.txt` | `@Timeout('100ms')` on a 500 ms handler: `504` `code: TIMEOUT`, and the handler's `@Signal()` aborted; `@Retry({ attempts: 3 })` on a handler failing twice: `200` after 3 runs; `@CircuitBreaker({ minimumCalls: 4, failureRateThreshold: 50, openDuration: '1s' })`: 4 × `500`, then `503 CIRCUIT_OPEN` with `Retry-After: 1` without running the handler; after 1.1 s one half-open trial ran, failed, and reopened the breaker; `@Fallback('flat')` after a timeout: `200` from the fallback; the event stream in order |
| `out/probe-health.txt` | Terminus 12: empty liveness check `200 ok`; `TypeOrmHealthIndicator` plus an `up()` indicator `200 ok`; a `degraded()` indicator `200` with `status: degraded`; any `down()` `503 error` even with a degraded one; `attempt().withTimeout('100ms')` on a 1 s operation `503` with `timeout of 100ms exceeded`; `attempt()` whose function throws `503` with the error's message; an indicator that throws instead of returning `500 Internal server error` |
| `out/otel-require.txt` | `node --require ./dist/otel.js` (CommonJS, every auto-instrumentation, a span printer of ours): HTTP server span named `GET` (no route), router spans, no Express spans, no `Create Nest App` or `OrdersController.findOne` spans |
| `out/otel-loader.txt` | Same plus `--experimental-loader=@opentelemetry/instrumentation/hook.mjs`: the HTTP server span is `GET /orders/:id` and Express spans appear; still no Nest spans. `node_modules/@opentelemetry/instrumentation-nestjs-core/dist/instrumentation.cjs` line 11 reads `const supportedVersions = [">=4.0.0 <12"];` |

## Not run

- `@nestjs/authorization`, `@nestjs/workflows`: documented from the docs pages only.
- `@nestjs/observe`: it reports to the hosted NestJS Observe service and needs an account and API key, so it was not installed; documented from the docs pages only.
- Encryption with `node:crypto` (`aes-256-ctr`) as on the docs page: not run; password hashing ran through `PasswordHasher` in `probe-auth`.
- Shared throttler storage (Redis), Fastify: not run.

## Downloads

All from registry.npmjs.org into the named volume `e2-npm-cache`, inside `node:24.22.1-bookworm-slim`, with `--ignore-scripts`: 313 packages in `package-lock.json`, `node_modules` 126 MB, cache volume 716 MB afterwards (shared with the other 2026-12-04 labs). The first install attempt, with `@opentelemetry/sdk-trace-base` 2.12.0 as a direct dependency, failed with `ERESOLVE` (its peer `@opentelemetry/api` `>=1.3.0 <1.10.0` against 1.10.0) and installed nothing; it was removed (`out/npm-install.txt`). Unpacked size of each direct dependency is in `out/downloads.txt`; the largest are `typescript` 6.0.3 (24.3 MB), `typeorm` 1.1.4 (21.8 MB) and `rxjs` 7.8.2 (4.5 MB). No image was pulled.

## Files

- `package.json`, `package-lock.json`, `tsconfig.json`, `run-lab.sh`
- `src/common.ts`; probes `src/probe-smoke.ts`, `probe-web.ts`, `probe-throttle.ts`, `probe-auth.ts`, `probe-resilience.ts`, `probe-health.ts`; `src/otel.ts` (SDK start) and `src/otel-app.ts`
- `out/`: `npm-install.txt`, `build.txt`, `downloads.txt`, one file per probe run
