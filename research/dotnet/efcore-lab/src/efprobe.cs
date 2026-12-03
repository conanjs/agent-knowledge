#:package Microsoft.EntityFrameworkCore.Sqlite@10.0.15
#:property PublishAot=false
#:property Nullable=enable

// EF Core lab (tracker item T-107): DbContext lifetime and pooling, change tracking, loading related data,
// optimistic concurrency on SQLite. Every scenario logs the SQL EF Core sends (LogTo, CommandExecuted events).
// Durations in the log lines are replaced with "(_ms)": the lab ran next to other jobs, so no time is reported.
// Usage: dotnet run efprobe.cs -- <loading|tracking|concurrency|pooling|bench> <work folder>

using System.Data.Common;
using System.Diagnostics;
using System.Text.RegularExpressions;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

var scenario = args.Length > 0 ? args[0] : "loading";
var work = args.Length > 1 ? args[1] : Path.Combine(Path.GetTempPath(), "efprobe");
Directory.CreateDirectory(work);
Lab.Db = Path.Combine(work, scenario + ".db");

Console.WriteLine($"# efprobe {scenario}");
Console.WriteLine($"runtime {Environment.Version} | EF Core {typeof(DbContext).Assembly.GetName().Version} " +
    $"({FileVersionInfo.GetVersionInfo(typeof(DbContext).Assembly.Location).ProductVersion?.Split('+')[0]}) | " +
    $"Microsoft.Data.Sqlite {FileVersionInfo.GetVersionInfo(typeof(SqliteConnection).Assembly.Location).ProductVersion?.Split('+')[0]} | " +
    $"SQLite {new SqliteConnection("Data Source=:memory:").ServerVersion} | {System.Runtime.InteropServices.RuntimeInformation.OSDescription}");

switch (scenario)
{
    case "loading": await Scenarios.Loading(); break;
    case "tracking": await Scenarios.Tracking(); break;
    case "concurrency": await Scenarios.Concurrency(); break;
    case "pooling": await Scenarios.Pooling(); break;
    case "bench": await Scenarios.Bench(args.Length > 2 ? int.Parse(args[2]) : 50); break;
    default: Console.WriteLine("unknown scenario"); return 2;
}
return 0;

// ---------------------------------------------------------------- model
public class Blog
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public List<Post> Posts { get; set; } = new();
    public List<Contributor> Contributors { get; set; } = new();
}
public class Post
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public int BlogId { get; set; }
    public Blog Blog { get; set; } = null!;
}
public class Contributor
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public int BlogId { get; set; }
}
// Concurrency: an application-managed token (the pattern the docs give for SQLite) ...
public class Account
{
    public int Id { get; set; }
    public string Owner { get; set; } = "";
    public int Balance { get; set; }
    [System.ComponentModel.DataAnnotations.ConcurrencyCheck] public Guid Version { get; set; }
}
// ... a [Timestamp] row version, which SQLite cannot generate itself ...
public class Doc
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    [System.ComponentModel.DataAnnotations.Timestamp] public byte[]? RowVersion { get; set; }
}
// ... and a table with no token at all (last write wins).
public class Note
{
    public int Id { get; set; }
    public string Text { get; set; } = "";
    public int Likes { get; set; }
}

// Lazy loading without the proxies package: EF injects ILazyLoader through the private constructor.
public class LBlog
{
    private List<LPost>? _posts;
    public LBlog() { }
    private LBlog(ILazyLoader lazyLoader) => LazyLoader = lazyLoader;
    private ILazyLoader? LazyLoader { get; set; }
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public List<LPost> Posts { get => LazyLoader.Load(this, ref _posts)!; set => _posts = value; }
}
public class LPost
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public int BlogId { get; set; }
}

