#:package Microsoft.EntityFrameworkCore.SqlServer@10.0.15
#:property PublishAot=false
#:property Nullable=enable

// EF Core lab, SQL Server pass (tracker item T-182): the PostgreSQL probe (../postgres/pgprobe.cs) on SQL Server.
// Optimistic concurrency with no token, an application-managed [ConcurrencyCheck] token and a [Timestamp] byte[]
// property mapped to a rowversion column; DbUpdateConcurrencyException resolved by "client wins" (database values as
// the new originals), by "store wins" (ReloadAsync) and for deletes; SNAPSHOT and REPEATABLE READ without a token.
// Every scenario logs the SQL EF Core sends (LogTo, CommandExecuted and CommandError events). Durations in the log
// lines are replaced with "(_ms)": the lab ran next to other jobs, so no time is reported.
// Usage: SQLPROBE_DB="<SqlClient connection string>" dotnet run sqlprobe.cs   (the database it names is dropped and
// recreated). The connection string, which holds the lab's sa password, is read from the environment and never printed.

using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;

Lab.Cs = Environment.GetEnvironmentVariable("SQLPROBE_DB") ?? throw new InvalidOperationException("set SQLPROBE_DB");
Console.WriteLine("# sqlprobe concurrency");
Console.WriteLine($"runtime {Environment.Version} | EF Core {Ver(typeof(DbContext))} | " +
    $"Microsoft.EntityFrameworkCore.SqlServer {Ver(typeof(SqlServerDbContextOptionsExtensions))} | Microsoft.Data.SqlClient {Ver(typeof(SqlConnection))} | " +
    $"{System.Runtime.InteropServices.RuntimeInformation.OSDescription}");
await Scenarios.Concurrency();
return 0;

static string Ver(Type t) => FileVersionInfo.GetVersionInfo(t.Assembly.Location).ProductVersion?.Split('+')[0] ?? "?";

// ---------------------------------------------------------------- model
// An application-managed token (works on every provider) ...
public class Account
{
    public int Id { get; set; }
    public string Owner { get; set; } = "";
    public int Balance { get; set; }
    [ConcurrencyCheck] public Guid Version { get; set; }
}
// ... a database-generated row version: [Timestamp] byte[] maps to a SQL Server rowversion column ...
public class Doc
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    [Timestamp] public byte[] RowVersion { get; set; } = null!;
}
// ... and a table with no token at all (last write wins).
public class Note
{
    public int Id { get; set; }
    public string Text { get; set; } = "";
    public int Likes { get; set; }
}

public class LabCtx(string who = "probe") : DbContext
{
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Doc> Docs => Set<Doc>();
    public DbSet<Note> Notes => Set<Note>();
    protected override void OnConfiguring(DbContextOptionsBuilder b) => Lab.Configure(b, who);
}

// ---------------------------------------------------------------- logging and helpers
public static class Lab
{
    public static string Cs = "";
    static readonly Regex Ms = new(@"\([\d,.]+ms\)");

    /// The context's connection string with Application Name = sqlprobe-<who>, so sys.dm_exec_sessions shows which
    /// context a session serves.
    public static string For(string who) => new SqlConnectionStringBuilder(Cs) { ApplicationName = "sqlprobe-" + who }.ConnectionString;

    public static void Configure(DbContextOptionsBuilder b, string who) => b
        .UseSqlServer(For(who))
        .EnableSensitiveDataLogging()
        .LogTo(Write, (id, level) => id == RelationalEventId.CommandExecuted || id == RelationalEventId.CommandError
                                      || level >= LogLevel.Warning, DbContextLoggerOptions.Level | DbContextLoggerOptions.Id);

    static readonly object Gate = new();
    static void Write(string message)
    {
        lock (Gate)
            foreach (var line in Ms.Replace(message, "(_ms)").TrimEnd().Split('\n'))
                Console.WriteLine("    | " + line.TrimEnd('\r'));
    }

    public static void Head(string title) => Console.WriteLine($"\n== {title}");
    public static void Say(string text) { lock (Gate) Console.WriteLine("  " + text); }
    public static string Hex(byte[]? v) => v is null ? "null" : "0x" + Convert.ToHexString(v);

