# EF Core: DbContext, change tracking, loading, concurrency and migrations (tracker items T-107, T-175, T-176)

Checks the behaviours described in `knowledge/ef-core/`. Run on 2026-12-03 natively on Windows 11 x64 (Smart App Control off), and the four probes again in a Linux container. Other jobs shared the machine, so no times are claimed: every result is a count, an outcome or the SQL text EF Core logged, and durations in the logs are replaced with `(_ms)`. The one wait in the lab (10 s in `held-lock.sh`) is a fixed pause chosen by the script, not a measurement.

Two later passes on the same day: the PostgreSQL pass (T-175, `postgres/`, results in `out/postgres/`) repeats the concurrency and migration-lock checks against PostgreSQL 18.7 with the Npgsql provider, and the EF Core 9 pass (T-176, `ef9/`, results in `out/ef9/`) runs the `src/migr` probe against `Microsoft.EntityFrameworkCore.Sqlite` 9.0.23. Their sections are at the end. SQL Server was not run: its image needs a licence approval that was not given, so the SQL Server statements in the docs come from the official pages only. The waits in those passes (`pg_sleep`, client-side sleeps, 2 s and 3 s pauses before a check) are fixed pauses chosen by the scripts, and the server log lines are kept without their timestamps.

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
- `postgres/lock-race.sh <database>`: empties the database and starts three instances that call `Database.Migrate()` together; whichever applies `Initial` also runs `pg_sleep(10)`, so the others are queued on the lock before it commits. Prints the sessions and locks two seconds into that pause, each instance's lock, history, migration, commit and error lines, the final state and the full logs.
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
