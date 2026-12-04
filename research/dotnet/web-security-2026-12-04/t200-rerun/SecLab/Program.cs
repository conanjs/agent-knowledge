// T-109 lab, 2026-12-04: CORS, antiforgery, HTTPS redirection and HSTS, Data Protection, user secrets (.NET 10).
// Modes: options | cors | antiforgery <env> [nomw] | https | dp <1|2> <keysDir> <contentRoot> <appName|-> <dpapi 0|1> <stateFile> | config [args]
// T-200 L8 N2 (2026-12-04) added one mode, afdp <1|2> <keysDir> <contentRoot> <stateFile>: run 1 gets an antiforgery
// cookie and token, run 2 (a restart) posts them with the key folder kept or replaced. Everything else is unchanged.
using System.Net;
using System.Net.Http.Json;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Xml.Linq;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Cors.Infrastructure;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.AspNetCore.HttpsPolicy;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

var mode = args.Length > 0 ? args[0] : "options";
Console.WriteLine($"mode={string.Join(' ', args)} runtime={System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription}");

switch (mode)
{
    case "options": Options(); break;
    case "cors": await Cors(); break;
    case "antiforgery": await Antiforgery(args[1], args.Length > 2 && args[2] == "nomw"); break;
    case "https": await Https(); break;
    case "dp": await Dp(args[1], args[2], args[3], args[4], args[5] == "1", args[6]); break;
    case "config": Config(args.Skip(1).ToArray()); break;
    case "afdp": await AfDp(args[1], args[2], args[3], args[4]); break;
}

// T-200 L8 N2: does an antiforgery cookie + token pair survive a restart whose key folder was replaced?
static async Task AfDp(string phase, string keysDir, string contentRoot, string stateFile)
{
    static void Keys(string when, string dir) => Console.WriteLine($"key files {when}: [{string.Join(", ",
        (Directory.Exists(dir) ? Directory.GetFiles(dir) : []).Select(f => XDocument.Load(f).Root!.Attribute("id")?.Value))}]");
    var b = NewBuilder("Production", contentRoot);
    b.Logging.AddFilter("Microsoft.AspNetCore.Antiforgery", LogLevel.Debug);
    b.Logging.AddFilter("Microsoft.AspNetCore.Http.RequestDelegateFactory", LogLevel.Debug);
    b.Logging.AddFilter("Microsoft.AspNetCore.DataProtection", LogLevel.Information);
    b.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(keysDir));
    b.Services.AddAntiforgery();
    var app = b.Build();
    app.UseAntiforgery();
    var disc = app.Services.GetRequiredService<IOptions<DataProtectionOptions>>().Value.ApplicationDiscriminator;
    Console.WriteLine($"phase {phase}: keys dir {keysDir}; content root {app.Environment.ContentRootPath}; ApplicationDiscriminator = {disc}");
    Keys("before start", keysDir);
    app.MapGet("/token", (HttpContext ctx, IAntiforgery af) =>
    {
        var t = af.GetAndStoreTokens(ctx);
        TokenStore.Last = t.RequestToken;
        return Results.Json(new { requestTokenLength = t.RequestToken!.Length });
    });
    app.MapPost("/todo", ([FromForm] string name) => $"saved {name}");
    app.MapPost("/manual", (HttpContext ctx) =>
    {
        var f = ctx.Features.Get<IAntiforgeryValidationFeature>();
        var e = f?.Error;
        Console.WriteLine($"    /manual saw IAntiforgeryValidationFeature: {(f is null ? "absent" : $"IsValid={f.IsValid}")}" +
            (e is null ? "" : $"; Error {e.GetType().Name}: {e.Message}") +
            (e?.InnerException is null ? "" : $"; inner {e.InnerException.GetType().Name}: {e.InnerException.Message.ReplaceLineEndings(" ")}"));
        return $"endpoint ran; IsValid={f?.IsValid}";
    }).WithMetadata(new RequireAntiforgeryTokenAttribute());
    await app.StartAsync();
    var (http, _) = Client(app);

    async Task<(string Cookie, string Token)> NewPair(string label)
    {
        using var res = await http.GetAsync("/token");
        var pair = res.Headers.GetValues("Set-Cookie").First().Split(';')[0];
        var name = pair.Split('=')[0];
        Console.WriteLine($"GET /token ({label}) -> {(int)res.StatusCode}; cookie name={name} (value {pair.Length - name.Length - 1} chars, not shown); request token {TokenStore.Last!.Length} chars (not shown)");
        return (pair, TokenStore.Last!);
    }
    HttpContent Form(string token) => new FormUrlEncodedContent(new Dictionary<string, string> { ["name"] = "milk", ["__RequestVerificationToken"] = token });

    if (phase == "1")
    {
        var (cookie, token) = await NewPair("run 1");
        await Show(http, HttpMethod.Post, "/todo", new() { ["Cookie"] = cookie }, Form(token), "[run 1: cookie + token from run 1] ");
        File.WriteAllLines(stateFile, [cookie, token]);
        Console.WriteLine("cookie and token saved for run 2");
    }
    else
    {
        var lines = File.ReadAllLines(stateFile);
        Console.WriteLine($"cookie name from run 1: {lines[0].Split('=')[0]}");
        await Show(http, HttpMethod.Post, "/todo", new() { ["Cookie"] = lines[0] }, Form(lines[1]), "[run 2: cookie + token from run 1] ");
        await Show(http, HttpMethod.Post, "/manual", new() { ["Cookie"] = lines[0] }, Form(lines[1]), "[run 2: cookie + token from run 1, metadata-only endpoint] ");
        var (cookie, token) = await NewPair("run 2, fresh pair");
        await Show(http, HttpMethod.Post, "/todo", new() { ["Cookie"] = cookie }, Form(token), "[run 2: fresh cookie + token from run 2] ");
    }
    await app.StopAsync();
    Keys("after stop", keysDir);
}

