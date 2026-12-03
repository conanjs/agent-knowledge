using System.Data.Common;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Migrations;
using Microsoft.Extensions.Logging;

namespace Migr;

public class AppDb : DbContext
{
    public DbSet<Blog> Blogs => Set<Blog>();

    public static string Who => Environment.GetEnvironmentVariable("MIGR_WHO") ?? "app";

    // MIGR_DB is a SqlClient connection string (as an app would read configuration); it holds the lab's sa password and
    // is never printed. dotnet ef runs this same OnConfiguring but never connects for `migrations add` or `migrations
    // script`. MIGR_WHO becomes the connection's Application Name, so sys.dm_exec_sessions.program_name shows which
    // instance a session serves. MIGR_LOG=1 logs SQL commands, transactions and migration events; MIGR_LOG=2 migration
    // events only. Durations are replaced with "(_ms)".
    public static string ConnectionString => new SqlConnectionStringBuilder(
        Environment.GetEnvironmentVariable("MIGR_DB") ?? "Server=127.0.0.1,14331;Database=migr;User ID=sa;TrustServerCertificate=True")
        { ApplicationName = Who }.ConnectionString;

    protected override void OnConfiguring(DbContextOptionsBuilder b)
    {
        // MIGR_TIMEOUT=<seconds> sets the command timeout (default 30 s), which also bounds the wait for the migration lock.
        var timeout = Environment.GetEnvironmentVariable("MIGR_TIMEOUT");
        b.UseSqlServer(ConnectionString, o => { if (int.TryParse(timeout, out var s)) o.CommandTimeout(s); }).AddInterceptors(new ClientPause());
        var log = Environment.GetEnvironmentVariable("MIGR_LOG");
        if (log is "1" or "2")
            b.LogTo(m => Console.WriteLine(System.Text.RegularExpressions.Regex.Replace(m, @"\([\d,.]+ms\)", "(_ms)")),
                (id, level) => id.Name!.Contains("Migrat") || level >= LogLevel.Warning
                               || (log == "1" && (id == RelationalEventId.CommandExecuted || id == RelationalEventId.CommandError
                                                  || id.Name!.Contains("Transaction"))),
                DbContextLoggerOptions.Level | DbContextLoggerOptions.Id);
    }
}

// Pauses for lock-race.sh and kill-lock.sh. Neither measures anything: each is a fixed wait chosen by the script.
public static class LabPause
{
    // Server side: with MIGR_PAUSE_IN=<migration name> and MIGR_PAUSE_S=<seconds> (under 60), that migration's Up() also
    // emits WAITFOR DELAY '00:00:<seconds>', so the server runs a statement inside the migration's transaction for that
    // long (like a long index build or data update). Keep it under the 30 s default command timeout.
    public static void Server(MigrationBuilder migrationBuilder, string migration)
    {
        if (Environment.GetEnvironmentVariable("MIGR_PAUSE_IN") == migration
            && int.TryParse(Environment.GetEnvironmentVariable("MIGR_PAUSE_S"), out var seconds))
            migrationBuilder.Sql($"WAITFOR DELAY '00:00:{seconds:00}';");
    }
}

// Client side: with MIGR_CLIENT_PAUSE="<text>|<seconds>", the app sleeps <seconds> before it sends a command whose
// text contains <text>; meanwhile the server session sits idle inside the open transaction, holding its locks.
public class ClientPause : DbCommandInterceptor
{
    public override InterceptionResult<int> NonQueryExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<int> result)
    {
        var spec = Environment.GetEnvironmentVariable("MIGR_CLIENT_PAUSE");
        if (spec is not null && spec.Split('|') is [var text, var s] && command.CommandText.Contains(text))
        {
            Console.WriteLine($"[{AppDb.Who}] client-side pause of {s} s before sending: {command.CommandText.Trim().Split('\n')[0]}");
            Thread.Sleep(int.Parse(s) * 1000);
        }
        return result;
    }
}
