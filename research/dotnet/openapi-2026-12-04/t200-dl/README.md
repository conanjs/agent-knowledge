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

## How

`OapiLab/` is the SDK 10.0.401 `webapi` template (`OapiLab.csproj` is the template's project file, recorded in
`../out-template-webapi.txt`; `Program.cs` keeps the template's lines, including `MapOpenApi()` inside
`if (app.Environment.IsDevelopment())` and `UseHttpsRedirection()`) with the template's weatherforecast sample replaced
by the 13 endpoints of the T-110 `../apiexplorer.cs`. `build-variants/` holds three copies of the project file that add
`Microsoft.Extensions.ApiDescription.Server` 10.0.12: **A** without `OpenApiGenerateDocumentsOnBuild`, **B** with it
`true`, **C** with it `false` (C is the counter-case: does the property switch anything off?).

`run-t200.ps1` runs four stages. It copies the project into `D:\Company\labs-windows\round-1204\t200-oapi\work\<stage>\`
and builds there, so no `bin` or `obj` enters the repo. Packages go to `…\t200-oapi\nuget` (`NUGET_PACKAGES`) and
`…\t200-oapi\nuget-http` (`NUGET_HTTP_CACHE_PATH`), outside the repo. Each work folder gets a `nuget.config`:
`nuget-online.config` (nuget.org only) in the restore stage, `nuget.config` (no source) everywhere else, so only the
restore stage can download. The script also sets `NuGetAudit=false` (no vulnerability-data download),
`DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE=1`, `DOTNET_CLI_TELEMETRY_OPTOUT=1` and `DOTNET_NOLOGO=1`, after it captures
`dotnet --info`.

| Stage | What it does | Output |
|---|---|---|
| `smoke` | `dotnet --info` compared with the T-110 `../dotnet-info-windows.txt`; stops if they differ. Then an offline restore, which must fail with `NU1100` (no source, no package folder yet) | `out/dotnet-info-windows.txt`, `out/dotnet-info-diff.txt`, `out/00-smoke-offline-restore.txt` |
| `restore` | The only online step: `dotnet restore -v:n` of variant B (it references both approved packages) from nuget.org; then lists every package folder with its `.nupkg` size, and the libraries in `project.assets.json` | `out/01-restore-online.txt`, `out/01-nuget-folder.txt` |
| `runtime` | Offline build of `OapiLab/`; runs `OapiLab.dll` with `--urls http://127.0.0.1:<free port>`, first with `ASPNETCORE_ENVIRONMENT=Development`, then `Production`; waits until `GET /typed` answers 200, then `curl.exe` `GET /openapi/v1.json`; stops the process and checks that it exited, and that no `dotnet.exe` with `OapiLab` in its command line is left | `out/02-build-runtime.txt`, `out/03-runtime.txt` (summary), `out/03-dev-openapi-v1.json` (the body), `out/03-app-development.*.txt`, `out/04-app-production.*.txt`, `out/04-prod-openapi-v1.body.txt` |
| `buildtime` | Lists the lines of the package's `.props`/`.targets` that name `OpenApiGenerateDocuments…` or `OpenApiDocumentsDirectory`; then an offline `dotnet build -c Release --tl:off -v:n` of variants A, B and C; finds every `.json` file in the work folder with an `"openapi"` field and copies it to `out/` | `out/05-buildtime.txt` (summary), `out/05-build-<variant>.txt`, `out/05-<variant>-OapiLab.json` |

