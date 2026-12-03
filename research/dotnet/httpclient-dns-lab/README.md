# HttpClient behind a slow DNS server, and the resilience rate limiter (tracker items T-21 and T-193)

> Tracker note: this work ran as item T-171 on the 2026-12-03 Windows round branch and was renumbered T-193 when that branch merged with main, which had its own T-171. Raw logs, scripts and container names (for example `r1203-w3-t171-*`) keep the old number.

Checks the DNS caveats and the standard resilience handler's rate limiter described in `knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md`. Run on 2026-12-03 in Linux containers on a Windows 11 x64 host, and the DNS probe also natively on that host (tracker item T-193, section [Native Windows run](#native-windows-run-t-193)). Other jobs shared the machine, so no times are claimed: every result is a count or an outcome, and every wait in the probes is a fixed pause chosen by the probe, not a measurement.

## Versions

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, Docker Desktop 29.9.2 (linux/amd64) |
| Image | `mcr.microsoft.com/dotnet/sdk:10.0`, digest `sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (created 2026-12-02): SDK 10.0.404, runtime 10.0.15, Ubuntu 24.04.5 LTS, glibc 2.39 |
| Native Windows run (DNS probe only) | Windows 11 x64 native (Smart App Control off): Windows 11 Pro 10.0.26300, .NET SDK 10.0.401, runtime 10.0.12, PowerShell 7.6.9 for the run script |
| Packages (rate limiter only) | `Microsoft.Extensions.Http.Resilience` 11.0.1 with Polly.Core, Polly.Extensions and Polly.RateLimiting 8.4.2: 13 packages restored from nuget.org into the lab's own `NUGET_PACKAGES` folder; `dotnet nuget verify --all` exited 0 for each, with an author and a repository signature |

## Set-up

- `src/dnsd.cs`: a small authoritative DNS server written for the lab (UDP 53), so no DNS server image was downloaded. It answers an A query with the address set for the name (TTL 1 s), an AAAA query with no data, and other names with NXDOMAIN. A name can be put on hold: its queries are then answered only when the probe calls `/release` on the control port (8053), which also ends the hold. It counts the queries it received and answered per name. Added for T-193: `DNSD_BIND` (optional) binds one address instead of all; each received query is logged with its DNS ID and source port, and every log line also goes to stdout with a clock time (for ordering only); on Windows it turns off `SIO_UDP_CONNRESET` (see the native run), and a failed receive is logged instead of ending the receive loop.
- `src/web.cs`: two copies, `web1` (10.203.21.11) and `web2` (10.203.21.12), answer `/who` with their name and the client's port on port 80 and count the TCP connections accepted and the requests served there; `/stats` and `/reset` on port 8080 are not counted. Added for T-193: `BIND_IP` (optional) binds one address instead of all.
- `src/dnsprobe.cs`: the DNS probe (scenarios below), run with `/etc/resolv.conf` replaced by `resolv.conf` (`nameserver 10.203.21.53`, `options timeout:30 attempts:1`), so glibc asks only the lab server and waits up to 30 s for a held answer. Added for T-193, with the container defaults unchanged: `LAB_DNS_IP`, `LAB_WEB1_IP` and `LAB_WEB2_IP` override the addresses; on Windows the header prints whether `ws2_32.dll` exports `GetAddrInfoExCancel` and the default proxy instead of `resolv.conf`; `DNSPROBE_SCENARIO_PAUSE_MS` adds a fixed pause before each scenario; `connect-timeout` and `serialized` wait a fixed 6 s and 3 s instead of returning early when the call ends (the same in the container, where the call did not end), and `connect-timeout` says `ended before release` when that is so; and the opt-in scenario `dns-direct` calls `Dns.GetHostAddressesAsync` without `HttpClient`: lookup X of the held name with a token cancelled after 1 s, then lookup Y of the same name with no token and lookup Z of `api.lab.test`.
- `src/rlprobe.cs`: the rate-limiter probe, with its own Kestrel server on 127.0.0.1 (`/hold` answers only when the probe opens a gate, `/fail` answers 500, `/ok` 200), run with `--network none`.
- `run.sh`: the exact build, run and clean-up commands. Containers were named `r1203-w3-t21-*` on the network `r1203-w3-t21-net` (10.203.21.0/24) and removed afterwards; the T-193 container runs (step 3b) used `r1203-w3-t171-*` and the same image digest.
- `run-native-elevated.ps1` and `repro-udp-connreset.ps1`: the native Windows run and the reproduction of the dnsd bug it found (below).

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
| `dns-direct` (T-193) | `out/dnsprobe-linux-dns-direct-pass1.txt`, `-pass2.txt` | `Dns.GetHostAddressesAsync("slow.lab.test", token)`, token cancelled after 1 s: 3 s after it started `ended=False`, `answered=0 pending=2`; Z resolved `api.lab.test` → `10.203.21.12` meanwhile; Y (same name, no token) 3 s after it started `ended=False` and the server still had only X's 2 queries; after release Y's 2 queries arrived, with new DNS IDs, and Y → `10.203.21.11` |
| `defaults-1050` | `out/rlprobe.txt` | default options `PermitLimit=1000 QueueLimit=0`; 1,050 concurrent calls to `/hold`: server saw 1,000, 50 failed with `Polly.RateLimiting.RateLimiterRejectedException: The operation could not be executed because it was rejected by the rate limiter.` (`RetryAfter=null`, no inner exception); after the gate opened, `HTTP 200 x1000`; log events `OnRateLimiterRejected` from `d-standard//Standard-RateLimiter` at Error x50 |
| `permit2-queue0` | same | 5 calls: 3 rejected, 2 served |
| `permit2-queue2` | same | 6 calls: 2 rejected, 4 served (2 waited in the queue while the gate was shut) |
| `order-retry-holds-permit` | same | `PermitLimit` 1: call A to `/fail` still running after its first attempt; call B to `/ok` rejected, `/ok` seen 0 times; A ended `HTTP 500` after 4 attempts; call C afterwards `HTTP 200` |
| `per-client-name` | same | `PermitLimit` 1, client `n1` holding its permit: a second `CreateClient("n1")` rejected, `CreateClient("n2")` → `HTTP 200` |

