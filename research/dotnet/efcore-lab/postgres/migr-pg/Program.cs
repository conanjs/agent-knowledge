// Startup-migration probe on PostgreSQL (tracker item T-175).
// Usage: MigrPg <migrate|migrate-to <migration>|reset|sql "<statement>"|locks|state>
// The database is MIGR_DB (see AppDb.cs). Prints what happened; never prints timings.
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Migrations;
using Migr;
using Npgsql;

var mode = args.Length > 0 ? args[0] : "migrate";
var who = AppDb.Who;
var cs = AppDb.ConnectionString;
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
            // Drop and recreate the (empty) database named in MIGR_DB, from the maintenance database.
            var name = new NpgsqlConnectionStringBuilder(cs).Database!;
            await using (var c = new NpgsqlConnection(new NpgsqlConnectionStringBuilder(cs) { Database = "postgres" }.ConnectionString))
            {
                await c.OpenAsync();
                await new NpgsqlCommand($"DROP DATABASE IF EXISTS \"{name}\" WITH (FORCE)", c).ExecuteNonQueryAsync();
                await new NpgsqlCommand($"CREATE DATABASE \"{name}\"", c).ExecuteNonQueryAsync();
            }
            Console.WriteLine($"[{who}] database {name} dropped and created empty");
            return 0;
        case "sql":
            await using (var c = new NpgsqlConnection(cs))
            {
                await c.OpenAsync();
                Console.WriteLine($"[{who}] {args[1]} -> rows affected: {await new NpgsqlCommand(args[1], c).ExecuteNonQueryAsync()}");
            }
            return 0;
        case "locks":
            // Every other client session on this database, with the lock it holds or waits for on the history table.
            await using (var c = new NpgsqlConnection(cs))
            {
                await c.OpenAsync();
                await Dump(c, "sessions (application_name | state | wait_event_type:wait_event | lock on __EFMigrationsHistory, granted | query)", """
                    SELECT a.application_name, a.state, coalesce(a.wait_event_type || ':' || a.wait_event, '-'),
                           coalesce(l.mode || ', granted=' || l.granted, '-'), left(regexp_replace(a.query, '\s+', ' ', 'g'), 70)
                    FROM pg_stat_activity a
                    LEFT JOIN pg_locks l ON l.pid = a.pid AND l.locktype = 'relation' AND l.relation = to_regclass('"__EFMigrationsHistory"')
                    WHERE a.datname = current_database() AND a.pid <> pg_backend_pid() AND a.backend_type = 'client backend'
                    ORDER BY a.application_name, l.granted DESC
                    """);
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
    Console.WriteLine($"[{who}] {e.GetType().FullName}: {(e is PostgresException p ? $"{p.SqlState}: {p.MessageText}" : e.Message)}");
    for (var x = e.InnerException; x is not null; x = x.InnerException)
        Console.WriteLine($"[{who}]   inner {x.GetType().FullName}: {x.Message}");
    return 1;
}

// Print the history and the Blogs columns straight from PostgreSQL.
await using (var c = new NpgsqlConnection(cs))
{
    await c.OpenAsync();
    await Dump(c, "__EFMigrationsHistory", """SELECT "MigrationId" || ' | ' || "ProductVersion" FROM "__EFMigrationsHistory" ORDER BY 1""", "42P01");
    await Dump(c, "Blogs columns", """SELECT column_name || ' ' || data_type FROM information_schema.columns WHERE table_name = 'Blogs' ORDER BY ordinal_position""");
}
return 0;

async Task Dump(NpgsqlConnection c, string title, string sql, string? missingTableState = null)
{
    var rows = new List<string>();
    try
    {
        await using var r = await new NpgsqlCommand(sql, c).ExecuteReaderAsync();
        while (await r.ReadAsync()) rows.Add(string.Join(" | ", Enumerable.Range(0, r.FieldCount).Select(i => r.IsDBNull(i) ? "NULL" : r.GetValue(i).ToString())));
    }
    catch (PostgresException e) when (e.SqlState == missingTableState) { rows.Add("(no table)"); }
    Console.WriteLine($"[{who}] {title}: {(rows.Count == 0 ? "(none)" : "\n    " + string.Join("\n    ", rows))}");
}