// ---------------------------------------------------------------- contexts
public class LabCtx : DbContext
{
    public LabCtx() { }
    public LabCtx(DbContextOptions<LabCtx> o) : base(o) { }
    public DbSet<Blog> Blogs => Set<Blog>();
    public DbSet<Post> Posts => Set<Post>();
    public DbSet<Contributor> Contributors => Set<Contributor>();
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Doc> Docs => Set<Doc>();
    public DbSet<Note> Notes => Set<Note>();
    protected override void OnConfiguring(DbContextOptionsBuilder b)
    {
        if (!b.IsConfigured) Lab.Configure(b);
    }
}
public class LazyCtx : DbContext
{
    public DbSet<LBlog> Blogs => Set<LBlog>();
    protected override void OnConfiguring(DbContextOptionsBuilder b) => Lab.Configure(b);
    protected override void OnModelCreating(ModelBuilder m)
    {
        m.Entity<LBlog>().ToTable("Blogs");
        m.Entity<LPost>().ToTable("Posts");
        m.Entity<LBlog>().HasMany(b => b.Posts).WithOne().HasForeignKey(p => p.BlogId);
    }
}
// Pooling: counts constructor and OnConfiguring calls, and carries one piece of custom state.
public class PoolCtx : DbContext
{
    public static int Constructed, Configured;
    public PoolCtx(DbContextOptions<PoolCtx> o) : base(o) => Constructed++;
    public string? TenantId { get; set; }
    public DbSet<Blog> Blogs => Set<Blog>();
    protected override void OnConfiguring(DbContextOptionsBuilder b) => Configured++;
}

// ---------------------------------------------------------------- logging and helpers
public static class Lab
{
    public static string Db = "";
    public static int Commands;
    public static readonly List<string> CommandTexts = new();
    public static string Cs => $"Data Source={Db}";
    static readonly Regex Ms = new(@"\(\d+ms\)");

    public static void Configure(DbContextOptionsBuilder b) => b
        .UseSqlite(Cs)
        .EnableSensitiveDataLogging()
        .AddInterceptors(CaptureCommands.Instance)
        .LogTo(Write, (id, level) => id == RelationalEventId.CommandExecuted || id == RelationalEventId.CommandError
                                      || level >= LogLevel.Warning, DbContextLoggerOptions.Level | DbContextLoggerOptions.Id);

    static void Write(string message)
    {
        if (message.Contains("CommandExecuted")) Commands++;
        foreach (var line in Ms.Replace(message, "(_ms)").TrimEnd().Split('\n'))
            Console.WriteLine("    | " + line.TrimEnd('\r'));
    }

    public static void Head(string title) => Console.WriteLine($"\n== {title}");
    public static void Say(string text) => Console.WriteLine("  " + text);
    public static int Mark() { CommandTexts.Clear(); return Commands; }
    public static void Count(int mark, string what) => Say($"{what}: commands executed = {Commands - mark}");

    /// Re-runs the SQL texts captured since Mark() and counts the rows each returned (no parameters in these queries).
    public static string RowsReturned()
    {
        using var c = new SqliteConnection(Cs);
        c.Open();
        var counts = new List<int>();
        foreach (var sql in CommandTexts)
        {
            using var cmd = c.CreateCommand();
            cmd.CommandText = sql;
            using var r = cmd.ExecuteReader();
            int n = 0; while (r.Read()) n++;
            counts.Add(n);
        }
        return string.Join(" + ", counts) + (counts.Count > 1 ? $" = {counts.Sum()}" : "");
    }

    public static async Task Seed(int blogs, int postsPerBlog, int contributorsPerBlog)
    {
        await using var ctx = new LabCtx(new DbContextOptionsBuilder<LabCtx>().UseSqlite(Cs).Options);
        await ctx.Database.EnsureDeletedAsync();
        await ctx.Database.EnsureCreatedAsync();
        for (int b = 1; b <= blogs; b++)
        {
            var blog = new Blog { Name = $"Blog {b}" };
            for (int p = 1; p <= postsPerBlog; p++) blog.Posts.Add(new Post { Title = $"B{b} post {p}" });
            for (int c = 1; c <= contributorsPerBlog; c++) blog.Contributors.Add(new Contributor { Name = $"B{b} contributor {c}" });
            ctx.Blogs.Add(blog);
        }
        ctx.Accounts.Add(new Account { Owner = "ana", Balance = 100, Version = Guid.NewGuid() });
        ctx.Notes.Add(new Note { Text = "first", Likes = 0 });
        await ctx.SaveChangesAsync();
        SqliteConnection.ClearAllPools();
    }

    public static string Id(DbContext c) => $"instance={c.ContextId.InstanceId.ToString()[..8]} lease={c.ContextId.Lease}";
}

