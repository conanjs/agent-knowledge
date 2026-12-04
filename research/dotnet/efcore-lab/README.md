# EF Core: DbContext, change tracking, loading, concurrency and migrations (tracker items T-107, T-174, T-175, T-176, T-181, T-182)

Checks the behaviours described in `knowledge/ef-core/`. Run on 2026-12-03 natively on Windows 11 x64 (Smart App Control off), and the four probes again in a Linux container. Other jobs shared the machine, so no times are claimed: every result is a count, an outcome or the SQL text EF Core logged, and durations in the logs are replaced with `(_ms)`. The one wait in the lab (10 s in `held-lock.sh`) is a fixed pause chosen by the script, not a measurement. The one exception is the quiet-wave timing pass (T-174, `out/bench-quiet/`, last section), which ran the `bench` scenario alone on the machine.

Three later passes on the same day: the PostgreSQL pass (T-175, `postgres/`, results in `out/postgres/`) repeats the concurrency and migration-lock checks against PostgreSQL 18.7 with the Npgsql provider, the EF Core 9 pass (T-176, `ef9/`, results in `out/ef9/`) runs the `src/migr` probe against `Microsoft.EntityFrameworkCore.Sqlite` 9.0.23, and the Npgsql 11 pass (T-181, `postgres/npgsql11/`, results in `out/postgres-npgsql11/`) runs the PostgreSQL concurrency probe and the three-instance race again with `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0 in the .NET 11 SDK container. Their sections are at the end. A fourth pass, the SQL Server pass (T-182, `sqlserver/`, results in `out/sqlserver/`), repeats the concurrency and migration-lock checks against SQL Server 2025 in a Linux container, with the probes running natively on Windows; it ran after V approved the image's and two packages' licences on 2026-12-03, and its section is the last. The waits in those passes (`pg_sleep`, `WAITFOR DELAY`, client-side sleeps, 2 s and 3 s pauses before a check, the 60 s lock hold in `sqlserver/held-lock.sh`) are fixed pauses chosen by the scripts, and the server log lines are kept without their timestamps.

## Versions

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, .NET SDK 10.0.401 with runtime 10.0.12 under `%LOCALAPPDATA%\Microsoft\dotnet`, Git Bash 2.56.0, Docker Desktop 29.9.2 (linux/amd64) |
| Packages | `Microsoft.EntityFrameworkCore.Sqlite` 10.0.15 (EF Core 10.0.15, `Microsoft.Data.Sqlite` 10.0.15, SQLitePCLRaw 2.1.13 with SQLite 3.53.3) and `Microsoft.EntityFrameworkCore.Design` 10.0.15, restored from nuget.org into the lab's own `NUGET_PACKAGES` folder; the `dotnet-ef` 10.0.15 tool installed with `--tool-path` into the lab folder |
| Linux pass | `mcr.microsoft.com/dotnet/sdk:10.0`, digest `sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (created 2026-12-02): SDK 10.0.404, runtime 10.0.15, Ubuntu 24.04.5 LTS, run with `--network none` and the packages from the Windows restore |
| Signatures | `dotnet nuget verify --all` exited 0 for all 53 packages, the 52 in the lab's package folder and the `dotnet-ef` tool package (`out/nuget-verify.txt`). `signatures=` counts the `Signature type:` lines: 2 for the Microsoft packages, Humanizer.Core and Newtonsoft.Json (48 packages), 1 for the four SQLitePCLRaw packages and Mono.TextTemplating |

## Set-up

- `src/efprobe.cs`: one file-based app (`dotnet run efprobe.cs -- <scenario> <work folder>`) with a Blog / Post / Contributor model, an `Account` with an application-managed `[ConcurrencyCheck] Guid Version`, a `Doc` with a `[Timestamp] byte[] RowVersion`, a `Note` with no token, and a lazy-loading model (`LBlog`, `LPost`) that receives `ILazyLoader` through a private constructor, so no proxies package is needed. Every context logs with `LogTo`, filtered to `RelationalEventId.CommandExecuted` and warnings; a `DbCommandInterceptor` keeps the command texts so the probe can re-run them and count the rows each returned. Scenarios: `loading` (L1–L8), `tracking` (T1–T9), `concurrency` (C0–C5), `pooling` (P1–P4), and `bench`, the timing script for a quiet machine.
- `src/migr/`: a console project (`Migr.csproj`) with `AppDb` (connection string from `MIGR_DB`, logging switched by `MIGR_LOG`) and `Program.cs` (modes `migrate`, `migrate-in-tx`, `ensure-then-migrate`, `sql`, `state`). `src/migr/Migrations/` holds the two migrations `dotnet ef` generated from `src/migr-model/v1.cs` (`Initial`) and `v2.cs` (`AddRating`); `v3.cs` adds a property without a migration.
- `src/held-lock.sh`: leaves a row in `__EFMigrationsLock`, starts three app instances that call `Database.Migrate()`, waits 10 s, reports, deletes the row and collects the results.
- `run.sh`: the exact commands. The committed outputs came from these commands run one by one on 2026-12-03; `out/migr/other.txt` holds the `has-pending-model-changes` runs together with the v3, `EnsureCreated` and first in-transaction runs, which `run.sh` writes to separate files.

## Results

