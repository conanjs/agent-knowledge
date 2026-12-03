---
schema: knowledge-doc/v1
type: concept
topic: dotnet/data
status: verified
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12), System.Data.Common", "pooling, transactions and parameters as documented for Microsoft.Data.SqlClient and ADO.NET (not run)", "lab: Windows 11 x64 native, base classes only"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [dotnet/data/ado-net-deep-dive.md]
tags: [dotnet, ado-net, dbconnection, dbcommand, dbparameter, dbtransaction, dbdatasource, connection-pooling, sql-injection]
ranked-sources: true
---

# ADO.NET: connections, commands, parameters, pooling and transactions

## Summary
**TL;DR:** ADO.NET (ActiveX Data Objects for .NET) is a set of abstract classes in `System.Data.Common` that each database provider implements ✅[^factories]. Open a connection late and dispose it early: the provider's pool, not your code, reuses physical connections, keyed by the exact connection string ✅[^pooling]. Pass values as parameters, give each command the open transaction, and remember that the base classes' `…Async` methods are synchronous unless the provider overrides them ✅[^params] ✅[^tx] ✅[^dbconn-src] ✅[^lab].
**Use this when:** you write SQL by hand in .NET, review provider-neutral data code, chase "Timeout expired" on open, or see a transaction error on a command.
**Not this doc:** the measured base-class defaults, `DbDataSource` and pooling details → `dotnet/data/ado-net-deep-dive.md`; Entity Framework Core → `ef-core/`.

## Problem
- Under load, `Open` waits and then fails with a timeout, although the database is idle.
- `await connection.OpenAsync()` still blocks a thread.
- A command fails because a transaction is open on its connection.
- A value read from a nullable column throws `InvalidCastException`.
- A search box that builds SQL by string concatenation lets a user change the query.

## Mental model
**Analogy:** a taxi rank. Your code books a taxi (`Open`), makes its trip (commands), and gets out (`Dispose`); the taxi goes back to the rank (the pool) for the next passenger instead of being scrapped. Holding a taxi all day, or leaving without getting out, empties the rank, and the next passengers queue until they give up (the open timeout).

**Artifact** (provider-neutral code; the provider supplies every concrete class ✅[^factories]):
```csharp
DbProviderFactories.RegisterFactory("Microsoft.Data.SqlClient", SqlClientFactory.Instance); // once, at startup
var factory = DbProviderFactories.GetFactory("Microsoft.Data.SqlClient");
await using var conn = factory.CreateConnection()!;
conn.ConnectionString = cs;
await conn.OpenAsync(ct);
await using var cmd = conn.CreateCommand();
cmd.CommandText = "SELECT name FROM users WHERE id = @id";
var p = cmd.CreateParameter(); p.ParameterName = "@id"; p.Value = 42; cmd.Parameters.Add(p);
var name = await cmd.ExecuteScalarAsync(ct);
```

## How it works
Actors: your code, the provider's classes, the provider's pool, the database server.

1. **Finding the provider.** On modern .NET no configuration file registers providers: call `DbProviderFactories.RegisterFactory` before `GetFactory` ✅[^factories]. Before registration, `GetFactory` threw `ArgumentException` in the lab ✅[^lab].
2. **Opening.** For SqlClient, `Open`/`OpenAsync` takes a usable physical connection from the matching pool; pooling is on by default ✅[^pooling].
3. **The pool key.** The connection-string text must match exactly; a different keyword order means a separate pool ✅[^pooling]. `DbConnectionStringBuilder` treated two strings with swapped keys as equivalent while their texts differed ✅[^lab].
4. **Running a command.** Values go in parameters; the server treats them as literal values, not code ✅[^params]. The placeholder syntax belongs to the provider (`@name` for SqlClient, `?` for ODBC and OLE DB) ✅[^params]. A database null is `DBNull.Value` ✅[^params].
5. **Transactions.** `BeginTransaction` starts a local, one-connection transaction; set it on every command; closing or disposing the connection before `Commit` rolls it back ✅[^tx].
6. **Reading.** A null column reads as `DBNull.Value`; `GetString` and `GetFieldValue<string>` on it threw `InvalidCastException` in the lab, so check `IsDBNull` first ✅[^lab].
7. **Closing.** For SqlClient, `Close`, `Dispose` or `DisposeAsync` returns the connection to the pool, which resets its session state before reuse ✅[^pooling].
8. **What the base classes add.** Little: an `…Async` method the provider does not override calls the synchronous one and returns a completed task, `Dispose` does not call `Close`, and batching is unsupported ✅[^dbconn-src] ✅[^lab].

