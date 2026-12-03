---
schema: topic-index/v1
kind: subtopic
topic: nestjs/data
last-updated: 2026-12-04
---

# NestJS data integrations and caching

How NestJS 12 connects to databases and caches: the six integrations on the docs' Data menu (TypeORM, Drizzle, Prisma, MikroORM, Mongoose, Sequelize) side by side, the TypeORM module in depth, and `@nestjs/cache-manager` with its interceptor and stores. TypeORM, Drizzle and the cache module were run against PostgreSQL 18 in the lab; Prisma, MikroORM, Mongoose and Sequelize are covered from the docs only. Not covered: carrying one transaction across services (see `nestjs/concurrency/`), migrations tooling in depth, and HTTP caching headers.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [data-and-caching-deep-dive.md](data-and-caching-deep-dive.md) | deep-dive | All six integrations, their registration, tokens, transactions and lifetimes, plus caching, with the lab runs; synthesized into the three docs below | verified |
| [orm-integrations-side-by-side.md](orm-integrations-side-by-side.md) | reference | Package, registration, injection, transactions, several databases and test tokens for each integration | verified |
| [typeorm-module.md](typeorm-module.md) | concept | `forRoot`, `forFeature`, `autoLoadEntities`, named data sources, retries, transactions and shutdown, with their failure modes | verified |
| [caching-with-cache-manager.md](caching-with-cache-manager.md) | concept | `CacheModule`, `CACHE_MANAGER`, `CacheInterceptor` rules, TTLs and in-memory against Keyv stores | verified |

## References
- [Data overview](https://docs.nestjs.com/data/overview) — NestJS, living. Backs: subtopic scope.

## Related
- `nestjs/concurrency/` — transactions across services, database guards.
- `nestjs/lab-setup.md` — the lab stack.
