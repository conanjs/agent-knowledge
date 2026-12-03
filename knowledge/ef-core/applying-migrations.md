---
schema: knowledge-doc/v1
type: concept
topic: ef-core
status: verified
applies-to: ["EF Core 10.0.15 with Microsoft.Data.Sqlite 10.0.15 (SQLite 3.53.3) and the dotnet-ef 10.0.15 tool on .NET 10 (SDK 10.0.401, runtime 10.0.12), Windows 11 x64 native (Smart App Control off)", "EF Core 10.0.15 with Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4 (Npgsql 10.0.4) and the dotnet-ef 10.0.15 tool against PostgreSQL 18.7 (native Windows build), same machine", "EF Core 11.0.0 with Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0 (Npgsql 11.0.0) on runtime 11.0.0 in mcr.microsoft.com/dotnet/sdk:11.0 (sha256:df45bb838cf8…, SDK 11.0.100, linux/amd64), against the same PostgreSQL 18.7 server (the three-instance Migrate() race only)", "EF Core 9.0.23 with Microsoft.EntityFrameworkCore.Sqlite 9.0.23 on runtime 10.0.12, same machine (Migrate() in a transaction, and one plain Migrate())", "SQL Server: official docs only, not run"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [ef-core, migrations, migration-bundle, efbundle, database-migrate, dotnet-ef, migration-lock, efmigrationslock, efmigrationshistory, pending-model-changes, ensurecreated, sql-script, idempotent-script, sqlite, deployment, postgresql, npgsql, lock-table, access-exclusive, concurrent-migrations, migrationsusertransactionwarning, ef-core-9, ef-core-11, npgsql-11]
ranked-sources: true
---

# Applying EF Core migrations: bundle, SQL script or `Database.Migrate()` at startup

## Summary
**TL;DR:** A migration is a class that `dotnet ef migrations add` generates with an `Up` and a `Down` method; once applied, its ID is a row in `__EFMigrationsHistory`. You apply migrations with a SQL script (reviewable, no lock), a migration bundle (an executable for automated deployment), `dotnet ef database update` (local development) or `Database.Migrate()` in the application. Since EF Core 9 the bundle, the tools and `Migrate()` take a database-wide lock first; on SQLite that lock is a row in `__EFMigrationsLock`, and a row left behind by a killed process makes every later migration wait with no time limit (in the lab: three instances still waiting after 10 s, all finishing once the row was deleted). EF Core 10 applies each migration in its own transaction. `Migrate()` throws when the model has changes without a migration, and fails after `EnsureCreated()`. On PostgreSQL, the Npgsql 10.0.4 lock is `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE` inside each migration's transaction, so it ends at every commit while the migrator plans the run only once: three instances started together on an empty database re-applied a migration, and one failed with `42701` in each of 3 runs. Npgsql 11.0.0 with EF Core 11.0.0 takes the same lock and failed the same way in 3 of 3 runs; no release had a fix on 2026-12-03. A killed instance's PostgreSQL lock ends when the server notices the lost connection, which waits for a running statement to finish. On EF Core 9.0.23, as on 10.0.15, `Migrate()` inside `BeginTransaction()` only logged `MigrationsUserTransactionWarning`.
**Use this when:** you choose how a deployment applies schema changes, an app or bundle stops at "Acquiring an exclusive lock for migration application", `Migrate()` throws `PendingModelChangesWarning`, a SQLite deployment needs an idempotent script, `dotnet ef` reports `NETSDK1004`, several instances migrate one PostgreSQL database at startup and one fails with `42701 … already exists`, you wonder whether upgrading to Npgsql 11 removes that failure, or you need to know whether a killed migrator leaves a lock behind.
**Not this doc:** DbContext lifetime and pooling → `ef-core/dbcontext-and-change-tracking.md`; schema changes on a live PostgreSQL database (locks taken by `ALTER TABLE`, multi-phase migrations, roles) → `postgresql/operations-and-migrations.md`.

## Problem
An app that calls `Database.Migrate()` at startup runs it once per instance. Before EF Core 9, several instances could try to apply the same migration at the same time and fail, or corrupt data ✅[^applying]. In the lab, three instances of one program called `Migrate()` on the same SQLite file on EF Core 10.0.15 and were let through together (the worked example below): one logged `Applying migration` for both migrations, the other two `No migrations were applied. The database is already up to date.`, and the history table held each migration once ✅[^lab-lock]. The lock that gives this result has its own failure: on SQLite it can be left behind by a process that ends unexpectedly, and then no later migration completes ✅[^sqlite]. On PostgreSQL the opposite failure showed: the Npgsql provider's lock let a second migrator in between two migrations of the first, and in each of 3 runs with three instances on an empty database one instance tried to apply `AddRating` again and exited with `Npgsql.PostgresException: 42701: column "Rating" of relation "Blogs" already exists`, while the history table held each migration once ✅[^lab-pg-race]. The same program built against Npgsql 11.0.0 and EF Core 11.0.0 gave the same exit line in each of its 3 runs ✅[^lab-pg11-race].

## Mental model
**Analogy:** a workshop with a work-order log and one key to the workroom. Each migration is a numbered work order; the history table is the log of finished orders, and the migrator does the orders not yet in the log, in number order. Before it starts, it takes the key; anyone else who arrives waits at the door. If a worker leaves with the key in their pocket (a crash), everyone waits until someone puts a new key on the hook by hand. On PostgreSQL with Npgsql 10 and 11, the worker hangs the key back up after each finished order and takes it again for the next one, while working from the list of open orders read at the start; a colleague who takes the key in between can do an order that is still on the first worker's list, and the first worker then does it a second time (teaching analogy, ours).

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
Five actors take part:
- **`dotnet ef` (the design-time tools)** — its job: generate migrations, scripts and bundles, via building the project and running its code to construct the DbContext.
- **The migrator** (inside `Database.Migrate()`, a bundle or `dotnet ef database update`) — its job: apply the migrations the database lacks, in order, via a lock and one transaction per migration.
- **`__EFMigrationsHistory`** — its job: record which migrations are applied, via one row per migration ID with the EF Core version that applied it.
- **`__EFMigrationsLock`** (SQLite only) — its job: let one migrator proceed at a time, via a single row with `Id = 1`.
- **The PostgreSQL table lock** (Npgsql provider) — its job: let one migrator proceed at a time, via `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE` inside each migration's transaction.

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
The lock and unlock lines are SQLite's. With the Npgsql provider there is no separate lock or unlock step: each `BEGIN` is followed by `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE`, and each `COMMIT` releases it (steps 2 and 5) ✅[^lab-pg-startup].

1. **`dotnet ef`: generating.** The lab's `migrations add Initial` and `migrations add AddRating` wrote one class per migration (`AddRating`'s `Up` adds the `Rating` column and its `Down` drops it), a `.Designer.cs` file each and `AppDbModelSnapshot.cs` ✅[^lab-cli]. The tools execute application code to build the DbContext, so the environment matters: with neither `ASPNETCORE_ENVIRONMENT` nor `DOTNET_ENVIRONMENT` set they use `Development` ✅[^applying], and the lab's bundle logged `Using environment 'Development'.` ✅[^lab-bundle].
2. **Migrator: the lock.** Since EF Core 9, `Migrate`, `MigrateAsync`, bundles and `database update` take a database-wide lock before applying anything, hold it for the whole run including seeding, and release it when the run completes; SQL scripts are outside it ✅[^applying]. With the Npgsql provider the lab found otherwise: the lock lasts one migration's transaction (below, and the worked example) ✅[^lab-pg-race]. SQL Server uses `sp_getapplock`, which the server releases when the connection closes (from the docs only; the lab did not run SQL Server); SQLite has no application locks, so EF Core creates `__EFMigrationsLock` and inserts a row ✅[^sqlite]. The lab saw `INSERT OR IGNORE INTO "__EFMigrationsLock"("Id", "Timestamp") VALUES(1, …); SELECT changes();` ✅[^lab-startup]. The Npgsql provider (source at v10.0.4) runs `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE` and declares `LockReleaseBehavior.Transaction`; its lock object's `Dispose` does nothing ✅[^src-npgsql]. At v11.0.0 the provider still builds the same `LOCK TABLE … IN ACCESS EXCLUSIVE MODE` and declares the same release behavior ✅[^src-npgsql11]. `Transaction` means the lock is released when the transaction commits or rolls back ✅[^src-lockrel]. PostgreSQL has no `UNLOCK TABLE`: a table lock lasts until the transaction ends, and `ACCESS EXCLUSIVE` conflicts with every lock mode, including the `ACCESS SHARE` lock a plain `SELECT` takes ✅[^pg-lock] ✅[^pg-explicit]. For this release behavior EF Core's migrator takes the lock right after it begins its transaction ✅[^src-migrator], and the command executor takes it again in every new transaction it begins ✅[^src-executor] ✅[^src-dblock]. In EF Core 11.0.0 `MigrationCommandExecutor.cs` is unchanged from 10.0.15, and `Migrator.cs` still reads the applied migrations once and plans the run from them ✅[^src-ef11] ✅[^src-executor]. The lab's startup run on PostgreSQL logged `LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE` twice, once in each migration's transaction ✅[^lab-pg-startup].
3. **Migrator: what is pending.** It creates the history table if it is missing and reads the applied IDs ordered by `MigrationId` ✅[^lab-startup]; a migration whose ID is not there is pending. EF Core 10.0.15 reads this list once, under the first lock, and plans the whole run from it ✅[^src-migrator]. On PostgreSQL, Npgsql's migrator first reads the history outside any transaction ✅[^src-npgsql-migrator]; on an empty database that `SELECT` logged `Failed executing DbCommand` and the provider treated the missing table as an empty history ✅[^lab-pg-startup] ✅[^src-npgsql]. It creates the table with `CREATE TABLE IF NOT EXISTS` in its own transaction and catches the duplicate-table and unique-violation errors that concurrent creation can raise ✅[^src-npgsql]; in runs 1 and 2 of the three-instance test, two instances logged a failed `CREATE TABLE IF NOT EXISTS "__EFMigrationsHistory"` and carried on (run 3 had no such failure) ✅[^lab-pg-race]. Npgsql 11.0.0 sets the table up differently: it checks for it with `SELECT pg_catalog.to_regclass('"__EFMigrationsHistory"') IS NOT NULL` and creates it inside a `DO $EFHistory$` block whose `EXCEPTION WHEN duplicate_schema OR duplicate_table OR duplicate_object OR unique_violation THEN NULL` absorbs a concurrent creation inside the server ✅[^src-npgsql11]. In its three runs every instance ran that block and committed, and no command failed before the lock ✅[^lab-pg11-race].
4. **Migrator: one transaction per migration.** Each migration ran in its own transaction (`Began transaction with isolation level 'Serializable'` … `Committed transaction.`), with its history row inserted inside it ✅[^lab-startup]. EF Core 9 applied all pending migrations in one transaction; EF Core 10 reverted to one transaction per migration ✅[^ef9]. The EF Core 9.0.23 run showed the single transaction: one `Began transaction with isolation level 'Serializable'.` before `Applying migration '20261203025251_Initial'.`, one `Committed transaction.` after `AddRating`, then `DELETE FROM "__EFMigrationsLock";` ✅[^lab-ef9]. On PostgreSQL each migration's transaction was `ReadCommitted` ✅[^lab-pg-startup], with Npgsql 11.0.0 too ✅[^lab-pg11-race].
5. **Migrator: release.** The run ended with `DELETE FROM "__EFMigrationsLock";` ✅[^lab-startup]. A second bundle run printed `No migrations were applied. The database is already up to date.` ✅[^lab-bundle]. On PostgreSQL there is no release statement: each migration's `COMMIT` ends the lock ✅[^lab-pg-startup] ✅[^pg-lock].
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

