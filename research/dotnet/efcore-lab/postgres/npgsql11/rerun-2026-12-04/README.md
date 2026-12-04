# Npgsql 11 rerun: startup migrate, idempotent script, kill-lock (tracker item T-184, 2026-12-04)

The T-181 pass (`../run.sh`, outputs in `../../../out/postgres-npgsql11/`) reran only the concurrency probe and the three-instance `Migrate()` race on `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0. This rerun covers the three PostgreSQL checks it left on 10.0.4: `Database.Migrate()` on an empty database, the idempotent script applied twice, and killing the instance that holds the migration lock (`../../kill-lock.sh`). The race itself is not rerun: no fix is merged or released (`out/upstream-status.txt`, below).

Plan before the run: a smoke test of 1–2 minutes (`smoke.sh`), then `run.sh`, estimated at 5–10 minutes (two container builds with a NuGet restore, two kill runs of about 40 s each with their fixed pauses, the signature checks). The estimate is for planning only; nothing is timed, and no duration in the outputs (NuGet restore and build lines) is a finding.

## Versions

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop with WSL 2; the host's .NET 10 SDK only for `dotnet nuget verify` |
| Client | `mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112` (the digest of the T-181 pass; pulled again on 2026-12-04, `out/image-pull.txt`): SDK 11.0.100, runtime 11.0.0, Ubuntu 26.04.1 LTS, x86_64 (`out/versions.txt`) |
| Packages | `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0, `Npgsql` 11.0.0, EF Core 11.0.0 (`Microsoft.EntityFrameworkCore`, `.Relational`, `.Abstractions`, `.Analyzers`) and three `Microsoft.Extensions` packages 11.0.0: the same 9 packages as the T-181 pass (`out/nuget-verify.txt`) |
| Server | PostgreSQL 18.7, the native Windows build in `D:\Company\labs-windows\native-java\pg\18.7\pgsql\bin` (`PostgreSQL 18.7 on x86_64-windows, compiled by msvc-19.44.35230, 64-bit`, `out/server.txt`), the build the T-175 and T-181 passes report; a fresh cluster with the T-175 settings (`listen_addresses = '127.0.0.1'`, trust authentication, `log_line_prefix = '%m [%p] %a '`) on port 55484 instead of 55481, reached from the container as `host.docker.internal` |
| psql | 18.7, from the same build, on the host (as in `../../run.sh` step 5) |
| Sources read | At tag `v11.0.0` of dotnet/efcore: `src/EFCore.Design/Design/OperationExecutor.cs` (the idempotent option becomes `MigrationsSqlGenerationOptions.Default \| Idempotent`), `src/EFCore.Design/Design/Internal/MigrationsOperations.cs` (`migrator.GenerateScript(fromMigration, toMigration, options)`), `src/EFCore.Relational/Migrations/Internal/Migrator.cs` (`GenerateScript` adds `MigrationsSqlGenerationOptions.Script`), `src/ef/Commands/MigrationsScriptCommand.cs` (`File.WriteAllText(output, sql, Encoding.UTF8)`) |

## How it differs from the 10.0.4 runs

- **The idempotent script** was written by `migr-script11/` (`Script.cs`), not by the `dotnet-ef` tool: the 10.0.4 run used `dotnet-ef migrations script --idempotent` 10.0.15, and a `dotnet-ef` 11 tool with `Microsoft.EntityFrameworkCore.Design` 11.0.0 was outside this pass's approved downloads. `Script.cs` makes the call the tool makes at v11.0.0 (Sources read, above): `IMigrator.GenerateScript(null, null, MigrationsSqlGenerationOptions.Idempotent)`, written with `Encoding.UTF8` (a byte-order mark, as in the 10.0.4 file). The migrator was Npgsql's (`out/script-generate.txt`). So the script is the one EF Core 11.0.0 and the provider generate; the tool's own code path was not run.
- **The kill** is `kill -9` in the container, not `taskkill /F` on Windows: `kill-lock.sh` is `../../kill-lock.sh` with three lines changed (`MIGR_DB` takes `PGHOST`, as `../../lock-race.sh` has since T-181; the step-5 text and the kill command). A killed process exits 137 here, 1 under `taskkill`.
- **The client** runs as Linux processes in a container and reaches the server through Docker Desktop, as in the T-181 pass; the 10.0.4 runs were native Windows processes on `127.0.0.1`.
- **Not rerun**: the three-instance race (no fix to test, T-181 already ran it on 11.0.0), `dotnet-ef migrations has-pending-model-changes` (needs the tool), the server check `SET client_connection_check_interval` (a server setting; the server build is the same).