| Scenario | Output | Result |
|---|---|---|
| L1 lazy loading in a loop | `out/loading.txt` | 5 blogs, 50 posts: 6 commands, one `SELECT … FROM "Posts" … WHERE "p"."BlogId" = @p` per blog |
| L2 explicit loading in a loop | same | 6 commands, same shape |
| L3 `Include(b => b.Posts)` | same | 1 command with `LEFT JOIN "Posts"`, `ORDER BY "b"."Id"`; 50 rows |
| L4 `Include(Posts).Include(Contributors)` | same | warning `RelationalEventId.MultipleCollectionIncludeWarning[20504]`; 1 command with two `LEFT JOIN`s; 500 rows for 5 blogs, 50 posts, 50 contributors |
| L5 the same with `AsSplitQuery()` | same | 3 commands (`Blogs`, then `INNER JOIN "Posts"`, then `INNER JOIN "Contributors"`), 5 + 50 + 50 = 105 rows |
| L6 projection of titles | same | 1 command, 50 rows, 0 tracked entries |
| L7 split query with `OrderBy(Name).Take(2)` | same | both commands `ORDER BY "b"."Name", "b"."Id"` with `LIMIT @p` |
| L8 filtered `Include` | same | tracking context that already held blog 1's 10 posts: `Posts.Count` = 10; fresh context: 1 |
| T1–T3 tracking, `AsNoTracking`, `AsNoTrackingWithIdentityResolution` on 50 posts with their blogs | `out/tracking.txt` | tracked entries 55 / 0 / 0; distinct `Blog` instances 5 / 50 / 5 |
| T4 projections | same | scalar projection 0 tracked; `new { Blog = b, PostCount = … }` 5 tracked |
| T5 another context renames blog 1 | same | tracking re-query ran 1 command but kept `Name = 'Blog 1'` (same instance); `AsNoTracking` and `Entry(blog).ReloadAsync()` saw the new name |
| T6 change one property | same | debug view `Unchanged` with `Title: '…' Originally '…'` until `Entry(post)` detected the change, then `Modified`; `UPDATE "Posts" SET "Title" = @p0 WHERE "Id" = @p1 RETURNING 1;`; a second `SaveChanges` sent 0 commands and returned 0 |
| T7 `Add` without save | same | query returned 5 blogs, `Local` 6 |
| T8 un-awaited `ToListAsync` on SQLite | same | task already completed on return; a second call on the same context did not throw |
| T9 two threads, one context | same | `InvalidOperationException: A second operation was started on this context instance before a previous operation completed. …` |
| C1 no token | `out/concurrency.txt` | two read-modify-write increments, both saves succeed, `Likes` = 1 |
| C2 `[ConcurrencyCheck] Guid Version` | same | `UPDATE "Accounts" SET "Balance" = @p0, "Version" = @p1 WHERE "Id" = @p2 AND "Version" = @p3 RETURNING 1;`; second save `DbUpdateConcurrencyException: The database operation was expected to affect 1 row(s), but actually affected 0 row(s); …`; current 70, original 100, database 150; retry after `OriginalValues.SetValues(databaseValues)` gave 120 |
| C3 delete after a concurrent change | same | `DbUpdateConcurrencyException`, same message |
| C4 `[Timestamp] byte[]` on SQLite | same | column `"RowVersion" BLOB NULL`, value stays `null`, `WHERE … AND "RowVersion" IS NULL`: both saves succeed, last write wins |
| C5 the same with `AFTER` triggers setting `randomblob(8)` | same | `RETURNING "RowVersion"` handed back the pre-trigger value: the other context got `DbUpdateConcurrencyException`, and so did the saving context's own next save |
| P1 `AddDbContext`, 3 scopes | `out/pooling.txt` | 3 instances (`lease=0`), constructor and `OnConfiguring` 3 times each, nothing carried over |
| P2 `AddDbContextPool`, 3 scopes | same | 1 instance, `lease` 1, 2, 3; constructor and `OnConfiguring` once; tracked entries, `QueryTrackingBehavior`, command timeout, the hand-opened connection and the uncommitted transaction reset; custom property `TenantId = tenant-A` carried into scopes 2 and 3 |
| P3 `poolSize: 1`, two scopes at once, twice | same | round 2 reused one instance (`lease=2`) and created a new one (`lease=1`) |
| P4 pooled context used after its scope ended | same | `ObjectDisposedException: Cannot access a disposed context instance. …` |
| Linux pass | `out/linux-*.txt` | after masking GUIDs, row versions and instance ids, every line equals the Windows output except the runtime line and two `NU1900` warnings (no network for vulnerability data) |
| `dotnet ef` before restore | `out/migr/tools-restore.txt` | `error NETSDK1004: Assets file '…\obj\project.assets.json' not found.` then `Unable to retrieve project metadata.`; after `dotnet restore` the migrations listed |
| SQL scripts | `out/migr/script.sql`, `script-idempotent.txt` | one `BEGIN TRANSACTION; … COMMIT;` per migration; `--idempotent` failed: `Generating idempotent scripts for migrations is not currently supported for SQLite.` |
| Bundle | `out/migr/bundle.txt` | `--verbose` first run: `Using environment 'Development'.`, `PRAGMA journal_mode = 'wal'`, lock table created, `INSERT OR IGNORE INTO "__EFMigrationsLock"`, each migration in its own `Serializable` transaction, `DELETE FROM "__EFMigrationsLock"`; second run `No migrations were applied. The database is already up to date.`; target `20261203025251_Initial` → `Reverting migration '20261203025259_AddRating'.` |
| `Database.Migrate()` at startup | `out/migr/startup-migrate.txt` | the same lock and transaction sequence as the bundle |
| Held lock | `out/migr/held-lock.txt` | with a lock row present, all three instances still running after 10 s, no history table; after `DELETE FROM "__EFMigrationsLock"`: all exit 0, one instance logged both `Applying migration` lines, the other two `No migrations were applied.` |
| Pending model changes | `out/migr/other.txt` | `has-pending-model-changes`: `Changes have been made to the model since the last migration. Add a new migration.` (exit 1); `Migrate()`: `InvalidOperationException: An error was generated for warning 'Microsoft.EntityFrameworkCore.Migrations.PendingModelChangesWarning': The model for context 'AppDb' has pending changes. …` |
| `EnsureCreated()` then `Migrate()` | same | `SqliteException: SQLite Error 1: 'table "Blogs" already exists'.` |
| `Migrate()` in an explicit transaction | `out/migr/migrate-in-tx.txt` | warning `RelationalEventId.MigrationsUserTransactionWarning[20412]` logged, no exception; migrations applied with no `__EFMigrationsLock` table |
| Timing script | `out/bench-correctness.txt` | `bench` ran once with 5 iterations to check it works: 2,000 rows per iteration in each mode; allocation and time columns not recorded |

## Downloads

