---
schema: knowledge-doc/v1
type: concept
topic: nestjs/concurrency
status: verified
applies-to: ["NestJS 12.6.3 with @nestjs/typeorm 12.0.3", "@nestjs/schedule 12.0.4", "TypeORM 1.1.3 with pg 8.23.1 on PostgreSQL 17.12", "nestjs-cls 7.1.0, @nestjs-cls/transactional 4.0.4, @nestjs-cls/transactional-adapter-typeorm 2.0.4", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-01 (docs repo commit ec4a9e1)"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [nestjs, typeorm, transactions, unit-of-work, query-runner, nestjs-cls, propagation, savepoint, connection-pool]
derived-from: [nestjs/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Transactions and the unit of work in NestJS with TypeORM

## Summary
**TL;DR:** A TypeORM transaction is one database connection held by one `QueryRunner`; every query of the transaction must go through the entity manager that belongs to it ✅[^typeorm-tx]. The hard part in NestJS is getting that manager to the repositories without passing it everywhere. A request-scoped unit of work that keeps the open transaction in an instance field works for one transaction per request, but two `withTransaction` calls in one request (in parallel or nested) overwrote the field and sent writes to the wrong transaction or to autocommit ✅[^lab]. Keeping the transaction in `AsyncLocalStorage` with `@nestjs-cls/transactional` gave each call its own transaction, joined nested calls by default, and kept every service a singleton ✅[^lab][^cls-tx].
**Use this when:** you choose how services share a transaction, review a unit-of-work class, see data saved that should have been rolled back, or see requests hang waiting for a database connection.
**Not this doc:** how to stop two transactions from conflicting (locks, constraints) → `nestjs/concurrency/choosing-a-concurrency-guard.md`; ALS itself → `nestjs/concurrency/request-context-and-async-local-storage.md`.

## Problem
Services call repositories, which call other repositories; a business operation that writes three tables must commit or roll back as one. Three designs are common, and each has failure modes that show up only in some call shapes:
- Passing the `EntityManager` of the transaction to every method: correct, but every signature carries it.
- A request-scoped unit of work that stores "the current transaction" in a field that repositories read.
- A transaction kept in `AsyncLocalStorage` (ALS) by a library such as `@nestjs-cls/transactional`.

On top of that, the error handling in the transaction code decides whether the caller learns that the work was rolled back, and a `QueryRunner` that is never released keeps its connection out of the pool.

## Mental model
**Analogy:** a shopping cart at a checkout. A transaction is one cart: everything in it is paid for together or put back together. The entity manager of the transaction is the handle of that cart. A unit of work that keeps "the current cart" on a hook by the door works while one shopper uses one cart at a time; if the same shopper fills two carts at once, they keep grabbing whichever cart is on the hook. ALS is a cart tied to the shopper's own hand: each errand that starts a cart carries its own.

**Artifact:** the field-based unit of work and the ALS-based one, side by side:
```ts
@Injectable({ scope: Scope.REQUEST })
class UnitOfWork {
  constructor(private readonly ds: DataSource) {}
  private manager?: EntityManager;                          // one field per request
  getManager() { return this.manager ?? this.ds.manager; }  // falls back to autocommit
  async withTransaction<T>(work: () => Promise<T>) { /* start; this.manager = qr.manager; … finally: this.manager = undefined */ }
}

@Injectable()                                               // singleton
class DocRepository {
  constructor(private readonly txHost: TransactionHost<TransactionalAdapterTypeOrm>) {}
  insert(ref: string) { return this.txHost.tx.insert(Doc, { ref }); }  // the transaction of this async chain
}
```

## How it works
1. **A transaction is a connection.** `dataSource.transaction(async (manager) => …)` and `queryRunner.startTransaction()` both take one connection from the pool; only queries sent through that transaction's entity manager are part of the transaction, and TypeORM's docs make using the provided manager the most important rule ✅[^typeorm-tx]. A `QueryRunner` you create must be released, or its connection stays out of the pool ✅[^docs-typeorm].
2. **Callback form.** `dataSource.transaction(callback)` commits when the callback resolves and rolls back when it throws, and the caller receives the error ✅[^lab].
3. **`QueryRunner` form.** The NestJS docs recommend `QueryRunner` for full control; their sample rolls back in `catch` without rethrowing ✅[^docs-typeorm], so its caller receives a resolved promise even though nothing was saved ✅[^lab].
4. **Nesting with TypeORM alone.** Calling `dataSource.transaction()` inside another transaction opens a second, independent transaction on another connection; calling `manager.transaction()` on the outer transaction's manager reuses the same connection with a `SAVEPOINT` ✅[^lab].
5. **One connection runs one query at a time.** Two queries started with `Promise.all` on one transaction's manager ran on the same backend process, one after the other: two 200 ms queries took 423 ms ✅[^lab].
6. **Field-based unit of work.** A request-scoped `UnitOfWork` gives each request its own field ✅[^docs-scopes], and every class that injects it becomes request-scoped too ✅[^docs-scopes][^lab]. Inside one request, though, the field holds one transaction at a time: whichever `withTransaction` call started last owns it until any of them finishes and clears it ✅[^lab].
7. **ALS-based unit of work.** `@nestjs-cls/transactional` keeps the active transaction in the `nestjs-cls` store. `@Transactional()` or `TransactionHost.withTransaction()` starts one, and `txHost.tx` returns the transaction of the current async chain, or a non-transactional client when there is none ✅[^cls-tx][^lab]. A propagation option decides what a nested call does: `Required` (the default) joins the existing transaction, `RequiresNew` starts an independent one, and `Nested` uses a subtransaction where the adapter supports it ✅[^cls-tx].

## Worked example
**Field-based request-scoped unit of work.** One request runs two transactional calls; every insert records which transaction its repository used ✅[^lab]:

| Shape | Timeline (ms since the request started) | Rows left | Rows expected |
|---|---|---|---|
| Two calls with `Promise.allSettled`, B starts 5 ms after A; A throws after its insert | 3: A starts, field = A · 8: B starts, field = B · 33: A inserts through **B** · 38: A rolls back and clears the field · 70: B inserts through autocommit · 80: B commits an empty transaction | `A`, `B` | `B` only |
| Same, both start together; B throws after its insert (3 runs) | B's insert went through autocommit in every run. A's insert went through B's transaction in run 1 and through its own in runs 2 and 3 | run 1: `B` only (A's successful insert was rolled back with B); runs 2 and 3: `A`, `B` | `A` only |
| Nested: outer inserts `outer-1`, calls inner `withTransaction` (inserts `inner`), inserts `outer-2`, then throws | 9: outer starts · 14: inner starts, field = inner · 21: inner commits and clears the field · 21: `outer-2` inserts through autocommit · 25: outer rolls back | `inner`, `outer-2` | none |

**The same three shapes with `@nestjs-cls/transactional`** ✅[^lab]:

| Shape | Rows left | As expected |
|---|---|---|
| Five concurrent requests, one `@Transactional()` insert each | 5 rows in 5 distinct transactions; services constructed 0 times per request (singletons) | yes |
| Two calls at once, B throws | `A` | yes |
| Two calls staggered, A throws | `B` | yes |
| Nested: `outer-1`, an inner `Required` call, an inner `RequiresNew` call, `outer-2`, outer throws | `inner-requires-new` | yes |
| A repository call outside any transaction | `outside`, `isTransactionActive()` = `false` (autocommit) | yes |

**Plain TypeORM checks** ✅[^lab]:

| Check | Observed |
|---|---|
| `dataSource.transaction` callback throws | caller gets `boom`; 0 rows |
| The docs' `QueryRunner` sample with a failing second save | caller sees a resolved promise; 0 rows |
| `dataSource.transaction` inside `dataSource.transaction`, outer throws | outer 0 rows, inner 1 row (committed separately) |
| `outer.transaction(...)` inside `dataSource.transaction`, outer throws | statements on the connection: `SAVEPOINT typeorm_1`, `RELEASE SAVEPOINT typeorm_1`, `ROLLBACK`; 0 rows |
| Pool of 2, two `QueryRunner`s connected and not released | a third query was still waiting after 2,000 ms; it ran 2,014 ms after it was sent, once they were released |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A repository uses the injected `Repository<T>` or `dataSource.manager` inside a transaction | That query runs outside the transaction, on another connection | Only the transaction's manager belongs to it ✅[^typeorm-tx] |
| `catch` that rolls back but does not rethrow | The caller treats a rolled-back operation as a success ✅[^lab] | The promise resolves ✅[^lab] |
| Field-based unit of work with `Promise.all` of two transactional calls in one request | Writes land in the wrong transaction or in autocommit; a rollback leaves rows behind ✅[^lab] | One field per request, overwritten and cleared by whichever call runs ✅[^lab] |
| Field-based unit of work with nested `withTransaction` | The inner call commits on its own and clears the field; the rest of the outer work runs in autocommit ✅[^lab] | Same field ✅[^lab] |
| Field-based unit of work used from a cron job or queue consumer | A `@Cron()`, `@Interval()` or `@Timeout()` method on a provider that injects the unit of work (directly or through a repository) is never registered: `@nestjs/schedule` logs `Cannot register cron job "…" because it is defined in a non static provider.` (`interval` or `timeout` in place of `cron job` for the other two decorators) and the job never runs ✅[^src-explorer][^review]. A singleton job or consumer can still get a fresh unit of work per run with `moduleRef.resolve(UnitOfWork, ContextIdFactory.create())` ✅[^docs-moduleref][^review] | Injecting a request-scoped provider makes the job's provider request-scoped too ✅[^docs-scopes], and the scheduler registers jobs only on providers whose dependency tree is static ✅[^src-explorer]; `resolve()` builds the scoped provider in a DI sub-tree of its own, where `REQUEST` is undefined ✅[^docs-moduleref] |
| `Promise.all` inside one transaction | No speed-up: the queries take turns on one connection ✅[^lab] | One connection runs one query at a time ✅[^lab] |
| Long work (HTTP calls, sleeps) inside a transaction | Holds a pool connection and every lock taken so far | A transaction is a connection ✅[^typeorm-tx] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Pass `EntityManager` explicitly | No hidden state; works anywhere ✅[^typeorm-tx] | Every repository method takes a manager |
| Request-scoped unit of work with a field | Simple class; repositories need no parameter | Request scope bubbles and costs CPU (`nestjs/fundamentals/injection-scopes.md`); unsafe for nested or parallel transactional calls in one request ✅[^lab] |
| `@nestjs-cls/transactional` | Singletons; correct with parallel and nested calls; propagation modes ✅[^lab][^cls-tx] | A third-party dependency; implicit context ✅[^docs-als] |

## Takeaways
- Route every query of a transaction through that transaction's entity manager. [rule-candidate]
- Rethrow after rolling back; never resolve a transactional function that did not commit. [rule-candidate]
- Release every `QueryRunner` in `finally`. [rule-candidate]
- With a field-based unit of work, allow at most one `withTransaction` per request, never nested and never in parallel; prefer an ALS-based transaction host. [rule-candidate]
- Keep transactions short: no network calls or waiting inside them.

## Verification status
- Verified: 37 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `nestjs/lab-setup.md` — the NestJS 12.6.3 lab (Node.js 24.22.1, TypeScript 6.0.3, CommonJS output, macOS arm64, PostgreSQL 17.12) where every behaviour marked with this note ran on 2026-12-01; probes `probe-tx-patterns`, `probe-uow-request-scoped`, `probe-cls-transactional`. [^lab]
- Review re-run, 2026-12-02 — `probe-cron-scoped`, written for the review of this doc, run on a Windows 11 x64 host (shared machine), Docker linux/amd64, Intel i7-10750H, in `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53) with NestJS 12.6.3 and @nestjs/schedule 12.0.4: for a provider declared without a scope whose constructor injects a request-scoped `UnitOfWork`, the scheduler logged `WARN [Scheduler] Cannot register cron job "JobWithInjectedUow@tick" because it is defined in a non static provider.` and the provider's `@Cron('* * * * * *')` method ran 0 times in about 3 s; a singleton job that called `moduleRef.resolve(UnitOfWork, ContextIdFactory.create())` on each run ran 3 times and built 3 `UnitOfWork` instances. The probe and its output are in `research/nestjs/review-lab-2026-12-02/sync/`; a native run on Windows 11 x64, Node 24.22.1, gave the same warning and counts. [^review]
- `nestjs/concurrency/synchronization-deep-dive.md` — the deep dive this doc was distilled from.
- [TypeORM](https://docs.nestjs.com/data/typeorm) — NestJS, living. Rank 1. Backs: `QueryRunner` recommended, its sample with rollback in `catch`, releasing a manual query runner, the callback form. [^docs-typeorm]
- [Injection scopes](https://docs.nestjs.com/fundamentals/injection-scopes) — NestJS, living. Rank 1. Backs: one instance per request, scope bubbling. [^docs-scopes]
- [Module reference](https://docs.nestjs.com/fundamentals/module-ref) — NestJS, living. Rank 1. Backs: scoped providers need `resolve()` with a context id outside a request; such a sub-tree has an undefined `REQUEST`. [^docs-moduleref]
- [schedule.explorer.ts (12.0.4)](https://github.com/nestjs/schedule/blob/12.0.4/lib/schedule.explorer.ts) — NestJS, 2026. Rank 1. Backs: `@Cron()`, `@Interval()` and `@Timeout()` methods registered only when the provider's dependency tree is static, otherwise a `Cannot register … non static provider` warning. [^src-explorer]
- [Async Local Storage](https://docs.nestjs.com/recipes/async-local-storage) — NestJS, living. Rank 1. Backs: implicit context obscures code flow. [^docs-als]
- [Transactions](https://typeorm.io/docs/transactions/) — TypeORM, living. Rank 1. Backs: always use the provided transactional entity manager. [^typeorm-tx]
- [@nestjs-cls/transactional](https://papooch.github.io/nestjs-cls/plugins/available-plugins/transactional) — Ondřej Švanda (nestjs-cls author), living. Rank 1. Backs: `@Transactional`, `TransactionHost`, `tx`, propagation modes and their meaning. [^cls-tx]

## Related
- `nestjs/concurrency/choosing-a-concurrency-guard.md` — what a transaction does not protect against.
- `nestjs/concurrency/request-context-and-async-local-storage.md` — the store that carries the transaction.
- `software-design/ddd/aggregates.md` — choosing what one transaction should cover.
