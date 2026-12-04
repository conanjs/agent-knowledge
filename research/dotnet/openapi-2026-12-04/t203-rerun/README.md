# T-203 re-run of the OpenAPI lab: when ApiExplorer is filled, 2026-12-04

**What and why.** T-203 (background: `research/_audit/t202-markers-2026-12-04/README.md`, "R list"). The claim at
`knowledge/dotnet/app-model/openapi-deep-dive.md:100` (main at 7d42aa0) reads: "The `MapOpenApi` endpoint and
build-time generation both run after the app is built, so this matters only for code that reads ApiExplorer itself
(analysis, ours) ⚠️ unverified".

**Run-time estimate** (written before the run): path check a few seconds; smoke (build) about 1 minute; run time about
1 minute; build time about 2 minutes.

## How

`OapiLab/Program.cs` is the T-200 re-run's `../t200-dl/OapiLab/Program.cs` (the SDK 10.0.401 `webapi` template with
the 13 endpoints of `../apiexplorer.cs`) plus probes. Each probe prints the number of `ApiDescription`s that
`IApiDescriptionGroupCollectionProvider` returns, its `ApiDescriptionGroups.Version`, and the number of routing
endpoints in the DI `EndpointDataSource`, at one startup point:

| Probe id | Where |
|---|---|
| `afterbuild` | `Program.cs`, right after `builder.Build()`, before the `Map…` calls |
| `beforestart` | `Program.cs`, after the `Map…` calls, before `app.StartAsync()` (the T-110 `NOSTART=1` point) |
| `starting`, `start`, `started` | An `IHostedLifecycleService` added with `AddHostedService`: `StartingAsync`, `StartAsync`, `StartedAsync` |
| `filterbefore`, `filterafter` | An `IStartupFilter`: before and after it calls `next(app)` (the rest of the pipeline) |
| `afterstart` | `Program.cs`, after `app.StartAsync()` |

