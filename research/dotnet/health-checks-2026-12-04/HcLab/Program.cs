// T-108 lab, 2026-12-04: health checks behaviour on .NET 10 (shared framework only).
// Modes: options | web | publisher-fast | publisher-default
using System.Diagnostics;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.Diagnostics.HealthChecks;

var mode = args.Length > 0 ? args[0] : "web";
var clock = Stopwatch.StartNew();
Lab.Clock = clock;
Console.WriteLine($"mode={mode} runtime={System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription}");

if (mode == "options")
{
    var p = new HealthCheckPublisherOptions();
    Console.WriteLine($"HealthCheckPublisherOptions defaults: Delay={p.Delay} Period={p.Period} Timeout={p.Timeout} Predicate={(p.Predicate is null ? "null" : "set")}");
    var o = new HealthCheckOptions();
    Console.WriteLine("HealthCheckOptions.ResultStatusCodes defaults: " +
        string.Join(", ", o.ResultStatusCodes.Select(kv => $"{kv.Key}={kv.Value}")));
    Console.WriteLine($"HealthCheckOptions.AllowCachingResponses default: {o.AllowCachingResponses}; Predicate: {(o.Predicate is null ? "null" : "set")}");
    var r = new HealthCheckRegistration("x", new DelegateCheck(_ => HealthCheckResult.Healthy()), failureStatus: null, tags: null);
    Console.WriteLine($"HealthCheckRegistration with failureStatus null: FailureStatus={r.FailureStatus} Timeout={r.Timeout} Delay={r.Delay?.ToString() ?? "null"} Period={r.Period?.ToString() ?? "null"}");
    foreach (var (name, set) in new (string, Action)[] {
        ("Period = 500 ms", () => p.Period = TimeSpan.FromMilliseconds(500)),
        ("Period = InfiniteTimeSpan", () => p.Period = Timeout.InfiniteTimeSpan),
        ("Delay = InfiniteTimeSpan", () => p.Delay = Timeout.InfiniteTimeSpan),
        ("Timeout = InfiniteTimeSpan", () => p.Timeout = Timeout.InfiniteTimeSpan) })
    {
        try { set(); Console.WriteLine($"set {name}: accepted"); }
        catch (Exception e) { Console.WriteLine($"set {name}: {e.GetType().Name}: {e.Message.Split('\n')[0].Trim()}"); }
    }
    return;
}

var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = [] });
builder.WebHost.UseUrls("http://127.0.0.1:0");
builder.Logging.ClearProviders();
builder.Logging.AddProvider(new SyncLoggerProvider());
builder.Logging.SetMinimumLevel(LogLevel.Information);
builder.Logging.AddFilter("Microsoft.Extensions.Diagnostics.HealthChecks", LogLevel.Debug);
builder.Logging.AddFilter("Microsoft.AspNetCore.Diagnostics.HealthChecks", LogLevel.Debug);
builder.Logging.AddFilter("Microsoft.AspNetCore.Routing", LogLevel.Debug);
builder.Logging.AddFilter("Microsoft.AspNetCore.Server.Kestrel", LogLevel.Debug);
builder.Logging.AddFilter("Microsoft.AspNetCore.Server.Kestrel.Transport", LogLevel.Information);
builder.Logging.AddFilter("Microsoft.Hosting.Lifetime", LogLevel.Information);

builder.Services.AddSingleton<CountingCheck>();
builder.Services.AddSingleton<StartupHealthCheck>();
builder.Services.AddHostedService<StartupBackgroundService>();

builder.Services.AddHealthChecks()
    .AddCheck("self", () => HealthCheckResult.Healthy("process is up"), tags: ["live"])
    .AddCheck<StartupHealthCheck>("startup", tags: ["ready"])
    .AddCheck("degraded", () => HealthCheckResult.Degraded("cache is cold"), tags: ["degraded"])
    .AddCheck<ThrowingCheck>("throws", tags: ["throws"])
    .AddCheck<ThrowingCheck>("throws-as-degraded", failureStatus: HealthStatus.Degraded, tags: ["throws-degraded"])
    .Add(new HealthCheckRegistration("explicit-unhealthy",
        new DelegateCheck(_ => HealthCheckResult.Unhealthy("returned Unhealthy explicitly")),
        failureStatus: HealthStatus.Degraded, tags: ["explicit"]))
    .Add(new HealthCheckRegistration("uses-failure-status",
        new DelegateCheck(ctx => new HealthCheckResult(ctx.Registration.FailureStatus, "returned context.Registration.FailureStatus")),
        failureStatus: HealthStatus.Degraded, tags: ["failure-status"]))
    .AddCheck<SlowCheck>("slow", tags: ["slow"], timeout: TimeSpan.FromMilliseconds(500))
    .AddCheck<CountingCheck>("counter", tags: ["count"]);

