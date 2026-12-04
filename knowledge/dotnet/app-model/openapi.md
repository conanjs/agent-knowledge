---
schema: knowledge-doc/v1
type: how-to
topic: dotnet/app-model
status: draft
applies-to: ["ASP.NET Core 10 (SDK 10.0.401, Microsoft.AspNetCore.App 10.0.12) with Microsoft.AspNetCore.OpenApi 10.x and Microsoft.Extensions.ApiDescription.Server 10.x", "lab: Windows 11 x64 native, ApiExplorer metadata only (the OpenAPI packages were not cached)", "T-200 re-run: Windows 11 x64 native, Microsoft.AspNetCore.OpenApi 10.0.12, Microsoft.OpenApi 2.12.0 and Microsoft.Extensions.ApiDescription.Server 10.0.12 from nuget.org (the Verify rows on the document version and the Production 404)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [dotnet/app-model/openapi-deep-dive.md]
tags: [dotnet, aspnetcore, openapi, minimal-api, typedresults, transformers, build-time-generation, swagger, scalar]
ranked-sources: true
---

# Generate an OpenAPI document for an ASP.NET Core 10 API

## Summary
**TL;DR:** Reference `Microsoft.AspNetCore.OpenApi`, call `builder.Services.AddOpenApi()` and, in development, `app.MapOpenApi()`; the document is served at `/openapi/v1.json` as OpenAPI 3.1 on .NET 10 ✅[^generate]. OpenAPI is a standard, language-neutral description of an HTTP (Hypertext Transfer Protocol) API (application programming interface) ✅[^overview]. The document only knows what endpoint metadata says, so return `TypedResults` or `Results<Ok<T>, NotFound>` rather than `IResult`: in the lab an `IResult` handler's 200 response had no body type ✅[^lab]. Add `Microsoft.Extensions.ApiDescription.Server` to also write the document as a file during `dotnet build` ✅[^generate].
**Use this when:** you add OpenAPI to a minimal-API or controller app on .NET 10, replace Swashbuckle's generator, want the document committed or linted in CI (continuous integration), or need to edit it with a transformer.
**Not this doc:** why each handler shape produces what it does, transformer order, schema reuse and the .NET 11 changes → `dotnet/app-model/openapi-deep-dive.md`; minimal-API results and routing → `dotnet/app-model/aspnet-core-pipeline.md`.

## Goal & prerequisites
**End state:** `GET /openapi/v1.json` returns a document in which every operation lists its real status codes and body types, and (optionally) `dotnet build` writes the same document to a file.

**Analogy:** the document is a shop's printed menu, copied from the labels on each kitchen station; label the stations (typed results), and the menu writes itself.

**Needs:**
- .NET 10 SDK and an ASP.NET Core project (`Microsoft.NET.Sdk.Web`). The SDK 10.0.401 `webapi` template already references `Microsoft.AspNetCore.OpenApi` 10.0.12 and calls `AddOpenApi` and `MapOpenApi` ✅[^lab].
- Access to a NuGet feed: the package is not part of the `Microsoft.AspNetCore.App` shared framework. Without it, `AddOpenApi` fails to compile with `CS1061`, and an offline restore of the template fails with `NU1100` ✅[^lab].

## Steps
1. **Add the package** (skip for a new `dotnet new webapi` project) ✅[^generate].
   ```sh
   dotnet add package Microsoft.AspNetCore.OpenApi
   ```
2. **Register and map the document** ✅[^overview].
   ```csharp
   builder.Services.AddOpenApi();               // document "v1"
   var app = builder.Build();
   if (app.Environment.IsDevelopment())
       app.MapOpenApi();                        // GET /openapi/v1.json
   ```
   The endpoint has no authorization by default, which is why the template maps it in development only; outside development add `.RequireAuthorization(...)` ✅[^generate] ✅[^overview].
3. **Make responses visible in the metadata.** Use typed results; the lab's ApiExplorer output for each form ✅[^lab].
   ```csharp
   app.MapGet("/todos/{id:int}", Results<Ok<Todo>, NotFound> (int id) =>
       id == 1 ? TypedResults.Ok(todo) : TypedResults.NotFound());   // 200 Todo, 404
   app.MapGet("/legacy", IResult () => Results.Ok(todo))
      .Produces<Todo>(StatusCodes.Status200OK)                       // without these: 200, no type
      .Produces(StatusCodes.Status404NotFound);
   ```
   `Produces…` only describes; it does not change what the handler returns ✅[^metadata].
4. **Name and group operations** ✅[^metadata].
   ```csharp
   app.MapPost("/todos", Created<Todo> (CreateTodo body) => …)
      .WithName("CreateTodo")          // operationId
      .WithSummary("Create a todo").WithTags("todos");
   app.MapGet("/health", () => "ok").ExcludeFromDescription();
   ```
5. **Describe the schema with attributes.** `[Required]`, `[Range]`, `[MaxLength]`, `[RegularExpression]`, `[Description]` and nullable annotations become schema keywords ✅[^metadata]. In minimal APIs they do not validate by themselves ✅[^metadata].
6. **Choose the spec version** if a consumer cannot read 3.1 ✅[^generate].
   ```csharp
   builder.Services.AddOpenApi(o => o.OpenApiVersion = Microsoft.OpenApi.OpenApiSpecVersion.OpenApi3_0);
   ```
7. **Edit the document with a transformer** when metadata is not enough ✅[^customize].
   ```csharp
   builder.Services.AddOpenApi(o => o.AddDocumentTransformer((doc, ctx, ct) =>
   {
       doc.Info = new() { Title = "Todo API", Version = "v1" };
       return Task.CompletedTask;
   }));
   ```
8. **Optional: several documents.** Call `AddOpenApi("public")` and `AddOpenApi("internal")`, and put endpoints in one with `.WithGroupName("internal")`; endpoints without a group name go into every document ✅[^generate].
9. **Optional: generate at build time** ✅[^generate] ✅[^overview].
   ```sh
   dotnet add package Microsoft.Extensions.ApiDescription.Server
   ```
   ```xml
   <PropertyGroup>
     <OpenApiGenerateDocumentsOnBuild>true</OpenApiGenerateDocumentsOnBuild>
     <OpenApiDocumentsDirectory>.</OpenApiDocumentsDirectory>   <!-- relative to the project file -->
     <OpenApiGenerateDocumentsOptions>--file-name openapi</OpenApiGenerateDocumentsOptions>
   </PropertyGroup>
   ```
   Generation runs the app's entry point with a mock server; skip code that must not run then ✅[^generate].
   ```csharp
   if (Assembly.GetEntryAssembly()?.GetName().Name != "GetDocument.Insider")
       builder.Services.AddDbContext<AppDb>(…);
   ```
10. **Optional: a UI for local testing.** The package has none; add `Swashbuckle.AspNetCore.SwaggerUi` with `app.UseSwaggerUI(o => o.SwaggerEndpoint("/openapi/v1.json", "v1"))`, or `Scalar.AspNetCore` with `app.MapScalarApiReference()`, in development only ✅[^using].

## Verify
| Check | Expected |
|---|---|
| `curl http://localhost:<port>/openapi/v1.json` in development | A JSON document whose `openapi` field starts with `3.1` on .NET 10 ✅[^generate]; in the T-200 re-run (the template's `Program.cs`, `Microsoft.AspNetCore.OpenApi` 10.0.12 with `Microsoft.OpenApi` 2.12.0) `GET /openapi/v1.json` returned 200 with `"openapi": "3.1.1"` ✅[^rerun] (`t200-dl/out/03-runtime.txt:4, 6`; `t200-dl/out/03-dev-openapi-v1.json:2`). (Settled on 2026-12-04 by the T-200 re-run: this was marked unverified, "not run: the package was not cached; the exact patch value was not seen".) |
| The same request with `ASPNETCORE_ENVIRONMENT=Production` | 404, because `MapOpenApi` sits inside `IsDevelopment()`: in the T-200 re-run the same build answered `/typed` with 200 and `/openapi/v1.json` with 404 and an empty body, and logged that the request reached the end of the middleware pipeline without being handled, while in Development it ran the `/openapi/{documentName}.json` endpoint ✅[^rerun] (`t200-dl/out/03-runtime.txt:70–72`; `t200-dl/out/04-app-production.stdout.txt:40`; `t200-dl/out/03-app-development.stdout.txt:38`). (Settled on 2026-12-04 by the T-200 re-run: this was marked "(analysis, ours)" and unverified.) |
| Each typed endpoint | Lists every status in its `Results<…>`, with the body type for the ones that have one; in the lab ApiExplorer gave 200 `Todo` and 404 for `Results<Ok<Todo>, NotFound>` ✅[^lab] |
| `.ExcludeFromDescription()` endpoint | Absent; in the lab it had no `ApiDescription` while still being routed ✅[^lab] |
| `dotnet build -tlp:v=d` with step 9 | The GetDocument messages appear, and the file is written to `OpenApiDocumentsDirectory` ✅[^generate] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `CS1061: 'IServiceCollection' does not contain a definition for 'AddOpenApi'` | The package is not referenced; the shared framework does not contain it ✅[^lab] | Step 1 |
| `NU1100: Unable to resolve 'Microsoft.AspNetCore.OpenApi'` | No feed reachable (offline restore) ✅[^lab] | Restore with a feed, or from a local folder holding the package |
| A response has no schema | Handler returns `IResult`; ApiExplorer gets a 200 with no type ✅[^lab] | Return `TypedResults`/`Results<…>`, or add `Produces<T>` ✅[^metadata] |
| An endpoint appears in every document | It has no group name, and the default `ShouldInclude` keeps those everywhere ✅[^generate] | `.WithGroupName(...)`, or replace `ShouldInclude` ✅[^generate] |
| A `MapMethods(..., ["QUERY"])` endpoint is missing | .NET 10 leaves methods unknown to the OpenAPI spec out ✅[^generate]; ApiExplorer still lists it ✅[^lab] | .NET 11 describes it ✅[^generate] |
| Build-time generation fails on a connection string or secret | Startup code runs during the build ✅[^generate] | Guard it with the `GetDocument.Insider` check (step 9) |
| No GetDocument output during `dotnet build` | The Terminal Logger hides it ✅[^generate] | `dotnet build -tlp:v=d` or `--tl:off` ✅[^generate] |
| `/openapi/v1.json`, or the file written at build time, has 0 paths, with no error or build warning, while the endpoints themselves answer | Startup code read ApiExplorer (`IApiDescriptionGroupCollectionProvider.ApiDescriptionGroups`) before the app's pipeline was built: right after `builder.Build()`, after the `Map…` calls but before `StartAsync`, in a hosted service's `StartingAsync` or `StartAsync`, or in a startup filter before `next(app)`. In the T-203 re-run each of these reads left the provider at 0 descriptions for the rest of the run, and the document had 0 paths instead of 10 ✅[^t203] (`t203-rerun/out/05-variants.txt:8–41`; with no early read, lines 2–6, 10 paths); build-time generation, which runs the same startup code, wrote a file with 0 paths, and the build reported `0 Warning(s)` and `0 Error(s)` ✅[^t203] (`t203-rerun/out/06-buildtime.txt:2–14`, `t203-rerun/out/06-build-all.txt:94–95`). Why the provider stays empty was not checked in the source | Read ApiExplorer only once the pipeline is built: in a startup filter after `next(app)`, in `IHostedLifecycleService.StartedAsync`, or after `StartAsync`; in the re-run those reads saw 12 descriptions and the document kept its 10 paths ✅[^t203] (`t203-rerun/out/05-variants.txt:1–6`, `:43–56`). Reading only routing (`EndpointDataSource`) early did no harm ✅[^t203] (`t203-rerun/out/05-variants.txt:57–68`) |
| `[Range]` shown in the schema but bad input is accepted | In minimal APIs the attributes only describe ✅[^metadata] | Validate in a filter or the handler ✅[^metadata] |

## Rollback
Remove `MapOpenApi`, `AddOpenApi` and the package reference; for build-time generation, remove `Microsoft.Extensions.ApiDescription.Server` and the `OpenApi…` properties, and delete the generated file (analysis, ours).

## Takeaways
- Return `TypedResults` or `Results<…>` from minimal-API handlers so the OpenAPI document lists real responses. [rule-candidate]
- Map the OpenAPI endpoint and any UI in development only, or protect it with authorization. [rule-candidate]
- Guard startup side effects with the `GetDocument.Insider` check when generating at build time.
- Treat `Produces…` and validation attributes as descriptions, not checks.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/dotnet/openapi-2026-12-04/` ([README](../../../research/dotnet/openapi-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime and `Microsoft.AspNetCore.App` 10.0.12, offline: ApiExplorer output per handler shape (`out-apiexplorer.txt`), `CS1061` without the package (`out-noopenapi.txt`), the `webapi` template and its `NU1100` offline restore (`out-template-webapi.txt`). The generated JSON, transformers and build-time generation were not run (no cached package); the T-200 re-run below later generated the JSON, at run time and at build time. [^lab]
- `research/dotnet/openapi-2026-12-04/t200-dl/` ([README](../../../research/dotnet/openapi-2026-12-04/t200-dl/README.md)) — T-200 re-run of 2026-12-04 on the same machine and SDK (`dotnet --info` identical to the lab's), with `Microsoft.AspNetCore.OpenApi` 10.0.12, `Microsoft.OpenApi` 2.12.0 and `Microsoft.Extensions.ApiDescription.Server` 10.0.12 downloaded from nuget.org: the `webapi` template's `Program.cs` with the lab's endpoints, `GET /openapi/v1.json` in Development and in Production (`out/03-runtime.txt`, `out/03-dev-openapi-v1.json`, the app logs), and build-time generation (`out/05-buildtime.txt`); `run-t200.ps1`. Backs: Verify rows 1–2. [^rerun]
- `research/dotnet/openapi-2026-12-04/t203-rerun/` ([README](../../../research/dotnet/openapi-2026-12-04/t203-rerun/README.md)) — T-203 re-run of 2026-12-04 on the same machine and SDK (`dotnet --info` identical to the lab's), offline with the T-200 re-run's packages (`Microsoft.AspNetCore.OpenApi` 10.0.12, `Microsoft.Extensions.ApiDescription.Server` 10.0.12): the T-200 `Program.cs` plus probes that read ApiExplorer and routing at eight startup points, one Development run per probe point with `GET /openapi/v1.json` (`out/05-variants.txt`), and `dotnet build` with build-time generation (`out/06-buildtime.txt`, `out/06-build-all.txt`); `run-t203.ps1`, `compare-paths.mjs`. Backs: Troubleshooting, the 0-paths row (added on 2026-12-04, T-206). [^t203]
- `dotnet/app-model/openapi-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [Overview of OpenAPI support in ASP.NET Core API apps](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview?view=aspnetcore-10.0) — Microsoft, 2026-08-28. Rank 1. Backs: Summary, Steps 2 and 9. [^overview]
- [Generate OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/aspnetcore-openapi?view=aspnetcore-10.0) — Microsoft, 2026-11-24. Rank 1. Backs: Summary, Steps 1, 2, 6, 8, 9, Verify, Troubleshooting. [^generate]
- [Customize OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/customize-openapi?view=aspnetcore-10.0) — Microsoft, 2026-11-23. Rank 1. Backs: Step 7. [^customize]
- [Include OpenAPI metadata in an ASP.NET Core app](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/include-metadata?view=aspnetcore-10.0) — Microsoft, 2026-10-22. Rank 1. Backs: Steps 3–5, Troubleshooting. [^metadata]
- [Use the generated OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/using-openapi-documents?view=aspnetcore-10.0) — Microsoft, 2026-11-24. Rank 1. Backs: Step 10. [^using]

## Related
- `dotnet/app-model/openapi-deep-dive.md` — the full mechanism, measured handler shapes and what was not run.
- `dotnet/app-model/aspnet-core-pipeline.md` — minimal-API results and endpoint metadata.
- `dotnet/app-model/authentication-and-authorization.md` — `RequireAuthorization` on the document endpoint.