public class CaptureCommands : DbCommandInterceptor
{
    public static readonly CaptureCommands Instance = new();
    public override InterceptionResult<DbDataReader> ReaderExecuting(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result)
    {
        Lab.CommandTexts.Add(command.CommandText);
        return result;
    }
    public override ValueTask<InterceptionResult<DbDataReader>> ReaderExecutingAsync(DbCommand command, CommandEventData eventData, InterceptionResult<DbDataReader> result, CancellationToken ct = default)
    {
        Lab.CommandTexts.Add(command.CommandText);
        return ValueTask.FromResult(result);
    }
}

// ---------------------------------------------------------------- scenarios
public static class Scenarios
{
    static LabCtx New() => new();

    public static async Task Loading()
    {
        await Lab.Seed(blogs: 5, postsPerBlog: 10, contributorsPerBlog: 10);
        Lab.Say("seeded: 5 blogs, 10 posts and 10 contributors per blog");

        Lab.Head("L1 lazy loading (ILazyLoader, no proxies package): loop over blogs, touch blog.Posts");
        using (var ctx = new LazyCtx())
        {
            var m = Lab.Mark();
            var total = 0;
            foreach (var b in await ctx.Blogs.ToListAsync()) total += b.Posts.Count;
            Lab.Count(m, $"posts seen = {total}");
        }

        Lab.Head("L2 explicit loading in a loop: Entry(blog).Collection(b => b.Posts).LoadAsync()");
        using (var ctx = New())
        {
            var m = Lab.Mark();
            foreach (var b in await ctx.Blogs.ToListAsync()) await ctx.Entry(b).Collection(x => x.Posts).LoadAsync();
            Lab.Count(m, $"posts tracked = {ctx.ChangeTracker.Entries<Post>().Count()}");
        }

        Lab.Head("L3 eager loading: Blogs.Include(b => b.Posts)");
        using (var ctx = New())
        {
            var m = Lab.Mark();
            var blogs = await ctx.Blogs.Include(b => b.Posts).ToListAsync();
            Lab.Count(m, $"blogs = {blogs.Count}, posts = {blogs.Sum(b => b.Posts.Count)}");
            Lab.Say($"rows returned by the SQL: {Lab.RowsReturned()}");
        }

        Lab.Head("L4 two sibling collections, single query: Include(Posts).Include(Contributors)");
        using (var ctx = New())
        {
            var m = Lab.Mark();
            var blogs = await ctx.Blogs.Include(b => b.Posts).Include(b => b.Contributors).ToListAsync();
            Lab.Count(m, $"blogs = {blogs.Count}, posts = {blogs.Sum(b => b.Posts.Count)}, contributors = {blogs.Sum(b => b.Contributors.Count)}");
            Lab.Say($"rows returned by the SQL: {Lab.RowsReturned()}");
        }

        Lab.Head("L5 the same with AsSplitQuery()");
        using (var ctx = New())
        {
            var m = Lab.Mark();
            var blogs = await ctx.Blogs.Include(b => b.Posts).Include(b => b.Contributors).AsSplitQuery().ToListAsync();
            Lab.Count(m, $"blogs = {blogs.Count}, posts = {blogs.Sum(b => b.Posts.Count)}, contributors = {blogs.Sum(b => b.Contributors.Count)}");
            Lab.Say($"rows returned by the SQL: {Lab.RowsReturned()}");
        }

        Lab.Head("L6 projection instead of Include: Select(b => new { b.Name, Titles = b.Posts.Select(p => p.Title).ToList() })");
        using (var ctx = New())
        {
            var m = Lab.Mark();
            var rows = await ctx.Blogs.Select(b => new { b.Name, Titles = b.Posts.Select(p => p.Title).ToList() }).ToListAsync();
            Lab.Count(m, $"blogs = {rows.Count}, titles = {rows.Sum(r => r.Titles.Count)}, tracked entries = {ctx.ChangeTracker.Entries().Count()}");
            Lab.Say($"rows returned by the SQL: {Lab.RowsReturned()}");
        }

        Lab.Head("L7 split query with OrderBy(Name).Take(2) (EF 10 orders both queries by Name, Id)");
        using (var ctx = New())
        {
            var m = Lab.Mark();
            var blogs = await ctx.Blogs.AsSplitQuery().Include(b => b.Posts).OrderBy(b => b.Name).Take(2).ToListAsync();
            Lab.Count(m, $"blogs = {string.Join(", ", blogs.Select(b => b.Name))}");
        }

        Lab.Head("L8 filtered Include in a context that already tracks every post of blog 1");
        using (var ctx = New())
        {
            await ctx.Posts.Where(p => p.BlogId == 1).ToListAsync();
            var m = Lab.Mark();
            var b1 = await ctx.Blogs.Include(b => b.Posts.Where(p => p.Title.EndsWith(" 1"))).SingleAsync(b => b.Id == 1);
            Lab.Count(m, $"tracking context: blog 1 Posts.Count = {b1.Posts.Count}");
        }
        using (var ctx = New())
        {
            var b1 = await ctx.Blogs.Include(b => b.Posts.Where(p => p.Title.EndsWith(" 1"))).SingleAsync(b => b.Id == 1);
            Lab.Say($"fresh context: blog 1 Posts.Count = {b1.Posts.Count}");
        }
    }