## Files

| File | What |
|---|---|
| `smoke.sh` | The smoke test: a fresh cluster on port 55485, the migrations app built in the container, one `reset` through `host.docker.internal` |
| `run.sh` | The exact commands, run once on 2026-12-04 with `PGBIN=/d/Company/labs-windows/native-java/pg/18.7/pgsql/bin`: a fresh cluster; `in-container.sh a` (container `ef11-rerun-a`, removed on exit); two psql runs of the script and `in-container.sh b` (container `ef11-rerun-b`); the server stopped; the signatures; the comparisons; the outputs copied to `out/` |
| `in-container.sh` | Phase a: versions, the two builds, `Migrate()` on an empty database, the script, the two kill runs. Phase b: the state of the database the script was applied to |
| `kill-lock.sh` | `../../kill-lock.sh` with the three changed lines (above) |
| `migr-script11/` | `MigrScript11.csproj` (the T-175 model and migrations in `../../migr-pg`, not its `Program.cs`, against the provider 11.0.0) and `Script.cs` |
| `out/upstream-status.txt` | `gh pr view`, `gh issue view`, `gh release list` and the nuget.org version lists, read on 2026-12-04 |
| `out/image-pull.txt`, `out/versions.txt`, `out/server.txt` | The image pull and digest, the container's versions, the server's version |
| `out/smoke.txt` | The smoke test's output |
| `out/attempt1-console.txt`, `out/attempt1-build-migr-script11.txt` | The first `run.sh` attempt: `MigrScript11.csproj` failed to load (`MSB4025: … An XML comment cannot contain '--'`, from `--idempotent` in its comment); the comment was reworded and `run.sh` rerun from a fresh lab folder. The server of that attempt was stopped by hand |
| `out/console.txt` | `run.sh`'s own output (the server start and stop) |
| `out/build-migr-pg11.txt`, `out/build-migr-script11.txt` | The two builds in the container |
| `out/startup-migrate-reset.txt`, `out/startup-migrate.txt` | `Migrate()` on an empty database with every command and transaction logged |
| `out/script-generate.txt`, `out/script-idempotent.sql`, `out/script-reset.txt`, `out/script-idempotent-runs.txt` | The script, and two psql runs of it on one empty database followed by the state |
| `out/kill-server.txt`, `out/kill-client.txt` | The two kill runs |
| `out/pg.log` | The whole server log of the run, with timestamps |
| `out/compare-*.txt` | Each output diffed against its 10.0.4 file in `../../../out/postgres/`, after masking process ids, server-log backend ids, the product version (`10.0.15` or `11.0.0`), the server address and psql's output folder |
| `out/nuget-verify.txt` | `dotnet nuget verify --all` for every package the container restored |

## Results

