// T-203, 2026-12-04. The T-200 OapiLab Program.cs (../../t200-dl/OapiLab/Program.cs: the SDK 10.0.401 webapi template
// with the 13 endpoints of ../../apiexplorer.cs), plus probes that read ApiExplorer and routing at each startup point:
// a startup filter (before and after the rest of the pipeline is built), a hosted lifecycle service (StartingAsync,
// StartAsync, StartedAsync), and Program.cs itself before and after StartAsync. Run by ../run-t203.ps1.
// Each probe line goes to stdout and, when T203N_PROBE_LOG is set, is appended to that file (for build-time runs).
// T203N_PROBES: comma-separated probe ids to run (afterbuild, beforestart, starting, start, filterbefore, filterafter,
// started, afterstart); unset = all. A probe that is off reads nothing. T203N_READ=routes makes the probes other than
// "afterstart" read only routing (EndpointDataSource), not ApiExplorer.
using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApiExplorer;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();
builder.Services.AddTransient<IStartupFilter, ProbeStartupFilter>();
builder.Services.AddHostedService<ProbeHostedService>();

var app = builder.Build();
Probe.Log(app.Services, "afterbuild", "Program.cs, after builder.Build(), before the Map calls");

// Configure the HTTP request pipeline.
if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseHttpsRedirection();

// From ../../apiexplorer.cs:
var todo = new Todo(1, "write docs", null);

app.MapGet("/anon", () => new { Id = 1, Name = "a" });
app.MapGet("/poco", () => todo);
app.MapGet("/poco-async", async () => { await Task.Yield(); return todo; });
app.MapGet("/text", () => "hello");
app.MapGet("/typed", () => TypedResults.Ok(todo));
app.MapGet("/union/{id:int}", Results<Ok<Todo>, NotFound> (int id) =>
    id == 1 ? TypedResults.Ok(todo) : TypedResults.NotFound());
app.MapGet("/iresult", IResult () => Results.Ok(todo));
app.MapGet("/iresult-produces", IResult () => Results.Ok(todo))
   .Produces<Todo>(StatusCodes.Status200OK)
   .Produces(StatusCodes.Status404NotFound)
   .ProducesProblem(StatusCodes.Status500InternalServerError);
app.MapPost("/todos", Created<Todo> (CreateTodo body) => TypedResults.Created($"/todos/{body.Title}", todo))
   .WithName("CreateTodo").WithSummary("Create a todo").WithDescription("Adds one item.").WithTags("todos");
app.MapGet("/search", (string q, int? page, [FromHeader(Name = "X-Trace")] string? trace) => todo);
app.MapGet("/internal", () => "internal").WithGroupName("internal");
app.MapGet("/excluded", () => "hidden").ExcludeFromDescription();
app.MapMethods("/query", ["QUERY"], () => "q");

Probe.Log(app.Services, "beforestart", "Program.cs, after the Map calls, before StartAsync");
Probe.Write($"T203N_PROBES={Environment.GetEnvironmentVariable("T203N_PROBES") ?? "(unset: all)"} T203N_READ={Environment.GetEnvironmentVariable("T203N_READ") ?? "(unset)"}");
Probe.Write("hosted services in start order: " + string.Join(", ",
    app.Services.GetServices<IHostedService>().Select(s => s.GetType().Name)));

await app.StartAsync();
Probe.Log(app.Services, "afterstart", "Program.cs, after StartAsync");
await app.WaitForShutdownAsync();

static class Probe
{
    static readonly string? Enabled = Environment.GetEnvironmentVariable("T203N_PROBES");
    static readonly bool RoutesOnly = Environment.GetEnvironmentVariable("T203N_READ") == "routes";

    public static void Log(IServiceProvider sp, string id, string where)
    {
        if (!string.IsNullOrEmpty(Enabled) && !Enabled.Split(',').Contains(id)) return;
        var routes = sp.GetRequiredService<EndpointDataSource>().Endpoints.OfType<RouteEndpoint>().Count();
        if (RoutesOnly && id != "afterstart") { Write($"{id} | {where}: {routes} routing endpoints (ApiExplorer not read)"); return; }
        var groups = sp.GetRequiredService<IApiDescriptionGroupCollectionProvider>().ApiDescriptionGroups;
        var descriptions = groups.Items.SelectMany(g => g.Items).Count();
        Write($"{id} | {where}: ApiDescriptionGroups version {groups.Version}, {descriptions} ApiDescriptions, {routes} routing endpoints");
    }

    public static void Write(string line)
    {
        line = $"PROBE [{Environment.ProcessId} {System.Reflection.Assembly.GetEntryAssembly()?.GetName().Name}] {line}";
        Console.WriteLine(line);
        var file = Environment.GetEnvironmentVariable("T203N_PROBE_LOG");
        if (!string.IsNullOrEmpty(file)) File.AppendAllText(file, line + Environment.NewLine);
    }
}

class ProbeStartupFilter(IServiceProvider sp) : IStartupFilter
{
    public Action<IApplicationBuilder> Configure(Action<IApplicationBuilder> next) => app =>
    {
        Probe.Log(sp, "filterbefore", "startup filter, before next(app)");
        next(app);
        Probe.Log(sp, "filterafter", "startup filter, after next(app)");
    };
}

class ProbeHostedService(IServiceProvider sp) : IHostedLifecycleService
{
    public Task StartingAsync(CancellationToken ct) { Probe.Log(sp, "starting", "hosted service StartingAsync"); return Task.CompletedTask; }
    public Task StartAsync(CancellationToken ct) { Probe.Log(sp, "start", "hosted service StartAsync"); return Task.CompletedTask; }
    public Task StartedAsync(CancellationToken ct) { Probe.Log(sp, "started", "hosted service StartedAsync"); return Task.CompletedTask; }
    public Task StoppingAsync(CancellationToken ct) => Task.CompletedTask;
    public Task StopAsync(CancellationToken ct) => Task.CompletedTask;
    public Task StoppedAsync(CancellationToken ct) => Task.CompletedTask;
}

record Todo(int Id, string Title, string? Note);

class CreateTodo
{
    [Required, MaxLength(40)] public string Title { get; set; } = "";
    [Range(1, 5), Description("1 = low")] public int Priority { get; set; }
    public string? Note { get; set; }
}
