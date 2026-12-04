#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
#:package Microsoft.Extensions.Http.Resilience@11.0.1
// The standard resilience handler's rate limiter under load, against an in-process Kestrel server
// on 127.0.0.1. /hold answers 200 only when the probe opens the gate; /fail answers 500; /ok 200.
using System.Collections.Concurrent;
using System.Runtime.InteropServices;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Logging;
using Polly.RateLimiting;

const string Base = "http://127.0.0.1:5080";
var counts = new ConcurrentDictionary<string, int>();
var gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);

var sb = WebApplication.CreateSlimBuilder(args);
sb.Logging.ClearProviders();
sb.WebHost.UseUrls(Base);
var server = sb.Build();
server.MapGet("/hold", async () => { counts.AddOrUpdate("hold", 1, (_, v) => v + 1); await gate.Task; return Results.Text("held-ok"); });
server.MapGet("/fail", () => { counts.AddOrUpdate("fail", 1, (_, v) => v + 1); return Results.StatusCode(500); });
server.MapGet("/ok", () => { counts.AddOrUpdate("ok", 1, (_, v) => v + 1); return Results.Text("ok"); });
await server.StartAsync();

static void P(string s) => Console.WriteLine(s);
int Count(string path) => counts.TryGetValue(path, out int v) ? v : 0;
void ResetServer() { counts.Clear(); gate = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously); }
var events = new ConcurrentDictionary<string, int>();

IHttpClientFactory Factory(Action<HttpStandardResilienceOptions>? configure, params string[] names)
{
    var services = new ServiceCollection();
    services.AddLogging(b => b.ClearProviders().AddProvider(new EventCounter(events)).SetMinimumLevel(LogLevel.Debug));
    foreach (string name in names)
    {
        var builder = services.AddHttpClient(name, c => c.BaseAddress = new Uri(Base))
            .ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler { UseProxy = false });
        if (configure is null) builder.AddStandardResilienceHandler();
        else builder.AddStandardResilienceHandler(configure);
    }
    return services.BuildServiceProvider().GetRequiredService<IHttpClientFactory>();
}

static string Outcome(Task<HttpResponseMessage> t) => t.Status switch
{
    TaskStatus.RanToCompletion => $"HTTP {(int)t.Result.StatusCode}",
    TaskStatus.Canceled => "canceled",
    TaskStatus.Faulted => t.Exception!.InnerException!.GetType().FullName!,
    _ => "not finished",
};
static string Tally(IEnumerable<Task<HttpResponseMessage>> tasks) =>
    string.Join(", ", tasks.GroupBy(Outcome).OrderBy(g => g.Key).Select(g => $"{g.Key} x{g.Count()}"));
static string Describe(Exception e)
{
    string s = $"{e.GetType().FullName}: {e.Message}";
    if (e is RateLimiterRejectedException r)
        s += $" [RetryAfter={(r.RetryAfter?.ToString() ?? "null")}]";
    if (e.InnerException is not null) s += $" --> inner {e.InnerException.GetType().FullName}";
    return s;
}
async Task WaitFor(Func<bool> cond, int maxMs)
{
    for (int waited = 0; !cond() && waited < maxMs; waited += 50) await Task.Delay(50);
}
string Events() => string.Join(", ", events.OrderBy(kv => kv.Key).Select(kv => $"{kv.Key} x{kv.Value}"));

P($"runtime: {RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSArchitecture}");
static string Ver(Type t) => System.Reflection.CustomAttributeExtensions.GetCustomAttribute<System.Reflection.AssemblyInformationalVersionAttribute>(t.Assembly)!.InformationalVersion.Split('+')[0];
P($"package: Microsoft.Extensions.Http.Resilience {Ver(typeof(HttpStandardResilienceOptions))}, Polly.RateLimiting {Ver(typeof(RateLimiterRejectedException))}");
var d = new HttpStandardResilienceOptions();
P($"defaults: RateLimiter.DefaultRateLimiterOptions PermitLimit={d.RateLimiter.DefaultRateLimiterOptions.PermitLimit} QueueLimit={d.RateLimiter.DefaultRateLimiterOptions.QueueLimit} QueueProcessingOrder={d.RateLimiter.DefaultRateLimiterOptions.QueueProcessingOrder}");

