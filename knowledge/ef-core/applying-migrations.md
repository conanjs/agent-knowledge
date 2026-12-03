---
schema: knowledge-doc/v1
type: concept
topic: ef-core
status: verified
applies-to: ["EF Core 10.0.15 with Microsoft.Data.Sqlite 10.0.15 (SQLite 3.53.3) and the dotnet-ef 10.0.15 tool on .NET 10 (SDK 10.0.401, runtime 10.0.12), Windows 11 x64 native (Smart App Control off)"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [ef-core, migrations, migration-bundle, efbundle, database-migrate, dotnet-ef, migration-lock, efmigrationslock, efmigrationshistory, pending-model-changes, ensurecreated, sql-script, idempotent-script, sqlite, deployment]
ranked-sources: true
---

# Applying EF Core migrations: bundle, SQL script or `Database.Migrate()` at startup

## Summary
**TL;DR:** A migration is a class that `dotnet ef migrations add` generates with an `Up` and a `Down` method; once applied, its ID is a row in `__EFMigrationsHistory`. You apply migrations with a SQL script (reviewable, no lock), a migration bundle (an executable for automated deployment), `dotnet ef database update` (local development) or `Database.Migrate()` in the application. Since EF Core 9 the bundle, the tools and `Migrate()` take a database-wide lock first; on SQLite that lock is a row in `__EFMigrationsLock`, and a row left behind by a killed process makes every later migration wait with no time limit (in the lab: three instances still waiting after 10 s, all finishing once the row was deleted). EF Core 10 applies each migration in its own transaction. `Migrate()` throws when the model has changes without a migration, and fails after `EnsureCreated()`.
**Use this when:** you choose how a deployment applies schema changes, an app or bundle stops at "Acquiring an exclusive lock for migration application", `Migrate()` throws `PendingModelChangesWarning`, a SQLite deployment needs an idempotent script, or `dotnet ef` reports `NETSDK1004`.
**Not this doc:** DbContext lifetime and pooling → `ef-core/dbcontext-and-change-tracking.md`; schema changes on a live PostgreSQL database (locks taken by `ALTER TABLE`, multi-phase migrations, roles) → `postgresql/operations-and-migrations.md`.

## Problem
An app that calls `Database.Migrate()` at startup runs it once per instance. Before EF Core 9, several instances could try to apply the same migration at the same time and fail, or corrupt data ✅[^applying]. In the lab, three instances of one program called `Migrate()` on the same SQLite file on EF Core 10.0.15 and were let through together (the worked example below): one logged `Applying migration` for both migrations, the other two `No migrations were applied. The database is already up to date.`, and the history table held each migration once ✅[^lab-lock]. The lock that gives this result has its own failure: on SQLite it can be left behind by a process that ends unexpectedly, and then no later migration completes ✅[^sqlite].

## Mental model
**Analogy:** a workshop with a work-order log and one key to the workroom. Each migration is a numbered work order; the history table is the log of finished orders, and the migrator does the orders not yet in the log, in number order. Before it starts, it takes the key; anyone else who arrives waits at the door. If a worker leaves with the key in their pocket (a crash), everyone waits until someone puts a new key on the hook by hand.

**Artifact** (lab: `Database.Migrate()` on an empty SQLite file, logging filtered to commands, migration events and transactions ✅[^lab-startup]):
```console
info: RelationalEventId.AcquiringMigrationLock[20411]
      Acquiring an exclusive lock for migration application. …
      CREATE TABLE IF NOT EXISTS "__EFMigrationsLock" ( …
      INSERT OR IGNORE INTO "__EFMigrationsLock"("Id", "Timestamp") VALUES(1, '2026-12-03 02:54:31.8444116+00:00');
      SELECT changes();
      Began transaction with isolation level 'Serializable'.
      CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory" ( …
      Committed transaction.
      Began transaction with isolation level 'Serializable'.
      SELECT "MigrationId", "ProductVersion" FROM "__EFMigrationsHistory" ORDER BY "MigrationId";
info: RelationalEventId.MigrationApplying[20402]
      Applying migration '20261203025251_Initial'.
      CREATE TABLE "Blogs" ( …
      INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion") VALUES ('20261203025251_Initial', '10.0.15');
      Committed transaction.
info: RelationalEventId.MigrationApplying[20402]
      Applying migration '20261203025259_AddRating'.
      Began transaction with isolation level 'Serializable'.
      ALTER TABLE "Blogs" ADD "Rating" INTEGER NOT NULL DEFAULT 0;
      INSERT INTO "__EFMigrationsHistory" ("MigrationId", "ProductVersion") VALUES ('20261203025259_AddRating', '10.0.15');
      Committed transaction.
      DELETE FROM "__EFMigrationsLock";
```
Lines are shortened (`…`), multi-line statements joined, and the level and event-name lines of commands and transactions left out; the full log is in the lab output.

## How it works
Four actors take part:
- **`dotnet ef` (the design-time tools)** — its job: generate migrations, scripts and bundles, via building the project and running its code to construct the DbContext.
- **The migrator** (inside `Database.Migrate()`, a bundle or `dotnet ef database update`) — its job: apply the migrations the database lacks, in order, via a lock and one transaction per migration.
- **`__EFMigrationsHistory`** — its job: record which migrations are applied, via one row per migration ID with the EF Core version that applied it.
- **`__EFMigrationsLock`** (SQLite only) — its job: let one migrator proceed at a time, via a single row with `Id = 1`.

```
 dotnet ef migrations add ──► Migrations/<id>_<Name>.cs (Up, Down) + model snapshot
 dotnet ef migrations bundle ──► efbundle.exe        dotnet ef migrations script ──► SQL file (no lock)
                                     │
 app startup: Database.Migrate() ────┤
                                     ▼
       lock: INSERT OR IGNORE row 1 into __EFMigrationsLock  (another migrator: wait)
       read __EFMigrationsHistory → pending = migrations in the assembly − applied IDs
       for each pending:  BEGIN → Up() operations → INSERT history row → COMMIT
       unlock: DELETE FROM __EFMigrationsLock
```

1. **`dotnet ef`: generating.** The lab's `migrations add Initial` and `migrations add AddRating` wrote one class per migration (`AddRating`'s `Up` adds the `Rating` column and its `Down` drops it), a `.Designer.cs` file each and `AppDbModelSnapshot.cs` ✅[^lab-cli]. The tools execute application code to build the DbContext, so the environment matters: with neither `ASPNETCORE_ENVIRONMENT` nor `DOTNET_ENVIRONMENT` set they use `Development` ✅[^applying], and the lab's bundle logged `Using environment 'Development'.` ✅[^lab-bundle].
2. **Migrator: the lock.** Since EF Core 9, `Migrate`, `MigrateAsync`, bundles and `database update` take a database-wide lock before applying anything, hold it for the whole run including seeding, and release it when the run completes; SQL scripts are outside it ✅[^applying]. SQL Server uses `sp_getapplock`, which the server releases when the connection closes; SQLite has no application locks, so EF Core creates `__EFMigrationsLock` and inserts a row ✅[^sqlite]. The lab saw `INSERT OR IGNORE INTO "__EFMigrationsLock"("Id", "Timestamp") VALUES(1, …); SELECT changes();` ✅[^lab-startup].
3. **Migrator: what is pending.** It creates the history table if it is missing and reads the applied IDs ordered by `MigrationId` ✅[^lab-startup]; a migration whose ID is not there is pending.
4. **Migrator: one transaction per migration.** Each migration ran in its own transaction (`Began transaction with isolation level 'Serializable'` … `Committed transaction.`), with its history row inserted inside it ✅[^lab-startup]. EF Core 9 applied all pending migrations in one transaction; EF Core 10 reverted to one transaction per migration ✅[^ef9].
5. **Migrator: release.** The run ended with `DELETE FROM "__EFMigrationsLock";` ✅[^lab-startup]. A second bundle run printed `No migrations were applied. The database is already up to date.` ✅[^lab-bundle].
6. **Rolling back.** A target migration reverts every newer one: `efbundle.exe 20261203025251_Initial` printed `Reverting migration '20261203025259_AddRating'.` ✅[^lab-bundle]; `0` reverts all ✅[^applying]. A rollback runs the `Down` methods and may lose data ✅[^applying].