Every scenario ran in at least two passes with the same counts and outcomes; the earlier passes are not kept here (the rate-limiter probe then printed assembly versions instead of package versions, and the first DNS pass had the `factory` scenario only). Building `rlprobe.cs` against Polly.RateLimiting 8.4.2 with `RateLimiterRejectedException.TelemetrySource` failed with `error CS1061: 'RateLimiterRejectedException' does not contain a definition for 'TelemetrySource'`, so the probe does not print it.

`out/dnsprobe-linux-recheck.txt` is the default DNS scenarios rerun in the container on 2026-12-03 with the programs as changed for T-193: every scenario line matches `out/dnsprobe.txt` except the client ports and the order of the concurrent A and AAAA lines in the `serialized` DNS log.


## Native Windows run (T-193)

Windows 11 x64 native (Smart App Control off), 2026-12-03: the same DNS programs, built with .NET SDK 10.0.401 and run on runtime 10.0.12. On Windows, .NET resolves a name with `GetAddrInfoExW`, and the DNS Client service (`Dnscache`) sends the queries, so the lab DNS server sees that service's queries, not the probe's.

### Set-up

- **Resolver path.** `run-native-elevated.ps1`, run once from an elevated PowerShell (V approved the rule on 2026-12-03), recorded `Get-DnsClientNrptRule` (empty), added one Name Resolution Policy Table (NRPT) rule, namespace `.lab.test` with name server `127.203.21.53`, cleared the DNS Client cache, ran the probes, and in a `finally` block removed exactly that rule and recorded `Get-DnsClientNrptRule` again (empty, `NRPT rules for .lab.test left: 0`); no interface DNS setting was changed. A preflight `[System.Net.Dns]::GetHostAddresses('check.lab.test')` returned `127.203.21.11` through the rule. Everything is in `out/run-native-windows.log`.
- **Addresses.** dnsd on UDP `127.203.21.53:53`; the SharedAccess service holds UDP `0.0.0.0:53`, but a socket bound to one loopback address still receives that address's datagrams. `web1` on `127.203.21.11` and `web2` on `127.203.21.12`, ports 80 and 8080.
- **Cache.** The DNS Client service caches answers (glibc in the container does not), so the probe paused a fixed 2 s before each scenario (`DNSPROBE_SCENARIO_PAUSE_MS=2000`) to let the previous scenario's entries (TTL 1 s) expire, and the script cleared the cache before each probe run. After each probe run the script listed the cache entries for `*lab.test` and checked with a direct query (`Resolve-DnsName check.lab.test -Server 127.203.21.53 -DnsOnly`) that dnsd still answered: all six checks answered `127.203.21.11`.
- **Outputs.** `out/dnsprobe-windows-pass1.txt` and `-pass2.txt` (default scenarios), `out/dnsprobe-windows-pending-infinite-pass1.txt` and `-pass2.txt`, `out/dnsprobe-windows-dns-direct-pass1.txt` and `-pass2.txt`, and dnsd's own log with every query's DNS ID and source port, `out/dnsd-windows.log`.