## Worked example
A handler opens a connection and forgets to dispose it when an exception is thrown. With SqlClient's defaults ✅[^pooling]:

| Moment | Pool state | What the next `Open` does |
|---|---|---|
| Normal traffic | Connections go back after each request | Reuses one at once |
| 100 requests failed on the leaky path | 100 connections checked out, never returned (`Max Pool Size` = 100) | Waits for a free connection |
| 15 s later (`Connect Timeout`) | Still none free | Fails with a timeout |

The fix is `await using` on every path. SqlClient's guidance is to check disposal, query time and blocking before raising `Max Pool Size` ✅[^pooling].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `OpenAsync` on a provider that does not override it | Runs `Open` synchronously; the returned task is already complete ✅[^lab] | Base default ✅[^dbconn-src] |
| `OpenAsync` with an already-canceled token | Canceled task; `Open` not called ✅[^lab] | Base default ✅[^dbconn-src] |
| SqlClient command without `Transaction` while one is open on the connection | Throws ✅[^tx] | Commands must join the transaction explicitly |
| `Rollback` after the connection closed | `InvalidOperationException` ✅[^tx] | The transaction is already gone |
| `Save("sp1")` on a provider without savepoints | `NotSupportedException` ✅[^lab] | `SupportsSavepoints` defaults to `false` ✅[^lab] |
| A `DbDataSource` command's `Transaction` | `NotSupportedException` ✅[^lab] | The command owns its own connection ✅[^ds-src] |
| SqlClient string parameter over 4,000 characters with inferred type | Fails ✅[^params] | Inferred `NVarChar` limit; set the type ✅[^params] |
| One app, many instances | Each process has its own pool ✅[^pooling] | Plan the database's connection limit for all of them ✅[^pooling] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Provider classes directly (`SqlConnection`) | Provider features (pool tuning, bulk copy) | Tied to one database |
| `DbProviderFactory` | Provider-neutral code ✅[^factories] | SQL dialect and placeholders still differ ✅[^params] |
| `DbDataSource` | One registered object; commands open and close their own connection ✅[^ds-src] ✅[^lab] | Its commands cannot join a transaction ✅[^ds-src] |

## Takeaways
- Dispose every connection, command, reader and transaction with `using` or `await using`, on every path. [rule-candidate]
- Never put user input into SQL text; pass it as a parameter. [rule-candidate]
- Build connection strings in one place so that equal settings give identical text and one pool.
- Check `IsDBNull` before a typed getter, and send `DBNull.Value` for a database null.
- Do not assume `…Async` data calls are non-blocking until the provider's docs say it overrides them.

## Verification status
- Verified: 41 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/dotnet/adonet-2026-12-04/` ([README](../../../research/dotnet/adonet-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, offline: `adonet.cs` (a do-nothing provider over `System.Data.Common`, plus `DataTableReader`), output `out-adonet.txt`. No real database provider ran. [^lab]
- `dotnet/data/ado-net-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [SQL Server connection pooling with Microsoft.Data.SqlClient](https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling) — Microsoft, 2026-09-16. Rank 1. Backs: Summary, How it works 2, 3, 7, Worked example, Edge cases. [^pooling]
- [Local Transactions (ADO.NET)](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/local-transactions) — Microsoft, 2026-10-23. Rank 1. Backs: Summary, How it works 5, Edge cases. [^tx]
- [Configuring parameters and parameter data types](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/configuring-parameters-and-parameter-data-types) — Microsoft, 2026-10-19. Rank 1. Backs: Summary, How it works 4, Edge cases, Trade-offs. [^params]
- [Obtaining a DbProviderFactory](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/obtaining-a-dbproviderfactory) — Microsoft, 2026-10-19. Rank 1. Backs: Summary, Mental model, How it works 1, Trade-offs. [^factories]
- [DbConnection.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Data.Common/src/System/Data/Common/DbConnection.cs) — .NET runtime team, 2025. Rank 1. Backs: Summary, How it works 8, Edge cases. [^dbconn-src]
- [DbDataSource.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Data.Common/src/System/Data/Common/DbDataSource.cs) — .NET runtime team, 2025. Rank 1. Backs: Edge cases, Trade-offs. [^ds-src]

## Related
- `dotnet/data/ado-net-deep-dive.md` — measured base-class defaults, `DbDataSource` step by step, pooling and transaction details.
- `ef-core/` — Entity Framework Core on top of these providers.
- `dotnet/errors-and-resources/disposal-and-finalization.md` — `using` and `await using`.
