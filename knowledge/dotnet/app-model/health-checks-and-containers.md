---
schema: knowledge-doc/v1
type: how-to
topic: dotnet/app-model
status: draft
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12)", "health checks from the Microsoft.AspNetCore.App 10.0.12 shared framework", "SDK container publishing in .NET SDK 10.0.401", "lab: Windows 11 x64 native, offline; image build not run"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [dotnet/app-model/health-checks-deep-dive.md]
tags: [dotnet, aspnet-core, health-checks, readiness, liveness, kubernetes, ihealthcheckpublisher, shortcircuit, containers, publishcontainer, containerfamily]
ranked-sources: true
---

# Add readiness and liveness health checks and publish the service as a container image

## Summary
**TL;DR:** Register checks with `AddHealthChecks()`, tag the ones that gate traffic `ready`, and map two endpoints: `/healthz/live` that runs no check and `/healthz/ready` that runs the `ready` checks ✅[^hc]. Each probe runs its checks again, `Degraded` answers 200 unless you remap it, and a check that throws or times out reports its failure status (`Unhealthy` by default) ✅[^hc] ✅[^lab]. Then `dotnet publish /t:PublishContainer` builds an image without a Dockerfile on top of an inferred base image such as `mcr.microsoft.com/dotnet/aspnet:10.0` ✅[^config] ✅[^lab].
**Use this when:** you prepare an ASP.NET Core service for Kubernetes or a load balancer, or you want an image without writing a Dockerfile.
**Not this doc:** why each behaviour happens, the 18-request lab table, the 12 base-image cases and the offline publish trace → `dotnet/app-model/health-checks-deep-dive.md`; middleware order → `dotnet/app-model/aspnet-core-pipeline.md`.

## Goal & prerequisites
**End state:** `/healthz/live` always answers `200 Healthy` while the process runs; `/healthz/ready` answers `503 Unhealthy` until startup work is done and while a required dependency fails, then `200 Healthy`; probe requests do not run your after-routing middleware; and `dotnet publish /t:PublishContainer` produces an image named after the assembly with tag `latest` ✅[^hc] ✅[^config] ✅[^lab].

**Needs:**
- A .NET 8 or later SDK; container support is built in from SDK 8.0.200, with no NuGet package ✅[^overview]. The lab used SDK 10.0.401 ✅[^lab].
- An ASP.NET Core project (`Microsoft.NET.Sdk.Web`): health checks are in the shared framework, so no package is needed ✅[^lab].
- For the image: network access to the base image registry (`mcr.microsoft.com`) ✅[^lab]; Docker or Podman only to run the image or receive it locally ✅[^sdkpublish]. On Windows, `--os linux` also restores the Linux app host pack from NuGet ✅[^lab].

## Steps
1. **Register the checks**, tagging what gates readiness. Use a `failureStatus` only where a failure should count as `Degraded`, and a timeout on every dependency check ✅[^hc] ✅[^lab]:
   ```csharp
   builder.Services.AddSingleton<StartupHealthCheck>();          // set by a BackgroundService when startup ends
   builder.Services.AddHostedService<StartupBackgroundService>();
   builder.Services.AddHealthChecks()
       .AddCheck<StartupHealthCheck>("startup", tags: ["ready"])
       .AddCheck<DatabaseCheck>("db", tags: ["ready"], timeout: TimeSpan.FromSeconds(2))
       .AddCheck<CacheCheck>("cache", failureStatus: HealthStatus.Degraded, tags: ["ready"]);
   ```
   Inside a check, return `new HealthCheckResult(context.Registration.FailureStatus, "...")` for a failure, so the registration decides how bad it is; an explicit `HealthCheckResult.Unhealthy()` is never softened ✅[^hc] ✅[^lab].