### Results

Both passes gave the same outcomes. The query counts at a given moment differ by one or two between the passes in `token`, `pending-release-1s` and `pending-release-8s`, where a resend of the DNS Client falls on either side of a probe pause.

| Scenario | Windows 11 native | Linux container (`out/dnsprobe.txt`) |
|---|---|---|
| `stale` | same client → `web1`, same client port, no new query; new `HttpClient` → `web2`; dnsd `A=2 AAAA=1` (the second lookup sent no AAAA query) | same outcomes, `A=2 AAAA=2` |
| `lifetime` | `PooledConnectionLifetime` 2 s → `web2`, new port; `A=2 AAAA=1` | same, `A=2 AAAA=2` |
| `factory` | new `CreateClient` → `web2`; old client 1 → `web2` on a new connection with no third query: `A=2 AAAA=1` | old client 1 → `web2` after a third query, `A=3 AAAA=3` |
| `factory-custom-primary` | old client 1 → `web1`, same port, no new query | same |
| `timeout` | same exception, inner `TimeoutException`; at that moment `A=2 AAAA=2 answered=0 pending=4`; after release `web1` 1 connection, 0 requests | `answered=0 pending=2`; same after release |
| `token` | `TaskCanceledException: A task was canceled.`, no `TimeoutException`; after release `web1` 1 connection, 0 requests | same |
| `connect-timeout` | 6 s later `ended: True`, before the release: `TaskCanceledException: The operation was canceled.` → inner `TimeoutException: A connection could not be established within the configured ConnectTimeout.`; dnsd then held `A=4`, one query (ID `8d3f`) sent 4 times; after release the DNS Client also asked for AAAA, and `web1` accepted 0 connections | `ended: False` until the release, then the same exception; `web1` 1 connection, 0 requests |
| `pending-release-1s` | `web1` 1 connection, 0 requests; request 2 on the same client used it, no new query | same |
| `pending-release-8s` | one A query (ID `4608`) sent 5 times before the release; after release `web1` **0** connections; request 2 made a new lookup (`A=5` → `A=6`) and opened the only connection | `web1` 1 connection, 0 requests; request 2 made a second lookup and a second connection |
| `pending-infinite` | A and AAAA sent 5 times each before the release; request 2 reused the late connection with no new query | same outcome |
| `serialized` | Z resolved `api.lab.test` at once; Y 3 s after it started `ended=False`, `A=4 AAAA=3 pending=7`; every `slow.lab.test` A query carried ID `fa40` from one source port and every AAAA ID `8296`, so Y's lookup added no A query of its own; after release Y → `web1`, no further query | Y's 2 queries arrived only after the release |
| `dns-direct` | X with its 1 s token: 3 s after it started `ended=True status=Canceled -> System.Threading.Tasks.TaskCanceledException: A task was canceled.`, while dnsd still held `A=3 AAAA=3` (2 IDs); Z → `127.203.21.12` at once; Y 3 s after it started `ended=False`, `A=4 AAAA=4`, still only X's 2 IDs; after release Y → `127.203.21.11` | X `ended=False` 3 s after it started; Y sent no query until X's were answered, then 2 queries with new IDs (`out/dnsprobe-linux-dns-direct-pass1.txt`, `-pass2.txt`) |

