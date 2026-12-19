---
schema: knowledge-doc/v1
type: concept
topic: nestjs/data
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/typeorm 12.0.3", "TypeORM 1.1.4, pg 8.23.1, PostgreSQL 18.7", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-19
derived-from: [nestjs/data/data-and-caching-deep-dive.md]
tags: [nestjs, typeorm, datasource, repository, autoloadentities, multiple-databases, transactions, retries]
ranked-sources: true
---

# The NestJS TypeORM module

## Summary
**TL;DR:** `TypeOrmModule.forRoot()` creates one TypeORM `DataSource` per registration at module initialization, retrying the connection (10 times, 3 s apart by default), and makes `DataSource` and `EntityManager` injectable everywhere; `forFeature([Entity])` adds a repository per entity to the importing module ✅[^docs-typeorm]. In the lab, an entity reachable only through a relation broke `autoLoadEntities` at startup, a named second data source kept its own database and entities, and a transaction's writes were invisible to the injected repository until commit ✅[^lab].
**Use this when:** you set up `@nestjs/typeorm`, add a second database, see `Entity metadata … was not found` at startup, or write a transaction.
**Not this doc:** other ORMs → `nestjs/data/orm-integrations-side-by-side.md`; passing one transaction through several services → `nestjs/concurrency/transactions-and-unit-of-work.md`.

## Problem
A TypeORM setup in Nest fails in ways that look unrelated to their cause: a missing entity fails the whole startup, a data source `name` placed inside the `forRootAsync()` factory's result silently replaces the default data source (Corrected on 2026-12-04: the earlier text said "a wrong data source name silently injects the default database's repository", which is not what the lab's case 5 showed), a query inside a transaction callback that uses the injected repository runs outside the transaction, and turning `synchronize` off in production leaves an empty database ✅[^docs-typeorm][^lab].

## Mental model
**Analogy:** `forRoot()` opens a library branch (a data source with its connection pool); `forFeature()` puts a librarian for one shelf (a repository for one entity) at a module's desk. A transaction is a reading room with its own librarian: books moved there are seen only by that room's librarian until the room closes (commit).

**Artifact:**
```ts
@Module({
  imports: [
    TypeOrmModule.forRoot({ type: 'postgres', url: DB, autoLoadEntities: true, synchronize: true }),
    TypeOrmModule.forRootAsync({ name: 'analytics', useFactory: () => ({ type: 'postgres', url: ANALYTICS_DB, autoLoadEntities: true }) }),
    TypeOrmModule.forFeature([User, Photo]),
    TypeOrmModule.forFeature([Event], 'analytics'),
  ],
})
class AppModule {}
// in a service: @InjectRepository(Event, 'analytics') events: Repository<Event>
```

## How it works
1. **Root registration.** `forRoot()` takes every TypeORM `DataSource` option plus `retryAttempts` (default 10), `retryDelay` (default 3000 ms), `toRetry` (every error by default), `verboseRetryLog`, `autoLoadEntities` and `manualInitialization` ✅[^docs-typeorm]. With `manualInitialization: true` nothing connects and you call `DataSource.initialize()` yourself ✅[^docs-typeorm].
2. **Async options.** `forRootAsync()` takes `useFactory` with `inject`, `useClass` (a `TypeOrmOptionsFactory` with `createTypeOrmOptions()`) or `useExisting` ✅[^docs-typeorm].
3. **Repositories.** Each `forFeature([Entity])` registers a repository under the token `getRepositoryToken(Entity)`; use it outside that module by re-exporting `TypeOrmModule` ✅[^docs-typeorm].
4. **Auto-loaded entities.** With `autoLoadEntities: true`, entities passed to any `forFeature()` join the data source's `entities`; one used only in a relation does not ✅[^docs-typeorm].
5. **Several databases.** Every data source but one needs a unique `name` (the unnamed one is `default`); pass the name to `forFeature()`, `@InjectRepository()`, `@InjectDataSource()`, `@InjectEntityManager()` and `getDataSourceToken()`; with `forRootAsync()`, put `name` next to `useFactory`, not inside its result ✅[^docs-typeorm].
6. **Transactions.** The docs recommend a `QueryRunner` (connect, start, commit or roll back, always release) and also show `dataSource.transaction(async manager => …)` ✅[^docs-typeorm]. Only queries through that `manager` or the runner's `manager` are in the transaction ✅[^lab].
7. **Shutdown.** `app.close()` destroyed both data sources: `isInitialized` was `false` afterwards ✅[^lab].