2. **Map liveness and readiness** ✅[^hc]:
   ```csharp
   app.MapHealthChecks("/healthz/live",  new HealthCheckOptions { Predicate = _ => false }).ShortCircuit();
   app.MapHealthChecks("/healthz/ready", new HealthCheckOptions { Predicate = r => r.Tags.Contains("ready") }).ShortCircuit();
   ```
   `ShortCircuit()` skips middleware placed after `UseRouting` (authentication, your own middleware) ✅[^hc] ✅[^lab].
3. **Decide what `Degraded` means.** By default it is 200; to take a degraded instance out of rotation, remap it ✅[^hc] ✅[^lab]:
   ```csharp
   var ready = new HealthCheckOptions { Predicate = r => r.Tags.Contains("ready") };
   ready.ResultStatusCodes[HealthStatus.Degraded] = StatusCodes.Status503ServiceUnavailable;
   ```
4. **Quiet the probe logs** by setting the two health check categories to `Warning`; they then log only degraded, unhealthy or throwing checks ✅[^hc]:
   ```json
   { "Logging": { "LogLevel": {
       "Microsoft.AspNetCore.Diagnostics.HealthChecks": "Warning",
       "Microsoft.Extensions.Diagnostics.HealthChecks": "Warning" } } }
   ```
5. **Optional: push health on a timer** with an `IHealthCheckPublisher`. It runs after `Delay` (5 s) and then every `Period` (30 s, at least 1 s) ✅[^pubopts] ✅[^lab]; it does not serve the probe endpoints ✅[^lab]:
   ```csharp
   builder.Services.Configure<HealthCheckPublisherOptions>(o => o.Predicate = r => r.Tags.Contains("ready"));
   builder.Services.AddSingleton<IHealthCheckPublisher, MyPublisher>();
   ```
6. **Point the orchestrator at the endpoints**, for example a Kubernetes `readinessProbe` with `httpGet.path: /healthz/ready` ✅[^hc] and a `livenessProbe` with `httpGet.path: /healthz/live` ✅[^k8stask]. The Kubernetes docs' liveness HTTP example uses `livenessProbe.httpGet` with `path` and `port`, and HTTP readiness probes take the same fields as liveness probes ✅[^k8stask]. (Settled on 2026-12-04 by T-201 from the Kubernetes docs source, excerpts `research/_audit/t201-sources-2026-12-04/dotnet/k8s-02-probes-task.txt` and `k8s-03-http-liveness-example.txt`: this read "and a `livenessProbe` on `/healthz/live`", marked unverified ("the liveness probe YAML (YAML Ain't Markup Language) shape is from the Kubernetes docs, not opened").)
7. **Set the image properties** in the project file only where the defaults do not fit ✅[^config]:
   ```xml
   <PropertyGroup>
     <ContainerRepository>orders-api</ContainerRepository>   <!-- default: AssemblyName -->
     <ContainerImageTag>1.4.0</ContainerImageTag>              <!-- default: latest -->
     <ContainerFamily>noble-chiseled</ContainerFamily>         <!-- default: none -->
   </PropertyGroup>
   ```
8. **Publish the image** ✅[^sdkpublish]:
   ```console
   dotnet publish --os linux --arch x64 /t:PublishContainer
   dotnet publish --os linux --arch x64 /t:PublishContainer -p ContainerArchiveOutputPath=./images/orders-api.tar.gz   # no daemon needed
   dotnet publish --os linux --arch x64 /t:PublishContainer -p ContainerRegistry=<your registry>                       # push
   ```

## Verify
1. **Probes** (lab, startup task of 2 s ✅[^lab]):
   ```console
   GET /healthz/ready  (at 0.3 s)  → 503 text/plain  Unhealthy
   GET /healthz/live               → 200 text/plain  Healthy
   GET /healthz/ready  (at 2.8 s)  → 200 text/plain  Healthy
   ```
   Every response carries `Cache-Control: no-store, no-cache`, `Pragma: no-cache` and an `Expires` date of 1970 ✅[^lab].