All from nuget.org into the lab folders, on 2026-12-03: `dotnet-ef` 10.0.15; `Microsoft.EntityFrameworkCore.Sqlite` 10.0.15 and `Microsoft.EntityFrameworkCore.Design` 10.0.15 with their dependencies (48 packages). `dotnet ef migrations bundle` (a runtime-specific publish) also restored `Microsoft.NETCore.App.Runtime.win-x64`, `Microsoft.AspNetCore.App.Runtime.win-x64` and `Microsoft.WindowsDesktop.App.Runtime.win-x64` 10.0.12 and `Microsoft.NET.ILLink.Tasks` 10.0.12. All 53 are listed with their signature check in `out/nuget-verify.txt`.

## PostgreSQL pass (tracker item T-175)

### Versions

| Item | Value |
|---|---|
| Host | As above: Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401 with runtime 10.0.12, Git Bash 2.56.0 |
| Server | PostgreSQL 18.7, the native Windows build (`PostgreSQL 18.7 on x86_64-windows, compiled by msvc-19.44.35230, 64-bit`), not Docker: a fresh cluster made by `initdb` in the lab folder, `listen_addresses = '127.0.0.1'`, port 55481, trust authentication, `log_line_prefix = '%m [%p] %a '`; stopped at the end of `postgres/run.sh` |
| Packages | `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.4 (with `Npgsql` 10.0.4 and EF Core 10.0.15, the lowest version it accepts) and, for `migr-pg`, `Microsoft.EntityFrameworkCore.Design` 10.0.15, restored from nuget.org into the lab's own `NUGET_PACKAGES` folder; the `dotnet-ef` 10.0.15 tool installed with `--tool-path` into the lab folder from the package file T-107 had downloaded (no new download) |
| Sources read | `NpgsqlHistoryRepository.cs`, `NpgsqlMigrator.cs` and `NpgsqlExecutionStrategy.cs` at tag `v10.0.4` of npgsql/efcore.pg; `Migrator.cs`, `MigrationCommandExecutor.cs`, `IMigrationsDatabaseLock.cs` and `LockReleaseBehavior.cs` at tag `v10.0.15` of dotnet/efcore |

### Set-up

- `postgres/pgprobe.cs`: a file-based app (`dotnet run pgprobe.cs -- "<connection string>"`, it drops and recreates the database it names) with an `Account` with `[ConcurrencyCheck] Guid Version`, a `Doc` with `[Timestamp] uint Version` (the Npgsql provider maps it to the `xmin` system column) and a `Note` with no token. Scenarios C0–C6; every command is logged through `LogTo`.
- `postgres/migr-pg/`: the PostgreSQL build of the `src/migr` probe (`MigrPg.csproj`, `AppDb.cs`, `Program.cs` with modes `migrate`, `migrate-to <migration>`, `reset`, `sql`, `locks`, `state`). `MIGR_WHO` becomes the session's `application_name`, so `locks` (a query on `pg_stat_activity` joined with `pg_locks` on the history table) shows which instance each session serves. `Migrations/` was generated by `dotnet-ef migrations add` from `src/migr-model/v1.cs` (`Initial`) and `v2.cs` (`AddRating`); one line was then added by hand at the end of each `Up()`, `LabPause.Server(migrationBuilder, nameof(<migration>))`, which emits `SELECT pg_sleep(<n>)` only when `MIGR_PAUSE_IN` names that migration. `MIGR_CLIENT_PAUSE="<text>|<seconds>"` makes the app sleep before sending a command that contains `<text>`.
- `postgres/lock-race.sh <database>`: empties the database and starts three instances that call `Database.Migrate()` together; whichever applies `Initial` also runs `pg_sleep(10)`, so the others are queued on the lock before it commits. Prints the sessions and locks two seconds into that pause, each instance's lock, history, migration, commit and error lines, the final state and the full logs. The T-181 pass added `PGHOST` (default `127.0.0.1`, the host these runs used), so the same script runs in a container.
- `postgres/kill-lock.sh <server|client> <database>`: applies `Initial`, starts `app1` on `AddRating` with a 30 s server-side (`pg_sleep`) or client-side pause inside the migration's transaction, starts `app2` and `app3`, kills `app1` with `taskkill /F`, and prints the sessions and locks before and after the kill, the exit codes, the logs and the server log lines of the run.
- `postgres/run.sh`: the exact commands, run once from a fresh cluster on 2026-12-03 to produce `out/postgres/`.

### Results

| Scenario | Output | Result |
|---|---|---|
| Server | `out/postgres/server.txt` | `client_connection_check_interval` is `0`; `SET client_connection_check_interval = '1s'` fails: `"client_connection_check_interval" must be set to 0 on this platform.` |
| C0 schema | `out/postgres/concurrency.txt` | `CREATE TABLE "Docs"` has only `Id` and `Title`; `pg_attribute` lists `xmin \| -2 \| xid`; the insert ends `RETURNING "Id", xmin;` |
| C1 no token | same | both `UPDATE "Notes" SET "Likes" = @p0 WHERE "Id" = @p1;` succeed, `Likes` = 1 |
| C2 `[ConcurrencyCheck]` | same | `UPDATE "Accounts" SET "Balance" = @p0, "Version" = @p1 WHERE "Id" = @p2 AND "Version" = @p3;` (no `RETURNING`); second save `DbUpdateConcurrencyException`; current 70, original 100, database 150; retry 120 |
| C3 delete after a concurrent change | same | `DbUpdateConcurrencyException` |
| C4 `xmin` token | same | `UPDATE "Docs" SET "Title" = @p0 WHERE "Id" = @p1 AND xmin = @p2 RETURNING xmin;`; A's tokens 754 → 760 → 761 (both saves succeed), B's save from 754 fails, retry after `OriginalValues.SetValues(databaseValues)` succeeds (762) |
| C5 `xmin` and writes outside EF Core | same | `UPDATE "Docs" SET "Title" = "Title"` on another connection changes `xmin` 762 → 763 and A's next save fails; two rows inserted by one `SaveChanges` share `xmin` 764, updating one gives it 765 |
| C6 `REPEATABLE READ`, no token | same | `InvalidOperationException: An exception has been raised that is likely due to a transient failure.` → `DbUpdateException` → `PostgresException` `40001` `could not serialize access due to concurrent update` (`IsTransient = True`); not a `DbUpdateConcurrencyException` |
| `Migrate()` on an empty database | `out/postgres/startup-migrate.txt` | a failed history `SELECT` outside any transaction, `CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory"` in its own transaction, then per migration: `ReadCommitted` transaction, `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE`, the migration, the history row, commit; the history is read once, after the first lock |
| Idempotent script | `out/postgres/script-idempotent.sql`, `script-idempotent-runs.txt` | `DO $EF$ … IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '…') THEN … END $EF$;` blocks; `psql -f` twice: the second run only `NOTICE: relation "__EFMigrationsHistory" already exists, skipping`, two history rows |
| Three instances at once | `out/postgres/lock-race-1.txt` … `-3.txt` | 3 of 3 runs: one instance holds `AccessExclusiveLock, granted=true` in `pg_sleep`, two wait (`granted=false`); the instance that applied `Initial` later fails on `AddRating` with `Npgsql.PostgresException: 42701: column "Rating" of relation "Blogs" already exists` (exit 1), one instance applies `AddRating`, one logs `No migrations were applied.`; the history holds each migration once |
| Kill during a statement | `out/postgres/kill-server.txt` | 3 s after `taskkill`, `app1`'s session is still `active`, `Timeout:PgSleep`, `AccessExclusiveLock, granted=true`, and `app2` and `app3` still wait; after the statement the server logs `could not send data to client: …` and `FATAL: connection to client lost`; then `app2` applies `AddRating`, `app3` nothing to apply, both exit 0 |
| Kill while the server waits for the client | `out/postgres/kill-client.txt` | before the kill `app1` is `idle in transaction`, `Client:ClientRead`, holding the lock; 3 s after `taskkill` no `app1` session is left and `app2` and `app3` have exited 0; server log `could not receive data from client: …`, `unexpected EOF on client connection with an open transaction` |

