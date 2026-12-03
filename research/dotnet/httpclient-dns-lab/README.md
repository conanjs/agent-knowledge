# HttpClient behind a slow DNS server, and the resilience rate limiter (tracker item T-21)

Checks the DNS caveats and the standard resilience handler's rate limiter described in `knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md`. Run on 2026-12-03 in Linux containers on a Windows 11 x64 host. Other jobs shared the machine, so no times are claimed: every result is a count or an outcome, and every wait in the probes is a fixed pause chosen by the probe, not a measurement.

## Versions

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Docker Desktop 29.9.2 (linux/amd64) |
| Image | `mcr.microsoft.com/dotnet/sdk:10.0`, digest `sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (created 2026-12-02): SDK 10.0.404, runtime 10.0.15, Ubuntu 24.04.5 LTS, glibc 2.39 |
| Packages (rate limiter only) | `Microsoft.Extensions.Http.Resilience` 11.0.1 with Polly.Core, Polly.Extensions and Polly.RateLimiting 8.4.2: 13 packages restored from nuget.org into the lab's own `NUGET_PACKAGES` folder; `dotnet nuget verify --all` exited 0 for each, with an author and a repository signature |

## Set-up

- `src/dnsd.cs`: a small authoritative DNS server written for the lab (UDP 53), so no DNS server image was downloaded. It answers an A query with the address set for the name (TTL 1 s), an AAAA query with no data, and other names with NXDOMAIN. A name can be put on hold: its queries are then answered only when the probe calls `/release` on the control port (8053), which also ends the hold. It counts the queries it received and answered per name.
- `src/web.cs`: two copies, `web1` (10.203.21.11) and `web2` (10.203.21.12), answer `/who` with their name and the client's port on port 80 and count the TCP connections accepted and the requests served there; `/stats` and `/reset` on port 8080 are not counted.
- `src/dnsprobe.cs`: the DNS probe (scenarios below), run with `/etc/resolv.conf` replaced by `resolv.conf` (`nameserver 10.203.21.53`, `options timeout:30 attempts:1`), so glibc asks only the lab server and waits up to 30 s for a held answer.
- `src/rlprobe.cs`: the rate-limiter probe, with its own Kestrel server on 127.0.0.1 (`/hold` answers only when the probe opens a gate, `/fail` answers 500, `/ok` 200), run with `--network none`.
- `run.sh`: the exact build, run and clean-up commands. Containers were named `r1203-w3-t21-*` on the network `r1203-w3-t21-net` (10.203.21.0/24) and removed afterwards.

## Results

| Scenario | Output | Result |
|---|---|---|
| `stale` | `out/dnsprobe.txt` | `new HttpClient()`: request 1 → `web1`; DNS changed to `web2` (TTL 1 s), 3 s later the same client → `web1`, same client port, still 1 A query; a new `HttpClient` → `web2`, 2 A queries |
| `lifetime` | same | `PooledConnectionLifetime` 2 s: after the change and 3 s → `web2`, new port, 2 A queries |
| `factory` | same | default primary handler printed `SocketsHttpHandler PooledConnectionLifetime=00:00:02` (`HandlerLifetime` 2 s); after the change and 3 s a new `CreateClient` → `web2`, and the old client 1 → `web2` with a new connection and a third A query |
| `factory-custom-primary` | same | `ConfigurePrimaryHttpMessageHandler(() => new SocketsHttpHandler())` printed `PooledConnectionLifetime=-00:00:00.0010000`; new `CreateClient` → `web2`; old client 1 → `web1`, same port, no new query |
| `timeout` | same | `Timeout` 1 s, answer held: `TaskCanceledException: The request was canceled due to the configured HttpClient.Timeout of 1 seconds elapsing.` → inner `TimeoutException`; at that moment `answered=0 pending=2` |
| `token` | same | token cancelled after 1 s, answer held: `TaskCanceledException: A task was canceled.`, no `TimeoutException`; `answered=0 pending=2` |
| `connect-timeout` | same | `ConnectTimeout` 1 s, `Timeout` infinite, answer held: 6 s later `ended: False`, `answered=0 pending=2`; after release `TaskCanceledException: The operation was canceled.` → inner `TimeoutException: A connection could not be established within the configured ConnectTimeout.`; `web1` still accepted 1 connection, 0 requests |
| `pending-release-1s` | same | request 1 cancelled by its token after 1 s; answer released 1 s later: `web1` 1 connection, 0 requests; request 2 on the same client → `web1`, still 1 A query, 1 connection, 1 request |
| `pending-release-8s` | same | released 8 s after the cancellation: `web1` 1 connection, 0 requests; request 2 → `web1` after a second lookup (2 A queries) on a second connection |
| `pending-infinite` | `out/dnsprobe-pending-infinite.txt` | with `DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION=-1`, released 8 s after the cancellation: request 2 reused the late connection, 1 A query |
| `serialized` | `out/dnsprobe.txt` | client X (token 1 s) left its `slow.lab.test` lookup held; client Z (own handler) resolved `api.lab.test` meanwhile; client Y (own handler) for `slow.lab.test`: 3 s after it started `ended=False` and the server had still received only X's 2 queries; after release Y's 2 queries arrived and Y reached `web1` |
| `defaults-1050` | `out/rlprobe.txt` | default options `PermitLimit=1000 QueueLimit=0`; 1,050 concurrent calls to `/hold`: server saw 1,000, 50 failed with `Polly.RateLimiting.RateLimiterRejectedException: The operation could not be executed because it was rejected by the rate limiter.` (`RetryAfter=null`, no inner exception); after the gate opened, `HTTP 200 x1000`; log events `OnRateLimiterRejected` from `d-standard//Standard-RateLimiter` at Error x50 |
| `permit2-queue0` | same | 5 calls: 3 rejected, 2 served |
| `permit2-queue2` | same | 6 calls: 2 rejected, 4 served (2 waited in the queue while the gate was shut) |
| `order-retry-holds-permit` | same | `PermitLimit` 1: call A to `/fail` still running after its first attempt; call B to `/ok` rejected, `/ok` seen 0 times; A ended `HTTP 500` after 4 attempts; call C afterwards `HTTP 200` |
| `per-client-name` | same | `PermitLimit` 1, client `n1` holding its permit: a second `CreateClient("n1")` rejected, `CreateClient("n2")` → `HTTP 200` |

Every scenario ran in at least two passes with the same counts and outcomes; the earlier passes are not kept here (the rate-limiter probe then printed assembly versions instead of package versions, and the first DNS pass had the `factory` scenario only). Building `rlprobe.cs` against Polly.RateLimiting 8.4.2 with `RateLimiterRejectedException.TelemetrySource` failed with `error CS1061: 'RateLimiterRejectedException' does not contain a definition for 'TelemetrySource'`, so the probe does not print it.

Not run: the same checks natively on Windows, because pointing the Windows resolver at the lab DNS server would change the host's network settings.