2. **Short-circuit:** a request to a `ShortCircuit()` endpoint logs, at `Information` level from `Microsoft.AspNetCore.Routing.EndpointRoutingMiddleware`, `The endpoint 'Health checks' is being executed without running additional middleware.`, and no after-routing middleware runs ✅[^lab]. Corrected on 2026-12-04: this step said "with debug logging on"; `out-web.txt` logs the line at `Information`, so the default log level shows it.
3. **Image settings before building** (no network; lab output for a web project ✅[^lab]):
   ```console
   dotnet msbuild -t:ComputeContainerConfig -getProperty:ContainerBaseImage -getProperty:ContainerRepository -getProperty:ContainerImageTag
   → "ContainerBaseImage": "mcr.microsoft.com/dotnet/aspnet:10.0", "ContainerRepository": "hclab", "ContainerImageTag": "latest"
   ```
4. **The image:** `docker images` lists the repository and tag after a local publish ✅[^sdkpublish]. Not run in the lab (needs the `mcr.microsoft.com/dotnet/aspnet:10.0` base image).

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| A degraded instance still gets traffic | `Degraded` maps to 200 by default ✅[^hc] ✅[^lab] | Remap it in `ResultStatusCodes` (Step 3) |
| A database outage restarts every pod | Dependency checks in the liveness endpoint ✅[^hc]: every pod's liveness probe then fails together, and on a liveness failure the kubelet kills the container, which the Pod's `restartPolicy` then restarts; the Kubernetes docs warn that a wrong liveness probe can cascade into restarts and lost requests ✅[^k8sprobes]. (Settled on 2026-12-04 by T-201; this read "(restart effect, analysis, ours)", marked unverified.) | Liveness: `Predicate = _ => false`; the Kubernetes docs' pattern for back-end dependencies is a liveness probe that passes when the app itself is healthy and a readiness probe that also checks the back-ends ✅[^k8sprobes] |
| Probe hangs or times out at the orchestrator | A check waits on a dependency with no timeout ✅[^lab] | Register the check with `timeout:`; it then reports the failure status ✅[^lab] |
| `failureStatus: Degraded` has no effect | The check returns `HealthCheckResult.Unhealthy()` explicitly ✅[^hc] ✅[^lab] | Return `context.Registration.FailureStatus` |
| Database load from probes | Each probe runs every check again ✅[^hc] ✅[^lab] | Connect only, or cache the result in your check; the docs advise a quick query such as `SELECT 1` ✅[^hc] |
| Probe logs still flood after `ShortCircuit()` | Hosting, Kestrel and health check service logs are not skipped ✅[^hc] ✅[^lab] | Set the log categories to `Warning` (Step 4) |
| `ArgumentException: The Period must be greater than or equal to one second.` | `HealthCheckPublisherOptions.Period` below 1 s ✅[^pubopts] ✅[^lab] | Use 1 s or more |
| `error NU1100: Unable to resolve 'Microsoft.NETCore.App.Host.linux-x64'` | Publishing for Linux from Windows with no NuGet source ✅[^lab] | Allow the NuGet source, or `-p:UseAppHost=false` ✅[^lab] |
| `error MSB4018: The "CreateNewImage" task failed unexpectedly` with an `HttpRequestException` | The base image registry is unreachable ✅[^lab] | Allow access to the registry, or set `ContainerBaseImage` to a reachable mirror ✅[^config] |
| The same `MSB4018` when publishing locally | No running container daemon ✅[^sdkpublish] | Start Docker or Podman, or use `ContainerArchiveOutputPath` ✅[^sdkpublish] |
| Chiseled image is larger than expected | Globalization is on, so the SDK picks `-extra` ✅[^config] ✅[^lab] | Set `InvariantGlobalization=true` if the app needs no culture data ✅[^lab] |
| Need to install an OS package in the image | `RUN` is not supported by SDK publishing ✅[^config] | Custom base image or a Dockerfile ✅[^config] |

## Rollback
- Remove the `MapHealthChecks` calls and `AddHealthChecks()`; nothing else depends on them ✅[^hc].
- An image built by the SDK is removed like any other: `docker image rm <id>` ✅[^sdkpublish]; `Container*` properties only affect `PublishContainer` ✅[^config].

