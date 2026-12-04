---
schema: deep-dive/v1
topic: nestjs/data
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/typeorm 12.0.3 with TypeORM 1.1.4 and pg 8.23.1", "@nestjs/drizzle 0.0.2 with drizzle-orm 1.0.0-rc.6", "@nestjs/cache-manager 12.0.5 with cache-manager 7.2.9, keyv 6.1.0, @keyv/postgres 6.1.0", "PostgreSQL 18.7", "Node.js 24.22.1, TypeScript 6.0.3, CommonJS output", "Prisma 7, MikroORM 7, Mongoose and Sequelize: docs only", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: nestjs/data/orm-integrations-side-by-side.md, on: 2026-12-04 }
  - { path: nestjs/data/typeorm-module.md, on: 2026-12-04 }
  - { path: nestjs/data/caching-with-cache-manager.md, on: 2026-12-04 }
tags: [nestjs, data, orm, typeorm, drizzle, prisma, mikroorm, mongoose, sequelize, caching, cache-manager, keyv]
ranked-sources: true
---

# Data integrations and caching in NestJS 12: a deep dive

## Summary
**TL;DR:** NestJS does not ship a data layer: each ORM (object-relational mapper, a library that maps rows to objects) is wired in as a provider, either through a Nest package (`@nestjs/typeorm`, `@nestjs/drizzle`, `@nestjs/mongoose`, `@nestjs/sequelize`, the MikroORM team's `@mikro-orm/nestjs`) or, for Prisma, through a provider class you write ✅[^docs-overview]. The packages share one shape (a root registration that owns the connection, optional per-module registration, injection tokens, named connections for several databases) but differ in what they generate and in how a transaction reaches your queries ✅[^docs-typeorm][^docs-drizzle][^docs-mikroorm]. Caching is a separate module, `@nestjs/cache-manager`, whose interceptor caches `GET` responses by URL and whose default in-memory store hands back the very object you stored ✅[^docs-caching][^lab].
**Use this when:** you pick or set up a data library in a NestJS 12 service, need several databases, write transactions, or add response or data caching.
**Depth:** all six integrations on the docs' Data menu side by side; the TypeORM module in depth (registration, auto-loaded entities, named data sources, retries, transactions, shutdown) and the Drizzle module, both run against PostgreSQL 18; Prisma 7's setup and why the lab could not run it; MikroORM, Mongoose and Sequelize from the docs; `@nestjs/cache-manager` with its interceptor, TTL (time to live) rules and two stores, run in the lab.

## 1. Mental model
**Analogy:** the Nest container is a building's reception desk. A data package is a contractor who, at opening time, installs one shared phone line to the database (the connection pool) and leaves labelled handsets at the desk (injection tokens: a `DataSource`, a repository per entity, a Drizzle database). Your services ask the desk for a handset by label. A transaction is a private call: only the handset handed to you for that call is on it; picking up any other handset puts you on the shared line, outside the call.

**Artifact:** one service, two integrations, the same idea:

```ts
// TypeORM: the module creates one repository per entity in forFeature()
constructor(@InjectRepository(User) private users: Repository<User>) {}
// Drizzle: one database object, tables are plain imports
constructor(@InjectDrizzle() private db: NodePgDatabase) {}
```

The cache is a second, independent desk: `CacheModule` installs a key-value store and an interceptor that answers repeated `GET` requests from it ✅[^docs-caching].

## 2. Concept architecture
| Actor | What it owns | Created when |
|---|---|---|
| Root registration (`TypeOrmModule.forRoot()`, `DrizzleModule.forRoot()`, `MongooseModule.forRoot()`, `SequelizeModule.forRoot()`, `MikroOrmModule.forRoot()`) | The connection or pool for one database, and its injection token | Module initialization; TypeORM retries the connection, 10 attempts 3 s apart by default ✅[^docs-typeorm] |
| Feature registration (`forFeature([...])`) | Repositories or models for the listed entities, in the importing module's scope | Same; Drizzle has no such step, its tables are plain objects ✅[^docs-drizzle] |
| A provider you write (Prisma) | A `PrismaService` that extends the generated `PrismaClient` and opens and closes it in lifecycle hooks ✅[^docs-prisma] | When the provider is instantiated |
| Transaction handle (TypeORM `EntityManager` or `QueryRunner`, Drizzle `tx`, Prisma `tx`, MikroORM forked `EntityManager`, Sequelize `t`, Mongoose session) | One connection with an open transaction | Per call ✅[^docs-typeorm][^docs-drizzle][^docs-prisma][^docs-mikroorm][^docs-sequelize][^docs-mongo] |
| `CacheModule` + `CacheInterceptor` | A `cache-manager` instance over one or more Keyv stores; an interceptor that keys entries by URL | Module initialization ✅[^docs-caching] |

## 3. How it works
### 3.1 Registration and tokens
1. The root registration accepts the library's own options plus Nest extras. For TypeORM: `retryAttempts` (default 10), `retryDelay` (3000 ms), `toRetry`, `verboseRetryLog`, `autoLoadEntities`, `manualInitialization` ✅[^docs-typeorm]. For Drizzle: the driver's `drizzle` function, a `connection`, or a ready `db`, and `autoCloseConnection` (default `true`) ✅[^docs-drizzle].
2. After `TypeOrmModule.forRoot()`, `DataSource` and `EntityManager` are injectable everywhere without importing a module; repositories need `forFeature()` in the module that uses them, or a re-export ✅[^docs-typeorm]. A Drizzle database registered with `forRoot()` is injectable anywhere with `@InjectDrizzle()` ✅[^docs-drizzle].
3. `autoLoadEntities: true` adds every entity passed to `forFeature()`; an entity reached only through a relation is not added ✅[^docs-typeorm], and startup then fails with `Entity metadata for User#photos was not found` ✅[^lab]. MikroORM and Sequelize have the same option and the same gap ✅[^docs-mikroorm][^docs-sequelize].
4. Several databases: every registration but one needs a `name`, which then goes to `forFeature()`, `@InjectRepository()`, `@InjectDataSource()` or `@InjectDrizzle()`; an unnamed registration is `default`, and two with the same name override each other ✅[^docs-typeorm][^docs-drizzle]. With `forRootAsync()`, TypeORM needs the `name` outside `useFactory` ✅[^docs-typeorm]; set that way, the lab's `analytics` data source got its own database and entity list ✅[^lab].

### 3.2 Transactions reach only the queries sent through the handle
- TypeORM: the docs recommend a `QueryRunner` for full control, or the callback `dataSource.transaction(manager => …)` ✅[^docs-typeorm]. In the lab, a save through the transaction's manager was visible inside the callback (2 rows) but not to the injected repository (1 row), and a throw rolled it back ✅[^lab].
- Drizzle: `db.transaction(async tx => …)` commits on return, rolls back on a throw or `tx.rollback()`; queries must go through `tx` ✅[^docs-drizzle]. In the lab, `tx.rollback()` made `transaction()` reject with `TransactionRollbackError: Rollback` ✅[^lab].
- Prisma: nested writes are transactional, `$transaction([…])` runs a batch, `$transaction(async tx => …)` is interactive; queries through `this.prisma` inside it run outside the transaction ✅[^docs-prisma].
- MikroORM: writes queue until `em.flush()`, which wraps them in one transaction; `em.transactional()` and `@Transactional()` set boundaries yourself ✅[^docs-mikroorm].
- Sequelize: a managed `sequelize.transaction(async t => …)` with `{ transaction: t }` on every call ✅[^docs-sequelize]. Mongoose: `connection.startSession()` on the injected connection ✅[^docs-mongo].
- To avoid passing the handle through every method, the Drizzle and Prisma pages point to the transactional plugin of `nestjs-cls`, which keeps it in async local storage ✅[^docs-drizzle][^docs-prisma] (see `nestjs/concurrency/transactions-and-unit-of-work.md`).

### 3.3 Lifetimes
- MikroORM's identity map must not be shared between requests, so `@mikro-orm/nestjs` registers a middleware that runs each HTTP request in its own `RequestContext`; outside HTTP (queues, cron), `@CreateRequestContext()` forks one ✅[^docs-mikroorm].
- Drizzle calls the driver's `drizzle()` once per application, so each application, including each e2e test app, gets its own pool, closed on shutdown ✅[^docs-drizzle]. The lab saw two pools, and `app2.close()` ended only the second ✅[^lab].
- Prisma connects lazily; `$connect()` in `onModuleInit()` moves the failure to startup, `$disconnect()` in `onModuleDestroy()` closes the pool; Prisma 7 dropped the `beforeExit` hook ✅[^docs-prisma].
- TypeORM's data sources were no longer initialized after `app.close()` ✅[^lab].

### 3.4 Caching
1. `CacheModule.register()` gives an in-memory store; `CACHE_MANAGER` injects a `Cache` with `get`, `set(key, value, ttlMs)`, `del`, `clear` ✅[^docs-caching].
2. TTLs are milliseconds; no `ttl` means entries never expire, the same as `0` ✅[^docs-caching].
3. `CacheInterceptor` caches only `GET` by default, keys HTTP entries by request URL, and cannot cache a route that injects `@Res()` ✅[^docs-caching]. `@CacheKey()` on a handler bypasses the `GET` check, `@CacheTTL()` overrides the TTL, and in WebSocket and microservice handlers nothing is cached without `@CacheKey()` ✅[^docs-caching].
4. Stores are Keyv stores; `stores: [first, …]` makes the first the default and the rest fallbacks; Keyv stores serialize to JSON ✅[^docs-caching].

## 4. Worked examples
### 4.1 One run of each integration (lab, 2026-12-04)
| Step | TypeORM | Drizzle |
|---|---|---|
| Register two databases | `forRoot(base)` + `forRootAsync({ name: 'analytics', useFactory })`: databases `lab` and `lab_analytics` ✅[^lab] | `forRoot({ drizzle, connection })` twice, the second `name: 'analytics'`: `current_database()` `lab`, `lab_analytics` ✅[^lab] |
| Insert, then throw in a transaction | 2 rows inside through the handle, 1 through the injected repository, 1 after ✅[^lab] | 2 inside through `tx`, 1 through the injected `db`, 1 after ✅[^lab] |
| Start with a missing table | `synchronize: false`, no migrations: starts, then `relation "t_events" does not exist` on the first save ✅[^lab] | not run |
| Database unreachable | `Retrying (1)...`, `Retrying (2)...`, then `ECONNREFUSED` with `retryAttempts: 2` ✅[^lab] | not run |

### 4.2 Cache interceptor, module TTL 300 ms
`GET /items` twice gave the same body `{"n":1}`; `GET /items?page=2` a new one; after 400 ms `/items` was recomputed; `POST /items` was never cached; `POST` with `@CacheKey('keyed')` was; `@CacheTTL(2000)` kept its entry past 400 ms; a handler with `@Res()` was never cached ✅[^lab].

### 4.3 Two stores, one object
Stored `{ tags, at: Date, price: Money }`: the default store returned the same object (a later `push` showed in the cached value, `Date` and `Money` intact) and was invisible to a second application; `@keyv/postgres` returned a copy with `at` as an ISO string and `price` as a plain object, and the second application read it ✅[^lab].

### 4.4 Prisma in a locked-down build
`npx prisma generate` (Prisma 7.10.1) with no network failed on a request to `binaries.prisma.sh` for a `schema-engine` checksum ✅[^lab]. So in a build that may download only from the npm registry, this command did not generate the client; other setups, such as a pre-provided engine, were not tried.

## 5. Reference & invariants
| Integration | Package | Maintained by | Transaction handle |
|---|---|---|---|
| TypeORM | `@nestjs/typeorm` | Nest team ✅[^docs-overview] | `EntityManager` / `QueryRunner` ✅[^docs-typeorm] |
| Drizzle | `@nestjs/drizzle` | Nest team ✅[^docs-overview] | `tx` ✅[^docs-drizzle] |
| MongoDB | `@nestjs/mongoose` | Nest team ✅[^docs-overview] | Mongoose session ✅[^docs-mongo] |
| Prisma | none (a provider you write) | — ✅[^docs-overview] | Prisma `tx` ✅[^docs-prisma] |
| MikroORM | `@mikro-orm/nestjs` | MikroORM team ✅[^docs-overview] | forked `EntityManager` ✅[^docs-mikroorm] |
| Sequelize | `@nestjs/sequelize` | Nest team ✅[^docs-overview] | Sequelize `t` ✅[^docs-sequelize] |

Invariants: in TypeORM, Drizzle and Prisma, a query joins a transaction only through that transaction's handle (or a handle carried for you, such as by `nestjs-cls`; MikroORM's `@Transactional()` also falls back to the current context) ✅[^docs-drizzle][^docs-prisma][^docs-mikroorm][^lab]; every connection but one needs a unique name ✅[^docs-typeorm][^docs-drizzle]; cache TTLs are milliseconds ✅[^docs-caching]. The full option tables are in the synthesized docs.