## Worked example
One probe, PostgreSQL 18.7, databases `lab` and `lab_analytics` ✅[^lab]:

| Step | Output |
|---|---|
| `autoLoadEntities`, `forFeature([User])`, `User.photos` points to `Photo` | `TypeORMError: Entity metadata for User#photos was not found` |
| `forFeature([User, Photo])` + `forFeature([Event], 'analytics')` | default data source: database `lab`, entities `User`, `Photo`; `analytics`: database `lab_analytics`, entity `Event`; the `Event` repository's connection is the `analytics` data source |
| `dataSource.transaction()`: save, count, throw | count through the transaction's manager 2, through the injected repository 1; after the throw 1 |
| `QueryRunner`: save, `rollbackTransaction()`, `release()` | 1 row afterwards |
| `synchronize: false`, empty database | startup succeeds; first `save()`: `relation "t_events" does not exist` |
| Wrong port, `retryAttempts: 2`, `retryDelay: 300` | `Unable to connect to the database. Retrying (1)...`, `Retrying (2)...`, then `connect ECONNREFUSED` thrown by `createApplicationContext()` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Two `forRoot()` without names, or with the same name | They override each other ✅[^docs-typeorm] | Same injection token |
| `forRootAsync()` with `name` only inside the factory's result, next to an unnamed `forRoot()` | It took the `default` token: the injected `DataSource` was the `inner` one on `lab_analytics`, replacing the default on `lab`, and `getDataSourceToken('inner')` threw `UnknownElementException` ✅[^lab] | The docs require `name` outside `useFactory` ✅[^docs-typeorm]; the token is chosen before the factory runs |
| Injected repository used inside `dataSource.transaction()` | Runs on another connection; does not see uncommitted writes ✅[^lab] | Only the callback's `manager` holds the transaction ✅[^lab] (Corrected on 2026-12-04: this was cited to the NestJS TypeORM page, which only shows queries through `manager` and does not state that other queries run outside the transaction; the lab's count of 1 through the injected repository backs it) |
| `synchronize: true` in production | Can lose data ✅[^docs-typeorm] | The schema is altered to match the entities |
| `synchronize` off, no migrations | No tables; first query fails ✅[^docs-typeorm][^lab] | Nothing created the schema |
| Database down at startup | Startup waits `retryAttempts × retryDelay`, then fails ✅[^docs-typeorm][^lab] | Default 10 × 3 s |
| `dataSource.query()` or `manager.query()` with `UPDATE … RETURNING` or `DELETE … RETURNING` on PostgreSQL | In TypeORM 1.1.4 with pg, resolves to `[rows, rowCount]`, not to the rows; other commands, such as `SELECT` and `INSERT`, resolve to the rows array ✅[^typeorm-pg-qr][^typeorm-ds][^typeorm-em][^pg-result][^pg-update][^pg-delete]. In a probe on TypeORM 1.1.4 with pg 8.23.1 and PostgreSQL 18.7, `dataSource.query()` of an `UPDATE … RETURNING` that matched no row resolved to `[[],0]`, so a `rows.length === 0` check on the result was `false` ✅[^probe-01]. An app on TypeORM 1.1.4 found it when such a check never held, and reads such results through a small helper ✅[^app] | When the driver returns a result, the PostgreSQL query runner sets the raw result to `[raw.rows, raw.rowCount]` if the command is `UPDATE` or `DELETE` and to `raw.rows` for any other command, and returns that raw result unless a structured result is asked for (`useStructuredResult`, `false` by default) ✅[^typeorm-pg-qr]. `DataSource.query()` returns what the query runner's `query()` returns, called without that flag, and `EntityManager.query()` returns what `DataSource.query()` returns ✅[^typeorm-ds][^typeorm-em]. node-postgres gives the command type in `result.command` ✅[^pg-result]; PostgreSQL ends a successful `UPDATE` or `DELETE` with the command tag `UPDATE count` or `DELETE count`, and with a `RETURNING` clause also returns rows, like a `SELECT` ✅[^pg-update][^pg-delete] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `QueryRunner` | Full control over the transaction, the docs' reason for recommending it ✅[^docs-typeorm] (Corrected on 2026-12-04: the earlier text listed "several commits, savepoints, release"; the NestJS page does not name commits or savepoints) | You must always release it; harder to mock, so the docs suggest a small factory class ✅[^docs-typeorm] |
| `dataSource.transaction()` | Commit and rollback handled for you ✅[^docs-typeorm][^lab] | The `manager` must reach every query |
| `autoLoadEntities` | Entities stay in their modules ✅[^docs-typeorm] | Relation-only entities must still be listed ✅[^lab] |

