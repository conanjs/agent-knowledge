// T-93 lab, 2026-12-04. One process hosts Kestrel on 127.0.0.1 and calls it over real sockets.
//   GsLab grpc     gRPC over h2c: unary, server streaming, deadlines, cancellation, error statuses, wrong protocol
//   GsLab signalr  SignalR hub: groups, strongly typed hub, errors, hub instances, reconnect after a server restart
// No TLS, no certificate: gRPC uses an HTTP/2-only cleartext endpoint (h2c), SignalR an HTTP/1.1+HTTP/2 endpoint.
// T-200 L8 N3 (2026-12-04) added, and changed nothing else:
//   GsLab rejoin   SignalR groups after a reconnect: no rejoin (A), rejoin in the client's Reconnected handler (B),
//                  rejoin in OnConnectedAsync from the connection's query string (Q, URL /chat?room=room1)
//   ChatHub.OnConnectedAsync joins the group named by a "room" query value; the original modes never send one.
using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;
using Grpc.Core;
using Grpc.Net.Client;
using GsLab;
using Microsoft.AspNetCore.Server.Kestrel.Core;
using Microsoft.AspNetCore.SignalR;
using Microsoft.AspNetCore.SignalR.Client;

var mode = args.Length > 0 ? args[0] : "grpc";
Console.WriteLine($"mode={mode} runtime={System.Runtime.InteropServices.RuntimeInformation.FrameworkDescription} " +
    $"Grpc.Net.Client={FileVer(typeof(GrpcChannel))} Grpc.AspNetCore.Server={FileVer(typeof(Grpc.AspNetCore.Server.GrpcServiceOptions))} " +
    $"Google.Protobuf={FileVer(typeof(Google.Protobuf.IMessage))} SignalR.Client={FileVer(typeof(HubConnection))} SignalR.Server={FileVer(typeof(Hub))}");
static string FileVer(Type t) => System.Diagnostics.FileVersionInfo.GetVersionInfo(t.Assembly.Location).ProductVersion?.Split('+')[0] ?? "?";

int h2cPort = FreePort(), mixedPort = FreePort();
var log = new ServerLog();
var app = await Lab.StartServer(h2cPort, mixedPort, log);

if (mode == "grpc") await GrpcCases.Run(h2cPort, mixedPort, log);
else if (mode == "rejoin") await RejoinCases.Run(mixedPort, log, () => app, a => app = a, h2cPort);
else await SignalRCases.Run(mixedPort, log, () => app, a => app = a, h2cPort);

await app.StopAsync();
Console.WriteLine("done");

static int FreePort()
{
    var l = new TcpListener(IPAddress.Loopback, 0); l.Start();
    var p = ((IPEndPoint)l.LocalEndpoint).Port; l.Stop(); return p;
}

public sealed class ServerLog
{
    private readonly ConcurrentQueue<string> _q = new();
    public void Add(string s) => _q.Enqueue(s);
    public async Task Dump(int settleMs = 400)
    {
        await Task.Delay(settleMs); // let the server side finish writing its lines
        while (_q.TryDequeue(out var s)) Console.WriteLine("   server: " + s);
    }
}

public static class Lab
{
    public static async Task<WebApplication> StartServer(int h2cPort, int mixedPort, ServerLog log)
    {
        var b = WebApplication.CreateBuilder();
        b.Logging.ClearProviders();
        b.Logging.AddSimpleConsole(o => { o.SingleLine = true; o.IncludeScopes = false; });
        b.Logging.SetMinimumLevel(LogLevel.Warning);
        b.WebHost.ConfigureKestrel(k =>
        {
            k.Listen(IPAddress.Loopback, h2cPort, o => o.Protocols = HttpProtocols.Http2);          // h2c
            k.Listen(IPAddress.Loopback, mixedPort, o => o.Protocols = HttpProtocols.Http1AndHttp2); // no TLS: HTTP/1.1 only in practice
        });
        b.Services.AddSingleton(log);
        b.Services.AddGrpc();
        b.Services.AddSignalR();
        var app = b.Build();
        app.MapGrpcService<GreeterService>();
        app.MapHub<ChatHub>("/chat");
        await app.StartAsync();
        return app;
    }
}