## EF Core 9 pass (tracker item T-176)

- `ef9/Migr9.csproj` compiles the `src/migr` sources unchanged (`Program.cs`, `AppDb.cs`, `Model.cs`, the two migrations) against `Microsoft.EntityFrameworkCore.Sqlite` 9.0.23 and `Microsoft.EntityFrameworkCore.Design` 9.0.23, restored from nuget.org into the lab's `NUGET_PACKAGES` folder. EF Core 9 targets net8.0 and the machine has only the .NET 10 runtime, so the app targets net10.0 and uses the packages' net8.0 assets: runtime 10.0.12, EF Core, Relational, Sqlite and `Microsoft.Data.Sqlite` 9.0.23, SQLitePCLRaw 2.1.13 (`out/ef9/versions.txt`).
- `ef9/run.sh`: the exact commands, run on 2026-12-03 after `postgres/run.sh` with the same lab folder; its last step checks every package signature.
- Sources read: `RelationalOptionsExtension.cs` at `v9.0.0` and `v9.0.23` and `RelationalStrings.Designer.cs` at `v9.0.23` of dotnet/efcore.

| Scenario | Output | Result |
|---|---|---|
| `Migrate()` inside `BeginTransaction()` | `out/ef9/migrate-in-tx.txt` | warning `RelationalEventId.MigrationsUserTransactionWarning[20412]` logged, no exception, `[tx] Migrate() inside an explicit transaction returned`, both migrations applied with history rows `9.0.23`, no `__EFMigrationsLock` table, `exit=0` |
| Plain `Migrate()` | `out/ef9/startup-migrate.txt` | lock row inserted, then one `Serializable` transaction around both migrations (one `Began transaction`, one `Committed transaction.`), then `DELETE FROM "__EFMigrationsLock";` |

## Downloads of the PostgreSQL and EF Core 9 passes

All from nuget.org into the lab's `NUGET_PACKAGES` folder on 2026-12-03: `Npgsql.EntityFrameworkCore.PostgreSQL` 10.0.4 and `Npgsql` 10.0.4; `Microsoft.EntityFrameworkCore.Design` 10.0.15 with the EF Core 10.0.15 packages and their dependencies; `Microsoft.EntityFrameworkCore.Sqlite` 9.0.23 and `Microsoft.EntityFrameworkCore.Design` 9.0.23 with their dependencies. `dotnet nuget verify --all` exited 0 for all 83 packages in the folder and for the `dotnet-ef` 10.0.15 tool package (`out/nuget-verify-t175-t176.txt`): `signatures=2` (author and repository) for 77 of those 84 files, `signatures=1` (repository only) for `Npgsql`, `Npgsql.EntityFrameworkCore.PostgreSQL`, `Mono.TextTemplating` and the four SQLitePCLRaw packages. The PostgreSQL 18.7 build was already on the machine.

## Npgsql 11 pass (tracker item T-181)

Reruns the PostgreSQL concurrency probe and the three-instance `Migrate()` race with `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0, the newest release on nuget.org on 2026-12-03 (stable, published 2026-11-20), and rechecks npgsql/efcore.pg#4162, the upstream report of that race. The recorded 10.0.4 outputs in `out/postgres/` were not touched.

### Versions

| Item | Value |
|---|---|
| Client | `mcr.microsoft.com/dotnet/sdk:11.0`, digest `sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112` (created 2026-12-02, already on the machine): SDK 11.0.100, runtime 11.0.0, Ubuntu 26.04.1 LTS, linux/amd64 (`out/postgres-npgsql11/versions.txt`). A container because the provider 11.0.0 targets only `net11.0` and the host has only the .NET 10 SDK; no .NET 11 SDK was installed natively |
| Server | The same native PostgreSQL 18.7 build as the T-175 pass, a fresh cluster with the same settings (`listen_addresses = '127.0.0.1'`, port 55481, trust authentication), reached from the container as `host.docker.internal`; a connection test logged the container's connection as coming from `127.0.0.1`, so no setting had to change |
| Packages | `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0, which needs EF Core `[11.0.0, 12.0.0)` and `Npgsql` 11.0.0; restored: EF Core, Relational, Abstractions and Analyzers 11.0.0, `Npgsql` 11.0.0 and three `Microsoft.Extensions` packages 11.0.0. No `Microsoft.EntityFrameworkCore.Design`: no migration was generated |
| Sources read | `NpgsqlHistoryRepository.cs`, `NpgsqlMigrator.cs`, `NpgsqlDatabase.cs` and `NpgsqlModificationCommandBatch.cs` at tag `v11.0.0` of npgsql/efcore.pg; `Migrator.cs`, `MigrationCommandExecutor.cs`, `DbContext.cs` and `CoreStrings.Designer.cs` at tag `v11.0.0` of dotnet/efcore. `NpgsqlMigrator.cs` and `MigrationCommandExecutor.cs` are identical to their v10.0.4 and v10.0.15 files |

