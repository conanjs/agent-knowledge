---
schema: deep-dive/v1
topic: dotnet/app-model
status: draft
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12) with health checks from the Microsoft.AspNetCore.App 10.0.12 shared framework", "SDK container publishing in .NET SDK 10.0.401 (Microsoft.NET.Build.Containers in the SDK)", "lab: Windows 11 x64 native, offline; no image built"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: dotnet/app-model/health-checks-and-containers.md, on: 2026-12-04 }
tags: [dotnet, aspnet-core, health-checks, readiness, liveness, kubernetes, ihealthcheckpublisher, shortcircuit, containers, publishcontainer, containerfamily, chiseled]
ranked-sources: true
---

# Health checks and SDK container publishing in .NET: deep dive

## Summary
**TL;DR:** `AddHealthChecks()` registers checks and `MapHealthChecks(path, options)` exposes a subset of them as an HTTP (Hypertext Transfer Protocol) endpoint. Each request runs the selected checks again, with no timer and no cache ✅[^hc] ✅[^lab], and reports the worst result: `Healthy` and `Degraded` give HTTP 200, `Unhealthy` gives 503, unless `ResultStatusCodes` says otherwise ✅[^hc] ✅[^lab]. A check that throws or times out gets its registration's failure status (`Unhealthy` by default); an explicit result is never changed ✅[^hc] ✅[^lab]. An `IHealthCheckPublisher` adds a timer: first run after 5 s, then every 30 s ✅[^pubopts] ✅[^lab]. The .NET SDK (software development kit) builds a container image with `dotnet publish /t:PublishContainer` and no Dockerfile; it picks the base image from the project (`aspnet:10.0` for a web app, `runtime-deps` when self-contained, `-extra` for chiseled images unless globalization is invariant) ✅[^config] ✅[^lab], and it fetches that base image from the registry while building ✅[^lab].
**Use this when:** you add liveness and readiness endpoints for an orchestrator, decide what a `Degraded` result should do, see probe noise in logs, push health to a monitoring system, or publish an ASP.NET Core service as an image without a Dockerfile.
**Depth:** the check registration and report model; endpoint options (filter, status codes, writer, cache headers); failure status, exceptions and per-check timeouts; when checks run (probe versus publisher, defaults and validation); readiness versus liveness; logs and `ShortCircuit()`; the SDK's container properties and base-image inference for 12 property sets; what `PublishContainer` prints with no network; a lab of 18 requests and 2 timed publisher runs (defaults, and Delay 1 s with Period 2 s). Corrected on 2026-12-04: this said "3 timed publisher runs"; the lab has two publisher outputs, `out-publisher-fast.txt` and `out-publisher-default.txt`.

## 1. Mental model

**Analogy:** health checks are a building's front desk answering "can I send visitors up?". The desk does not keep a log book; every time someone asks, it phones each office on its list right then (the checks) and answers with the worst reply it gets. Two different questions get two different lists: "is anyone at the desk at all?" (liveness: phone nobody) and "are the offices open for visitors?" (readiness: phone the offices that must be ready). A publisher is a caretaker who, on his own schedule, phones the offices and reports to head office.

SDK container publishing is a removal company that packs your published files into a standard crate (an OCI (Open Container Initiative) image) on top of a base crate it fetches from Microsoft's registry; no Dockerfile is needed, but the base crate is.

| Term | Plain meaning | Example |
|---|---|---|
| Health check | A class (`IHealthCheck`) or delegate that returns `Healthy`, `Degraded` or `Unhealthy` ✅[^hc] | `AddCheck("self", () => HealthCheckResult.Healthy())` |
| Health report | All results of one run; overall status = worst entry ✅[^hc] | `Unhealthy` if any entry is `Unhealthy` |
| Failure status | Status a registration reports when its check throws or returns `context.Registration.FailureStatus` ✅[^hc] | `failureStatus: HealthStatus.Degraded` |
| Liveness | "Has the process crashed and must it be restarted?" ✅[^hc] | `/healthz/live` with `Predicate = _ => false` |
| Readiness | "Is the app ready to receive requests?" ✅[^hc] | `/healthz/ready` with checks tagged `ready` |
| Publisher | `IHealthCheckPublisher`: runs checks on a timer and pushes the report ✅[^hc] | Delay 5 s, Period 30 s ✅[^pubopts] |
| Base image | The image the SDK layers your app on ✅[^config] | `mcr.microsoft.com/dotnet/aspnet:10.0` |
| Container family | A suffix appended to the base image tag ✅[^config] | `noble-chiseled` → `10.0-noble-chiseled-extra` ✅[^lab] |
| Chiseled image | A distroless Ubuntu-based .NET image variant (no shell or package manager) ✅[^chiseled]: the .NET images repository describes Ubuntu Chiseled images as distroless, with only the packages .NET needs, a non-root user by default, no package manager and no shell ✅[^chiseled]. (Settled on 2026-12-04 by T-201; this was marked unverified ("not on the cited pages").) | `aspnet:10.0-noble-chiseled` |

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```text
GET /healthz/ready   (startup task still running)  → 503 text/plain "Unhealthy"
GET /healthz/live    (Predicate = _ => false)        → 200 text/plain "Healthy"
GET /healthz/ready   (2.5 s later)                   → 200 text/plain "Healthy"
GET /healthz/degraded                                → 200 text/plain "Degraded"
GET /healthz/degraded-503 (ResultStatusCodes[Degraded] = 503) → 503 "Degraded"

dotnet msbuild -t:ComputeContainerConfig            → ContainerBaseImage = mcr.microsoft.com/dotnet/aspnet:10.0
                                                       ContainerRepository = hclab, ContainerImageTag = latest
```

