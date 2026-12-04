---
schema: knowledge-doc/v1
type: reference
topic: nestjs/data
status: verified
applies-to: ["NestJS 12.6.3", "@nestjs/typeorm 12.0.3 (TypeORM 1.1.4), @nestjs/drizzle 0.0.2 (drizzle-orm 1.0.0-rc.6): run in the lab", "Prisma 7, @mikro-orm/nestjs 7, @nestjs/mongoose, @nestjs/sequelize: docs only", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/data/data-and-caching-deep-dive.md]
tags: [nestjs, orm, typeorm, drizzle, prisma, mikroorm, mongoose, sequelize, comparison]
ranked-sources: true
---

# NestJS ORM integrations side by side

## Summary
**TL;DR:** The six data integrations on the NestJS 12 Data menu, compared on the points that decide day-to-day work: which package, how a database is registered, what you inject, whether there is a per-module registration step, how a transaction is opened, how several databases are named and what token a unit test replaces ✅[^docs-overview]. TypeORM and Drizzle rows were also run against PostgreSQL 18 ✅[^lab].
**Use this when:** you choose a data library for a NestJS service, or switch between two and need the equivalent API.
**Not this doc:** the TypeORM module's mechanism and its failure modes → `nestjs/data/typeorm-module.md`; caching → `nestjs/data/caching-with-cache-manager.md`; carrying one transaction across services → `nestjs/concurrency/transactions-and-unit-of-work.md`.

## Scope
NestJS 12.6.3 and the docs pages `data/typeorm`, `data/drizzle`, `data/prisma`, `data/mikroorm`, `data/mongodb` and `data/sequelize` at docs commit `6c3251a`. An **ORM** (object-relational mapper) maps database rows to objects; a **repository** is an object with the queries for one entity type. Lab column: "run" means the row's behaviour was observed in the 2026-12-04 lab; "docs" means it was read, not run.

## Catalog
### Packages and registration
| Library | Nest package (maintainer) | Root registration | What you inject | Per-module step | Lab |
|---|---|---|---|---|---|
| TypeORM | `@nestjs/typeorm` (Nest team) ✅[^docs-overview] | `TypeOrmModule.forRoot()` / `forRootAsync()` ✅[^docs-typeorm] | `DataSource`, `EntityManager` (anywhere); `Repository<T>` with `@InjectRepository(T)` ✅[^docs-typeorm] | `forFeature([Entity])` ✅[^docs-typeorm] | run ✅[^lab] |
| Drizzle | `@nestjs/drizzle` (Nest team) ✅[^docs-overview] | `DrizzleModule.forRoot({ drizzle, connection })` or `{ db }` ✅[^docs-drizzle] | the database, `@InjectDrizzle()` ✅[^docs-drizzle] | none: tables are plain imports ✅[^docs-drizzle] | run ✅[^lab] |
| Prisma | none: you write `PrismaService extends PrismaClient` ✅[^docs-overview][^docs-prisma] | a provider whose constructor passes a driver adapter, for example `PrismaPg`, to `super()` ✅[^docs-prisma] | `PrismaService` ✅[^docs-prisma] | none | docs (generate needs a non-npm download ✅[^lab]) |
| MikroORM | `@mikro-orm/nestjs` (MikroORM team) ✅[^docs-overview] | `MikroOrmModule.forRoot()` ✅[^docs-mikroorm] | `EntityManager`, `MikroORM`, repositories ✅[^docs-mikroorm] | `forFeature([Entity])` ✅[^docs-mikroorm] | docs |
| Mongoose | `@nestjs/mongoose` (Nest team) ✅[^docs-overview] | `MongooseModule.forRoot(uri)`, options as `mongoose.connect()` ✅[^docs-mongo] | models with `@InjectModel()`, the connection with `@InjectConnection()` ✅[^docs-mongo] | `forFeature([{ name, schema }])` ✅[^docs-mongo] | docs |
| Sequelize | `@nestjs/sequelize` (Nest team), with `sequelize-typescript` ✅[^docs-sequelize] | `SequelizeModule.forRoot()` ✅[^docs-sequelize] | models, `Sequelize` ✅[^docs-sequelize] | `forFeature([Model])` ✅[^docs-sequelize] | docs |

