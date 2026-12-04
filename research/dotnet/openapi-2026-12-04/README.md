# Built-in OpenAPI generation lab, 2026-12-04 (T-110)

Probes behind `[^lab]` in `knowledge/dotnet/app-model/openapi.md` and `knowledge/dotnet/app-model/openapi-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401 with runtime 10.0.12 and the
`Microsoft.AspNetCore.App` 10.0.12 shared framework (`dotnet-info-windows.txt`).

**No download.** `nuget.config` clears every package source and `NuGetAudit=false`. The NuGet global-packages folder
(`%USERPROFILE%\.nuget\packages`) did not exist on this machine (`out-sharedfx.txt`), so `Microsoft.AspNetCore.OpenApi`,
`Microsoft.OpenApi` and `Microsoft.Extensions.ApiDescription.Server` were not available. The lab therefore checks
what the shared framework alone shows: the ApiExplorer metadata that `Microsoft.AspNetCore.OpenApi` turns into the
document (its `OpenApiDocumentService` takes an `IApiDescriptionGroupCollectionProvider`; see `sources.md`).

| File | What it checks | Output |
|---|---|---|
| `apiexplorer.cs` | 13 minimal-API endpoints (anonymous object, record, `Task<record>`, `string`, `TypedResults.Ok`, `Results<Ok<T>, NotFound>`, plain `IResult`, `IResult` plus `Produces`/`ProducesProblem`, a `POST` with a validated body, `WithName`/`WithSummary`/`WithDescription`/`WithTags`, query and header parameters, `WithGroupName`, `ExcludeFromDescription`, a `QUERY` method). Starts Kestrel on `127.0.0.1:0`, then prints every `ApiDescription`: method, path, group, parameters with source, response status codes, types and content types. With `NOSTART=1` it reads the provider before `StartAsync` | `out-apiexplorer.txt`; `out-apiexplorer-nostart.txt` (empty: no descriptions, no routing endpoints) |
| `noopenapi.cs` | Whether `AddOpenApi` and `MapOpenApi` exist with the shared framework only | `out-noopenapi.txt` (build fails with `CS1061`, as expected) |
| (commands below) | Shared-framework assemblies named `*OpenApi*`, `*ApiExplorer*`, `*ApiDescription*`; the NuGet cache folder | `out-sharedfx.txt` |
| (commands below) | What `dotnet new webapi` on SDK 10.0.401 references and generates, and an offline restore of it | `out-template-webapi.txt` |

> Corrected on 2026-12-04 from a re-run: the first commit of `out-apiexplorer.txt` held only its first 3 lines (the header, the ApiDescriptionGroups line and `== GET /anon`), a truncated capture. It was replaced with the full output of the same `dotnet run apiexplorer.cs` command, captured with `Out-String` instead of `Tee-Object`; the Kestrel port differs per run. Every endpoint result the docs cite (`/iresult` 200 `Void`, `/typed` 200 `Todo`, `/union/{id:int}` 200 `Todo` and 404, `QUERY /query`) is in the new file.

## Commands (PowerShell 7, in this folder)

```powershell
$env:NuGetAudit = 'false'; $env:Logging__LogLevel__Default = 'Warning'
dotnet run apiexplorer.cs 2>&1 | Tee-Object out-apiexplorer.txt
$env:NOSTART = '1'; $env:Logging__LogLevel__Default = 'Information'
dotnet run apiexplorer.cs 2>&1 | Tee-Object out-apiexplorer-nostart.txt; Remove-Item Env:NOSTART
cmd /c "dotnet build noopenapi.cs > out-noopenapi.txt 2>&1"; "exit $LASTEXITCODE" | Add-Content out-noopenapi.txt
cmd /c "dotnet --info > dotnet-info-windows.txt 2>&1"

$shared = "$env:LOCALAPPDATA\Microsoft\dotnet\shared\Microsoft.AspNetCore.App\10.0.12"
Get-ChildItem $shared | Where-Object Name -match 'OpenApi|ApiExplorer|ApiDescription' | ForEach-Object Name
Test-Path "$env:USERPROFILE\.nuget\packages"; dotnet nuget locals global-packages --list

# Template check, outside the repo (build output never enters the repo):
$art = 'D:\Company\labs-windows\round-1204\docs-a3\openapi'
New-Item -ItemType Directory -Force $art; Copy-Item nuget.config $art; Set-Location $art
dotnet new webapi -o tmpl --no-restore
Get-Content tmpl\tmpl.csproj; Get-Content tmpl\Program.cs -TotalCount 15
Set-Location tmpl; dotnet restore     # NU1100: Microsoft.AspNetCore.OpenApi (>= 10.0.12) cannot be resolved offline
```

The file-based apps build under `%TEMP%\dotnet\runfile\`, so no `bin` or `obj` folder is created here. Each run took
under one minute.

## Not run, and what it would need

| Check from the T-110 plan | Needs |
|---|---|
| The JSON document for each handler shape; `openapi` version field (3.1 on .NET 10) | `Microsoft.AspNetCore.OpenApi` 10.0.12 (pulls `Microsoft.OpenApi` 2.x) from nuget.org |
| Build-time generation (`OpenApiGenerateDocumentsOnBuild`, `obj/{Project}.json`, `GetDocument.Insider`) | `Microsoft.Extensions.ApiDescription.Server` 10.0.x from nuget.org |
| Document, operation and schema transformers; transformer order | `Microsoft.AspNetCore.OpenApi` 10.0.12 |
| Validation attributes and nullable annotations in the schema (`minimum`, `maxLength`, `type: ["null","string"]`) | `Microsoft.AspNetCore.OpenApi` 10.0.12 |
| OpenAPI 3.2 default on .NET 11 | the `mcr.microsoft.com/dotnet/sdk:11.0` container image and the 11.0 package |

Run later: the T-200 re-run in `t200-dl/` (2026-12-04, with the three packages downloaded from nuget.org on V's approval)
covers the `openapi` version field, the JSON for the `IResult` handler and its typed contrasts, the Production 404 of the
template's `MapOpenApi`, and `OpenApiGenerateDocumentsOnBuild` unset, `true` and `false`; see `t200-dl/README.md`.
