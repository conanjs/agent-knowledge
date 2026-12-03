# Sources for T-92 (retrieved 2026-12-04)

Dates are each page's `ms.date` / `updated_at`. Quotes are short excerpts.

1. **SQL Server connection pooling with Microsoft.Data.SqlClient** — https://learn.microsoft.com/en-us/sql/connect/ado-net/sql-server-connection-pooling (ms.date 2026-09-16, updated 2026-10-27)
   - "`SqlConnection.Open` or `OpenAsync` checks a pool for a usable connection. `Close`, `Dispose`, or `DisposeAsync` returns it to the pool"; the pool resets session state on reuse. "Pooling is enabled by default."
   - "Open late, dispose early, and let the pool manage physical connections. Don't keep one `SqlConnection` open globally."
   - Pool key: connection string text "must match exactly. Keyword order differences create separate pools"; Windows identity, `SqlCredential` instance, access token, callback are part of the key.
   - `Pooling` true, `Min Pool Size` 0, `Max Pool Size` 100, `Connect Timeout` 15 s; when all are in use, "later opens wait"; past `Connect Timeout` "the open fails".
   - Idle connections above `Min Pool Size` removed after "about four to eight minutes" (implementation behavior).
   - `ClearPool`, `ClearAllPools`; enlisted connections kept in a transaction-specific subdivision until the transaction completes.
   - "Connection pools are local to the application process."
2. **Local Transactions (ADO.NET)** — https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/local-transactions (ms.date 2026-10-23)
   - Local = single-phase, handled by the database; distributed = coordinated by a transaction monitor (two-phase commit).
   - `BeginTransaction`, then set each command's `Transaction`; "If a command is executed on a connection with an active transaction, and the `Transaction` object has not been assigned to the `Transaction` property of the `Command` object, an exception is thrown." (SqlClient example)
   - "If the connection is closed or disposed before either the Commit or Rollback methods have been executed, the transaction is rolled back."
   - `Rollback` can throw `InvalidOperationException` if the connection is closed or the transaction was already rolled back on the server.
   - `DbTransaction` for provider-independent code; "The scope of the transaction is limited to the connection."
3. **Configuring parameters and parameter data types** — https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/configuring-parameters-and-parameter-data-types (ms.date 2026-10-19)
   - "parameter input is treated as a literal value, not as executable code"; guards against SQL injection; helps plan reuse.
   - Placeholders: SqlClient `@name`; OleDb and Odbc positional `?`; OracleClient `:name`.
   - Provider type inferred from the `Value`'s .NET type or `DbType`; string → `NVarChar` fails over 4000 characters unless `SqlDbType` is set.
   - "When you send a null parameter value to the server, you must specify DBNull, not `null`".
   - `ParameterDirection`: Input (default), InputOutput, Output, ReturnValue.
4. **Obtaining a DbProviderFactory** — https://learn.microsoft.com/en-us/dotnet/framework/data/adonet/obtaining-a-dbproviderfactory (ms.date 2026-10-19)
   - "On modern .NET, configuration files don't register provider factories. Before you call `GetFactory`, call `RegisterFactory`"; `RegisterFactory` "isn't available on .NET Framework".
   - `GetFactoryClasses` returns a `DataTable` named `DbProviderFactories`.
5. **DbConnection.cs (release/10.0)** — https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Data.Common/src/System/Data/Common/DbConnection.cs
   - `OpenAsync`: canceled token → `Task.FromCanceled`; else `Open();` then `Task.CompletedTask`; exception → `Task.FromException`.
   - `BeginDbTransactionAsync`: wraps `BeginDbTransaction` in a `ValueTask`.
   - `public virtual bool CanCreateBatch => false;` `protected virtual DbBatch CreateDbBatch() => throw new NotSupportedException();`
   - `DisposeAsync`: `Dispose(); return default;`. `CloseAsync`: `Close();`.
   - The file does not override `Dispose(bool)`.
6. **DbDataSource.cs (release/10.0)** — https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Data.Common/src/System/Data/Common/DbDataSource.cs
   - Abstract `ConnectionString` and `CreateDbConnection`; `OpenDbConnection` creates, opens, disposes on failure.
   - `CreateDbCommand` → `new DbCommandWrapper(CreateDbConnection().CreateCommand())`; `ExecuteNonQuery`/`ExecuteScalar` open, run, close in `finally`; readers use `behavior | CommandBehavior.CloseConnection`; the connection is disposed with the command.
   - The wrapper's `DbConnection` and `DbTransaction` accessors throw (`NotSupportedOnDataSourceCommand`).
