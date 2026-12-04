// T-203 re-run, 2026-12-04: four "(analysis, ours)" claims of the T-94 localization lab (../../LocLab).
// Same project file and .resx files as the T-94 lab (copies; ../out/00-resx-hashes.txt compares them).
// Modes: region, flow, invariant, web.
using System.Collections.Concurrent;
using System.Globalization;
using System.Reflection;
using System.Resources;
using Microsoft.AspNetCore.Localization;
using Microsoft.Extensions.Localization;

namespace LocLab;

public class Messages { }   // marker type in the root namespace → base name LocLab.Resources.Messages

public static class Program
{
    public static async Task Main(string[] args)
    {
        var mode = args.FirstOrDefault() ?? "region";
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        Console.WriteLine($"mode={mode} runtime={Environment.Version} os={System.Runtime.InteropServices.RuntimeInformation.OSDescription}");
        Console.WriteLine($"env DOTNET_SYSTEM_GLOBALIZATION_INVARIANT={Environment.GetEnvironmentVariable("DOTNET_SYSTEM_GLOBALIZATION_INVARIANT") ?? "(unset)"} DOTNET_SYSTEM_GLOBALIZATION_PREDEFINED_CULTURES_ONLY={Environment.GetEnvironmentVariable("DOTNET_SYSTEM_GLOBALIZATION_PREDEFINED_CULTURES_ONLY") ?? "(unset)"}");
        Console.WriteLine($"GlobalizationMode: {GlobalizationModeState()}");
        if (mode == "region") RegionChecks();
        else if (mode == "flow") await FlowChecks();
        else if (mode == "invariant") InvariantChecks();
        else if (mode == "web") await WebChecks(args.Skip(1).FirstOrDefault() ?? "B");
    }

    // Internal System.Globalization.GlobalizationMode (Invariant, PredefinedCulturesOnly, UseNls), read by reflection.
    static string GlobalizationModeState()
    {
        var t = typeof(CultureInfo).Assembly.GetType("System.Globalization.GlobalizationMode");
        if (t is null) return "(type not found)";
        string Prop(string n)
        {
            var p = t.GetProperty(n, BindingFlags.NonPublic | BindingFlags.Public | BindingFlags.Static);
            try { return p is null ? "(no property)" : p.GetValue(null)?.ToString() ?? "null"; }
            catch (Exception e) { return e.GetType().Name; }
        }
        return $"Invariant={Prop("Invariant")} PredefinedCulturesOnly={Prop("PredefinedCulturesOnly")} UseNls={Prop("UseNls")}";
    }

    static string Try(Func<string> f)
    {
        try { return f(); }
        catch (Exception e) { return $"{e.GetType().Name}: {e.Message}"; }
    }