`app.Run()` became `StartAsync()` plus `WaitForShutdownAsync()`, so that `afterstart` can run. The project files are the
T-200 ones: `OapiLab/OapiLab.csproj` (the template's, `Microsoft.AspNetCore.OpenApi` 10.0.12) and `A-no-property.csproj`
(the T-200 build-time variant A: plus `Microsoft.Extensions.ApiDescription.Server` 10.0.12, no
`OpenApiGenerateDocumentsOnBuild`). `compare-paths.mjs` lists the paths of OpenAPI JSON files.

`run-t203.ps1` copies each project to `D:\Company\labs-windows\round-1204\t203n\oapi\work\<stage>\` and builds there
(no `bin` or `obj` in the repo), offline: `nuget.config` has no package source, and `NUGET_PACKAGES` points at the
folder the T-200 re-run filled, `D:\Company\labs-windows\round-1204\t200-oapi\nuget` (277 files, 21,117,011 bytes before
and after: `out/02-build-runtime.txt:1, 13`). **No download.**

| Stage | What | Output |
|---|---|---|
| (before) | `node compare-paths.mjs` on the two T-200 documents | `out/00-t200-paths.txt` |
| `smoke` | `dotnet --info` compared with `../dotnet-info-windows.txt`; offline build | `out/01-*`, `out/02-build-runtime.txt` |
| `runtime` | One Development run with every probe on (the first `Program.cs`, commit 885042a, which had no probe switch), then `GET /openapi/v1.json` | `out/03-runtime.txt`, `out/03-app.stdout.txt`, `out/03-dev-openapi-v1.json` |
| `variants` | `Program.cs` then gained `T203N_PROBES` (which probes run; unset = all, the `runtime` stage's behaviour) and `T203N_READ=routes` (probes read only routing). One Development run per variant, each followed by `GET /openapi/v1.json` | `out/05-variants.txt` (summary), `out/05-<variant>.stdout.txt`, `out/05-<variant>-openapi-v1.json` |
| `buildtime` | `dotnet build` of variant A, with every probe on and with `afterstart` only; `T203N_PROBE_LOG` makes the probes also write to a file, which the `GetDocument.Insider` process inherits | `out/06-buildtime.txt` (summary), `out/06-build-<name>.txt`, `out/06-<name>-OapiLab.json` |

## Versions

Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime and `Microsoft.AspNetCore.App` 10.0.12
(`out/01-dotnet-info-windows.txt`, identical to the T-110 lab's: `out/01-dotnet-info-diff.txt`), Node.js v24.22.1 for
`compare-paths.mjs`, `C:\Windows\System32\curl.exe`. Packages, from the T-200 folder: `Microsoft.AspNetCore.OpenApi`
10.0.12, `Microsoft.OpenApi` 2.12.0, `Microsoft.Extensions.ApiDescription.Server` 10.0.12 (`../t200-dl/README.md`,
Versions).

## Result

The T-200 run-time document (`../t200-dl/out/03-dev-openapi-v1.json`) and build-time document
(`../t200-dl/out/05-A-no-property-OapiLab.json`) list the same 10 paths in the same order (`out/00-t200-paths.txt:1–3`).

**Run time** (Development, `GET /openapi/v1.json` answered 200 in every case):

| Variant | First ApiExplorer read | That read saw | After `StartAsync` | Paths in the document | Raw output |
|---|---|---|---|---|---|
| all probes (stage `runtime`) | `afterbuild` | 0 descriptions | 0 descriptions, 14 routing endpoints | **0** | `out/03-app.stdout.txt:3, 19`; `out/03-runtime.txt:7` |
| v0 | `afterstart` only | — | 12 descriptions | 10 | `out/05-variants.txt:5–6` |
| v1 | `beforestart` | 0 | 0 | **0** | `out/05-variants.txt:9, 12–13` |
| v2 | `afterbuild` | 0 | 0 | **0** | `out/05-variants.txt:16, 19–20` |
| v3 | hosted service `StartingAsync` | 0 | 0 | **0** | `out/05-variants.txt:25–27` |
| v4 | hosted service `StartAsync` | 0 | 0 | **0** | `out/05-variants.txt:32–34` |
| v5 | startup filter, before `next(app)` | 0 | 0 | **0** | `out/05-variants.txt:39–41` |
| v6 | startup filter, after `next(app)` | 12 | 12 | 10 | `out/05-variants.txt:46–48` |
| v7 | hosted service `StartedAsync` | 12 | 12 | 10 | `out/05-variants.txt:53–55` |
| v8 | none before start: every early probe read routing only | (routing 0 until `filterafter`, then 14) | 12 | 10 | `out/05-variants.txt:58–68` |

- An ApiExplorer read before the pipeline is built (anywhere before the startup filter's `next(app)` returns) returned
  0 descriptions, and the provider kept returning 0 after `StartAsync`, although routing then listed 14 endpoints. The
  `MapOpenApi` document of the same process then had no paths. `ApiDescriptionGroups.Version` was 0 in every probe.
- Reading routing (`EndpointDataSource`) early did not have this effect (v8).
- The user's hosted service started before `GenericWebHostService` (the web server's hosted service), so its
  `StartingAsync` and `StartAsync` ran before the pipeline was built (every variant prints the order, for example
  `out/05-variants.txt:4`).
- "All path lists equal" is trivially `true` in `05-variants.txt` and `06-buildtime.txt`, which pass one file at a time.

**Build time** (`dotnet build`, exit 0 and 0 warnings in both cases):

| Case | Probes during the build (process `GetDocument.Insider`) | Paths in `obj/OapiLab.json` | Raw output |
|---|---|---|---|
| every probe | All eight ran, in the run-time order, before "Generating document named 'v1'"; the first read (`afterbuild`) saw 0 and `afterstart` still 0 | **0** | `out/06-buildtime.txt:3–14`; `out/06-build-all.txt:78–90` |
| `afterstart` only | `afterstart`: 12 descriptions, 13 routing endpoints | 10 | `out/06-buildtime.txt:17–21` |

- Build-time generation ran the app's entry point through `StartAsync`, hosted services and startup filters included,
  before it generated the document.
- Build time listed 13 routing endpoints, not 14: the template maps `MapOpenApi()` only in Development, so the
  build-time run did not take the Development branch. Its environment was not printed; not a T-203 claim.

**For the claim.** Both document paths do run after the app is built. But "this matters only for code that reads
ApiExplorer itself" is contradicted: code that reads ApiExplorer too early also empties the document that
`MapOpenApi` serves and the file that build-time generation writes, with no error or warning.

## Files

| File | What it is |
|---|---|
| `run-t203.ps1` | The script (stages `smoke`, `runtime`, `variants`, `buildtime`) |
| `compare-paths.mjs` | Lists an OpenAPI document's paths |
| `OapiLab/Program.cs`, `OapiLab/OapiLab.csproj`, `A-no-property.csproj`, `nuget.config` | The project (see How) |
| `out/00-t200-paths.txt` | The T-200 documents' paths |
| `out/01-dotnet-info-windows.txt`, `out/01-dotnet-info-diff.txt` | Toolchain check |
| `out/02-build-runtime.txt` | Offline build, exit 0; package folder before and after |
| `out/03-*` | Stage `runtime` |
| `out/05-*` | Stage `variants` (9 variants; `05-build-variants.txt` is its build) |
| `out/06-*` | Stage `buildtime` |

Outputs captured with `cmd /c` redirection or `Start-Process` were converted from CRLF to LF before commit.
