#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// HttpClient behind a DNS server the lab controls (dnsd.cs). Names: api.lab.test (answered at once)
// and slow.lab.test (answers held until the probe releases them). Two servers (web.cs) tell which
// address a request reached. Usage: dnsprobe <scenario>...  (no scenario = all but "pending-infinite"
// and "dns-direct"). LAB_DNS_IP, LAB_WEB1_IP and LAB_WEB2_IP override the container addresses (the
// native Windows run uses loopback addresses); DNSPROBE_SCENARIO_PAUSE_MS adds a fixed pause before each
// scenario, so that the Windows DNS Client cache entries of the previous scenario (TTL 1 s) expire.
using System.Net;
using System.Runtime.InteropServices;
using Microsoft.Extensions.DependencyInjection;

string DnsIp = Environment.GetEnvironmentVariable("LAB_DNS_IP") ?? "10.203.21.53";
string Web1Ip = Environment.GetEnvironmentVariable("LAB_WEB1_IP") ?? "10.203.21.11";
string Web2Ip = Environment.GetEnvironmentVariable("LAB_WEB2_IP") ?? "10.203.21.12";
string DnsCtl = $"http://{DnsIp}:8053";
string Web1Ctl = $"http://{Web1Ip}:8080", Web2Ctl = $"http://{Web2Ip}:8080";
int pauseMs = int.TryParse(Environment.GetEnvironmentVariable("DNSPROBE_SCENARIO_PAUSE_MS"), out int pm) ? pm : 0;
const string Api = "http://api.lab.test/who", Slow = "http://slow.lab.test/who";

var ctl = new HttpClient(new SocketsHttpHandler { UseProxy = false });
async Task<string> Get(string url) => (await ctl.GetStringAsync(url)).TrimEnd();
async Task Set(string name, string ip, bool hold = false) => await Get($"{DnsCtl}/set?name={name}&ip={ip}&ttl=1&hold={(hold ? 1 : 0)}");
async Task<string> Release(string name) => await Get($"{DnsCtl}/release?name={name}");
async Task<string> DnsStats(string name)
{
    string all = await Get($"{DnsCtl}/stats");
    return all.Split('\n').FirstOrDefault(l => l.StartsWith(name + " ")) ?? $"{name} (no queries)";
}
async Task<string> WebStats() => $"{await Get($"{Web1Ctl}/stats")}; {await Get($"{Web2Ctl}/stats")}";
async Task ResetAll() { await Get($"{DnsCtl}/reset"); await Get($"{Web1Ctl}/reset"); await Get($"{Web2Ctl}/reset"); }
static async Task<string> Who(HttpClient c, string url, CancellationToken ct = default) => (await c.GetStringAsync(url, ct)).TrimEnd();
static string Describe(Exception e)
{
    var parts = new List<string>();
    for (Exception? x = e; x is not null; x = x.InnerException)
    {
        string extra = x is HttpRequestException h ? $" [HttpRequestError={h.HttpRequestError}]" : "";
        parts.Add($"{x.GetType().FullName}: {x.Message}{extra}");
    }
    return string.Join(" --> ", parts);
}
static void P(string s) => Console.WriteLine(s);