static void Options()
{
    var hsts = new HstsOptions();
    Console.WriteLine($"HstsOptions: MaxAge={hsts.MaxAge} IncludeSubDomains={hsts.IncludeSubDomains} Preload={hsts.Preload} ExcludedHosts=[{string.Join(", ", hsts.ExcludedHosts)}]");
    var redir = new HttpsRedirectionOptions();
    Console.WriteLine($"HttpsRedirectionOptions: RedirectStatusCode={redir.RedirectStatusCode} HttpsPort={(redir.HttpsPort?.ToString() ?? "null")}");
    var af = new AntiforgeryOptions();
    Console.WriteLine($"AntiforgeryOptions: Cookie.Name={af.Cookie.Name} FormFieldName={af.FormFieldName} HeaderName={af.HeaderName ?? "null"} Cookie.SameSite={af.Cookie.SameSite} Cookie.HttpOnly={af.Cookie.HttpOnly} Cookie.SecurePolicy={af.Cookie.SecurePolicy} SuppressXFrameOptionsHeader={af.SuppressXFrameOptionsHeader}");
    var cors = new CorsPolicy();
    Console.WriteLine($"new CorsPolicy(): AllowAnyOrigin={cors.AllowAnyOrigin} AllowAnyMethod={cors.AllowAnyMethod} AllowAnyHeader={cors.AllowAnyHeader} SupportsCredentials={cors.SupportsCredentials} PreflightMaxAge={(cors.PreflightMaxAge?.ToString() ?? "null")}");
    try
    {
        new CorsPolicyBuilder().AllowAnyOrigin().AllowCredentials().Build();
        Console.WriteLine("CorsPolicyBuilder AllowAnyOrigin+AllowCredentials Build(): no exception");
    }
    catch (Exception e) { Console.WriteLine($"CorsPolicyBuilder AllowAnyOrigin+AllowCredentials Build(): {e.GetType().Name}: {e.Message}"); }
}

