---
schema: deep-dive/v1
topic: dotnet/data
status: verified
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12), System.Data.Common", "provider behaviour (pooling, transactions, parameters) from the Microsoft.Data.SqlClient and ADO.NET docs; not run", "lab: Windows 11 x64 native, base classes only, with a do-nothing provider"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: dotnet/data/ado-net.md, on: 2026-12-04 }
tags: [dotnet, ado-net, dbconnection, dbcommand, dbparameter, dbdatareader, dbtransaction, dbdatasource, dbproviderfactory, connection-pooling, sql-injection, async]
ranked-sources: true
---

# ADO.NET and data access in .NET: deep dive

## Summary
**TL;DR:** ADO.NET is .NET's lowest data-access layer: `System.Data.Common` defines abstract `DbConnection`, `DbCommand`, `DbParameter`, `DbDataReader` and `DbTransaction`, and each database's provider (for example Microsoft.Data.SqlClient, ODBC, OLE DB) supplies the real classes ✅[^factories] ✅[^lab]. The base classes do very little on their own: in the lab, every `…Async` method a provider did not override ran synchronously and returned an already-completed task, `Dispose` did not close the connection, and batching threw `NotSupportedException` ✅[^lab] ✅[^dbconn-src]. Pooling, transaction rollback on dispose and parameter handling are provider features: the base classes leave `Open`, `Close`, `Commit`, `Rollback` and the parameter's type, direction, name and value abstract and hold no pool, and the ADO.NET docs (written for the .NET Framework providers) describe pooling and parameter syntax per provider (for ODBC, pooling is the ODBC Driver Manager's) ✅[^base-src] ✅[^adonet-pool] ✅[^params] (settled on 2026-12-04, T-205, from these pinned sources; the sentence was marked unverified before, and the ODBC detail is new); for SqlClient, pooling is on by default and keyed by the exact connection-string text ✅[^pooling], a pending local transaction is rolled back when its connection closes ✅[^tx], and parameter values are sent as literals, not code ✅[^params].
**Use this when:** you write raw SQL in .NET without an ORM (object-relational mapper), write or review provider-neutral data code, debug pool exhaustion or "Timeout expired" on open, or wonder whether `OpenAsync` is really asynchronous.
**Depth:** the provider model and `DbProviderFactories`; the life of one query (connection, command, parameters, reader, transaction); the base-class defaults measured with a do-nothing provider; `DbDataSource` (.NET 7+); connection strings; SqlClient pooling and its key; local transactions; parameters and nulls; what was not run without a real provider.

## 1. Mental model

**Analogy:** ADO.NET is a set of standard plugs. `System.Data.Common` defines the plug shapes (connection, command, reader, transaction); each database vendor makes an adapter that fits them. Your code holds the plug; the adapter decides whether there is a power strip behind it (a pool), whether switching off cuts the circuit (rollback on close), and how the current flows (sync or async I/O).

| Type | Job | Lives |
|---|---|---|
| `DbConnection` | A session with one database; `Open`, `Close`, `BeginTransaction` | Short: open late, dispose early ✅[^pooling] |
| `DbCommand` | SQL text plus parameters; `ExecuteNonQuery`, `ExecuteScalar`, `ExecuteReader` | Per statement |
| `DbParameter` | A named or positional value sent beside the SQL ✅[^params] | Per execution |
| `DbDataReader` | Forward-only cursor over results | Until the rows are read |
| `DbTransaction` | A local, single-connection unit of work ✅[^tx] | Begin → Commit or Rollback |
| `DbProviderFactory` | Creates a provider's objects from provider-neutral code ✅[^factories] | Singleton |
| `DbDataSource` (.NET 7+) | Holds a connection string and hands out connections and commands ✅[^ds-src] | Singleton |

**Artifact** (lab, .NET 10.0.12 ✅[^lab]): a provider that overrides only the synchronous methods.
```text
OpenAsync returned IsCompleted=True; Open ran on the caller's thread: True
ExecuteNonQueryAsync IsCompleted=True result=1
after Dispose on a provider that does not override Dispose(bool): State=Open, Close called=False
```

## 2. Concept architecture

```
 your code ── DbProviderFactories.GetFactory("Microsoft.Data.SqlClient") ──► SqlClientFactory   (registered at startup)
     │            or a DbDataSource from DI
     ▼
 DbConnection.Open ──► provider: take a pooled physical connection, or create one
     │
 DbCommand (CommandText + DbParameterCollection, Transaction)
     │  ExecuteReader ──► DbDataReader.Read / GetFieldValue<T> / IsDBNull
     ▼
 DbConnection.Dispose ──► provider: reset and return to the pool; roll back a pending transaction
```