P($"runtime: {RuntimeInformation.FrameworkDescription} {RuntimeInformation.OSArchitecture} {RuntimeInformation.OSDescription}");
if (OperatingSystem.IsWindows())
{
    // NameResolutionPal.Windows.cs resolves asynchronously (GetAddrInfoExW) when this export exists.
    bool cancelExport = NativeLibrary.TryLoad("ws2_32.dll", out IntPtr ws2) && NativeLibrary.TryGetExport(ws2, "GetAddrInfoExCancel", out _);
    P($"resolver: Windows DNS Client; ws2_32.dll exports GetAddrInfoExCancel: {cancelExport}; lab DNS server {DnsIp}, web1 {Web1Ip}, web2 {Web2Ip}");
    P($"default proxy for {Api}: {HttpClient.DefaultProxy.GetProxy(new Uri(Api))?.ToString() ?? "none (direct)"}");
}
else
{
    P($"resolv.conf: {string.Join(" | ", File.ReadAllLines("/etc/resolv.conf").Where(l => l.Trim().Length > 0 && !l.StartsWith('#')))}");
}
if (pauseMs > 0) P($"fixed pause before each scenario: {pauseMs} ms");
P($"proxy env: HTTP_PROXY={Environment.GetEnvironmentVariable("HTTP_PROXY") ?? "(unset)"} http_proxy={Environment.GetEnvironmentVariable("http_proxy") ?? "(unset)"}");
P($"DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION={Environment.GetEnvironmentVariable("DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION") ?? "(unset, default 5000)"}");
var defaults = new SocketsHttpHandler();
P($"SocketsHttpHandler defaults: ConnectTimeout={defaults.ConnectTimeout} PooledConnectionLifetime={defaults.PooledConnectionLifetime} PooledConnectionIdleTimeout={defaults.PooledConnectionIdleTimeout}");