### Set-up

- `postgres/npgsql11/pgprobe.cs`: `postgres/pgprobe.cs` with only its `#:package` line changed to 11.0.0 (and one comment line saying so).
- `postgres/npgsql11/migr-pg11/MigrPg11.csproj`: compiles the `postgres/migr-pg/` sources unchanged, the two migrations dotnet-ef 10.0.15 generated included, for `net11.0` against the provider 11.0.0, with the assembly name `MigrPg` so `postgres/lock-race.sh` runs it as before.
- `postgres/npgsql11/run.sh`: the exact commands, run once on 2026-12-03: a fresh cluster, then `postgres/npgsql11/in-container.sh` in the container (named `r1203-b4-t181-run`, removed on exit; versions, the probe, the build, three races with `PGHOST=host.docker.internal`), the server stopped, the package signatures checked with the host's .NET 10 SDK, and the comparison files written.
- Masking: as in the T-175 outputs, the apps replace durations with `(_ms)`; `out/postgres-npgsql11/compare-concurrency.txt` additionally masks GUIDs, `xmin` values and the version line in both outputs before the diff.

### Results

| Scenario | Output | Result |
|---|---|---|
| C0–C5 | `out/postgres-npgsql11/concurrency.txt`, `compare-concurrency.txt` | after masking, identical to the 10.0.4 output: the same SQL (`RETURNING "Id", xmin;`, `WHERE "Id" = @p1 AND xmin = @p2 RETURNING xmin;`, no `RETURNING` for `[ConcurrencyCheck]`), the same `DbUpdateConcurrencyException` text, the same retries; even the `xmin` values were the same (754 → 760 → 761, retry 762; 763; 764 and 765) |
| C6 `REPEATABLE READ`, no token | same | `is DbUpdateConcurrencyException = True`; chain `Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException: An error occurred while saving the entity changes. See the inner exception for details.` → `Npgsql.PostgresException: SqlState = 40001, IsTransient = True, MessageText = could not serialize access due to concurrent update`; no `InvalidOperationException`, no `DbUpdateException` level, and no `fail: CoreEventId.SaveChangesFailed[10000]` entry (10.0.4 wrote one) |
| Three instances at once | `out/postgres-npgsql11/lock-race-1.txt` … `-3.txt`, `lock-race-summary.txt` | 3 of 3 runs as on 10.0.4: the instance that applied `Initial` later fails on `AddRating` with `Npgsql.PostgresException: 42701: column "Rating" of relation "Blogs" already exists` (exit 1; `app2` in runs 1 and 2, `app1` in run 3), one instance applies `AddRating`, one logs `No migrations were applied. The database is already up to date.`; the history holds each migration once, product version `11.0.0` |
| History-table set-up on 11.0.0 | same | `SELECT pg_catalog.to_regclass('"__EFMigrationsHistory"') IS NOT NULL`, then a `DO $EFHistory$` block with `CREATE TABLE IF NOT EXISTS` and an `EXCEPTION WHEN duplicate_schema OR duplicate_table OR duplicate_object OR unique_violation THEN NULL` handler, committed by all three instances; no failed command before the lock (10.0.4 logged a failed history `SELECT` in every instance and failed `CREATE TABLE IF NOT EXISTS` in runs 1 and 2) |

The 11.0.0 runs differ from the 10.0.4 runs in more than the package: Linux processes in a container instead of native Windows processes, connected through Docker Desktop. The C6 change and the unchanged lock both follow from the sources above.

### npgsql/efcore.pg#4162 on 2026-12-03

Read with `gh` at about 11:45 and again at 12:03 (UTC+7): the issue is open, with no milestone and no label. Its one comment, from a maintainer on 2026-11-25 and marked as AI-generated triage, reproduced the failure on 11.0.0 / EF Core 11.0.0 and 10.0.4 / EF Core 10.0.15, not on 9.0.4 / EF Core 9.0.1. The linked pull request npgsql/efcore.pg#4163 (session-level `pg_advisory_lock`, `LockReleaseBehavior.Connection`) is open, unmerged and unreviewed; the EF Core side is dotnet/efcore#39824 (open, milestone 12.0.0) with pull request dotnet/efcore#39868 (open). The newest releases are v11.0.0 and v10.0.4, both of 2026-11-20, and the newest commit to `NpgsqlHistoryRepository.cs` on `main` is #4071 of 2026-10-22; the `hotfix/11.0.1` branch has no commit for it either. So no release fixes the race, and the run above confirms it on 11.0.0.

### Downloads

From nuget.org into the lab's `NUGET_PACKAGES` folder on 2026-12-03, by the restores in the container: `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0, `Npgsql` 11.0.0, `Microsoft.EntityFrameworkCore`, `.Relational`, `.Abstractions` and `.Analyzers` 11.0.0, `Microsoft.Extensions.Caching.Memory`, `.DependencyInjection` and `.Logging` 11.0.0 (9 packages; licences MIT and PostgreSQL). `dotnet nuget verify --all` exited 0 for all 9 (`out/postgres-npgsql11/nuget-verify.txt`): `signatures=2` for the 7 Microsoft packages, `signatures=1` (repository only) for the two Npgsql packages. The SDK image and the PostgreSQL 18.7 build were already on the machine.

## SQL Server pass (tracker item T-182)

