# ADO.NET base classes lab, 2026-12-04 (T-92)

Probe behind `[^lab]` in `knowledge/dotnet/data/ado-net.md` and `knowledge/dotnet/data/ado-net-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime 10.0.12
(`dotnet-info-windows.txt`).

**No download.** `nuget.config` clears every package source and `NuGetAudit=false`. The NuGet global-packages folder
(`%USERPROFILE%\.nuget\packages`) does not exist on this machine, so no real provider (Microsoft.Data.Sqlite,
Microsoft.Data.SqlClient, Npgsql) was available. The probe uses only `System.Data.Common` and `System.Data` from the
`Microsoft.NETCore.App` 10.0.12 shared framework.

## What `adonet.cs` does

It defines **Mini**, a do-nothing provider (`MiniFactory`, `MiniConnection`, `MiniCommand`, `MiniTransaction`,
`MiniParameter`, `MiniParameterCollection`) that only counts calls. Mini has no database, no pool and no real
transactions, so the probe says nothing about what a real database does. It checks what the **base classes** do
when a provider does not override a member:

| Section | Check |
|---|---|
| 1 | `DbProviderFactories.GetFactory` before and after `RegisterFactory`; invariant names registered at start |
| 2 | `OpenAsync`, `ExecuteNonQueryAsync`, `ExecuteScalarAsync`, `ExecuteReaderAsync`, `BeginTransactionAsync` not overridden: completed on return, on the caller's thread; `OpenAsync` with a canceled token; `DbTransaction.SupportsSavepoints` and `Save` |
| 3 | `Dispose` and `DisposeAsync` with and without a provider `Dispose(bool)` that calls `Close` |
| 4 | `CanCreateBatch` and `CreateBatch` defaults |
| 5 | `DbProviderFactory.CreateDataSource` default: the command wrapper's connection use per execution, `CommandBehavior.CloseConnection` for readers, `Connection`/`Transaction` access |
| 6 | `DbConnectionStringBuilder`: key case, quoting of `;` and `'`, key order versus `EquivalentTo`, a malformed string |
| 7 | `DataTableReader` (the `DbDataReader` in `System.Data`): `GetOrdinal` case, `DBNull.Value`, `GetString` and `GetFieldValue<string>` on a null |

`MiniConnection.Open` sleeps 50 ms and `MiniCommand.ExecuteNonQuery` 20 ms, only so that "returned already completed"
cannot be a coincidence; nothing is timed. The reader used in section 5 (`ClosingReader`) is part of Mini: it closes
the connection when the reader closes, as providers do for `CommandBehavior.CloseConnection`, and it calls `Close`
twice on dispose (closes went from 2 to 4), which is a quirk of Mini, not of the base class.

## Run (PowerShell 7, in this folder)

```powershell
$env:NuGetAudit = 'false'
dotnet run adonet.cs 2>&1 | Tee-Object out-adonet.txt      # under 1 minute; builds under %TEMP%\dotnet\runfile
cmd /c "dotnet --info > dotnet-info-windows.txt 2>&1"
```

## Not run, and what it would need

| Check | Needs |
|---|---|
| Real pooling: physical versus pooled opens, pool per exact connection string, `Max Pool Size` wait and timeout | `Microsoft.Data.SqlClient` and a SQL Server, or `Microsoft.Data.Sqlite` (with `SQLitePCLRaw.bundle_e_sqlite3`) for its own pool |
| Real transactions: rollback on dispose, a command without `Transaction` on a connection with one open | the same packages |
| Parameters sent to a server, `null` versus `DBNull.Value` | the same packages |
| `TransactionScope` enlistment | a provider that enlists (SqlClient) |

A `Microsoft.Data.Sqlite.Core` 10.0.15 package folder exists on this machine in an earlier lab's private package
folder (`D:\Company\labs-windows\round-1203\b2-t107\nuget`), outside `%USERPROFILE%\.nuget\packages`; it was not used,
because this lab was limited to the global-packages cache.