static WebApplicationBuilder NewBuilder(string env = "Production", string? contentRoot = null)
{
    var b = WebApplication.CreateBuilder(new WebApplicationOptions
    {
        Args = [], EnvironmentName = env, ContentRootPath = contentRoot ?? AppContext.BaseDirectory,
    });
    b.Logging.ClearProviders();
    b.Logging.AddProvider(new SyncLoggerProvider());
    b.Logging.SetMinimumLevel(LogLevel.Warning);
    b.WebHost.UseUrls("http://127.0.0.1:0");
    return b;
}

static (HttpClient, string) Client(WebApplication app, bool https = false)
{
    var addrs = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses;
    var address = addrs.First(a => a.StartsWith(https ? "https:" : "http:"));
    var handler = new HttpClientHandler
    {
        AllowAutoRedirect = false, UseCookies = false,
        ServerCertificateCustomValidationCallback = (_, _, _, _) => true, // lab's own throwaway certificate only
    };
    return (new HttpClient(handler) { BaseAddress = new Uri(address) }, address);
}

static async Task Show(HttpClient http, HttpMethod method, string path, Dictionary<string, string>? headers = null, HttpContent? content = null, string? label = null)
{
    using var req = new HttpRequestMessage(method, path) { Content = content };
    foreach (var (k, v) in headers ?? []) { if (k == "Host") req.Headers.Host = v; else req.Headers.TryAddWithoutValidation(k, v); }
    using var res = await http.SendAsync(req);
    var body = (await res.Content.ReadAsStringAsync()).ReplaceLineEndings(" ");
    if (body.Length > 160) body = body[..160] + "…";
    var hs = res.Headers.Concat(res.Content.Headers)
        .Where(h => h.Key.StartsWith("Access-Control") || h.Key is "Vary" or "Location" or "Strict-Transport-Security")
        .Select(h => $"{h.Key}: {string.Join(",", h.Value)}");
    var reqDesc = string.Join(" ", (headers ?? []).Select(kv => kv.Key is "Cookie" or "RequestVerificationToken"
        ? $"{kv.Key}: <{kv.Value.Length} chars>" : $"{kv.Key}: {kv.Value}"));
    Console.WriteLine($">>> {label ?? ""}{method} {path} {reqDesc}".TrimEnd());
    Console.WriteLine($"<<< {(int)res.StatusCode} [{string.Join(" | ", hs)}] body={body}");
}

