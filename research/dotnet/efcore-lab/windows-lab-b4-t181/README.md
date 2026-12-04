# Lab folder `round-1203\b4-t181`: the files not already in `..` (T-181)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b4-t181\`, the Windows lab folder of tracker item T-181 (recheck npgsql/efcore.pg#4162 and try Npgsql 11), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/ef-core/applying-migrations.md` and `optimistic-concurrency.md`. Runs: 2026-12-03, Windows 11 x64 native, Npgsql 11.0.0 with EF Core 11.0.0 against PostgreSQL (native Windows build). The outputs the docs cite are `../out/postgres-npgsql11/`; the scripts are `../postgres/npgsql11/`.

| File | What it is |
|---|---|
| `src/postgres/npgsql11/run.sh` | The script as it ran; `../postgres/npgsql11/run.sh` is the committed copy, whose header comment was reworded afterwards (lines 5 to 7); the commands are the same |
| `out.tar.gz` (15 files, 80 KB unpacked) | `build-migr-pg11.log`, `initdb.log`, `pg.log` (server log), `run.log`, `work/c10.txt` and `work/c11.txt` (the concurrency checks on EF Core 10 and 11) and the per-instance logs `work/migr_race1..3/app1..3.txt` |

How to re-run: `../postgres/npgsql11/run.sh`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `pgdata/` (2,215 files, 93 MB) | PostgreSQL data directory | `initdb` again (`initdb.log` shows the command) |
| `nuget/` (102 files, 14 MB) | NuGet package cache | `dotnet restore` with `NUGET_PACKAGES=<lab>/nuget` |
| `src/postgres/npgsql11/bin`, `obj` (21 files, 163 KB); `work/migr-pg-bin/` (13 files, 7.8 MB) | Build output | `run.sh` builds and publishes them |