## 2. Concept architecture

```
                 ┌───────────────── one process ─────────────────────────────────────────┐
 orchestrator    │ Kestrel → middleware → UseRouting → (ShortCircuit skips the rest) →    │
 GET /healthz/x ─┼─► health check endpoint (HealthCheckOptions: Predicate, ResultStatus-  │
                 │   Codes, ResponseWriter, AllowCachingResponses)                        │
                 │        │ CheckHealthAsync(predicate)                                   │
                 │        ▼                                                               │
                 │   HealthCheckService ── runs every selected registration (concurrently)│
                 │        ▲                  each: name, factory, failure status, tags,   │
                 │        │                  timeout                                      │
                 │   HealthCheckPublisherHostedService (only if an IHealthCheckPublisher  │
                 │        is registered): Delay, then every Period → PublishAsync(report) │
                 └────────────────────────────────────────────────────────────────────────┘

 dotnet publish /t:PublishContainer
   ComputeContainerBaseImage → ComputeContainerConfig (names, tags, labels, command)
   → publish app → CreateNewImage: fetch base manifest from registry → add app layer
   → push to local daemon | ContainerRegistry | ContainerArchiveOutputPath (.tar.gz)
```
The target names come from the SDK's `Microsoft.NET.Build.Containers.targets` (SDK 10.0.401) and the `CreateNewImage` stack in the lab output ✅[^lab].

## 3. How it works

### 3.1 Registration and the report
1. `AddHealthChecks()` registers the health check services; `AddCheck<T>(name, failureStatus, tags)`, `AddCheck(name, delegate)`, `AddTypeActivatedCheck` and `Add(new HealthCheckRegistration(...))` add checks ✅[^hc].
2. With no check registered, the app counts as healthy if it answers at the endpoint ✅[^hc].
3. The overall `HealthReport.Status` is the worst entry: any `Unhealthy` → `Unhealthy`; else any `Degraded` → `Degraded`; else `Healthy` ✅[^hc]. The lab's `/healthz` (9 checks, some degraded, some throwing) answered `503 Unhealthy` ✅[^lab]. Corrected on 2026-12-04: this said "10 checks"; `HcLab/Program.cs` registers 9 and `out-web.txt` shows 9 "Running health check" lines for `/healthz`.
4. The checks of one run run concurrently: `DefaultHealthCheckService` starts each registration with `Task.Run` and awaits them with `Task.WhenAll` ✅[^hcsvc]. In the lab log the starts and ends interleave (for example `slow` started before `throws` finished), and the whole run took about 515 ms, the length of the one 500 ms timeout ✅[^lab]. Corrected on 2026-12-04: this said "the lab log shows all ten started before any finished"; `out-web.txt` shows `startup` and `self` finishing before `counter` started, and the run has 9 checks.

### 3.2 The endpoint and its options
`MapHealthChecks(path, HealthCheckOptions)` maps an endpoint ✅[^hc]. Options:
- `Predicate`: which registrations run; `null` runs all ✅[^hc]. `_ => false` runs none and answers `Healthy` ✅[^hc] ✅[^lab].
- `ResultStatusCodes`: status → HTTP code, default `Healthy=200, Degraded=200, Unhealthy=503` ✅[^hc] ✅[^lab].
- `ResponseWriter`: default writes the overall status as plain text ✅[^hc]; the lab saw `text/plain` bodies `Healthy`, `Degraded`, `Unhealthy` ✅[^lab].
- `AllowCachingResponses`: default `false`, so the middleware sets `Cache-Control`, `Expires` and `Pragma` ✅[^hc]. In the lab the values were `no-store, no-cache`, `Thu, 01 Jan 1970 00:00:00 GMT` and `no-cache`; with `true` none of the three was sent ✅[^lab].

