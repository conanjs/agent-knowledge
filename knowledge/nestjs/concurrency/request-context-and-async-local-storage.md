---
schema: knowledge-doc/v1
type: concept
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/core, @nestjs/platform-express, @nestjs/platform-fastify)", "Node.js 24.22.1 (AsyncLocalStorage from node:async_hooks)", "nestjs-cls 7.1.0", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, async-local-storage, request-context, nestjs-cls, correlation-id, multi-tenancy, request-scope]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Request context in NestJS with AsyncLocalStorage

## Summary
**TL;DR:** `AsyncLocalStorage` (ALS) from `node:async_hooks` keeps a store that follows one chain of asynchronous calls, like thread-local storage in other languages ✅[^node-als][^docs-als]. Wrapping `next()` in `als.run(store, …)` inside middleware made the store visible in every later stage of the request (guard, interceptor before and after, pipe, handler, service, a `setTimeout` callback, a synchronous event listener and the exception filter), on Express and Fastify ✅[^lab]. It kept singletons singletons: 30.2 µs of server CPU per request against 57.6 µs for request scope in the same lab ✅[^lab].
**Use this when:** code deep in services needs the request id, user, tenant or an open transaction, and you do not want to pass it through every call or make the chain request-scoped.
**Not this doc:** request scope itself → `nestjs/fundamentals/injection-scopes.md`; carrying a transaction in ALS → `nestjs/concurrency/transactions-and-unit-of-work.md`.

## Problem
Per-request data cannot live in a singleton's fields: under 200 concurrent requests, a user id kept in a field was wrong in 195 answers (`nestjs/concurrency/concurrency-model.md`). The two classic workarounds both cost something. Passing the value as an argument through every layer clutters every signature. Request scope makes every class above the scoped provider request-scoped and more than doubled the server CPU per request in the lab.

## Mental model
**Analogy:** a hospital wristband. The patient gets a band at the entrance (middleware), and every department that sees the patient later reads it without asking the receptionist. Two patients in the waiting room at the same time each wear their own band, even though the same staff (singletons) treat both.

**Artifact:**
```ts
import { AsyncLocalStorage } from 'node:async_hooks';
import type { IncomingMessage, ServerResponse } from 'node:http';
export const als = new AsyncLocalStorage<{ requestId: string }>();

// module-bound middleware: the store wraps the rest of the request
consumer.apply((req: IncomingMessage, _res: ServerResponse, next: () => void) =>
          als.run({ requestId: String(req.headers['x-request-id']) }, () => next()))
        .forRoutes('{*path}');   // braces: also matches '/'

// anywhere later in the same request, in a singleton
const id = als.getStore()?.requestId;
```

## How it works
Three actors keep the context:
- **Middleware** — its job: create the store, via `als.run(store, () => next())`.
- **Node.js** — its job: carry the store to every asynchronous operation created inside that callback, via its async context tracking.
- **Your code** — its job: read or update the store, via `als.getStore()`.

1. **`run()` defines the context.** `run(store, callback)` runs the callback synchronously; the store is accessible to every asynchronous operation created within it and not outside ✅[^node-als]. `getStore()` outside any context returns `undefined` ✅[^node-als].
2. **Middleware is the place to start it for HTTP.** Middleware is the first thing a request hits, so wrapping `next` there makes the store available in all later enhancers and the rest of the system ✅[^docs-als]. Nest has no built-in ALS abstraction; the docs show this hand-written version and point to `nestjs-cls` and `@nestjs/observe` for ready-made ones ✅[^docs-als].
3. **The store follows awaits, timers and synchronous emitters.** Promises, `setTimeout` callbacks and `EventEmitter` listeners called synchronously by `emit()` ran with the request's store when `emit()` was called inside the request ✅[^lab]; `EventEmitter` calls listeners synchronously, in registration order, in the async context of the `emit()` call, not of the `on()` call ✅[^node-events][^node-als].
4. **`nestjs-cls`.** The third-party `ClsModule` sets up the store for HTTP and other transports, exposes `ClsService` (`get`, `set`, `getId()` for a generated request id) and supports typed stores; in tests, wrap a call in `cls.runWith(store, …)` ✅[^docs-als]. It also offers proxy providers to replace request-scoped providers where request scope is unsupported, such as passport strategies, cron jobs, WebSocket gateways and queue consumers ✅[^cls-docs].
5. **`@nestjs/observe`.** The official observability SDK already keeps an ALS store for every request, job and message it instruments; `TracerService.setAttribute()` and `getAttribute()` read and write it, and both throw outside a traced context ✅[^docs-als].

## Worked example
A module-bound middleware wrapped `next()` in `als.run({ requestId })`; each stage recorded `als.getStore()?.requestId` ✅[^lab]:

| Stage | Express, `x-request-id: req-1` | Fastify, `x-request-id: req-1` |
|---|---|---|
| guard | `req-1` | `req-1` |
| interceptor, before `next.handle()` | `req-1` | `req-1` |
| pipe | `req-1` | `req-1` |
| handler | `req-1` | `req-1` |
| service, after an `await` | `req-1` | `req-1` |
| `setTimeout` callback (5 ms) | `req-1` | `req-1` |
| listener called by `emitter.emit()` during the request | `req-1` | `req-1` |
| interceptor, `tap()` after the handler | `req-1` | `req-1` |
| exception filter (handler threw), request `req-2` | `req-2` | `req-2` |

