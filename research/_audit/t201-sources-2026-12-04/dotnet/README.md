# T-201 .NET source excerpts (2026-12-04)

**What.** The sources that settle the 10 .NET claims of `research/_audit/t200-plan-2026-12-04/README.md` §4 (the B list: claims settled by reading a source, no lab run). Each `.txt` file is one source file at a pinned ref, with its URL, the date read, the lines quoted and the exact lines, numbered as in the source.

**Why.** T-201: these claims were marked unverified in the PR #61 docs because the pages behind them had not been opened.

**How.**
- learn.microsoft.com pages were not fetched (the brief says they answer HTTP 429 to automated reads); the same text was read from the docs' GitHub repositories at their `main` branch, pinned to the commit of the day: `dotnet/AspNetCore.Docs` at `12c347e4e3ae7df993c8fe5910358a6b81aa3e9c` (2026-12-03T21:56:53Z) and `dotnet/docs` at `f513795f04edb537bf69455627736ac5c6eb3d93` (2026-12-03T22:22:49Z).
- ASP.NET Core source: `dotnet/aspnetcore` at tag `v10.0.12` (commit `cb21a42eafcd44cc35fad48d99dc82ff7512ce2f`, 2026-08-19), the runtime version the labs used.
- .NET images: `dotnet/dotnet-docker` at commit `f5e48d530e5b86baebb87e555673fa074b5ee3f1` (2026-09-08, "Update .NET 10.0 to 10.0.401 SDK / 10.0.12 Runtime"), the commit that matches the labs' SDK and runtime. `main` (`8923201e30a4cabe722aee6236d045a38c7e414e`, 2026-12-01) has the same `runtime-deps/10.0/noble` Dockerfile; its `aspnet` and `runtime` images are at 10.0.15.
- Kubernetes docs: `kubernetes/website` at `d1d4cc6b9a60eb78e6943a64cea4b2da99ae0f4f` (2026-12-04T08:17:06Z). The pod-lifecycle page now points to the "Liveness, Readiness, and Startup Probes" concept page for probe details, so that page is the one quoted.
- Fetch standard: `whatwg/fetch` at `d6b1dec85d149401525a3b0f16fe1022a8733218` (2026-11-30T07:36:32Z), file `fetch.bs`.
- Refs came from `gh api repos/<repo>/commits/main` and `gh api repos/dotnet/aspnetcore/git/ref/tags/v10.0.12`; files from `https://raw.githubusercontent.com/<repo>/<ref>/<path>` with `curl`. `make-excerpts.py` writes the excerpts from those files: `python -I make-excerpts.py <folder of fetched files> .`. The fetched full files are not committed (they are public at the pinned refs).
- No downloads beyond these text files; no lab was run.

## Claims and results

