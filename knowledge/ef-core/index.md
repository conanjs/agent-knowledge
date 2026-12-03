---
schema: topic-index/v1
kind: topic
topic: ef-core
last-updated: 2026-12-03
---

# Entity Framework Core

Entity Framework Core (EF Core), the object-relational mapper for .NET: how a `DbContext` tracks entities and how pooling resets it, how related data is loaded (lazy, explicit, `Include`, split queries) and the SQL each produces, optimistic concurrency with tokens, and how migrations are generated and applied (bundle, SQL script, `Database.Migrate()`, the migration lock). Every behaviour was run on EF Core 10.0.15 with the SQLite provider, natively on Windows 11 and, for the four probes, in the .NET 10 SDK container on Linux; the lab is `research/dotnet/efcore-lab/`. Not covered: other providers' behaviour (SQL Server, PostgreSQL, Cosmos DB) beyond what the official pages say, model configuration and relationships, raw SQL and compiled queries, and timings (a timing script waits for a quiet machine).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [dbcontext-and-change-tracking.md](dbcontext-and-change-tracking.md) | concept | The context as a unit of work: scoped, factory and pooled lifetimes and what a pool lease resets; entity states, snapshot change detection, identity resolution, `AsNoTracking` and projections; one operation at a time | verified |
| [loading-related-data.md](loading-related-data.md) | concept | N+1 from lazy and explicit loading, `Include` as one `JOIN`, the cartesian explosion of sibling collections and `AsSplitQuery`, projections, the filtered-`Include` surprise | verified |
| [optimistic-concurrency.md](optimistic-concurrency.md) | concept | Lost updates without a token, `[ConcurrencyCheck]` and `DbUpdateConcurrencyException`, resolving with database values; why `[Timestamp]` and triggers do not work on SQLite | verified |
| [applying-migrations.md](applying-migrations.md) | concept | Bundle, SQL script, `dotnet ef database update` and `Database.Migrate()`; the migration lock and the abandoned SQLite lock row; one transaction per migration; pending model changes, `EnsureCreated` and explicit transactions | verified |

## References
- [Entity Framework Core overview](https://learn.microsoft.com/en-us/ef/core/) — Microsoft, living. Backs: topic scope.
- [EF Core releases and planning](https://learn.microsoft.com/en-us/ef/core/what-is-new/) — Microsoft, living. Backs: EF Core 10.0 as the newest stable release, supported until 2028-11-10.

## Related
- `dotnet/` — the C# and .NET topic; EF Core builds on its dependency injection, async and LINQ docs.
- `postgresql/` — transactions, isolation and live schema changes on the database side.