- **Registration.** On .NET (Core), configuration files do not register providers; call `DbProviderFactories.RegisterFactory` before `GetFactory`, a method that does not exist on .NET Framework ✅[^factories]. In the lab no invariant name was registered at start, and `GetFactory("Mini.Data")` threw `ArgumentException` until `RegisterFactory` was called ✅[^lab].
- **Base classes are hooks.** `DbConnection` declares `OpenAsync`, `BeginTransactionAsync`, `CloseAsync`, `DisposeAsync` and batching as virtual members with synchronous or "not supported" defaults ✅[^dbconn-src]; real I/O, pooling and protocol work are in the provider: `Open`, `Close`, `BeginDbTransaction`, `CreateDbCommand`, `ExecuteNonQuery`, `ExecuteScalar` and `ExecuteDbDataReader` are abstract, no line of `DbConnection.cs`, `DbCommand.cs`, `DbTransaction.cs` or `DbParameter.cs` mentions a pool, and the pool class `DbConnectionPool` sits in the source folders of the ODBC and OLE DB provider libraries, while the `System.Data.Common` project compiles only a pool-key class ✅[^base-src] ✅[^adonet-pool]. Settled on 2026-12-04 (T-205): this clause read "(analysis, ours, from the defaults above)" and was marked unverified; the pinned runtime source and docs now back it.

## 3. How it works

### 3.1 Async defaults
1. `DbConnection.OpenAsync` returns a canceled task for an already-canceled token; otherwise it calls `Open()` and returns `Task.CompletedTask`, or a faulted task on an exception ✅[^dbconn-src].
2. In the lab, `OpenAsync`, `ExecuteNonQueryAsync`, `ExecuteScalarAsync`, `ExecuteReaderAsync` and `BeginTransactionAsync` on a provider that did not override them all returned completed tasks, and `Open` ran on the calling thread ✅[^lab]. With a canceled token, `OpenAsync` returned a canceled task without calling `Open` ✅[^lab].
3. So `await connection.OpenAsync()` is only asynchronous if the provider overrides it; with a sync-only provider it blocks the caller for the whole open (analysis, ours) ✅[^dbconn-src] ✅[^lab].
4. `DisposeAsync` calls `Dispose()` and `CloseAsync` calls `Close()` by default ✅[^dbconn-src].

### 3.2 Dispose and Close
- `DbConnection` itself does not override `Dispose(bool)` ✅[^dbconn-src]. In the lab, disposing an open connection of a provider that did not override it left `State = Open` and never called `Close`; a provider whose `Dispose(bool)` calls `Close` was closed by `DisposeAsync` ✅[^lab].
- SqlClient returns the connection to the pool on `Close`, `Dispose` or `DisposeAsync` ✅[^pooling], and the ADO.NET pooling docs, written for the .NET Framework providers, say the same of a closed or disposed OLE DB or Oracle connection ✅[^adonet-pool]. A custom or wrapper provider must do the same itself (analysis, ours). Corrected on 2026-12-04 (T-205): this began "Real providers close on dispose: SqlClient returns …", a rule over every provider that the sources back only for these three.

