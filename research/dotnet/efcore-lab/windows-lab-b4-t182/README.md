# Lab folder `round-1203\b4-t182`: the files not already in `..` (T-182)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b4-t182\`, the Windows lab folder of tracker item T-182 (EF Core on SQL Server: rowversion and the migration lock), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/ef-core/optimistic-concurrency.md` and `applying-migrations.md`. Runs: 2026-12-03, SQL Server 2025 RTM-CU11 Developer in a Linux container on Windows 11 x64, EF Core SqlServer 10.0.15. The outputs the docs cite are `../out/sqlserver/`; the scripts are `../sqlserver/`.

| File | What it is |
|---|---|
| `efsrc/nuget.config` | The package source file used to restore `dotnet-ef` from a local folder |
| `out.tar.gz` (29 files, 73 KB unpacked) | `licences.txt` (each restored NuGet package with its licence expression or licence file name), `run-ss.log`, and the per-instance logs behind `../out/sqlserver/`: `work/migr_race1..3/`, `work/migr_race_nodb1..3/`, `work/migr_kill_client/`, `work/migr_kill_server/`, `work/migr_held/` (including `holder.txt`) |

How to re-run: `../sqlserver/run.sh` with `MSSQL_SA_PASSWORD` set to a new random password.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `mssql-sa.txt` (28 B) | Credential: the random `sa` password of the lab's SQL Server container. No other file in the lab folder holds it (checked); the scripts read it from `MSSQL_SA_PASSWORD` | Make a new random password when re-running |
| `nuget/` (2,455 files, 467 MB), `efsrc/dotnet-ef.10.0.15.nupkg` (622 KB) | NuGet package cache and a downloaded package; it includes Microsoft.Data.SqlClient.SNI.runtime 6.0.3 and Microsoft.Identity.Client.NativeInterop 0.20.6, whose licences V accepted for this lab only | `dotnet restore` with `NUGET_PACKAGES=<lab>/nuget` |
| `src/sqlserver/**/bin`, `obj` (233 files, 116 MB); `work/migr-ss-bin/` (151 files, 111 MB); `tools/` (25 files, 2.8 MB) | Build output and an installed tool | `../sqlserver/run.sh` builds and publishes them |
| `src-read/` (27 files, 958 KB) | Saved third-party sources and pages (EF Core SqlServer source files at their tags, SQL Server docs pages) | The docs' footnotes give each URL |