`UseHealthChecks` puts the same logic in the middleware pipeline at a fixed place; `MapHealthChecks` makes it an endpoint, so endpoint features such as `RequireAuthorization`, `RequireHost` and `RequireCors` apply ✅[^hc].

### 3.3 Failure status, exceptions and timeouts
1. A registration's failure status is `Unhealthy` when left `null` ✅[^hc] ✅[^lab] (`options` mode printed `FailureStatus=Unhealthy`).
2. If `CheckHealthAsync` throws, the entry gets the failure status, the exception, and the exception message as description ✅[^hc]. Lab: `throws` → `Unhealthy`, description `database connection refused (simulated)`, exception `InvalidOperationException`, HTTP 503; `throws-as-degraded` (`failureStatus: Degraded`) → `Degraded`, HTTP 200 ✅[^lab].
3. The failure status applies only to a throw or to `context.Registration.FailureStatus`; an explicit result stays as returned ✅[^hc]. Lab: `HealthCheckResult.Unhealthy(...)` with `failureStatus: Degraded` stayed `Unhealthy` (503); `new HealthCheckResult(context.Registration.FailureStatus, ...)` became `Degraded` (200) ✅[^lab].
4. A registration can carry a timeout. A 3 s check registered with `timeout: 500 ms` was cancelled after about 505 ms and reported `Unhealthy`, description `A timeout occurred while running check.`, exception `TaskCanceledException` ✅[^lab]. The registration's default timeout printed as `-00:00:00.0010000` (`Timeout.InfiniteTimeSpan`, no limit) ✅[^lab].