Repeats the concurrency probe and the migration-lock checks against SQL Server with `Microsoft.EntityFrameworkCore.SqlServer` 10.0.15. The SQLite and PostgreSQL outputs were not touched.

### Versions

| Item | Value |
|---|---|
| Host | As above: Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401 with runtime 10.0.12, Git Bash 2.56.0, Docker Desktop 29.9.2. The probes ran natively (Windows 11 x64 native, Smart App Control off) and reached the server through a published port |
| Server | `mcr.microsoft.com/mssql/server:2025-latest`, pulled on 2026-12-03, digest `sha256:05644dad1266ca3d445d1e8f6d2ebb9a6a03df9a39376e0f7b48917356dca9d9` (created 2026-11-05, linux/amd64). Run as the container `r1203-b4-t182-mssql` with `ACCEPT_EULA=Y`, `MSSQL_PID=Developer`, a random `sa` password made for the lab (passed in the environment, never written to the repository or printed), port 1433 published on `127.0.0.1:14331` only, and no volume; removed at the end of `sqlserver/run.sh`. `SELECT @@VERSION`: `Microsoft SQL Server 2025 (RTM-CU11) (KB5129223) - 17.0.5065.9 (X64) Nov  4 2026 14:59:40 Copyright (C) 2025 Microsoft Corporation Enterprise Developer Edition (64-bit) on Linux (Ubuntu 24.04.5 LTS) <X64>` (four lines in `out/sqlserver/server.txt`, joined here) |
| Packages | `Microsoft.EntityFrameworkCore.SqlServer` 10.0.15 (EF Core 10.0.15, `Microsoft.Data.SqlClient` 6.1.7, which brings `Microsoft.Data.SqlClient.SNI.runtime` 6.0.3) and, for `migr-ss`, `Microsoft.EntityFrameworkCore.Design` 10.0.15, restored from nuget.org into the lab's own `NUGET_PACKAGES` folder; the `dotnet-ef` 10.0.15 tool installed with `--tool-path` from the package file T-107 had downloaded (no new download) |
| Sources read | `SqlServerHistoryRepository.cs`, `SqlServerMigrationDatabaseLock.cs`, `SqlServerDatabaseCreator.cs`, `SqlServerMigrationsSqlGenerator.cs`, `SqlServerUpdateSqlGenerator.cs`, `SqlServerExecutionStrategy.cs`, `SqlServerTransientExceptionDetector.cs`, `Migrator.cs` and `HistoryRepository.cs` at tag `v10.0.15` of dotnet/efcore; the Git blob hashes of the saved copies equal the tag's |

### Set-up

