#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// HttpClient behind a DNS server the lab controls (dnsd.cs). Names: api.lab.test (answered at once)
// and slow.lab.test (answers held until the probe releases them). Two servers (web.cs) tell which
// address a request reached. Usage: dnsprobe <scenario>...  (no scenario = all but "pending-infinite")
using System.Net;
using System.Runtime.InteropServices;
using Microsoft.Extensions.DependencyInjection;

const string DnsCtl = "http://10.203.21.53:8053";
const string Web1Ip = "10.203.21.11", Web2Ip = "10.203.21.12";
const string Web1Ctl = $"http://{Web1Ip}:8080", Web2Ctl = $"http://{Web2Ip}:8080";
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
P($"resolv.conf: {string.Join(" | ", File.ReadAllLines("/etc/resolv.conf").Where(l => l.Trim().Length > 0 && !l.StartsWith('#')))}");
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
        await Task.WhenAny(t, Task.Delay(6000));
        P($"connect-timeout: ConnectTimeout=1 s, HttpClient.Timeout infinite, DNS answer held; 6 s later the call has ended: {t.IsCompleted}; dns {await DnsStats("slow.lab.test")}");
        P($"connect-timeout: {await Release("slow.lab.test")}");
        try { P($"connect-timeout: after release -> success {await t}"); }
        catch (Exception e) { P($"connect-timeout: after release -> {Describe(e)}"); }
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
        await Task.WhenAny(ty, Task.Delay(3000));
        P($"serialized: client Y (own handler), slow.lab.test, 3 s after it started: ended={ty.IsCompleted}; dns {await DnsStats("slow.lab.test")}");
        P($"serialized: {await Release("slow.lab.test")}");
        P($"serialized: client Y after release -> {await ty}; dns {await DnsStats("slow.lab.test")}");
        P($"serialized: dns log:\n{await Get($"{DnsCtl}/log")}");
    },
};
scenarios["pending-infinite"] = () => Pending(8000, "pending-infinite");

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

string[] chosen = args.Length > 0 ? args : scenarios.Keys.Where(k => k != "pending-infinite").ToArray();
foreach (string s in chosen)
{
    P($"== {s}");
    try { await scenarios[s](); }
    catch (Exception e) { P($"{s}: probe error {Describe(e)}"); }
}