static async Task Cors()
{
    var hits = 0;
    var b = NewBuilder();
    b.Services.AddCors(); // no default policy
    var app = b.Build();
    app.UseRouting();
    app.UseCors();
    app.MapGet("/api/none", () => "no policy");
    app.MapPost("/api/none/counter", () => $"server-side hits={Interlocked.Increment(ref hits)}");
    app.MapMethods("/api/specific", ["GET", "PUT"], () => "specific");
    await app.StartAsync();
    var (http, _) = Client(app);
    var app1 = new Dictionary<string, string> { ["Origin"] = "https://app.example" };
    var evil = new Dictionary<string, string> { ["Origin"] = "https://evil.example" };
    Console.WriteLine("=== no policy on the endpoint: the server still runs the request ===");
    await Show(http, HttpMethod.Get, "/api/none", evil);
    await Show(http, HttpMethod.Post, "/api/none/counter", evil, new StringContent("x", Encoding.UTF8, "text/plain"));
    await Show(http, HttpMethod.Post, "/api/none/counter", evil, new StringContent("x", Encoding.UTF8, "text/plain"));
    await Show(http, HttpMethod.Options, "/api/none", new(evil) { ["Access-Control-Request-Method"] = "POST" });
    Console.WriteLine("=== AddCors() + UseCors() with no default policy and no RequireCors: allowed-looking origin ===");
    await Show(http, HttpMethod.Get, "/api/specific", app1);
    Console.WriteLine("=== named policy 'specific' (WithOrigins https://app.example, PUT, content-type, max-age 10 min) via RequireCors ===");
    await app.StopAsync();

    // Second app: same endpoints but /api/specific carries the 'specific' policy.
    var b2 = NewBuilder();
    b2.Services.AddCors(o => o.AddPolicy("specific", p => p.WithOrigins("https://app.example").WithMethods("PUT").WithHeaders("content-type").SetPreflightMaxAge(TimeSpan.FromMinutes(10))));
    var app2 = b2.Build();
    app2.UseRouting();
    app2.UseCors();
    app2.MapMethods("/api/specific", ["GET", "PUT", "DELETE"], () => "specific").RequireCors("specific");
    await app2.StartAsync();
    var (http2, _) = Client(app2);
    await Show(http2, HttpMethod.Get, "/api/specific", app1, label: "[policy] ");
    await Show(http2, HttpMethod.Get, "/api/specific", evil, label: "[policy] ");
    await Show(http2, HttpMethod.Options, "/api/specific", new(app1) { ["Access-Control-Request-Method"] = "PUT", ["Access-Control-Request-Headers"] = "content-type" }, label: "[policy] ");
    await Show(http2, HttpMethod.Options, "/api/specific", new(app1) { ["Access-Control-Request-Method"] = "DELETE" }, label: "[policy; DELETE mapped, not in policy] ");
    await Show(http2, HttpMethod.Options, "/api/specific", new(app1) { ["Access-Control-Request-Method"] = "PATCH" }, label: "[policy; PATCH not mapped] ");
    await Show(http2, HttpMethod.Options, "/api/specific", new(app1) { ["Access-Control-Request-Method"] = "PUT", ["Access-Control-Request-Headers"] = "content-type,x-other" }, label: "[policy] ");
    await Show(http2, HttpMethod.Options, "/api/specific", new(evil) { ["Access-Control-Request-Method"] = "PUT" }, label: "[policy] ");
    await Show(http2, HttpMethod.Get, "/api/specific", null, label: "[policy, no Origin] ");
    await app2.StopAsync();

    var app3 = NewApp3(); await app3.StartAsync();
    var (http3, _) = Client(app3);
    Console.WriteLine("=== origin matching ===");
    await Show(http3, HttpMethod.Get, "/api/trailing", app1, label: "[WithOrigins(\"https://app.example/\")] ");
    await Show(http3, HttpMethod.Get, "/api/wildcard", new() { ["Origin"] = "https://api.example.com" }, label: "[*.example.com] ");
    await Show(http3, HttpMethod.Get, "/api/wildcard", new() { ["Origin"] = "https://example.com" }, label: "[*.example.com] ");
    await Show(http3, HttpMethod.Get, "/api/wildcard", new() { ["Origin"] = "http://api.example.com" }, label: "[*.example.com] ");
    Console.WriteLine("=== credentials ===");
    await Show(http3, HttpMethod.Get, "/api/credentials", app1, label: "[WithOrigins+AllowCredentials] ");
    await Show(http3, HttpMethod.Get, "/api/any", evil, label: "[AllowAnyOrigin] ");
    await Show(http3, HttpMethod.Get, "/api/any-credentials", evil, label: "[after RequireCors(AllowAnyOrigin+AllowCredentials) threw] ");
    await Show(http3, HttpMethod.Get, "/api/reflect-credentials", evil, label: "[SetIsOriginAllowed(_ => true)+AllowCredentials] ");
    await app3.StopAsync();

    // A named policy with AllowAnyOrigin + AllowCredentials: when does it fail?
    var b4 = NewBuilder();
    b4.Logging.AddFilter("Microsoft.AspNetCore.Server.Kestrel", LogLevel.Error);
    b4.Services.AddCors(o => o.AddPolicy("any-cred", p => p.AllowAnyOrigin().AllowCredentials()));
    var app4 = b4.Build();
    app4.UseRouting();
    app4.UseCors();
    app4.MapGet("/api/named-any-credentials", () => "named any+credentials").RequireCors("any-cred");
    Console.WriteLine("=== named policy AddPolicy(\"any-cred\", AllowAnyOrigin().AllowCredentials()): app built and started ===");
    try { await app4.StartAsync(); Console.WriteLine("started"); await app4.StopAsync(); }
    catch (Exception e) { Console.WriteLine($"StartAsync threw {e.GetType().Name}: {e.Message}"); }

    WebApplication NewApp3()
    {
        var b3 = NewBuilder();
        b3.Services.AddCors(o =>
        {
            o.AddPolicy("trailing", p => p.WithOrigins("https://app.example/"));
            o.AddPolicy("wildcard", p => p.WithOrigins("https://*.example.com").SetIsOriginAllowedToAllowWildcardSubdomains());
            o.AddPolicy("credentials", p => p.WithOrigins("https://app.example").AllowCredentials());
            o.AddPolicy("any", p => p.AllowAnyOrigin());
            o.AddPolicy("reflect-credentials", p => p.SetIsOriginAllowed(_ => true).AllowCredentials());
        });
        var a = b3.Build();
        a.UseRouting();
        a.UseCors();
        a.MapGet("/api/trailing", () => "trailing").RequireCors("trailing");
        a.MapGet("/api/wildcard", () => "wildcard").RequireCors("wildcard");
        a.MapGet("/api/credentials", () => "credentials").RequireCors("credentials");
        a.MapGet("/api/any", () => "any").RequireCors("any");
        try { a.MapGet("/api/any-credentials", () => "any+credentials").RequireCors(p => p.AllowAnyOrigin().AllowCredentials()); }
        catch (Exception e) { Console.WriteLine($"RequireCors(p => p.AllowAnyOrigin().AllowCredentials()) at startup: {e.GetType().Name}: {e.Message}"); }
        a.MapGet("/api/reflect-credentials", () => "reflect+credentials").RequireCors("reflect-credentials");
        return a;
    }
}