**The same start-up on PostgreSQL.** Lab `lock-race.sh`, run 1 of 3: an empty PostgreSQL 18.7 database and three instances of the PostgreSQL build of the program started together; whichever instance applies `Initial` also runs `SELECT pg_sleep(10)` inside it, so the other two are surely queued before it commits ✅[^lab-pg-race]. Two seconds into that pause, `pg_stat_activity` joined with `pg_locks` on the history table showed (the `AccessShareLock` row of `app2` left out):
```console
app1 | active | Lock:relation | AccessExclusiveLock, granted=false | LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE
app2 | active | Timeout:PgSleep | AccessExclusiveLock, granted=true | SELECT pg_sleep(10)
app3 | active | Lock:relation | AccessExclusiveLock, granted=false | LOCK TABLE "__EFMigrationsHistory" IN ACCESS EXCLUSIVE MODE
```
The three logs then give this order ✅[^lab-pg-race]:
```
 app2                                   app1                                  app3
 LOCK TABLE; read history: none         LOCK TABLE … waits                    LOCK TABLE … waits
 plan: Initial, AddRating
 Initial (+ pg_sleep); COMMIT ────────► gets the lock; reads history: Initial
 LOCK TABLE for AddRating … waits       AddRating; COMMIT ──────────────────► (app3 and app2 get the lock in turn)
                                                                              reads history: both
                                                                              "No migrations were applied."
 gets the lock; runs AddRating from its first plan:
 ALTER TABLE "Blogs" ADD "Rating" integer NOT NULL DEFAULT 0;
 [app2] Npgsql.PostgresException: 42701: column "Rating" of relation "Blogs" already exists
```
Exit codes were `app1` 0, `app2` 1, `app3` 0, and the history held both migrations once ✅[^lab-pg-race]. Runs 2 and 3 gave the same pattern with `app1` in `app2`'s place: the instance that applied `Initial` failed on `AddRating` with `42701` ✅[^lab-pg-race]. The 10 s pause only makes the queue order certain; how often the race hits without it depends on timing, which the lab did not measure.

