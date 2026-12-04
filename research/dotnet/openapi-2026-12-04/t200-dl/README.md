# T-200 re-run L8-dl N4: the built-in OpenAPI document with the packages, 2026-12-04

**What and why.** T-200 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L8-dl .NET OpenAPI", case N4).
The T-110 lab (`../`) ran offline and could not get `Microsoft.AspNetCore.OpenApi` or
`Microsoft.Extensions.ApiDescription.Server`, so four claims stayed ⚠️ unverified:

| Doc and line (main at 3db1bd7) | Claim |
|---|---|
| `knowledge/dotnet/app-model/openapi.md:94` | `curl …/openapi/v1.json` in development gives a document whose `openapi` field starts with `3.1` on .NET 10; the exact patch value was not seen |
| `knowledge/dotnet/app-model/openapi.md:95` | The same request with `ASPNETCORE_ENVIRONMENT=Production` gives 404, because `MapOpenApi` sits inside `IsDevelopment()` |
| `knowledge/dotnet/app-model/openapi-deep-dive.md:91` | What the generator writes for the `Void` 200 of an `IResult` handler (a response with no content schema) |
| `knowledge/dotnet/app-model/openapi-deep-dive.md:161` | Whether `OpenApiGenerateDocumentsOnBuild` must be set for build-time generation |

V approved the downloads for this re-run: `Microsoft.AspNetCore.OpenApi` 10.0.12, `Microsoft.Extensions.ApiDescription.Server`
10.0.12 and their dependencies, from nuget.org, into a folder outside the repo.

**Run-time estimate** (written before the run): smoke about 1 minute, restore about 1 minute, runtime about 2 minutes,
build-time about 3 minutes.