static async Task Antiforgery(string env, bool noMiddleware)
{
    var b = NewBuilder(env);
    b.Logging.AddFilter("Microsoft.AspNetCore.Antiforgery", LogLevel.Debug);
    b.Logging.AddFilter("Microsoft.AspNetCore.Http.RequestDelegateFactory", LogLevel.Debug);
    b.Logging.AddFilter("Microsoft.AspNetCore.Routing.EndpointMiddleware", LogLevel.Debug);
    b.Services.AddAntiforgery();
    var app = b.Build();
    if (!noMiddleware) app.UseAntiforgery();
    app.MapGet("/token", (HttpContext ctx, IAntiforgery af) =>
    {
        var t = af.GetAndStoreTokens(ctx);
        TokenStore.Last = t.RequestToken;
        return Results.Json(new { t.FormFieldName, t.HeaderName, requestTokenLength = t.RequestToken!.Length });
    });
    app.MapPost("/todo", ([FromForm] string name) => $"saved {name}");
    app.MapPost("/todo-off", ([FromForm] string name) => $"saved {name} (antiforgery disabled)").DisableAntiforgery();
    app.MapPost("/json", (Todo todo) => $"saved {todo.Name} (JSON body)");
    app.MapPost("/manual", (HttpContext ctx) =>
    {
        var f = ctx.Features.Get<IAntiforgeryValidationFeature>();
        return $"endpoint ran; IAntiforgeryValidationFeature: {(f is null ? "absent" : $"IsValid={f.IsValid} Error={f.Error?.GetType().Name}")}";
    }).WithMetadata(new RequireAntiforgeryTokenAttribute());
    app.MapMethods("/todo-delete", ["DELETE"], ([FromForm] string name) => $"deleted {name}");
    await app.StartAsync();
    var (http, _) = Client(app);
    Console.WriteLine($"=== environment {env}, UseAntiforgery {(noMiddleware ? "NOT called" : "called")} ===");

    using var tokRes = await http.GetAsync("/token");
    var tokJson = await tokRes.Content.ReadAsStringAsync();
    var setCookie = tokRes.Headers.TryGetValues("Set-Cookie", out var sc) ? sc.First() : "";
    var cookiePair = setCookie.Split(';')[0];
    var cookieName = cookiePair.Split('=')[0];
    Console.WriteLine($"GET /token -> {(int)tokRes.StatusCode} {tokJson}");
    Console.WriteLine($"Set-Cookie name={cookieName} attributes={string.Join(";", setCookie.Split(';').Skip(1)).Trim()} (value {cookiePair.Length - cookieName.Length - 1} chars, not shown)");
    var token = TokenStore.Last!; // same process; the token value is not printed

    HttpContent Form(bool withToken) => new FormUrlEncodedContent(withToken
        ? new Dictionary<string, string> { ["name"] = "milk", ["__RequestVerificationToken"] = token }
        : new Dictionary<string, string> { ["name"] = "milk" });
    var cookie = new Dictionary<string, string> { ["Cookie"] = cookiePair };

    await Show(http, HttpMethod.Post, "/todo", null, Form(false), "[no cookie, no token] ");
    await Show(http, HttpMethod.Post, "/todo", cookie, Form(false), "[cookie, no token] ");
    await Show(http, HttpMethod.Post, "/todo", null, Form(true), "[token in form, no cookie] ");
    await Show(http, HttpMethod.Post, "/todo", cookie, Form(true), "[cookie + token in form] ");
    await Show(http, HttpMethod.Post, "/todo", new(cookie) { ["RequestVerificationToken"] = token }, Form(false), "[cookie + token in RequestVerificationToken header] ");
    await Show(http, HttpMethod.Post, "/todo-off", null, Form(false), "[DisableAntiforgery, no token] ");
    await Show(http, HttpMethod.Post, "/json", null, JsonContent.Create(new Todo("milk")), "[JSON body, no token] ");
    await Show(http, HttpMethod.Post, "/manual", null, Form(false), "[RequireAntiforgeryToken metadata, no form binding, no token] ");
    await Show(http, HttpMethod.Delete, "/todo-delete", null, Form(false), "[DELETE with form, no token] ");
    await app.StopAsync();

}