### 3.3 Pooling (provider feature; SqlClient as the documented example)
Pooling is not in `System.Data.Common`: the base classes hold no pool code, and the ADO.NET docs, written for the .NET Framework providers, describe it per provider (OLE DB session pooling, the ODBC Driver Manager, the Oracle provider's own pool; SqlClient below) ✅[^base-src] ✅[^adonet-pool].

Actors: your code, the `SqlConnection` object (logical connection), the pool, and the physical network session.
1. `Open`/`OpenAsync` takes a usable physical connection from the matching pool; `Close`/`Dispose`/`DisposeAsync` returns it, and the pool resets session state before reuse ✅[^pooling].
2. Pooling is on by default ✅[^pooling].
3. **Pool key.** The connection-string text must match exactly, so a different keyword order creates a separate pool; the Windows identity, a `SqlCredential` instance and an access token are also part of the key ✅[^pooling].
4. **Size.** `Min Pool Size` 0, `Max Pool Size` 100; when all connections are in use, opens wait, and fail after `Connect Timeout` (15 s) ✅[^pooling].
5. **Cleanup.** Unused connections above the minimum are removed after about four to eight minutes; `ClearPool` and `ClearAllPools` empty pools ✅[^pooling].
6. **Scope.** Pools are per process; they are not shared between instances or containers ✅[^pooling].

`DbConnectionStringBuilder` in the lab: `"Server=db1;Database=shop"` and `"database=shop; server=db1"` gave strings that differ (`server=db1;database=shop` versus `database=shop;server=db1`) while `EquivalentTo` returned `True` ✅[^lab]. Under SqlClient's exact-text rule those would be two pools ✅[^pooling]; building every string from one place avoids that (analysis, ours).

### 3.4 Local transactions
1. `BeginTransaction` on the connection starts it; each command must have its `Transaction` property set ✅[^tx].
2. With SqlClient, executing a command without that property on a connection that has an active transaction throws ✅[^tx].
3. Closing or disposing the connection before `Commit` or `Rollback` rolls the transaction back ✅[^tx].
4. `Rollback` itself can throw `InvalidOperationException` if the connection is already closed or the server already rolled back ✅[^tx].
5. A local transaction is single-phase and limited to one connection; a distributed one is coordinated by a transaction monitor with two-phase commit ✅[^tx].
6. With an ambient `System.Transactions` transaction, SqlClient enlists by default (`Enlist=true`) and keeps the closed connection in a transaction-specific part of the pool until the transaction completes ✅[^pooling].
7. Savepoints are opt-in per provider: the base `DbTransaction` reported `SupportsSavepoints = False`, and `Save("sp1")` threw `NotSupportedException` ✅[^lab].

### 3.5 Parameters
1. Parameter values are treated as literal values, not as executable code, which guards against SQL injection and helps the server reuse query plans ✅[^params].
2. The placeholder syntax belongs to the provider: SqlClient `@name`; OleDb and ODBC positional `?`; OracleClient `:name` ✅[^params].
3. The provider type is inferred from the value's .NET type or from `DbType`; for SqlClient a string becomes `NVarChar`, which fails above 4,000 characters unless the type is set ✅[^params].
4. A database null is sent as `DBNull.Value`, not `null` ✅[^params].
5. `Direction` is `Input` by default; `Output`, `InputOutput` and `ReturnValue` exist for procedures ✅[^params].

### 3.6 Reading results
With `DataTableReader`, the `DbDataReader` in `System.Data` ✅[^lab]:
- `GetOrdinal("NAME")` found column `Name`: name lookup ignored case.
- For a null column, `IsDBNull` was `True`, the indexer returned `DBNull.Value` (not `null`), and both `GetString` and `GetFieldValue<string>` threw `InvalidCastException`.
- So check `IsDBNull` (or `IsDBNullAsync`) before typed getters (analysis, ours).

### 3.7 `DbDataSource` (.NET 7 and later)
1. A data source has an abstract `ConnectionString` and `CreateDbConnection`; `OpenConnection` creates and opens one and disposes it if opening fails ✅[^ds-src].
2. `CreateCommand` returns a wrapper around a command on a new connection; `ExecuteNonQuery` and `ExecuteScalar` open the connection, run, and close it in `finally`; readers run with `CommandBehavior.CloseConnection`; the connection is disposed with the command ✅[^ds-src].
3. Lab, with `DbProviderFactory.CreateDataSource` (type `DefaultDataSource`) ✅[^lab]:

| Step | Connections created | Opens | Closes | Disposes |
|---|---|---|---|---|
| `CreateCommand("noop")` | 1 | 0 | 0 | 0 |
| first `ExecuteNonQuery` | 1 | 1 | 1 | 0 |
| second `ExecuteNonQuery` | 1 | 2 | 2 | 0 |
| `ExecuteReader` (behaviour passed: `CloseConnection`) | 1 | 3 | closed when the reader was disposed (the counter went from 2 to 4: two `Close` calls) | 0 |
| command disposed | 1 | 3 | — | 1 |

4. The wrapper refuses `Connection` and `Transaction` (`NotSupportedException` in the lab) ✅[^ds-src] ✅[^lab], so a data-source command cannot join a transaction; use `OpenConnection` and `BeginTransaction` for that (analysis, ours).

### 3.8 Batching
`DbConnection.CanCreateBatch` is `false` and `CreateBatch` throws `NotSupportedException` unless the provider overrides them ✅[^dbconn-src] ✅[^lab].

## 4. Worked examples

### 4.1 A transfer between two accounts (SqlClient-shaped; not run)
```csharp
await using var conn = new SqlConnection(connectionString);       // from the pool on Open
await conn.OpenAsync(ct);
await using var tx = await conn.BeginTransactionAsync(ct);
await using var debit = conn.CreateCommand();
debit.Transaction = (SqlTransaction)tx;                            // required while a transaction is open
debit.CommandText = "UPDATE accounts SET balance = balance - @amount WHERE id = @from";
debit.Parameters.AddWithValue("@amount", 25.00m);
debit.Parameters.AddWithValue("@from", 1);
await debit.ExecuteNonQueryAsync(ct);
// … the credit command, built the same way …
await tx.CommitAsync(ct);
// an exception before CommitAsync: disposing tx and conn rolls back, then the connection returns to the pool
```
Each comment restates a documented rule: pooled open and return ✅[^pooling], the `Transaction` property requirement and rollback on close ✅[^tx], parameters as literal values ✅[^params]. The code itself was not run (no provider cached).

### 4.2 Pool exhaustion
A request handler opens a connection and forgets to dispose it on an error path. Under load, 100 connections are checked out (`Max Pool Size` default), the 101st `Open` waits, and after `Connect Timeout` (15 s) it fails ✅[^pooling]. The fix is disposal on every path, not a larger pool; SqlClient's own checklist says to check disposal before raising `Max Pool Size` ✅[^pooling].

## 5. Reference & invariants

| Member or setting | Default | Source |
|---|---|---|
| `DbConnection.OpenAsync` (not overridden) | Calls `Open()` synchronously | ✅[^dbconn-src] ✅[^lab] |
| `DbConnection.CanCreateBatch` | `false` | ✅[^dbconn-src] ✅[^lab] |
| `DbTransaction.SupportsSavepoints` | `false`; `Save` throws `NotSupportedException` | ✅[^lab] |
| `DbProviderFactories` registrations at start | none | ✅[^lab] |
| SqlClient `Pooling` / `Min Pool Size` / `Max Pool Size` | `true` / 0 / 100 | ✅[^pooling] |
| SqlClient `Connect Timeout` | 15 s | ✅[^pooling] |
| `DbParameter.Direction` | `Input` | ✅[^params] |
| Null parameter value | `DBNull.Value` | ✅[^params] |

**Invariants:**
- One transaction belongs to one connection ✅[^tx].
- A pooled connection is reused only from the pool whose key matches ✅[^pooling].
- A data-source command owns its connection ✅[^ds-src].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "`OpenAsync` never blocks" | Only if the provider overrides it; the base calls `Open` synchronously ✅[^dbconn-src] ✅[^lab] |
| "`Dispose` always closes" | The base class does not ✅[^dbconn-src] ✅[^lab]; SqlClient does ✅[^pooling], and the ADO.NET pooling docs for the .NET Framework providers say a closed or disposed OLE DB or Oracle connection goes back to the pool ✅[^adonet-pool]; the lab's provider, which does not override `Dispose(bool)`, stayed open ✅[^lab]. Corrected on 2026-12-04 (T-205): this cell read "The base class does not; providers do", a rule over every provider that the sources back only for these three |
| "Keep one connection open for the app's life to save time" | Open late and dispose early; the pool does the reuse ✅[^pooling] |
| "Two equivalent connection strings share a pool" | SqlClient needs the exact text ✅[^pooling]; `EquivalentTo` is true while the strings differ ✅[^lab] |
| "Pass `null` for a database null" | Use `DBNull.Value` ✅[^params] |
| "`reader["col"]` is `null` for NULL" | It is `DBNull.Value`; typed getters throw ✅[^lab] |
| Building SQL by string concatenation | Parameters keep values out of the code path ✅[^params] |
| Raising `Max Pool Size` on timeouts | Check disposal, query time and blocking first ✅[^pooling] |

| Choice | Gains | Costs |
|---|---|---|
| Raw ADO.NET | Full control, no mapping layer | Manual mapping and disposal (analysis, ours) |
| `DbProviderFactory` code | Provider-neutral ✅[^factories] | SQL dialect still differs; placeholder syntax differs ✅[^params] |
| `DbDataSource` | One object to register; commands manage connections ✅[^ds-src] | Its commands cannot take a transaction ✅[^ds-src] ✅[^lab] |

## References
- `research/dotnet/adonet-2026-12-04/` ([README](../../../research/dotnet/adonet-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, offline: `adonet.cs`, a do-nothing provider that checks `System.Data.Common` defaults and `DataTableReader`; output `out-adonet.txt`. No real provider ran. [^lab]
- [SQL Server connection pooling with Microsoft.Data.SqlClient](https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling) — Microsoft, 2026-09-16. Rank 1. Backs: Summary, §1, §3.2, §3.3, §3.4, §4, §5, §6. [^pooling]
- [Local Transactions (ADO.NET)](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/local-transactions) — Microsoft, 2026-10-23. Rank 1. Backs: Summary, §1, §3.4, §4.1, §5. [^tx]
- [Configuring parameters and parameter data types](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/configuring-parameters-and-parameter-data-types) — Microsoft, 2026-10-19. Rank 1. Backs: Summary (also placeholder syntax and parameter types per provider, lines 30 and 41 of the source, read 2026-12-04 from `dotnet/docs` at commit `f513795f04edb537bf69455627736ac5c6eb3d93`, excerpt `research/_audit/t201-sources-2026-12-04/t205/docs-adonet-configuring-parameters.txt`), §1, §3.5, §4.1, §5, §6. [^params]
- [Obtaining a DbProviderFactory](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/obtaining-a-dbproviderfactory) — Microsoft, 2026-10-19. Rank 1. Backs: Summary, §1, §2, §6. [^factories]
- [DbConnection.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Data.Common/src/System/Data/Common/DbConnection.cs) — .NET runtime team, 2025. Rank 1. Backs: Summary, §2, §3.1, §3.2, §3.8, §5, §6. [^dbconn-src]
- [DbDataSource.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Data.Common/src/System/Data/Common/DbDataSource.cs) — .NET runtime team, 2025. Rank 1. Backs: §1, §3.7, §5, §6. [^ds-src]
- [`System.Data.Common` base classes at v10.0.12](https://github.com/dotnet/runtime/tree/v10.0.12/src/libraries/System.Data.Common/src/System/Data/Common): `DbConnection.cs`, `DbCommand.cs`, `DbTransaction.cs`, `DbParameter.cs`, and [`System.Data.Common.csproj`](https://github.com/dotnet/runtime/blob/v10.0.12/src/libraries/System.Data.Common/src/System.Data.Common.csproj) — .NET runtime team, 2026 (tag `v10.0.12`, commit `4271d88e0aebf3d04f188f1334c2220d80555ef6`, read 2026-12-04; excerpts `research/_audit/t201-sources-2026-12-04/t205/runtime-*.txt`). Rank 1. Backs: Summary, §2, §3.3: `Open`, `Close`, `BeginDbTransaction`, `CreateDbCommand`, `ExecuteNonQuery`, `ExecuteScalar`, `ExecuteDbDataReader`, `Commit`, `Rollback` and the parameter's `DbType`, `Direction`, `ParameterName` and `Value` are abstract; `DbTransaction.Dispose(bool)` is empty; no line of the four files mentions a pool; the project compiles only a pool-key class (`DbConnectionPoolKey.cs`), and `DbConnectionPool.cs` sits in the ODBC and OLE DB libraries. [^base-src]
- [Connection Pooling (ADO.NET)](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/connection-pooling) and [OLE DB, ODBC, and Oracle Connection Pooling](https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/ole-db-odbc-and-oracle-connection-pooling) — Microsoft, 2025, read 2026-12-04 from `dotnet/docs` at commit `f513795f04edb537bf69455627736ac5c6eb3d93` (excerpts `research/_audit/t201-sources-2026-12-04/t205/docs-adonet-connection-pooling.txt`, `docs-adonet-oledb-odbc-oracle-pooling.txt`). Rank 1. The pages describe the .NET Framework data providers. Backs: Summary, §2, §3.2, §3.3, §6: pooling is handled differently by each data provider (`connection-pooling.md:9`); OLE DB pools through OLE DB session pooling, ODBC through the ODBC Driver Manager, Oracle in the provider (`ole-db-odbc-and-oracle-connection-pooling.md:13`, `:27`, `:33`); closing or disposing returns an OLE DB or Oracle connection to the pool (`:21`, `:47`). [^adonet-pool]

## Related
- `dotnet/data/ado-net.md` — the concept doc distilled from this deep dive.
- `ef-core/` — Entity Framework Core, which builds on these providers.
- `dotnet/errors-and-resources/disposal-and-finalization.md` — `using` and `await using`.
- `dotnet/async/tasks-and-async-await.md` — what a completed task means for `await`.
