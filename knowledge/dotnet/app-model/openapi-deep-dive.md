---
schema: deep-dive/v1
topic: dotnet/app-model
status: draft
applies-to: ["ASP.NET Core 10 (Microsoft.AspNetCore.App 10.0.12, SDK 10.0.401) with Microsoft.AspNetCore.OpenApi 10.x", "lab: Windows 11 x64 native, shared framework only (the OpenAPI packages were not in the local NuGet cache)", "T-200 re-run: Windows 11 x64 native, Microsoft.AspNetCore.OpenApi 10.0.12, Microsoft.OpenApi 2.12.0 and Microsoft.Extensions.ApiDescription.Server 10.0.12 from nuget.org (§3.2 IResult response, §5 OpenApiGenerateDocumentsOnBuild)", "T-203 re-run: the same machine, SDK and packages (§3.4 Timing)", "ASP.NET Core 11 differences from the docs only"]
last-updated: 2026-12-04
synthesized-into:
  - { path: dotnet/app-model/openapi.md, on: 2026-12-04 }
tags: [dotnet, aspnetcore, openapi, apiexplorer, minimal-api, typedresults, transformers, build-time-generation, swagger, scalar]
ranked-sources: true
---

# Built-in OpenAPI document generation in ASP.NET Core: deep dive

## Summary
**TL;DR:** OpenAPI is a language-neutral format that describes an HTTP (Hypertext Transfer Protocol) API (application programming interface) as one JSON (JavaScript Object Notation) or YAML document: its paths, operations, parameters and response bodies ✅[^overview]. Since .NET 9, ASP.NET Core builds that document itself with the `Microsoft.AspNetCore.OpenApi` package (`AddOpenApi` plus `MapOpenApi`) ✅[^generate]; the .NET 10 SDK's `webapi` template references that package at 10.0.12 and no Swagger package ✅[^lab]. The generator does not inspect your code: it reads the ApiExplorer descriptions that routing metadata produces ✅[^docsvc-src], so what the document says about a response is exactly what the handler's return type and its `Produces…` calls put into metadata. In the lab, a handler typed `IResult` produced a 200 response with type `Void` and no content type, while `TypedResults` and `Results<Ok<T>, NotFound>` produced typed `200` and `404` entries ✅[^lab].
**Use this when:** you add OpenAPI to a .NET 10 API, wonder why a response has no schema, want the document as a build artifact, need to change the document with transformers, or move from Swashbuckle.
**Depth:** the three layers (endpoint metadata, ApiExplorer, the document service); what each handler shape contributes, measured through ApiExplorer on .NET 10.0.12; document names, groups and `ShouldInclude`; transformer kinds and order; schema reuse; build-time generation and the `GetDocument.Insider` entry point; the .NET 10 to .NET 11 version change; UIs. The generated JSON itself was not produced here, because the packages were not cached (see §4.3); a later T-200 re-run with the packages produced it for the `IResult` response (§3.2) and build-time generation (§5).

## 1. Mental model

**Analogy:** the app is a restaurant kitchen, and the OpenAPI document is the printed menu. The kitchen never reads the menu. A clerk (ApiExplorer) walks past each station and copies the label stuck on it (endpoint metadata: "returns a `Todo`, or 404"). The printer (the OpenAPI document service) only formats what the clerk wrote down. A station with no label (`IResult`) still serves food, but the menu cannot say what.

| Term | Plain meaning | Example |
|---|---|---|
| Operation | One HTTP method on one path ✅[^overview] | `GET /todos/{id}` |
| Endpoint metadata | Objects attached to a route at startup that describe it | `ProducesResponseTypeMetadata(200, typeof(Todo))` |
| ApiExplorer | ASP.NET Core's catalog of operations; one `ApiDescription` per operation ✅[^overview] | `IApiDescriptionGroupCollectionProvider` |
| Document name | The key of one generated document; `v1` by default ✅[^generate] | `/openapi/v1.json` |
| Transformer | Your code that edits the document, an operation or a schema during generation ✅[^customize] | Set `document.Info.Title` |
| Build-time generation | MSBuild (Microsoft Build Engine) runs the app's entry point with a mock server during `dotnet build` and writes the JSON file ✅[^generate] | `obj/MyApi.json` |

