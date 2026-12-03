#:package Npgsql.EntityFrameworkCore.PostgreSQL@11.0.0
#:property PublishAot=false
#:property Nullable=enable

// Npgsql 11 copy of ../pgprobe.cs (tracker item T-181): only the package version on line 1 differs.
// EF Core lab, PostgreSQL pass (tracker item T-175): optimistic concurrency with no token, an application-managed
// [ConcurrencyCheck] token, PostgreSQL's xmin system column mapped as the row version ([Timestamp] uint, as the Npgsql
// provider documents), DbUpdateConcurrencyException with a retry, and a serialization failure under REPEATABLE READ.
// Every scenario logs the SQL EF Core sends (LogTo, CommandExecuted events). Durations in the log lines are replaced
// with "(_ms)": the lab ran next to other jobs, so no time is reported.
// Usage: dotnet run pgprobe.cs -- "<Npgsql connection string>"   (the database it names is dropped and recreated)

using System.ComponentModel.DataAnnotations;
using System.Data;
using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;
using Npgsql;

Lab.Cs = args.Length > 0 ? args[0] : "Host=127.0.0.1;Port=55481;Username=postgres;Database=efprobe";
Console.WriteLine("# pgprobe concurrency");
Console.WriteLine($"runtime {Environment.Version} | EF Core {Ver(typeof(DbContext))} | " +
    $"Npgsql.EntityFrameworkCore.PostgreSQL {Ver(typeof(NpgsqlDbContextOptionsBuilderExtensions))} | Npgsql {Ver(typeof(NpgsqlConnection))} | " +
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
// ... the xmin system column as the row version: a uint with [Timestamp] (Npgsql docs, "Concurrency Tokens") ...
public class Doc
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    [Timestamp] public uint Version { get; set; }
}
// ... and a table with no token at all (last write wins).
public class Note
{
    public int Id { get; set; }
    public string Text { get; set; } = "";
    public int Likes { get; set; }
}

public class LabCtx : DbContext
{
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Doc> Docs => Set<Doc>();
    public DbSet<Note> Notes => Set<Note>();
    protected override void OnConfiguring(DbContextOptionsBuilder b) => Lab.Configure(b);
}

// ---------------------------------------------------------------- logging and helpers
public static class Lab
{
    public static string Cs = "";
    static readonly Regex Ms = new(@"\([\d,.]+ms\)");

    public static void Configure(DbContextOptionsBuilder b) => b
        .UseNpgsql(Cs)
        .EnableSensitiveDataLogging()
        .LogTo(Write, (id, level) => id == RelationalEventId.CommandExecuted || id == RelationalEventId.CommandError
                                      || level >= LogLevel.Warning, DbContextLoggerOptions.Level | DbContextLoggerOptions.Id);

    static void Write(string message)
    {
        foreach (var line in Ms.Replace(message, "(_ms)").TrimEnd().Split('\n'))
            Console.WriteLine("    | " + line.TrimEnd('\r'));
    }

    public static void Head(string title) => Console.WriteLine($"\n== {title}");
    public static void Say(string text) => Console.WriteLine("  " + text);

    /// Runs one statement on a separate Npgsql connection (outside EF Core) and returns the first column of each row.
    public static async Task<List<string>> Sql(string sql)
    {
        await using var c = new NpgsqlConnection(Cs);
        await c.OpenAsync();
        await using var cmd = new NpgsqlCommand(sql, c);
        await using var r = await cmd.ExecuteReaderAsync();
        var rows = new List<string>();
        do { while (await r.ReadAsync()) rows.Add(string.Join(" | ", Enumerable.Range(0, r.FieldCount).Select(i => r.IsDBNull(i) ? "NULL" : r.GetValue(i).ToString()))); }
        while (await r.NextResultAsync());
        if (rows.Count == 0) rows.Add($"rows affected: {r.RecordsAffected}");
        return rows;
    }
}

// ---------------------------------------------------------------- scenarios
public static class Scenarios
{
    static LabCtx New() => new();