## Worked example
Lab `held-lock.sh`: a SQLite file with the lock table and one lock row (`1 | 2026-12-03 00:00:00+00:00`), as a killed migrator would leave it; then three instances call `Database.Migrate()` ✅[^lab-lock].
```console
3. after a fixed 10 s pause, with the lock row still present:
   app1: running; its output so far: … Acquiring an exclusive lock for migration application. …
   app2: running; …
   app3: running; …
[check] tables: __EFMigrationsLock
4. delete the lock row
[setup] DELETE FROM "__EFMigrationsLock" -> rows affected: 1
   app1 exit code = 0
   app2 exit code = 0
   app3 exit code = 0
6. migrations applied across the three logs: 2
```
After 10 s no instance had created even the history table. Once the row was deleted, all three returned: `app1` applied both migrations, `app2` and `app3` logged `No migrations were applied. The database is already up to date.` ✅[^lab-lock]. The SQLite provider page says each attempt waits indefinitely and gives the fix: `DROP TABLE "__EFMigrationsLock";` or `DELETE FROM "__EFMigrationsLock";`, after which the table is recreated as needed ✅[^sqlite]. The 10 s pause is fixed by the script; the lab did not wait longer.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Model changed, no migration added | `dotnet ef migrations has-pending-model-changes` printed `Changes have been made to the model since the last migration. Add a new migration.` (exit 1); `Migrate()` threw `InvalidOperationException: An error was generated for warning 'Microsoft.EntityFrameworkCore.Migrations.PendingModelChangesWarning' …` ✅[^lab-other] | Since EF Core 9, `Migrate` and `database update` throw on pending model changes ✅[^ef9]; 10.0.15 sets this warning to throw by default ✅[^src-opts]; the docs suggest the `has-pending-model-changes` check in CI ✅[^applying] |
| `EnsureCreated()` before `Migrate()` | `SqliteException: SQLite Error 1: 'table "Blogs" already exists'.` ✅[^lab-other] | `EnsureCreated` creates the schema without migrations, so `Migrate` fails ✅[^applying] |
| `Migrate()` inside `BeginTransaction()` | On 10.0.15: warning `RelationalEventId.MigrationsUserTransactionWarning[20412]` logged, no exception, both migrations applied, no `__EFMigrationsLock` table created ✅[^lab-other] | The EF Core 9 breaking-change page says this throws ✅[^ef9]; the 10.0.15 default throw list (`RelationalOptionsExtension.cs`) does not include this warning ✅[^src-opts]; whether 9.0 threw was not tested. Either way the external transaction prevents the lock ✅[^ef9], and the docs call it not supported ✅[^applying] |
| `migrations script --idempotent` on SQLite | `Generating idempotent scripts for migrations is not currently supported for SQLite.` ✅[^lab-cli] | SQLite has no procedural language for the if-then checks ✅[^sqlite] |
| Plain SQL script | One `BEGIN TRANSACTION; … COMMIT;` per migration, history rows included ✅[^lab-cli] | Scripts run outside EF Core, so no migration lock ✅[^applying] |
| `dotnet ef` on a project never restored | `error NETSDK1004: Assets file '…\obj\project.assets.json' not found.` then `Unable to retrieve project metadata.`; after `dotnet restore` the command listed both migrations ✅[^lab-cli] | EF Core 10 tools rely on the `ResolvePackageAssets` MSBuild task ✅[^break10]; older tool versions were not tested |
| Project with `<TargetFrameworks>` | EF Core 10 tools require `--framework` ✅[^break10] | Same task, not available for multi-targeted projects ✅[^break10] |
| Bundle connection and settings | `--connection` overrides the connection from `AddDbContext` or `OnConfiguring` ✅[^lab-bundle]; settings files are read from the bundle's directory ✅[^applying] | Set the environment explicitly when building and running a bundle; keep production connection strings out of source control and out of the bundle ✅[^applying] |
| SQLite `ALTER` operations it lacks | EF Core rebuilds the table, only for objects in the model ✅[^sqlite] | Not tested in the lab |