**Artifact** (lab, .NET 10.0.12 ✅[^lab]): the same `Todo` returned three ways, as ApiExplorer describes it:
```text
== GET /typed            response 200 type=Todo formats=[application/json]
== GET /union/{id:int}   response 200 type=Todo formats=[application/json]
                         response 404 type=Void formats=[]
== GET /iresult          response 200 type=Void formats=[]
```

## 2. Concept architecture

```
 route handler + Map…() conventions          (your code)
        │  return type, TypedResults, Produces…, WithName, WithTags, WithGroupName
        ▼
 endpoint metadata on each RouteEndpoint      (routing; built when the pipeline is built)
        │
        ▼
 ApiExplorer: IApiDescriptionGroupCollectionProvider → ApiDescription per operation
        │  ShouldInclude(description) per document
        ▼
 OpenApiDocumentService (Microsoft.AspNetCore.OpenApi)
        │  schemas (System.Text.Json contract) → schema transformers
        │  operations → operation transformers
        │  document → document transformers → $ref reuse pass
        ▼
 MapOpenApi endpoint (/openapi/{documentName}.json|.yaml)   or   build-time file (obj/{Project}.json)
```

- `OpenApiDocumentService` takes an `IApiDescriptionGroupCollectionProvider` in its constructor and reads `ApiDescriptionGroups.Items`, filtered by `ShouldInclude` ✅[^docsvc-src].
- The package's features: OpenAPI 3.1 documents from .NET 10 and 3.2 from .NET 11, JSON Schema draft 2020-12, run-time generation behind an endpoint, transformers, several documents per app, schemas from `System.Text.Json`, and Native AOT (ahead-of-time compilation) compatibility ✅[^generate].
- Showing the document is a separate concern: the package has no UI (user interface); Swagger UI, ReDoc or Scalar are added with their own packages ✅[^using] ✅[^generate].

## 3. How it works

### 3.1 Registration and the endpoint
1. `builder.Services.AddOpenApi()` registers the generation services in DI (dependency injection) ✅[^overview]. Each call registers one document; the default name is `v1`, and `AddOpenApi("internal")` names it `internal` ✅[^generate].
2. `app.MapOpenApi()` maps `/openapi/{documentName}.json`; a route ending in `.yaml` or `.yml` serves YAML instead ✅[^generate].
3. The template maps it inside `if (app.Environment.IsDevelopment())`, to avoid exposing the document in production ✅[^overview] ✅[^lab].
4. The endpoint has no authorization by default; it is an ordinary route handler endpoint, so `.RequireAuthorization(...)` and `.CacheOutput()` apply to it ✅[^generate].
5. The document is rebuilt on every request to that endpoint, so transformers can use request-time state; cache it with output caching when that is not needed ✅[^generate].

### 3.2 From handler to ApiExplorer entry (measured)
The OpenAPI service is downstream of ApiExplorer ✅[^docsvc-src], so the lab printed what ApiExplorer holds for each handler shape, with only the shared framework (`AddEndpointsApiExplorer`) ✅[^lab].

| Handler | ApiExplorer responses on .NET 10.0.12 |
|---|---|
| `() => new { Id = 1, Name = "a" }` | 200, the anonymous type, `application/json` |
| `() => todo` (a record) and `async () => todo` | 200 `Todo`, `application/json` (the `Task` is unwrapped) |
| `() => "hello"` | 200 `String`, `text/plain` |
| `() => TypedResults.Ok(todo)` | 200 `Todo`, `application/json` (the body type, not `Ok<Todo>`) |
| `Results<Ok<Todo>, NotFound> (int id) => …` | 200 `Todo` `application/json`; 404 `Void`, no content type |
| `IResult () => Results.Ok(todo)` | 200 `Void`, no content type |
| the same plus `.Produces<Todo>(200).Produces(404).ProducesProblem(500)` | 200 `Todo` json; 404 `Void`; 500 `ProblemDetails` `application/problem+json` |
| `POST`, `Created<Todo> (CreateTodo body) => …` | body parameter, source `Body`, required, `application/json`; 201 `Todo` |
| `(string q, int? page, [FromHeader(Name = "X-Trace")] string? trace)` | `q` query, required; `page` query, not required; `X-Trace` header, not required |

