#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// A tiny authoritative DNS responder for the lab (UDP 53) with an HTTP control port (8053).
// Each name maps to an IPv4 address. An A query gets that address; an AAAA query gets an empty
// NOERROR answer; any other name gets NXDOMAIN. A name can be put on "hold": its queries are then
// answered only when the control port releases them (or after a fixed delay, if one is set).
// Control: GET /set?name=&ip=&ttl=&hold=0|1&delayMs=  GET /release?name=  GET /stats  GET /reset
// DNSD_BIND (optional) is the address for both ports; unset means all addresses (the Linux run).
// On Windows the SharedAccess service holds UDP 0.0.0.0:53, so the native run binds a loopback address.
// Every log line is also written to stdout with a UTC clock time, for ordering only.
using System.Collections.Concurrent;
using System.Net;
using System.Net.Sockets;

var records = new ConcurrentDictionary<string, Rec>(StringComparer.OrdinalIgnoreCase);
var held = new ConcurrentDictionary<string, ConcurrentQueue<Func<Task>>>(StringComparer.OrdinalIgnoreCase);
var stats = new ConcurrentDictionary<string, Counter>(StringComparer.OrdinalIgnoreCase);
var log = new ConcurrentQueue<string>();
long seq = 0;
void Log(string s) { log.Enqueue(s); Console.WriteLine($"{DateTime.UtcNow:HH:mm:ss.fff} {s}"); }

string? bind = Environment.GetEnvironmentVariable("DNSD_BIND");
IPAddress bindIp = string.IsNullOrEmpty(bind) ? IPAddress.Any : IPAddress.Parse(bind);
var udp = new UdpClient(new IPEndPoint(bindIp, 53));
if (OperatingSystem.IsWindows())
{
    // On Windows an ICMP port-unreachable for an earlier send (a late answer to a client socket that has
    // closed) fails the next receive with WSAECONNRESET; the first native run lost its receive loop that way.
    // SIO_UDP_CONNRESET = 0x9800000C; an input of 0 (FALSE) turns that reporting off.
    udp.Client.IOControl(unchecked((int)0x9800000C), new byte[] { 0, 0, 0, 0 }, null);
}
Console.WriteLine($"dnsd: listening on udp {bindIp}:53, control on tcp {bindIp}:8053");

_ = Task.Run(async () =>
{
    while (true)
    {
        UdpReceiveResult r;
        try { r = await udp.ReceiveAsync(); }
        catch (SocketException e) { Log($"udp receive failed ({e.SocketErrorCode}); still listening"); continue; }
        _ = Task.Run(() => HandleAsync(r));
    }
});

async Task HandleAsync(UdpReceiveResult r)
{
    byte[] q = r.Buffer;
    if (q.Length < 12) return;
    // Parse the question (QNAME labels, QTYPE, QCLASS).
    int pos = 12;
    var labels = new List<string>();
    while (pos < q.Length && q[pos] != 0)
    {
        int len = q[pos];
        labels.Add(System.Text.Encoding.ASCII.GetString(q, pos + 1, len));
        pos += len + 1;
    }
    pos++; // zero byte
    if (pos + 4 > q.Length) return;
    int qtype = (q[pos] << 8) | q[pos + 1];
    int questionEnd = pos + 4;
    string name = string.Join('.', labels);
    string type = qtype switch { 1 => "A", 28 => "AAAA", _ => qtype.ToString() };
    int id = (q[0] << 8) | q[1];
    long n = Interlocked.Increment(ref seq);
    Counter c = stats.GetOrAdd(name, _ => new Counter());
    c.Received(type);
    Log($"#{n} recv {name} {type} id={id:x4} from {r.RemoteEndPoint}");

    records.TryGetValue(name, out Rec? rec);
    async Task Answer()
    {
        byte[] resp = Build(q, questionEnd, qtype, rec);
        await udp.SendAsync(resp, resp.Length, r.RemoteEndPoint);
        c.Answered();
        Log($"#{n} answer {name} {type} -> {(rec is null ? "NXDOMAIN" : qtype == 1 ? rec.Ip : "no data")}");
    }

    if (rec is not null && rec.Hold)
    {
        held.GetOrAdd(name, _ => new ConcurrentQueue<Func<Task>>()).Enqueue(Answer);
        Log($"#{n} held {name} {type}");
        return;
    }
    if (rec is not null && rec.DelayMs > 0) await Task.Delay(rec.DelayMs);
    await Answer();
}