    public static async Task Concurrency()
    {
        Lab.Head("C0 EnsureDeleted, EnsureCreated (the logged CREATE TABLE statements), seed one row per table");
        using (var ctx = New())
        {
            await ctx.Database.EnsureDeletedAsync();
            await ctx.Database.EnsureCreatedAsync();
            ctx.Accounts.Add(new Account { Owner = "ana", Balance = 100, Version = Guid.NewGuid() });
            ctx.Notes.Add(new Note { Text = "first", Likes = 0 });
            ctx.Docs.Add(new Doc { Title = "spec v1" });
            await ctx.SaveChangesAsync();
        }
        Lab.Say($"server: {(await Lab.Sql("SELECT version()"))[0]}");
        Lab.Say("columns of \"Docs\" in pg_attribute (user columns and the xmin system column):");
        foreach (var row in await Lab.Sql("""SELECT attname, attnum, format_type(atttypid, atttypmod) FROM pg_attribute WHERE attrelid = '"Docs"'::regclass AND (attnum > 0 OR attname = 'xmin') AND NOT attisdropped ORDER BY attnum"""))
            Lab.Say("  " + row);

        Lab.Head("C1 no concurrency token: two contexts read Note 1, both write Likes = read value + 1");
        using (var a = New())
        using (var b = New())
        {
            var na = await a.Notes.SingleAsync(); var nb = await b.Notes.SingleAsync();
            na.Likes += 1; nb.Likes += 1;
            await a.SaveChangesAsync();
            await b.SaveChangesAsync();
            using var check = New();
            Lab.Say($"both saves succeeded; Likes in the database = {(await check.Notes.SingleAsync()).Likes} (two increments, one lost)");
        }

        Lab.Head("C2 application-managed token ([ConcurrencyCheck] Guid Version): two contexts edit Account 1");
        using (var a = New())
        using (var b = New())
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
                var db = await entry.GetDatabaseValuesAsync();
                Lab.Say($"entries = {e.Entries.Count}; current Balance = {entry.CurrentValues["Balance"]}, original Balance = {entry.OriginalValues["Balance"]}, database Balance = {db!["Balance"]}");
                // Resolve: re-apply B's intent (-30) on top of the database value, refresh the original token, retry.
                var dbBalance = (int)db["Balance"]!;
                entry.OriginalValues.SetValues(db);
                entry.CurrentValues["Balance"] = dbBalance - 30;
                entry.CurrentValues["Version"] = Guid.NewGuid();
                await b.SaveChangesAsync();
                using var check = New();
                Lab.Say($"retry succeeded; Balance in the database = {(await check.Accounts.SingleAsync()).Balance}");
            }
        }

        Lab.Head("C3 delete of a row another context changed ([ConcurrencyCheck] token)");
        using (var a = New())
        using (var b = New())
        {
            var aa = await a.Accounts.SingleAsync(); var ab = await b.Accounts.SingleAsync();
            aa.Owner = "ana (renamed)"; aa.Version = Guid.NewGuid();
            await a.SaveChangesAsync();
            b.Accounts.Remove(ab);
            try { await b.SaveChangesAsync(); Lab.Say("delete succeeded (unexpected)"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"{e.GetType().Name}: {e.Message}"); }
        }

        Lab.Head("C4 xmin as the row version ([Timestamp] uint Version): A saves twice, then B saves from its stale read and retries");
        using (var a = New())
        using (var b = New())
        {
            var da = await a.Docs.SingleAsync(); var db = await b.Docs.SingleAsync();
            Lab.Say($"both read Version = {da.Version}; xmin in the database = {(await Lab.Sql("SELECT xmin FROM \"Docs\""))[0]}");
            da.Title = "spec v2 (A)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved; the Version it holds now = {da.Version}; xmin in the database = {(await Lab.Sql("SELECT xmin FROM \"Docs\""))[0]}");
            da.Title = "spec v3 (A again)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved again with the Version RETURNING gave it; it holds now = {da.Version}");
            db.Title = "spec v2 (B)";
            try { await b.SaveChangesAsync(); Lab.Say("context B saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e)
            {
                Lab.Say($"context B: {e.GetType().Name}: {e.Message}");
                var entry = e.Entries.Single();
                var values = await entry.GetDatabaseValuesAsync();
                Lab.Say($"entries = {e.Entries.Count}; current Title = '{entry.CurrentValues["Title"]}', original Title = '{entry.OriginalValues["Title"]}', database Title = '{values!["Title"]}'; " +
                        $"original Version = {entry.OriginalValues["Version"]}, database Version = {values["Version"]}");
                // Resolve: keep B's title (client wins), take the database values as the new originals, retry.
                entry.OriginalValues.SetValues(values);
                await b.SaveChangesAsync();
                Lab.Say($"retry succeeded; context B holds Version = {db.Version}");
            }
            using var check = New();
            var final = await check.Docs.AsNoTracking().SingleAsync();
            Lab.Say($"in the database: Title = '{final.Title}', Version = {final.Version}");
        }

        Lab.Head("C5 xmin changes on every UPDATE of the row, also one sent outside EF Core that changes no value");
        using (var a = New())
        {
            var da = await a.Docs.SingleAsync();
            Lab.Say($"context A read Version = {da.Version}");
            Lab.Say($"another connection: UPDATE \"Docs\" SET \"Title\" = \"Title\" -> {(await Lab.Sql("UPDATE \"Docs\" SET \"Title\" = \"Title\""))[0]}; xmin now = {(await Lab.Sql("SELECT xmin FROM \"Docs\""))[0]}, Title unchanged = '{(await Lab.Sql("SELECT \"Title\" FROM \"Docs\""))[0]}'");
            da.Title = "spec v4 (A)";
            try { await a.SaveChangesAsync(); Lab.Say("context A saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"context A: {e.GetType().Name}"); }
        }
        using (var a = New())
        {
            a.Docs.AddRange(new Doc { Title = "two-in-one 1" }, new Doc { Title = "two-in-one 2" });
            await a.SaveChangesAsync();
            Lab.Say("two Docs inserted by one SaveChanges; xmin of each row (Id | xmin):");
            foreach (var row in await Lab.Sql("SELECT \"Id\", xmin FROM \"Docs\" WHERE \"Title\" LIKE 'two-in-one%' ORDER BY \"Id\"")) Lab.Say("  " + row);
            var first = await a.Docs.OrderBy(d => d.Id).FirstAsync(d => d.Title == "two-in-one 1");
            first.Title = "two-in-one 1 (edited)";
            await a.SaveChangesAsync();
            Lab.Say("after updating only the first of them (Id | xmin):");
            foreach (var row in await Lab.Sql("SELECT \"Id\", xmin FROM \"Docs\" WHERE \"Title\" LIKE 'two-in-one%' ORDER BY \"Id\"")) Lab.Say("  " + row);
        }

        Lab.Head("C6 no token, REPEATABLE READ: context A reads Note 1 in a transaction, B updates it, A updates it");
        using (var a = New())
        using (var b = New())
        {
            await using var tx = await a.Database.BeginTransactionAsync(IsolationLevel.RepeatableRead);
            var na = await a.Notes.SingleAsync();
            Lab.Say($"context A (REPEATABLE READ) read Likes = {na.Likes}");
            var nb = await b.Notes.SingleAsync();
            nb.Likes += 1;
            await b.SaveChangesAsync();
            Lab.Say($"context B (no explicit transaction) saved Likes = {nb.Likes}");
            na.Likes += 1;
            try { await a.SaveChangesAsync(); Lab.Say("context A saved (unexpected)"); }
            catch (Exception e)
            {
                Lab.Say($"context A: is DbUpdateConcurrencyException = {e is DbUpdateConcurrencyException}; exception chain:");
                for (Exception? x = e; x is not null; x = x.InnerException)
                    Lab.Say($"  {x.GetType().FullName}: {(x is PostgresException p ? $"SqlState = {p.SqlState}, IsTransient = {p.IsTransient}, MessageText = {p.MessageText}" : x.Message)}");
            }
            await tx.RollbackAsync();
            using var check = New();
            Lab.Say($"after A's rollback: Likes in the database = {(await check.Notes.SingleAsync()).Likes}");
        }
    }
}