All rows ✅[^lab]. This matches the documented rules: the status code defaults to 200, the body schema comes from the return type when it can be inferred, and JSON is the default content type ✅[^metadata]; `TypedResults` adds response metadata automatically, and each member of `Results<…>` that implements `IEndpointMetadataProvider` contributes one response ✅[^metadata]; `Produces` and `[ProducesResponseType]` only set metadata and do not change what the handler returns ✅[^metadata].

The generator writes the `Void` 200 of an `IResult` handler as a response with a description and no `content`, so no media type and no schema: `"200": { "description": "OK" }`. In the same document, `TypedResults.Ok(todo)` and the 200 of `Results<Ok<Todo>, NotFound>` get `content` with `application/json` and `$ref: #/components/schemas/Todo`, and the union's 404 is `{ "description": "Not Found" }` ✅[^rerun] (`t200-dl/out/03-dev-openapi-v1.json:142–153`; `t200-dl/out/03-runtime.txt:9–43`; `Microsoft.AspNetCore.OpenApi` 10.0.12). (Settled on 2026-12-04 by the T-200 re-run: this read "is our reading of the source, not run: `GetResponseAsync` builds a schema only when the response type is set", marked "(analysis, ours; the JSON was not generated, §4.3)" and unverified. The source reading itself was not re-checked.)

### 3.3 Metadata from `With…` calls (measured)
`WithName("CreateTodo")`, `WithSummary`, `WithDescription` and `WithTags("todos")` all arrived in the endpoint metadata that ApiExplorer exposes ✅[^lab]. The docs map them to the operation's `operationId`, `summary`, `description` and `tags` ✅[^metadata].

### 3.4 Which endpoints a document includes
- **Group names.** By default `ShouldInclude` keeps a description when its `GroupName` is null or equals the document name; an endpoint without a group name appears in every document ✅[^generate]. In the lab, `.WithGroupName("internal")` set `GroupName` to `internal` on that description and left it `null` on the others ✅[^lab].
- **Exclusion.** `.ExcludeFromDescription()` removes an endpoint from ApiExplorer ✅[^metadata]. In the lab `/excluded` was still a routing endpoint but had no `ApiDescription` ✅[^lab].
- **HTTP methods.** On .NET 10, methods the OpenAPI specification does not know (for example `QUERY`) are left out of the document ✅[^generate]; the service skips a description whose method it cannot map ✅[^docsvc-src]. The filter is in the OpenAPI package, not in ApiExplorer: in the lab, `MapMethods("/query", ["QUERY"], …)` did produce an `ApiDescription` with method `QUERY` ✅[^lab]. On .NET 11, `QUERY` and custom methods are described (a `query` field in 3.2, `x-oai-additionalOperations` in 3.0 and 3.1) ✅[^generate].
- **Timing.** Minimal-API endpoints reach ApiExplorer only once the app's pipeline is built. Read before `StartAsync`, the provider was empty and routing listed no endpoints; after `StartAsync`, all 13 routes and 12 descriptions were there ✅[^lab]. The `MapOpenApi` endpoint and build-time generation both run after the app is built ✅[^t203]: build-time generation ran `Program.cs` through `StartAsync`, hosted services and startup filters included, in the `GetDocument.Insider` process before it wrote the document (`t203-rerun/out/06-build-all.txt:78–90`). An early read still matters to them: in the T-203 re-run, one ApiExplorer read before the pipeline was built (right after `builder.Build()`, before `StartAsync`, in a hosted service's `StartingAsync` or `StartAsync`, or in a startup filter before `next(app)`) left the provider at 0 descriptions after `StartAsync`, and `GET /openapi/v1.json` then answered 200 with 0 paths instead of 10 ✅[^t203] (`t203-rerun/out/05-variants.txt:8–41`; with no early read, lines 2–6, it had 10); the build-time file had 0 paths the same way, with build exit 0 and no warning ✅[^t203] (`t203-rerun/out/06-buildtime.txt:2–14`, `t203-rerun/out/06-build-all.txt:94–95`). A read in a startup filter after `next(app)` or in `StartedAsync` saw 12 descriptions and left the document whole, and reading only routing (`EndpointDataSource`) early did no harm ✅[^t203] (`t203-rerun/out/05-variants.txt:43–68`). A hosted service added with `AddHostedService` started before the web server's `GenericWebHostService` ✅[^t203] (`t203-rerun/out/05-variants.txt:4`). Why the provider stays empty was not checked in the source; `ApiDescriptionGroups.Version` read 0 in every probe. Corrected on 2026-12-04 by the T-203 re-run: the sentence read "The `MapOpenApi` endpoint and build-time generation both run after the app is built, so this matters only for code that reads ApiExplorer itself", marked "(analysis, ours)" and unverified; code that reads ApiExplorer too early also empties the document.