    public static async Task Tracking()
    {
        await Lab.Seed(blogs: 5, postsPerBlog: 10, contributorsPerBlog: 0);
        Lab.Say("seeded: 5 blogs, 10 posts per blog");

        Lab.Head("T1 tracking query (default): Posts.Include(p => p.Blog)");
        using (var ctx = New())
        {
            var posts = await ctx.Posts.Include(p => p.Blog).ToListAsync();
            Lab.Say($"posts = {posts.Count}, tracked entries = {ctx.ChangeTracker.Entries().Count()} " +
                    $"(Post {ctx.ChangeTracker.Entries<Post>().Count()}, Blog {ctx.ChangeTracker.Entries<Blog>().Count()}), " +
                    $"distinct Blog instances = {posts.Select(p => p.Blog).Distinct(ReferenceEqualityComparer.Instance).Count()}");
        }

        Lab.Head("T2 AsNoTracking()");
        using (var ctx = New())
        {
            var posts = await ctx.Posts.AsNoTracking().Include(p => p.Blog).ToListAsync();
            Lab.Say($"posts = {posts.Count}, tracked entries = {ctx.ChangeTracker.Entries().Count()}, " +
                    $"distinct Blog instances = {posts.Select(p => p.Blog).Distinct(ReferenceEqualityComparer.Instance).Count()}");
        }

        Lab.Head("T3 AsNoTrackingWithIdentityResolution()");
        using (var ctx = New())
        {
            var posts = await ctx.Posts.AsNoTrackingWithIdentityResolution().Include(p => p.Blog).ToListAsync();
            Lab.Say($"posts = {posts.Count}, tracked entries = {ctx.ChangeTracker.Entries().Count()}, " +
                    $"distinct Blog instances = {posts.Select(p => p.Blog).Distinct(ReferenceEqualityComparer.Instance).Count()}");
        }

        Lab.Head("T4 projections");
        using (var ctx = New())
        {
            var scalars = await ctx.Blogs.Select(b => new { b.Id, b.Name }).ToListAsync();
            Lab.Say($"Select(b => new {{ b.Id, b.Name }}): rows = {scalars.Count}, tracked entries = {ctx.ChangeTracker.Entries().Count()}");
            var withEntity = await ctx.Blogs.Select(b => new { Blog = b, PostCount = b.Posts.Count() }).ToListAsync();
            Lab.Say($"Select(b => new {{ Blog = b, PostCount = b.Posts.Count() }}): rows = {withEntity.Count}, tracked entries = {ctx.ChangeTracker.Entries().Count()}");
        }

        Lab.Head("T5 a tracked entity is not refreshed by a later tracking query");
        using (var a = New())
        using (var b = New())
        {
            var blog = await a.Blogs.SingleAsync(x => x.Id == 1);
            var updated = await b.Blogs.Where(x => x.Id == 1).ExecuteUpdateAsync(s => s.SetProperty(x => x.Name, "Blog 1 (renamed by context B)"));
            Lab.Say($"context B ExecuteUpdateAsync rows = {updated}");
            var m = Lab.Mark();
            var again = await a.Blogs.SingleAsync(x => x.Id == 1);
            Lab.Count(m, $"context A tracking re-query: Name = '{again.Name}', same instance = {ReferenceEquals(blog, again)}");
            var fresh = await a.Blogs.AsNoTracking().SingleAsync(x => x.Id == 1);
            Lab.Say($"context A AsNoTracking re-query: Name = '{fresh.Name}'");
            await a.Entry(blog).ReloadAsync();
            Lab.Say($"after Entry(blog).ReloadAsync(): Name = '{blog.Name}'");
        }

        Lab.Head("T6 snapshot change detection: change one property, then SaveChanges");
        using (var ctx = New())
        {
            var post = await ctx.Posts.SingleAsync(p => p.Id == 2);
            post.Title = "B1 post 2 (edited)";
            Lab.Say("after setting post.Title, DebugView.LongView before any change detection:");
            Console.WriteLine(Indent(ctx.ChangeTracker.DebugView.LongView));
            Lab.Say($"ctx.Entry(post).State = {ctx.Entry(post).State} (Entry() detects changes for that one entity)");
            Lab.Say("DebugView.LongView after that:");
            Console.WriteLine(Indent(ctx.ChangeTracker.DebugView.LongView));
            var m = Lab.Mark();
            var n = await ctx.SaveChangesAsync();
            Lab.Count(m, $"SaveChangesAsync returned {n}, state now = {ctx.Entry(post).State}");
            Lab.Say($"HasChanges() after save = {ctx.ChangeTracker.HasChanges()}");
            m = Lab.Mark();
            Lab.Say($"SaveChangesAsync with nothing changed returned {await ctx.SaveChangesAsync()}");
            Lab.Count(m, "no-op save");
        }

        Lab.Head("T7 Added but unsaved entities are not in query results");
        using (var ctx = New())
        {
            ctx.Blogs.Add(new Blog { Name = "Blog 6 (unsaved)" });
            var fromDb = await ctx.Blogs.ToListAsync();
            Lab.Say($"query returned {fromDb.Count} blogs; Blogs.Local holds {ctx.Blogs.Local.Count}; Added = {ctx.ChangeTracker.Entries().Count(e => e.State == EntityState.Added)}");
        }

        Lab.Head("T8 an un-awaited ToListAsync on SQLite");
        using (var ctx = New())
        {
            var first = ctx.Blogs.ToListAsync();
            Lab.Say($"first ToListAsync task completed on return = {first.IsCompleted}");
            var second = ctx.Blogs.ToListAsync();
            await Task.WhenAll(first, second);
            Lab.Say($"second call on the same context: no exception, rows = {second.Result.Count}");
        }

        Lab.Head("T9 the same context used from two threads at once");
        using (var ctx = New())
        {
            using var gate = new Barrier(2);
            string? error = null;
            int ok = 0;
            void Worker()
            {
                gate.SignalAndWait();
                for (int i = 0; i < 200 && error is null; i++)
                {
                    try { ctx.Posts.AsNoTracking().ToList(); Interlocked.Increment(ref ok); }
                    catch (InvalidOperationException e) { error ??= e.Message; }
                }
            }
            var t1 = Task.Run(Worker); var t2 = Task.Run(Worker);
            await Task.WhenAll(t1, t2);
            Lab.Say(error is null ? $"no exception observed ({ok} queries)" : $"InvalidOperationException: {error}");
        }
    }