string[] all = ["defaults-1050", "permit2-queue0", "permit2-queue2", "order-retry-holds-permit", "per-client-name"];
foreach (string s in args.Length > 0 ? args : all)
{
    P($"== {s}");
    ResetServer(); events.Clear();
    try
    {
        switch (s)
        {
            case "defaults-1050":
            {
                // 1,050 concurrent calls through the default pipeline (1,000 permits, queue 0).
                var client = Factory(null, "d").CreateClient("d");
                var tasks = Enumerable.Range(0, 1050).Select(_ => client.GetAsync("/hold")).ToList();
                await WaitFor(() => Count("hold") >= 1000 && tasks.Count(t => t.IsCompleted) >= 50, 8000);
                P($"defaults-1050: while the gate is shut: server saw /hold x{Count("hold")}; finished calls: {Tally(tasks.Where(t => t.IsCompleted))}");
                var firstRejected = tasks.FirstOrDefault(t => t.IsFaulted);
                if (firstRejected is not null) P($"defaults-1050: a rejected call: {Describe(firstRejected.Exception!.InnerException!)}");
                gate.TrySetResult();
                await Task.WhenAll(tasks.Select(t => t.ContinueWith(_ => { })));
                P($"defaults-1050: after the gate opened: {Tally(tasks)}; server saw /hold x{Count("hold")}");
                P($"defaults-1050: resilience log events: {Events()}");
                break;
            }
            case "permit2-queue0":
            case "permit2-queue2":
            {
                int queue = s.EndsWith('2') ? 2 : 0, n = queue == 0 ? 5 : 6;
                var client = Factory(o => { o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 2; o.RateLimiter.DefaultRateLimiterOptions.QueueLimit = queue; }, "p").CreateClient("p");
                var tasks = Enumerable.Range(0, n).Select(_ => client.GetAsync("/hold")).ToList();
                await WaitFor(() => Count("hold") >= 2 && tasks.Count(t => t.IsCompleted) >= n - 2 - queue, 5000);
                await Task.Delay(500);
                P($"{s}: PermitLimit=2 QueueLimit={queue}, {n} concurrent calls; gate shut: server saw /hold x{Count("hold")}; finished: {Tally(tasks.Where(t => t.IsCompleted))}; not finished x{tasks.Count(t => !t.IsCompleted)}");
                gate.TrySetResult();
                await Task.WhenAll(tasks.Select(t => t.ContinueWith(_ => { })));
                P($"{s}: after the gate opened: {Tally(tasks)}; server saw /hold x{Count("hold")}");
                P($"{s}: resilience log events: {Events()}");
                break;
            }
            case "order-retry-holds-permit":
            {
                // PermitLimit 1: a call that keeps getting 500 holds the permit through all its retries.
                var client = Factory(o => { o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 1; o.RateLimiter.DefaultRateLimiterOptions.QueueLimit = 0; }, "o").CreateClient("o");
                Task<HttpResponseMessage> a = client.GetAsync("/fail");
                await WaitFor(() => Count("fail") >= 1, 5000);
                bool aRunning = !a.IsCompleted;
                Task<HttpResponseMessage> b = client.GetAsync("/ok");
                await b.ContinueWith(_ => { });
                P($"order-retry-holds-permit: call A (/fail) running={aRunning} after its attempt 1; call B (/ok) -> {(b.IsFaulted ? Describe(b.Exception!.InnerException!) : Outcome(b))}; server saw /ok x{Count("ok")}");
                await a.ContinueWith(_ => { });
                P($"order-retry-holds-permit: call A -> {Outcome(a)}; server saw /fail x{Count("fail")}");
                Task<HttpResponseMessage> c = client.GetAsync("/ok");
                await c.ContinueWith(_ => { });
                P($"order-retry-holds-permit: call C (/ok) after A ended -> {Outcome(c)}; server saw /ok x{Count("ok")}");
                P($"order-retry-holds-permit: resilience log events: {Events()}");
                break;
            }
            case "per-client-name":
            {
                // One limiter per named client: two CreateClient("n1") share it, "n2" has its own.
                var f = Factory(o => { o.RateLimiter.DefaultRateLimiterOptions.PermitLimit = 1; o.RateLimiter.DefaultRateLimiterOptions.QueueLimit = 0; }, "n1", "n2");
                Task<HttpResponseMessage> h = f.CreateClient("n1").GetAsync("/hold");
                await WaitFor(() => Count("hold") >= 1, 5000);
                Task<HttpResponseMessage> same = f.CreateClient("n1").GetAsync("/ok");
                Task<HttpResponseMessage> other = f.CreateClient("n2").GetAsync("/ok");
                await Task.WhenAll(same.ContinueWith(_ => { }), other.ContinueWith(_ => { }));
                P($"per-client-name: PermitLimit=1; n1 holds its permit; a second CreateClient(\"n1\") -> {Outcome(same)}; CreateClient(\"n2\") -> {Outcome(other)}; server saw /ok x{Count("ok")}");
                gate.TrySetResult();
                await h.ContinueWith(_ => { });
                P($"per-client-name: the held n1 call -> {Outcome(h)}");
                break;
            }
        }
    }
    catch (Exception e) { P($"{s}: probe error {Describe(e)}"); }
    gate.TrySetResult();
}
await server.StopAsync();

sealed class EventCounter(ConcurrentDictionary<string, int> events) : ILoggerProvider
{
    public ILogger CreateLogger(string category) => new L(category, events);
    public void Dispose() { }
    sealed class L(string category, ConcurrentDictionary<string, int> events) : ILogger
    {
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel level) => category.StartsWith("Polly");
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? ex, Func<TState, Exception?, string> fmt)
        {
            // Count resilience events by their event name and the source (pipeline/instance/strategy) in the message.
            string msg = fmt(state, ex);
            if (events.Count < 1000 && Environment.GetEnvironmentVariable("RL_DUMP_LOG") == "1") Console.WriteLine($"  log {level} {category}: {msg}");
            int i = msg.IndexOf("Source: '", StringComparison.Ordinal);
            string strategy = i < 0 ? "" : msg[(i + 9)..msg.IndexOf('\'', i + 9)];
            int j = msg.IndexOf("Resilience event occurred. EventName: '", StringComparison.Ordinal);
            string ev = j < 0 ? id.Name ?? id.Id.ToString() : msg[(j + 39)..msg.IndexOf('\'', j + 39)];
            events.AddOrUpdate($"{ev}/{strategy}/{level}", 1, (_, v) => v + 1);
        }
    }
}