## 6. Trade-offs, pitfalls & misconceptions
| Pitfall | What happens |
|---|---|
| `synchronize: true` in production, or turning it off with no migrations | It can lose data; off with no migrations, production has no tables ✅[^docs-typeorm][^lab] |
| Relying on `autoLoadEntities` for an entity used only in relations | Startup fails with missing metadata ✅[^docs-typeorm][^lab] |
| A `db` instance created at import time and passed to Drizzle's `forRoot()` | Shared by every application; the first to close it breaks the others; set `autoCloseConnection: false` ✅[^docs-drizzle] |
| Mutating an object after `cache.set()` with the default store | The cached value changes too ✅[^docs-caching][^lab] |
| Expecting class instances or `Date`s back from a Keyv store | They come back as plain objects and strings ✅[^docs-caching][^lab] |
| Expecting `null` for a miss | `cache-manager` 7 returns `undefined`; v6 returned `null` ✅[^docs-caching][^lab] |
| In-memory cache on several replicas | Each application has its own entries ✅[^lab] (lab: two Nest applications in one Node.js process; separate replicas were not run); use a shared store |
| `CacheInterceptor` in GraphQL | Interceptors run per field resolver, so it does not work properly there ✅[^docs-caching] |
| Installing `prisma@latest` | The docs warn `latest` pointed to a Prisma 8 pre-release without `migrate` and `generate`; pin 7 ✅[^docs-prisma] |

