#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
#:package Microsoft.AspNetCore.Authentication.JwtBearer@10.0.12
// ASP.NET Core authentication and authorization lab: cookie and JWT bearer schemes, 401 versus 403,
// problem details, groups, policies with requirements and handlers, default and fallback policies,
// and middleware order relative to routing and CORS. Every app listens on 127.0.0.1:0 and is called
// in-process with HttpClient (no redirects followed, no cookie container).
using System.Collections.Concurrent;
using System.Diagnostics.Metrics;
using System.Globalization;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Authorization.Policy;
using Microsoft.AspNetCore.Hosting.Server;
using Microsoft.AspNetCore.Hosting.Server.Features;
using Microsoft.Extensions.Options;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
CultureInfo.CurrentUICulture = CultureInfo.InvariantCulture;

// ---------------------------------------------------------------- 0. environment and defaults
Lab.H("0. Environment and defaults");
Console.WriteLine($"{RuntimeInformation.FrameworkDescription} | {RuntimeInformation.OSDescription} | {RuntimeInformation.ProcessArchitecture}");
Console.WriteLine($"Microsoft.AspNetCore.App {Lab.Ver(typeof(WebApplication))}");
Console.WriteLine($"Microsoft.AspNetCore.Authentication.JwtBearer {Lab.Ver(typeof(JwtBearerHandler))}");
Console.WriteLine($"Microsoft.IdentityModel.JsonWebTokens {Lab.Ver(typeof(JsonWebTokenHandler))}");
var jwtDefaults = new JwtBearerOptions();
Console.WriteLine($"JwtBearerOptions: MapInboundClaims={jwtDefaults.MapInboundClaims} IncludeErrorDetails={jwtDefaults.IncludeErrorDetails} RequireHttpsMetadata={jwtDefaults.RequireHttpsMetadata} UseSecurityTokenValidators={jwtDefaults.UseSecurityTokenValidators} Challenge={jwtDefaults.Challenge} TokenHandlers={string.Join(",", jwtDefaults.TokenHandlers.Select(h => h.GetType().Name))}");
Console.WriteLine($"TokenValidationParameters.DefaultClockSkew={TokenValidationParameters.DefaultClockSkew} new().ClockSkew={new TokenValidationParameters().ClockSkew} RoleClaimType={new TokenValidationParameters().RoleClaimType} NameClaimType={new TokenValidationParameters().NameClaimType}");
var authzDefaults = new AuthorizationOptions();
Console.WriteLine($"AuthorizationOptions: DefaultPolicy requirements=[{string.Join(", ", authzDefaults.DefaultPolicy.Requirements.Select(r => r.GetType().Name))}] FallbackPolicy={(authzDefaults.FallbackPolicy is null ? "null" : "set")} InvokeHandlersAfterFailure={authzDefaults.InvokeHandlersAfterFailure}");