static async Task Https()
{
    using var cert = MakeCert();
    Console.WriteLine($"lab certificate: in-memory self-signed CN=seclab.test, not stored, not trusted (thumbprint {cert.Thumbprint[..8]}…)");

    // H1: HTTP only, UseHttpsRedirection, no HTTPS port anywhere.
    {
        var b = NewBuilder();
        b.Logging.AddFilter("Microsoft.AspNetCore.HttpsPolicy", LogLevel.Debug);
        var app = b.Build();
        app.UseHttpsRedirection();
        app.MapGet("/", () => "served over HTTP");
        await app.StartAsync();
        var (http, _) = Client(app);
        Console.WriteLine("=== H1: HTTP only, UseHttpsRedirection, no port configured ===");
        await Show(http, HttpMethod.Get, "/");
        await app.StopAsync();
    }
    // H2: HTTP + HTTPS endpoints, UseHsts + UseHttpsRedirection with defaults.
    {
        var b = NewBuilder();
        b.Logging.AddFilter("Microsoft.AspNetCore.HttpsPolicy", LogLevel.Debug);
        b.WebHost.UseUrls();
        b.WebHost.ConfigureKestrel(k =>
        {
            k.Listen(IPAddress.Loopback, 0);
            k.Listen(IPAddress.Loopback, 0, lo => lo.UseHttps(cert));
        });
        var app = b.Build();
        app.UseHsts();
        app.UseHttpsRedirection();
        app.MapGet("/", (HttpContext c) => $"served over {c.Request.Scheme} for host {c.Request.Host}");
        await app.StartAsync();
        var (http, _) = Client(app);
        var (https, httpsAddr) = Client(app, https: true);
        Console.WriteLine($"=== H2: HTTP + HTTPS ({httpsAddr}), UseHsts + UseHttpsRedirection, defaults ===");
        await Show(http, HttpMethod.Get, "/");
        await Show(http, HttpMethod.Get, "/", new() { ["Host"] = "www.seclab.test" });
        await Show(https, HttpMethod.Get, "/");
        await Show(https, HttpMethod.Get, "/", new() { ["Host"] = "localhost" });
        await Show(https, HttpMethod.Get, "/", new() { ["Host"] = "www.seclab.test" });
        await app.StopAsync();
    }
    // H3: explicit options.
    {
        var b = NewBuilder();
        b.WebHost.UseUrls();
        b.WebHost.ConfigureKestrel(k => k.Listen(IPAddress.Loopback, 0, lo => lo.UseHttps(cert)));
        b.Services.AddHsts(o => { o.MaxAge = TimeSpan.FromDays(365); o.IncludeSubDomains = true; o.Preload = true; });
        b.Services.AddHttpsRedirection(o => { o.RedirectStatusCode = StatusCodes.Status308PermanentRedirect; o.HttpsPort = 443; });
        var app = b.Build();
        app.UseHsts();
        app.MapGet("/", () => "ok");
        await app.StartAsync();
        var (https, _) = Client(app, https: true);
        Console.WriteLine("=== H3: AddHsts(MaxAge 365 d, IncludeSubDomains, Preload) ===");
        await Show(https, HttpMethod.Get, "/", new() { ["Host"] = "www.seclab.test" });
        await app.StopAsync();

        var b2 = NewBuilder();
        b2.Services.AddHttpsRedirection(o => { o.RedirectStatusCode = StatusCodes.Status308PermanentRedirect; o.HttpsPort = 443; });
        var app2 = b2.Build();
        app2.UseHttpsRedirection();
        app2.MapGet("/", () => "ok");
        await app2.StartAsync();
        var (http2, _) = Client(app2);
        Console.WriteLine("=== H3b: AddHttpsRedirection(308, HttpsPort 443), HTTP only ===");
        await Show(http2, HttpMethod.Get, "/path?q=1", new() { ["Host"] = "www.seclab.test:8080" });
        await app2.StopAsync();
    }

    static X509Certificate2 MakeCert()
    {
        using var rsa = RSA.Create(2048);
        var req = new CertificateRequest("CN=seclab.test", rsa, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        var san = new SubjectAlternativeNameBuilder();
        san.AddIpAddress(IPAddress.Loopback); san.AddDnsName("localhost"); san.AddDnsName("www.seclab.test");
        req.CertificateExtensions.Add(san.Build());
        req.CertificateExtensions.Add(new X509EnhancedKeyUsageExtension([new Oid("1.3.6.1.5.5.7.3.1")], false));
        using var c = req.CreateSelfSigned(DateTimeOffset.UtcNow.AddDays(-1), DateTimeOffset.UtcNow.AddDays(1));
        // Windows SChannel cannot serve TLS with an ephemeral (memory-only) key, so the key gets a temporary,
        // non-persisted user key container that is removed when the certificate is disposed. Nothing is trusted.
        return X509CertificateLoader.LoadPkcs12(c.Export(X509ContentType.Pfx), null, X509KeyStorageFlags.UserKeySet);
    }
}

static async Task Dp(string phase, string keysDir, string contentRoot, string appName, bool dpapi, string stateFile)
{
    var b = NewBuilder("Production", contentRoot);
    b.Logging.AddFilter("Microsoft.AspNetCore.DataProtection", LogLevel.Information);
    b.Logging.AddFilter("Microsoft.AspNetCore.Authentication", LogLevel.Information);
    var dp = b.Services.AddDataProtection().PersistKeysToFileSystem(new DirectoryInfo(keysDir));
    if (appName != "-") dp.SetApplicationName(appName);
    if (dpapi && OperatingSystem.IsWindows()) dp.ProtectKeysWithDpapi();
    b.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme).AddCookie();
    b.Services.AddAuthorization();
    var app = b.Build();
    var disc = app.Services.GetRequiredService<IOptions<DataProtectionOptions>>().Value.ApplicationDiscriminator;
    Console.WriteLine($"phase {phase}: keys dir {keysDir}; content root {app.Environment.ContentRootPath}; SetApplicationName {appName}; ProtectKeysWithDpapi {dpapi}");
    Console.WriteLine($"ApplicationDiscriminator = {disc}");
    app.MapGet("/signin", async (HttpContext c) =>
    {
        await c.SignInAsync(new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, "alice")], "lab")));
        return "signed in";
    });
    app.MapGet("/me", (ClaimsPrincipal u) => $"hello {u.Identity!.Name}").RequireAuthorization();
    await app.StartAsync();
    var (http, _) = Client(app);
    var protector = app.Services.GetRequiredService<IDataProtectionProvider>().CreateProtector("lab.purpose");
    if (phase == "1")
    {
        using var res = await http.GetAsync("/signin");
        var cookie = res.Headers.GetValues("Set-Cookie").First().Split(';')[0];
        var payload = protector.Protect("secret from run 1");
        File.WriteAllLines(stateFile, [cookie, payload]);
        Console.WriteLine($"GET /signin -> {(int)res.StatusCode}; cookie {cookie.Split('=')[0]} ({cookie.Length} chars) and a protected payload ({payload.Length} chars) saved for run 2");
    }
    else
    {
        var lines = File.ReadAllLines(stateFile);
        await Show(http, HttpMethod.Get, "/me", new() { ["Cookie"] = lines[0] }, label: "[cookie from run 1] ");
        try { Console.WriteLine($"Unprotect(payload from run 1) = \"{protector.Unprotect(lines[1])}\""); }
        catch (Exception e) { Console.WriteLine($"Unprotect(payload from run 1) threw {e.GetType().Name}: {e.Message}"); }
    }
    await app.StopAsync();
    foreach (var f in Directory.Exists(keysDir) ? Directory.GetFiles(keysDir) : [])
    {
        var x = XDocument.Load(f);
        var desc = x.Root!.Element("descriptor")!.Element("descriptor");
        var shape = string.Join(" > ", desc!.Descendants().Select(e => e.Name.LocalName).Distinct());
        Console.WriteLine($"key file {Path.GetFileName(f)}: id={x.Root.Attribute("id")?.Value} activation={x.Root.Element("activationDate")?.Value} expiration={x.Root.Element("expirationDate")?.Value}");
        Console.WriteLine($"  descriptor elements: {shape}");
        Console.WriteLine($"  master key stored as: {(desc.Descendants().Any(e => e.Name.LocalName == "encryptedSecret") ? "encryptedSecret (" + desc.Descendants().First(e => e.Name.LocalName == "encryptedSecret").Attribute("decryptorType")?.Value + ")" : "plain <value> element (value not shown)")}");
    }
}