**The same race on Npgsql 11.0.0.** The program's unchanged sources were built against Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0 (EF Core 11.0.0) and run three times by the same script, from the .NET 11 SDK container against the same PostgreSQL 18.7 server ✅[^lab-pg11-race]. Run 1 showed the same sessions two seconds into the pause (`app2` in `pg_sleep` with `AccessExclusiveLock, granted=true`, `app1` and `app3` waiting with `granted=false`) and ended the same way:
```console
   app1 exit code = 0
   app2 exit code = 1
   app3 exit code = 0
      [app2] Npgsql.PostgresException: 42701: column "Rating" of relation "Blogs" already exists
```
(The exit codes and `app2`'s last line, from steps 3 and 4 of the output.) Run 2 repeated run 1; in run 3 `app1` applied `Initial` and failed on `AddRating`, `app3` applied `AddRating` and `app2` had nothing to apply. In all three runs the history held both migrations once, with `11.0.0` as their product version ✅[^lab-pg11-race]. The two passes differ in more than the package version: the 10.0.4 runs were native Windows processes, the 11.0.0 runs Linux processes in a container reaching the server through Docker Desktop. The failure showed with both clients, and the lock and the plan that cause it belong to the provider and EF Core, unchanged in 11.0.0 (How it works, step 2), not to the client's operating system (analysis, ours).

**Killing the instance that holds the PostgreSQL lock.** Lab `kill-lock.sh`: `Initial` applied, then `app1` starts `AddRating` and holds the lock, `app2` and `app3` start and wait (their first `SELECT` on the history shows `AccessShareLock, granted=false`), and `taskkill /F` ends `app1` ✅[^lab-pg-kill]:

| `app1` was … when killed | 3 s after the kill | Server log for `app1` | Then |
|---|---|---|---|
| Running `SELECT pg_sleep(30)`, a server-side pause after `AddRating`'s `ALTER TABLE` | `app1`'s session still `active`, `Timeout:PgSleep`, `AccessExclusiveLock, granted=true`; `app2` and `app3` still waiting | `could not send data to client: An existing connection was forcibly closed by the remote host.`, then `FATAL: connection to client lost` | Once `app1`'s session was gone, `app2` applied `AddRating`, running the `ALTER TABLE` again because `app1`'s had been rolled back; `app3` logged `No migrations were applied.`; both exit 0 |
| Waiting for the client: `idle in transaction`, `Client:ClientRead`, during a 30 s client-side pause before `AddRating`'s `ALTER TABLE` | No `app1` session left; `app2` and `app3` had exited | `could not receive data from client: An existing connection was forcibly closed by the remote host.`, then `unexpected EOF on client connection with an open transaction` | `app3` applied `AddRating`, `app2` logged `No migrations were applied.`; both exit 0 |

`idle in transaction` means the session is inside a transaction but not running a query, and `ClientRead` that it waits to read from the client ✅[^pg-monitor]. In both cases nothing was left to clean up, unlike SQLite's lock row: the history held each migration once ✅[^lab-pg-kill].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Model changed, no migration added | `dotnet ef migrations has-pending-model-changes` printed `Changes have been made to the model since the last migration. Add a new migration.` (exit 1); `Migrate()` threw `InvalidOperationException: An error was generated for warning 'Microsoft.EntityFrameworkCore.Migrations.PendingModelChangesWarning' …` ✅[^lab-other] | Since EF Core 9, `Migrate` and `database update` throw on pending model changes ✅[^ef9]; 10.0.15 sets this warning to throw by default ✅[^src-opts]; the docs suggest the `has-pending-model-changes` check in CI ✅[^applying] |
| `EnsureCreated()` before `Migrate()` | `SqliteException: SQLite Error 1: 'table "Blogs" already exists'.` ✅[^lab-other] | `EnsureCreated` creates the schema without migrations, so `Migrate` fails ✅[^applying] |
| `Migrate()` inside `BeginTransaction()` | On 10.0.15: warning `RelationalEventId.MigrationsUserTransactionWarning[20412]` logged, no exception, both migrations applied, no `__EFMigrationsLock` table created ✅[^lab-other]. On 9.0.23 (SQLite) the same: the same warning text, no exception, `[tx] Migrate() inside an explicit transaction returned`, both migrations applied (both history rows carry `9.0.23`), no `__EFMigrationsLock` table, `exit=0` ✅[^lab-ef9] | The EF Core 9 breaking-change page says this throws ✅[^ef9]; the default throw lists of 10.0.15 and 9.0.23 (`RelationalOptionsExtension.cs`, the same list in 9.0.0) do not include this warning ✅[^src-opts] ✅[^src-opts9], and 9.0.23 defines it at `LogLevel.Warning` ✅[^src-log9], so neither version throws unless the application configures the warning to throw (analysis, ours). Either way the external transaction prevents the lock ✅[^ef9], and the docs call it not supported ✅[^applying] |
| Several instances call `Migrate()` on one PostgreSQL database (Npgsql 10.0.4, EF Core 10.0.15) | One instance re-applies a migration that another has just applied and throws `Npgsql.PostgresException: 42701: column "Rating" of relation "Blogs" already exists`, in 3 of 3 runs with a 10 s pause in the first migration; the history table stays correct ✅[^lab-pg-race] | The lock ends with each migration's transaction while the plan is read once ✅[^src-npgsql] ✅[^src-migrator] ✅[^src-executor]. Reported as npgsql/efcore.pg#4162, open on 2026-12-03; its reporter saw the same failure on Npgsql 11.0.0 with three `MigrateAsync()` calls in one process, and proposes a session-level advisory lock ✅[^issue4162] |
| The same with Npgsql 11.0.0 and EF Core 11.0.0 | The same `42701` line from one instance in 3 of 3 runs, the history again correct ✅[^lab-pg11-race] | Neither side changed the mechanism: the same table lock and release behavior in the provider ✅[^src-npgsql11], the same executor and plan-once migrator in EF Core ✅[^src-ef11]. The 11.0 release notes list no change to the migration lock ✅[^npgsql11-rn] |
| Waiting for an upstream fix (status on 2026-12-03) | No released version has one. npgsql/efcore.pg#4162 is open, with no milestone or label ✅[^issue4162]; the newest releases are 11.0.0 and 10.0.4, both of 2026-11-20 ✅[^pg-releases]; the provider's `main` branch has not changed `NpgsqlHistoryRepository.cs` since 2026-10-22, before 11.0.0 ✅[^pg-repo-history] | A maintainer's triage comment of 2026-11-25, which says it is AI-generated, reproduced the failure on 11.0.0 / EF Core 11.0.0 and on 10.0.4 / EF Core 10.0.15, not on 9.0.4 / EF Core 9.0.1, and names EF Core 10's return to one transaction per migration as the key change ✅[^issue4162]. Two fixes are proposed, both open and unmerged: npgsql/efcore.pg#4163 takes a session-level `pg_advisory_lock` with `LockReleaseBehavior.Connection` and releases it with `pg_advisory_unlock` ✅[^pr4163]; dotnet/efcore#39868 makes EF Core re-plan after each transaction-scoped lock ✅[^efcore39868], for dotnet/efcore#39824, milestone 12.0.0 ✅[^efcore39824]. The issue notes that a session-level lock does not hold through PgBouncer in transaction pooling mode ✅[^issue4162] |
| A migrator killed while it holds the PostgreSQL lock | The lock ends with the killed session: by the check 3 s after the kill if the server was waiting for the client, only after the running statement ended if it was busy; waiting instances then apply the migration once ✅[^lab-pg-kill] | Without connection checks the server notices a lost client only at its next read or write on the socket ✅[^pg-conn], and the aborted transaction releases its locks ✅[^pg-lock]. The setting for earlier checks is not available on Windows: `SET client_connection_check_interval = '1s'` failed with `"client_connection_check_interval" must be set to 0 on this platform.` ✅[^lab-pg-kill] ✅[^pg-conn] |
| `migrations script --idempotent` on SQLite | `Generating idempotent scripts for migrations is not currently supported for SQLite.` ✅[^lab-cli] | SQLite has no procedural language for the if-then checks ✅[^sqlite] |
| `migrations script --idempotent` on PostgreSQL | Generated: each statement sits in `DO $EF$ BEGIN IF NOT EXISTS(SELECT 1 FROM "__EFMigrationsHistory" WHERE "MigrationId" = '…') THEN … END IF; END $EF$;`; `psql -f` ran it twice on one database, and the second run changed nothing (`NOTICE: relation "__EFMigrationsHistory" already exists, skipping`, no error, the same two history rows) ✅[^lab-pg-script] | The Npgsql provider writes the checks as PL/pgSQL `DO` blocks ✅[^src-npgsql] |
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

The table's "Migration lock: Yes" did not keep concurrent `Migrate()` calls from re-applying a migration on PostgreSQL with Npgsql 10.0.4 and EF Core 10.0.15 (Edge cases) ✅[^lab-pg-race], nor with Npgsql 11.0.0 and EF Core 11.0.0 ✅[^lab-pg11-race]. There, running a bundle or script once per deployment, or `Migrate()` from a single instance, does not depend on the lock at all (analysis, ours).

## Takeaways
- Use a migration bundle for automated deployment and a SQL script when the SQL must be reviewed; keep `Migrate()` at startup for apps that accept its trade-offs. [rule-candidate]
- Run `dotnet ef migrations has-pending-model-changes` in CI so a missing migration fails the build, not the deployment. [rule-candidate]
- With Npgsql 10.x and EF Core 10, do not let several instances call `Migrate()` at once: the lock ends at every migration's commit; apply migrations once per deployment (bundle or script) or from one instance. The same holds for Npgsql 11.0.0 with EF Core 11.0.0; recheck before relying on a later release. [rule-candidate]
- On SQLite, a migration stuck at "Acquiring an exclusive lock" usually means a leftover `__EFMigrationsLock` row; clear it once no migrator is running.
- On PostgreSQL, a killed migrator leaves nothing to clear, but its lock lasts until the server notices the lost connection, which can be the end of a long statement.
- Do not call `EnsureCreated()` before `Migrate()`, and do not wrap `Migrate()` in your own transaction.
- Set `ASPNETCORE_ENVIRONMENT` or `DOTNET_ENVIRONMENT` explicitly when you build and run a bundle.

## Verification status
- Verified: 113 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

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
- [Migr's PostgreSQL build](../../research/dotnet/efcore-lab/postgres/migr-pg/Program.cs) and [`Database.Migrate()` on an empty PostgreSQL database](../../research/dotnet/efcore-lab/out/postgres/startup-migrate.txt) — PostgreSQL 18.7 (native Windows build, a fresh cluster on a local port), Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `postgres/run.sh`). [^lab-pg-startup]
- [lock-race.sh](../../research/dotnet/efcore-lab/postgres/lock-race.sh) and its outputs, [run 1](../../research/dotnet/efcore-lab/out/postgres/lock-race-1.txt), [run 2](../../research/dotnet/efcore-lab/out/postgres/lock-race-2.txt) and [run 3](../../research/dotnet/efcore-lab/out/postgres/lock-race-3.txt) — three instances against one empty PostgreSQL database, same set-up, 2026-12-03. [^lab-pg-race]
- [MigrPg11.csproj](../../research/dotnet/efcore-lab/postgres/npgsql11/migr-pg11/MigrPg11.csproj) (the same sources) run by [lock-race.sh](../../research/dotnet/efcore-lab/postgres/lock-race.sh), outputs [run 1](../../research/dotnet/efcore-lab/out/postgres-npgsql11/lock-race-1.txt), [run 2](../../research/dotnet/efcore-lab/out/postgres-npgsql11/lock-race-2.txt), [run 3](../../research/dotnet/efcore-lab/out/postgres-npgsql11/lock-race-3.txt) and [the summary of both passes](../../research/dotnet/efcore-lab/out/postgres-npgsql11/lock-race-summary.txt) — EF Core 11.0.0, Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0, Npgsql 11.0.0, runtime 11.0.0 in `mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112` (SDK 11.0.100, Ubuntu 26.04.1 LTS, linux/amd64), against the native PostgreSQL 18.7 build on the Windows host through `host.docker.internal`, a fresh cluster with the T-175 settings, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `postgres/npgsql11/run.sh`). [^lab-pg11-race]
- [kill-lock.sh](../../research/dotnet/efcore-lab/postgres/kill-lock.sh) and its outputs, [killed during a statement](../../research/dotnet/efcore-lab/out/postgres/kill-server.txt) and [killed while the server waited for it](../../research/dotnet/efcore-lab/out/postgres/kill-client.txt), with [the server check](../../research/dotnet/efcore-lab/out/postgres/server.txt) — same set-up, 2026-12-03. [^lab-pg-kill]
- [The idempotent PostgreSQL script](../../research/dotnet/efcore-lab/out/postgres/script-idempotent.sql) and [two psql runs of it](../../research/dotnet/efcore-lab/out/postgres/script-idempotent-runs.txt) — dotnet-ef 10.0.15, psql 18.7, same set-up, 2026-12-03. [^lab-pg-script]
- [Migr9.csproj](../../research/dotnet/efcore-lab/ef9/Migr9.csproj) and its outputs, [Migrate in a transaction](../../research/dotnet/efcore-lab/out/ef9/migrate-in-tx.txt), [a plain Migrate](../../research/dotnet/efcore-lab/out/ef9/startup-migrate.txt) and [the assembly versions](../../research/dotnet/efcore-lab/out/ef9/versions.txt) — the `src/migr` sources built against Microsoft.EntityFrameworkCore.Sqlite 9.0.23 (EF Core 9.0.23, SQLitePCLRaw 2.1.13), runtime 10.0.12, same machine, 2026-12-03 (`ef9/run.sh`). [^lab-ef9]
- [NpgsqlHistoryRepository.cs at v10.0.4](https://github.com/npgsql/efcore.pg/blob/v10.0.4/src/EFCore.PG/Migrations/Internal/NpgsqlHistoryRepository.cs) — Npgsql project, 2026. Rank 1. (Tier B: the provider's own source.) Backs: `LOCK TABLE … IN ACCESS EXCLUSIVE MODE`, `LockReleaseBehavior.Transaction`, the lock object's empty `Dispose`, a missing history table read as an empty history, `CREATE TABLE IF NOT EXISTS` with duplicate errors caught, the `DO $EF$` blocks of idempotent scripts. [^src-npgsql]
- [NpgsqlMigrator.cs at v10.0.4](https://github.com/npgsql/efcore.pg/blob/v10.0.4/src/EFCore.PG/Migrations/Internal/NpgsqlMigrator.cs) — Npgsql project, 2026. Rank 1. Backs: the provider's migrator reads the applied migrations before calling EF Core's `Migrate`. [^src-npgsql-migrator]
- [NpgsqlHistoryRepository.cs at v11.0.0](https://github.com/npgsql/efcore.pg/blob/v11.0.0/src/EFCore.PG/Migrations/Internal/NpgsqlHistoryRepository.cs) — Npgsql project, 2026. Rank 1. (Tier B: the provider's own source.) Backs: the same `LOCK TABLE … IN ACCESS EXCLUSIVE MODE` and `LockReleaseBehavior.Transaction` in 11.0.0; the existence check with `pg_catalog.to_regclass` and the `DO $EFHistory$` creation block with its `EXCEPTION WHEN duplicate_schema OR duplicate_table OR duplicate_object OR unique_violation` handler. [^src-npgsql11]
- [Migrator.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.Relational/Migrations/Internal/Migrator.cs) — .NET project, 2026. Rank 1. Backs: with `LockReleaseBehavior.Transaction` the lock is taken after the migrator begins its transaction; the applied migrations are read once and the run is planned from them. [^src-migrator]
- [MigrationCommandExecutor.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.Relational/Migrations/Internal/MigrationCommandExecutor.cs) — .NET project, 2026. Rank 1. Backs: each migration's commands are committed, and a new transaction is begun for the next one with `ReacquireIfNeeded(…, transactionRestarted: true)`. [^src-executor]
- [IMigrationsDatabaseLock.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.Relational/Migrations/IMigrationsDatabaseLock.cs) — .NET project, 2026. Rank 1. Backs: `ReacquireIfNeeded` takes the lock again when the transaction restarted and the release behavior is `Transaction`. [^src-dblock]
- [LockReleaseBehavior.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.Relational/Migrations/LockReleaseBehavior.cs) — .NET project, 2026. Rank 1. Backs: `Transaction` means the lock is released when the transaction is committed or rolled back. [^src-lockrel]
- [Migrator.cs at v11.0.0](https://github.com/dotnet/efcore/blob/v11.0.0/src/EFCore.Relational/Migrations/Internal/Migrator.cs) — .NET project, 2026. Rank 1. Backs: EF Core 11.0.0 still reads the applied migrations once and plans the run from them; [MigrationCommandExecutor.cs at v11.0.0](https://github.com/dotnet/efcore/blob/v11.0.0/src/EFCore.Relational/Migrations/Internal/MigrationCommandExecutor.cs) is identical to the v10.0.15 file (compared on 2026-12-03). [^src-ef11]
- [RelationalOptionsExtension.cs at v9.0.23](https://github.com/dotnet/efcore/blob/v9.0.23/src/EFCore.Relational/Infrastructure/RelationalOptionsExtension.cs) — .NET project, 2026. Rank 1. Backs: the warnings that throw by default in 9.0.23, without `MigrationsUserTransactionWarning`; [the v9.0.0 file](https://github.com/dotnet/efcore/blob/v9.0.0/src/EFCore.Relational/Infrastructure/RelationalOptionsExtension.cs) has the same list. [^src-opts9]
- [RelationalStrings.Designer.cs at v9.0.23](https://github.com/dotnet/efcore/blob/v9.0.23/src/EFCore.Relational/Properties/RelationalStrings.Designer.cs) — .NET project, 2026. Rank 1. Backs: `LogMigrationsUserTransaction` is defined with `LogLevel.Warning`. [^src-log9]
- [LOCK](https://www.postgresql.org/docs/18/sql-lock.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: a table lock is held for the rest of the transaction, there is no `UNLOCK TABLE`, locks are released at transaction end. [^pg-lock]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: `ACCESS EXCLUSIVE` conflicts with all lock modes; `SELECT` takes `ACCESS SHARE`. [^pg-explicit]
- [Connections and Authentication](https://www.postgresql.org/docs/18/runtime-config-connection.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: `client_connection_check_interval` is off by default and not available outside Linux, macOS, illumos and the BSDs; without it the server detects a lost connection only at its next interaction with the socket. [^pg-conn]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: the `idle in transaction` state and the `ClientRead` wait event. [^pg-monitor]
- [11.0 Release Notes](https://www.npgsql.org/efcore/release-notes/11.0.html) — Npgsql project, 2026 (read 2026-12-03). Rank 1. (Tier B: the provider's own docs.) Backs: the 11.0 changes listed, none of them to the migration lock. [^npgsql11-rn]
- [Releases of npgsql/efcore.pg](https://github.com/npgsql/efcore.pg/releases) — Npgsql project, living (read 2026-12-03). Rank 1. (Tier B: the provider's own release list.) Backs: v11.0.0 (marked Latest) and v10.0.4 both released on 2026-11-20, no later release. [^pg-releases]
- [History of NpgsqlHistoryRepository.cs on main](https://github.com/npgsql/efcore.pg/commits/main/src/EFCore.PG/Migrations/Internal/NpgsqlHistoryRepository.cs) — Npgsql project, living (read 2026-12-03). Rank 1. (Tier B: the provider's own repository.) Backs: the newest change to the file is #4071 of 2026-10-22, before 11.0.0. [^pg-repo-history]
- [Concurrent Migrate() applies the same migration twice: the migration lock ends with each migration's transaction (npgsql/efcore.pg#4162)](https://github.com/npgsql/efcore.pg/issues/4162) — GitHub issue, opened 2026-11-24; rechecked on 2026-12-03: open, no milestone, no label, one comment. Rank 6. Backs: the race reported upstream, its reporter's in-process repro on Npgsql 11.0.0, the proposed session-level advisory lock and its PgBouncer trade-off; the maintainer's AI-generated triage comment of 2026-11-25 (failed on 11.0.0 and 10.0.4, succeeded on 9.0.4; EF Core 10's per-migration transactions as the key change). [^issue4162]
- [Hold the migration lock for the whole migration run (npgsql/efcore.pg#4163)](https://github.com/npgsql/efcore.pg/pull/4163) — GitHub pull request, opened 2026-11-24; open, not merged, no review on 2026-12-03. Rank 6. Backs: the proposed fix, a session-level `pg_advisory_lock` with `LockReleaseBehavior.Connection`, released with `pg_advisory_unlock`. [^pr4163]
- [Migration lock with LockReleaseBehavior.Transaction doesn't prevent concurrent migrations since per-migration transactions (dotnet/efcore#39824)](https://github.com/dotnet/efcore/issues/39824) — GitHub issue, opened 2026-11-26; open, milestone 12.0.0, on 2026-12-03. Rank 6. Backs: the EF Core side of the race, tracked for 12.0.0. [^efcore39824]
- [Fix transaction-scoped migration locking (dotnet/efcore#39868)](https://github.com/dotnet/efcore/pull/39868) — GitHub pull request, opened 2026-12-01; open, not merged, on 2026-12-03. Rank 6. Backs: the proposed EF Core fix, re-planning the migrations after each transaction-scoped lock. [^efcore39868]

## Related
- `ef-core/dbcontext-and-change-tracking.md` — the DbContext that the tools and the migrator construct.
- `postgresql/operations-and-migrations.md` — multi-phase migrations and separate migration roles on PostgreSQL.
- `postgresql/transactions-and-locks.md` — table lock modes and how long PostgreSQL holds them.
- `postgresql/advisory-locks.md` — session- and transaction-level advisory locks, the kind npgsql/efcore.pg#4162 proposes for the migration lock.