## Trade-offs
The applying-migrations page compares the four ways ✅[^applying]:

| Way | Recommended use | SQL reviewed first | Needs SDK and source where it runs | Migration lock | Runs seeding |
|---|---|---|---|---|---|
| SQL script | DBA-controlled or review-gated deployment | Yes | No | No | No |
| Migration bundle | Automated deployment | No | No | Yes | Yes |
| `dotnet ef database update` | Local development and testing | No | Yes | Yes | Yes |
| `Database.Migrate()` at runtime | Apps that accept startup-migration trade-offs | No | No | Yes | Yes |

At runtime, the application's own identity needs schema-change rights, nobody sees the SQL first, and rollback is harder; the docs prefer a separate step when review, least-privilege credentials, coordinated rollout or high availability matter ✅[^applying]. A bundle cannot yet show the SQL it will run or list its migrations ✅[^applying].

## Takeaways
- Use a migration bundle for automated deployment and a SQL script when the SQL must be reviewed; keep `Migrate()` at startup for apps that accept its trade-offs. [rule-candidate]
- Run `dotnet ef migrations has-pending-model-changes` in CI so a missing migration fails the build, not the deployment. [rule-candidate]
- On SQLite, a migration stuck at "Acquiring an exclusive lock" usually means a leftover `__EFMigrationsLock` row; clear it once no migrator is running.
- Do not call `EnsureCreated()` before `Migrate()`, and do not wrap `Migrate()` in your own transaction.
- Set `ASPNETCORE_ENVIRONMENT` or `DOTNET_ENVIRONMENT` explicitly when you build and run a bundle.

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [Migr's Program.cs](../../research/dotnet/efcore-lab/src/migr/Program.cs) and [`Database.Migrate()` at startup](../../research/dotnet/efcore-lab/out/migr/startup-migrate.txt) — Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, SQLite 3.53.3, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `run.sh`). [^lab-startup]
- [The bundle runs](../../research/dotnet/efcore-lab/out/migr/bundle.txt) — `efbundle.exe` built by `dotnet ef migrations bundle` (dotnet-ef 10.0.15), same machine, 2026-12-03. [^lab-bundle]
- [held-lock.sh](../../research/dotnet/efcore-lab/src/held-lock.sh) and [its output](../../research/dotnet/efcore-lab/out/migr/held-lock.txt) — three instances against one SQLite file with a leftover lock row, same machine, 2026-12-03. [^lab-lock]
- [Pending changes and EnsureCreated](../../research/dotnet/efcore-lab/out/migr/other.txt) and [Migrate in a transaction](../../research/dotnet/efcore-lab/out/migr/migrate-in-tx.txt) — same machine, 2026-12-03. [^lab-other]
- [The generated `AddRating` migration](../../research/dotnet/efcore-lab/src/migr/Migrations/20261203025259_AddRating.cs), [the SQL script](../../research/dotnet/efcore-lab/out/migr/script.sql), [the idempotent attempt](../../research/dotnet/efcore-lab/out/migr/script-idempotent.txt) and [the restore check](../../research/dotnet/efcore-lab/out/migr/tools-restore.txt) — dotnet-ef 10.0.15, same machine, 2026-12-03. [^lab-cli]
- [Applying Migrations](https://learn.microsoft.com/en-us/ef/core/managing-schemas/migrations/applying) — Microsoft, living. Rank 1. Backs: the four ways and their table, runtime migration trade-offs and the pre-EF9 race, migration locking and what it covers, pending-changes check in CI, `EnsureCreated` before `Migrate`, explicit transactions unsupported, bundle environment, connection and settings files, rollback, bundles not showing their SQL. [^applying]
- [SQLite Database Provider - Limitations](https://learn.microsoft.com/en-us/ef/core/providers/sqlite/limitations) — Microsoft, living. Rank 1. Backs: `__EFMigrationsLock` versus `sp_getapplock`, abandoned locks waiting indefinitely and how to clear them, no idempotent scripts, table rebuilds. [^sqlite]
- [Breaking changes in EF Core 9 (EF9)](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-9.0/breaking-changes) — Microsoft, living. Rank 1. Backs: the exception on pending model changes, `MigrationsUserTransactionWarning` and why an external transaction blocks the lock, the single transaction in EF Core 9 reverted in EF Core 10. [^ef9]
- [Breaking changes in EF Core 10 (EF10)](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/breaking-changes) — Microsoft, living. Rank 1. Backs: `--framework` for multi-targeted projects and the tools' use of `ResolvePackageAssets`. [^break10]
- [RelationalOptionsExtension.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.Relational/Infrastructure/RelationalOptionsExtension.cs) — .NET project, 2026. Rank 1. Backs: the relational warnings that throw by default in 10.0.15 (`PendingModelChangesWarning` among them, `MigrationsUserTransactionWarning` not). [^src-opts]

## Related
- `ef-core/dbcontext-and-change-tracking.md` — the DbContext that the tools and the migrator construct.
- `postgresql/operations-and-migrations.md` — multi-phase migrations and separate migration roles on PostgreSQL.