// ---------------------------------------------------------------- A. cookie + JWT bearer, default scheme = Cookies
Lab.H("A. Cookie and JWT bearer schemes, AddAuthentication(\"Cookies\"), implicit middleware");
var metrics = new MetricsRecorder();
{
    var b = Lab.Builder();
    b.Services.AddAuthentication(CookieAuthenticationDefaults.AuthenticationScheme)
        .AddCookie()
        .AddJwtBearer(o => o.TokenValidationParameters = Lab.Tvp());
    b.Services.AddAuthorizationBuilder()
        .AddPolicy("admin", p => p.RequireRole("admin"))
        .AddPolicy("bearer-admin", p => p.AddAuthenticationSchemes(JwtBearerDefaults.AuthenticationScheme).RequireRole("admin"));
    await using var app = b.Build();
    app.MapGet("/login", (string role) => Results.SignIn(new ClaimsPrincipal(new ClaimsIdentity(
        [new Claim(ClaimTypes.Name, "alice"), new Claim(ClaimTypes.Role, role)], CookieAuthenticationDefaults.AuthenticationScheme))));
    app.MapGet("/page", () => "text page").RequireAuthorization();
    app.MapGet("/page-admin", () => "admin text page").RequireAuthorization("admin");
    app.MapGet("/page-optin", () => "text page with DisableCookieRedirect").RequireAuthorization().DisableCookieRedirect();
    app.MapGet("/api/data", () => new { data = 1 }).RequireAuthorization();
    app.MapGet("/api/typed", () => TypedResults.Ok("typed")).RequireAuthorization();
    app.MapGet("/api/admin", () => new { secret = 42 }).RequireAuthorization("admin");
    app.MapGet("/api/optout", () => new { data = 2 }).RequireAuthorization().AllowCookieRedirect();
    app.MapGet("/api/bearer-admin", () => new { ok = true }).RequireAuthorization("bearer-admin");
    app.MapGet("/whoami-bearer", (ClaimsPrincipal u) => Lab.Who(u)).RequireAuthorization(new AuthorizeAttribute { AuthenticationSchemes = JwtBearerDefaults.AuthenticationScheme });
    app.MapGet("/both", (ClaimsPrincipal u) => Lab.Who(u)).RequireAuthorization(new AuthorizeAttribute { AuthenticationSchemes = "Cookies,Bearer" });
    var c = await Lab.StartAsync(app);
    var cookieOpts = app.Services.GetRequiredService<IOptionsMonitor<CookieAuthenticationOptions>>().Get(CookieAuthenticationDefaults.AuthenticationScheme);
    Console.WriteLine($"Cookie options after PostConfigure: LoginPath={cookieOpts.LoginPath} AccessDeniedPath={cookieOpts.AccessDeniedPath} ReturnUrlParameter={cookieOpts.ReturnUrlParameter} ExpireTimeSpan={cookieOpts.ExpireTimeSpan} SlidingExpiration={cookieOpts.SlidingExpiration} Cookie.Name={cookieOpts.Cookie.Name} HttpOnly={cookieOpts.Cookie.HttpOnly} SameSite={cookieOpts.Cookie.SameSite} SecurePolicy={cookieOpts.Cookie.SecurePolicy}");
    var userCookie = await Lab.Login(c, "A07", "user");
    var adminCookie = await Lab.Login(c, "A07b", "admin", print: false);
    string admin = Lab.Token(new() { ["sub"] = "alice", ["name"] = "Alice", ["role"] = "admin", ["scope"] = "api" });
    string user = Lab.Token(new() { ["sub"] = "bob", ["role"] = "user" });
    await Lab.Req(c, "A01", "/page");
    await Lab.Req(c, "A02", "/api/data");
    await Lab.Req(c, "A03", "/api/typed");
    await Lab.Req(c, "A04", "/api/optout");
    await Lab.Req(c, "A05", "/page-optin");
    await Lab.Req(c, "A06", "/page", headers: [("X-Requested-With", "XMLHttpRequest")]);
    await Lab.Req(c, "A08", "/page", cookie: userCookie);
    await Lab.Req(c, "A09", "/page-admin", cookie: userCookie);
    await Lab.Req(c, "A10", "/api/admin", cookie: userCookie);
    await Lab.Req(c, "A11", "/api/data", token: admin);
    await Lab.Req(c, "A12", "/api/bearer-admin");
    await Lab.Req(c, "A13", "/api/bearer-admin", token: admin);
    await Lab.Req(c, "A14", "/api/bearer-admin", token: user);
    await Lab.Req(c, "A15", "/api/bearer-admin", cookie: adminCookie);
    await Lab.Req(c, "A16", "/api/bearer-admin", token: Lab.Token(new() { ["sub"] = "alice", ["role"] = "admin" }, expires: DateTime.UtcNow.AddMinutes(-2)), note: "expired 2 min ago");
    await Lab.Req(c, "A17", "/api/bearer-admin", token: Lab.Token(new() { ["sub"] = "alice", ["role"] = "admin" }, expires: DateTime.UtcNow.AddMinutes(-10)), note: "expired 10 min ago");
    await Lab.Req(c, "A18", "/api/bearer-admin", token: Lab.Token(new() { ["sub"] = "alice", ["role"] = "admin" }, key: Lab.OtherKey), note: "signed with another key");
    await Lab.Req(c, "A19", "/api/bearer-admin", token: Lab.Token(new() { ["sub"] = "alice", ["role"] = "admin" }, audience: "other-api"), note: "aud=other-api");
    await Lab.Req(c, "A20", "/api/bearer-admin", token: Lab.Tamper(user), note: "payload edited, role=admin, old signature");
    await Lab.Req(c, "A21", "/api/bearer-admin", headers: [("Authorization", "Token " + admin)], note: "Authorization: Token <jwt>");
    await Lab.Req(c, "A22", "/whoami-bearer", token: admin);
    await Lab.Req(c, "A23", "/both", token: user, cookie: adminCookie);
}
metrics.Print();
metrics.Dispose();

// ---------------------------------------------------------------- B. 401/403 bodies and problem details
Lab.H("B. 401 and 403 bodies: problem details and middleware placement (bearer only)");
foreach (var variant in new[] { "B1 no AddProblemDetails", "B2 AddProblemDetails + UseStatusCodePages, implicit auth", "B3 AddProblemDetails + UseStatusCodePages, explicit UseAuthentication/UseAuthorization after it", "B4 B3 + custom IAuthorizationMiddlewareResultHandler" })
{
    Console.WriteLine($"-- {variant}");
    var b = Lab.Builder();
    b.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o => o.TokenValidationParameters = Lab.Tvp());
    Lab.AddPolicies(b.Services);
    if (!variant.StartsWith("B1")) b.Services.AddProblemDetails();
    if (variant.StartsWith("B4")) b.Services.AddSingleton<IAuthorizationMiddlewareResultHandler, ProblemResultHandler>();
    await using var app = b.Build();
    if (!variant.StartsWith("B1")) app.UseStatusCodePages();
    if (variant.StartsWith("B3") || variant.StartsWith("B4")) { app.UseAuthentication(); app.UseAuthorization(); }
    app.MapGet("/admin", () => "admin only").RequireAuthorization("admin");
    app.MapGet("/entry", () => "entry").RequireAuthorization("entry");
    var c = await Lab.StartAsync(app);
    var p = variant[..2];
    await Lab.Req(c, p + "a", "/admin");
    await Lab.Req(c, p + "b", "/admin", token: Lab.Token(new() { ["sub"] = "bob", ["role"] = "user" }));
    await Lab.Req(c, p + "c", "/admin", token: Lab.Token(new() { ["sub"] = "bob" }, expires: DateTime.UtcNow.AddMinutes(-10)), note: "expired 10 min ago");
    await Lab.Req(c, p + "d", "/entry", token: Lab.Token(new() { ["sub"] = "mallory", ["badge"] = "B2", ["blocked"] = "true" }), note: "badge + blocked");
    if (!variant.StartsWith("B1")) await Lab.Req(c, p + "e", "/admin", headers: [("Accept", "text/html")], note: "Accept: text/html");
}