    public static async Task Concurrency()
    {
        await Lab.Seed(blogs: 0, postsPerBlog: 0, contributorsPerBlog: 0);
        using (var ctx = New())
        {
            ctx.Docs.Add(new Doc { Title = "spec v1" });
            await ctx.SaveChangesAsync();
        }

        Lab.Head("C0 the schema EnsureCreated made for the three tables");
        using (var c = new SqliteConnection(Lab.Cs))
        {
            c.Open();
            using var cmd = c.CreateCommand();
            cmd.CommandText = "SELECT sql FROM sqlite_master WHERE name IN ('Accounts','Docs','Notes')";
            using var r = cmd.ExecuteReader();
            while (r.Read()) Console.WriteLine(Indent(r.GetString(0)));
        }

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

        Lab.Head("C3 delete of a row another context changed");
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

        Lab.Head("C4 [Timestamp] byte[] RowVersion on SQLite, no trigger");
        using (var a = New())
        using (var b = New())
        {
            var da = await a.Docs.SingleAsync(); var db = await b.Docs.SingleAsync();
            Lab.Say($"RowVersion after insert = {Hex(da.RowVersion)}");
            da.Title = "spec v2 (A)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved; its RowVersion now = {Hex(da.RowVersion)}");
            db.Title = "spec v2 (B)";
            try { await b.SaveChangesAsync(); Lab.Say("context B saved too: last write wins"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"context B: {e.GetType().Name}"); }
            using var check = New();
            Lab.Say($"Title in the database = '{(await check.Docs.SingleAsync()).Title}'");
        }