- `sqlserver/sqlprobe.cs`: the model and scenarios of `postgres/pgprobe.cs` on SQL Server, as a file-based app (`SQLPROBE_DB="<connection string>" dotnet run sqlprobe.cs`; it drops and recreates the database it names). `Doc` has a `[Timestamp] byte[] RowVersion`. C0–C5 follow the PostgreSQL scenarios; C6 uses `SNAPSHOT` (after `ALTER DATABASE … SET ALLOW_SNAPSHOT_ISOLATION ON`) where the PostgreSQL probe used `REPEATABLE READ`; C7 resolves a `rowversion` conflict with `ReloadAsync` ("store wins"); C8 deletes a row another context changed and updates a row another context deleted; C9 runs the C6 sequence under `REPEATABLE READ` and lists the blocked requests after a fixed 2 s pause. Each context sets `Application Name=sqlprobe-<A|B>`.
- `sqlserver/migr-ss/`: the SQL Server build of the `src/migr` probe (`MigrSs.csproj`, `AppDb.cs`, `Program.cs`), with the modes of `postgres/migr-pg` plus `drop`, `run-script <file>` (runs a `dotnet ef migrations script` file batch by batch, split on `GO` lines, as sqlcmd would), `hold-lock <seconds>` (takes EF Core's application lock from another session) and `version`; `MIGR_TIMEOUT=<seconds>` sets the command timeout. `MIGR_WHO` becomes the connection's `Application Name`, so `locks` (a query on `sys.dm_exec_sessions`, `sys.dm_exec_requests`, the `APPLICATION` rows of `sys.dm_tran_locks` and `sys.dm_exec_input_buffer`) shows which instance each session serves. `Migrations/` was generated by `dotnet-ef migrations add` from `src/migr-model/v1.cs` (`Initial`) and `v2.cs` (`AddRating`); one line was then added by hand at the end of each `Up()`, `LabPause.Server(migrationBuilder, nameof(<migration>))`, which emits `WAITFOR DELAY '00:00:<n>'` only when `MIGR_PAUSE_IN` names that migration. `MIGR_CLIENT_PAUSE="<text>|<seconds>"` works as in `migr-pg`.
- `sqlserver/lock-race.sh <database> [nodb]`: as `postgres/lock-race.sh`, with `WAITFOR DELAY '00:00:10'` in `Initial`; `nodb` drops the database first instead of emptying it.
- `sqlserver/kill-lock.sh <server|client> <database>`: as `postgres/kill-lock.sh`; the server-side pause is `WAITFOR DELAY '00:00:25'`, under the 30 s default command timeout, and the client-side pause 30 s.
- `sqlserver/held-lock.sh <database>`: another session holds the application lock for 60 s while `app1` (default command timeout) and `app2` (`MIGR_TIMEOUT=120`) call `Migrate()`; checks after fixed pauses of 5 s and 40 s.
- `sqlserver/run.sh`: the exact commands, run once on 2026-12-03 to produce `out/sqlserver/`: the server, the build and the two scripts, the probe, the startup migration, the idempotent script run twice, three races on an empty database and three with no database, the two kills, the held lock, the container's removal, then the package signatures and licences. Durations are masked as `(_ms)` and the process ids in `taskkill` output as `<pid>`.

### Results

| Scenario | Output | Result |
|---|---|---|
| Server | `out/sqlserver/server.txt` | SQL Server 2025 RTM-CU11 17.0.5065.9, `Enterprise Developer Edition (64-bit)`, `EngineEdition` 3; `@@LOCK_TIMEOUT` of a new session -1 |
| C0 schema | `out/sqlserver/concurrency.txt` | `EnsureCreated` ran `CREATE DATABASE`, then `ALTER DATABASE [efprobe] SET READ_COMMITTED_SNAPSHOT ON` inside `IF SERVERPROPERTY('EngineEdition') <> 5`; `[RowVersion] rowversion NOT NULL` (`sys.columns`: `timestamp`, 8 bytes); the insert ended `OUTPUT INSERTED.[Id], INSERTED.[RowVersion]`; the row and `@@DBTS` both `0x00000000000007D1` |
| C1 no token | same | both `UPDATE [Notes] SET [Likes] = @p0 OUTPUT 1 WHERE [Id] = @p1;` succeed, `Likes` = 1 |
| C2 `[ConcurrencyCheck]` | same | `UPDATE [Accounts] SET [Balance] = @p0, [Version] = @p1 OUTPUT 1 WHERE [Id] = @p2 AND [Version] = @p3;` after `SET IMPLICIT_TRANSACTIONS OFF; SET NOCOUNT ON;`; second save `DbUpdateConcurrencyException`; current 70, original 100, database 150; retry 120 |
| C3 delete after a concurrent change | same | `DELETE FROM [Accounts] OUTPUT 1 WHERE [Id] = @p0 AND [Version] = @p1;`, `DbUpdateConcurrencyException` |
| C4 `rowversion` token | same | `UPDATE [Docs] SET [Title] = @p0 OUTPUT INSERTED.[RowVersion] WHERE [Id] = @p1 AND [RowVersion] = @p2;`; A's tokens `…07D1` → `…07D2` → `…07D3` (both saves succeed), B's save from `…07D1` fails, retry after `OriginalValues.SetValues(databaseValues)` succeeds (`…07D4`) |
| C5 `rowversion` and writes outside EF Core | same | `UPDATE Docs SET Title = Title` on another connection changes `…07D4` → `…07D5` and A's next save fails; two rows inserted by one `MERGE … OUTPUT INSERTED.[Id], INSERTED.[RowVersion], i._Position;` get `…07D6` and `…07D7`, updating one gives it `…07D8`; `@@DBTS` `…07D8` |
| C6 `SNAPSHOT`, no token | same | `InvalidOperationException: An exception has been raised that is likely due to a transient failure. Consider enabling transient error resiliency by adding 'EnableRetryOnFailure' to the 'UseSqlServer' call.` → `DbUpdateException` → `SqlException` 3960 `Snapshot isolation transaction aborted due to update conflict. …`; not a `DbUpdateConcurrencyException`; `Likes` keeps B's 2 |
| C7 "store wins" | same | after the conflict, `ReloadAsync` turned the entry from `Modified` (B's title, `…07D5`) into `Unchanged` (A's title, `…07D9`); `SaveChanges` then returned 0 |
| C8 deletes | same | B's delete of a row A changed: `DbUpdateConcurrencyException`, then `ReloadAsync` and the same delete returned 1; B's update of a row A deleted: `DbUpdateConcurrencyException`, `GetDatabaseValuesAsync` returned `null`, `ReloadAsync` left the entry `Detached` |
| C9 `REPEATABLE READ`, no token | same | B's update waited (`LCK_M_X`, blocked by `sqlprobe-A`) until A updated and committed, then wrote its own stale value: both saves returned 1, `Likes` 3 after two increments from 2 |
| `Migrate()` on an empty database | `out/sqlserver/startup-migrate.txt` | `SELECT 1`, `AcquiringMigrationLock`, `sp_getapplock @Resource = '__EFMigrationsLock', @LockOwner = 'Session', @LockMode = 'Exclusive'`, the history table created in its own `ReadCommitted` transaction, the history read once, each migration in its own `ReadCommitted` transaction, one `sp_releaseapplock` at the end |
| Scripts | `out/sqlserver/script.sql`, `script-idempotent.sql`, `script-idempotent-runs.txt` | plain: `BEGIN TRANSACTION; … COMMIT;` per migration with `GO` between batches; idempotent: `IF NOT EXISTS (SELECT * FROM [__EFMigrationsHistory] WHERE [MigrationId] = N'…') BEGIN … END;` around each statement; neither takes the lock. Run twice batch by batch on one database: `3 batches ran without error; rows affected in total: 2`, then `0`; two history rows |
| Three instances at once, empty database | `out/sqlserver/lock-race-1.txt` … `-3.txt` | 3 of 3 runs: one instance in `WAITFOR` with `X, GRANT` on `[__EFMigrationsLock]`, two in `sp_getapplock` with `LCK_M_X` and `X, WAIT`; all exit 0; one applies both migrations, two log `No migrations were applied. The database is already up to date.`; the history holds each migration once |
| Three instances at once, no database | `out/sqlserver/lock-race-nodb-1.txt` … `-3.txt` | 3 of 3 runs: two instances fail on `CREATE DATABASE` with `SqlException` `Number 1801: Database '…' already exists. Choose a different database name.` (exit 1); the third creates the database (with `READ_COMMITTED_SNAPSHOT ON`), migrates and exits 0 |
| Kill during a statement | `out/sqlserver/kill-server.txt` | before the kill `app1` is `running`, `suspended:WAITFOR`, `X, GRANT`, 1 open transaction; 3 s after `taskkill` no session is left and `app2` and `app3` have exited 0 (`app2` applied `AddRating`, `app3` nothing); no server log line about the kill |
| Kill while idle in the transaction | `out/sqlserver/kill-client.txt` | before the kill `app1` is `sleeping`, `X, GRANT`, 1 open transaction; afterwards as in the previous row |
| Lock held by another session for 60 s | `out/sqlserver/held-lock.txt` | `app1` (30 s command timeout): failed `sp_getapplock`, failed `sp_releaseapplock`, `SqlException` `Number -2: Execution Timeout Expired.`, exit 1; `app2` (`MIGR_TIMEOUT=120`): still waiting at the 40 s check, then applied both migrations, exit 0 |
| Signatures and licences | `out/sqlserver/nuget-verify.txt`, `nuget-licences.txt` | `dotnet nuget verify --all` exited 0 for all 70 packages: `signatures=2` for 69, `signatures=1` (repository only) for `Mono.TextTemplating` 3.0.0. Licences: 67 `MIT` expressions, `System.Security.Cryptography.ProtectedData` 4.5.0 by URL to the dotnet/corefx `LICENSE.TXT` (MIT), and two licence files, the Microsoft Software License Terms of `Microsoft.Data.SqlClient.SNI.runtime` 6.0.3 and `Microsoft.Identity.Client.NativeInterop` 0.20.6 |

### Downloads

From nuget.org into the lab's own `NUGET_PACKAGES` folder on 2026-12-03, by the restores of `sqlserver/migr-ss` and `sqlserver/sqlprobe.cs`: `Microsoft.EntityFrameworkCore.SqlServer` 10.0.15 and `Microsoft.EntityFrameworkCore.Design` 10.0.15 with their dependencies, 70 packages in all (`out/sqlserver/nuget-licences.txt` lists each with its licence). From mcr.microsoft.com: the image `mcr.microsoft.com/mssql/server:2025-latest` at the digest above, which stays on the machine. Not downloaded: the `dotnet-ef` 10.0.15 tool (T-107's package file). Neither the packages nor the image are in the repository. Licences, approved by V for this lab on 2026-12-03 before the run: the SQL Server 2025 Developer edition licence of the image (development and test only, accepted with `ACCEPT_EULA=Y`), and the Microsoft Software License Terms of `Microsoft.Data.SqlClient.SNI.runtime` 6.0.3 and `Microsoft.Identity.Client.NativeInterop` 0.20.6, which are not open-source licences; every other package is under MIT.