    /// Runs one batch on a separate SqlClient connection (outside EF Core) and returns the columns of each row.
    public static async Task<List<string>> Sql(string sql, string? database = null)
    {
        var csb = new SqlConnectionStringBuilder(For("check"));
        if (database is not null) csb.InitialCatalog = database;
        await using var c = new SqlConnection(csb.ConnectionString);
        await c.OpenAsync();
        await using var cmd = new SqlCommand(sql, c);
        await using var r = await cmd.ExecuteReaderAsync();
        var rows = new List<string>();
        do { while (await r.ReadAsync()) rows.Add(string.Join(" | ", Enumerable.Range(0, r.FieldCount).Select(i => r.IsDBNull(i) ? "NULL" : r.GetValue(i) is byte[] b ? Hex(b) : r.GetValue(i).ToString()))); }
        while (await r.NextResultAsync());
        if (rows.Count == 0) rows.Add($"rows affected: {r.RecordsAffected}");
        return rows;
    }

    public static void Chain(string who, Exception e)
    {
        Say($"{who}: is DbUpdateConcurrencyException = {e is DbUpdateConcurrencyException}; exception chain:");
        for (Exception? x = e; x is not null; x = x.InnerException)
            Say($"  {x.GetType().FullName}: {(x is SqlException s ? $"Number = {s.Number}, Message = {s.Message.Split('\n')[0].TrimEnd('\r')}" : x.Message)}");
    }
}

// ---------------------------------------------------------------- scenarios
public static class Scenarios
{
    static LabCtx New(string who = "probe") => new(who);
    static async Task<string> DbRowVersion(int id = 1) => (await Lab.Sql($"SELECT RowVersion FROM Docs WHERE Id = {id}"))[0];

    public static async Task Concurrency()
    {
        Lab.Head("C0 EnsureDeleted, EnsureCreated (the logged CREATE TABLE statements), seed one row per table");
        string db;
        using (var ctx = New())
        {
            db = ctx.Database.GetDbConnection().Database;
            await ctx.Database.EnsureDeletedAsync();
            await ctx.Database.EnsureCreatedAsync();
            ctx.Accounts.Add(new Account { Owner = "ana", Balance = 100, Version = Guid.NewGuid() });
            ctx.Notes.Add(new Note { Text = "first", Likes = 0 });
            var doc = new Doc { Title = "spec v1" };
            ctx.Docs.Add(doc);
            await ctx.SaveChangesAsync();
            Lab.Say($"Doc 1 RowVersion after insert, as EF Core read it back = {Lab.Hex(doc.RowVersion)}");
        }
        Lab.Say($"server: {(await Lab.Sql("SELECT @@VERSION"))[0].Split('\n')[0].TrimEnd('\r')}");
        Lab.Say($"database {db} (is_read_committed_snapshot_on | snapshot_isolation_state_desc | is_accelerated_database_recovery_on | IsOptimizedLockingOn): " +
                (await Lab.Sql($"SELECT is_read_committed_snapshot_on, snapshot_isolation_state_desc, is_accelerated_database_recovery_on, DATABASEPROPERTYEX(name, 'IsOptimizedLockingOn') FROM sys.databases WHERE name = '{db}'"))[0]);
        Lab.Say("columns of Docs in sys.columns (name | type | max_length | is_nullable):");
        foreach (var row in await Lab.Sql("SELECT c.name, t.name, c.max_length, c.is_nullable FROM sys.columns c JOIN sys.types t ON t.user_type_id = c.user_type_id WHERE c.object_id = OBJECT_ID('Docs') ORDER BY c.column_id"))
            Lab.Say("  " + row);
        Lab.Say($"RowVersion in the database = {await DbRowVersion()}; @@DBTS (the database's last-used rowversion) = {(await Lab.Sql("SELECT @@DBTS"))[0]}");

        Lab.Head("C1 no concurrency token: two contexts read Note 1, both write Likes = read value + 1");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var na = await a.Notes.SingleAsync(); var nb = await b.Notes.SingleAsync();
            na.Likes += 1; nb.Likes += 1;
            await a.SaveChangesAsync();
            await b.SaveChangesAsync();
            using var check = New();
            Lab.Say($"both saves succeeded; Likes in the database = {(await check.Notes.SingleAsync()).Likes} (two increments, one lost)");
        }