public class GreeterService(ServerLog log) : Greeter.GreeterBase
{
    static string Dl(ServerCallContext c) => c.Deadline == DateTime.MaxValue ? "DateTime.MaxValue (no deadline)" : "set (" + c.Deadline.Kind + ")";

    public override Task<HelloReply> SayHello(HelloRequest r, ServerCallContext c)
    {
        var http = c.GetHttpContext();
        log.Add($"SayHello name={r.Name} protocol={http.Request.Protocol} method={c.Method} deadline={Dl(c)}");
        return Task.FromResult(new HelloReply { Message = $"Hello {r.Name}" });
    }

    public override async Task<HelloReply> Slow(SlowRequest r, ServerCallContext c)
    {
        log.Add($"Slow start delayMs={r.DelayMs} honorToken={r.HonorToken} deadline={Dl(c)}");
        try
        {
            await Task.Delay(r.DelayMs, r.HonorToken ? c.CancellationToken : CancellationToken.None);
        }
        catch (OperationCanceledException)
        {
            log.Add("Slow: ServerCallContext.CancellationToken fired; the delay was cancelled");
            throw;
        }
        log.Add($"Slow: the method ran to its end; CancellationToken.IsCancellationRequested={c.CancellationToken.IsCancellationRequested}");
        return new HelloReply { Message = "slow done" };
    }

    public override async Task Count(CountRequest r, IServerStreamWriter<CountReply> w, ServerCallContext c)
    {
        var sent = 0;
        try
        {
            for (var i = 1; i <= r.Count; i++)
            {
                await w.WriteAsync(new CountReply { N = i });
                sent = i;
                await Task.Delay(r.DelayMs, c.CancellationToken);
            }
            log.Add($"Count: completed, sent {sent}");
        }
        catch (OperationCanceledException)
        {
            log.Add($"Count: cancelled after sending {sent}");
        }
        catch (Exception e)
        {
            log.Add($"Count: {e.GetType().Name} after sending {sent}: {e.Message}");
        }
    }

    public override Task<HelloReply> Fail(FailRequest r, ServerCallContext c) => r.Kind switch
    {
        "notfound" => throw new RpcException(new Status(StatusCode.NotFound, "no such item"),
                          new Metadata { { "lab-detail", "item 42" } }),
        _ => throw new InvalidOperationException("db-host=secret-server-01 refused the connection"),
    };
}

public static class GrpcCases
{
    static void Rpc(string label, RpcException e) =>
        Console.WriteLine($"{label}: RpcException StatusCode={e.StatusCode} Detail=\"{e.Status.Detail}\"" +
            (e.Trailers.Count > 0 ? " Trailers=" + string.Join(",", e.Trailers.Select(t => t.Key + "=" + t.Value)) : ""));

