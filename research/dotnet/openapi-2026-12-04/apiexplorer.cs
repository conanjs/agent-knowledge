#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// T-110 lab, 2026-12-04. Prints the endpoint metadata that Microsoft.AspNetCore.OpenApi reads through ApiExplorer
// (IApiDescriptionGroupCollectionProvider), using only the Microsoft.AspNetCore.App shared framework.
// The OpenAPI document itself needs the Microsoft.AspNetCore.OpenApi package, which was not in the local NuGet cache.
using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.ApiExplorer;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddEndpointsApiExplorer();
var app = builder.Build();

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

// Endpoints reach the DI EndpointDataSource when the pipeline is built, so start Kestrel on a loopback port first.
// With NOSTART=1 the provider is read before StartAsync, to show that it is empty then.
var start = Environment.GetEnvironmentVariable("NOSTART") != "1";
Console.WriteLine($"started before reading ApiExplorer: {start}");
app.Urls.Add("http://127.0.0.1:0");
if (start) await app.StartAsync();
var provider = app.Services.GetRequiredService<IApiDescriptionGroupCollectionProvider>();
Console.WriteLine($"runtime {Environment.Version}; ApiDescriptionGroups version {provider.ApiDescriptionGroups.Version}");
foreach (var group in provider.ApiDescriptionGroups.Items)
{
    foreach (var d in group.Items.OrderBy(d => d.RelativePath).ThenBy(d => d.HttpMethod))
    {
        var meta = d.ActionDescriptor.EndpointMetadata;
        Console.WriteLine($"== {d.HttpMethod} /{d.RelativePath}  group={d.GroupName ?? "(null)"}");
        var name = meta.OfType<Microsoft.AspNetCore.Routing.IEndpointNameMetadata>().FirstOrDefault()?.EndpointName;
        var summary = meta.OfType<Microsoft.AspNetCore.Http.Metadata.IEndpointSummaryMetadata>().FirstOrDefault()?.Summary;
        var desc = meta.OfType<Microsoft.AspNetCore.Http.Metadata.IEndpointDescriptionMetadata>().FirstOrDefault()?.Description;
        var tags = string.Join(",", meta.OfType<Microsoft.AspNetCore.Http.Metadata.ITagsMetadata>().SelectMany(t => t.Tags));
        if (name is not null || summary is not null || desc is not null || tags.Length > 0)
            Console.WriteLine($"   name={name ?? "-"} summary={summary ?? "-"} description={desc ?? "-"} tags={(tags.Length > 0 ? tags : "-")}");
        foreach (var p in d.ParameterDescriptions)
            Console.WriteLine($"   param {p.Name}: source={p.Source.Id} type={p.Type?.Name ?? "-"} required={p.IsRequired}");
        foreach (var f in d.SupportedRequestFormats)
            Console.WriteLine($"   request-format {f.MediaType}");
        if (d.SupportedResponseTypes.Count == 0) Console.WriteLine("   responses: (none)");
        foreach (var r in d.SupportedResponseTypes.OrderBy(r => r.StatusCode))
        {
            var formats = string.Join(",", r.ApiResponseFormats.Select(f => f.MediaType));
            Console.WriteLine($"   response {r.StatusCode} type={TypeName(r.Type)} formats=[{formats}]");
        }
    }
}
var all = app.Services.GetRequiredService<EndpointDataSource>().Endpoints
    .OfType<RouteEndpoint>().Select(e => e.RoutePattern.RawText).OrderBy(s => s);
Console.WriteLine("routing endpoints: " + string.Join(" ", all));
if (start) await app.StopAsync();

static string TypeName(Type? t) => t is null ? "-" :
    t.IsGenericType ? $"{t.Name.Split('`')[0]}<{string.Join(",", t.GetGenericArguments().Select(TypeName))}>" :
    t.Name.StartsWith("<>f__AnonymousType") ? "(anonymous)" : t.Name;

record Todo(int Id, string Title, string? Note);

class CreateTodo
{
    [Required, MaxLength(40)] public string Title { get; set; } = "";
    [Range(1, 5), Description("1 = low")] public int Priority { get; set; }
    public string? Note { get; set; }
}