// ---------------------------------------------------------------- P. policies, requirements, handlers, groups, default and fallback
Lab.H("P. Policies, handlers, groups, default and fallback policies (bearer only, X-Trace = handler calls)");
string tAdult = Lab.Token(new() { ["sub"] = "alice", ["birthdate"] = "2000-01-01", ["badge"] = "B1", ["scope"] = "api" });
string tMinor = Lab.Token(new() { ["sub"] = "kid", ["birthdate"] = "2015-06-01", ["sticker"] = "S1" });
string tPlain = Lab.Token(new() { ["sub"] = "carol", ["birthdate"] = "1990-05-05" });
string tNoBirth = Lab.Token(new() { ["sub"] = "dave" });
string tBlocked = Lab.Token(new() { ["sub"] = "mallory", ["birthdate"] = "1990-01-01", ["badge"] = "B2", ["blocked"] = "true" });
string tAdmin = Lab.Token(new() { ["sub"] = "erin", ["birthdate"] = "1980-02-02", ["role"] = "admin" });
string tAdminMinor = Lab.Token(new() { ["sub"] = "frank", ["birthdate"] = "2014-03-03", ["role"] = "admin" });
foreach (var after in new[] { true, false })
{
    Console.WriteLine($"-- InvokeHandlersAfterFailure={after}");
    var b = Lab.Builder();
    b.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o => o.TokenValidationParameters = Lab.Tvp());
    Lab.AddPolicies(b.Services)
        .SetDefaultPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().RequireClaim("scope", "api").Build())
        .SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build())
        .SetInvokeHandlersAfterFailure(after);
    await using var app = b.Build();
    app.Use(Lab.TraceHeader);
    app.UseRouting();
    app.UseAuthentication();
    app.UseAuthorization();
    if (!after)
    {
        app.MapGet("/p/entry", () => "entry ok").RequireAuthorization("entry");
        var c0 = await Lab.StartAsync(app);
        await Lab.Req(c0, "P08x", "/p/entry", token: tBlocked, note: "mallory: badge + blocked");
        continue;
    }
    app.MapGet("/p/adult", () => "adult ok").RequireAuthorization("adult");
    app.MapGet("/p/entry", () => "entry ok").RequireAuthorization("entry");
    app.MapGet("/p/adult-entry", () => "adult and entry ok").RequireAuthorization("adult-entry");
    app.MapGet("/p/two-calls", () => "two policies ok").RequireAuthorization("adult").RequireAuthorization("entry");
    app.MapGet("/p/default", () => "default policy ok").RequireAuthorization();
    app.MapGet("/p/unmarked", () => "no metadata: fallback policy");
    app.MapGet("/p/anon", () => "anonymous ok").AllowAnonymous();
    app.MapGet("/p/both-attrs", () => "AllowAnonymous wins").RequireAuthorization("admin").AllowAnonymous();
    var g = app.MapGroup("/g").RequireAuthorization("adult");
    g.MapGet("/plain", () => "group policy ok");
    g.MapGet("/admin", () => "group + admin ok").RequireAuthorization("admin");
    g.MapGet("/open", () => "group AllowAnonymous endpoint").AllowAnonymous();
    var g2 = app.MapGroup("/g2").AllowAnonymous();
    g2.MapGet("/locked", () => "endpoint RequireAuthorization under AllowAnonymous group").RequireAuthorization("admin");
    var docs = new Dictionary<int, Doc> { [1] = new(1, "alice"), [2] = new(2, "bob") };
    app.MapGet("/docs/{id:int}", async (int id, ClaimsPrincipal user, IAuthorizationService az) =>
    {
        var doc = docs[id];
        var r = await az.AuthorizeAsync(user, doc, "same-owner");
        return r.Succeeded ? Results.Ok(doc) : Results.Forbid();
    });
    var c = await Lab.StartAsync(app);
    await Lab.Req(c, "P01", "/p/adult", token: tAdult, note: "alice, born 2000");
    await Lab.Req(c, "P02", "/p/adult", token: tMinor, note: "kid, born 2015");
    await Lab.Req(c, "P03", "/p/adult", token: tNoBirth, note: "no birthdate claim");
    await Lab.Req(c, "P04", "/p/adult");
    await Lab.Req(c, "P05", "/p/entry", token: tAdult, note: "alice: badge");
    await Lab.Req(c, "P06", "/p/entry", token: tMinor, note: "kid: sticker");
    await Lab.Req(c, "P07", "/p/entry", token: tPlain, note: "carol: neither");
    await Lab.Req(c, "P08", "/p/entry", token: tBlocked, note: "mallory: badge + blocked");
    await Lab.Req(c, "P09", "/p/adult-entry", token: tMinor, note: "kid: sticker, born 2015");
    await Lab.Req(c, "P10", "/p/adult-entry", token: tAdult, note: "alice: badge, born 2000");
    await Lab.Req(c, "P10b", "/p/two-calls", token: tMinor, note: "kid: sticker, born 2015");
    await Lab.Req(c, "P10c", "/p/two-calls", token: tAdult, note: "alice: badge, born 2000");
    await Lab.Req(c, "P11", "/p/default", token: tAdult, note: "alice: scope=api");
    await Lab.Req(c, "P12", "/p/default", token: tPlain, note: "carol: no scope");
    await Lab.Req(c, "P13", "/p/unmarked");
    await Lab.Req(c, "P14", "/p/unmarked", token: tPlain, note: "carol");
    await Lab.Req(c, "P15", "/p/anon");
    await Lab.Req(c, "P16", "/p/both-attrs");
    await Lab.Req(c, "P17", "/g/plain", token: tMinor, note: "kid, born 2015");
    await Lab.Req(c, "P18", "/g/plain", token: tAdult, note: "alice, born 2000");
    await Lab.Req(c, "P19", "/g/admin", token: tAdult, note: "alice: adult, no admin role");
    await Lab.Req(c, "P20", "/g/admin", token: tAdmin, note: "erin: adult, admin");
    await Lab.Req(c, "P21", "/g/admin", token: tAdminMinor, note: "frank: born 2014, admin");
    await Lab.Req(c, "P22", "/g/open");
    await Lab.Req(c, "P23", "/g2/locked");
    await Lab.Req(c, "P24", "/docs/1", token: tAdult, note: "alice; alice owns doc 1");
    await Lab.Req(c, "P25", "/docs/2", token: tAdult, note: "alice; bob owns doc 2");
    await Lab.Req(c, "P26", "/docs/1");
    await Lab.Req(c, "P27", "/nope");
    await Lab.Req(c, "P28", "/nope", token: tAdult, note: "alice");
}