    // ---- Claim 1: a neutral culture has no region, so no currency.
    static void RegionChecks()
    {
        foreach (var c in new[] { "fr", "fr-FR", "fr-CA", "en", "de", "sr-Cyrl", "zh-Hans" })
        {
            Console.WriteLine($"CultureInfo(\"{c}\"): {Try(() => { var ci = CultureInfo.GetCultureInfo(c); return $"IsNeutralCulture={ci.IsNeutralCulture} LCID={ci.LCID} CurrencySymbol='{ci.NumberFormat.CurrencySymbol}' 1234.5m.ToString(\"C\")='{1234.5m.ToString("C", ci)}'"; })}");
        }
        Console.WriteLine("-- new RegionInfo(string)");
        foreach (var n in new[] { "fr", "FR", "fr-FR", "fr-CA", "en", "de", "sr-Cyrl", "zh-Hans" })
            Console.WriteLine($"new RegionInfo(\"{n}\"): {Try(() => { var r = new RegionInfo(n); return $"Name={r.Name} EnglishName={r.EnglishName} ISOCurrencySymbol={r.ISOCurrencySymbol} CurrencySymbol='{r.CurrencySymbol}'"; })}");
        Console.WriteLine("-- new RegionInfo(int culture) with the LCID of a culture");
        foreach (var c in new[] { "fr", "fr-FR", "de", "sr-Cyrl" })
        {
            var lcid = CultureInfo.GetCultureInfo(c).LCID;
            Console.WriteLine($"new RegionInfo({lcid}) [LCID of {c}]: {Try(() => { var r = new RegionInfo(lcid); return $"Name={r.Name} ISOCurrencySymbol={r.ISOCurrencySymbol}"; })}");
        }
        Console.WriteLine($"CultureInfo.CreateSpecificCulture(\"fr\").Name = {CultureInfo.CreateSpecificCulture("fr").Name}");
        Console.WriteLine("-- every neutral and every specific culture on this machine");
        foreach (var (label, types) in new[] { ("neutral", CultureTypes.NeutralCultures), ("specific", CultureTypes.SpecificCultures) })
        {
            var all = CultureInfo.GetCultures(types).Where(ci => ci.Name != "").ToList();
            var generic = all.Where(ci => ci.NumberFormat.CurrencySymbol == "¤").ToList();
            var regionOk = all.Count(ci => { try { _ = new RegionInfo(ci.Name); return true; } catch { return false; } });
            Console.WriteLine($"{label}: {all.Count} cultures; CurrencySymbol '¤' in {generic.Count}; new RegionInfo(name) succeeds for {regionOk}");
            var notGeneric = all.Except(generic).Select(ci => $"{ci.Name}='{ci.NumberFormat.CurrencySymbol}'").ToList();
            Console.WriteLine($"   {label} cultures whose CurrencySymbol is not '¤' ({notGeneric.Count}): {string.Join(" ", notGeneric.Take(40))}{(notGeneric.Count > 40 ? " …" : "")}");
            if (label == "specific")
                Console.WriteLine($"   specific cultures with '¤' ({generic.Count}): {string.Join(" ", generic.Select(ci => ci.Name).Take(40))}{(generic.Count > 40 ? " …" : "")}");
        }
    }

    // ---- Claim 2: a culture set at the start of a request or job reaches the work it starts.
    static string Now() => $"{CultureInfo.CurrentUICulture.Name}/{CultureInfo.CurrentCulture.Name}";

    static async Task FlowChecks()
    {
        const int N = 16;
        ThreadPool.GetMinThreads(out var minW, out var minIo);
        Console.WriteLine($"process start: culture {Now()} on thread {Environment.CurrentManagedThreadId}; DefaultThreadCurrentCulture={CultureInfo.DefaultThreadCurrentCulture?.Name ?? "null"}; ThreadPool min worker threads {minW}");

        // Warm-up: N pool work items run at the same time (a barrier holds them), so N pool threads exist and have
        // run other work. Each sets its own culture to de-DE first, as "other work" that changed the culture would.
        var warmed = new ConcurrentDictionary<int, string>();
        using (var barrier = new Barrier(N))
        {
            var tasks = Enumerable.Range(0, N).Select(_ => Task.Factory.StartNew(() =>
            {
                CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("de-DE");
                warmed[Environment.CurrentManagedThreadId] = Now();
                barrier.SignalAndWait(TimeSpan.FromSeconds(30));
            }, CancellationToken.None, TaskCreationOptions.None, TaskScheduler.Default)).ToArray();
            await Task.WhenAll(tasks);
        }
        Console.WriteLine($"warm-up: {warmed.Count} distinct pool threads ran a work item that set de-DE/de-DE; after the warm-up the starting code sees {Now()}");
        Console.WriteLine($"ThreadPool.ThreadCount after warm-up: {ThreadPool.ThreadCount}");

        // The "job": set both cultures, then start work in several ways.
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo("fr-CA");
        CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo("fr-CA");
        Console.WriteLine($"job start: set both cultures to fr-CA on thread {Environment.CurrentManagedThreadId}");

        async Task Report(string label, Func<Action<string>, Task> start)
        {
            var seen = new ConcurrentBag<(int tid, string cul)>();
            await start(cul => seen.Add((Environment.CurrentManagedThreadId, cul)));
            var byCulture = seen.GroupBy(s => s.cul).Select(g => $"{g.Key} x{g.Count()}");
            var tids = seen.Select(s => s.tid).Distinct().ToList();
            Console.WriteLine($"{label,-58} {string.Join(", ", byCulture)}; {tids.Count} distinct threads, {tids.Count(warmed.ContainsKey)} of them warm-up threads");
        }

        await Report("Task.Run x32", async rec =>
            await Task.WhenAll(Enumerable.Range(0, 32).Select(_ => Task.Run(() => { rec(Now()); Thread.Sleep(5); }))));
        await Report("ThreadPool.QueueUserWorkItem x32", async rec =>
        {
            using var cd = new CountdownEvent(32);
            for (int i = 0; i < 32; i++) ThreadPool.QueueUserWorkItem(_ => { rec(Now()); Thread.Sleep(5); cd.Signal(); });
            await Task.Run(() => cd.Wait(TimeSpan.FromSeconds(30)));
        });
        await Report("ThreadPool.UnsafeQueueUserWorkItem x32 (no ExecutionContext)", async rec =>
        {
            using var cd = new CountdownEvent(32);
            for (int i = 0; i < 32; i++) ThreadPool.UnsafeQueueUserWorkItem(_ => { rec(Now()); Thread.Sleep(5); cd.Signal(); }, null);
            await Task.Run(() => cd.Wait(TimeSpan.FromSeconds(30)));
        });
        await Report("Task.Run x32 inside ExecutionContext.SuppressFlow()", async rec =>
        {
            Task[] ts;
            using (ExecutionContext.SuppressFlow())
                ts = Enumerable.Range(0, 32).Select(_ => Task.Run(() => { rec(Now()); Thread.Sleep(5); })).ToArray();
            await Task.WhenAll(ts);
        });
        await Report("new Thread x4", rec =>
        {
            var th = Enumerable.Range(0, 4).Select(_ => new Thread(() => rec(Now()))).ToList();
            th.ForEach(t => t.Start()); th.ForEach(t => t.Join());
            return Task.CompletedTask;
        });
        await Report("continuation after await Task.Delay(10), x32 in sequence", async rec =>
        {
            for (int i = 0; i < 32; i++) { await Task.Delay(10); rec(Now()); }
        });
        await Report("continuation after await Task.Delay(10).ConfigureAwait(false)", async rec =>
        {
            for (int i = 0; i < 32; i++) { await Task.Delay(10).ConfigureAwait(false); rec(Now()); }
        });
        Console.WriteLine($"end of job: {Now()} on thread {Environment.CurrentManagedThreadId}");
    }

    // ---- Claim 3: invariant globalization and PredefinedCulturesOnly.
    static void InvariantChecks()
    {
        Console.WriteLine($"CurrentCulture='{CultureInfo.CurrentCulture.Name}' CurrentUICulture='{CultureInfo.CurrentUICulture.Name}'");
        foreach (var c in new[] { "fr", "fr-FR", "fr-CA", "xx-YY" })
        {
            Console.WriteLine($"new CultureInfo(\"{c}\") -> {Try(() => { var ci = new CultureInfo(c); return $"'{ci.Name}' IsNeutral={ci.IsNeutralCulture} Parent='{ci.Parent.Name}' LCID={ci.LCID} CurrencySymbol='{ci.NumberFormat.CurrencySymbol}' NumberDecimalSeparator='{ci.NumberFormat.NumberDecimalSeparator}'"; })}");
            Console.WriteLine($"CultureInfo.GetCultureInfo(\"{c}\") -> {Try(() => $"'{CultureInfo.GetCultureInfo(c).Name}'")}");
        }
        var rm = new ResourceManager("LocLab.Resources.Messages", typeof(Messages).Assembly);
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddLocalization(o => o.ResourcesPath = "Resources");
        using var sp = services.BuildServiceProvider();
        var loc = sp.GetRequiredService<IStringLocalizer<Messages>>();
        foreach (var c in new[] { "fr", "fr-CA", "fr-FR" })
        {
            var r = Try(() =>
            {
                var ci = new CultureInfo(c);
                CultureInfo.CurrentCulture = ci; CultureInfo.CurrentUICulture = ci;
                var g = loc["Greeting"];
                return $"ResourceManager.GetString(Greeting, {c})='{rm.GetString("Greeting", ci)}' IStringLocalizer Greeting='{g.Value}' notFound={g.ResourceNotFound} Price='{loc["Price", 1234.5m]}'";
            });
            Console.WriteLine($"UI culture and culture {c}: {r}");
        }
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture; CultureInfo.CurrentUICulture = CultureInfo.InvariantCulture;
        Console.WriteLine($"loaded satellite assemblies: {string.Join(", ", AppDomain.CurrentDomain.GetAssemblies().Select(a => a.GetName()).Where(n => n.Name == "LocLab.resources").Select(n => $"{n.Name} culture={n.CultureName}"))}");
        Console.WriteLine($"1234.5m.ToString(\"C\") under the invariant culture = {1234.5m.ToString("C")}");
    }

    // ---- Claim 4 (and claim 2 inside a request): request localization with specific cultures.
    static async Task WebChecks(string config)
    {
        var builder = WebApplication.CreateBuilder();
        builder.Logging.ClearProviders();
        builder.Services.AddLocalization(o => o.ResourcesPath = "Resources");
        var app = builder.Build();
        // A: the T-94 lab's set. B: specific French cultures added to both lists. C: specific cultures for formatting,
        // neutral fr for text.
        var (cultures, uiCultures) = config switch
        {
            "A" => (new[] { "en-US", "fr" }, new[] { "en-US", "fr" }),
            "B" => (new[] { "en-US", "fr", "fr-FR", "fr-CA" }, new[] { "en-US", "fr", "fr-FR", "fr-CA" }),
            "C" => (new[] { "en-US", "fr-FR", "fr-CA" }, new[] { "en-US", "fr" }),
            _ => throw new ArgumentException(config)
        };
        Console.WriteLine($"config {config}: SupportedCultures=[{string.Join(",", cultures)}] SupportedUICultures=[{string.Join(",", uiCultures)}] default en-US");
        try
        {
            app.UseRequestLocalization(o =>
            {
                o.SetDefaultCulture("en-US").AddSupportedCultures(cultures).AddSupportedUICultures(uiCultures);
                o.ApplyCurrentCultureToResponseHeaders = true;
            });
        }
        catch (Exception e) { Console.WriteLine($"UseRequestLocalization threw {e.GetType().Name}: {e.Message}"); return; }
        app.MapGet("/", (HttpContext ctx, IStringLocalizer<Messages> loc) =>
        {
            var f = ctx.Features.Get<IRequestCultureFeature>();
            return $"culture={CultureInfo.CurrentCulture.Name} ui={CultureInfo.CurrentUICulture.Name} provider={f?.Provider?.GetType().Name ?? "(default)"} greeting={loc["Greeting"].Value} price={loc["Price", 1234.5m].Value}";
        });
        // Culture flow inside a request: the middleware set the cultures before the handler runs.
        app.MapGet("/flow", async () =>
        {
            var lines = new List<string> { $"handler: {Now()}" };
            lines.Add($"Task.Run: {await Task.Run(Now)}");
            var tcs = new TaskCompletionSource<string>();
            ThreadPool.QueueUserWorkItem(_ => tcs.SetResult(Now()));
            lines.Add($"QueueUserWorkItem: {await tcs.Task}");
            var tcs2 = new TaskCompletionSource<string>();
            ThreadPool.UnsafeQueueUserWorkItem(_ => tcs2.SetResult(Now()), null);
            lines.Add($"UnsafeQueueUserWorkItem: {await tcs2.Task}");
            await Task.Delay(10);
            lines.Add($"after await Task.Delay: {Now()}");
            return string.Join("; ", lines);
        });
        app.Urls.Add("http://127.0.0.1:0");
        try { await app.StartAsync(); }
        catch (Exception e) { Console.WriteLine($"StartAsync threw {e.GetType().Name}: {e.Message}"); return; }
        using var http = new HttpClient { BaseAddress = new Uri(app.Urls.First()) };
        var cases = new (string label, string path, string? acceptLanguage)[]
        {
            ("no hints", "/", null),
            ("Accept-Language fr-CA", "/", "fr-CA"),
            ("Accept-Language fr-CA,fr;q=0.9", "/", "fr-CA,fr;q=0.9"),
            ("Accept-Language fr-FR", "/", "fr-FR"),
            ("Accept-Language fr", "/", "fr"),
            ("Accept-Language fr-BE (not listed)", "/", "fr-BE"),
            ("query culture=fr-CA", "/?culture=fr-CA", null),
            ("flow, query culture=fr-CA", "/flow?culture=fr-CA", null),
            ("flow, Accept-Language fr", "/flow", "fr"),
        };
        foreach (var (label, path, al) in cases)
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, path);
            if (al is not null) req.Headers.TryAddWithoutValidation("Accept-Language", al);
            using var res = await http.SendAsync(req);
            var body = await res.Content.ReadAsStringAsync();
            Console.WriteLine($"{label,-36} -> {(int)res.StatusCode} {body}  Content-Language={string.Join(",", res.Content.Headers.ContentLanguage)}");
        }
        await app.StopAsync();
    }
}