    public static async Task Run(int h2cPort, int mixedPort, ServerLog log)
    {
        using var channel = GrpcChannel.ForAddress($"http://127.0.0.1:{h2cPort}");
        var client = new Greeter.GreeterClient(channel);
        Console.WriteLine($"channel address=http://127.0.0.1:<h2c port> (HTTP/2-only endpoint, no TLS)");

        Console.WriteLine("\n== G1 unary, no deadline ==");
        using (var call = client.SayHelloAsync(new HelloRequest { Name = "World" }))
        {
            var reply = await call.ResponseAsync;
            Console.WriteLine($"reply=\"{reply.Message}\" status={call.GetStatus().StatusCode}");
        }
        await log.Dump();

        Console.WriteLine("\n== G2 server streaming, 5 messages ==");
        using (var call = client.Count(new CountRequest { Count = 5, DelayMs = 20 }))
        {
            var got = new List<int>();
            await foreach (var m in call.ResponseStream.ReadAllAsync()) got.Add(m.N);
            Console.WriteLine($"received [{string.Join(",", got)}] status={call.GetStatus().StatusCode}");
        }
        await log.Dump();

        Console.WriteLine("\n== G3 deadline 300 ms, server waits 2000 ms and passes ServerCallContext.CancellationToken ==");
        try { await client.SlowAsync(new SlowRequest { DelayMs = 2000, HonorToken = true }, deadline: DateTime.UtcNow.AddMilliseconds(300)); Console.WriteLine("G3: no exception"); }
        catch (RpcException e) { Rpc("G3", e); }
        await log.Dump(2500);

        Console.WriteLine("\n== G4 deadline 300 ms, server waits 1000 ms and ignores the token ==");
        try { await client.SlowAsync(new SlowRequest { DelayMs = 1000, HonorToken = false }, deadline: DateTime.UtcNow.AddMilliseconds(300)); Console.WriteLine("G4: no exception"); }
        catch (RpcException e) { Rpc("G4", e); }
        await log.Dump(1500);

        Console.WriteLine("\n== G5 deadline already in the past ==");
        try { await client.SayHelloAsync(new HelloRequest { Name = "late" }, deadline: DateTime.UtcNow.AddSeconds(-1)); Console.WriteLine("G5: no exception"); }
        catch (RpcException e) { Rpc("G5", e); }
        await log.Dump();
        Console.WriteLine("G5: no server line above means the request never reached the service method");

        Console.WriteLine("\n== G6 deadline given as local time (DateTime.Now + 300 ms) ==");
        try { await client.SlowAsync(new SlowRequest { DelayMs = 1000, HonorToken = true }, deadline: DateTime.Now.AddMilliseconds(300)); Console.WriteLine("G6: no exception"); }
        catch (Exception e) when (e is not RpcException) { Console.WriteLine($"G6: {e.GetType().Name}: {e.Message}"); }
        catch (RpcException e) { Rpc("G6", e); }
        await log.Dump(1500);

        Console.WriteLine("\n== G7 cancellation: server streaming, client cancels its token after 3 messages ==");
        using (var cts = new CancellationTokenSource())
        using (var call = client.Count(new CountRequest { Count = 10, DelayMs = 100 }, cancellationToken: cts.Token))
        {
            var got = new List<int>();
            try
            {
                await foreach (var m in call.ResponseStream.ReadAllAsync(cts.Token))
                {
                    got.Add(m.N);
                    if (got.Count == 3) cts.Cancel();
                }
                Console.WriteLine("G7: stream ended normally");
            }
            catch (RpcException e) { Rpc($"G7 after [{string.Join(",", got)}]", e); }
            catch (OperationCanceledException e) { Console.WriteLine($"G7 after [{string.Join(",", got)}]: {e.GetType().Name}"); }
        }
        await log.Dump(800);

        Console.WriteLine("\n== G8 cancellation by disposing the call after 2 messages ==");
        {
            var call = client.Count(new CountRequest { Count = 10, DelayMs = 100 });
            var got = new List<int>();
            while (got.Count < 2 && await call.ResponseStream.MoveNext()) got.Add(call.ResponseStream.Current.N);
            call.Dispose();
            Console.WriteLine($"G8: read [{string.Join(",", got)}], then Dispose()");
            try { await call.ResponseStream.MoveNext(); Console.WriteLine("G8: MoveNext after Dispose returned"); }
            catch (RpcException e) { Rpc("G8 MoveNext after Dispose", e); }
            catch (Exception e) { Console.WriteLine($"G8 MoveNext after Dispose: {e.GetType().Name}: {e.Message}"); }
        }
        await log.Dump(800);

        Console.WriteLine("\n== G9 error statuses ==");
        try { await client.FailAsync(new FailRequest { Kind = "notfound" }); }
        catch (RpcException e) { Rpc("G9 RpcException(NotFound) thrown by the service", e); }
        try { await client.FailAsync(new FailRequest { Kind = "boom" }); }
        catch (RpcException e) { Rpc("G9 InvalidOperationException thrown by the service", e); }
        await log.Dump();

        Console.WriteLine("\n== G10 channel reuse: 3 clients on one channel, concurrent calls ==");
        var replies = await Task.WhenAll(Enumerable.Range(1, 3).Select(i =>
            new Greeter.GreeterClient(channel).SayHelloAsync(new HelloRequest { Name = "c" + i }).ResponseAsync));
        Console.WriteLine("G10: " + string.Join(" | ", replies.Select(r => r.Message)));
        await log.Dump();

        Console.WriteLine("\n== G11 h2c against an Http1AndHttp2 endpoint without TLS ==");
        using (var ch2 = GrpcChannel.ForAddress($"http://127.0.0.1:{mixedPort}"))
        {
            try { var r = await new Greeter.GreeterClient(ch2).SayHelloAsync(new HelloRequest { Name = "mixed" }); Console.WriteLine($"G11: reply=\"{r.Message}\""); }
            catch (RpcException e) { Rpc("G11", e); }
        }
        await log.Dump();
    }
}