        Lab.Head("C2 application-managed token ([ConcurrencyCheck] Guid Version): two contexts edit Account 1");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var aa = await a.Accounts.SingleAsync(); var ab = await b.Accounts.SingleAsync();
            Lab.Say($"both read Balance = {aa.Balance}, Version = {aa.Version}");
            aa.Balance += 50; aa.Version = Guid.NewGuid();
            await a.SaveChangesAsync();
            Lab.Say("context A saved Balance + 50 with a new Version");
            ab.Balance -= 30; ab.Version = Guid.NewGuid();
            try { await b.SaveChangesAsync(); Lab.Say("context B saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e)
            {
                Lab.Say($"context B: {e.GetType().Name}: {e.Message}");
                var entry = e.Entries.Single();
                var dbv = await entry.GetDatabaseValuesAsync();
                Lab.Say($"entries = {e.Entries.Count}; current Balance = {entry.CurrentValues["Balance"]}, original Balance = {entry.OriginalValues["Balance"]}, database Balance = {dbv!["Balance"]}");
                // Resolve: re-apply B's intent (-30) on top of the database value, refresh the original token, retry.
                var dbBalance = (int)dbv["Balance"]!;
                entry.OriginalValues.SetValues(dbv);
                entry.CurrentValues["Balance"] = dbBalance - 30;
                entry.CurrentValues["Version"] = Guid.NewGuid();
                await b.SaveChangesAsync();
                using var check = New();
                Lab.Say($"retry succeeded; Balance in the database = {(await check.Accounts.SingleAsync()).Balance}");
            }
        }

        Lab.Head("C3 delete of a row another context changed ([ConcurrencyCheck] token)");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var aa = await a.Accounts.SingleAsync(); var ab = await b.Accounts.SingleAsync();
            aa.Owner = "ana (renamed)"; aa.Version = Guid.NewGuid();
            await a.SaveChangesAsync();
            b.Accounts.Remove(ab);
            try { await b.SaveChangesAsync(); Lab.Say("delete succeeded (unexpected)"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"{e.GetType().Name}: {e.Message}"); }
        }