Cost, measured as server CPU per request over a chain of three providers (method in `nestjs/fundamentals/injection-scopes.md`): singletons 25.4 µs, singletons reading the ALS store 30.2 µs, request-scoped 57.6 µs ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Code outside a request: cron job, queue consumer, startup | `getStore()` is `undefined` ✅[^node-als] | No `run()` wrapped it; start a context there yourself (`als.run` or `cls.run`) |
| Middleware bound to some routes only | Routes it does not match have no store | The store exists only inside the wrapped `next()` ✅[^node-als] |
| Middleware bound with `forRoutes('*path')`, as in the NestJS recipe | On Express, `GET /` has no store; on Fastify it has one ✅[^review-rerun] | A wildcard without braces needs at least one character after the slash; `'{*path}'` makes it optional and covered `/` on both adapters ✅[^review-rerun][^docs-middleware] |
| A listener registered during a request but fired by an `emit()` outside it (a socket `close`, a shared emitter driven by a timer) | `getStore()` is `undefined` ✅[^review-rerun] | Listeners run in the context of the `emit()` call; wrap the listener in `AsyncResource.bind()` to keep the request's store ✅[^node-als][^review-rerun] |
| Work handed to a queue job or to another process | No store there | Only operations created inside the `run()` callback inherit the store ✅[^node-als]; a job runs later, in a worker's own callback |
| Many values in one store | Hard to trace who sets what | The docs warn ALS obscures code flow and against "God objects" ✅[^docs-als] |
| `@nestjs/observe` `getAttribute()` outside a traced context | Throws ✅[^docs-als] | No store to read ✅[^docs-als] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Pass values as arguments | Explicit and testable | Signatures grow through every layer |
| Hand-written ALS module | No dependency; 1.19× server CPU against singletons in the lab ✅[^lab] | You write the setup for each transport; implicit flow ✅[^docs-als] |
| `nestjs-cls` | Transports, typed store, request id, proxy providers, plugins such as transactions ✅[^cls-docs] | A third-party package ✅[^docs-als] |
| `Scope.REQUEST` with `REQUEST` | Built in | Bubbles up; 2.27× server CPU in the lab ✅[^lab] |

## Takeaways
- Use `AsyncLocalStorage` (or `nestjs-cls`) for request id, user and tenant; keep the store small and typed. [rule-candidate]
- Start the context in module-bound middleware bound with `forRoutes('{*path}')`, which also matches `/`, and start one explicitly in cron jobs and queue consumers.
- Read context at the edges (logging, data access), and pass business inputs as explicit arguments.

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64) where every behaviour marked with this note ran on 2026-12-01; probe `probe-request-context` on Express and Fastify. [^lab]
- Local review re-run, 2026-12-02, on a shared Windows 11 x64 host (Docker linux/amd64, Intel i7-10750H), in `node:24.22.1-bookworm-slim` (digest `sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`) with Node.js 24.22.1, NestJS 12.6.3 (Express 5.3.0 and Fastify 5.12.8 adapters) and TypeScript 6.0.3 under the lab's `tsconfig.json` (`strict: true`). A controller with `GET /` and `GET /a/b` behind a functional ALS middleware, in three sessions: `forRoutes('*path')` gave no store for `GET /` on Express and a store on Fastify; `forRoutes('{*path}')` gave a store for both paths on both adapters. This doc's artifact compiled with its parameter types and failed without them (`TS7006: Parameter 'req' implicitly has an 'any' type`, also `_res` and `next`); run on both adapters, its middleware received a `node:http` `IncomingMessage` and `ServerResponse`. A plain Node.js script: a listener registered inside `als.run()` read `req-1` when `emit()` ran inside `run()`, `undefined` when `emit()` ran later from a timer outside it, and `req-1` again when wrapped in `AsyncResource.bind()`. A plain Node.js HTTP server whose handler registered a `close` listener on the request's socket inside `als.run()`, then answered with `Connection: close`: the listener read `undefined` when the socket closed, and `req-1` when wrapped in `AsyncResource.bind()`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^review-rerun]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage) — NestJS, living. Rank 1. Backs: ALS as thread-local storage, middleware as the starting point, no built-in abstraction, `nestjs-cls` and `@nestjs/observe`, `runWith` in tests, the "God object" warning; its middleware example binds `forRoutes('*path')`. [^docs-als]
- [Middleware](https://docs.nestjs.com/middleware) — NestJS, living. Rank 1. Backs: named wildcards; `abcd/*splat` does not match `abcd/`, and braces (`abcd/{*splat}`) make the wildcard optional. [^docs-middleware]
- [Asynchronous context tracking (Node.js v24)](https://nodejs.org/docs/latest-v24.x/api/async_context.html) — Node.js project, living. Rank 1. Backs: `run()`, store visibility, `getStore()` returning `undefined` outside a context, listeners possibly running in another context than the one active at `on()`, `AsyncResource.bind()` for listeners. [^node-als]
- [Events (Node.js v24)](https://nodejs.org/docs/latest-v24.x/api/events.html) — Node.js project, living. Rank 1. Backs: listeners called synchronously in registration order; listeners on ordinary emitters run in the same async context as the `emit()`. [^node-events]
- [NestJS CLS](https://papooch.github.io/nestjs-cls/) — Ondřej Švanda (nestjs-cls author), living. Rank 1. Backs: proxy providers and where request scope is unsupported. [^cls-docs]

## Related
- `nestjs/fundamentals/injection-scopes.md` — the request-scope alternative and the CPU measurement method.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — a transaction carried in ALS.
- `nestjs/concurrency/concurrency-model.md` — why fields cannot hold per-request data.
- `operations/structured-logging.md` — putting the request id in every log line.
