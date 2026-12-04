# Health checks and SDK container publishing lab, 2026-12-04 (T-108)

Probes behind `[^lab]` in `knowledge/dotnet/app-model/health-checks-and-containers.md` and
`knowledge/dotnet/app-model/health-checks-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime 10.0.12 (`Microsoft.AspNetCore.App`
10.0.12). `dotnet-info-windows.txt` has the full `dotnet --info`.

**No download.** `nuget.config` clears every package source and `NuGetAudit=false`. Health checks ship in the
`Microsoft.AspNetCore.App` shared framework, so the project (`Microsoft.NET.Sdk.Web`) restores no package. Build output
goes to `D:\Company\labs-windows\round-1204\docs-b1\hc\`, outside the repo. The two `dotnet publish /t:PublishContainer`
runs set `HTTPS_PROXY` and `HTTP_PROXY` to `http://127.0.0.1:9` (a closed port), so the SDK's request for the base image
fails before any byte is fetched; a PowerShell 7 `HttpClient` call with the same variables was refused at `127.0.0.1:9`
first, to check that .NET honours them. No container image was built and Docker was not used.

| File | What it is |
|---|---|
| `HcLab/HcLab.csproj` | `net10.0`, `Microsoft.NET.Sdk.Web`, no `Container*` property (the script passes them with `-p`) |
| `HcLab/Program.cs` | `options` mode: defaults of `HealthCheckPublisherOptions`, `HealthCheckOptions`, `HealthCheckRegistration`, and the setters' validation. `web` mode: 9 checks (corrected on 2026-12-04 from "10 checks": `HcLab/Program.cs` lines 55–67 register 9) (healthy, startup-gated, degraded, throwing with and without `failureStatus: Degraded`, explicit `Unhealthy` with `failureStatus: Degraded`, `context.Registration.FailureStatus`, a 3 s check with a 500 ms timeout, a run counter), 14 `MapHealthChecks` endpoints, a middleware before and after `UseRouting`, a synchronous console logger; 18 requests over loopback. `publisher-fast` (Delay 1 s, Period 2 s) and `publisher-default` (defaults, 37 s run): an `IHealthCheckPublisher` that prints each report |
| `run-windows.ps1` | Builds (Release), runs the 4 modes, runs the `ComputeContainerConfig` target for 12 property sets, then the two offline `PublishContainer` runs |

| Output | From |
|---|---|
| `out-build.txt` | The build (exit 0) |
| `out-options.txt` | `HcLab.exe options` |
| `out-web.txt` | `HcLab.exe web`: every request (`>>>`), response (`<<<` status, content type, body, cache headers) and log line |
| `out-publisher-fast.txt`, `out-publisher-default.txt` | Publisher runs: `PUBLISH` lines with time since process start |
| `out-container-config.txt` | `dotnet msbuild -t:ComputeContainerConfig -getProperty:… -getItem:…` per property set (creation-time labels left out) |
| `out-publish-container.txt` | P1: the docs' `dotnet publish --os linux --arch x64 /t:PublishContainer`; P2: the same with `-p:UseAppHost=false` and `ContainerArchiveOutputPath` |

## Run

```powershell
pwsh -NoProfile -File run-windows.ps1     # about 70 s; the artifacts folder must not exist yet
```

## Not run

- **The image build itself:** not run (needs the `mcr.microsoft.com/dotnet/aspnet:10.0` base image; P2 stops at the
  base-image manifest request). So the image's user (`APP_UID`), exposed port, entrypoint as stored in the image, and
  size were not inspected; they come from the base image at build time (`ContainerUser` and `@(ContainerPort)` are
  empty in `out-container-config.txt`).
- **P1 as written in the docs** also needs the `Microsoft.NETCore.App.Host.linux-x64` pack from NuGet (error NU1100
  offline).
- Running in Docker or Kubernetes (probes, restarts), `RequireHost`, `RequireAuthorization`, `UseHealthChecks` on a port,
  and the EF Core `DbContext` check (needs a NuGet package).
