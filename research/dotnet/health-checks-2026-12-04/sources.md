# Sources for T-108 (retrieved 2026-12-04)

Dates are each page's `ms.date` / `updated_at`. Quotes are short excerpts.

1. **Health checks in ASP.NET Core** (aspnetcore-10.0 view) — https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks?view=aspnetcore-10.0 (ms.date 2026-10-28, updated 2026-12-03)
   - Basic probe: no check registered means healthy if the endpoint answers; default writer writes `HealthStatus` as plain text.
   - A throwing check gives a `HealthReportEntry` with the registration's `FailureStatus`, the exception, and the exception message as `Description`.
   - Overall status is the worst entry. "With the default status codes, `Degraded` returns HTTP 200".
   - "A registration's failure status applies when a check throws an exception or returns `context.Registration.FailureStatus`. It doesn't change a result that a check returns explicitly".
   - "Health checks don't run on a timer by default. They run each time the health endpoint is requested".
   - `AddCheck` failure status `null` (default) reports `Unhealthy`.
   - `ResultStatusCodes` defaults: Healthy 200, Degraded 200, Unhealthy 503. `AllowCachingResponses` default `false`: the middleware sets `Cache-Control`, `Expires`, `Pragma`.
   - Readiness and liveness: two `MapHealthChecks`, `Predicate` on tag `ready`, and `Predicate = _ => false` for liveness; Kubernetes `readinessProbe` example.
   - Publisher: `Delay` 5 s (once at startup), `Period` 30 s, `Predicate` null runs all, `Timeout` 30 s; per-registration `Delay` and `Period`.
   - `UseHealthChecks` versus `MapHealthChecks`; `ShortCircuit()`; "it doesn't suppress server hosting logs (such as Kestrel or HTTP.sys request logs), middleware placed before `UseRouting`, or health check service logging".
   - Log categories `Microsoft.AspNetCore.Diagnostics.HealthChecks` and `Microsoft.Extensions.Diagnostics.HealthChecks`; at `Warning` they log only degraded, unhealthy or throwing checks.
   - `RequireHost("*:5001")` is spoofable through the Host header; add `RequireAuthorization` or check `LocalPort`.
2. **HealthCheckPublisherOptions.cs (release/10.0)** — https://github.com/dotnet/aspnetcore/blob/release/10.0/src/HealthChecks/HealthChecks/src/HealthCheckPublisherOptions.cs
   - `_delay = TimeSpan.FromSeconds(5)`, `_period = TimeSpan.FromSeconds(30)`, `Timeout = TimeSpan.FromSeconds(30)`, `Predicate` null.
   - `Period` below 1 s or infinite throws; `Delay` infinite throws; `Timeout` has no validation.
3. **.NET SDK container creation overview** — https://learn.microsoft.com/en-us/dotnet/core/containers/overview (ms.date 2025-01-07)
   - No `Microsoft.NET.Build.Containers` package needed from SDK 8.0.200.
   - `IsPublishable` true (implicit for console, webapp, worker); `EnableSdkContainerSupport` needed for a console app.
   - `-p PublishProfile=DefaultContainer` is equivalent to `/t:PublishContainer`.
   - Registry auth through Docker `config.json` or `DOTNET_CONTAINER_REGISTRY_UNAME`/`PWORD`.
4. **Containerize a .NET app reference** — https://learn.microsoft.com/en-us/dotnet/core/containers/publish-configuration (ms.date 2026-08-04)
   - `ContainerBaseImage` inference: self-contained → `runtime-deps`, ASP.NET Core → `aspnet`, else `runtime`; tag = TFM number.
   - musl RIDs → `alpine`; AOT → a chiseled AOT variant; `InvariantGlobalization=false` → `-extra` variants.
   - `ContainerFamily` appended to the tag; ignored when `ContainerBaseImage` is set.
   - `ContainerImageTag` default `latest` since .NET 8; `ContainerRepository` default `AssemblyName`.
   - `ContainerPort` inferred from `ASPNETCORE_URLS`, `ASPNETCORE_HTTP_PORTS`, `ASPNETCORE_HTTPS_PORTS` "read from your base image".
   - `ContainerUser` default: rootless `app` (by user ID) on Linux for .NET 8+ Microsoft images; `APP_UID`.
   - `ContainerWorkingDirectory` default `/app`. `RUN` commands cannot be emulated.
   - `ContainerRegistry` empty → local daemon; `ContainerArchiveOutputPath` → `.tar.gz`; `LocalRegistry`.
5. **Containerize an app with dotnet publish** — https://learn.microsoft.com/en-us/dotnet/core/containers/sdk-publish (ms.date 2026-05-27)
   - "The .NET SDK creates container images without Docker. Docker or Podman are only needed if you want to run the image locally."
   - `dotnet publish --os linux --arch x64 /t:PublishContainer`; without a running daemon: `error MSB4018: The "CreateNewImage" task failed unexpectedly`.
   - The tarball route "doesn't require a running OCI-compliant daemon".