        Lab.Head("C4 rowversion ([Timestamp] byte[] RowVersion): A saves twice, then B saves from its stale read and retries (client wins)");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var da = await a.Docs.SingleAsync(); var dB = await b.Docs.SingleAsync();
            Lab.Say($"both read RowVersion = {Lab.Hex(da.RowVersion)}; in the database = {await DbRowVersion()}");
            da.Title = "spec v2 (A)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved; the RowVersion it holds now = {Lab.Hex(da.RowVersion)}; in the database = {await DbRowVersion()}");
            da.Title = "spec v3 (A again)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved again with the RowVersion OUTPUT gave it; it holds now = {Lab.Hex(da.RowVersion)}");
            dB.Title = "spec v2 (B)";
            try { await b.SaveChangesAsync(); Lab.Say("context B saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e)
            {
                Lab.Say($"context B: {e.GetType().Name}: {e.Message}");
                var entry = e.Entries.Single();
                var values = await entry.GetDatabaseValuesAsync();
                Lab.Say($"entries = {e.Entries.Count}; current Title = '{entry.CurrentValues["Title"]}', original Title = '{entry.OriginalValues["Title"]}', database Title = '{values!["Title"]}'; " +
                        $"original RowVersion = {Lab.Hex((byte[])entry.OriginalValues["RowVersion"]!)}, database RowVersion = {Lab.Hex((byte[])values["RowVersion"]!)}");
                // Resolve: keep B's title (client wins), take the database values as the new originals, retry.
                entry.OriginalValues.SetValues(values);
                await b.SaveChangesAsync();
                Lab.Say($"retry succeeded; context B holds RowVersion = {Lab.Hex(dB.RowVersion)}");
            }
            using var check = New();
            var final = await check.Docs.AsNoTracking().SingleAsync();
            Lab.Say($"in the database: Title = '{final.Title}', RowVersion = {Lab.Hex(final.RowVersion)}");
        }

        Lab.Head("C5 rowversion changes on every UPDATE of the row, also one sent outside EF Core that changes no value");
        using (var a = New("A"))
        {
            var da = await a.Docs.SingleAsync();
            Lab.Say($"context A read RowVersion = {Lab.Hex(da.RowVersion)}");
            Lab.Say($"another connection: UPDATE Docs SET Title = Title -> {(await Lab.Sql("UPDATE Docs SET Title = Title"))[0]}; RowVersion now = {await DbRowVersion()}, Title unchanged = '{(await Lab.Sql("SELECT Title FROM Docs WHERE Id = 1"))[0]}'");
            da.Title = "spec v4 (A)";
            try { await a.SaveChangesAsync(); Lab.Say("context A saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"context A: {e.GetType().Name}"); }
        }
        using (var a = New("A"))
        {
            a.Docs.AddRange(new Doc { Title = "two-in-one 1" }, new Doc { Title = "two-in-one 2" });
            await a.SaveChangesAsync();
            Lab.Say("two Docs inserted by one SaveChanges; RowVersion of each row (Id | RowVersion):");
            foreach (var row in await Lab.Sql("SELECT Id, RowVersion FROM Docs WHERE Title LIKE 'two-in-one%' ORDER BY Id")) Lab.Say("  " + row);
            var first = await a.Docs.OrderBy(d => d.Id).FirstAsync(d => d.Title == "two-in-one 1");
            first.Title = "two-in-one 1 (edited)";
            await a.SaveChangesAsync();
            Lab.Say("after updating only the first of them (Id | RowVersion):");
            foreach (var row in await Lab.Sql("SELECT Id, RowVersion FROM Docs WHERE Title LIKE 'two-in-one%' ORDER BY Id")) Lab.Say("  " + row);
            Lab.Say($"@@DBTS = {(await Lab.Sql("SELECT @@DBTS"))[0]}");
        }

        Lab.Head("C6 no token, SNAPSHOT isolation: context A reads Note 1 in a transaction, B updates it, A updates it");
        Lab.Say($"ALTER DATABASE [{db}] SET ALLOW_SNAPSHOT_ISOLATION ON -> {(await Lab.Sql($"ALTER DATABASE [{db}] SET ALLOW_SNAPSHOT_ISOLATION ON", "master"))[0]}");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            await using var tx = await a.Database.BeginTransactionAsync(IsolationLevel.Snapshot);
            var na = await a.Notes.SingleAsync();
            Lab.Say($"context A (SNAPSHOT) read Likes = {na.Likes}");
            var nb = await b.Notes.SingleAsync();
            nb.Likes += 1;
            await b.SaveChangesAsync();
            Lab.Say($"context B (no explicit transaction) saved Likes = {nb.Likes}");
            na.Likes += 1;
            try { await a.SaveChangesAsync(); Lab.Say("context A saved (unexpected)"); }
            catch (Exception e) { Lab.Chain("context A", e); }
            try { await tx.RollbackAsync(); Lab.Say("context A rolled back"); }
            catch (Exception e) { Lab.Say($"context A rollback: {e.GetType().Name}: {e.Message}"); }
            using var check = New();
            Lab.Say($"after A's transaction: Likes in the database = {(await check.Notes.SingleAsync()).Likes}");
        }

        Lab.Head("C7 rowversion conflict resolved by store wins: B reloads the entity (ReloadAsync) instead of retrying");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var da = await a.Docs.SingleAsync(d => d.Id == 1); var dB = await b.Docs.SingleAsync(d => d.Id == 1);
            da.Title = "spec v5 (A)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved Title = '{da.Title}', RowVersion = {Lab.Hex(da.RowVersion)}");
            dB.Title = "spec v5 (B)";
            try { await b.SaveChangesAsync(); Lab.Say("context B saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e)
            {
                Lab.Say($"context B: {e.GetType().Name}");
                var entry = e.Entries.Single();
                Lab.Say($"before ReloadAsync: state = {entry.State}, Title = '{dB.Title}', RowVersion = {Lab.Hex(dB.RowVersion)}");
                await entry.ReloadAsync();
                Lab.Say($"after ReloadAsync: state = {entry.State}, Title = '{dB.Title}', original Title = '{entry.OriginalValues["Title"]}', RowVersion = {Lab.Hex(dB.RowVersion)}");
                Lab.Say($"SaveChanges after the reload returned {await b.SaveChangesAsync()}");
            }
            using var check = New();
            Lab.Say($"in the database: Title = '{(await check.Docs.AsNoTracking().SingleAsync(d => d.Id == 1)).Title}'");
        }

        Lab.Head("C8 rowversion and DELETE: B deletes a row A changed, reloads and deletes again; then B updates a row A deleted");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var da = await a.Docs.SingleAsync(d => d.Id == 3); var dB = await b.Docs.SingleAsync(d => d.Id == 3);
            da.Title = "two-in-one 2 (A)";
            await a.SaveChangesAsync();
            b.Docs.Remove(dB);
            try { await b.SaveChangesAsync(); Lab.Say("context B deleted (unexpected)"); }
            catch (DbUpdateConcurrencyException e)
            {
                Lab.Say($"context B: {e.GetType().Name}: {e.Message}");
                var entry = e.Entries.Single();
                await entry.ReloadAsync();
                Lab.Say($"after ReloadAsync: state = {entry.State}, Title = '{dB.Title}'");
                b.Docs.Remove(dB);
                Lab.Say($"Remove and SaveChanges again: returned {await b.SaveChangesAsync()}");
            }
        }
        using (var a = New("A"))
        using (var b = New("B"))
        {
            var da = await a.Docs.SingleAsync(d => d.Id == 2); var dB = await b.Docs.SingleAsync(d => d.Id == 2);
            a.Docs.Remove(da);
            await a.SaveChangesAsync();
            Lab.Say("context A deleted Doc 2");
            dB.Title = "two-in-one 1 (B)";
            try { await b.SaveChangesAsync(); Lab.Say("context B saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e)
            {
                Lab.Say($"context B: {e.GetType().Name}");
                var entry = e.Entries.Single();
                Lab.Say($"GetDatabaseValuesAsync returned {((await entry.GetDatabaseValuesAsync()) is null ? "null" : "values")}");
                await entry.ReloadAsync();
                Lab.Say($"after ReloadAsync: state = {entry.State}");
            }
            Lab.Say($"Docs left (Id | Title): {string.Join("; ", await Lab.Sql("SELECT Id, Title FROM Docs ORDER BY Id"))}");
        }

        Lab.Head("C9 no token, REPEATABLE READ: context A reads Note 1 in a transaction, B's update waits for A's lock, A updates and commits");
        using (var a = New("A"))
        using (var b = New("B"))
        {
            await using var tx = await a.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
            var na = await a.Notes.SingleAsync();
            Lab.Say($"context A (REPEATABLE READ) read Likes = {na.Likes}");
            var nb = await b.Notes.SingleAsync();
            nb.Likes += 1;
            var bSave = Task.Run(() => b.SaveChangesAsync());
            await Task.Delay(2000); // a fixed pause, not a measurement
            Lab.Say($"after a fixed 2 s pause: context B's SaveChanges completed = {bSave.IsCompleted}");
            Lab.Say("blocked requests (program_name | blocked by | wait_type | wait_resource | command):");
            foreach (var row in await Lab.Sql("""
                SELECT s.program_name, bs.program_name, r.wait_type, r.wait_resource, r.command
                FROM sys.dm_exec_requests r JOIN sys.dm_exec_sessions s ON s.session_id = r.session_id
                LEFT JOIN sys.dm_exec_sessions bs ON bs.session_id = r.blocking_session_id
                WHERE r.blocking_session_id <> 0
                """)) Lab.Say("  " + row);
            na.Likes += 1;
            try { Lab.Say($"context A: SaveChanges returned {await a.SaveChangesAsync()}; context B's SaveChanges completed = {bSave.IsCompleted}"); }
            catch (Exception e) { Lab.Chain("context A", e); }
            try { await tx.CommitAsync(); Lab.Say("context A committed"); }
            catch (Exception e) { Lab.Say($"context A commit: {e.GetType().Name}: {e.Message}"); }
            try { Lab.Say($"context B: SaveChanges returned {await bSave} (Likes = {nb.Likes}, from its read before A's update)"); }
            catch (Exception e) { Lab.Chain("context B", e); }
            using var check = New();
            Lab.Say($"after both: Likes in the database = {(await check.Notes.SingleAsync()).Likes}");
        }
    }
}