public interface IChatClient
{
    Task Receive(string from, string text);
    Task Notice(string text);
    Task ReceiveAsync(string text); // the Async suffix is part of the method name sent to the client
}

public class ChatHub(ServerLog log) : Hub<IChatClient>
{
    static int _instances;
    readonly int _id = Interlocked.Increment(ref _instances);
    static string Short(string id) => id.Length > 6 ? id[..6] : id;

    public override async Task OnConnectedAsync()
    {
        log.Add($"OnConnectedAsync {Short(Context.ConnectionId)} transport={Context.Features.Get<Microsoft.AspNetCore.Http.Connections.Features.IHttpTransportFeature>()?.TransportType}");
        var room = Context.GetHttpContext()?.Request.Query["room"].ToString();   // T-200 N3: state the server can look up
        if (!string.IsNullOrEmpty(room))
        {
            await Groups.AddToGroupAsync(Context.ConnectionId, room);
            log.Add($"OnConnectedAsync {Short(Context.ConnectionId)} added to {room} from the query string");
        }
        await base.OnConnectedAsync();
    }

    public override Task OnDisconnectedAsync(Exception? e)
    {
        log.Add($"OnDisconnectedAsync {Short(Context.ConnectionId)} exception={(e is null ? "null" : e.GetType().Name)}");
        return base.OnDisconnectedAsync(e);
    }

    public async Task Join(string group)
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, group);
        await Clients.Group(group).Notice($"{Short(Context.ConnectionId)} joined {group}");
    }

    public Task SendToGroup(string group, string text) => Clients.Group(group).Receive(Short(Context.ConnectionId), text);
    public Task SendToAll(string text) => Clients.All.Receive(Short(Context.ConnectionId), text);
    public Task SuffixTest() => Clients.Caller.ReceiveAsync("sent through IChatClient.ReceiveAsync");
    public string WhoAmI() => Context.ConnectionId;
    public int HubInstance() => _id;
    public void Kick() => Context.Abort();
    public void DropTcp() => Context.GetHttpContext()!.Abort(); // like a network failure: the TCP connection is reset

    public void Fail(string kind)
    {
        if (kind == "hub") throw new HubException("quota exceeded for room1");
        throw new InvalidOperationException("db-host=secret-server-01 refused the connection");
    }
}

public static class SignalRCases
{
    static HubConnection Build(int port, string name, TimeSpan[]? delays, List<string> events)
    {
        var b = new HubConnectionBuilder().WithUrl($"http://127.0.0.1:{port}/chat");
        if (delays is not null) b.WithAutomaticReconnect(delays);
        b.ConfigureLogging(l => { l.ClearProviders(); l.AddSimpleConsole(o => o.SingleLine = true); l.SetMinimumLevel(LogLevel.Warning); });
        var c = b.Build();
        c.On<string, string>("Receive", (from, text) => { lock (events) events.Add($"{name} Receive from={(from.Length > 0 ? "conn" : "")} \"{text}\""); });
        c.On<string>("Notice", text => { lock (events) events.Add($"{name} Notice"); });
        c.Reconnecting += e => { lock (events) events.Add($"{name} Reconnecting state={c.State} error={e?.GetType().Name}"); return Task.CompletedTask; };
        c.Reconnected += id => { lock (events) events.Add($"{name} Reconnected state={c.State} newConnectionId={(id is null ? "null" : "set")}"); return Task.CompletedTask; };
        c.Closed += e => { lock (events) events.Add($"{name} Closed state={c.State} error={(e is null ? "null" : e.GetType().Name + ": " + e.Message)}"); return Task.CompletedTask; };
        return c;
    }

