---
schema: knowledge-doc/v1
type: reference
topic: nestjs
status: verified
applies-to: ["NestJS 12.6.3 (with @nestjs/platform-express and @nestjs/platform-fastify)", "TypeORM 1.1.3 with pg 8.23.1 on PostgreSQL 17.12", "class-validator 0.15.1, class-transformer 0.5.1", "@nestjs/schedule 12.0.4", "nestjs-cls 7.1.0 with @nestjs-cls/transactional 4.0.4", "async-mutex 0.5.0", "@nestjs/locks 0.0.6 (two instances in containers, 2026-12-03)", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-03
last-updated: 2026-12-16
tags: [nestjs, best-practices, catalog, concurrency, validation, dependency-injection, lifecycle, transactions]
ranked-sources: true
---

# NestJS best practices

## Summary
**TL;DR:** Twenty-four practices for writing NestJS 12 services, each with the situation it applies to, what to do, when it matters, and the evidence: a lab run of this knowledge base or an official source, through the doc that explains it ✅[^lab]. Most of them come down to three rules: let the container and the module boundaries carry structure, keep per-request state out of singletons, and let the database decide anything that concurrent requests or replicas could disagree on.
**Use this when:** you write or review NestJS code, or need one line to justify a review comment.
**Not this doc:** the explanations behind each practice → the doc in its Evidence column; general JavaScript and Node.js practices → `javascript/best-practices/`.

## Scope
Practices `NB-1` to `NB-24`, grouped by area. **Applies:** `always` (no reason to do otherwise), `replicas` (matters once more than one process runs the code), `concurrent writes` (matters when two requests can write the same data), `upgrade` (matters when moving to v12). Every practice is backed by a doc under `knowledge/nestjs/`; paths below are relative to that folder.

## Catalog
### Modules and dependency injection

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| NB-1 | A provider is needed in another module | Export it from its module and import that module; read `UnknownDependenciesException` first as a missing export or import, then check for an interface or `import type` parameter, a circular file import or self-injection ✅[^docs-errors], and on v12 a subclass constructor that dropped `@Optional()` ✅[^migration] | always | The exact error for a non-exported provider ✅[^lab]; `fundamentals/modules-and-dependency-injection.md` |
| NB-2 | Two providers with one token | Never register a token twice in one module | always | The later registration won with no warning ✅[^lab]; `fundamentals/modules-and-dependency-injection.md` |
| NB-3 | Two classes need each other | Extract the shared part into a third provider; `forwardRef()` on both sides only as a last resort | always | Cycle errors and the `forwardRef` variant ✅[^lab]; construction order indeterminate ✅[^docs-circular]; `fundamentals/modules-and-dependency-injection.md` |
| NB-4 | Grouping imports with `index.ts` files | Avoid barrel files for module and provider classes, above all for imports within the barrel's own folder | always | Barrel files can create cycles ✅[^docs-circular]; a business area's public files declared with and without an `index.ts`, run side by side: `project-structure/service-with-business-area-modules.md` §5 |
| NB-5 | Choosing a provider's lifetime | Keep providers singleton; use `Scope.REQUEST` only for state that must be per request, after listing every class above it | always | Scope bubbled through 3 unscoped classes; 2.27× server CPU per request ✅[^lab]; `fundamentals/injection-scopes.md` |

### Request pipeline and validation

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| NB-6 | Authentication or authorization | Use guards, registered app-wide with `APP_GUARD`; not middleware | always | Middleware runs before a handler is selected ✅[^docs-lifecycle-req]; `request-pipeline/request-lifecycle.md` |
| NB-7 | App-wide guards, pipes, interceptors, filters | Register each kind one way only (`APP_*` or `useGlobal*()`) | always | Singleton `APP_*` providers ran before `useGlobal*()`, and the later global filter won ✅[^lab]; a request-scoped or transient `APP_*` provider goes into a per-request list appended after the `useGlobal*()` ones ✅[^src-scanner][^src-guards], and a scoped `APP_FILTER` never sees errors thrown outside controllers, such as in middleware ✅[^src-filters]; `request-pipeline/request-lifecycle.md` |
| NB-8 | Logging request outcomes | Log in an interceptor with `catchError` too, or in a filter | always | `tap()` after the handler did not run on errors ✅[^lab]; `request-pipeline/request-lifecycle.md` |
| NB-9 | Global exception filters | Answer through `HttpAdapterHost.httpAdapter.reply()` | always | A Fastify-style filter failed on a middleware error (`res.code is not a function`) ✅[^lab]; `request-pipeline/request-lifecycle.md` |
| NB-10 | Request bodies, queries, params | One global validation pipe; `ValidationPipe({ whitelist: true, transform: true })` at least | always | Without it the handler got `isAdmin: true` and wrong types ✅[^lab]; `request-pipeline/validation-and-errors.md` |
| NB-11 | Typing a body or query | Use a class (or a schema), never an interface | always | `ValidationPipe` skips `Object`-typed arguments ✅[^src-pipe] |
| NB-12 | Numeric DTO fields from a query string | Add `enableImplicitConversion` or `@Type(() => Number)` | always | `page=2` stayed a string under `transform: true` ✅[^lab]; `request-pipeline/validation-and-errors.md` |
| NB-13 | Errors clients branch on | Give them a stable `errorCode`; keep internal messages in logs | always | `errorCode` serialized; a plain `Error` became a generic `500` ✅[^lab]; `request-pipeline/validation-and-errors.md` |

### Lifecycle

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| NB-14 | A service under a process manager or container platform | Call `app.enableShutdownHooks()` once, in `main.ts`, not in every test application | always | Without it, `SIGTERM` runs no shutdown hook ✅[^docs-lifecycle]; on Windows `SIGTERM` never runs them and Ctrl+C (`SIGINT`) does ✅[^docs-lifecycle][^native]; the listeners are why it is off by default, and 11 applications with it in one process made Node.js warn about too many listeners ✅[^docs-lifecycle][^native]; `fundamentals/lifecycle-events.md` |
| NB-15 | One provider must start before another | Make it a constructor dependency | always | Same-level hooks ran in parallel; levels follow dependencies ✅[^lab]; `fundamentals/lifecycle-events.md` |
| NB-16 | Setup in a request-scoped provider | Do not put it in `onModuleInit()` | always | 3 instances, 0 `onModuleInit` calls ✅[^lab]; `fundamentals/injection-scopes.md` |

### Concurrency and data

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| NB-17 | Per-request data (user, tenant, request id, transaction) | Never in a singleton's fields; pass it, or use `AsyncLocalStorage` / `nestjs-cls` | always | 195 of 200 wrong answers from a field ✅[^lab]; `concurrency/concurrency-model.md`, `concurrency/request-context-and-async-local-storage.md` |
| NB-18 | Read, `await`, write of shared state | Make the write one atomic statement or a conditional update in the database | concurrent writes | 1 of 100 increments survived; atomic `UPDATE` 200 of 200 across processes ✅[^lab]; `concurrency/concurrency-model.md`, `concurrency/choosing-a-concurrency-guard.md` |
| NB-19 | A mutex or in-memory cache for correctness | Do not rely on it once more than one process runs | replicas | Two processes with their own mutex: about half the increments lost (101 of 200 survived in the lab run ✅[^lab]; the count varies from run to run, as the review re-runs in `concurrency/concurrency-model.md` record); `concurrency/choosing-a-concurrency-guard.md`, `concurrency/concurrency-model.md` |
| NB-20 | "Must be unique" | A unique constraint, with `23505` mapped to `409` | concurrent writes | 1 of 20 concurrent inserts succeeded ✅[^lab]; `concurrency/choosing-a-concurrency-guard.md` |
| NB-21 | Check-then-write across rows or tables | Advisory-lock the keys first, sorted by lock identifier, then check and write, in one transaction at READ COMMITTED, with `SET LOCAL lock_timeout` | concurrent writes | 0 of 20 duplicate rounds against 20 of 20 without it or with the lock in autocommit ✅[^lab]; `concurrency/synchronization-deep-dive.md` |
| NB-22 | Optimistic locking with TypeORM | Put the version in the `UPDATE`'s `WHERE` and check the affected rows; `@VersionColumn` with `save()` is not a check | concurrent writes | A stale `save()` overwrote a newer row ✅[^lab]; `concurrency/choosing-a-concurrency-guard.md` |
| NB-23 | Sharing a transaction between services | Every query through the transaction's manager; rethrow after rollback; release query runners; prefer an ALS-based transaction host to a field-based unit of work | always | Field-based unit of work misrouted writes with parallel or nested calls ✅[^lab]; `concurrency/transactions-and-unit-of-work.md` |
| NB-24 | Scheduled jobs | Assume they run on every replica; claim each tick, or use `@OnOneInstance({ key })` from `@nestjs/locks` with a lock store all replicas share; add `waitForCompletion` to long jobs | replicas | 2 runs per second on 2 replicas; 1 per second with a claimed tick; overlap of 3 without `waitForCompletion` ✅[^lab]; `concurrency/replicas-and-scheduled-jobs.md`. With no store registered, `@nestjs/locks` uses an in-memory store that excludes callers in one process only, and with `NODE_ENV=production` the application does not start unless `allowInMemoryStorage: true` is set ✅[^docs-locks]; on two instances, `@OnOneInstance()` ran a once-a-second job twice per tick with that default and once per tick with the docs' PostgreSQL or Redis store, which also moved the job to the other instance when the owner was killed ✅[^reliability-lab] |

## Lookup notes
- Upgrading to NestJS 12 is its own checklist (Node.js floors, ESM-only packages, hook order, `@Optional()`): `versions-and-migration.md`.
- Lab results hold for the versions in `applies-to`. The original probe sources behind these practices are not published; the probes rebuilt by the review of 2026-12-02, with their outputs, are in `research/nestjs/review-lab-2026-12-02/`. After upgrading NestJS, TypeORM or Node.js, re-run them, or repeat the run that the doc in a practice's Evidence column describes (`lab-setup.md` lists the probes).

## Takeaways
- Review new NestJS code against `NB-10`, `NB-17`, `NB-18` and `NB-21` first: in their lab scenarios, a handler accepted unvalidated input (`NB-10`), requests read each other's data (`NB-17`), updates were lost (`NB-18`) and duplicates were written (`NB-21`).

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; each row names the doc that holds the run. [^lab]
- `research/nestjs/review-lab-2026-12-02/` — native re-run on 2026-12-02, Windows 11 x64 native, Node 24.22.1, NestJS 12.6.3: an application with `enableShutdownHooks()` ended by `subprocess.kill('SIGTERM')` ran no hook; Ctrl+C sent to its console ran `onModuleDestroy`, `beforeApplicationShutdown(SIGINT)` and `onApplicationShutdown(SIGINT)`; 12 application contexts with `enableShutdownHooks()` in one process gave a `MaxListenersExceededWarning` for each of the 11 default signals after the 11th. Details in `fundamentals/lifecycle-events.md`. [^native]
- `research/nestjs/reliability-lab-2026-12-03/` — lab run on 2026-12-03, Docker linux/amd64 on a Windows 11 x64 host: two containers of one NestJS 12.6.3 application (`node:24.22.1-bookworm-slim`) with `@nestjs/schedule` 12.0.4 and `@nestjs/locks` 0.0.6, against `postgres:18.3` and `redis:8.12.0`; an `@OnOneInstance()` job every second, counted per tick with the default store and with the docs' `TypeOrmLockStore` and `RedisLockStore`, then with the owner killed (`SIGKILL`) and restarted. Details and image digests in `concurrency/replicas-and-scheduled-jobs.md`. [^reliability-lab]
- [Circular dependency](https://docs.nestjs.com/fundamentals/circular-dependency) — NestJS, living. Rank 1. Backs: indeterminate order with `forwardRef`, barrel files. [^docs-circular]
- [Common errors](https://docs.nestjs.com/faq/common-errors) — NestJS, living. Rank 1. Backs: causes of the "can't resolve dependencies" error (missing export or import, interface or `import type` parameter, circular file import, self-injection). [^docs-errors]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: v12 `UnknownDependenciesException` for a redeclared constructor without `@Optional()`. [^migration]
- [Distributed locks](https://docs.nestjs.com/reliability/locks) — NestJS, living. Rank 1. Backs: `@OnOneInstance()` falls back to an in-memory store that excludes callers in one process only; startup fails under `NODE_ENV=production` without a store unless `allowInMemoryStorage` is set. [^docs-locks]
- [Request lifecycle](https://docs.nestjs.com/faq/request-lifecycle) — NestJS, living. Rank 1. Backs: middleware runs before a handler is selected. [^docs-lifecycle-req]
- [Lifecycle Events](https://docs.nestjs.com/fundamentals/lifecycle-events) — NestJS, living. Rank 1. Backs: shutdown hooks need `enableShutdownHooks()` for signals. [^docs-lifecycle]
- [validation.pipe.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/pipes/validation.pipe.ts) — NestJS, 2026. Rank 1. Backs: `Object`-typed arguments are not validated. [^src-pipe]
- [scanner.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/scanner.ts) — NestJS, 2026. Rank 1. Backs: request-scoped and transient `APP_*` providers go to the per-request global lists (`applyApplicationProviders()`). [^src-scanner]
- [guards-context-creator.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/guards/guards-context-creator.ts) — NestJS, 2026. Rank 1. Backs: scoped global guards appended after the static global list (`globalGuards.concat(scopedGuards)`). [^src-guards]
- [router-exception-filters.ts (v12.6.3)](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/router/router-exception-filters.ts) — NestJS, 2026. Rank 1. Backs: scoped global filters left out outside controllers, such as in middleware. [^src-filters]

## Related
- `nestjs/learning-path.md` — where each practice's topic sits in the official docs.
- `nestjs/project-structure/service-with-business-area-modules.md` — how the source tree of a service with several business areas is organised, and what keeps its boundaries.
- `javascript/best-practices/` — language and runtime practices.
- `nestjs/concurrency/synchronization-deep-dive.md` — the end-to-end reasoning behind NB-17 to NB-24.
