// Startup-migration probe (tracker item T-107). Usage: Migr <migrate|migrate-in-tx|ensure-then-migrate|sql "<statement>"|state>
// The database is MIGR_DB (see AppDb.cs). Prints what happened; never prints timings.
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Migr;

var mode = args.Length > 0 ? args[0] : "migrate";
var who = Environment.GetEnvironmentVariable("MIGR_WHO") ?? "app";
try
{
    using var db = new AppDb();
    switch (mode)
    {
        case "migrate":
            Console.WriteLine($"[{who}] pending before: {string.Join(", ", db.Database.GetPendingMigrations())}");
            db.Database.Migrate();
            Console.WriteLine($"[{who}] Migrate() returned; applied: {string.Join(", ", db.Database.GetAppliedMigrations())}");
            break;
        case "migrate-in-tx":
            using (var tx = db.Database.BeginTransaction())
            {
                db.Database.Migrate();
                tx.Commit();
            }
            Console.WriteLine($"[{who}] Migrate() inside an explicit transaction returned");
            break;
        case "ensure-then-migrate":
            Console.WriteLine($"[{who}] EnsureCreated() = {db.Database.EnsureCreated()}");
            db.Database.Migrate();
            Console.WriteLine($"[{who}] Migrate() returned");
            break;
        case "sql":
            using (var c = new SqliteConnection(Environment.GetEnvironmentVariable("MIGR_DB") ?? "Data Source=app.db"))
            {
                c.Open();
                using var cmd = c.CreateCommand(); cmd.CommandText = args[1];
                Console.WriteLine($"[{who}] {args[1]} -> rows affected: {cmd.ExecuteNonQuery()}");
            }
            break;
        case "state":
            break;
        default:
            Console.WriteLine("unknown mode"); return 2;
    }
}
catch (Exception e)
{
    Console.WriteLine($"[{who}] {e.GetType().FullName}: {e.Message}");
    return 1;
}

// Print the tables, the history and the lock rows straight from SQLite.
var cs = Environment.GetEnvironmentVariable("MIGR_DB") ?? "Data Source=app.db";
using (var c = new SqliteConnection(cs))
{
    c.Open();
    Dump(c, "tables", "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name");
    if (Exists(c, "__EFMigrationsHistory")) Dump(c, "__EFMigrationsHistory", "SELECT MigrationId || ' | ' || ProductVersion FROM __EFMigrationsHistory");
    if (Exists(c, "__EFMigrationsLock")) Dump(c, "__EFMigrationsLock rows", "SELECT * FROM __EFMigrationsLock");
    if (Exists(c, "Blogs")) Dump(c, "Blogs columns", "SELECT name || ' ' || type FROM pragma_table_info('Blogs')");
}
SqliteConnection.ClearAllPools();
return 0;

void Dump(SqliteConnection c, string title, string sql)
{
    using var cmd = c.CreateCommand(); cmd.CommandText = sql;
    using var r = cmd.ExecuteReader();
    var rows = new List<string>();
    while (r.Read()) rows.Add(string.Join(" | ", Enumerable.Range(0, r.FieldCount).Select(i => r.IsDBNull(i) ? "NULL" : r.GetValue(i).ToString())));
    Console.WriteLine($"[{who}] {title}: {(rows.Count == 0 ? "(none)" : string.Join("; ", rows))}");
}
bool Exists(SqliteConnection c, string table)
{
    using var cmd = c.CreateCommand(); cmd.CommandText = "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = $n";
    cmd.Parameters.AddWithValue("$n", table);
    return (long)cmd.ExecuteScalar()! > 0;
}
