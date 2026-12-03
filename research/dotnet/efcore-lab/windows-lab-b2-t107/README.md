# Lab folder `round-1203\b2-t107`: the files not already in `..` (T-107)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b2-t107\`, the Windows lab folder of tracker item T-107 (the EF Core topic, SQLite), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The parent folder holds the programs, the scripts and the outputs the docs cite.

Backs: `knowledge/ef-core/` (`dbcontext-and-change-tracking.md`, `loading-related-data.md`, `optimistic-concurrency.md`, `applying-migrations.md`). Runs: 2026-12-03, Windows 11 x64 native, EF Core 10.0.15 with SQLite (versions in `../README.md`).

| File | What it is |
|---|---|
| `out/migr/bundle.txt`, `out/migr/tools-restore.txt` | The raw migration-bundle and `dotnet tool restore` outputs; `../out/migr/` has the same files with per-run times masked as `_ms` |
| `work/held/app1.txt` to `app3.txt` | The three instances' own logs of the held-lock run (`../src/held-lock.sh`) |
| `sources/sources.json` | The list of pages read for the docs (URL, title, date) |

How to re-run: `../run.sh` (see `../README.md`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `nuget/` (2,611 files, 637 MB) | NuGet package cache | `dotnet restore` with `NUGET_PACKAGES=<lab>/nuget` (`../run.sh` does it) |
| `src/migr/bin`, `obj` (194 files, 71 MB); `work/migr-bin/`, `work/migr-bin-v3/` (256 files, 132 MB); `work/bundle/` (the 34.5 MB migration bundle `.exe`); `tools/` (`dotnet-ef.exe` and its `.store`, 25 files, 2.8 MB) | Build output and an installed tool | `../run.sh` builds and publishes them; `dotnet tool install dotnet-ef --version 10.0.15 --tool-path tools` |
| `work/*.db` and the other SQLite files (10 files, 390 KB) | Database files the probes create | Each probe recreates its database |
| `sources/cache/` (30 files, 650 KB) | Saved third-party pages | Fetch the URLs in `sources/sources.json` |