### 3.4 When checks run: probes and the publisher
1. "Health checks don't run on a timer by default"; each endpoint request runs every check it includes ✅[^hc]. Lab: three requests to `/healthz/count` returned `runs` 2, 3, 4 (run 1 was the earlier `/healthz` request) ✅[^lab].
2. When an `IHealthCheckPublisher` is in the container, a hosted service runs the checks periodically and calls `PublishAsync` ✅[^hc].
3. `HealthCheckPublisherOptions`: `Delay` 5 s (once, at startup), `Period` 30 s, `Timeout` 30 s, `Predicate` `null` = all checks ✅[^hc] ✅[^pubopts] ✅[^lab]. Lab with defaults: publishes at 5.1 s and 35.1 s after process start ✅[^lab].
4. Validation: `Period` below 1 s or infinite throws `ArgumentException` ("The Period must be greater than or equal to one second."), an infinite `Delay` throws, an infinite `Timeout` is accepted ✅[^pubopts] ✅[^lab].
5. The publisher does not feed the endpoint: with Delay 1 s and Period 2 s, the publisher ran the counter at 1.1 s (#1) and 3.1 s (#2), and an HTTP request at 3.2 s ran it again (#3) ✅[^lab].
6. `Delay` and `Period` can also be set per `HealthCheckRegistration` ✅[^hc]; a registration created without them has both `null` ✅[^lab].

### 3.5 Readiness and liveness
The docs' pattern: a `StartupHealthCheck` singleton tagged `ready`, set by a `BackgroundService` when startup work ends; `/healthz/ready` filters on the `ready` tag, `/healthz/live` uses `Predicate = _ => false` ✅[^hc]. Before startup completes, ready answers `Unhealthy`; live always answers `Healthy` ✅[^hc]. Lab with a 2 s startup task: ready 503 at 0.3 s, live 200 at 0.3 s, ready 200 at 2.8 s ✅[^lab]. In Kubernetes, the same split lets the orchestrator tell "running but not ready" from "failed" ✅[^hc]; Kubernetes stops routing traffic on a failing readiness probe and restarts the container on a failing liveness probe ✅[^k8sprobes]. More exactly: on a readiness failure the kubelet marks the container not ready and the EndpointSlice controller removes the Pod's IP address from the matching Services; on a liveness failure the kubelet kills the container, and the Pod's `restartPolicy` decides the restart ✅[^k8sprobes]. (Settled on 2026-12-04 by T-201 from the Kubernetes docs source, excerpt `research/_audit/t201-sources-2026-12-04/dotnet/k8s-01-probes-concept.txt`: this was marked unverified ("Kubernetes docs not opened").)

### 3.6 Logs and `ShortCircuit()`
1. Log categories: `Microsoft.AspNetCore.Diagnostics.HealthChecks` (middleware) and `Microsoft.Extensions.Diagnostics.HealthChecks` (service); at `Warning` they log only degraded, unhealthy or throwing checks ✅[^hc].
2. Lab log levels from `DefaultHealthCheckService`: a healthy result at `Debug` (event 103), `Degraded` at `Warning` (103), `Unhealthy` at `Error` (103), a throw at `Error` (104) ✅[^lab].
3. `app.MapHealthChecks(...).ShortCircuit()` runs the endpoint inside routing, so middleware after `UseRouting` does not run ✅[^hc]. It does not suppress server hosting logs, middleware before `UseRouting`, or health check service logs ✅[^hc].
4. Lab, same check with and without `ShortCircuit()`: with it, the after-routing middleware line disappeared, but Kestrel's `Connection id … accepted/started`, the hosting `Request starting`/`Request finished` lines, the before-routing middleware and the health check service logs all remained; routing added two `Information` lines of its own (`EndpointRoutingMiddleware[4]` "is being executed without running additional middleware" and `[5]` "has been executed…") in place of `EndpointMiddleware` "Executing endpoint"/"Executed endpoint" ✅[^lab].

### 3.7 SDK container publishing: what the SDK computes
1. Container support is built into the SDK from 8.0.200; a web project is publishable and container-enabled by default, a console app needs `EnableSdkContainerSupport` ✅[^overview]. Lab: `EnableSdkContainerSupport = true`, `IsPublishable = true` with no property set ✅[^lab].
2. `dotnet publish /t:PublishContainer` and `-p PublishProfile=DefaultContainer` do the same ✅[^overview].
3. Base image inference: self-contained → `runtime-deps`; ASP.NET Core → `aspnet`; else `runtime`; tag = the TFM (target framework moniker) number ✅[^config]. musl RIDs (runtime identifiers) → `alpine`; `InvariantGlobalization=false` → `-extra` variants ✅[^config]. `ContainerFamily` is appended to the tag and ignored when `ContainerBaseImage` is set ✅[^config]. Lab results are in §4.2 ✅[^lab].
4. Names: `ContainerRepository` defaults to `AssemblyName` ✅[^config] (lab: `HcLab` → `hclab`, lower-cased ✅[^lab]); `ContainerImageTag` defaults to `latest` from .NET 8 ✅[^config] ✅[^lab]; `ContainerWorkingDirectory` defaults to `/app` ✅[^config] (lab: `/app/` ✅[^lab]).
5. Command: framework-dependent → `dotnet /app/HcLab.dll`; self-contained or AOT (ahead-of-time compiled) → `/app/HcLab` ✅[^lab].
6. Values that come from the base image are empty before the build: `ContainerUser` and `@(ContainerPort)` were empty in every lab variant ✅[^lab]. The docs say the default user on .NET 8+ Microsoft Linux images is the rootless `app` user, referenced by its ID (`APP_UID`), and the port is inferred from `ASPNETCORE_URLS`, `ASPNETCORE_HTTP_PORTS` or `ASPNETCORE_HTTPS_PORTS` read from the base image ✅[^config]. That the .NET 8+ images set `ASPNETCORE_HTTP_PORTS=8080` and UID 1654 ✅[^ddocker] ✅[^port8080]: the Linux `runtime-deps` Dockerfiles, which `runtime` and then `aspnet` build on, set `APP_UID=1654` and `ASPNETCORE_HTTP_PORTS=8080` in all 13 .NET 10 variants for amd64 at the 10.0.12 release commit, and in the 8.0 and 9.0 Ubuntu Noble ones (other 8.0 and 9.0 variants, other architectures and the Windows images were not checked) ✅[^ddocker]. The 10.0 Noble image creates the user `app` with that UID, and the 10.0 `noble-chiseled` image also runs as `USER $APP_UID` ✅[^ddocker]. The .NET 8 breaking-change notes record the move of the default port from 80 to 8080 with the new `ASPNETCORE_HTTP_PORTS` variable ✅[^port8080], and the new non-root `app` user ✅[^appuser]. The images were not pulled. (Settled on 2026-12-04 by T-201 from the dotnet-docker and dotnet/docs sources, excerpts `research/_audit/t201-sources-2026-12-04/dotnet/images-01` to `images-09`: this was marked unverified ("image not pulled, page not opened").)
7. Default labels: `org.opencontainers.image.created`, `.authors`, `.version`, `.base.name`, plus `net.dot.runtime.majorminor` and `net.dot.sdk.version` ✅[^config] ✅[^lab] (the lab output leaves the creation-time label out on purpose, so `created` is backed by the page only).

### 3.8 What `PublishContainer` does with no network
1. The SDK needs no Docker to build an image; Docker or Podman only run it, or receive it by default ✅[^sdkpublish]. Destinations: local daemon (default), `ContainerRegistry`, or `ContainerArchiveOutputPath` (a `.tar.gz`, no daemon) ✅[^config] ✅[^sdkpublish].
2. The docs' command `dotnet publish --os linux --arch x64 /t:PublishContainer` on Windows with no package source failed at restore: `error NU1100: Unable to resolve 'Microsoft.NETCore.App.Host.linux-x64 (= 10.0.12)'` ✅[^lab]. The Windows x64 SDK install used here carries only the `win-x64` app host pack: in that SDK 10.0.401 install (per user, `%LOCALAPPDATA%\Microsoft\dotnet`), `packs` holds `Microsoft.AspNetCore.App.Ref`, `Microsoft.NETCore.App.Host.win-x64`, `Microsoft.NETCore.App.Ref` and `Microsoft.WindowsDesktop.App.Ref`, all 10.0.12, and no other `Microsoft.NETCore.App.Host.*` folder exists under the dotnet root; the NuGet global packages folder does not exist either ✅[^rerun] (`t200-rerun/out/n1-packs.txt:6–22`). (Settled on 2026-12-04 by the T-200 re-run: this sentence read "The Windows SDK carries only the `win-x64` app host pack", marked unverified, "seen in the SDK's `packs` folder, not saved in the lab output"; it is now scoped to the one install listed.)
3. With `-p:UseAppHost=false`, restore and publish succeeded (`HcLab.dll`, `.deps.json`, `.runtimeconfig.json`, no `HcLab` executable), then `CreateNewImage` failed with `MSB4018`: `HttpRequestException … (127.0.0.1:9)` from `Registry.GetImageManifestAsync` → `DefaultManifestOperations.GetAsync` ✅[^lab]. So the first network call is the base image manifest, and no archive was written ✅[^lab]. Image build: **not run** (needs the `mcr.microsoft.com/dotnet/aspnet:10.0` base image).

## 4. Worked examples

### 4.1 18 requests against one app (lab `out-web.txt` ✅[^lab])

| Request | Checks run | Status | Body | Why |
|---|---|---|---|---|
| `/healthz/ready` at 0.3 s | `startup` | 503 | Unhealthy | Startup task still running |
| `/healthz/live` | none | 200 | Healthy | `Predicate = _ => false` |
| `/healthz/ready` at 2.8 s | `startup` | 200 | Healthy | Task done at 2.1 s |
| `/healthz` | all 9 (corrected on 2026-12-04 from "all 10") | 503 | Unhealthy | Worst entry wins |
| `/healthz/degraded` | `degraded` | 200 | Degraded | Default codes |
| `/healthz/degraded-503` | `degraded` | 503 | Degraded | `ResultStatusCodes[Degraded] = 503` |
| `/healthz/throws` | `throws` | 503 | JSON: Unhealthy, exception message | Failure status `null` → Unhealthy |
| `/healthz/throws-degraded` | `throws-as-degraded` | 200 | JSON: Degraded | Failure status Degraded |
| `/healthz/explicit` | `explicit-unhealthy` | 503 | JSON: Unhealthy | Explicit result is kept |
| `/healthz/failure-status` | `uses-failure-status` | 200 | JSON: Degraded | Returned `context.Registration.FailureStatus` |
| `/healthz/slow` | `slow` (3 s, timeout 500 ms) | 503 | JSON: "A timeout occurred while running check." | Timeout → failure status |
| `/healthz/count` ×3 | `counter` | 200 ×3 | runs 2, 3, 4 | Runs on every request |
| `/healthz/plain` | `self` | 200 | Healthy | Cache headers set |
| `/healthz/cache` | `self` | 200 | Healthy | `AllowCachingResponses = true`: no cache headers |
| `/healthz/plain` (Connection: close) | `self` | 200 | Healthy | Full middleware pipeline logged |
| `/healthz/sc` (Connection: close) | `self` | 200 | Healthy | `ShortCircuit()`: after-routing middleware skipped |

### 4.2 Base image for 12 property sets (lab `out-container-config.txt` ✅[^lab])

| Properties passed to `HcLab` (web, `net10.0`) | `ContainerBaseImage` computed |
|---|---|
| none | `mcr.microsoft.com/dotnet/aspnet:10.0` |
| `ContainerFamily=noble-chiseled` | `…/aspnet:10.0-noble-chiseled-extra` |
| `ContainerFamily=noble-chiseled`, `InvariantGlobalization=true` | `…/aspnet:10.0-noble-chiseled` |
| `ContainerFamily=alpine` | `…/aspnet:10.0-alpine` |
| `ContainerRuntimeIdentifier=linux-musl-x64` | `…/aspnet:10.0-alpine` |
| `ContainerRuntimeIdentifier=linux-arm64` | `…/aspnet:10.0` |
| `RuntimeIdentifier=linux-x64`, `SelfContained=true` | `…/runtime-deps:10.0` |
| the same + `InvariantGlobalization=true` | `…/runtime-deps:10.0` |
| `RuntimeIdentifier=linux-x64`, `PublishAot=true` | `…/runtime-deps:10.0-noble-chiseled-extra` |
| `ContainerBaseImage=…/aspnet:10.0-noble-chiseled`, `ContainerFamily=alpine` | `…/aspnet:10.0-noble-chiseled` (family ignored) |
| `ContainerRepository=my-api`, `ContainerImageTag=1.2.3` | `…/aspnet:10.0`; repository `my-api`, tag `1.2.3` |
| `ContainerRepository=My Api` | `…/aspnet:10.0`; repository became `my-api`, exit 0 |

## 5. Reference & invariants

| Setting | Default | Source |
|---|---|---|
| `HealthCheckOptions.ResultStatusCodes` | Healthy 200, Degraded 200, Unhealthy 503 | ✅[^hc] ✅[^lab] |
| `HealthCheckOptions.AllowCachingResponses` | `false` (no-cache headers set) | ✅[^hc] ✅[^lab] |
| `HealthCheckOptions.Predicate` | `null` (all checks) | ✅[^hc] ✅[^lab] |
| Registration failure status | `null` → `Unhealthy` | ✅[^hc] ✅[^lab] |
| Registration timeout | infinite | ✅[^lab] |
| `HealthCheckPublisherOptions.Delay` | 5 s, once; must not be infinite | ✅[^pubopts] ✅[^lab] |
| `HealthCheckPublisherOptions.Period` | 30 s; ≥ 1 s, not infinite | ✅[^pubopts] ✅[^lab] |
| `HealthCheckPublisherOptions.Timeout` | 30 s; infinite allowed | ✅[^pubopts] ✅[^lab] |
| `ContainerBaseImage` (web, framework-dependent) | `mcr.microsoft.com/dotnet/aspnet:<TFM>` | ✅[^config] ✅[^lab] |
| `ContainerRepository` | `AssemblyName` (lower-cased in the lab) | ✅[^config] ✅[^lab] |
| `ContainerImageTag` | `latest` (.NET 8+) | ✅[^config] ✅[^lab] |
| `ContainerWorkingDirectory` | `/app` | ✅[^config] ✅[^lab] |
| `ContainerRuntimeIdentifier` | the build's RID, else `linux-<SDK arch>` | ✅[^lab] |
| `ContainerUser`, `ContainerPort` | from the base image (`APP_UID`, `ASPNETCORE_*` variables) | ✅[^config] |
| Destination | local daemon; `ContainerRegistry`; `ContainerArchiveOutputPath` | ✅[^config] ✅[^sdkpublish] |

Invariants:
- An explicit result is never rewritten by the failure status ✅[^hc] ✅[^lab].
- An endpoint never reuses the publisher's report; each request runs its checks ✅[^hc] ✅[^lab].
- `ShortCircuit()` skips only middleware after routing ✅[^hc] ✅[^lab].
- The SDK always needs the base image from a registry to build an image ✅[^lab].

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "`Degraded` takes the instance out of rotation" | It returns 200 by default ✅[^hc] ✅[^lab]; map it to 503 with `ResultStatusCodes` if it should |
| "Probes read a cached status" | Each probe runs the checks again ✅[^hc] ✅[^lab]; a costly check on a 1 s probe runs once a second; the docs warn database queries can overload the database ✅[^hc] |
| "Adding a publisher makes probes cheap" | The endpoint still runs its own checks ✅[^lab] |
| "`failureStatus: Degraded` softens every failure" | Only throws, timeouts and `context.Registration.FailureStatus` results ✅[^hc] ✅[^lab] |
| A hanging dependency check with no timeout | The probe waits for it; a registration timeout turns it into the failure status ✅[^lab] |
| Dependency checks in the liveness endpoint | A database outage would restart healthy pods; keep liveness check-free ✅[^hc]. The restart consequence follows from Kubernetes: every pod's liveness probe fails together, the kubelet kills each failing container and the Pod's `restartPolicy` restarts it, and the docs warn that a wrong liveness probe can cascade into restarts under load; their pattern for back-end dependencies is a liveness probe that passes when the app itself is healthy and a readiness probe that also checks the back-ends ✅[^k8sprobes]. (Settled on 2026-12-04 by T-201; this read "(the restart consequence, analysis, ours)", marked unverified.) |
| "`ShortCircuit()` silences probe logs" | Hosting, Kestrel and health check service logs stay; routing even adds two Information lines ✅[^hc] ✅[^lab]. Set the two log categories to `Warning` ✅[^hc] |
| `RequireHost("*:5001")` as a security boundary | The Host header can be spoofed; add `RequireAuthorization` or check `Connection.LocalPort` ✅[^hc] |
| "SDK publishing works offline" | It fetches the base image manifest first ✅[^lab]; on Windows the docs' `--os linux` command also needs the Linux app host pack from NuGet ✅[^lab] |
| "Chiseled means `noble-chiseled`" | With globalization on, the SDK picks `noble-chiseled-extra` ✅[^config] ✅[^lab] |
| The docs' AOT base image | The reference page names `nightly/runtime-deps` with a `jammy-chiseled-aot` variant ✅[^config]; SDK 10.0.401 computed `runtime-deps:10.0-noble-chiseled-extra` for `PublishAot=true` ✅[^lab]. The page text is older than the SDK's behaviour (analysis, ours) ⚠️ unverified |
| "An invalid repository name fails" | The page says other characters cause an error ✅[^config]; `My Api` became `my-api` with exit 0 in the lab ✅[^lab] |
| Need a `RUN` step (install a package, add a user) | Not possible with SDK publishing; build a custom base image or use a Dockerfile ✅[^config] |

| Choice | Gains | Costs |
|---|---|---|
| `MapHealthChecks` | Per-endpoint auth, host, CORS, short-circuit ✅[^hc] | Runs after routing |
| `UseHealthChecks` | Fixed position in the pipeline, any path on a port ✅[^hc] | No endpoint metadata |
| Probe-driven checks | No extra timer; fresh result ✅[^hc] | Check cost × probe rate |
| Publisher | Push model, own schedule ✅[^hc] | Does not serve probes ✅[^lab] |
| SDK container publishing | No Dockerfile, inferred base image, non-root by default ✅[^config] ✅[^sdkpublish] | No `RUN`; base image must be reachable ✅[^config] ✅[^lab] |

## References
- `research/dotnet/health-checks-2026-12-04/` ([README](../../../research/dotnet/health-checks-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, `Microsoft.AspNetCore.App` 10.0.12, offline: project `HcLab`, `run-windows.ps1`; outputs `out-options.txt`, `out-web.txt`, `out-publisher-fast.txt`, `out-publisher-default.txt`, `out-container-config.txt`, `out-publish-container.txt`. [^lab]
- `research/dotnet/health-checks-2026-12-04/t200-rerun/` ([README](../../../research/dotnet/health-checks-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04 on the same machine and SDK (`dotnet --info` identical to the lab's): `run-t200.ps1` lists the SDK's `packs` folder, every `Microsoft.NETCore.App.Host.*` folder under the dotnet root and the NuGet global packages folder; output `out/n1-packs.txt`. Backs: §3.8. [^rerun]
- [Health checks in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/host-and-deploy/health-checks?view=aspnetcore-10.0) — Microsoft, 2026-10-28 (updated 2026-12-03). Rank 1. Backs: Summary, §1, §3.1–3.6, §5, §6. [^hc]
- [DefaultHealthCheckService.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/HealthChecks/HealthChecks/src/DefaultHealthCheckService.cs) — ASP.NET Core team, living (opened 2026-12-04). Rank 1. Backs: §3.1. [^hcsvc]
- [HealthCheckPublisherOptions.cs, release/10.0](https://github.com/dotnet/aspnetcore/blob/release/10.0/src/HealthChecks/HealthChecks/src/HealthCheckPublisherOptions.cs) — ASP.NET Core team, 2025. Rank 1. Backs: Summary, §1, §3.4, §5. [^pubopts]
- [.NET SDK container creation overview](https://learn.microsoft.com/en-us/dotnet/core/containers/overview) — Microsoft, 2025-01-07. Rank 1. Backs: §3.7. [^overview]
- [Containerize a .NET app reference](https://learn.microsoft.com/en-us/dotnet/core/containers/publish-configuration) — Microsoft, 2026-08-04. Rank 1. Backs: Summary, §1, §3.7, §3.8, §5, §6. [^config]
- [Containerize an app with dotnet publish](https://learn.microsoft.com/en-us/dotnet/core/containers/sdk-publish) — Microsoft, 2026-05-27. Rank 1. Backs: §3.8, §5, §6. [^sdkpublish]
- [Ubuntu Chiseled + .NET (dotnet-docker documentation)](https://github.com/dotnet/dotnet-docker/blob/f5e48d530e5b86baebb87e555673fa074b5ee3f1/documentation/ubuntu-chiseled.md) — .NET team, 2026 (commit f5e48d5 of 2026-09-08, the 10.0.401 SDK / 10.0.12 runtime update; opened 2026-12-04). Rank 1. Backs: §1 (chiseled image: distroless, minimal packages, non-root user by default, no package manager, no shell, lines 1–11); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/chiseled-01-ubuntu-chiseled.txt`. [^chiseled]
- [runtime-deps 10.0 Ubuntu Noble Dockerfile (dotnet-docker)](https://github.com/dotnet/dotnet-docker/blob/f5e48d530e5b86baebb87e555673fa074b5ee3f1/src/runtime-deps/10.0/noble/amd64/Dockerfile) — .NET team, 2026 (commit f5e48d5 of 2026-09-08, the 10.0.401 SDK / 10.0.12 runtime update; opened 2026-12-04). Rank 1. Backs: §3.7 item 6 (`APP_UID=1654`, `ASPNETCORE_HTTP_PORTS=8080`, lines 3–9; user `app` created with that UID, lines 25–33). The same commit's `runtime-deps/10.0/noble-chiseled` (lines 44–57, `USER $APP_UID`), `runtime/10.0/noble` and `aspnet/10.0/noble` (line 20, `FROM` the 10.0.12 image below), `runtime-deps/8.0/noble` and `runtime-deps/9.0/noble` (lines 3–9), and the table of all 13 `runtime-deps/10.0/*/amd64` Dockerfiles are in excerpts `research/_audit/t201-sources-2026-12-04/dotnet/images-01` to `images-06` and `images-09-runtime-deps-10.0-all-linux.txt`. [^ddocker]
- [Breaking change: Default ASP.NET Core port changed from 80 to 8080 (dotnet/docs source)](https://github.com/dotnet/docs/blob/f513795f04edb537bf69455627736ac5c6eb3d93/docs/core/compatibility/containers/8.0/aspnet-port.md) — Microsoft, 2023-07-12 (main at commit f513795 of 2026-12-03, opened 2026-12-04). Rank 1. Backs: §3.7 item 6 (lines 8–10, 22–24); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/images-07-breaking-change-port-8080.txt`. [^port8080]
- [Breaking change: New non-root 'app' user in Linux images (dotnet/docs source)](https://github.com/dotnet/docs/blob/f513795f04edb537bf69455627736ac5c6eb3d93/docs/core/compatibility/containers/8.0/app-user.md) — Microsoft, 2023-07-12 (main at commit f513795 of 2026-12-03, opened 2026-12-04). Rank 1. Backs: §3.7 item 6 (lines 15–21); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/images-08-breaking-change-app-user.txt`. [^appuser]
- [Liveness, Readiness, and Startup Probes (kubernetes/website source)](https://github.com/kubernetes/website/blob/d1d4cc6b9a60eb78e6943a64cea4b2da99ae0f4f/content/en/docs/concepts/workloads/pods/probes.md) — Kubernetes project, living (commit d1d4cc6 of 2026-12-04, opened 2026-12-04). Rank 1. Backs: §3.5 (readiness failure removes the Pod from Services' EndpointSlices, lines 77–80 and 198–199; liveness failure kills the container, subject to the restart policy, lines 49–50 and 194–197), §6 (the cascading-failure caution, lines 55–66; liveness versus readiness with back-end dependencies, lines 138–142); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/k8s-01-probes-concept.txt`. [^k8sprobes]

## Related
- `dotnet/app-model/health-checks-and-containers.md` — the how-to distilled from this deep dive.
- `dotnet/app-model/aspnet-core-pipeline.md` — middleware order, routing and short-circuiting.
- `dotnet/app-model/host-configuration-options-and-logging.md` — hosted services, log levels and categories.
- `dotnet/app-model/tracing-metrics-and-diagnostic-tools.md` — the other half of operating a service: traces and metrics.
- `dotnet/lab-setup.md` — the offline lab and the .NET 11 container used elsewhere.