// ---------------------------------------------------------------- S. scheme selection and claims mapping
Lab.H("S. Scheme selection, policy schemes and claims mapping");
{
    Console.WriteLine("-- S1 AddAuthentication() + AddCookie() + AddJwtBearer(), no default scheme");
    var b = Lab.Builder();
    b.Services.AddAuthentication().AddCookie().AddJwtBearer(o => o.TokenValidationParameters = Lab.Tvp());
    b.Services.AddAuthorization();
    await using var app = b.Build();
    app.MapGet("/secure", () => "ok").RequireAuthorization();
    app.MapGet("/secure-bearer", () => "ok").RequireAuthorization(new AuthorizeAttribute { AuthenticationSchemes = "Bearer" });
    var c = await Lab.StartAsync(app);
    await Lab.Req(c, "S1a", "/secure");
    await Lab.Req(c, "S1b", "/secure", token: tAdult);
    await Lab.Req(c, "S1c", "/secure-bearer", token: tAdult);
}
{
    Console.WriteLine("-- S2 AddAuthentication() + AddJwtBearer() only (single scheme)");
    var b = Lab.Builder();
    b.Services.AddAuthentication().AddJwtBearer(o => o.TokenValidationParameters = Lab.Tvp());
    b.Services.AddAuthorization();
    await using var app = b.Build();
    app.MapGet("/secure", (ClaimsPrincipal u) => Lab.Who(u)).RequireAuthorization();
    var c = await Lab.StartAsync(app);
    var defaults = app.Services.GetRequiredService<IOptions<AuthenticationOptions>>().Value;
    Console.WriteLine($"AuthenticationOptions.DefaultScheme={defaults.DefaultScheme ?? "null"}");
    var provider = app.Services.GetRequiredService<IAuthenticationSchemeProvider>();
    Console.WriteLine($"GetDefaultAuthenticateSchemeAsync={(await provider.GetDefaultAuthenticateSchemeAsync())?.Name ?? "null"} GetDefaultChallengeSchemeAsync={(await provider.GetDefaultChallengeSchemeAsync())?.Name ?? "null"}");
    await Lab.Req(c, "S2a", "/secure");
    await Lab.Req(c, "S2b", "/secure", token: tAdult);
}
{
    Console.WriteLine("-- S3 policy scheme 'smart': ForwardDefaultSelector picks Bearer when Authorization starts with 'Bearer ', else Cookies");
    var b = Lab.Builder();
    b.Services.AddAuthentication("smart")
        .AddPolicyScheme("smart", "Bearer or cookie", o => o.ForwardDefaultSelector = ctx =>
            ctx.Request.Headers.Authorization.ToString().StartsWith("Bearer ", StringComparison.Ordinal) ? JwtBearerDefaults.AuthenticationScheme : CookieAuthenticationDefaults.AuthenticationScheme)
        .AddCookie()
        .AddJwtBearer(o => o.TokenValidationParameters = Lab.Tvp());
    b.Services.AddAuthorization();
    await using var app = b.Build();
    app.MapGet("/login", () => Results.SignIn(new ClaimsPrincipal(new ClaimsIdentity([new Claim(ClaimTypes.Name, "alice")], "Cookies")), authenticationScheme: "Cookies"));
    app.MapGet("/api/me", (ClaimsPrincipal u) => new { name = u.Identity?.Name, type = u.Identity?.AuthenticationType }).RequireAuthorization();
    app.MapGet("/page", () => "text").RequireAuthorization();
    var c = await Lab.StartAsync(app);
    var cookie = await Lab.Login(c, "S3a", "x", print: false);
    await Lab.Req(c, "S3b", "/api/me", token: tAdult);
    await Lab.Req(c, "S3c", "/api/me", cookie: cookie);
    await Lab.Req(c, "S3d", "/api/me");
    await Lab.Req(c, "S3e", "/page");
    await Lab.Req(c, "S3f", "/api/me", token: Lab.Token(new() { ["sub"] = "x" }, expires: DateTime.UtcNow.AddMinutes(-10)), note: "expired token");
}
foreach (var (id, map, roleType) in new[] { ("S4", true, (string?)null), ("S5", false, (string?)null), ("S6", false, "role") })
{
    Console.WriteLine($"-- {id} MapInboundClaims={map}" + (roleType is null ? "" : $", TokenValidationParameters.RoleClaimType=\"{roleType}\", NameClaimType=\"name\""));
    var b = Lab.Builder();
    b.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(o =>
    {
        o.TokenValidationParameters = Lab.Tvp();
        o.MapInboundClaims = map;
        if (roleType is not null) { o.TokenValidationParameters.RoleClaimType = roleType; o.TokenValidationParameters.NameClaimType = "name"; }
    });
    b.Services.AddAuthorizationBuilder().AddPolicy("admin", p => p.RequireRole("admin"));
    await using var app = b.Build();
    app.MapGet("/me", (ClaimsPrincipal u) => Lab.Who(u)).RequireAuthorization();
    app.MapGet("/admin", () => "admin ok").RequireAuthorization("admin");
    var c = await Lab.StartAsync(app);
    var t = Lab.Token(new() { ["sub"] = "alice", ["name"] = "Alice", ["role"] = "admin", ["scope"] = "api read" });
    await Lab.Req(c, id + "a", "/me", token: t);
    await Lab.Req(c, id + "b", "/admin", token: t);
}

