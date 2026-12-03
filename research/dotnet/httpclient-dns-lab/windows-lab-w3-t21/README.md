# Lab folder `round-1203\w3-t21`: the files not already in `..` (T-21)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w3-t21\`, the lab folder of tracker item T-21 (HttpClient behind a slow DNS server, and the resilience rate limiter under load), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full.

Backs: `knowledge/dotnet/app-model/httpclient-and-ihttpclientfactory.md`. Runs: 2026-12-03 in `mcr.microsoft.com/dotnet/sdk:10.0` (runtime 10.0.15) on Windows 11 x64 (Docker Desktop, linux/amd64), behind the lab DNS server `dnsd`.

| File | What it is |
|---|---|
| `out/dnsprobe-run1.txt`, `out/rlprobe-run1.txt` | The first runs of the DNS probe and the rate-limiter probe; `../out/dnsprobe.txt` and `../out/rlprobe.txt` are the runs the doc quotes |
| `out/dnsprobe-factory.txt` | A run of the factory scenarios alone |
| `run.sh`, `src/dnsd.cs`, `src/dnsprobe.cs`, `src/web.cs` | The runner and the programs as they ran in this lab folder (first committed in e1ba867); `../run.sh` and `../src/` are later edits |
| `verify.log` | The repository checks (`pnpm run validate-docs && pnpm run test-tools`) run before the commit |

How to re-run: `../run.sh` (see `../README.md`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `nuget/` (189 files, 12 MB) | NuGet package cache (Microsoft.Extensions.Http.Resilience 11.0.1 and its dependencies) | `../run.sh` restores it |
| `bin/` (37 files, 1.6 MB) | Build output | `../run.sh` |
| `sources/` (17 files, 735 KB) | Saved third-party pages and .NET source files read for the doc | The doc's footnotes give each URL |