### 3.5 Transformers
- **Kinds.** Document transformers see the whole document; operation transformers run once per operation (path plus method); schema transformers run once per schema ✅[^customize].
- **Registration.** Each kind can be added as a delegate, an instance, or a type activated from DI ✅[^customize]; `AddOpenApiOperationTransformer` attaches one to a single endpoint ✅[^customize].
- **Order.** Schema transformers run as schemas are registered, which happens before operation processing; operation transformers run as operations are added; document transformers run last, once everything is in place. Within a kind they run in the order added, and each document runs its own set ✅[^customize]. In the source, operation transformers run inside the path build and document transformers in a later `ApplyTransformersAsync` call ✅[^docsvc-src].
- **Context.** Contexts carry the document name, the `ApiDescription` (operations) or `JsonTypeInfo` (schemas), and the `IServiceProvider`; from .NET 10, `GetOrCreateSchemaAsync` and `context.Document` let a transformer create and register a schema ✅[^customize].

### 3.6 Schemas
- **Reuse.** After the transformers, a pass moves class, record and struct schemas used more than once into `components.schemas` and replaces them with `$ref`; primitives and standard collections stay inline; enums always become `$ref`; `CreateSchemaReferenceId` changes this ✅[^customize].
- **Nullability.** A nullable property gets a `type` array that includes `null` in 3.1, and `nullable: true` in 3.0 ✅[^metadata].
- **Validation attributes.** `[Required]` or `required` makes a property required; `[Range]` sets `minimum`/`maximum`; `[MinLength]`/`[MaxLength]` set `minLength`/`maxLength`; `[RegularExpression]` sets `pattern`; `[Description]` and `[DefaultValue]` set `description` and `default` ✅[^metadata]. In minimal APIs these attributes only describe; something else must validate ✅[^metadata].

### 3.7 Build-time generation
1. Add `Microsoft.Extensions.ApiDescription.Server`; it generates the documents during build ✅[^generate].
2. The overview says the file goes to `obj` by default; the generate page says the app's output directory, and its commands read `obj/{ProjectName}.json` ✅[^overview] ✅[^generate]. `OpenApiDocumentsDirectory` (relative to the project file) moves it ✅[^generate].
3. `OpenApiGenerateDocumentsOptions` passes `--file-name`, `--document-name` and `--openapi-version` ✅[^generate].
4. With several documents, a document not named `v1` is written as `{ProjectName}_{DocumentName}.json` ✅[^generate].
5. Generation runs the app's entry point against a mock server, so startup code runs; guard code that must not run (database registration, secrets) with `Assembly.GetEntryAssembly()?.GetName().Name != "GetDocument.Insider"` ✅[^generate].
6. The Terminal Logger hides the GetDocument messages; use `dotnet build -tlp:v=d` or `--tl:off` to see them ✅[^generate].
7. YAML is not produced at build time ✅[^generate].