### Transactions, several databases, tests
| Library | Open a transaction | Several databases | Token for a test double |
|---|---|---|---|
| TypeORM | `QueryRunner` (recommended for full control) or `dataSource.transaction(m => …)` ✅[^docs-typeorm] | `name` on every data source but one; pass it to `forFeature()` and `@InjectRepository()`; with `forRootAsync()`, `name` outside `useFactory` ✅[^docs-typeorm][^lab] | `getRepositoryToken(Entity[, name])` ✅[^docs-typeorm] |
| Drizzle | `db.transaction(async tx => …)`; rolls back on throw or `tx.rollback()` ✅[^docs-drizzle][^lab] | `name` on every database but one; `@InjectDrizzle(name)` ✅[^docs-drizzle][^lab] | `getDrizzleToken([name])` ✅[^docs-drizzle] |
| Prisma | nested writes; `$transaction([…])`; `$transaction(async tx => …)` with `maxWait`, `timeout`, `isolationLevel` ✅[^docs-prisma] | not covered on the Prisma page | the `PrismaService` class |
| MikroORM | `em.flush()` (one transaction per flush), `em.transactional()`, `@Transactional()` ✅[^docs-mikroorm] | `contextName` on each `forRoot()` (next to `useFactory` with `forRootAsync()`); `forFeature([Album], 'albums')`; `registerRequestContext: false` on every connection plus one `MikroOrmModule.forMiddleware()`, because the default middleware works only with a single unnamed connection ✅[^docs-mikroorm] | `getRepositoryToken(Entity[, contextName])` ✅[^docs-mikroorm] |
| Mongoose | `connection.startSession()` then `session.startTransaction()` ✅[^docs-mongo] | `connectionName` on each `forRoot()`; `forFeature([...], 'cats')`, `@InjectModel(Cat.name, 'cats')` ✅[^docs-mongo] | `getModelToken(Cat.name[, connectionName])`; connection: `getConnectionToken([name])` ✅[^docs-mongo] |
| Sequelize | `sequelize.transaction(async t => …)` with `{ transaction: t }` per call ✅[^docs-sequelize] | connection naming is mandatory with several connections ✅[^docs-sequelize] | `getModelToken(Model)` (the `<ModelName>Model` token) ✅[^docs-sequelize] |

### Lifetimes and shutdown
| Library | Per-request state | Closed on `app.close()` |
|---|---|---|
| TypeORM | none; one pool per data source | yes: `isInitialized` false afterwards ✅[^lab] |
| Drizzle | none; one pool per application ✅[^docs-drizzle] | yes, unless `autoCloseConnection: false` ✅[^docs-drizzle][^lab] |
| Prisma | none; lazy connect unless `$connect()` in `onModuleInit()` ✅[^docs-prisma] | with `$disconnect()` in `onModuleDestroy()` ✅[^docs-prisma] |
| MikroORM | a forked `EntityManager` per HTTP request (middleware); `@CreateRequestContext()` elsewhere ✅[^docs-mikroorm] | yes, the package closes the connection ✅[^docs-mikroorm] |

## Lookup notes
- Auto-loading (`autoLoadEntities`, MikroORM's equivalent, Sequelize's `autoLoadModels`) adds only entities passed to `forFeature()`, never one reached only through a relation ✅[^docs-typeorm][^docs-mikroorm][^docs-sequelize].
- Inside a transaction, a query through the injected repository or database runs on another connection and does not see the transaction's writes: measured for TypeORM (`dataSource.transaction()`) and Drizzle (`db.transaction()`) ✅[^lab]; the Prisma page says the same of queries sent through `this.prisma` inside `$transaction()` ✅[^docs-prisma]. MikroORM, Mongoose and Sequelize were not checked.
- The Drizzle page uses Drizzle v1 from the `rc` tag; `@nestjs/drizzle` also supports v0.35 and later, where relations differ ✅[^docs-drizzle].
- Prisma 7 needs a driver adapter (or Accelerate) to create a client, and a CommonJS project sets `moduleFormat = "cjs"` in the generator ✅[^docs-prisma].

## Takeaways
- Pick by transaction style first: unit of work (MikroORM), explicit handle (TypeORM, Drizzle, Prisma, Sequelize).
- Send every query of a transaction through its handle, or carry the handle with `nestjs-cls`. [rule-candidate]
- Name every connection but one, and pass the name everywhere it is injected.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/data-caching-2026-12-04/`](../../../research/nestjs/data-caching-2026-12-04/README.md) — the lab of 2026-12-04 (NestJS 12.6.3, TypeORM 1.1.4, drizzle-orm 1.0.0-rc.6, pg 8.23.1, PostgreSQL 18.7, Node.js 24.22.1); `out/probe-typeorm.txt`, `out/probe-drizzle.txt`, `out/prisma-generate.txt`. [^lab]
- [Data overview](https://docs.nestjs.com/data/overview) — NestJS, living. Rank 1. Backs: packages and maintainers. [^docs-overview]
- [TypeORM](https://docs.nestjs.com/data/typeorm) — NestJS, living. Rank 1. Backs: TypeORM rows. [^docs-typeorm]
- [Drizzle](https://docs.nestjs.com/data/drizzle) — NestJS, living. Rank 1. Backs: Drizzle rows. [^docs-drizzle]
- [Prisma](https://docs.nestjs.com/data/prisma) — NestJS, living. Rank 1. Backs: Prisma rows. [^docs-prisma]
- [MikroORM](https://docs.nestjs.com/data/mikroorm) — NestJS, living. Rank 1. Backs: MikroORM rows. [^docs-mikroorm]
- [MongoDB](https://docs.nestjs.com/data/mongodb) — NestJS, living. Rank 1. Backs: Mongoose rows. [^docs-mongo]
- [Sequelize](https://docs.nestjs.com/data/sequelize) — NestJS, living. Rank 1. Backs: Sequelize rows. [^docs-sequelize]
- `nestjs/data/data-and-caching-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/data/data-and-caching-deep-dive.md` — the narrative and the lab runs.
- `nestjs/data/typeorm-module.md` — TypeORM in depth.
- `nestjs/concurrency/transactions-and-unit-of-work.md` — transaction propagation.