var scenarios = new Dictionary<string, Func<Task>>
{
    ["stale"] = async () =>
    {
        // A long-lived client with default settings keeps its connection, and so its old address.
        await ResetAll(); await Set("api.lab.test", Web1Ip);
        var client = new HttpClient();
        P($"stale: request 1 -> {await Who(client, Api)}; dns {await DnsStats("api.lab.test")}");
        await Set("api.lab.test", Web2Ip);
        await Task.Delay(3000); // longer than the 1 s TTL of the answer
        P($"stale: DNS now answers {Web2Ip} (TTL 1 s), 3 s later the same client -> {await Who(client, Api)}; dns {await DnsStats("api.lab.test")}");
        var fresh = new HttpClient();
        P($"stale: a new HttpClient -> {await Who(fresh, Api)}; dns {await DnsStats("api.lab.test")}");
        P($"stale: servers: {await WebStats()}");
    },
    ["lifetime"] = async () =>
    {
        await ResetAll(); await Set("api.lab.test", Web1Ip);
        var client = new HttpClient(new SocketsHttpHandler { PooledConnectionLifetime = TimeSpan.FromSeconds(2) });
        P($"lifetime: PooledConnectionLifetime=2 s, request 1 -> {await Who(client, Api)}; dns {await DnsStats("api.lab.test")}");
        await Set("api.lab.test", Web2Ip);
        await Task.Delay(3000);
        P($"lifetime: DNS now answers {Web2Ip}, 3 s later the same client -> {await Who(client, Api)}; dns {await DnsStats("api.lab.test")}");
        P($"lifetime: servers: {await WebStats()}");
    },
    ["factory"] = () => Factory(customPrimary: false, "factory"),
    ["factory-custom-primary"] = () => Factory(customPrimary: true, "factory-custom-primary"),
    ["timeout"] = async () =>
    {
        await ResetAll(); await Set("slow.lab.test", Web1Ip, hold: true);
        var client = new HttpClient(new SocketsHttpHandler()) { Timeout = TimeSpan.FromSeconds(1) };
        try { P($"timeout: unexpected success {await Who(client, Slow)}"); }
        catch (Exception e) { P($"timeout: HttpClient.Timeout=1 s, DNS answer held -> {Describe(e)}"); P($"timeout: dns at the exception: {await DnsStats("slow.lab.test")}"); }
        P($"timeout: {await Release("slow.lab.test")}"); await Task.Delay(2000);
        P($"timeout: after release: dns {await DnsStats("slow.lab.test")}; servers: {await WebStats()}");
    },
    ["token"] = async () =>
    {
        await ResetAll(); await Set("slow.lab.test", Web1Ip, hold: true);
        var client = new HttpClient(new SocketsHttpHandler()) { Timeout = Timeout.InfiniteTimeSpan };
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(1));
        try { P($"token: unexpected success {await Who(client, Slow, cts.Token)}"); }
        catch (Exception e) { P($"token: token cancelled after 1 s, DNS answer held -> {Describe(e)}"); P($"token: dns at the exception: {await DnsStats("slow.lab.test")}"); }
        P($"token: {await Release("slow.lab.test")}"); await Task.Delay(2000);
        P($"token: after release: dns {await DnsStats("slow.lab.test")}; servers: {await WebStats()}");
    },
    ["connect-timeout"] = async () =>
    {
        await ResetAll(); await Set("slow.lab.test", Web1Ip, hold: true);
        var client = new HttpClient(new SocketsHttpHandler { ConnectTimeout = TimeSpan.FromSeconds(1) }) { Timeout = Timeout.InfiniteTimeSpan };
        Task<string> t = Who(client, Slow);
        await Task.Delay(6000);
        bool endedBeforeRelease = t.IsCompleted;
        P($"connect-timeout: ConnectTimeout=1 s, HttpClient.Timeout infinite, DNS answer held; 6 s later the call has ended: {t.IsCompleted}; dns {await DnsStats("slow.lab.test")}");
        P($"connect-timeout: {await Release("slow.lab.test")}");
        string when = endedBeforeRelease ? "ended before release" : "after release";
        try { P($"connect-timeout: {when} -> success {await t}"); }
        catch (Exception e) { P($"connect-timeout: {when} -> {Describe(e)}"); }
        await Task.Delay(1000);
        P($"connect-timeout: dns {await DnsStats("slow.lab.test")}; servers: {await WebStats()}");
    },
    ["pending-release-1s"] = () => Pending(1000, "pending-release-1s"),
    ["pending-release-8s"] = () => Pending(8000, "pending-release-8s"),
    ["serialized"] = async () =>
    {
        await ResetAll(); await Set("slow.lab.test", Web1Ip, hold: true); await Set("api.lab.test", Web2Ip);
        var x = new HttpClient(); var y = new HttpClient(); var z = new HttpClient();
        using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(1));
        try { await Who(x, Slow, cts.Token); } catch (Exception e) { P($"serialized: client X, slow.lab.test, token 1 s -> {e.GetType().FullName}"); }
        P($"serialized: dns after X: {await DnsStats("slow.lab.test")}");
        Task<string> ty = Who(y, Slow);
        P($"serialized: client Z (own handler), api.lab.test meanwhile -> {await Who(z, Api)}; dns {await DnsStats("api.lab.test")}");
        await Task.Delay(3000);
        P($"serialized: client Y (own handler), slow.lab.test, 3 s after it started: ended={ty.IsCompleted}; dns {await DnsStats("slow.lab.test")}");
        P($"serialized: {await Release("slow.lab.test")}");
        P($"serialized: client Y after release -> {await ty}; dns {await DnsStats("slow.lab.test")}");
        P($"serialized: dns log:\n{await Get($"{DnsCtl}/log")}");
    },
};
scenarios["pending-infinite"] = () => Pending(8000, "pending-infinite");
scenarios["dns-direct"] = async () =>
{
    // Dns.GetHostAddressesAsync without HttpClient (and without its 5 s pending-connection grace):
    // a token on a held lookup, then a second lookup of the same name with no token.
    await ResetAll(); await Set("slow.lab.test", Web1Ip, hold: true); await Set("api.lab.test", Web2Ip);
    static string Outcome(Task<IPAddress[]> t) => !t.IsCompleted ? "" :
        t.IsCompletedSuccessfully ? $"-> {string.Join(",", t.Result.Select(a => a.ToString()))}" :
        $"status={t.Status} -> {Describe(t.Exception?.InnerException ?? new TaskCanceledException(t))}";
    using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(1));
    Task<IPAddress[]> x = Dns.GetHostAddressesAsync("slow.lab.test", cts.Token);
    await Task.Delay(3000);
    P($"dns-direct: lookup X of slow.lab.test, token cancelled after 1 s; 3 s after it started: ended={x.IsCompleted} {Outcome(x)}; dns {await DnsStats("slow.lab.test")}");
    Task<IPAddress[]> y = Dns.GetHostAddressesAsync("slow.lab.test");
    Task<IPAddress[]> z = Dns.GetHostAddressesAsync("api.lab.test");
    await Task.WhenAny(z, Task.Delay(3000));
    P($"dns-direct: lookup Z of api.lab.test meanwhile: ended={z.IsCompleted} {Outcome(z)}; dns {await DnsStats("api.lab.test")}");
    await Task.Delay(3000);
    P($"dns-direct: lookup Y of slow.lab.test, no token, 3 s after it started: ended={y.IsCompleted} {Outcome(y)}; dns {await DnsStats("slow.lab.test")}");
    P($"dns-direct: {await Release("slow.lab.test")}");
    await Task.WhenAny(y, Task.Delay(5000));
    P($"dns-direct: lookup Y after release: ended={y.IsCompleted} {Outcome(y)}; dns {await DnsStats("slow.lab.test")}");
    P($"dns-direct: dns log:\n{await Get($"{DnsCtl}/log")}");
};