| # | Doc and claim (before) | Result | Excerpts |
|---|---|---|---|
| C1 | `knowledge/dotnet/app-model/grpc-and-signalr-deep-dive.md` §3.5 item 5: "Why the server-side abort is treated as a final close is not explained on the pages read" (unverified) | ✅ The source explains it. `Context.Abort()` → `HubConnectionContext.Abort()` sets `_allowReconnect = false` (also turns off stateful reconnect); on disconnect the server sends `CloseMessage` with `AllowReconnect` = that flag (no error, false → `CloseMessage.Empty`); the .NET client sets `Stopping` on a close message with `AllowReconnect` false and then completes the close (`Disconnected`, `Closed`) instead of `ReconnectAsync`. The docs pages (`dotnet-client.md` "Handle lost connection", `hubs.md`) stay silent: a search of both for `Abort` and `AllowReconnect` found only `hubs.md` lines 89 and 96 (the `ConnectionAborted` token and "Aborts the connection."). Lab match: `research/dotnet/grpc-signalr-2026-12-04/out-signalr.txt:79–83` | `signalr-01` … `signalr-08` |
| C2 | `knowledge/dotnet/app-model/grpc-and-signalr.md` Edge cases, `Context.Abort()` row, Why: "Not explained on the pages read" (unverified) | ✅ Same source as C1 | `signalr-01` … `signalr-06` |
| C3 | `knowledge/dotnet/app-model/health-checks-and-containers.md` Step 6: "a `livenessProbe` on `/healthz/live`" (unverified: the YAML shape not opened) | ✅ The task page's liveness HTTP probe uses `livenessProbe.httpGet` with `path` and `port`; HTTP readiness configuration is identical to liveness | `k8s-02`, `k8s-03` |
| C4 | `health-checks-and-containers.md` Troubleshooting, "A database outage restarts every pod": restart effect (unverified, analysis) | ✅ On a liveness failure the kubelet kills the container, subject to the restart policy; the docs warn that a wrong liveness probe can cascade into restarts; for back-end dependencies they advise a liveness probe that passes when the app itself is healthy and a readiness probe that also checks back-ends. That every pod restarts follows because every pod runs the same failing check | `k8s-01`, `aspnet-docs-health-checks` |
| C5 | `knowledge/dotnet/app-model/health-checks-deep-dive.md` §3.5: "Kubernetes stops routing traffic on a failing readiness probe and restarts the container on a failing liveness probe" (unverified) | ✅ Readiness failure: container marked not ready, the EndpointSlice controller removes the Pod's IP from matching Services; liveness failure: the kubelet kills the container and the restart policy decides the restart (the doc now says so) | `k8s-01`, `k8s-02` |
| C6 | `health-checks-deep-dive.md` §6, "Dependency checks in the liveness endpoint": restart consequence (unverified, analysis) | ✅ As C4 | `k8s-01`, `aspnet-docs-health-checks` |
| C7 | `health-checks-deep-dive.md` §1 terms: "Chiseled image: a distroless Ubuntu-based .NET image variant (no shell or package manager)" (unverified) | ✅ The dotnet-docker docs call Ubuntu Chiseled images distroless, with minimal packages, a non-root user by default, no package manager and no shell | `chiseled-01`, `images-02` |
| C8 | `health-checks-deep-dive.md` §3.7 item 6: "the .NET 8+ images set `ASPNETCORE_HTTP_PORTS=8080` and UID 1654" (unverified) | ✅ `runtime-deps/10.0/noble` sets `APP_UID=1654` and `ASPNETCORE_HTTP_PORTS=8080` and creates user `app` with that UID; `noble-chiseled` runs as `USER $APP_UID`; `runtime` builds on `runtime-deps`, `aspnet` on `runtime`; all 13 Linux `runtime-deps/10.0/*/amd64` Dockerfiles at the 10.0.12 commit set both values, and so do `runtime-deps/8.0/noble` and `9.0/noble` (the other 8.0 and 9.0 variants, other architectures and the Windows images were not checked); the .NET 8 breaking-change notes record port 80 → 8080 and the `app` user. Images not pulled | `images-01` … `images-09` |
| C9 | `knowledge/dotnet/app-model/web-security-deep-dive.md` §4.1 step 2: preflight with `ACRM: DELETE` answered `204`, allow methods `PUT`; "Blocks: `DELETE` not listed" (unverified, no browser run) | ✅ By the Fetch standard: the response passes the CORS check (its `Access-Control-Allow-Origin` is the request's origin, `research/dotnet/web-security-2026-12-04/out-cors.txt:22`); `DELETE` is not in `Access-Control-Allow-Methods` and not a CORS-safelisted method, so CORS-preflight fetch returns a network error, which HTTP fetch returns before the actual request. Settled from the standard, not from a browser | `cors-01` |
| C10 | `knowledge/dotnet/app-model/web-security-middleware.md` Edge cases, `RequireCors(p => …)` row, Why: "The inline policy is built when the endpoint is mapped" (analysis, unverified) | ✅ `RequireCors(Action<CorsPolicyBuilder>)` runs the delegate and `Build()` inside the call (line 60), then adds the convention (lines 62–65); `Build()` throws `InvalidOperationException` for any origin plus credentials, so the throw happens before the convention is added. Lab match: `research/dotnet/web-security-2026-12-04/out-cors.txt:31` | `cors-02`, `cors-03`, `cors-04` |

## Files

| File | Source | Lines quoted |
|---|---|---|
| `signalr-01-DefaultHubCallerContext.txt` | aspnetcore v10.0.12 `src/SignalR/server/Core/src/Internal/DefaultHubCallerContext.cs` | 39–40 |
| `signalr-02-HubConnectionContext.txt` | aspnetcore v10.0.12 `src/SignalR/server/Core/src/HubConnectionContext.cs` | 46, 84–88, 155–156, 494–512 |
| `signalr-03-HubConnectionHandler.txt` | aspnetcore v10.0.12 `src/SignalR/server/Core/src/HubConnectionHandler.cs` | 216–217, 239–256 |
| `signalr-04-CloseMessage.txt` | aspnetcore v10.0.12 `src/SignalR/common/SignalR.Common/src/Protocol/CloseMessage.cs` | 14–27, 39–46 |
| `signalr-05-HubProtocol-spec.txt` | aspnetcore v10.0.12 `src/SignalR/docs/specs/HubProtocol.md` | 485–487 |
| `signalr-06-HubConnection-client.txt` | aspnetcore v10.0.12 `src/SignalR/clients/csharp/Client.Core/src/HubConnection.cs` | 1661–1675, 1746–1767, 2149–2150 |
| `signalr-07-docs-dotnet-client.txt` | AspNetCore.Docs `aspnetcore/signalr/dotnet-client.md` | 5, 45–52, 124 |
| `signalr-08-docs-hubs.txt` | AspNetCore.Docs `aspnetcore/signalr/hubs.md` | 96 |
| `k8s-01-probes-concept.txt` | kubernetes/website `content/en/docs/concepts/workloads/pods/probes.md` | 2, 16–17, 39–40, 43–50, 55–66, 77–80, 110–119, 138–142, 192–199 |
| `k8s-02-probes-task.txt` | kubernetes/website `content/en/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes.md` | 2, 110–125, 342–349, 374–379 |
| `k8s-03-http-liveness-example.txt` | kubernetes/website `content/en/examples/pods/probe/http-liveness.yaml` | 1–21 |
| `aspnet-docs-health-checks.txt` | AspNetCore.Docs `aspnetcore/host-and-deploy/health-checks.md` | 6, 19, 204–209 |
| `chiseled-01-ubuntu-chiseled.txt` | dotnet-docker `documentation/ubuntu-chiseled.md` | 1–11 |
| `images-01-runtime-deps-noble.txt` | dotnet-docker `src/runtime-deps/10.0/noble/amd64/Dockerfile` | 1–9, 25–33 |
| `images-02-runtime-deps-noble-chiseled.txt` | dotnet-docker `src/runtime-deps/10.0/noble-chiseled/amd64/Dockerfile` | 44–57 |
| `images-03-aspnet-noble.txt` | dotnet-docker `src/aspnet/10.0/noble/amd64/Dockerfile` | 1, 20 |
| `images-04-runtime-noble.txt` | dotnet-docker `src/runtime/10.0/noble/amd64/Dockerfile` | 1, 20 |
| `images-05-runtime-deps-8.0-noble.txt` | dotnet-docker `src/runtime-deps/8.0/noble/amd64/Dockerfile` | 1–9 |
| `images-06-runtime-deps-9.0-noble.txt` | dotnet-docker `src/runtime-deps/9.0/noble/amd64/Dockerfile` | 1–9 |
| `images-07-breaking-change-port-8080.txt` | dotnet/docs `docs/core/compatibility/containers/8.0/aspnet-port.md` | 2–4, 8–10, 22–24 |
| `images-08-breaking-change-app-user.txt` | dotnet/docs `docs/core/compatibility/containers/8.0/app-user.md` | 2–4, 15–21 |
| `images-09-runtime-deps-10.0-all-linux.txt` | dotnet-docker, all 13 `src/runtime-deps/10.0/*/amd64/Dockerfile` | the `APP_UID` and `ASPNETCORE_HTTP_PORTS` line of each |
| `cors-01-fetch-preflight.txt` | whatwg/fetch `fetch.bs` | 582–584, 5723, 5845–5866, 7025, 7083–7084, 7091–7094, 7104–7115, 7271–7303 |
| `cors-02-RequireCors.txt` | aspnetcore v10.0.12 `src/Middleware/CORS/src/Infrastructure/CorsEndpointConventionBuilderExtensions.cs` | 47–67 |
| `cors-03-CorsPolicyBuilder-Build.txt` | aspnetcore v10.0.12 `src/Middleware/CORS/src/Infrastructure/CorsPolicyBuilder.cs` | 224–236 |
| `cors-04-Resources-resx.txt` | aspnetcore v10.0.12 `src/Middleware/CORS/src/Resources.resx` | 120–122 |
| `make-excerpts.py` | the script that wrote the files above | — |

## Limits

- No browser ran the CORS preflight (C9); the Fetch standard settles what a conforming browser does.
- No image was pulled (C8); the values are from the Dockerfiles at the release commit.
- Stateful reconnect (C1) is named in the source but was not used in the lab.