    static async Task Flush(List<string> events, ServerLog log, int ms = 500)
    {
        await Task.Delay(ms);
        lock (events) { foreach (var e in events.OrderBy(x => x.Split(' ')[0])) Console.WriteLine("   client: " + e); events.Clear(); }
        await log.Dump(0);
    }

    public static async Task Run(int port, ServerLog log, Func<WebApplication> getApp, Action<WebApplication> setApp, int h2cPort)
    {
        var ev = new List<string>();
        var fast = new[] { TimeSpan.Zero, TimeSpan.FromMilliseconds(500), TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(2) };
        var a = Build(port, "A", fast, ev);
        var b = Build(port, "B", fast, ev);
        var c = Build(port, "C", null, ev);
        a.On<string>("ReceiveAsync", t => { lock (ev) ev.Add($"A ReceiveAsync \"{t}\""); });

        Console.WriteLine("== S1 connect A, B, C (default transport) ==");
        await a.StartAsync(); await b.StartAsync(); await c.StartAsync();
        Console.WriteLine($"states A={a.State} B={b.State} C={c.State}; A.ConnectionId==WhoAmI: {a.ConnectionId == await a.InvokeAsync<string>("WhoAmI")}");
        await Flush(ev, log);

        Console.WriteLine("\n== S2 groups: A and B join room1, C does not; A sends to room1, then to all ==");
        await a.InvokeAsync("Join", "room1"); await b.InvokeAsync("Join", "room1");
        await a.InvokeAsync("Join", "room1"); // joining twice
        await Flush(ev, log);
        await a.InvokeAsync("SendToGroup", "room1", "to room1");
        await Flush(ev, log);
        await a.InvokeAsync("SendToAll", "to all");
        await Flush(ev, log);

        Console.WriteLine("\n== S3 strongly typed hub: Clients.Caller.ReceiveAsync(...) ==");
        await a.InvokeAsync("SuffixTest"); // A registered a handler named "ReceiveAsync"
        await b.InvokeAsync("SuffixTest"); // B registered only "Receive": expect a client-side warning, nothing else
        await Flush(ev, log);

        Console.WriteLine("\n== S4 hub instance per invocation ==");
        var i1 = await a.InvokeAsync<int>("HubInstance"); var i2 = await a.InvokeAsync<int>("HubInstance");
        Console.WriteLine($"two calls on one connection → hub instance ids differ: {i1 != i2}");

        Console.WriteLine("\n== S5 errors: HubException versus another exception ==");
        try { await a.InvokeAsync("Fail", "hub"); } catch (Exception e) { Console.WriteLine($"HubException → client {e.GetType().Name}: {e.Message}"); }
        try { await a.InvokeAsync("Fail", "boom"); } catch (Exception e) { Console.WriteLine($"InvalidOperationException → client {e.GetType().Name}: {e.Message}"); }
        try { await a.InvokeAsync("NoSuchMethod"); } catch (Exception e) { Console.WriteLine($"unknown hub method → client {e.GetType().Name}: {e.Message}"); }
        try { await a.SendAsync("Fail", "boom"); Console.WriteLine("SendAsync(\"Fail\") completed without an exception"); } catch (Exception e) { Console.WriteLine($"SendAsync → {e.GetType().Name}"); }
        Console.WriteLine($"A state after the errors: {a.State}");
        await Flush(ev, log);

        Console.WriteLine("\n== S6 server restart: stop the server, start a new one on the same port ==");
        var oldA = a.ConnectionId; var oldB = b.ConnectionId;
        await getApp().StopAsync(); await getApp().DisposeAsync();
        await Task.Delay(300);
        Console.WriteLine($"after stop: A={a.State} B={b.State} C={c.State}");
        var app2 = await Lab.StartServer(h2cPort, port, log); setApp(app2);
        await Task.Delay(2500);
        Console.WriteLine($"after restart: A={a.State} B={b.State} C={c.State}; A ConnectionId changed: {oldA != a.ConnectionId}; B changed: {oldB != b.ConnectionId}");
        await Flush(ev, log, 0);
        Console.WriteLine("B sends to room1 without anyone rejoining:");
        await b.InvokeAsync("SendToGroup", "room1", "after restart, no rejoin");
        await Flush(ev, log);
        Console.WriteLine("A and B rejoin room1, B sends again:");
        await a.InvokeAsync("Join", "room1"); await b.InvokeAsync("Join", "room1");
        await b.InvokeAsync("SendToGroup", "room1", "after rejoin");
        await Flush(ev, log);

        Console.WriteLine("\n== S7 server drops B's TCP connection (HttpContext.Abort), same server: is room1 kept? ==");
        var beforeDrop = b.ConnectionId;
        try { await b.InvokeAsync("DropTcp"); Console.WriteLine("DropTcp returned"); } catch (Exception e) { Console.WriteLine($"DropTcp → {e.GetType().Name}: {e.Message}"); }
        await Task.Delay(1500);
        Console.WriteLine($"B state={b.State}; ConnectionId changed: {beforeDrop != b.ConnectionId}");
        await Flush(ev, log, 0);
        Console.WriteLine("A sends to room1 (B has not rejoined):");
        await a.InvokeAsync("SendToGroup", "room1", "after B's reconnect, no rejoin");
        await Flush(ev, log);

        Console.WriteLine("\n== S8 server aborts A's connection (Context.Abort) ==");
        try { await a.InvokeAsync("Kick"); Console.WriteLine("Kick returned"); } catch (Exception e) { Console.WriteLine($"Kick → {e.GetType().Name}: {e.Message}"); }
        await Task.Delay(1500);
        Console.WriteLine($"A state={a.State}; A ConnectionId={(a.ConnectionId is null ? "null" : "set")}");
        await Flush(ev, log, 0);

        Console.WriteLine("\n== S8b server gone for good: B's reconnect attempts run out (policy 0, 0.5, 1, 1, 2 s) ==");
        await getApp().StopAsync(); await getApp().DisposeAsync();
        for (var w = 0; w < 30 && b.State != HubConnectionState.Disconnected; w++) await Task.Delay(500);
        Console.WriteLine($"B={b.State}");
        await Flush(ev, log, 0);

        Console.WriteLine("\n== S9 StartAsync with no server: WithAutomaticReconnect does not retry the first start ==");
        var d = Build(port, "D", fast, ev);
        try { await d.StartAsync(); Console.WriteLine("D started"); } catch (Exception e) { Console.WriteLine($"D StartAsync → {e.GetType().Name}; state={d.State}"); }
        await Flush(ev, log, 300);

        var app3 = await Lab.StartServer(h2cPort, port, log); setApp(app3);
        foreach (var h in new[] { a, b, c, d }) await h.DisposeAsync();
    }
}

