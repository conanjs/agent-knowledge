// T-200 L8-dl, 2026-12-04. The SDK 10.0.401 webapi template's Program.cs (its first 15 lines are in
// ../../out-template-webapi.txt), with the template's weatherforecast sample replaced by the 13 endpoints of
// ../../apiexplorer.cs (same routes and handlers). Run by ../run-t200.ps1.
using System.ComponentModel;
using System.ComponentModel.DataAnnotations;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Mvc;

var builder = WebApplication.CreateBuilder(args);

// Add services to the container.
// Learn more about configuring OpenAPI at https://aka.ms/aspnet/openapi
builder.Services.AddOpenApi();

var app = builder.Build();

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

app.Run();

record Todo(int Id, string Title, string? Note);

class CreateTodo
{
    [Required, MaxLength(40)] public string Title { get; set; } = "";
    [Range(1, 5), Description("1 = low")] public int Priority { get; set; }
    public string? Note { get; set; }
}