## Takeaways
- Keep liveness free of dependency checks: `Predicate = _ => false`. [rule-candidate]
- Give every dependency check a registration timeout. [rule-candidate]
- Map `Degraded` explicitly when the orchestrator should stop sending traffic; the default is 200.
- Treat a probe as a request that runs every selected check; size the checks for the probe rate.
- SDK container publishing needs the base image registry at build time; plan a mirror for offline build agents.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/dotnet/health-checks-2026-12-04/` ([README](../../../research/dotnet/health-checks-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, offline; project `HcLab` and `run-windows.ps1`; outputs `out-web.txt`, `out-options.txt`, `out-publisher-*.txt`, `out-container-config.txt`, `out-publish-container.txt`. [^lab]
- `dotnet/app-model/health-checks-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [Health checks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks?view=aspnetcore-10.0) — Microsoft, 2026-10-28 (updated 2026-12-03). Rank 1. Backs: Summary, Steps 1–6, Troubleshooting, Rollback. [^hc]
- [HealthCheckPublisherOptions.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/HealthChecks/HealthChecks/src/HealthCheckPublisherOptions.cs) — ASP.NET Core team, 2025. Rank 1. Backs: Step 5, Troubleshooting. [^pubopts]
- [.NET SDK container creation overview](https://learn.microsoft.com/en-us/dotnet/core/containers/overview) — Microsoft, 2025-01-07. Rank 1. Backs: Goal & prerequisites. [^overview]
- [Containerize a .NET app reference](https://learn.microsoft.com/en-us/dotnet/core/containers/publish-configuration) — Microsoft, 2026-08-04. Rank 1. Backs: Summary, Step 7, Troubleshooting, Rollback. [^config]
- [Containerize an app with dotnet publish](https://learn.microsoft.com/en-us/dotnet/core/containers/sdk-publish) — Microsoft, 2026-05-27. Rank 1. Backs: Goal & prerequisites, Step 8, Verify 4, Troubleshooting, Rollback. [^sdkpublish]
- [Liveness, Readiness, and Startup Probes (kubernetes/website source)](https://github.com/kubernetes/website/blob/d1d4cc6b9a60eb78e6943a64cea4b2da99ae0f4f/content/en/docs/concepts/workloads/pods/probes.md) — Kubernetes project, living (commit d1d4cc6 of 2026-12-04, opened 2026-12-04). Rank 1. Backs: Troubleshooting (a failing liveness probe: the kubelet kills the container, subject to the restart policy, lines 49–50 and 194–197; the cascading-failure caution, lines 55–66; liveness versus readiness with back-end dependencies, lines 138–142); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/k8s-01-probes-concept.txt`. [^k8sprobes]
- [Configure Liveness, Readiness and Startup Probes (kubernetes/website source)](https://github.com/kubernetes/website/blob/d1d4cc6b9a60eb78e6943a64cea4b2da99ae0f4f/content/en/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes.md) — Kubernetes project, living (commit d1d4cc6 of 2026-12-04, opened 2026-12-04). Rank 1. Backs: Step 6 (the liveness HTTP probe, lines 110–125, with the example `pods/probe/http-liveness.yaml` lines 13–16; HTTP readiness configuration identical to liveness, lines 374–375); excerpts `research/_audit/t201-sources-2026-12-04/dotnet/k8s-02-probes-task.txt`, `k8s-03-http-liveness-example.txt`. [^k8stask]

## Related
- `dotnet/app-model/health-checks-deep-dive.md` — every lab case, the base-image matrix and the offline publish trace.
- `dotnet/app-model/aspnet-core-pipeline.md` — middleware order and routing.
- `dotnet/app-model/host-configuration-options-and-logging.md` — hosted services and log filtering.
- `dotnet/app-model/tracing-metrics-and-diagnostic-tools.md` — traces and metrics for the same service.