### 3.8 Versions
| | .NET 10 | .NET 11 |
|---|---|---|
| Default `OpenApiVersion` | 3.1 ✅[^generate] | 3.2 ✅[^generate] |
| `QUERY` and custom methods | Excluded ✅[^generate] | Described ✅[^generate] |
| Build-time environment | Not selectable on the page | `OpenApiGenerationEnvironment` ✅[^generate] |
| Programmatic access | `IOpenApiDocumentProvider`, keyed by document name, new in .NET 10 ✅[^using] | Same |

## 4. Worked examples

### 4.1 A typed endpoint pair
```csharp
app.MapGet("/todos/{id:int}", Results<Ok<Todo>, NotFound> (int id) =>
    id == 1 ? TypedResults.Ok(todo) : TypedResults.NotFound());
```
ApiExplorer on .NET 10.0.12: parameter `id` from the path, required, `Int32`; responses 200 `Todo` `application/json` and 404 with no body ✅[^lab]. The compiler rejects a `return` of a type not listed in `Results<…>` ✅[^metadata], so the description cannot drift from the code.

### 4.2 The same endpoint written with `IResult`
`IResult () => Results.Ok(todo)` gave one 200 response with type `Void` ✅[^lab]; a client generator would see no body type. Adding `.Produces<Todo>(200).Produces(404)` restored both entries ✅[^lab], but nothing checks that the handler really returns them ✅[^metadata].

### 4.3 What was not run
The local NuGet cache (`%USERPROFILE%\.nuget\packages`) did not exist, and the lab downloads nothing. `dotnet restore` of the `webapi` template failed with `NU1100: Unable to resolve 'Microsoft.AspNetCore.OpenApi (>= 10.0.12)'`, and `AddOpenApi`/`MapOpenApi` do not compile with the shared framework alone (`CS1061`) ✅[^lab]. Not run, with what each needs:

| Check | Needs |
|---|---|
| The JSON for each handler shape, the `openapi: 3.1.x` field, schemas for nullable and validated properties | `Microsoft.AspNetCore.OpenApi` 10.0.12 (with `Microsoft.OpenApi` 2.x) |
| Transformer order observed in a real document | the same package |
| `OpenApiGenerateDocumentsOnBuild`, the output file name and folder, `GetDocument.Insider` | `Microsoft.Extensions.ApiDescription.Server` 10.0.x |
| The 3.2 default | `mcr.microsoft.com/dotnet/sdk:11.0` and the 11.0 package |