static byte[] Build(byte[] q, int questionEnd, int qtype, Rec? rec)
{
    var resp = new List<byte>();
    resp.AddRange(q[..2]);                      // ID
    bool nx = rec is null;
    resp.Add((byte)(0x84 | (q[2] & 0x01)));    // QR=1, AA=1, keep RD
    resp.Add((byte)(0x80 | (nx ? 3 : 0)));     // RA=1, RCODE
    bool hasAnswer = !nx && qtype == 1;
    resp.AddRange(new byte[] { 0, 1, 0, (byte)(hasAnswer ? 1 : 0), 0, 0, 0, 0 });
    resp.AddRange(q[12..questionEnd]);          // question
    if (hasAnswer)
    {
        resp.AddRange(new byte[] { 0xC0, 0x0C, 0, 1, 0, 1 });
        int ttl = rec!.Ttl;
        resp.AddRange(new byte[] { (byte)(ttl >> 24), (byte)(ttl >> 16), (byte)(ttl >> 8), (byte)ttl, 0, 4 });
        resp.AddRange(IPAddress.Parse(rec.Ip).GetAddressBytes());
    }
    return resp.ToArray();
}

var builder = WebApplication.CreateSlimBuilder(args);
builder.WebHost.UseUrls($"http://{(string.IsNullOrEmpty(bind) ? "0.0.0.0" : bind)}:8053");
builder.Logging.ClearProviders();
var app = builder.Build();
app.MapGet("/set", (string name, string ip, int? ttl, int? hold, int? delayMs) =>
{
    records[name] = new Rec(ip, ttl ?? 1, hold == 1, delayMs ?? 0);
    Log($"set {name} -> {ip} ttl={ttl ?? 1} hold={hold == 1} delayMs={delayMs ?? 0}");
    return Results.Text($"ok {name} -> {ip}\n");
});
app.MapGet("/release", async (string name) =>
{
    // Stop holding new queries for the name, then answer the held ones.
    if (records.TryGetValue(name, out Rec? rec)) records[name] = rec with { Hold = false };
    int count = 0;
    if (held.TryGetValue(name, out var queue))
        while (queue.TryDequeue(out var answer)) { await answer(); count++; }
    Log($"release {name}: answered {count} held queries");
    return Results.Text($"released {count}\n");
});
app.MapGet("/stats", () => Results.Text(string.Join("\n", stats.OrderBy(kv => kv.Key).Select(kv => $"{kv.Key} {kv.Value}")) + "\n"));
app.MapGet("/log", () => Results.Text(string.Join("\n", log) + "\n"));
app.MapGet("/reset", () => { stats.Clear(); log.Clear(); held.Clear(); Console.WriteLine($"{DateTime.UtcNow:HH:mm:ss.fff} reset"); return Results.Text("reset\n"); });
app.Run();

record Rec(string Ip, int Ttl, bool Hold, int DelayMs);

class Counter
{
    int a, aaaa, other, answered;
    public void Received(string type)
    {
        if (type == "A") Interlocked.Increment(ref a);
        else if (type == "AAAA") Interlocked.Increment(ref aaaa);
        else Interlocked.Increment(ref other);
    }
    public void Answered() => Interlocked.Increment(ref answered);
    public override string ToString() => $"A={a} AAAA={aaaa} other={other} answered={answered} pending={a + aaaa + other - answered}";
}
