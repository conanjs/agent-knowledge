// T-94 lab, 2026-12-04: IStringLocalizer, ResourceManager, satellite assemblies and request localization.
// Modes: console (default), web, invariant. Resources: Resources/Messages{,.fr,.fr-CA}.resx and Resources/Shared.resx.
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
        var mode = args.FirstOrDefault() ?? "console";
        Console.OutputEncoding = System.Text.Encoding.UTF8;
        Console.WriteLine($"mode={mode} runtime={Environment.Version} os={System.Runtime.InteropServices.RuntimeInformation.OSDescription}");
        if (mode == "console") await ConsoleChecks();
        else if (mode == "web") await WebChecks();
        else if (mode == "invariant") InvariantChecks();
    }

    static void Set(string ui, string? fmt = null)
    {
        CultureInfo.CurrentUICulture = CultureInfo.GetCultureInfo(ui);
        CultureInfo.CurrentCulture = CultureInfo.GetCultureInfo(fmt ?? ui);
    }

    static string Show(LocalizedString s) => $"\"{s.Value}\" notFound={s.ResourceNotFound} searched={s.SearchedLocation}";

    static async Task ConsoleChecks()
    {
        var services = new ServiceCollection();
        services.AddLogging();
        services.AddLocalization(o => o.ResourcesPath = "Resources");
        using var sp = services.BuildServiceProvider();
        var loc = sp.GetRequiredService<IStringLocalizer<Messages>>();
        var factory = sp.GetRequiredService<IStringLocalizerFactory>();

        Console.WriteLine("== 1. lookup per UI culture (CurrentCulture = UI culture)");
        foreach (var c in new[] { "en-US", "fr", "fr-FR", "fr-CA", "fr-BE", "de-DE", "" })
        {
            Set(c);
            Console.WriteLine($"[{(c == "" ? "invariant" : c)}] parent={CultureInfo.CurrentUICulture.Parent.Name}");
            Console.WriteLine($"   Greeting    {Show(loc["Greeting"])}");
            Console.WriteLine($"   OnlyNeutral {Show(loc["OnlyNeutral"])}");
            Console.WriteLine($"   Missing     {Show(loc["Missing"])}");
            Console.WriteLine($"   Price       \"{loc["Price", 1234.5m]}\"");
        }

        Console.WriteLine("== 2. split cultures: text from CurrentUICulture, formatting from CurrentCulture");
        Set("fr", "en-US");
        Console.WriteLine($"   UI=fr Culture=en-US Price \"{loc["Price", 1234.5m]}\" Hello \"{loc["Hello", "Ana"]}\"");
        Set("en-US", "fr-FR");
        Console.WriteLine($"   UI=en-US Culture=fr-FR Price \"{loc["Price", 1234.5m]}\"");
        Set("fr-CA");
        Console.WriteLine($"   UI=fr-CA Culture=fr-CA Price \"{loc["Price", 1234.5m]}\" (template from fr, number and currency from fr-CA)");
        var missingFmt = loc["No {0} here", 42];
        Console.WriteLine($"   missing key used as format: {Show(missingFmt)}");

        Console.WriteLine("== 3. GetAllStrings under fr-CA");
        Set("fr-CA");
        Console.WriteLine("   includeParentCultures=true : " + string.Join(", ", loc.GetAllStrings(true).Select(s => $"{s.Name}={s.Value}")));
        Console.WriteLine("   includeParentCultures=false: " + string.Join(", ", loc.GetAllStrings(false).Select(s => $"{s.Name}={s.Value}")));

        Console.WriteLine("== 4. shared-resource class in namespace LocLab.Resources with ResourcesPath=Resources");
        Set("en-US");
        var sharedTyped = sp.GetRequiredService<IStringLocalizer<LocLab.Resources.Shared>>();
        Console.WriteLine($"   IStringLocalizer<LocLab.Resources.Shared>[Key] {Show(sharedTyped["Key"])}");
        var sharedNamed = factory.Create("Shared", "LocLab");
        Console.WriteLine($"   factory.Create(\"Shared\", \"LocLab\")[Key] {Show(sharedNamed["Key"])}");
        try { var all = sharedTyped.GetAllStrings(true).ToList(); Console.WriteLine($"   GetAllStrings(true) on the wrong base name: {all.Count} strings"); }
        catch (Exception e) { Console.WriteLine($"   GetAllStrings(true) on the wrong base name: {e.GetType().Name}: {e.Message}"); }

        Console.WriteLine("== 5. ResourceManager directly");
        var asm = typeof(Messages).Assembly;
        Console.WriteLine("   main assembly manifest resources: " + string.Join(", ", asm.GetManifestResourceNames()));
        var rm = new ResourceManager("LocLab.Resources.Messages", asm);
        foreach (var c in new[] { "fr-CA", "fr-FR", "de-DE" })
            Console.WriteLine($"   GetString(Greeting, {c}) = {rm.GetString("Greeting", CultureInfo.GetCultureInfo(c))}; GetString(Price, {c}) = {rm.GetString("Price", CultureInfo.GetCultureInfo(c))}");
        Console.WriteLine($"   GetString(Missing) is null: {rm.GetString("Missing") is null}");
        try { new ResourceManager("LocLab.Nope", asm).GetString("Greeting"); Console.WriteLine("   wrong base name: no exception"); }
        catch (Exception e) { Console.WriteLine($"   wrong base name: {e.GetType().Name}"); }
        foreach (var c in new[] { "fr", "fr-CA" })
        {
            try
            {
                var sat = asm.GetSatelliteAssembly(CultureInfo.GetCultureInfo(c));
                Console.WriteLine($"   satellite {c}: {sat.GetName().Name}, culture={sat.GetName().CultureName}, file={Path.GetRelativePath(AppContext.BaseDirectory, sat.Location)}, resources={string.Join(",", sat.GetManifestResourceNames())}, types={sat.GetTypes().Length}");
            }
            catch (Exception e) { Console.WriteLine($"   satellite {c}: {e.GetType().Name}"); }
        }
        try { asm.GetSatelliteAssembly(CultureInfo.GetCultureInfo("de")); Console.WriteLine("   satellite de: found"); }
        catch (Exception e) { Console.WriteLine($"   satellite de: {e.GetType().Name}"); }
        var nrl = asm.GetCustomAttribute<NeutralResourcesLanguageAttribute>();
        Console.WriteLine($"   NeutralResourcesLanguageAttribute: {(nrl is null ? "(none)" : nrl.CultureName + " " + nrl.Location)}");

        Console.WriteLine("== 6. culture flows into async work");
        Set("fr-CA");
        var inside = await Task.Run(() => $"{CultureInfo.CurrentUICulture.Name}/{CultureInfo.CurrentCulture.Name}");
        Console.WriteLine($"   set fr-CA before Task.Run; inside the task: {inside}");
        var t = new Thread(() => Console.WriteLine($"   new Thread started after setting fr-CA: {CultureInfo.CurrentUICulture.Name}/{CultureInfo.CurrentCulture.Name}"));
        t.Start(); t.Join();
    }

    static async Task WebChecks()
    {
        var builder = WebApplication.CreateBuilder();
        builder.Logging.ClearProviders();
        builder.Services.AddLocalization(o => o.ResourcesPath = "Resources");
        var app = builder.Build();
        var supported = new[] { "en-US", "fr" };
        app.UseRequestLocalization(o =>
        {
            o.SetDefaultCulture("en-US").AddSupportedCultures(supported).AddSupportedUICultures(supported);
            o.ApplyCurrentCultureToResponseHeaders = true;
        });
        app.MapGet("/", (HttpContext ctx, IStringLocalizer<Messages> loc) =>
        {
            var f = ctx.Features.Get<IRequestCultureFeature>();
            return $"culture={CultureInfo.CurrentCulture.Name} ui={CultureInfo.CurrentUICulture.Name} provider={f?.Provider?.GetType().Name ?? "(default)"} greeting={loc["Greeting"].Value}";
        });
        app.Urls.Add("http://127.0.0.1:0");
        await app.StartAsync();
        var url = app.Urls.First();
        var opts = app.Services.GetRequiredService<Microsoft.Extensions.Options.IOptions<RequestLocalizationOptions>>();
        using var http = new HttpClient { BaseAddress = new Uri(url) };
        var cases = new (string label, string query, string? acceptLanguage, string? cookie)[]
        {
            ("no hints", "", null, null),
            ("query culture=fr", "?culture=fr", null, null),
            ("query ui-culture=fr only", "?ui-culture=fr", null, null),
            ("query culture=en-US&ui-culture=fr", "?culture=en-US&ui-culture=fr", null, null),
            ("query culture=de (unsupported)", "?culture=de", null, null),
            ("query culture=fr-CA (child of supported fr)", "?culture=fr-CA", null, null),
            ("Accept-Language fr-CA,fr;q=0.9", "", "fr-CA,fr;q=0.9", null),
            ("Accept-Language de-DE,es;q=0.9,fr;q=0.8", "", "de-DE,es;q=0.9,fr;q=0.8", null),
            ("Accept-Language de,es,it,fr (fr is 4th)", "", "de,es,it,fr", null),
            ("cookie c=fr|uic=fr", "", null, "c=fr|uic=fr"),
            ("cookie c=fr|uic=fr + query culture=en-US", "?culture=en-US", null, "c=fr|uic=fr"),
            ("cookie c=fr|uic=fr + Accept-Language en-US", "", "en-US", "c=fr|uic=fr"),
        };
        foreach (var (label, query, al, cookie) in cases)
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, "/" + query);
            if (al is not null) req.Headers.TryAddWithoutValidation("Accept-Language", al);
            if (cookie is not null) req.Headers.TryAddWithoutValidation("Cookie", $"{CookieRequestCultureProvider.DefaultCookieName}={Uri.EscapeDataString(cookie)}");
            using var res = await http.SendAsync(req);
            var body = await res.Content.ReadAsStringAsync();
            Console.WriteLine($"{label,-48} -> {body}  Content-Language={string.Join(",", res.Content.Headers.ContentLanguage)}");
        }
        Console.WriteLine($"cookie name: {CookieRequestCultureProvider.DefaultCookieName}; MakeCookieValue(fr, en-US) = {CookieRequestCultureProvider.MakeCookieValue(new RequestCulture("fr", "en-US"))}");
        var o = opts.Value;
        var al3 = o.RequestCultureProviders.OfType<AcceptLanguageHeaderRequestCultureProvider>().FirstOrDefault();
        Console.WriteLine($"options from DI (not the ones passed to UseRequestLocalization): providers={string.Join(",", o.RequestCultureProviders.Select(p => p.GetType().Name))} FallBackToParentCultures={o.FallBackToParentCultures} FallBackToParentUICultures={o.FallBackToParentUICultures} MaximumAcceptLanguageHeaderValuesToTry={al3?.MaximumAcceptLanguageHeaderValuesToTry}");
        await app.StopAsync();
    }

    static void InvariantChecks()
    {
        Console.WriteLine($"Invariant switch: {AppContext.TryGetSwitch("System.Globalization.Invariant", out var inv) && inv}; CurrentUICulture='{CultureInfo.CurrentUICulture.Name}'");
        foreach (var c in new[] { "fr-FR", "fr" })
        {
            try { var ci = new CultureInfo(c); Console.WriteLine($"new CultureInfo(\"{c}\") -> '{ci.Name}'"); }
            catch (Exception e) { Console.WriteLine($"new CultureInfo(\"{c}\") -> {e.GetType().Name}"); }
        }
        var rm = new ResourceManager("LocLab.Resources.Messages", typeof(Messages).Assembly);
        Console.WriteLine($"ResourceManager Greeting under the current UI culture: {rm.GetString("Greeting")}");
        Console.WriteLine($"1234.5m.ToString(\"C\") = {1234.5m.ToString("C")}");
    }
}
