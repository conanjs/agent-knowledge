// Startup-migration probe on SQL Server (tracker item T-182), the SQL Server build of ../../postgres/migr-pg.
// Usage: MigrSs <migrate|migrate-to <migration>|reset|drop|sql "<batch>"|run-script <file>|hold-lock <seconds>|locks|version|state>
// The database is MIGR_DB (see AppDb.cs). Prints what happened; never prints timings or the connection string.
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Migr;

var mode = args.Length > 0 ? args[0] : "migrate";
var who = AppDb.Who;
var cs = AppDb.ConnectionString;
var dbName = new SqlConnectionStringBuilder(cs).InitialCatalog;
string Master() => new SqlConnectionStringBuilder(cs) { InitialCatalog = "master" }.ConnectionString;
try
{
    switch (mode)
    {
        case "migrate":
            Console.WriteLine($"[{who}] process id {Environment.ProcessId}: calling Database.Migrate()");
            using (var db = new AppDb()) db.Database.Migrate();
            Console.WriteLine($"[{who}] Migrate() returned");
            break;
        case "migrate-to":
            using (var db = new AppDb()) db.GetService<IMigrator>().Migrate(args[1]);
            Console.WriteLine($"[{who}] Migrate(\"{args[1]}\") returned");
            break;
        case "reset":
        case "drop":
            // Drop the database named in MIGR_DB (ending its sessions) and, for reset, create it empty, from master.
            await using (var c = new SqlConnection(Master()))
            {
                await c.OpenAsync();
                await new SqlCommand($"IF DB_ID(N'{dbName}') IS NOT NULL BEGIN ALTER DATABASE [{dbName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [{dbName}]; END", c).ExecuteNonQueryAsync();
                if (mode == "reset") await new SqlCommand($"CREATE DATABASE [{dbName}]", c).ExecuteNonQueryAsync();
            }
            Console.WriteLine(mode == "reset" ? $"[{who}] database {dbName} dropped and created empty" : $"[{who}] database {dbName} dropped (does not exist now)");
            return 0;
        case "sql":
            await using (var c = new SqlConnection(cs))
            {
                await c.OpenAsync();
                Console.WriteLine($"[{who}] {args[1]} -> rows affected: {await new SqlCommand(args[1], c).ExecuteNonQueryAsync()}");
            }
            return 0;
        case "run-script":
            // A script from `dotnet ef migrations script`: batches separated by lines that hold only GO, run in order on one
            // connection, as sqlcmd would.
            await using (var c = new SqlConnection(cs))
            {
                await c.OpenAsync();
                var batches = System.Text.RegularExpressions.Regex.Split(await File.ReadAllTextAsync(args[1]), @"^\s*GO\s*$",
                    System.Text.RegularExpressions.RegexOptions.Multiline).Where(b => b.Trim().Length > 0).ToList();
                c.InfoMessage += (_, e) => Console.WriteLine($"[{who}]   server message: {e.Message}");
                var affected = 0;
                foreach (var batch in batches) { var n = await new SqlCommand(batch, c).ExecuteNonQueryAsync(); if (n > 0) affected += n; }
                Console.WriteLine($"[{who}] {batches.Count} batches ran without error; rows affected in total: {affected}");
            }
            break;
        case "hold-lock":
            // Another session takes the application lock EF Core's SQL Server migrator uses (same resource, owner and mode,
            // from SqlServerHistoryRepository.cs at v10.0.15) and keeps its connection open for <seconds>.
            await using (var c = new SqlConnection(cs))
            {
                await c.OpenAsync();
                var r = await new SqlCommand("DECLARE @result int; EXEC @result = sp_getapplock @Resource = '__EFMigrationsLock', @LockOwner = 'Session', @LockMode = 'Exclusive'; SELECT @result", c).ExecuteScalarAsync();
                Console.WriteLine($"[{who}] process id {Environment.ProcessId}: sp_getapplock returned {r}; holding the lock for {args[1]} s");
                await Task.Delay(int.Parse(args[1]) * 1000);
            }
            Console.WriteLine($"[{who}] connection closed");
            return 0;
        case "locks":
            // Every other user session on this database, with the application lock it holds or waits for and the batch
            // the client sent last (sys.dm_exec_input_buffer: the running batch, or the last one for an idle session).
            await using (var c = new SqlConnection(cs))
            {
                await c.OpenAsync();
                await Dump(c, "sessions (program_name | session status | request status:wait_type | application lock: mode, status, resource | open transactions | client batch)", """
                    SELECT s.program_name, s.status, ISNULL(r.status + ':' + ISNULL(r.wait_type, '-'), '-'),
                           ISNULL(l.request_mode + ', ' + l.request_status + ', ' + RTRIM(l.resource_description), '-'),
                           s.open_transaction_count,
                           LEFT(LTRIM(REPLACE(REPLACE(REPLACE(ISNULL(ib.event_info, '-'), CHAR(13), ' '), CHAR(10), ' '), '  ', ' ')), 100)
                    FROM sys.dm_exec_sessions s
                    LEFT JOIN sys.dm_exec_requests r ON r.session_id = s.session_id
                    LEFT JOIN sys.dm_tran_locks l ON l.request_session_id = s.session_id AND l.resource_type = 'APPLICATION'
                    OUTER APPLY sys.dm_exec_input_buffer(s.session_id, NULL) ib
                    WHERE s.database_id = DB_ID() AND s.session_id <> @@SPID AND s.is_user_process = 1
                    ORDER BY s.program_name, l.request_status
                    """);
            }
            return 0;
        case "version":
            await using (var c = new SqlConnection(Master()))
            {
                await c.OpenAsync();
                await Dump(c, "SELECT @@VERSION", "SELECT @@VERSION");
                await Dump(c, "SERVERPROPERTY ProductVersion | ProductLevel | ProductUpdateLevel | Edition | EngineEdition", "SELECT CONCAT_WS(' | ', " + string.Join(", ", new[] { "ProductVersion", "ProductLevel", "ProductUpdateLevel", "Edition", "EngineEdition" }.Select(p => $"CAST(SERVERPROPERTY('{p}') AS nvarchar(128))")) + ")");
                await Dump(c, "LOCK_TIMEOUT of a new session (-1 = wait without limit)", "SELECT @@LOCK_TIMEOUT");
            }
            return 0;
        case "state":
            break;
        default:
            Console.WriteLine("unknown mode"); return 2;
    }
}
catch (Exception e)
{
    Console.WriteLine($"[{who}] {e.GetType().FullName}: {(e is SqlException s ? $"Number {s.Number}: {s.Message}" : e.Message)}");
    for (var x = e.InnerException; x is not null; x = x.InnerException)
        Console.WriteLine($"[{who}]   inner {x.GetType().FullName}: {(x is SqlException si ? $"Number {si.Number}: {si.Message}" : x.Message)}");
    return 1;
}

// Print the history and the Blogs columns straight from SQL Server.
await using (var c = new SqlConnection(cs))
{
    await c.OpenAsync();
    await Dump(c, "__EFMigrationsHistory", "SELECT MigrationId + ' | ' + ProductVersion FROM __EFMigrationsHistory ORDER BY 1", 208);
    await Dump(c, "Blogs columns", "SELECT COLUMN_NAME + ' ' + DATA_TYPE FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'Blogs' ORDER BY ORDINAL_POSITION");
}
return 0;

async Task Dump(SqlConnection c, string title, string sql, int? missingTableNumber = null)
{
    var rows = new List<string>();
    try
    {
        await using var r = await new SqlCommand(sql, c).ExecuteReaderAsync();
        while (await r.ReadAsync()) rows.Add(string.Join(" | ", Enumerable.Range(0, r.FieldCount).Select(i => r.IsDBNull(i) ? "NULL" : r.GetValue(i).ToString())));
    }
    catch (SqlException e) when (e.Number == missingTableNumber) { rows.Add("(no table)"); }
    Console.WriteLine($"[{who}] {title}: {(rows.Count == 0 ? "(none)" : "\n    " + string.Join("\n    ", rows))}");
}