static void Config(string[] cliArgs)
{
    var env = Environment.GetEnvironmentVariable("LAB_ENV") ?? "Production";
    var b = WebApplication.CreateBuilder(new WebApplicationOptions { Args = cliArgs, EnvironmentName = env, ContentRootPath = AppContext.BaseDirectory });
    var root = (IConfigurationRoot)b.Configuration;
    Console.WriteLine($"environment {env}; args [{string.Join(" ", cliArgs)}]; Lab__Key env var {(Environment.GetEnvironmentVariable("Lab__Key") is null ? "unset" : "set")}");
    Console.WriteLine($"Lab:Key = \"{b.Configuration["Lab:Key"]}\"");
    var winner = root.Providers.Reverse().FirstOrDefault(p => p.TryGet("Lab:Key", out _));
    Console.WriteLine($"  supplied by: {winner}");
    Console.WriteLine("  providers in order (later wins):");
    var i = 0;
    foreach (var p in root.Providers) Console.WriteLine($"    {++i}. {p}{(p.TryGet("Lab:Key", out var v) ? $"   Lab:Key=\"{v}\"" : "")}");
}

record Todo(string Name);

static class TokenStore { public static string? Last; }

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
            var line = $"    LOG {level} {category}[{id.Id}]: {fmt(state, ex).ReplaceLineEndings(" ")}";
            if (ex is not null) line += $" (exception {ex.GetType().Name}: {ex.Message.ReplaceLineEndings(" ")})";
            lock (Gate) Console.WriteLine(line);
        }
    }
}