// T-200 L8 N3: is a group membership back after a reconnect, without a rejoin, with a rejoin in the client's
// Reconnected handler, and with a rejoin in OnConnectedAsync from the query string?
public static class RejoinCases
{
    static HubConnection Build(string url, string name, List<string> events)
    {
        var fast = new[] { TimeSpan.Zero, TimeSpan.FromMilliseconds(500), TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(1), TimeSpan.FromSeconds(2) };
        var b = new HubConnectionBuilder().WithUrl(url).WithAutomaticReconnect(fast);
        b.ConfigureLogging(l => { l.ClearProviders(); l.AddSimpleConsole(o => o.SingleLine = true); l.SetMinimumLevel(LogLevel.Warning); });
        var c = b.Build();
        c.On<string, string>("Receive", (from, text) => { lock (events) events.Add($"{name} Receive \"{text}\""); });
        c.On<string>("Notice", text => { lock (events) events.Add($"{name} Notice"); });
        c.Reconnecting += e => { lock (events) events.Add($"{name} Reconnecting error={e?.GetType().Name}"); return Task.CompletedTask; };
        c.Reconnected += id => { lock (events) events.Add($"{name} Reconnected newConnectionId={(id is null ? "null" : "set")}"); return Task.CompletedTask; };
        c.Closed += e => { lock (events) events.Add($"{name} Closed error={(e is null ? "null" : e.GetType().Name)}"); return Task.CompletedTask; };
        return c;
    }