## Versions

Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, host and runtimes 10.0.12 (`out/dotnet-info-windows.txt`,
identical to the T-110 lab's 45 lines: `out/dotnet-info-diff.txt`), `C:\Windows\System32\curl.exe`. Packages, all from
`https://api.nuget.org/v3/index.json` (`out/01-restore-online.txt:37–39`, `out/01-nuget-folder.txt`):

| Package | Version | `.nupkg` bytes | Extracted files, bytes | Content hash (SHA-512, from the restore log) |
|---|---|---|---|---|
| `Microsoft.AspNetCore.OpenApi` | 10.0.12 | 173,718 | 12 files, 653,181 | `7RnQ/UKn+kK3…WMrgHQ==` |
| `Microsoft.Extensions.ApiDescription.Server` | 10.0.12 | 5,292,504 | 253 files, 17,126,326 | `Z/bU4AL/E4m0…xOmU3A==` |
| `Microsoft.OpenApi` | 2.12.0 (`Microsoft.AspNetCore.OpenApi` 10.0.12 depends on `[2.12.0, 3.0.0)`; `out/01-assets-dependencies.txt:2`) | 710,582 | 12 files, 3,337,504 | `0xB/be+f6qYO…YFioQ==` |

`.nupkg` total: 6,176,804 bytes. The HTTP cache folder holds 8 files, 6,199,250 bytes: the three `.nupkg` files, the
three version lists (`index.json`) the restore fetched (`out/01-restore-online.txt:25–36`), the service index and the
repository signatures (`out/01-nuget-http-cache.txt`). The package folder holds 277 files, 21,117,011 bytes after
extraction. Nothing else was restored: `project.assets.json` lists exactly these three libraries
(`out/01-nuget-folder.txt`), and `Microsoft.Extensions.ApiDescription.Server` and `Microsoft.OpenApi` have no
dependencies (`out/01-assets-dependencies.txt`). `out/01-nuget-http-cache.txt` and `out/01-assets-dependencies.txt` were
written by hand after the stage (the commands are on their first line), from the HTTP cache folder and from the restore
stage's `project.assets.json`.

## Commands

```powershell
pwsh -NoProfile -File run-t200.ps1 -Stage smoke
pwsh -NoProfile -File run-t200.ps1 -Stage restore
pwsh -NoProfile -File run-t200.ps1 -Stage runtime
pwsh -NoProfile -File run-t200.ps1 -Stage buildtime
```

The first attempt at `smoke` stopped at a PowerShell parse error in the script (`$v:` in a string) before running
anything; no output was written. The outputs were captured with CRLF line endings by `cmd /c` redirection and converted
to LF before each commit, as the earlier T-200 re-runs did; the JSON files were LF already.

## Result

| Case | Result | Raw output |
|---|---|---|
| `GET /openapi/v1.json`, Development | 200; `"openapi": "3.1.1"`; `info` title `OapiLab \| v1`, version `1.0.0` | `out/03-runtime.txt:4, 6–7`; `out/03-dev-openapi-v1.json:2` |
| The same, Production | 404 with an empty body, while `GET /typed` on the same process answered 200. The app log says the request "reached the end of the middleware pipeline without being handled by application code"; in Development the same build ran the endpoint `HTTP: GET /openapi/{documentName}.json`. The only code that depends on the environment is the template's `if (app.Environment.IsDevelopment()) { app.MapOpenApi(); }` | `out/03-runtime.txt:70–72`; `out/04-app-production.stdout.txt:6, 38, 40`; `out/03-app-development.stdout.txt:6, 38` |
| `IResult () => Results.Ok(todo)` (ApiExplorer: 200 `Void`) | `"200": { "description": "OK" }`, with no `content` | `out/03-dev-openapi-v1.json:142–153`; `out/03-runtime.txt:9–14` |
| Contrast: `TypedResults.Ok(todo)`, `Results<Ok<Todo>, NotFound>`, `IResult` plus `Produces…` | 200 with `content` → `application/json` → `$ref: #/components/schemas/Todo`; the union adds `"404": { "description": "Not Found" }`; `Produces…` gives 200 `Todo`, 404 with no content, 500 `application/problem+json` `ProblemDetails` | `out/03-runtime.txt:15–69` |
| Which paths the `v1` document lists | 10 of the 13 routes: not `QUERY /query`, not `/internal` (group `internal`), not `/excluded` | `out/03-runtime.txt:8` |
| Build, variant A (no `OpenApiGenerateDocumentsOnBuild`) | exit 0; the `GenerateOpenApiDocuments` target ran `dotnet-getdocument.dll`, "Generating document named 'v1'", and wrote `obj\OapiLab.json` (8,073 bytes, `"openapi": "3.1.1"`) | `out/05-build-A-no-property.txt:71–80`; `out/05-buildtime.txt:42–45`; `out/05-A-no-property-OapiLab.json:2` |
| Build, variant B (`true`) | The same; the file is byte-identical to A's | `out/05-build-B-property-true.txt:71–80`; `out/05-buildtime.txt:46–49` |
| Build, variant C (`false`) | exit 0; no `GenerateOpenApiDocuments` target in the log and no file with an `"openapi"` field | `out/05-build-C-property-false.txt` (no line holds `GenerateOpenApiDocuments`); `out/05-buildtime.txt:50–52` |
| Why A generates | The package's `build/….targets` sets `OpenApiGenerateDocuments` to `true` when empty (not for .NET Core 2.0 or older) and `OpenApiGenerateDocumentsOnBuild` to `$(OpenApiGenerateDocuments)` when empty; its `.props` sets `OpenApiDocumentsDirectory` to `$(BaseIntermediateOutputPath)` (`obj\`) when empty | `out/05-buildtime.txt:9–14` |
| Processes | No `dotnet.exe` running `OapiLab` before or after the runtime stage, or after the build stage | `out/03-runtime.txt:1, 74`; `out/05-buildtime.txt:53` |

- The build-time document equals the run-time one except for the `servers` entry (`http://127.0.0.1:57097/`), which only
  the run-time document has (`diff` of `out/05-A-no-property-OapiLab.json` and `out/03-dev-openapi-v1.json`).
- The "log lines naming GetDocument or OpenApi" counts in `out/05-buildtime.txt` (7, 7, 3) also count the compiler
  command line and the two package-copy lines, so they are not a measure of anything; the target lines are the ones
  cited above.
- Ports differ per run; Kestrel used a free loopback port chosen by the script.

## Not run

- `dotnet build -tlp:v=d` with the Terminal Logger: with output redirected to a file the Terminal Logger is off anyway, so
  the builds used `--tl:off -v:n`.
- The `GetDocument.Insider` guard, `OpenApiDocumentsDirectory`, `--file-name`, several documents, transformers, YAML,
  and the schemas for nullable and validated properties (the `CreateTodo` and `Todo` schemas are in
  `out/03-dev-openapi-v1.json`, but they were not compared with the docs here).
- An app that maps `MapOpenApi()` outside `IsDevelopment()` in Production.

## Files

| File | What it is |
|---|---|
| `run-t200.ps1` | The script (stages `smoke`, `restore`, `runtime`, `buildtime`) |
| `nuget.config`, `nuget-online.config` | No package source; nuget.org only (restore stage) |
| `OapiLab/` | The template project with the T-110 endpoints |
| `build-variants/A-no-property.csproj`, `B-property-true.csproj`, `C-property-false.csproj` | The build-time variants |
| `out/dotnet-info-windows.txt`, `out/dotnet-info-diff.txt` | `dotnet --info` and the smoke comparison |
| `out/00-smoke-offline-restore.txt` | Offline restore before any download: `NU1100`, exit 1 |
| `out/01-restore-online.txt`, `out/01-nuget-folder.txt` | The online restore and the package folder listing |
| `out/01-nuget-http-cache.txt`, `out/01-assets-dependencies.txt` | The HTTP cache files with their sizes; each restored library's dependencies (both written after the stage) |
| `out/02-build-runtime.txt` | Offline build of `OapiLab/`, exit 0 |
| `out/03-runtime.txt` | Run-time summary: both environments, the `openapi` field, the paths and four `responses` objects |
| `out/03-dev-openapi-v1.json` | The body of `GET /openapi/v1.json` in Development |
| `out/03-app-development.stdout.txt`, `.stderr.txt`, `out/04-app-production.stdout.txt`, `.stderr.txt` | The app's logs (stderr empty) |
| `out/04-prod-openapi-v1.body.txt` | The body of the Production 404 (empty) |
| `out/05-buildtime.txt` | Build-time summary and the package's `.props`/`.targets` lines |
| `out/05-build-A-no-property.txt`, `-B-property-true.txt`, `-C-property-false.txt` | The three build logs |
| `out/05-A-no-property-OapiLab.json`, `out/05-B-property-true-OapiLab.json` | The generated `obj\OapiLab.json` of A and B |