Run later: the T-200 re-run (`t200-dl/`, 2026-12-04) downloaded `Microsoft.AspNetCore.OpenApi` 10.0.12, `Microsoft.OpenApi` 2.12.0 and `Microsoft.Extensions.ApiDescription.Server` 10.0.12 and checked two rows of this table in part: the `openapi` field (`3.1.1`) and the JSON of the `IResult` handler and its typed contrasts (§3.2), and `OpenApiGenerateDocumentsOnBuild` unset, `true` and `false`, whose default output file was `obj/OapiLab.json` (§5) ✅[^rerun]. Still not checked: the schemas for nullable and validated properties (they are in the re-run's JSON but were not compared), transformer order, `--file-name` and `OpenApiDocumentsDirectory`, the `GetDocument.Insider` guard, and the 3.2 default.

## 5. Reference & invariants

| API or setting | Default | Effect |
|---|---|---|
| `AddOpenApi(string documentName = "v1", Action<OpenApiOptions>?)` | `v1` | Registers one document ✅[^generate] |
| `OpenApiOptions.OpenApiVersion` | 3.1 on .NET 10, 3.2 on .NET 11 | Spec version written ✅[^generate] |
| `OpenApiOptions.ShouldInclude` | `GroupName == null || GroupName == DocumentName` | Which `ApiDescription`s enter the document ✅[^generate] |
| `OpenApiOptions.CreateSchemaReferenceId` | Type name | Component name, or `null` to inline ✅[^customize] |
| `MapOpenApi(string pattern)` | `/openapi/{documentName}.json` | `.yaml`/`.yml` suffix gives YAML ✅[^generate] |
| `OpenApiGenerateDocumentsOnBuild` | The generate page says the package generates on build once installed ✅[^generate]; the overview's sample sets the property to `true` explicitly ✅[^overview]. It need not be set: with `Microsoft.Extensions.ApiDescription.Server` 10.0.12 referenced and no such property, `dotnet build` ran the `GenerateOpenApiDocuments` target and wrote `obj/OapiLab.json` (`"openapi": "3.1.1"`), byte-identical to the build with `true`; with `false` the target did not run and no document was written. The package's targets default it to `$(OpenApiGenerateDocuments)`, itself `true` when unset ✅[^rerun] (`t200-dl/out/05-buildtime.txt:10–14, 42–52`; `t200-dl/out/05-build-A-no-property.txt:71–80`). (Settled on 2026-12-04 by the T-200 re-run: this read "Whether it must be set was not run", marked unverified.) | Build-time file |
| `OpenApiDocumentsDirectory` | Output folder (`obj` per the overview) ✅[^overview] ✅[^generate] | Where the file goes |
| `OpenApiGenerateDocumentsOptions` | — | `--file-name`, `--document-name`, `--openapi-version` ✅[^generate] |

**Invariants:**
- Only return types implementing `IEndpointMetadataProvider` create `responses` entries by themselves ✅[^metadata].
- `Produces…` and `[ProducesResponseType]` describe; they never change behaviour ✅[^metadata].
- The document reflects ApiExplorer, so an endpoint missing from ApiExplorer is missing from the document ✅[^docsvc-src].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "ASP.NET Core ships Swagger UI" | The package makes the document only; add Swagger UI (`Swashbuckle.AspNetCore.SwaggerUi`), ReDoc or Scalar yourself, and only in development ✅[^using] |
| "`Produces<T>` checks what my handler returns" | It only sets metadata ✅[^metadata] |
| "`[Range]` on a minimal-API body validates it" | In minimal APIs the attributes set schema metadata; validation must be done explicitly ✅[^metadata] |
| "The document is generated once at startup" | It is regenerated per request to the endpoint ✅[^generate] |
| "Build-time generation just reads my code" | It runs the entry point with a mock server, so startup side effects happen ✅[^generate] |
| "Reading ApiExplorer at startup affects only my own code" | A read before the pipeline was built left the `MapOpenApi` document and the build-time file with 0 paths, with no error ✅[^t203] (§3.4, Timing) |
| "A `QUERY` endpoint is missing from ApiExplorer" | It is in ApiExplorer ✅[^lab]; the .NET 10 OpenAPI package drops it ✅[^generate] |
| Leaving `MapOpenApi` outside `IsDevelopment()` | The endpoint has no authorization by default ✅[^generate] |
| Several documents, one forgotten group name | An endpoint with no group name is in every document ✅[^generate] |

| Option | Gains | Costs |
|---|---|---|
| `TypedResults` / `Results<…>` | Responses described from the type; compile-time check of returns ✅[^metadata] | Longer signatures |
| `IResult` plus `Produces…` | Free-form handlers | Description and behaviour can drift ✅[^metadata] |
| Run-time endpoint | Always current; transformers can read request state ✅[^generate] | Rebuilt on each request unless cached ✅[^generate] |
| Build-time file | A file to commit, lint (Spectral) or generate clients from ✅[^generate] ✅[^using] | One more package; startup code runs at build ✅[^generate] |

## References
- `research/dotnet/openapi-2026-12-04/` ([README](../../../research/dotnet/openapi-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime and `Microsoft.AspNetCore.App` 10.0.12, offline: `apiexplorer.cs` (ApiExplorer output per handler shape, `out-apiexplorer.txt`; before start, `out-apiexplorer-nostart.txt`), `noopenapi.cs` (`CS1061`, `out-noopenapi.txt`), the `webapi` template and its failed offline restore (`out-template-webapi.txt`), shared-framework contents (`out-sharedfx.txt`). [^lab]
- `research/dotnet/openapi-2026-12-04/t200-dl/` ([README](../../../research/dotnet/openapi-2026-12-04/t200-dl/README.md)) — T-200 re-run of 2026-12-04 on the same machine and SDK (`dotnet --info` identical to the lab's), with `Microsoft.AspNetCore.OpenApi` 10.0.12, `Microsoft.OpenApi` 2.12.0 and `Microsoft.Extensions.ApiDescription.Server` 10.0.12 downloaded from nuget.org: the `webapi` template's `Program.cs` with the lab's endpoints; `GET /openapi/v1.json` in Development and Production (`out/03-runtime.txt`, `out/03-dev-openapi-v1.json`); `dotnet build` with `OpenApiGenerateDocumentsOnBuild` unset, `true` and `false` (`out/05-buildtime.txt`, `out/05-build-*.txt`); `run-t200.ps1`. Backs: §3.2 (`IResult` response), §4.3, §5 (`OpenApiGenerateDocumentsOnBuild`). [^rerun]
- `research/dotnet/openapi-2026-12-04/t203-rerun/` ([README](../../../research/dotnet/openapi-2026-12-04/t203-rerun/README.md)) — T-203 re-run of 2026-12-04 on the same machine and SDK (`dotnet --info` identical to the lab's), offline with the T-200 re-run's packages: the T-200 `Program.cs` plus probes that read ApiExplorer and routing from `Program.cs`, a hosted lifecycle service and a startup filter; one Development run per probe point with `GET /openapi/v1.json` (`out/03-runtime.txt`, `out/05-variants.txt`), and `dotnet build` with `Microsoft.Extensions.ApiDescription.Server` (`out/06-buildtime.txt`, `out/06-build-*.txt`); `run-t203.ps1`, `compare-paths.mjs`. Backs: §3.4 (Timing). [^t203]
- [Overview of OpenAPI support in ASP.NET Core API apps](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview?view=aspnetcore-10.0) — Microsoft, 2026-08-28. Rank 1. Backs: Summary, §1, §3.1, §3.7 (`obj` default). [^overview]
- [Generate OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/aspnetcore-openapi?view=aspnetcore-10.0) — Microsoft, 2026-11-24. Rank 1. Backs: Summary, §2, §3.1, §3.4, §3.7, §3.8, §5, §6. [^generate]
- [Customize OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/customize-openapi?view=aspnetcore-10.0) — Microsoft, 2026-11-23. Rank 1. Backs: §1, §3.5, §3.6, §5. [^customize]
- [Include OpenAPI metadata in an ASP.NET Core app](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/include-metadata?view=aspnetcore-10.0) — Microsoft, 2026-10-22. Rank 1. Backs: §3.2, §3.3, §3.4, §3.6, §4, §5, §6. [^metadata]
- [Use the generated OpenAPI documents](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/using-openapi-documents?view=aspnetcore-10.0) — Microsoft, 2026-11-24. Rank 1. Backs: §2, §3.8, §6 (UIs, Spectral, `IOpenApiDocumentProvider`). [^using]
- [OpenApiDocumentService.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/OpenApi/src/Services/OpenApiDocumentService.cs) — ASP.NET Core team, 2025. Rank 1. Backs: Summary, §2, §3.2, §3.4, §3.5, §5 (reads `IApiDescriptionGroupCollectionProvider`, `ShouldInclude`, skips unmapped methods, transformer calls). [^docsvc-src]

## Related
- `dotnet/app-model/openapi.md` — the how-to distilled from this deep dive.
- `dotnet/app-model/aspnet-core-pipeline.md` — routing, minimal-API results and `TypedResults`.
- `dotnet/app-model/system-text-json.md` — the JSON contract the schemas come from.
- `dotnet/app-model/authentication-and-authorization.md` — protecting the document endpoint.
