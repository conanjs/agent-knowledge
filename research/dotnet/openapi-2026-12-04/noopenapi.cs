#:sdk Microsoft.NET.Sdk.Web
#:property PublishAot=false
// T-110 lab: does the shared framework alone provide AddOpenApi / MapOpenApi? (Expected: no, they come from the
// Microsoft.AspNetCore.OpenApi package.) This file is meant to fail to build.
var builder = WebApplication.CreateBuilder(args);
builder.Services.AddOpenApi();
var app = builder.Build();
app.MapOpenApi();
app.Run();
