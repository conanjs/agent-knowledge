using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.Extensions.Logging;

namespace Migr;

public class AppDb : DbContext
{
    public DbSet<Blog> Blogs => Set<Blog>();

    // The connection string comes from MIGR_DB (as an app would read configuration); dotnet ef and the bundle
    // run this same OnConfiguring. MIGR_LOG=1 logs SQL commands, transactions and migration events;
    // MIGR_LOG=2 logs migration events only. Durations are replaced with "(_ms)".
    protected override void OnConfiguring(DbContextOptionsBuilder b)
    {
        b.UseSqlite(Environment.GetEnvironmentVariable("MIGR_DB") ?? "Data Source=app.db");
        var log = Environment.GetEnvironmentVariable("MIGR_LOG");
        if (log is "1" or "2")
            b.LogTo(m => Console.WriteLine(System.Text.RegularExpressions.Regex.Replace(m, @"\(\d+ms\)", "(_ms)")),
                (id, level) => id.Name!.Contains("Migrat") || level >= LogLevel.Warning
                               || (log == "1" && (id == RelationalEventId.CommandExecuted || id.Name!.Contains("Transaction"))),
                DbContextLoggerOptions.Level | DbContextLoggerOptions.Id);
    }
}