// ---------------------------------------------------------------- O. middleware order: routing, authentication, authorization, CORS
Lab.H("O. Middleware order relative to routing and CORS (bearer only)");
var orders = new (string Id, string Label, Action<WebApplication> Pipe, bool Fallback)[]
{
    ("O1", "implicit: no Use* calls", _ => { }, false),
    ("O2", "explicit UseRouting() only", a => a.UseRouting(), false),
    ("O3", "UseAuthentication(); UseAuthorization(); UseRouting()", a => { a.UseAuthentication(); a.UseAuthorization(); a.UseRouting(); }, false),
    ("O4", "UseRouting(); UseAuthorization(); UseAuthentication()", a => { a.UseRouting(); a.UseAuthorization(); a.UseAuthentication(); }, false),
    ("O5", "UseRouting(); UseCors(); UseAuthentication(); UseAuthorization()", a => { a.UseRouting(); a.UseCors(); a.UseAuthentication(); a.UseAuthorization(); }, false),
    ("O6", "UseRouting(); UseAuthentication(); UseAuthorization(); UseCors()", a => { a.UseRouting(); a.UseAuthentication(); a.UseAuthorization(); a.UseCors(); }, false),
    ("O7", "implicit auth + UseCors() only", a => a.UseCors(), false),
    ("O8", "O5 order + fallback policy", a => { a.UseRouting(); a.UseCors(); a.UseAuthentication(); a.UseAuthorization(); }, true),
    ("O9", "O6 order + fallback policy", a => { a.UseRouting(); a.UseAuthentication(); a.UseAuthorization(); a.UseCors(); }, true),
};
foreach (var o in orders)
{
    Console.WriteLine($"-- {o.Id} {o.Label}" + (o.Fallback ? "" : ""));
    var b = Lab.Builder();
    b.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme).AddJwtBearer(x => x.TokenValidationParameters = Lab.Tvp());
    var ab = b.Services.AddAuthorizationBuilder().AddPolicy("bearer", p => p.AddAuthenticationSchemes("Bearer").RequireAuthenticatedUser());
    if (o.Fallback) ab.SetFallbackPolicy(new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build());
    b.Services.AddCors(x => x.AddDefaultPolicy(p => p.WithOrigins("http://client.test").AllowAnyHeader().AllowAnyMethod()));
    await using var app = b.Build();
    app.Use(Lab.EndpointHeader); // X-Endpoint: the endpoint routing selected (read when the response starts)
    o.Pipe(app);
    app.MapGet("/secure", (ClaimsPrincipal u) => $"hello {u.FindFirstValue(ClaimTypes.NameIdentifier)}").RequireAuthorization();
    app.MapGet("/secure-bearer", () => "policy with scheme ok").RequireAuthorization("bearer");
    app.MapGet("/open", () => "open");
    var c = await Lab.StartAsync(app);
    await Lab.Req(c, o.Id + "a", "/secure");
    await Lab.Req(c, o.Id + "b", "/secure", token: tAdult);
    if (o.Id is "O4") await Lab.Req(c, o.Id + "c", "/secure-bearer", token: tAdult);
    if (o.Id is "O5" or "O6" or "O7" or "O8" or "O9")
    {
        (string, string)[] origin = [("Origin", "http://client.test")];
        await Lab.Req(c, o.Id + "c", "/secure", headers: origin, note: "cross-origin, no token");
        await Lab.Req(c, o.Id + "d", "/secure", token: tAdult, headers: origin, note: "cross-origin, token");
        await Lab.Req(c, o.Id + "e", "/secure", method: "OPTIONS", headers: [("Origin", "http://client.test"), ("Access-Control-Request-Method", "GET"), ("Access-Control-Request-Headers", "authorization")], note: "preflight");
        await Lab.Req(c, o.Id + "f", "/open", method: "OPTIONS", headers: [("Origin", "http://client.test"), ("Access-Control-Request-Method", "GET")], note: "preflight to endpoint without metadata");
    }
}
Console.WriteLine();
Console.WriteLine("done");