What the lab DNS server saw from the DNS Client service, in `out/dnsd-windows.log`:
- It sent an unanswered query again with the same DNS ID and source port, and went on doing so after .NET had given the lookup up (`connect-timeout`, `pending-release-8s`, X in `dns-direct`).
- A second lookup of a name that had a query outstanding added no query with a new ID; it ended when the answers to the outstanding IDs were released (`serialized`, Y in `dns-direct`). Another name resolved at once.
- `Get-DnsClientCache` right after the preflight lookup listed the A answer with `TimeToLive` 1 and the empty AAAA answer (shown as `::`) with `TimeToLive` 5. This fits the second lookup in `stale`, `lifetime` and `factory` sending only an A query, and the old `factory` client reaching `web2` with no query just after the new client's lookup.

### The first native run, discarded

The first elevated run (outputs kept as `out/windows-run1-dnsd.log`, `out/windows-run1-dnsprobe-pass1.txt` and `-pass2.txt`) lost its DNS server partway. In its `timeout` scenario dnsd answered all 4 held copies of the DNS Client's 2 queries at the release. The likely trigger: a duplicate answer reached a source port the DNS Client had already closed; on a UDP socket, Windows reports the resulting ICMP Port Unreachable as `WSAECONNRESET` on a later receive ([recvfrom function](https://learn.microsoft.com/en-us/windows/win32/api/winsock/nf-winsock-recvfrom), read from its source in the `MicrosoftDocs/sdk-api` repository), and dnsd's receive loop, then a fire-and-forget task, ended without a trace. The reproduction below shows that this trigger alone stops the old dnsd from receiving. From the `token` scenario on, dnsd logged no received query while its HTTP control port kept working, so every later lookup waited on a server that no longer read its socket and ended with `No such host is known.` Valid in that run: pass 1 from `stale` to `timeout`, which match the second run; pass 1 from `token` on, all of pass 2, `pending-infinite` and `dns-direct` are not used.

`repro-udp-connreset.ps1` reproduces it without the DNS Client (2026-12-03): with the old dnsd build, a held answer sent after the client socket had closed left the next direct query unanswered (`Resolve-DnsName api.lab.test -Server 127.203.21.53 -DnsOnly -> FAILED: api.lab.test : This operation returned because the timeout period expired.`, no `recv` line in dnsd's log); with the client socket kept open, or with the fixed build, the next query was answered (`127.203.21.12`). The fix in `src/dnsd.cs`: on Windows it turns off `SIO_UDP_CONNRESET`, which "Controls whether UDP PORT_UNREACHABLE messages are reported" ([Winsock IOCTLs](https://learn.microsoft.com/en-us/windows/win32/winsock/winsock-ioctls), read from its source in the `MicrosoftDocs/win32` repository); its value `0x9800000C` is `_WSAIOW(IOC_VENDOR,12)` in `MSWSock.h` and `ws2def.h` of the Windows SDK 10.0.26100. A failed receive is now also logged instead of ending the loop. The second run, used above, had dnsd answering after every probe run.

Not run: the DNS probe in a Windows container (tracker T-193).