        Lab.Head("C5 the same with SQLite triggers that set RowVersion = randomblob(8) after insert and update");
        using (var c = new SqliteConnection(Lab.Cs))
        {
            c.Open();
            using var cmd = c.CreateCommand();
            cmd.CommandText = """
                CREATE TRIGGER Docs_rv_insert AFTER INSERT ON Docs BEGIN UPDATE Docs SET RowVersion = randomblob(8) WHERE rowid = NEW.rowid; END;
                CREATE TRIGGER Docs_rv_update AFTER UPDATE ON Docs WHEN OLD.RowVersion IS NEW.RowVersion BEGIN UPDATE Docs SET RowVersion = randomblob(8) WHERE rowid = NEW.rowid; END;
                UPDATE Docs SET Title = 'spec v3';
                """;
            cmd.ExecuteNonQuery();
            Lab.Say("triggers created; Doc 1 touched once so it has a RowVersion");
        }
        using (var a = New())
        using (var b = New())
        {
            var da = await a.Docs.SingleAsync(); var db = await b.Docs.SingleAsync();
            Lab.Say($"both read RowVersion = {Hex(da.RowVersion)}");
            da.Title = "spec v4 (A)";
            await a.SaveChangesAsync();
            Lab.Say($"context A saved; RowVersion it holds now = {Hex(da.RowVersion)}");
            using (var peek = New()) Lab.Say($"RowVersion in the database = {Hex((await peek.Docs.AsNoTracking().SingleAsync()).RowVersion)}");
            db.Title = "spec v4 (B)";
            try { await b.SaveChangesAsync(); Lab.Say("context B saved (unexpected)"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"context B: {e.GetType().Name}"); }
            da.Title = "spec v5 (A again)";
            try { await a.SaveChangesAsync(); Lab.Say("context A second save succeeded"); }
            catch (DbUpdateConcurrencyException e) { Lab.Say($"context A second save: {e.GetType().Name} (its RowVersion is the pre-trigger value)"); }
        }
    }

    public static async Task Pooling()
    {
        await Lab.Seed(blogs: 2, postsPerBlog: 0, contributorsPerBlog: 0);

        foreach (var pooled in new[] { false, true })
        {
            PoolCtx.Constructed = PoolCtx.Configured = 0;
            var services = new ServiceCollection();
            if (pooled) services.AddDbContextPool<PoolCtx>(o => Lab.Configure(o));
            else services.AddDbContext<PoolCtx>(o => Lab.Configure(o));
            using var sp = services.BuildServiceProvider();
            Lab.Head(pooled ? "P2 AddDbContextPool<PoolCtx>: three scopes, one after another" : "P1 AddDbContext<PoolCtx> (scoped): three scopes, one after another");
            for (int i = 1; i <= 3; i++)
            {
                using var scope = sp.CreateScope();
                var ctx = scope.ServiceProvider.GetRequiredService<PoolCtx>();
                var same = ReferenceEquals(ctx, scope.ServiceProvider.GetRequiredService<PoolCtx>());
                Lab.Say($"scope {i}: {Lab.Id(ctx)} | at start: tracked = {ctx.ChangeTracker.Entries().Count()}, TenantId = {ctx.TenantId ?? "null"}, " +
                        $"QueryTrackingBehavior = {ctx.ChangeTracker.QueryTrackingBehavior}, connection = {ctx.Database.GetDbConnection().State}, " +
                        $"transaction = {(ctx.Database.CurrentTransaction is null ? "none" : "open")}, CommandTimeout = {ctx.Database.GetCommandTimeout()?.ToString() ?? "null"}, " +
                        $"blogs in database = {await ctx.Blogs.CountAsync()} | same instance twice in scope = {same}");
                if (i == 1)
                {
                    ctx.TenantId = "tenant-A";
                    ctx.ChangeTracker.QueryTrackingBehavior = QueryTrackingBehavior.NoTracking;
                    await ctx.Blogs.AsTracking().FirstAsync();
                    ctx.Database.SetCommandTimeout(5);
                    await ctx.Database.OpenConnectionAsync();
                    await ctx.Database.BeginTransactionAsync();
                    ctx.Blogs.Add(new Blog { Name = "never committed" });
                    await ctx.SaveChangesAsync();
                    Lab.Say($"scope 1 sets TenantId = tenant-A, QueryTrackingBehavior = NoTracking, CommandTimeout = 5, tracks {ctx.ChangeTracker.Entries().Count()} blogs, " +
                            $"opens the connection by hand, begins a transaction and saves a blog without committing (blogs seen inside = {await ctx.Blogs.CountAsync()})");
                }
                Lab.Say($"  constructor calls so far = {PoolCtx.Constructed}, OnConfiguring calls so far = {PoolCtx.Configured}");
            }
        }

        Lab.Head("P3 AddDbContextPool<PoolCtx>(poolSize: 1): two scopes open at once, then two more");
        {
            var services = new ServiceCollection();
            services.AddDbContextPool<PoolCtx>(o => Lab.Configure(o), poolSize: 1);
            using var sp = services.BuildServiceProvider();
            var s1 = sp.CreateScope(); var s2 = sp.CreateScope();
            var c1 = s1.ServiceProvider.GetRequiredService<PoolCtx>(); var c2 = s2.ServiceProvider.GetRequiredService<PoolCtx>();
            Lab.Say($"round 1: A {Lab.Id(c1)} | B {Lab.Id(c2)}");
            s1.Dispose(); s2.Dispose();
            var s3 = sp.CreateScope(); var s4 = sp.CreateScope();
            var c3 = s3.ServiceProvider.GetRequiredService<PoolCtx>(); var c4 = s4.ServiceProvider.GetRequiredService<PoolCtx>();
            Lab.Say($"round 2: A {Lab.Id(c3)} | B {Lab.Id(c4)}");
            s3.Dispose(); s4.Dispose();
        }

        Lab.Head("P4 a pooled context used after its scope was disposed");
        {
            var services = new ServiceCollection();
            services.AddDbContextPool<PoolCtx>(o => Lab.Configure(o));
            using var sp = services.BuildServiceProvider();
            PoolCtx kept;
            using (var scope = sp.CreateScope()) kept = scope.ServiceProvider.GetRequiredService<PoolCtx>();
            try { await kept.Blogs.CountAsync(); Lab.Say("query on the returned instance worked (unexpected)"); }
            catch (Exception e) { Lab.Say($"{e.GetType().Name}: {e.Message}"); }
        }
    }

    // Quiet-wave script: allocation and time of tracking versus no-tracking. Run once here for correctness only.
    public static async Task Bench(int iterations)
    {
        await Lab.Seed(blogs: 20, postsPerBlog: 100, contributorsPerBlog: 0);
        var opts = new DbContextOptionsBuilder<LabCtx>().UseSqlite(Lab.Cs).Options;
        foreach (var mode in new[] { "AsTracking", "AsNoTracking", "AsNoTrackingWithIdentityResolution", "AsTracking", "AsNoTracking", "AsNoTrackingWithIdentityResolution" })
        {
            GC.Collect(); GC.WaitForPendingFinalizers(); GC.Collect();
            long before = GC.GetAllocatedBytesForCurrentThread();
            var sw = Stopwatch.StartNew();
            int rows = 0;
            for (int i = 0; i < iterations; i++)
            {
                using var ctx = new LabCtx(opts);
                IQueryable<Post> q = ctx.Posts.Include(p => p.Blog);
                q = mode switch { "AsNoTracking" => q.AsNoTracking(), "AsNoTrackingWithIdentityResolution" => q.AsNoTrackingWithIdentityResolution(), _ => q.AsTracking() };
                rows += q.ToList().Count;
            }
            sw.Stop();
            long alloc = GC.GetAllocatedBytesForCurrentThread() - before;
            Console.WriteLine($"{mode,-36} iterations={iterations} rows/iter={rows / iterations} alloc/iter={alloc / iterations / 1024.0:F1} KB time/iter={sw.Elapsed.TotalMilliseconds / iterations:F3} ms");
        }
    }

    static string Hex(byte[]? b) => b is null ? "null" : Convert.ToHexString(b);
    static string Indent(string s) => string.Join('\n', s.TrimEnd().Split('\n').Select(l => "    " + l.TrimEnd('\r')));
}