// ================================================================ helpers and types
record Doc(int Id, string Owner);

static class Lab
{
    public static readonly SymmetricSecurityKey Key = new(RandomNumberGenerator.GetBytes(32));
    public static readonly SymmetricSecurityKey OtherKey = new(RandomNumberGenerator.GetBytes(32));
    public const string Issuer = "lab-issuer", Audience = "lab-api";
    public static readonly CaptureLoggerProvider Logs = new();

    public static void H(string title) { Console.WriteLine(); Console.WriteLine($"## {title}"); }
    public static string Ver(Type t) => t.Assembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion?.Split('+')[0] ?? "?";

    public static TokenValidationParameters Tvp() => new() { ValidIssuer = Issuer, ValidAudience = Audience, IssuerSigningKey = Key };

    public static string Token(Dictionary<string, object> claims, DateTime? expires = null, SecurityKey? key = null, string audience = Audience)
    {
        var now = DateTime.UtcNow;
        var d = new SecurityTokenDescriptor
        {
            Issuer = Issuer, Audience = audience, Claims = claims,
            IssuedAt = now.AddHours(-1), NotBefore = now.AddHours(-1), Expires = expires ?? now.AddMinutes(30),
            SigningCredentials = new SigningCredentials(key ?? Key, SecurityAlgorithms.HmacSha256),
        };
        return new JsonWebTokenHandler { SetDefaultTimesOnTokenCreation = false }.CreateToken(d);
    }

    public static string Tamper(string jwt)
    {
        var parts = jwt.Split('.');
        var json = Encoding.UTF8.GetString(Base64UrlEncoder.DecodeBytes(parts[1])).Replace("\"role\":\"user\"", "\"role\":\"admin\"");
        return $"{parts[0]}.{Base64UrlEncoder.Encode(Encoding.UTF8.GetBytes(json))}.{parts[2]}";
    }

    public static WebApplicationBuilder Builder()
    {
        var b = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Production" });
        b.WebHost.UseUrls("http://127.0.0.1:0");
        b.Logging.ClearProviders();
        b.Logging.AddProvider(Logs);
        b.Logging.SetMinimumLevel(LogLevel.Error);
        return b;
    }

