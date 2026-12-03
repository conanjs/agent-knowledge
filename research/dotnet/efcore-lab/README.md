# EF Core: DbContext, change tracking, loading, concurrency and migrations (tracker item T-107)

Checks the behaviours described in `knowledge/ef-core/`. Run on 2026-12-03 natively on Windows 11 x64 (Smart App Control off), and the four probes again in a Linux container. Other jobs shared the machine, so no times are claimed: every result is a count, an outcome or the SQL text EF Core logged, and durations in the logs are replaced with `(_ms)`. The one wait in the lab (10 s in `held-lock.sh`) is a fixed pause chosen by the script, not a measurement.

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