if (mode == "publisher-fast")
{
    builder.Services.Configure<HealthCheckPublisherOptions>(o =>
    {
        o.Delay = TimeSpan.FromSeconds(1);
        o.Period = TimeSpan.FromSeconds(2);
        o.Predicate = r => r.Tags.Contains("live") || r.Tags.Contains("count");
    });
    builder.Services.AddSingleton<IHealthCheckPublisher, PrintingPublisher>();
}
else if (mode == "publisher-default")
{
    builder.Services.Configure<HealthCheckPublisherOptions>(o =>
        o.Predicate = r => r.Tags.Contains("live") || r.Tags.Contains("count"));
    builder.Services.AddSingleton<IHealthCheckPublisher, PrintingPublisher>();
}

var app = builder.Build();
app.Lifetime.ApplicationStarted.Register(() => Console.WriteLine($"[{Lab.T()}] ApplicationStarted"));

app.Use(async (ctx, next) =>
{
    Console.WriteLine($"[{Lab.T()}] MW before-routing saw {ctx.Request.Path}");
    await next();
});
app.UseRouting();
app.Use(async (ctx, next) =>
{
    Console.WriteLine($"[{Lab.T()}] MW after-routing saw {ctx.Request.Path} (endpoint: {ctx.GetEndpoint()?.DisplayName ?? "none"})");
    await next();
});

HealthCheckOptions Tag(string tag, bool json = false) => new()
{
    Predicate = r => r.Tags.Contains(tag),
    ResponseWriter = json ? Lab.WriteJson : HealthCheckOptions_Default.Writer,
};

app.MapHealthChecks("/healthz");
app.MapHealthChecks("/healthz/live", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/healthz/ready", Tag("ready"));
app.MapHealthChecks("/healthz/degraded", Tag("degraded"));
var deg503 = Tag("degraded");
deg503.ResultStatusCodes[HealthStatus.Degraded] = StatusCodes.Status503ServiceUnavailable;
app.MapHealthChecks("/healthz/degraded-503", deg503);
app.MapHealthChecks("/healthz/throws", Tag("throws", json: true));
app.MapHealthChecks("/healthz/throws-degraded", Tag("throws-degraded", json: true));
app.MapHealthChecks("/healthz/explicit", Tag("explicit", json: true));
app.MapHealthChecks("/healthz/failure-status", Tag("failure-status", json: true));
app.MapHealthChecks("/healthz/slow", Tag("slow", json: true));
app.MapHealthChecks("/healthz/count", Tag("count", json: true));
app.MapHealthChecks("/healthz/cache", new HealthCheckOptions { Predicate = r => r.Tags.Contains("live"), AllowCachingResponses = true });
app.MapHealthChecks("/healthz/plain", Tag("live"));
app.MapHealthChecks("/healthz/sc", Tag("live")).ShortCircuit();

await app.StartAsync();
var address = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
using var http = new HttpClient { BaseAddress = new Uri(address) };
Console.WriteLine($"[{Lab.T()}] listening on {address}");

async Task Probe(string path, bool close = false)
{
    using var req = new HttpRequestMessage(HttpMethod.Get, path);
    if (close) req.Headers.ConnectionClose = true;
    Console.WriteLine($"[{Lab.T()}] >>> GET {path}");
    using var res = await http.SendAsync(req);
    var body = (await res.Content.ReadAsStringAsync()).ReplaceLineEndings(" ");
    var cache = string.Join(" | ", new[] { "Cache-Control", "Pragma", "Expires" }
        .Select(h => $"{h}={(res.Headers.TryGetValues(h, out var v) || res.Content.Headers.TryGetValues(h, out v) ? string.Join(",", v) : "-")}"));
    Console.WriteLine($"[{Lab.T()}] <<< {(int)res.StatusCode} {res.Content.Headers.ContentType} body={body} [{cache}]");
}

if (mode == "web")
{
    Console.WriteLine("=== readiness before and after the 2 s startup task; liveness runs no check ===");
    await Probe("/healthz/ready");
    await Probe("/healthz/live");
    await Task.Delay(2500);
    await Probe("/healthz/ready");
    Console.WriteLine("=== all registered checks (one throws) ===");
    await Probe("/healthz");
    Console.WriteLine("=== Degraded with default and custom ResultStatusCodes ===");
    await Probe("/healthz/degraded");
    await Probe("/healthz/degraded-503");
    Console.WriteLine("=== exceptions, failureStatus, explicit results, timeout ===");
    await Probe("/healthz/throws");
    await Probe("/healthz/throws-degraded");
    await Probe("/healthz/explicit");
    await Probe("/healthz/failure-status");
    await Probe("/healthz/slow");
    Console.WriteLine("=== every probe runs the check again (no caching, no timer) ===");
    await Probe("/healthz/count");
    await Probe("/healthz/count");
    await Probe("/healthz/count");
    Console.WriteLine("=== cache headers: default versus AllowCachingResponses = true ===");
    await Probe("/healthz/plain");
    await Probe("/healthz/cache");
    Console.WriteLine("=== logs for a normal endpoint (Connection: close) ===");
    await Probe("/healthz/plain", close: true);
    await Task.Delay(300);
    Console.WriteLine("=== logs for the same checks behind ShortCircuit() (Connection: close) ===");
    await Probe("/healthz/sc", close: true);
    await Task.Delay(300);
}
else if (mode == "publisher-fast")
{
    await Task.Delay(3000);
    await Probe("/healthz/count");
    await Task.Delay(4000);
}
else if (mode == "publisher-default")
{
    await Task.Delay(37000);
}
Console.WriteLine($"[{Lab.T()}] stopping");
await app.StopAsync();
Console.WriteLine($"[{Lab.T()}] done");

static class Lab
{
    public static Stopwatch Clock = Stopwatch.StartNew();
    public static string T() => $"t+{Clock.Elapsed.TotalSeconds:00.0}s";

    public static Task WriteJson(HttpContext ctx, HealthReport report)
    {
        ctx.Response.ContentType = "application/json";
        var entries = report.Entries.ToDictionary(e => e.Key, e => new
        {
            status = e.Value.Status.ToString(),
            description = e.Value.Description,
            exception = e.Value.Exception?.GetType().Name,
            data = e.Value.Data,
            tags = e.Value.Tags,
        });
        return ctx.Response.WriteAsync(JsonSerializer.Serialize(new { status = report.Status.ToString(), entries }));
    }
}

static class HealthCheckOptions_Default
{
    public static readonly Func<HttpContext, HealthReport, Task> Writer = new HealthCheckOptions().ResponseWriter;
}

sealed class DelegateCheck(Func<HealthCheckContext, HealthCheckResult> f) : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
        => Task.FromResult(f(context));
}