    public static async Task<HttpClient> StartAsync(WebApplication app)
    {
        await app.StartAsync();
        var addr = app.Services.GetRequiredService<IServer>().Features.Get<IServerAddressesFeature>()!.Addresses.First();
        return new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false }) { BaseAddress = new Uri(addr) };
    }

    public static AuthorizationBuilder AddPolicies(IServiceCollection s)
    {
        s.AddSingleton<IAuthorizationHandler, BlockedHandler>(); // registered first, so it runs first
        s.AddSingleton<IAuthorizationHandler, MinimumAgeHandler>();
        s.AddSingleton<IAuthorizationHandler, BadgeHandler>();
        s.AddSingleton<IAuthorizationHandler, StickerHandler>();
        s.AddSingleton<IAuthorizationHandler, SameOwnerHandler>();
        return s.AddAuthorizationBuilder()
            .AddPolicy("adult", p => p.Requirements.Add(new MinimumAgeRequirement(18)))
            .AddPolicy("entry", p => p.Requirements.Add(new BuildingEntryRequirement()))
            .AddPolicy("adult-entry", p => { p.Requirements.Add(new MinimumAgeRequirement(18)); p.Requirements.Add(new BuildingEntryRequirement()); })
            .AddPolicy("admin", p => p.RequireRole("admin"))
            .AddPolicy("same-owner", p => p.Requirements.Add(new SameOwnerRequirement()));
    }

    public static List<string>? Trace(object? resource) =>
        resource is HttpContext h ? (List<string>)(h.Items["trace"] ??= new List<string>()) : null;

    public static async Task TraceHeader(HttpContext ctx, RequestDelegate next)
    {
        ctx.Response.OnStarting(() =>
        {
            if (ctx.Items["trace"] is List<string> t) ctx.Response.Headers["X-Trace"] = string.Join(" > ", t);
            return Task.CompletedTask;
        });
        await next(ctx);
    }

    public static async Task EndpointHeader(HttpContext ctx, RequestDelegate next)
    {
        ctx.Response.OnStarting(() =>
        {
            ctx.Response.Headers["X-Endpoint"] = ctx.GetEndpoint()?.DisplayName ?? "(none)";
            return Task.CompletedTask;
        });
        await next(ctx);
    }

    public static string Who(ClaimsPrincipal u) =>
        $"IsAuthenticated={u.Identity?.IsAuthenticated} Name={u.Identity?.Name ?? "null"} AuthenticationType={u.Identity?.AuthenticationType} IsInRole(admin)={u.IsInRole("admin")} identities=[{string.Join("; ", u.Identities.Select(i => $"{i.AuthenticationType}: {string.Join(", ", i.Claims.Where(c => c.Type is not ("iss" or "aud" or "exp" or "nbf" or "iat")).Select(c => $"{c.Type}={c.Value}"))}"))}]";

    public static async Task<string> Login(HttpClient c, string id, string role, bool print = true)
    {
        var r = await c.GetAsync($"/login?role={role}");
        var setCookie = r.Headers.GetValues("Set-Cookie").First();
        if (print) Console.WriteLine($"{id} GET /login?role={role} -> {(int)r.StatusCode} | Set-Cookie: {RedactCookie(setCookie)}");
        return setCookie.Split(';')[0];
    }

    static string RedactCookie(string v)
    {
        var parts = v.Split(';');
        var nv = parts[0].Split('=', 2);
        return $"{nv[0]}=<{nv[1].Length} chars>;{string.Join(";", parts.Skip(1))}";
    }

    public static async Task Req(HttpClient c, string id, string path, string? token = null, string? cookie = null, (string, string)[]? headers = null, string method = "GET", string? note = null)
    {
        Logs.Last = null;
        var req = new HttpRequestMessage(new HttpMethod(method), path);
        if (token is not null) req.Headers.TryAddWithoutValidation("Authorization", "Bearer " + token);
        if (cookie is not null) req.Headers.TryAddWithoutValidation("Cookie", cookie);
        foreach (var (k, v) in headers ?? []) req.Headers.TryAddWithoutValidation(k, v);
        var who = string.Join("+", new[] { token is not null ? "token" : null, cookie is not null ? "cookie" : null }.Where(x => x is not null));
        var r = await c.SendAsync(req);
        var body = await r.Content.ReadAsStringAsync();
        var sb = new StringBuilder($"{id} {method} {path} [{(who.Length == 0 ? "anon" : who)}{(note is null ? "" : "; " + note)}] -> {(int)r.StatusCode}");
        void Add(string name, IEnumerable<string>? v) { if (v is not null && v.Any()) sb.Append($" | {name}: {string.Join(", ", v)}"); }
        r.Headers.TryGetValues("WWW-Authenticate", out var wa); Add("WWW-Authenticate", wa);
        if (r.Headers.Location is not null) sb.Append($" | Location: {r.Headers.Location}");
        r.Headers.TryGetValues("Access-Control-Allow-Origin", out var acao); Add("ACAO", acao);
        r.Headers.TryGetValues("Access-Control-Allow-Headers", out var acah); Add("ACAH", acah);
        r.Headers.TryGetValues("X-Trace", out var tr); Add("X-Trace", tr);
        r.Headers.TryGetValues("X-Endpoint", out var ep); Add("X-Endpoint", ep);
        if (r.Content.Headers.ContentType is not null) sb.Append($" | Content-Type: {r.Content.Headers.ContentType}");
        var trimmed = body.TrimEnd();
        if (trimmed.Length > 0) sb.Append($" | body: {(trimmed.Length > 400 ? trimmed[..400] + "…" : trimmed)}{(trimmed.Length < body.Length ? $" (+{body.Length - trimmed.Length} trailing spaces)" : "")}");
        await Task.Delay(20);
        if (Logs.Last is not null) sb.Append($" | logged exception: {Logs.Last}");
        Console.WriteLine(sb.ToString());
    }
}

sealed class CaptureLoggerProvider : ILoggerProvider, ILogger
{
    public volatile string? Last;
    public ILogger CreateLogger(string categoryName) => this;
    public void Dispose() { }
    public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
    public bool IsEnabled(LogLevel logLevel) => logLevel >= LogLevel.Error;
    public void Log<TState>(LogLevel logLevel, EventId eventId, TState state, Exception? exception, Func<TState, Exception?, string> formatter)
    {
        if (exception is not null) Last = $"{exception.GetType().FullName}: {exception.Message.Split('\n')[0].Trim()}";
    }
}

