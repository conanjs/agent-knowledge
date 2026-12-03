# Lab folder `round-1203\b3-ef-pg`: the files not already in `..` (T-175, T-176)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b3-ef-pg\`, the Windows lab folder of tracker items T-175 (row versions and the migration lock on PostgreSQL) and T-176 (`Migrate()` inside a transaction on EF Core 9), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/ef-core/optimistic-concurrency.md` and `applying-migrations.md`. Runs: 2026-12-03, Windows 11 x64 native, PostgreSQL 18.7 (native Windows build) with Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4 and EF Core 10.0.15; EF Core 9.0.23 with SQLite for T-176. The outputs the docs cite are `../out/postgres/` and `../out/ef9/`; the scripts are `../postgres/` and `../ef9/`.

| File | What it is |
|---|---|
| `src/postgres/lock-race.sh` | The migration-lock race script as it ran in this lab folder (first committed in 0d64ab0); `../postgres/lock-race.sh` is a later edit |
| `efsrc/nuget.config` | The package source file used to restore `dotnet-ef` from a local folder |
| `out.tar.gz` (20 files, 49 KB unpacked) | `initdb.log`, `pg.log` (the PostgreSQL server log), `run-pg.log`, `run-ef9.log`, `verify.log`, and the per-instance logs `work/migr_race1..3/app1..3.txt`, `work/migr_kill_client/`, `work/migr_kill_server/` behind `../out/postgres/lock-race-*.txt`, `kill-client.txt` and `kill-server.txt` |

How to re-run: `../postgres/run.sh` and `../ef9/run.sh` (see `../README.md`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `pgdata/` (3,448 files, 143 MB) | PostgreSQL data directory | `initdb` again (the command is in `initdb.log` and `../postgres/run.sh`) |
| `nuget/` (3,424 files, 522 MB), `efsrc/dotnet-ef.10.0.15.nupkg` (622 KB) | NuGet package cache and a downloaded package | `dotnet restore` with `NUGET_PACKAGES=<lab>/nuget`; the package from nuget.org |
| `src/postgres/**/bin`, `obj`, `ef9/obj` (206 files, 39 MB); `work/migr-pg-bin/`, `work/migr9-bin/` (230 files, 97 MB); `tools/` (25 files, 2.8 MB) | Build output and an installed tool | The run scripts build and publish them |
| `work/ef9/*.db` (2 files, 45 KB) | SQLite files the T-176 probe creates | `../ef9/run.sh` |
| `src-read/` (35 files, 1.7 MB) | Saved third-party sources and pages read for the docs (EF Core and Npgsql source files at their tags, PostgreSQL and Microsoft docs pages) | The docs' footnotes give each URL |
