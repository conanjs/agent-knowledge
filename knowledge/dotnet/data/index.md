---
schema: topic-index/v1
kind: subtopic
topic: dotnet/data
last-updated: 2026-12-04
---

# .NET data access

Data access below an ORM (object-relational mapper): ADO.NET's provider model in `System.Data.Common` (`DbConnection`, `DbCommand`, `DbParameter`, `DbDataReader`, `DbTransaction`, `DbProviderFactory`, `DbDataSource`), connection pooling, local transactions and parameters. The base-class defaults were run on .NET 10 with a do-nothing provider; pooling, transactions and parameter handling come from the Microsoft.Data.SqlClient and ADO.NET docs, because no real provider package was available offline for the lab. Not covered: Entity Framework Core (its own topic: `ef-core/`), Dapper and other micro-ORMs, `DataSet`/`DataAdapter`, distributed transactions, and provider-specific APIs such as bulk copy.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [ado-net.md](ado-net.md) | concept | Provider model and `DbProviderFactories.RegisterFactory`; open late, dispose early; SqlClient's pool and its exact-string key, size and timeout; parameters as literals and `DBNull.Value`; local transactions and rollback on close; synchronous `…Async` defaults; edge cases | verified |
| [ado-net-deep-dive.md](ado-net-deep-dive.md) | deep-dive | Base-class defaults measured with a do-nothing provider (async, `Dispose`, batching, savepoints), `DbDataSource` connection use per execution, `DbConnectionStringBuilder`, `DataTableReader` nulls, SqlClient pooling and transactions, what was not run; synthesized into `ado-net.md` | verified |

## References
- [Obtaining a DbProviderFactory](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/obtaining-a-dbproviderfactory) — Microsoft, 2026-10-19. Backs: subtopic scope (provider model on modern .NET).

## Related
- `ef-core/` — Entity Framework Core.
- `dotnet/app-model/dependency-injection.md` — registering a `DbDataSource` or a connection factory.