## Takeaways
- Register every entity in some `forFeature()`, including those used only in relations, when `autoLoadEntities` is on. [rule-candidate]
- Never ship `synchronize: true`; create the production schema with migrations. [rule-candidate]
- Inside a transaction callback, use only its `manager`.
- Lower `retryAttempts` and `retryDelay` in tests so a missing database fails fast.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/data-caching-2026-12-04/`](../../../research/nestjs/data-caching-2026-12-04/README.md) — the lab of 2026-12-04: `@nestjs/typeorm` 12.0.3, TypeORM 1.1.4, pg 8.23.1, PostgreSQL 18.7 (`postgres:18`), `node:24.22.1-bookworm-slim`; raw output `out/probe-typeorm.txt`, source `src/probe-typeorm.ts`. [^lab]
- [TypeORM](https://docs.nestjs.com/data/typeorm) — NestJS, living. Rank 1. Backs: options and defaults, async configuration, repositories and tokens, `autoLoadEntities`, named data sources, transactions, `synchronize`. [^docs-typeorm]
- [PostgresQueryRunner.ts at 1.1.4](https://github.com/typeorm/typeorm/blob/1.1.4/packages/typeorm/src/driver/postgres/PostgresQueryRunner.ts) — TypeORM team, 2026. Rank 1. Backs: Edge cases, the raw result of `UPDATE` and `DELETE`. [^typeorm-pg-qr]
- [DataSource.ts at 1.1.4](https://github.com/typeorm/typeorm/blob/1.1.4/packages/typeorm/src/data-source/DataSource.ts) — TypeORM team, 2026. Rank 1. Backs: Edge cases, `query()` returns the query runner's result. [^typeorm-ds]
- [EntityManager.ts at 1.1.4](https://github.com/typeorm/typeorm/blob/1.1.4/packages/typeorm/src/entity-manager/EntityManager.ts) — TypeORM team, 2026. Rank 1. Backs: Edge cases, `EntityManager.query()` returns `DataSource.query()`'s result. [^typeorm-em]
- [pg.Result](https://node-postgres.com/apis/result) — node-postgres authors, living. Rank 1. Backs: Edge cases, `result.command`, `result.rows` and `result.rowCount`. [^pg-result]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: Edge cases, the `UPDATE count` command tag and the `RETURNING` output. [^pg-update]
- [DELETE](https://www.postgresql.org/docs/18/sql-delete.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: Edge cases, the `DELETE count` command tag and the `RETURNING` output. [^pg-delete]
- [`research/social-network-app-2026-12-16/`](../../../research/social-network-app-2026-12-16/README.md) — findings from building an app on TypeORM 1.1.4 and PostgreSQL 17 (entry E2). [^app]
- [`research/judge-leftovers-2026-12-19/harness-probes/probes/probe-01.js`](../../../research/judge-leftovers-2026-12-19/harness-probes/probes/probe-01.js) — the `probe-01` block of `research/judge-leftovers-2026-12-19/harness-probes/doc.md`, as `run-code-harness.mjs` extracted and ran it on 2026-12-19: verify, one run in the image `kb-probe-typeorm1:1.1.4-pg18.7` (TypeORM 1.1.4, pg 8.23.1, Node.js 24.22.1, a PostgreSQL 18.7 server in the same container); printed `[[],0]` for an `UPDATE … RETURNING` that matched no row and `rows.length === 0 was false`; the harness result is in `research/judge-leftovers-2026-12-19/harness-probes/verdicts/round-1.harness.json`. [^probe-01]
- `nestjs/data/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/data/data-and-caching-deep-dive.md` — all integrations and caching.
- `nestjs/data/orm-integrations-side-by-side.md` — TypeORM next to the other ORMs.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — transaction propagation patterns.
