---
schema: knowledge-doc/v1
type: reference
topic: nestjs/security-and-observability
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/resilience 0.0.3, @nestjs/terminus 12.2.0 (run)", "@opentelemetry/sdk-node 0.302.0, @opentelemetry/auto-instrumentations-node 0.84.1 with instrumentation-nestjs-core 0.73.1 (run)", "@nestjs/workflows, @nestjs/observe (docs only)", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/security-and-observability/security-reliability-observability-deep-dive.md]
tags: [nestjs, resilience, circuit-breaker, retry, timeout, terminus, health-checks, workflows, opentelemetry, observe, tracing]
ranked-sources: true
---

# NestJS resilience, health checks and tracing: a lookup

## Summary
**TL;DR:** The options, defaults and HTTP answers of `@nestjs/resilience` decorators, the states of a Terminus 12 health check, what `@nestjs/workflows` keeps, and what each tracing route records on NestJS 12 ✅[^docs-resilience][^docs-terminus][^docs-workflows][^docs-otel]. The resilience, Terminus and OpenTelemetry rows were run on 2026-12-04 ✅[^lab].
**Use this when:** you set a timeout, retry or breaker on a route, write a health indicator, or choose between NestJS Observe and OpenTelemetry.
**Not this doc:** locks, idempotency keys and the outbox → `nestjs/concurrency/choosing-a-concurrency-guard.md`.

## Scope
`@nestjs/resilience` 0.0.3, `@nestjs/terminus` 12.2.0, OpenTelemetry Node.js SDK 0.302.0 with auto-instrumentations 0.84.1, all on NestJS 12.6.3 with Express and a CommonJS build; `@nestjs/workflows` and `@nestjs/observe` from their docs pages. A **circuit breaker** stops calling a failing dependency for a while after too many failures; a **bulkhead** caps concurrent calls; **APM** is application performance monitoring.

## Catalog
### `@nestjs/resilience` decorators
| Decorator | Defaults | Lab |
|---|---|---|
| `@Timeout(duration)` | per attempt; else preset, class, `defaults.timeout` ✅[^docs-resilience] | `@Timeout('100ms')` on a 500 ms handler: `504 {"statusCode":504,"error":"Gateway Timeout","message":"The operation timed out","code":"TIMEOUT"}`, the `@Signal()` aborted ✅[^lab] (corrected on 2026-12-04 to the full body in `out/probe-resilience.txt`; it read `{"code":"TIMEOUT","message":"The operation timed out"}`) |
| `@Retry(options)` | `attempts` 3 including the first; backoff `delay` 200 ms, `factor` 2, `maxDelay` 30 s, `jitter` full; client errors not retried ✅[^docs-resilience] | fails twice, `200` on run 3 ✅[^lab] |
| `@CircuitBreaker(options)` | `failureRateThreshold` 50 %, `minimumCalls` 10, window of the last 20 calls, `openDuration` 30 s, `halfOpenMaxCalls` 1 ✅[^docs-resilience] | `minimumCalls: 4`: 4 × `500`, then `503 CIRCUIT_OPEN`, `Retry-After: 1`, handler not run; one half-open trial after `openDuration` ✅[^lab] |
| `@Bulkhead(options)` | `maxConcurrent` 10, `maxQueue` 0 ✅[^docs-resilience] | — |
| `@Fallback(method)` | handles every error except client errors ✅[^docs-resilience] | fallback body `200` after a timeout ✅[^lab] |
| `@Resilience(preset)` | applies a named preset stage by stage; a handler decorator wins for its own stage ✅[^docs-resilience] | — |

| Error | HTTP ✅[^docs-resilience] |
|---|---|
| `ResilienceTimeoutError` | `504` |
| `CircuitOpenError`, `OutboundRateLimitError` | `503` with `Retry-After` |
| `BulkheadFullError` | `503` |

Events go to `ResilienceEvents.events$` and the diagnostics channel `nestjs:resilience:<type>` ✅[^docs-resilience]; the lab saw `timeout, retry, retry, circuit-open, circuit-rejected ×2, circuit-half-open, circuit-open, timeout, fallback` ✅[^lab].

### Terminus 12 health check results
| Indicators return | HTTP | `status` |
|---|---|---|
| none (liveness) | `200` | `ok` ✅[^lab] |
| all `up` | `200` | `ok` ✅[^docs-terminus][^lab] |
| some `degraded`, none `down` | `200` | `degraded` ✅[^docs-terminus][^lab] |
| any `down` | `503` | `error` ✅[^docs-terminus][^lab] |
| `attempt()` past `withTimeout()` | `503`, `timeout of <n>ms exceeded` ✅[^docs-terminus][^lab] | `error` |
| an indicator throws instead of returning | `500` ✅[^docs-terminus][^lab] | — |