## References
- [`research/nestjs/data-caching-2026-12-04/`](../../../research/nestjs/data-caching-2026-12-04/README.md) — the lab of 2026-12-04: NestJS 12.6.3, `@nestjs/typeorm` 12.0.3 with TypeORM 1.1.4, `@nestjs/drizzle` 0.0.2 with drizzle-orm 1.0.0-rc.6, `@nestjs/cache-manager` 12.0.5 with cache-manager 7.2.9 and `@keyv/postgres` 6.1.0, pg 8.23.1, in `node:24.22.1-bookworm-slim` against `postgres:18` (PostgreSQL 18.7), Docker 29.9.2 on Windows 11 x64; raw outputs `out/probe-typeorm.txt`, `out/probe-drizzle.txt`, `out/probe-cache.txt`, `out/prisma-generate.txt`. [^lab]
- [Data overview](https://docs.nestjs.com/data/overview) — NestJS, living. Rank 1. Backs: the six integrations, their packages and who maintains them. [^docs-overview]
- [TypeORM](https://docs.nestjs.com/data/typeorm) — NestJS, living. Rank 1. Backs: options and defaults, injection, `forFeature`, `autoLoadEntities`, named data sources, transactions, `synchronize` warning. [^docs-typeorm]
- [Drizzle](https://docs.nestjs.com/data/drizzle) — NestJS, living. Rank 1. Backs: `DrizzleModule` options, injection, no `forFeature`, transactions, named databases, pools per application. [^docs-drizzle]
- [Prisma](https://docs.nestjs.com/data/prisma) — NestJS, living. Rank 1. Backs: no Nest package, `PrismaService`, driver adapters, lifecycle, transactions, the Prisma 8 warning. [^docs-prisma]
- [MikroORM](https://docs.nestjs.com/data/mikroorm) — NestJS, living. Rank 1. Backs: request context, `@CreateRequestContext()`, flush and `em.transactional()`. [^docs-mikroorm]
- [MongoDB](https://docs.nestjs.com/data/mongodb) — NestJS, living. Rank 1. Backs: `@nestjs/mongoose`, sessions on the injected connection. [^docs-mongo]
- [Sequelize](https://docs.nestjs.com/data/sequelize) — NestJS, living. Rank 1. Backs: `autoLoadModels` gap, managed transactions. [^docs-sequelize]
- [Caching](https://docs.nestjs.com/data/caching) — NestJS, living. Rank 1. Backs: `CacheModule`, TTL, `CacheInterceptor` rules, decorators, Keyv stores, `undefined` on a miss, reference semantics of the default store. [^docs-caching]

## Related
- `nestjs/data/orm-integrations-side-by-side.md` — the six integrations as a lookup table.
- `nestjs/data/typeorm-module.md` — the TypeORM module in depth.
- `nestjs/data/caching-with-cache-manager.md` — the cache module and its stores.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — carrying one transaction across services.