| Check | Output | Result on 11.0.0, against 10.0.4 |
|---|---|---|
| `Migrate()` on an empty database | `out/startup-migrate.txt`, `compare-startup-migrate.txt` | No failed command: the provider runs `SELECT 1` and `SELECT pg_catalog.to_regclass('"__EFMigrationsHistory"') IS NOT NULL` (lines 2–7) where 10.0.4 logged a failed history `SELECT`, and creates the table in a `DO $EFHistory$` block in its own `ReadCommitted` transaction (lines 13–37). Then, as on 10.0.4: per migration a `ReadCommitted` transaction, `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE` (lines 48 and 89), the migration, the history row, commit; the history is read once, after the first lock (lines 55–59), preceded on 11.0.0 by another `SELECT 1` and existence check (lines 49–54) |
| Idempotent script | `out/script-idempotent.sql`, `compare-script-idempotent.txt` | Only the history-table set-up differs: the `DO $EFHistory$` block (lines 1–15) instead of a bare `CREATE TABLE IF NOT EXISTS`; every migration statement is in the same `DO $EF$ … IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '…') THEN … END $EF$;` block as on 10.0.4, apart from the product version |
| The script applied twice | `out/script-idempotent-runs.txt`, `compare-script-idempotent-runs.txt` | Both runs print the same lines (`DO`, then per migration `START TRANSACTION`, `DO`, `DO`, `COMMIT`), with no error and, unlike 10.0.4, no `NOTICE: relation "__EFMigrationsHistory" already exists, skipping` in run 2; the history holds the two migrations once, product version `11.0.0` (lines 21–23) |
| Kill during a statement | `out/kill-server.txt`, `compare-kill-server.txt` | As on 10.0.4: 3 s after the kill `app1`'s session is still `active`, `Timeout:PgSleep`, `AccessExclusiveLock, granted=true`, and `app2` and `app3` still wait (lines 18–25); once it is gone `app2` applies `AddRating`, `app3` logs `No migrations were applied.`, both exit 0 (lines 27–30, 46–47, 62–63); the history holds each migration once (lines 75–77). Different: the server log has one line, `unexpected EOF on client connection with an open transaction` (line 73), where 10.0.4 logged `could not send data to client: An existing connection was forcibly closed by the remote host.` and `FATAL: connection to client lost`; and the `setup` step's failed history `SELECT` (logged on 10.0.4) is gone |
| Kill while the server waits for the client | `out/kill-client.txt`, `compare-kill-client.txt` | As on 10.0.4: before the kill `app1` is `idle in transaction`, `Client:ClientRead`, holding the lock (lines 12–13); 3 s after the kill no `app1` session is left and `app2` and `app3` have exited 0 (lines 18–26); one applies `AddRating` (`app2` here, `app3` on 10.0.4; lines 43–44) and the other logs `No migrations were applied.` (lines 59–60); the history holds each migration once (lines 72–74). Server log: `unexpected EOF on client connection with an open transaction` (line 70), without the `could not receive data from client: …` line 10.0.4 logged before it |
| Whole server log | `out/pg.log` | 13 lines: start-up and shut-down messages and the two `unexpected EOF` lines; no `ERROR` or `FATAL` line |

Why the server-log lines differ is not established by this run. The package changed, but so did the client's side of the connection: a Linux process behind Docker Desktop's port forwarding instead of a Windows process on the loopback address. The "forcibly closed" wording is the Windows socket error text, which a connection the forwarder closes cleanly would not produce (analysis, not tested).

## Upstream status on 2026-12-04 (`out/upstream-status.txt`)

Read at 00:44 UTC with `gh` 2.105.0 and `curl`: npgsql/efcore.pg#4163 `OPEN`, `mergedAt: null`, no review decision, last updated 2026-11-24 (line 11); dotnet/efcore#39868 `OPEN`, `mergedAt: null`, `REVIEW_REQUIRED`, last updated 2026-12-02 (line 21); npgsql/efcore.pg#4162 open, no milestone or label (line 23); dotnet/efcore#39824 open, milestone 12.0.0 (line 25). Releases: v11.0.0 (Latest) and v10.0.4, both 2026-11-20 (lines 27–28). nuget.org's version list ends at `11.0.0` for both `Npgsql.EntityFrameworkCore.PostgreSQL` and `Microsoft.EntityFrameworkCore` (lines 40 and 46); the provider's stable 10.0 and 11.0 versions are 10.0.0–10.0.4 and 11.0.0 (lines 51–56). The newest commit to `NpgsqlHistoryRepository.cs` on `main` is still #4071 of 2026-10-22 (line 48).

## Downloads

- `mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112`, pulled by digest on 2026-12-04 (the T-181 copy was no longer on the machine); linux/amd64, created 2026-12-02, 1,255,850,484 bytes unpacked as Docker reports it (`out/image-pull.txt`).
- From nuget.org, by the restores in the container, twice (once into the smoke test's folder, once into the run's): the 9 packages above. `dotnet nuget verify --all` exited 0 for all 9 of the run's folder: `signatures=2` for the 7 Microsoft packages, `signatures=1` (repository only) for `Npgsql` and `Npgsql.EntityFrameworkCore.PostgreSQL` (`out/nuget-verify.txt`).
- The PostgreSQL 18.7 build was already on the machine. Containers `ef11-smoke`, `ef11-rerun-a` and `ef11-rerun-b` ran with `--rm`; the image is kept.