| v12 change | Before | Now ✅[^docs-migration] |
|---|---|---|
| Custom indicators | extend `HealthIndicator`, throw `HealthCheckError` | inject `HealthIndicatorService`; return `check(key).up()`, `.down()`, or `.attempt(fn)` |
| Built-in indicator timeout | `pingCheck('db', { timeout })` (deprecated) | `.withTimeout(1500)` |
| HTTP indicator | `HttpHealthIndicator` (deprecated) | `FetchHealthIndicator` ✅[^docs-terminus] |

With shutdown hooks enabled, a termination signal switches the health check to `shutting_down` with `503`; `gracefulShutdownTimeoutMs` (milliseconds, default `0`) then delays the shutdown, on `SIGTERM` only, while other signals such as `SIGINT` shut down at once ✅[^docs-terminus]. (Corrected on 2026-12-04: this read "`gracefulShutdownTimeoutMs` (default `0`) reports `shutting_down` with `503` and delays shutdown on `SIGTERM` only", which could be read as `shutting_down` needing the option and `SIGTERM`; the Health checks page applies only the delay to `SIGTERM`, and needs shutdown hooks for both.)

### `@nestjs/workflows` (docs only)
| Item | Value ✅[^docs-workflows] |
|---|---|
| Model | one `async` method; each side effect in a journaled step |
| After a restart | the method reruns from the top; finished steps return recorded results |
| Waits | signals and timers park the instance in your database; any process picks it up |
| Starting with a business write | pass the transaction to `start()` so both commit together |
| Fits | multi-step processes that wait hours or days and must undo completed steps; BullMQ for single jobs, CQRS sagas when losing in-flight state is acceptable |

### Tracing on NestJS 12
| Route | Nest-level spans | HTTP server span (CommonJS) |
|---|---|---|
| `@nestjs/observe` (hosted service, API key) | every controller, provider, guard, interceptor and pipe method, through `instrument` ✅[^docs-observe] | — (not run) |
| OpenTelemetry, `--require` the SDK | none: `instrumentation-nestjs-core` supports `>=4.0.0 <12` ✅[^docs-otel][^lab] | `GET`, no route, no Express spans ✅[^lab] |
| OpenTelemetry, `--require` plus `--experimental-loader=@opentelemetry/instrumentation/hook.mjs` | none ✅[^lab] | `GET /orders/:id`, Express spans ✅[^docs-otel][^lab] |

## Lookup notes
- Cancellation is cooperative: a timed-out attempt's signal aborts, but code that ignores it keeps running ✅[^docs-resilience].
- Keep liveness free of dependency checks: a restart does not repair a database that is down ✅[^docs-terminus].
- Observe does not ingest OTLP; from `@nestjs/observe` 0.3.23, with its `openTelemetry` option on, it can export its own spans over OTLP/HTTP beside reporting to its service ✅[^docs-otel]. (Corrected on 2026-12-04: the version and the option were missing.)
- Call `sdk.shutdown()` after Nest has shut down to flush the last span batch ✅[^docs-otel].

## Takeaways
- Pass `@Signal()` to every outbound call under `@Timeout()`. [rule-candidate]
- Return `up()`, `down()` or `degraded()` from indicators; never throw. [rule-candidate]
- On NestJS 12, expect OpenTelemetry to show HTTP and database spans only, and add the loader flag even for CommonJS builds.

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/security-observability-2026-12-04/`](../../../research/nestjs/security-observability-2026-12-04/README.md) — the lab of 2026-12-04; raw outputs `out/probe-resilience.txt`, `out/probe-health.txt`, `out/otel-require.txt`, `out/otel-loader.txt`; `supportedVersions = [">=4.0.0 <12"]` read in `@opentelemetry/instrumentation-nestjs-core` 0.73.1 `dist/instrumentation.cjs`. [^lab]
- [Resilience](https://docs.nestjs.com/reliability/resilience) — NestJS, living. Rank 1. Backs: decorators, defaults, errors, events, cooperative cancellation. [^docs-resilience]
- [Health checks](https://docs.nestjs.com/reliability/terminus) — NestJS, living. Rank 1. Backs: states, `withTimeout()`, throwing indicators, graceful shutdown, liveness advice, `FetchHealthIndicator`. [^docs-terminus]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: the Terminus v12 changes. [^docs-migration]
- [Durable workflows](https://docs.nestjs.com/reliability/workflows) — NestJS, living. Rank 1. Backs: the workflows rows. [^docs-workflows]
- [Observability overview](https://docs.nestjs.com/observability/overview) — NestJS, living. Rank 1. Backs: NestJS Observe. [^docs-observe]
- [OpenTelemetry](https://docs.nestjs.com/observability/opentelemetry) — NestJS, living. Rank 1. Backs: Nest instrumentation support, loader flag, OTLP export, shutdown. [^docs-otel]
- `nestjs/security-and-observability/security-reliability-observability-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/security-and-observability/security-reliability-observability-deep-dive.md`
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — locks, idempotency, outbox.
- `nestjs/fundamentals/lifecycle-events.md` — shutdown hooks.
