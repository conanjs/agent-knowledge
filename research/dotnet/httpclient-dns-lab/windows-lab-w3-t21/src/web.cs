#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// Lab HTTP server: answers with its own name (SERVER_NAME) and the client's port, and counts the
// TCP connections it accepted and the /who requests it served on port 80.
// Port 80: GET /who.  Port 8080 (control, not counted): GET /stats  GET /reset
using Microsoft.AspNetCore.Connections;

string me = Environment.GetEnvironmentVariable("SERVER_NAME") ?? "web";
int conns = 0, reqs = 0;

var builder = WebApplication.CreateSlimBuilder(args);
builder.Logging.ClearProviders();
builder.WebHost.ConfigureKestrel(k =>
{
    k.ListenAnyIP(80, lo => lo.Use(next => async (ConnectionContext ctx) =>
    {
        Interlocked.Increment(ref conns);
        await next(ctx);
    }));
    k.ListenAnyIP(8080);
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
