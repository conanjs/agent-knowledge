# HttpClient behind a slow DNS server, and the resilience rate limiter (tracker items T-21, T-193 and T-183)

> Tracker note: this work ran as item T-171 on the 2026-12-03 Windows round branch and was renumbered T-193 when that branch merged with main, which had its own T-171. Raw logs, scripts and container names (for example `r1203-w3-t171-*`) keep the old number.

Checks the DNS caveats and the standard resilience handler's rate limiter described in `knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md`. Run on 2026-12-03 in Linux containers on a Windows 11 x64 host, and the DNS probe also natively on that host (tracker item T-193, section [Native Windows run](#native-windows-run-t-193)) and in Windows containers on that host (tracker item T-183, section [Windows container run](#windows-container-run-t-183)). Other jobs shared the machine, so no times are claimed: every result is a count or an outcome, and every wait in the probes is a fixed pause chosen by the probe, not a measurement.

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
- `run-wincontainer.sh`: the Windows container run (T-183, below), with the same `src/` programs, unchanged.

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

The DNS probe in a Windows container, not run for T-193, ran later the same day as tracker item T-183 (next section).

## Windows container run (T-183)

Windows containers on the same Windows 11 host, 2026-12-03, tracked as T-183: the same DNS programs (`src/`, unchanged), built with .NET SDK 10.0.401 and run on runtime 10.0.12 in Nano Server ltsc2025 containers under Hyper-V isolation. The Nano Server image runs its own DNS Client service (`sc query dnscache`: `STATE : 4 RUNNING`), so, as in the native run, the lab DNS server sees that service's queries, here from the probe container's address 10.203.21.100. The scenarios, the fixed pauses and the two passes are those of the native run.

### Versions

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300.9974 x64; Docker Desktop 4.96.3 (244472) installed for all users and switched to Windows containers; engine 29.9.2 windows/amd64; `docker info`: `OSType=windows Isolation=hyperv` |
| SDK image (build only) | `mcr.microsoft.com/dotnet/sdk:10.0.401-nanoserver-ltsc2025`, digest `sha256:fb909bd5c26908d9e45bae873a279695867e0270ad0a86dc84ae0e3006e80ad6`, image ID `sha256:8ffb4b6f118c…`, `os.version` 10.0.26100.33438, created 2026-09-09, 1,525,644,762 bytes (`docker images`: 1.53GB); `dotnet --version` 10.0.401, runtimes `Microsoft.NETCore.App` and `Microsoft.AspNetCore.App` 10.0.12 |
| Runtime image (dnsd, web1, web2, probe) | `mcr.microsoft.com/dotnet/aspnet:10.0.12-nanoserver-ltsc2025`, digest `sha256:763ff79841ca3a3a492ec9e59b5d00dac33a738cdee5f463b4ac195429bfbc2d`, image ID `sha256:61f16a0ed0ea…`, `os.version` 10.0.26100.33438, created 2026-09-09, 594,263,782 bytes (`docker images`: 594MB); the probe printed `runtime: .NET 10.0.12 X64 Microsoft Windows 10.0.26100`. The ASP.NET Core image rather than `dotnet/runtime`: the programs are built with `Microsoft.NET.Sdk.Web`, and their `runtimeconfig.json` asks for `Microsoft.AspNetCore.App` as well as `Microsoft.NETCore.App` |
| Isolation | Hyper-V, the engine's default: the images are ltsc2025 (build 26100), the host build 26300 |

Both exact tags existed (`windows-lab-w8-t183/manifests-before-pull.txt`, read with `docker manifest inspect` before the pull); the two images share their Nano Server layers (`windows-lab-w8-t183/pull.log`). No other image was pulled.

### Set-up

