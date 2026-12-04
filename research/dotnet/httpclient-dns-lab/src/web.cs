#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// Lab HTTP server: answers with its own name (SERVER_NAME) and the client's port, and counts the
// TCP connections it accepted and the /who requests it served on port 80.
// Port 80: GET /who.  Port 8080 (control, not counted): GET /stats  GET /reset
// BIND_IP (optional) is the address for both ports; unset means all addresses (the Linux run).
using System.Net;
using Microsoft.AspNetCore.Connections;

string me = Environment.GetEnvironmentVariable("SERVER_NAME") ?? "web";
string? bind = Environment.GetEnvironmentVariable("BIND_IP");
int conns = 0, reqs = 0;

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(k =>
{
    Action<Microsoft.AspNetCore.Server.Kestrel.Core.ListenOptions> counted = lo => lo.Use(next => async (ConnectionContext ctx) =>
    {
        Interlocked.Increment(ref conns);
        await next(ctx);
    });
    if (string.IsNullOrEmpty(bind)) { k.ListenAnyIP(80, counted); k.ListenAnyIP(8080); }
    else { k.Listen(IPAddress.Parse(bind), 80, counted); k.Listen(IPAddress.Parse(bind), 8080); }
});
var app = builder.Build();
app.MapGet("/who", (HttpContext ctx) =>
{
    Interlocked.Increment(ref reqs);
    return Results.Text($"server={me} clientPort={ctx.Connection.RemotePort}\n");
});
app.MapGet("/stats", () => Results.Text($"server={me} connections={conns} requests={reqs}\n"));
app.MapGet("/reset", () => { conns = 0; reqs = 0; return Results.Text("reset\n"); });
app.Run();