    static async Task Flush(List<string> events, ServerLog log, int ms = 500)
    {
        await Task.Delay(ms);
        lock (events) { foreach (var e in events.OrderBy(x => x.Split(' ')[0])) Console.WriteLine("   client: " + e); events.Clear(); }
        await log.Dump(0);
    }

    static async Task WaitFor(Func<bool> done, int maxMs = 15000)
    {
        for (var w = 0; w < maxMs / 100 && !done(); w++) await Task.Delay(100);
    }

    public static async Task Run(int port, ServerLog log, Func<WebApplication> getApp, Action<WebApplication> setApp, int h2cPort)
    {
        var ev = new List<string>();
        var url = $"http://127.0.0.1:{port}/chat";
        var a = Build(url, "A", ev);                  // joins once, never rejoins
        var b = Build(url, "B", ev);                  // rejoins in its Reconnected handler
        var q = Build(url + "?room=room1", "Q", ev);  // the hub adds it to room1 in OnConnectedAsync
        var s = Build(url, "S", ev);                  // sender, never in room1
        var bRejoins = 0;
        b.Reconnected += async _ =>
        {
            await b.InvokeAsync("Join", "room1");
            Interlocked.Increment(ref bRejoins);
            lock (ev) ev.Add("B Reconnected handler: InvokeAsync(\"Join\", \"room1\") completed");
        };
        var all = new[] { a, b, q, s };
        string States() => $"A={a.State} B={b.State} Q={q.State} S={s.State}";

        Console.WriteLine("== R1 A and B call Join(room1); Q is added by OnConnectedAsync; S sends to room1 ==");
        foreach (var h in all) await h.StartAsync();
        await a.InvokeAsync("Join", "room1"); await b.InvokeAsync("Join", "room1");
        await Flush(ev, log);
        await s.InvokeAsync("SendToGroup", "room1", "R1 before any reconnect");
        await Flush(ev, log);

        Console.WriteLine("\n== R2 the server drops the TCP connection of A, B and Q (HttpContext.Abort), same server ==");
        var ids = all.Select(h => h.ConnectionId).ToArray();
        foreach (var (h, n) in new[] { (a, "A"), (b, "B"), (q, "Q") })
        {
            try { await h.InvokeAsync("DropTcp"); Console.WriteLine($"{n} DropTcp returned"); }
            catch (Exception e) { Console.WriteLine($"{n} DropTcp → {e.GetType().Name}"); }
        }
        await WaitFor(() => all.All(h => h.State == HubConnectionState.Connected) && bRejoins >= 1);
        Console.WriteLine($"states {States()}; ConnectionId changed: A={ids[0] != a.ConnectionId} B={ids[1] != b.ConnectionId} Q={ids[2] != q.ConnectionId} S={ids[3] != s.ConnectionId}; B rejoins so far={bRejoins}");
        await Flush(ev, log);
        await s.InvokeAsync("SendToGroup", "room1", "R2 after the dropped connections");
        await Flush(ev, log);

        Console.WriteLine("\n== R3 server restart: stop the server, start a new one on the same port ==");
        ids = all.Select(h => h.ConnectionId).ToArray();
        await getApp().StopAsync(); await getApp().DisposeAsync();
        await Task.Delay(300);
        Console.WriteLine($"after stop: {States()}");
        var app2 = await Lab.StartServer(h2cPort, port, log); setApp(app2);
        await WaitFor(() => all.All(h => h.State == HubConnectionState.Connected) && bRejoins >= 2);
        Console.WriteLine($"after restart: {States()}; ConnectionId changed: A={ids[0] != a.ConnectionId} B={ids[1] != b.ConnectionId} Q={ids[2] != q.ConnectionId} S={ids[3] != s.ConnectionId}; B rejoins so far={bRejoins}");
        await Flush(ev, log);
        await s.InvokeAsync("SendToGroup", "room1", "R3 after the server restart");
        await Flush(ev, log);

        foreach (var h in all) await h.DisposeAsync();
        await Flush(ev, log, 300);
    }
}