async Task Factory(bool customPrimary, string label)
{
    // A client kept past HandlerLifetime: default primary handler versus one configured by the app.
    await ResetAll(); await Set("api.lab.test", Web1Ip);
    var services = new ServiceCollection();
    var b = services.AddHttpClient("api").SetHandlerLifetime(TimeSpan.FromSeconds(2));
    if (customPrimary) b.ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler());
    using var sp = services.BuildServiceProvider();
    HttpMessageHandler h = sp.GetRequiredService<IHttpMessageHandlerFactory>().CreateHandler("api");
    while (h is DelegatingHandler dh && dh.InnerHandler is not null) h = dh.InnerHandler;
    P($"{label}: primary handler {h.GetType().FullName} PooledConnectionLifetime={(h as SocketsHttpHandler)?.PooledConnectionLifetime.ToString() ?? "n/a"}");
    var f = sp.GetRequiredService<IHttpClientFactory>();
    var c1 = f.CreateClient("api");
    P($"{label}: HandlerLifetime=2 s, client 1 -> {await Who(c1, Api)}; dns {await DnsStats("api.lab.test")}");
    await Set("api.lab.test", Web2Ip);
    await Task.Delay(3000);
    var c2 = f.CreateClient("api");
    P($"{label}: DNS now answers {Web2Ip}, 3 s later a new CreateClient -> {await Who(c2, Api)}; dns {await DnsStats("api.lab.test")}");
    P($"{label}: the old client 1 again -> {await Who(c1, Api)}; dns {await DnsStats("api.lab.test")}");
    P($"{label}: servers: {await WebStats()}");
}

async Task Pending(int releaseAfterMs, string label)
{
    // The request that started a connection attempt is cancelled while the DNS answer is held.
    await ResetAll(); await Set("slow.lab.test", Web1Ip, hold: true);
    var client = new HttpClient(new SocketsHttpHandler());
    using var cts = new CancellationTokenSource(TimeSpan.FromSeconds(1));
    try { await Who(client, Slow, cts.Token); } catch (Exception e) { P($"{label}: request 1 cancelled by its token after 1 s -> {e.GetType().FullName}; dns {await DnsStats("slow.lab.test")}"); }
    await Task.Delay(releaseAfterMs);
    P($"{label}: {releaseAfterMs} ms after the cancellation: {await Release("slow.lab.test")}");
    await Task.Delay(2000);
    P($"{label}: 2 s after release: dns {await DnsStats("slow.lab.test")}; servers: {await WebStats()}");
    P($"{label}: request 2, same client -> {await Who(client, Slow)}; dns {await DnsStats("slow.lab.test")}; servers: {await WebStats()}");
}

string[] chosen = args.Length > 0 ? args : scenarios.Keys.Where(k => k is not ("pending-infinite" or "dns-direct")).ToArray();
foreach (string s in chosen)
{
    P($"== {s}");
    if (pauseMs > 0) await Task.Delay(pauseMs);
    try { await scenarios[s](); }
    catch (Exception e) { P($"{s}: probe error {Describe(e)}"); }
}