sealed class ThrowingCheck : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
        => throw new InvalidOperationException("database connection refused (simulated)");
}

sealed class SlowCheck : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        await Task.Delay(TimeSpan.FromSeconds(3), ct);
        return HealthCheckResult.Healthy("finished");
    }
}

sealed class CountingCheck : IHealthCheck
{
    private int _runs;
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
    {
        var n = Interlocked.Increment(ref _runs);
        Console.WriteLine($"[{Lab.T()}] CountingCheck run #{n}");
        return Task.FromResult(HealthCheckResult.Healthy("counted", new Dictionary<string, object> { ["runs"] = n }));
    }
}

sealed class StartupHealthCheck : IHealthCheck
{
    private volatile bool _done;
    public bool StartupCompleted { get => _done; set => _done = value; }
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken ct = default)
        => Task.FromResult(_done ? HealthCheckResult.Healthy("startup task done") : HealthCheckResult.Unhealthy("startup task still running"));
}

sealed class StartupBackgroundService(StartupHealthCheck check) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        await Task.Delay(TimeSpan.FromSeconds(2), stoppingToken);
        check.StartupCompleted = true;
        Console.WriteLine($"[{Lab.T()}] startup task completed");
    }
}

sealed class PrintingPublisher : IHealthCheckPublisher
{
    public Task PublishAsync(HealthReport report, CancellationToken ct)
    {
        Console.WriteLine($"[{Lab.T()}] PUBLISH status={report.Status} entries={string.Join(",", report.Entries.Keys)}");
        return Task.CompletedTask;
    }
}

sealed class SyncLoggerProvider : ILoggerProvider
{
    public ILogger CreateLogger(string category) => new SyncLogger(category);
    public void Dispose() { }
    private sealed class SyncLogger(string category) : ILogger
    {
        private static readonly object Gate = new();
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel level) => level != LogLevel.None;
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? ex, Func<TState, Exception?, string> fmt)
        {
            var line = new StringBuilder($"[{Lab.T()}] LOG {level} {category}[{id.Id}]: {fmt(state, ex)}");
            if (ex is not null) line.Append($" (exception {ex.GetType().Name}: {ex.Message})");
            lock (Gate) Console.WriteLine(line.ToString());
        }
    }
}