- **Build.** `run-wincontainer.sh` step 1 builds `dnsd`, `web` and `dnsprobe` in the SDK image with `--network none` (none of the three uses a NuGet package) and `src/` mounted read-only, into a `bin/` folder outside the repository.
- **The probe container's DNS server.** A first try on a nat network created with only `--subnet 10.203.21.0/24 --gateway 10.203.21.1` gave a container started with `--dns 10.203.21.53` two DNS servers, `10.203.21.1` first, then `10.203.21.53` (`windows-lab-w8-t183/explore-02-gateway-dns.txt`). The first is Docker's own resolver: on a `nat` network, Docker's Windows network driver turns on HNS (Host Network Service) internal DNS for each container endpoint unless the network was created with `com.docker.network.windowsshim.disable_gatewaydns` ([`windows.go` lines 741-749](https://github.com/moby/moby/blob/docker-v29.9.2/daemon/libnetwork/drivers/windows/windows.go#L741-L749), [`labels.go` lines 46-47](https://github.com/moby/moby/blob/docker-v29.9.2/daemon/libnetwork/drivers/windows/labels.go#L46-L47)); that resolver listens on port 53 of the network's gateway address and forwards a container's queries to the other servers in the container's list, the `--dns` ones among them ([`network_windows.go` lines 51-81 and 124-136](https://github.com/moby/moby/blob/docker-v29.9.2/daemon/libnetwork/network_windows.go#L51-L136)). Tag `docker-v29.9.2` is commit `0367cbeb49b9`, the engine's `Git commit: 0367cbe`. Through that resolver dnsd would have seen Docker's queries, not the container's DNS Client's. With `-o com.docker.network.windowsshim.disable_gatewaydns=true` on `docker network create`, the probe container's only DNS server was 10.203.21.53 (`ipconfig /all`: `DNS Servers . . . . . . . . . . . : 10.203.21.53`; `netsh interface ipv4 show dnsservers`: `Statically Configured DNS Servers:    10.203.21.53`; `windows-lab-w8-t183/explore-03-no-gateway-dns.txt` and `out/run-wincontainer.log`). Microsoft's pages list `--dns-option`, not `--dns`, among the `docker run` options Windows does not support, and document `-o com.docker.network.windowsshim.dnsservers` for a network's DNS servers ([Windows container networking](https://learn.microsoft.com/en-us/virtualization/windowscontainers/container-networking/architecture), [Advanced network options in Windows](https://learn.microsoft.com/en-us/virtualization/windowscontainers/container-networking/advanced)); `disable_gatewaydns` is in Docker's source only. The container also took the host's connection-specific DNS suffix `lan`; no `lab.test` name with `.lan` appended reached dnsd.
- **Containers.** Network `r1203-w8-t183-net` (10.203.21.0/24, gateway 10.203.21.1); `r1203-w8-t183-dns` (10.203.21.53), `-web1` (10.203.21.11) and `-web2` (10.203.21.12) from the ASP.NET Core image with `bin/` mounted read-only, at the Linux run's addresses, so the probe ran with its defaults (no `LAB_*` variables; `DNSD_BIND` and `BIND_IP` unset). `r1203-w8-t183-probe` (10.203.21.100, `--dns 10.203.21.53`) runs `ping -t localhost`; each probe run is a `docker exec` into it as the image's user, `ContainerUser`.
- **Cache.** As in the native run: `DNSPROBE_SCENARIO_PAUSE_MS=2000`, and before each probe run `ipconfig /flushdns`, as `ContainerAdministrator` (as `ContainerUser` it printed `The requested operation requires elevation.`, `windows-lab-w8-t183/explore-05-smoke.txt`). After each probe run the script listed the cache's `lab.test` entries (`ipconfig /displaydns`) and, after another flush, checked dnsd through the DNS Client with `curl http://check.lab.test:8080/stats`: all six checks reached `server=web1`, and dnsd logged no failed receive.
- **Preflight.** `curl http://check.lab.test:8080/stats` from the probe container, the name resolved by its DNS Client through dnsd, returned `server=web1 connections=0 requests=0`.
- **Other names.** The container's own Windows components also asked dnsd for `wpad`, `wpad.lan`, `settings-win.data.microsoft.com` and `v10.events.data.microsoft.com`, A queries answered NXDOMAIN (`out/dnsd-wincontainer.log` lists them); they do not change the counts of a `lab.test` name, and none fell inside the DNS logs the probe prints.
- **Outputs.** `out/dnsprobe-wincontainer-pass1.txt` and `-pass2.txt` (default scenarios), `out/dnsprobe-wincontainer-pending-infinite-pass1.txt` and `-pass2.txt`, `out/dnsprobe-wincontainer-dns-direct-pass1.txt` and `-pass2.txt`, dnsd's log `out/dnsd-wincontainer.log` (every query with its DNS ID and source port), and the run log `out/run-wincontainer.log` (every command with its output and exit code, the probe container's `ipconfig /all`, the cache listings and the checks). The trials before the run, the line-by-line comparisons and the other files are in `windows-lab-w8-t183/` ([its README](windows-lab-w8-t183/README.md)).

Commands, from Git Bash with the engine on Windows containers (`run-wincontainer.sh` holds them all, with the exact paths):

```sh
docker run --rm --name r1203-w8-t183-build --network none -v "$LAB\src:C:\lab\src:ro" -v "$WORK\bin:C:\lab\bin" \
  -e DOTNET_CLI_TELEMETRY_OPTOUT=1 -w 'C:\lab\src' mcr.microsoft.com/dotnet/sdk:10.0.401-nanoserver-ltsc2025 \
  cmd /c "dotnet --version & dotnet --list-runtimes & for %f in (dnsd web dnsprobe) do dotnet build %f.cs -c Release -o C:\lab\bin\%f"
docker network create -d nat --subnet 10.203.21.0/24 --gateway 10.203.21.1 \
  -o com.docker.network.windowsshim.disable_gatewaydns=true r1203-w8-t183-net
IMG=mcr.microsoft.com/dotnet/aspnet:10.0.12-nanoserver-ltsc2025
docker run -d --name r1203-w8-t183-dns  --network r1203-w8-t183-net --ip 10.203.21.53 -v "$WORK\bin:C:\lab\bin:ro" $IMG dotnet 'C:\lab\bin\dnsd\dnsd.dll'
docker run -d --name r1203-w8-t183-web1 --network r1203-w8-t183-net --ip 10.203.21.11 -e SERVER_NAME=web1 -v "$WORK\bin:C:\lab\bin:ro" $IMG dotnet 'C:\lab\bin\web\web.dll'
docker run -d --name r1203-w8-t183-web2 --network r1203-w8-t183-net --ip 10.203.21.12 -e SERVER_NAME=web2 -v "$WORK\bin:C:\lab\bin:ro" $IMG dotnet 'C:\lab\bin\web\web.dll'
docker run -d --name r1203-w8-t183-probe --network r1203-w8-t183-net --ip 10.203.21.100 --dns 10.203.21.53 -v "$WORK\bin:C:\lab\bin:ro" $IMG ping -t localhost
# per probe run (default scenarios, then pending-infinite with the variable at -1, then dns-direct), two passes:
docker exec -u ContainerAdministrator r1203-w8-t183-probe ipconfig /flushdns
docker exec -e DNSPROBE_SCENARIO_PAUSE_MS=2000 r1203-w8-t183-probe dotnet 'C:\lab\bin\dnsprobe\dnsprobe.dll' > out/dnsprobe-wincontainer-pass1.txt
docker exec -e DNSPROBE_SCENARIO_PAUSE_MS=2000 -e DOTNET_SYSTEM_NET_HTTP_SOCKETSHTTPHANDLER_PENDINGCONNECTIONTIMEOUTONREQUESTCOMPLETION=-1 \
  r1203-w8-t183-probe dotnet 'C:\lab\bin\dnsprobe\dnsprobe.dll' pending-infinite > out/dnsprobe-wincontainer-pending-infinite-pass1.txt
docker exec -e DNSPROBE_SCENARIO_PAUSE_MS=2000 r1203-w8-t183-probe dotnet 'C:\lab\bin\dnsprobe\dnsprobe.dll' dns-direct > out/dnsprobe-wincontainer-dns-direct-pass1.txt
# clean-up (also run on failure); the images are kept
docker rm -f r1203-w8-t183-probe r1203-w8-t183-dns r1203-w8-t183-web1 r1203-w8-t183-web2
docker network rm r1203-w8-t183-net
```

The run log ends with `containers left named r1203-w8-t183-*:` and `networks left named r1203-w8-t183-*:`, both empty.

### Results

Both passes gave the same outcomes. Their counts differ once: in `pending-release-8s`, dnsd held `A=2` at the cancellation in pass 1 and `A=1` in pass 2, where a resend of the DNS Client falls on either side of the probe's 1-s cancellation (`windows-lab-w8-t183/compare-wincontainer.txt`). The table quotes pass 1 of each run and the Linux container's `out/dnsprobe.txt`, `out/dnsprobe-pending-infinite.txt` and `out/dnsprobe-linux-dns-direct-pass1.txt`.

| Scenario | Windows container | Windows 11 native | Linux container |
|---|---|---|---|
| `stale` | same client → `server=web1`, same client port; `a new HttpClient -> server=web2`; `A=2 AAAA=0` | same outcomes; `A=2 AAAA=1` | same outcomes; `A=2 AAAA=2` |
| `lifetime` | → `web2`, new port; `A=2 AAAA=0` | same; `A=2 AAAA=1` | same; `A=2 AAAA=2` |
| `factory` | `the old client 1 again -> server=web2` on a new connection with no new query: `A=2 AAAA=0` | same; `A=2 AAAA=1` | `web2` after a third query: `A=3 AAAA=3` |
| `factory-custom-primary` | old client 1 → `web1`, same port, no new query | same | same |
| `timeout` | `The request was canceled due to the configured HttpClient.Timeout of 1 seconds elapsing.` → inner `TimeoutException`; at that moment `A=2 AAAA=0 other=0 answered=0 pending=2`; after release `web1` `connections=1 requests=0` | same; `A=2 AAAA=2 other=0 answered=0 pending=4` | same; `A=1 AAAA=1 other=0 answered=0 pending=2` |
| `token` | `TaskCanceledException: A task was canceled.`, no `TimeoutException`; `A=2 AAAA=0 … pending=2`; after release `web1` 1 connection, 0 requests | same; `A=2 AAAA=0 … pending=2` | same; `A=1 AAAA=1 … pending=2` |
| `connect-timeout` | `6 s later the call has ended: True; dns slow.lab.test A=4 AAAA=0`, one query (ID `8c34`) sent 4 times; `ended before release -> System.Threading.Tasks.TaskCanceledException: The operation was canceled. --> System.TimeoutException: A connection could not be established within the configured ConnectTimeout.`; `web1` `connections=0` | same, `A=4 AAAA=0` (ID `8d3f` sent 4 times); after release `A=4 AAAA=1`; `web1` `connections=0` | `ended: False`; after release the same exception; `web1` `connections=1 requests=0` |
| `pending-release-1s` | `web1` 1 connection, 0 requests; request 2 used it, no new query (`A=3 AAAA=0`) | same (`A=3 AAAA=1`) | same (`A=1 AAAA=1`) |
| `pending-release-8s` | one A query (ID `1b71`) sent 5 times before the release; after release `web1` `connections=0`; request 2 made a new lookup (`A=5` → `A=6`) and opened the only connection | same (ID `4608`, `A=5 AAAA=1` → `A=6`) | `web1` 1 connection, 0 requests; request 2 made a second lookup on a second connection |
| `pending-infinite` | one A query sent 5 times before the release; request 2 reused the late connection, no new query (`A=5 AAAA=0`) | same (`A=5 AAAA=5`) | same outcome (`A=1 AAAA=1`) |
| `serialized` | Z resolved `api.lab.test` at once; Y 3 s after it started `ended=False`, `A=4 AAAA=0 … pending=4`, every `slow.lab.test` query carrying ID `7968`; after release Y → `web1`, no further query | same; `A=4 AAAA=3 … pending=7`, IDs `fa40` (A) and `8296` (AAAA) | Y's 2 queries arrived only after the release |
| `dns-direct` | X: `ended=True status=Canceled -> System.Threading.Tasks.TaskCanceledException: A task was canceled.` 3 s after it started, while dnsd held `A=3 AAAA=0` (1 ID); Z → `10.203.21.12` at once; Y 3 s after it started `ended=False`, `A=4 AAAA=0`, still only X's ID; after release Y → `10.203.21.11` | same; `A=3 AAAA=3` (2 IDs), then `A=4 AAAA=4` | X `ended=False`; Y sent no query until X's were answered, then 2 queries with new IDs |

What differs from the native run, and why:
- **No AAAA query.** Every count in the container reads `AAAA=0`, and dnsd's whole log has no AAAA query; natively the DNS Client asked for AAAA as well. The probe container's only IPv6 address was link-local (`ipconfig /all`: `Link-local IPv6 Address . . . . . : fe80::…`), and Microsoft states that Windows containers attached to NAT networks do not support communicating over IPv6 ([Windows container networking](https://learn.microsoft.com/en-us/virtualization/windowscontainers/container-networking/architecture), "Unsupported features and network options"). Microsoft's description of the DNS Client service for Windows Vista and Windows Server 2008 says that a host with only link-local or Teredo IPv6 addresses sends a single query for A records, and a host with another IPv6 address an A query and then an AAAA query ([Domain Name System Client Behavior in Windows Vista](https://learn.microsoft.com/en-us/previous-versions/windows/it-pro/windows-vista/bb727035%28v=technet.10%29)). That page says it does not describe changes to DNS client behavior in Windows versions released after Windows Vista SP1 and Windows Server 2008, so that the Windows Server 2025 build in the container still behaves so is analysis, ours, which the counts fit. The host had non-link-local IPv6 addresses (2 prefixes from router advertisements on its Wi-Fi adapter, `windows-lab-w8-t183/host-ipv6-check.txt`), which fits the native AAAA queries; that check ran at 22:04, after the native run, so it is analysis, ours, too.
- **Counts that follow from it.** With A queries only, the `answered` and `pending` counts are lower than natively (`timeout`: `pending=2` versus `pending=4`; `serialized`: `pending=4` versus `pending=7`; `dns-direct`: `released 4` versus `released 8`). With the AAAA counts, `answered`, `pending` and the number released left out, the A counts and every outcome match the native run line by line, apart from the A counts of `pending-release-1s` in pass 1 and `token` in pass 2, one higher in the container from the moment of the cancellation on (`windows-lab-w8-t183/compare-wincontainer-a-and-outcomes.txt`); the two native passes differ from each other in the same two scenarios.
- **Where the queries come from.** From 10.203.21.100, the probe container's address, instead of 127.0.0.1; the DNS Client sent a held query again with the same DNS ID and source port, as natively.

Not explained: `ipconfig /displaydns` in the probe container listed `Time To Live` values from 14 to 89 for these 1-s answers (`out/run-wincontainer.log`, `windows-lab-w8-t183/explore-06-cache-ttl.txt`), yet every lookup made 3 s after the previous answer sent a new query (`stale`, `lifetime`, `factory`: the second lookup's `A=2`).

Not run: the probe behind Docker's own gateway resolver (the default nat set-up above), process isolation (it needs an image whose build matches the host's), and a Server Core image.