## Quiet-wave timing pass (tracker item T-174)

Times and allocations of the `bench` scenario: `Posts.Include(p => p.Blog)` over 20 blogs with 100 posts each (2,000 posts per query) as `AsTracking`, `AsNoTracking` and `AsNoTrackingWithIdentityResolution`, a new context per iteration. Run on 2026-12-03 between 13:37:27 and 13:38:06 (UTC+7), natively on Windows 11 x64 (Smart App Control off), alone on the machine: no other lab job ran at the time.

### Versions

| Item | Value |
|---|---|
| Host | As above: Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, 31.8 GB, AC power, .NET SDK 10.0.401 with runtime 10.0.12 |
| Program | `src/efprobe.cs` of this folder, unchanged: the copy that ran is byte-for-byte the committed file (SHA-256 `5781ee35fc06aabb1f535fef1934e9a32233f4e59c4451c0e7c1a3bcba9e03cb`), with the packages of the T-107 restore (`Microsoft.EntityFrameworkCore.Sqlite` 10.0.15, SQLite 3.53.3) through `NUGET_PACKAGES`; no new download |

### Set-up

A PowerShell wrapper (not committed: it holds only machine paths and the steps below) ran, from the lab copy with `NUGET_PACKAGES` set to its package folder:

1. `dotnet run src/efprobe.cs -c Release -- bench <lab>\work 5` once, to build the app before the measured runs; its output is `out/bench-quiet/warmup.txt`, and the doc uses it only to show that round 1's extra cost depends on the iteration count.
2. Three times: wait until Windows' `\Processor(_Total)\% Processor Time`, averaged over 2 s, is below 20%, then `dotnet run src/efprobe.cs -c Release -- bench <lab>\work 50`. Outputs: `out/bench-quiet/run1.txt` to `run3.txt`; `out/bench-quiet/runlog.txt` holds the CPU use before each run (18.5%, 18.9%, 19.9%) and the result lines.

`Scenarios.Bench` seeds the database, then runs the three modes in that order twice in the same process, 50 iterations each. Per mode and round it prints `alloc/iter`, the growth of `GC.GetAllocatedBytesForCurrentThread()` divided by the iterations, in KB of 1,024 bytes, and `time/iter`, a `Stopwatch` over the iterations divided by their number. The measured loop calls the synchronous `ToList()` and has no `await`.

### Results

| Mode | Round 1, run 1 / 2 / 3 | Round 2, run 1 / 2 / 3 | Output |
|---|---|---|---|
| `AsTracking` | 65.154 / 64.759 / 61.997 ms; 2,748.9 / 2,748.8 / 2,748.9 KB | 17.122 / 16.500 / 15.584 ms; 2,657.8 / 2,657.8 / 2,658.2 KB | `out/bench-quiet/run1.txt` … `run3.txt` |
| `AsNoTracking` | 14.882 / 14.405 / 12.925 ms; 1,951.3 / 1,951.3 / 1,950.9 KB | 10.467 / 9.935 / 9.171 ms; 1,946.2 / 1,946.0 / 1,946.3 KB | same |
| `AsNoTrackingWithIdentityResolution` | 21.328 / 21.833 / 20.419 ms; 3,381.9 / 3,382.0 / 3,382.1 KB | 19.400 / 17.608 / 19.044 ms; 3,378.4 / 3,378.4 / 3,378.3 KB | same |
| Warm-up, 5 iterations | `AsTracking` 127.813 ms, 2,987.2 KB | `AsTracking` 62.371 ms, 2,722.1 KB | `out/bench-quiet/warmup.txt` |

Every line reports `rows/iter=2000`. `knowledge/ef-core/dbcontext-and-change-tracking.md` (How it works 5) uses round 2, with the median of the three runs, and explains why round 1 is left out.

## Npgsql 11 rerun (tracker item T-184, 2026-12-04)

`postgres/npgsql11/rerun-2026-12-04/` reruns on `Npgsql.EntityFrameworkCore.PostgreSQL` 11.0.0 the three PostgreSQL checks the T-181 pass left on 10.0.4: `Migrate()` on an empty database, the idempotent script applied twice, and `kill-lock.sh`. Its README has the versions, the differences from the 10.0.4 runs (the script written through `IMigrator.GenerateScript` instead of the `dotnet-ef` tool, `kill -9` in the container instead of `taskkill /F`), the results and the upstream status on 2026-12-04; its outputs and their diffs against `out/postgres/` are in its own `out/` folder. The recorded 10.0.4 and T-181 outputs were not touched.
