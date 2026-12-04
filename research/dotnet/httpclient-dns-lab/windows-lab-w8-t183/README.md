# Lab folder `round-1203\w8-t183`: the files not already in `..` (T-183)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w8-t183\` (its `wincontainer\` subfolder and, under `docker-reinstall/`, the files of the folder itself), byte for byte, as V's rule for lab evidence asks: everything is committed, local paths included. Tracker item T-183: the DNS probe of `..` in Windows containers on the Windows 11 x64 host, 2026-12-03.

Backs: `knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md`, How it works 14 and 15, through `../README.md`, section "Windows container run (T-183)". The run's script, probe outputs, dnsd log and run log are in `..` (`../run-wincontainer.sh`, `../out/dnsprobe-wincontainer-*.txt`, `../out/dnsd-wincontainer.log`, `../out/run-wincontainer.log`, which was `run-wincontainer-20261203-220233.log` in the lab folder).

| Path | What it is |
|---|---|
| `manifests-before-pull.txt` | `docker manifest inspect -v` for the candidate tags (SDK 10.0.401 and ASP.NET Core and .NET runtime 10.0.12, Nano Server and Server Core ltsc2025), read before anything was pulled |
| `pull.log`, `images.txt` | The pull of the two images used, and their tags, digests, sizes and image IDs afterwards |
| `explore-01-nanoserver-tools.txt` | The tools in the Nano Server image (`ipconfig`, `netsh`, `curl`, `sc`; no `nslookup`) and `sc query dnscache` (`RUNNING`) |
| `explore-02-gateway-dns.txt` | A nat network without `disable_gatewaydns`: the container's DNS servers were the gateway (Docker's resolver), then the `--dns` server; that network was removed |
| `explore-03-no-gateway-dns.txt` | The same with `-o com.docker.network.windowsshim.disable_gatewaydns=true`: the `--dns` server only |
| `explore-04-build.txt` | The first build of the three programs in the SDK image, no network, `src/` read-only |
| `explore-05-smoke.txt` | dnsd and web1 in containers, a probe container, the control ports, `ipconfig /flushdns` as `ContainerUser` (refused) and as `ContainerAdministrator`, and a lookup through the container's DNS Client |
| `explore-06-cache-ttl.txt` | The probe container's `Dnscache\Parameters` registry values, and `ipconfig /displaydns` after two lookups of a 1-s answer 3 s apart (each sent a query) |
| `host-ipv6-check.txt` | How many non-link-local IPv6 addresses the host had at 22:04 (counts only, no addresses) |
| `run-wincontainer.console.txt` | The console output of `../run-wincontainer.sh` (its lines are also in `../out/run-wincontainer.log`) |
| `out/web1-wincontainer.log`, `out/web2-wincontainer.log` | `docker logs` of the two web servers: empty, as `web.cs` clears the logging providers |
| `out/probe-wincontainer.log` | `docker logs` of the probe container: the output of its `ping -t localhost` |
| `compare.sh`, `compare-wincontainer.txt` | The line-by-line comparison with the native Windows and Linux outputs in `../out/`, after replacing addresses, client ports, DNS IDs and source ports with placeholders |
| `compare-wincontainer-a-and-outcomes.txt` | The same with the AAAA, `answered` and `pending` counts and the number of released queries left out (`STRICT=0`): what remains are the A counts and the outcomes |
| `docker-reinstall/images-before.txt`, `docker-reinstall/volumes-before.txt` | The Linux-engine images and volumes listed before Docker Desktop was reinstalled for this item |
| `docker-reinstall/uninstall-per-user.log`, `docker-reinstall/install-all-users.log` | The removal of the per-user Docker Desktop 4.96.3 and its install for all users (`--always-run-service`), done before this run |

How to re-run: `sh ../run-wincontainer.sh` from Git Bash with Docker Desktop switched to Windows containers; `LAB`, `WORK` and `PASSES` override the lab folder, the work folder for `bin/` and `out/`, and the number of passes.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `bin/` (18 files, 667 KB) | Build output | `../run-wincontainer.sh` step 1 |
| `dl/Docker Desktop Installer.exe` (641,758,128 bytes) | Docker's licensed installer | Docker's download page |
