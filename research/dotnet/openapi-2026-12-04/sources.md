# Sources for T-110 (retrieved 2026-12-04)

All pages read on 2026-12-04 with the `?view=aspnetcore-10.0` moniker. Dates are the page's `ms.date` / `updated_at`
metadata. Quotes are short excerpts; the docs are at commit `2a2c62ef` of dotnet/AspNetCore.Docs.

1. **Overview of OpenAPI support in ASP.NET Core API apps** — https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/overview?view=aspnetcore-10.0 (ms.date 2026-08-28, updated 2026-12-03)
   - "ASP.NET Core provides first-party support for generating information about endpoints in an app through the `Microsoft.AspNetCore.OpenApi` package."
   - "`AddOpenApi` registers services required for OpenAPI document generation into the application's DI container."
   - "The OpenAPI endpoint is restricted to the `Development` environment" (template code wraps `MapOpenApi` in `IsDevelopment()`).
   - "By default, the generated OpenAPI document is saved to the `obj` directory" (ApiDescription.Server section).
   - "an "ApiDescription" actually represents an API Operation rather than the full API service."
2. **Generate OpenAPI documents** — https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/aspnetcore-openapi?view=aspnetcore-10.0 (ms.date 2026-11-24)
   - OpenAPI 3.1 "starting with .NET 10", 3.2 "starting with .NET 11"; "In .NET 10, the default is 3.1."; `options.OpenApiVersion = OpenApiSpecVersion.OpenApi3_0`.
   - Build time: `<OpenApiGenerateDocumentsOptions>--openapi-version OpenApi3_1</OpenApiGenerateDocumentsOptions>`.
   - .NET 10: "Unknown HTTP methods are excluded from the generated document" (example `QUERY`); numbers and dates use the invariant culture.
   - YAML: `app.MapOpenApi("/openapi/{documentName}.yaml")`; YAML at build time "isn't supported".
   - Default document name `v1`; route `/openapi/{documentName}.json`.
   - "The OpenAPI endpoint doesn't enable authorization checks by default."
   - "The OpenAPI document is regenerated every time a request to the OpenAPI endpoint is sent."
   - `ShouldInclude` default: `description.GroupName == null || description.GroupName == DocumentName`; "Any endpoint that hasn't been assigned a group name is included in all OpenAPI documents."
   - Build time: package `Microsoft.Extensions.ApiDescription.Server`; `OpenApiDocumentsDirectory` resolved relative to the project file; `--file-name`, `--document-name`; multiple documents not named `v1` give `{ProjectName}_{DocumentName}.json`.
   - "Build-time OpenAPI document generation functions by launching the apps entrypoint with a mock server implementation."; guard with `Assembly.GetEntryAssembly()?.GetName().Name != "GetDocument.Insider"`.
   - Terminal Logger hides GetDocument messages: `dotnet build -tlp:v=d` or `--tl:off`.
   - "ASP.NET Core generates OpenAPI documents only. Interactive UIs such as **Swagger UI** or **Scalar** are not included by default".
   - "Starting with .NET 9, ASP.NET Core includes built-in OpenAPI support."
3. **Customize OpenAPI documents** — https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/customize-openapi?view=aspnetcore-10.0 (ms.date 2026-11-23)
   - Three kinds: document, operation, schema transformers; registered by delegate, instance or DI-activated type.
   - Order: schema transformers "execute before operation transformers"; "All operations are added to the document before any document transformers execute."; within a kind, "in the order they're added"; per document independently.
   - `AddOpenApiOperationTransformer` on one endpoint.
   - Schema reuse: class/record/struct schemas used more than once become `$ref` in `components.schemas`; primitives inline; enums always `$ref`; `CreateSchemaReferenceId`.
   - `GetOrCreateSchemaAsync` and `context.Document` "available starting with .NET 10".
4. **Include OpenAPI metadata in an ASP.NET Core app** — https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/include-metadata?view=aspnetcore-10.0 (ms.date 2026-10-22)
   - "Status code for the response defaults to 200."; schema inferred from the return type "otherwise, it's considered to be unspecified"; content type `application/json`.
   - "The Produces extension method and the [ProducesResponseType] attribute only set the response metadata for the endpoint."
   - "Only return types that implement IEndpointMetadataProvider create a `responses` entry in the OpenAPI document."
   - `Results<Ok<Book>, NotFound>`: each type implementing `IEndpointMetadataProvider` contributes metadata.
   - Nullable: `type` array including `null` (3.1); `nullable: true` for 3.0.
   - `[Required]`/`required` → required; `[Range]` → `minimum`/`maximum`; `[MinLength]`/`[MaxLength]` → `minLength`/`maxLength`; `[RegularExpression]` → `pattern`; `[Description]` → `description`; `[DefaultValue]` → `default`.
   - "In Minimal APIs, these attributes set the metadata in the generated schema but validation must be performed explicitly" (via filter, handler or package).
   - `ExcludeFromDescription`; `WithName` → operationId; `WithSummary`, `WithDescription`, `WithTags`.
5. **Use the generated OpenAPI documents** — https://learn.microsoft.com/en-us/aspnet/core/fundamentals/openapi/using-openapi-documents?view=aspnetcore-10.0 (ms.date 2026-11-24)
   - "the `Microsoft.AspNetCore.OpenApi` package doesn't ship with built-in support for visualizing or interacting with the OpenAPI document."
   - `Swashbuckle.AspNetCore.SwaggerUi` + `UseSwaggerUI(o => o.SwaggerEndpoint("/openapi/v1.json", "v1"))`; `Scalar.AspNetCore` + `MapScalarApiReference()`.
   - UIs "should only be enabled in development environments."
   - `IOpenApiDocumentProvider` (keyed by document name) introduced in .NET 10.
6. **OpenApiDocumentService.cs (release/10.0)** — https://github.com/dotnet/aspnetcore/blob/release/10.0/src/OpenApi/src/Services/OpenApiDocumentService.cs
   - Primary constructor takes `IApiDescriptionGroupCollectionProvider apiDescriptionGroupCollectionProvider`.
   - `GetOpenApiPathsAsync` reads `apiDescriptionGroupCollectionProvider.ApiDescriptionGroups.Items` and applies `.Where(_options.ShouldInclude)`.
   - `GetOperationsAsync`: "// Skip unsupported HTTP methods" when `description.GetHttpMethod()` returns null.
   - `GetResponsesAsync`: "if there are no response types defined, we assume a successful 200 OK response".
   - Operation transformers run inside `GetOperationsAsync`; document transformers run afterwards in `ApplyTransformersAsync`.