sealed class MetricsRecorder : IDisposable
{
    readonly MeterListener _l = new();
    readonly ConcurrentDictionary<string, long> _counts = new();
    public MetricsRecorder()
    {
        _l.InstrumentPublished = (i, l) => { if (i.Meter.Name is "Microsoft.AspNetCore.Authentication" or "Microsoft.AspNetCore.Authorization") l.EnableMeasurementEvents(i); };
        _l.SetMeasurementEventCallback<long>((i, v, tags, _) => Record(i, v, tags));
        _l.SetMeasurementEventCallback<double>((i, v, tags, _) => Record(i, 1, tags));
        _l.Start();
    }
    void Record(Instrument i, long v, ReadOnlySpan<KeyValuePair<string, object?>> tags)
    {
        var t = new List<string>();
        foreach (var kv in tags) t.Add($"{kv.Key}={kv.Value}");
        t.Sort(StringComparer.Ordinal);
        _counts.AddOrUpdate($"{i.Meter.Name} {i.Name} {{{string.Join(", ", t)}}}", v, (_, o) => o + v);
    }
    public void Print()
    {
        Console.WriteLine("metrics recorded during section A (counter sums; histogram = number of measurements):");
        foreach (var kv in _counts.OrderBy(k => k.Key, StringComparer.Ordinal)) Console.WriteLine($"  {kv.Key} = {kv.Value}");
    }
    public void Dispose() => _l.Dispose();
}

sealed class MinimumAgeRequirement(int minimumAge) : IAuthorizationRequirement { public int MinimumAge { get; } = minimumAge; }
sealed class BuildingEntryRequirement : IAuthorizationRequirement;
sealed class SameOwnerRequirement : IAuthorizationRequirement;

sealed class MinimumAgeHandler : AuthorizationHandler<MinimumAgeRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, MinimumAgeRequirement requirement)
    {
        // The token carries "birthdate"; with MapInboundClaims=true JwtBearer renames it to ClaimTypes.DateOfBirth.
        var claim = context.User.FindFirst(ClaimTypes.DateOfBirth);
        string outcome;
        if (claim is null) outcome = "no claim";
        else
        {
            var born = DateOnly.ParseExact(claim.Value, "yyyy-MM-dd", CultureInfo.InvariantCulture);
            var today = DateOnly.FromDateTime(DateTime.UtcNow);
            var age = today.Year - born.Year - (born > today.AddYears(-(today.Year - born.Year)) ? 1 : 0);
            if (age >= requirement.MinimumAge) { context.Succeed(requirement); outcome = $"age {age} Succeed"; }
            else outcome = $"age {age} no call";
        }
        Lab.Trace(context.Resource)?.Add($"MinimumAge({outcome}; resource={context.Resource?.GetType().Name})");
        return Task.CompletedTask;
    }
}

sealed class BadgeHandler : AuthorizationHandler<BuildingEntryRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, BuildingEntryRequirement requirement)
    {
        var ok = context.User.HasClaim(c => c.Type == "badge");
        if (ok) context.Succeed(requirement);
        Lab.Trace(context.Resource)?.Add($"Badge({(ok ? "Succeed" : "no call")})");
        return Task.CompletedTask;
    }
}

sealed class StickerHandler : AuthorizationHandler<BuildingEntryRequirement>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, BuildingEntryRequirement requirement)
    {
        var ok = context.User.HasClaim(c => c.Type == "sticker");
        if (ok) context.Succeed(requirement);
        Lab.Trace(context.Resource)?.Add($"Sticker({(ok ? "Succeed" : "no call")})");
        return Task.CompletedTask;
    }
}

// Handles every requirement type: fails the whole evaluation for blocked users.
sealed class BlockedHandler : IAuthorizationHandler
{
    public Task HandleAsync(AuthorizationHandlerContext context)
    {
        var blocked = context.User.HasClaim("blocked", "true");
        if (blocked) context.Fail(new AuthorizationFailureReason(this, "account is blocked"));
        Lab.Trace(context.Resource)?.Add($"Blocked({(blocked ? "Fail" : "no call")}; pending={context.PendingRequirements.Count()})");
        return Task.CompletedTask;
    }
}

sealed class SameOwnerHandler : AuthorizationHandler<SameOwnerRequirement, Doc>
{
    protected override Task HandleRequirementAsync(AuthorizationHandlerContext context, SameOwnerRequirement requirement, Doc resource)
    {
        if (context.User.FindFirstValue(ClaimTypes.NameIdentifier) == resource.Owner) context.Succeed(requirement);
        return Task.CompletedTask;
    }
}

sealed class ProblemResultHandler : IAuthorizationMiddlewareResultHandler
{
    readonly AuthorizationMiddlewareResultHandler _default = new();
    public async Task HandleAsync(RequestDelegate next, HttpContext context, AuthorizationPolicy policy, PolicyAuthorizationResult authorizeResult)
    {
        if (authorizeResult.Forbidden)
        {
            var f = authorizeResult.AuthorizationFailure;
            await TypedResults.Problem(statusCode: 403, title: "Forbidden",
                detail: string.Join("; ", f?.FailureReasons.Select(r => r.Message) ?? []),
                extensions: new Dictionary<string, object?>
                {
                    ["failCalled"] = f?.FailCalled,
                    ["failedRequirements"] = f?.FailedRequirements.Select(r => r.ToString()).ToArray(),
                }).ExecuteAsync(context);
            return;
        }
        await _default.HandleAsync(next, context, policy, authorizeResult);
    }
}
