---
schema: knowledge-doc/v1
type: concept
topic: ef-core
status: verified
applies-to: ["EF Core 10.0.15 with Microsoft.Data.Sqlite 10.0.15 (SQLite 3.53.3) on .NET 10 (SDK 10.0.401, runtime 10.0.12), Windows 11 x64 native (Smart App Control off)", "The same packages on runtime 10.0.15 in mcr.microsoft.com/dotnet/sdk:10.0 (sha256:046c6df62a10…), linux/amd64", "EF Core 10.0.15 with Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4 (Npgsql 10.0.4) against PostgreSQL 18.7 (native Windows build), runtime 10.0.12, Windows 11 x64 native (Smart App Control off)", "EF Core 11.0.0 with Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0 (Npgsql 11.0.0) on runtime 11.0.0 in mcr.microsoft.com/dotnet/sdk:11.0 (sha256:df45bb838cf8…, SDK 11.0.100, linux/amd64), against the same PostgreSQL 18.7 server", "EF Core 10.0.15 with Microsoft.EntityFrameworkCore.SqlServer 10.0.15 (Microsoft.Data.SqlClient 6.1.7) on runtime 10.0.12, Windows 11 x64 native (Smart App Control off), against SQL Server 2025 RTM-CU11 (17.0.5065.9, Enterprise Developer Edition) in mcr.microsoft.com/mssql/server (sha256:05644dad1266…, linux/amd64)"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [ef-core, optimistic-concurrency, concurrency-token, concurrencycheck, timestamp, rowversion, dbupdateconcurrencyexception, lost-update, sqlite, returning, triggers, isolation-level, postgresql, npgsql, xmin, repeatable-read, serialization-failure, npgsql-11, ef-core-11, sqlserver, output-inserted, snapshot-isolation, reloadasync, read-committed-snapshot]
ranked-sources: true
---

# Optimistic concurrency in EF Core: why SQLite needs an application-managed token and PostgreSQL can use `xmin`

## Summary
**TL;DR:** Without a concurrency token, two requests that read the same row and both save it lose one update silently (last write wins). A concurrency token makes EF Core add `AND "<token>" = @original` to every `UPDATE` and `DELETE`; when another writer changed the row, zero rows match and `SaveChanges` throws `DbUpdateConcurrencyException`, which you resolve by reloading or merging with the database values and retrying. SQL Server can generate the token (`rowversion`), but SQLite cannot: in the lab a `[Timestamp] byte[]` stayed `NULL` and protected nothing, and setting it from an `AFTER` trigger caused false conflicts because `RETURNING` reports the pre-trigger value. On SQLite, use an application-managed token (`[ConcurrencyCheck]` or `IsConcurrencyToken()`) that the code changes on every save. On PostgreSQL, the Npgsql provider maps a `[Timestamp] uint` property to the hidden `xmin` system column, which the server changes on every update: the lab saw `WHERE "Id" = @p1 AND xmin = @p2 RETURNING xmin`, a conflict for the stale writer and a fresh token for the one that saved. Npgsql 11.0.0 sent the same SQL and raised the same token conflicts; what changed is a serialization failure (`40001`) in `SaveChanges`, which Npgsql 10.0.4 wrapped in an `InvalidOperationException` and 11.0.0 raises as a `DbUpdateConcurrencyException` with the `PostgresException` inside. On SQL Server 2025, a `[Timestamp] byte[]` property became a `rowversion` column that the server renewed on every update: the lab saw `WHERE [Id] = @p1 AND [RowVersion] = @p2` with `OUTPUT INSERTED.[RowVersion]`, a conflict for the stale writer, and a conflict after an `UPDATE` from outside EF Core that changed no value; a `SNAPSHOT` update conflict (error 3960) arrived inside an `InvalidOperationException`, as the serialization failure did on Npgsql 10.0.4.
**Use this when:** two users or jobs can edit the same row, you see `DbUpdateConcurrencyException`, you choose between `[Timestamp]`, `[ConcurrencyCheck]` and a stricter isolation level, you port a model with `rowversion` from SQL Server to SQLite or PostgreSQL, you map `xmin` with the Npgsql provider, or you upgrade to Npgsql 11 and catch serialization failures. Also when you use `rowversion` on SQL Server and resolve its conflicts by merging or with `ReloadAsync`.
**Not this doc:** how the change tracker keeps original values → `ef-core/dbcontext-and-change-tracking.md`; locks, isolation levels and lost updates inside a database → `postgresql/transactions-and-locks.md` and `postgresql/transactions-and-isolation-deep-dive.md`; concurrent migrations → `ef-core/applying-migrations.md`.

## Problem
Lab C1: two contexts read `Note 1` (`Likes = 0`), each added 1 and saved. Both saves succeeded and the database held `Likes = 1`: one increment was lost and nothing reported it ✅[^lab]. PostgreSQL gave the same result: two `UPDATE "Notes" SET "Likes" = @p0 WHERE "Id" = @p1;` statements, both successful, `Likes = 1` ✅[^lab-pg]. The same pattern with a `[Timestamp] byte[] RowVersion` property on SQLite also let the second writer overwrite the first (lab C4) ✅[^lab], although the same attribute protects a SQL Server table ✅[^concurrency].

On SQL Server 2025, C1 lost the increment the same way: both `UPDATE [Notes] SET [Likes] = @p0 OUTPUT 1 WHERE [Id] = @p1;` statements succeeded and `Likes` was 1 ✅[^lab-ss]. There the `[Timestamp] byte[] RowVersion` property did protect the row: the stale writer got `DbUpdateConcurrencyException` (Worked example) ✅[^lab-ss].

## Mental model
**Analogy:** editing a shared document with a version stamp. You note the stamp when you open it ("v7"); when you hand in your edit, the clerk accepts it only if the stamp on file is still v7, and gives it a new stamp. If someone else handed in an edit first, the stamp is v8, your edit is refused, and you must look at their version before trying again. No one locks the document while you read it; the check happens only at hand-in.

**Artifact** (lab C2: `Account` with `[ConcurrencyCheck] public Guid Version`; context A saved `Balance + 50` first, context B tried `Balance − 30` ✅[^lab]):
```console
Executed DbCommand (_ms) [Parameters=[@p2='1', @p0='150', @p1='f31ad0a7-…', @p3='c247e820-…'], …]
UPDATE "Accounts" SET "Balance" = @p0, "Version" = @p1
WHERE "Id" = @p2 AND "Version" = @p3
RETURNING 1;
Executed DbCommand (_ms) [Parameters=[@p2='1', @p0='70', @p1='ded862e0-…', @p3='c247e820-…'], …]
UPDATE "Accounts" SET "Balance" = @p0, "Version" = @p1
WHERE "Id" = @p2 AND "Version" = @p3
RETURNING 1;
context B: DbUpdateConcurrencyException: The database operation was expected to affect 1 row(s), but actually affected 0 row(s); data may have been modified or deleted since entities were loaded. …
```
Both updates checked the version both contexts had read (`c247e820-…`); A's update changed it to `f31ad0a7-…`, so B's `WHERE` matched no row.

## How it works
Four actors take part in a conflicting save:
- **Application code** — its job: change the entity and, for an application-managed token, set a new token value, via property setters before `SaveChanges`.
- **Change tracker** — its job: keep the token's original value from the query, via the entity's original values.
- **Update pipeline** — its job: write the `UPDATE` or `DELETE` with the token in the `WHERE` clause and check the affected row count, via `SaveChanges`.
- **Database** — its job: apply the statement only to a row whose token still matches, via the `WHERE` clause (and, for a database-generated token, change the token on every update).

```
 context A                  database (Version = v1)                 context B
 read Version = v1 ◄──────── SELECT ───────────────────────────────► read Version = v1
 Balance += 50; Version = v2
 SaveChanges ──► UPDATE … WHERE Id=1 AND Version=v1 ─► 1 row  → Version = v2
                                                    ◄── UPDATE … WHERE Id=1 AND Version=v1 ── Balance -= 30; SaveChanges
                                                         0 rows → DbUpdateConcurrencyException in B
                                                    ◄── B: GetDatabaseValues (v2, 150), merge, OriginalValues = database values
                                                    ◄── UPDATE … WHERE Id=1 AND Version=v2 → 1 row (Balance = 120)
```

1. **Change tracker: the token is an ordinary tracked value.** A property configured as a concurrency token is loaded and tracked with the entity; on update or delete EF Core compares the database value with the original value it read ✅[^concurrency].
2. **Update pipeline: the `WHERE` clause.** EF Core adds the token to the `WHERE` clause of the `UPDATE`, so the row changes only if the token is unchanged ✅[^concurrency]. On SQLite the lab saw `WHERE "Id" = @p2 AND "Version" = @p3 RETURNING 1;` ✅[^lab].
3. **Database: zero rows.** If another writer changed the token, the statement matches no row and `SaveChanges` throws `DbUpdateConcurrencyException`; the same holds for deleting a concurrently modified row, while a duplicate insert gives the provider's unique-constraint error instead ✅[^concurrency]. Lab C3, a delete after another context renamed the account, threw the same exception and message ✅[^lab]; on PostgreSQL too, with `DELETE FROM "Accounts" WHERE "Id" = @p0 AND "Version" = @p1;` ✅[^lab-pg]. For the `[ConcurrencyCheck]` update the Npgsql provider sent no `RETURNING` clause (`WHERE "Id" = @p2 AND "Version" = @p3;`), where SQLite's ended in `RETURNING 1;`; both raised the same exception text, `expected to affect 1 row(s), but actually affected 0 row(s)` ✅[^lab] ✅[^lab-pg]. With Npgsql 11.0.0 and EF Core 11.0.0, scenarios C0–C5 logged the same statements and printed the same lines, apart from the random `Guid` tokens ✅[^lab-pg11]; such a zero-row conflict is still created without an inner exception ✅[^src-batch11].
4. **Application code: who changes the token.** `[Timestamp]` / `IsRowVersion()` maps to a database-generated token such as SQL Server `rowversion`, which changes on every update ✅[^concurrency], as the lab saw on SQL Server (the paragraph after this list) ✅[^lab-ss]. SQLite has no such type, and the SQLite provider lists database-generated concurrency tokens as unsupported ✅[^concurrency] ✅[^sqlite]. `[ConcurrencyCheck]` / `IsConcurrencyToken()` makes any property a token that the application must assign on every save, for example a new `Guid` ✅[^concurrency]; that is the form that works on SQLite (lab C2) ✅[^lab], and it worked the same way on PostgreSQL ✅[^lab-pg]. PostgreSQL has no auto-updating column type either, but every row has the hidden `xmin` system column, which holds the ID of the transaction that wrote the current row version, and the Npgsql provider maps a `uint` property with `[Timestamp]` or `IsRowVersion()` to it ✅[^npgsql] ✅[^pg-sys]. In the lab, `EnsureCreated` made no column for that property (`CREATE TABLE "Docs" ("Id" integer GENERATED BY DEFAULT AS IDENTITY, "Title" text NOT NULL, …)`), `pg_attribute` listed `xmin | -2 | xid` beside `Id` and `Title`, queries selected `d.xmin`, and the insert ended `RETURNING "Id", xmin;` ✅[^lab-pg].
5. **Application code: resolving.** The exception's `Entries` give three sets of values: current (what you tried to write), original (what you read) and database (what is there now, from `GetDatabaseValuesAsync`) ✅[^concurrency]. The documented loop is: catch, decide the values, set `OriginalValues` to the database values so the next check passes, and save again until no conflict remains ✅[^concurrency]. Lab C2 had `entries = 1; current Balance = 70, original Balance = 100, database Balance = 150`; the code re-applied its −30 to 150, set a new `Version`, called `entry.OriginalValues.SetValues(databaseValues)` and the retry stored 120 ✅[^lab]. PostgreSQL printed the same three values and the same 120 ✅[^lab-pg]. With the `xmin` token (PostgreSQL lab C4) the database values carry the current `xmin`, so `SetValues` alone is enough for the retry: `original Version = 754, database Version = 761`, then `retry succeeded; context B holds Version = 762` ✅[^lab-pg].

**The same steps on SQL Server** (Microsoft.EntityFrameworkCore.SqlServer 10.0.15 against SQL Server 2025, lab C0–C4):
- *Update pipeline (steps 2 and 3).* Statements end with an `OUTPUT` clause where SQLite and PostgreSQL use `RETURNING`: the `[ConcurrencyCheck]` update was `UPDATE [Accounts] SET [Balance] = @p0, [Version] = @p1 OUTPUT 1 WHERE [Id] = @p2 AND [Version] = @p3;` and the delete `DELETE FROM [Accounts] OUTPUT 1 WHERE [Id] = @p0 AND [Version] = @p1;`, each sent after `SET IMPLICIT_TRANSACTIONS OFF; SET NOCOUNT ON;` (the three-row seed insert after `SET NOCOUNT ON;` only). Both conflicts raised the same `expected to affect 1 row(s), but actually affected 0 row(s)` text, and C2 printed the same three values and the same retry result (120) as on SQLite and PostgreSQL ✅[^lab-ss].
- *Database (step 4).* `EnsureCreated` made the `[Timestamp] byte[] RowVersion` property a `[RowVersion] rowversion NOT NULL` column, which `sys.columns` lists with the type `timestamp`; the insert ended `OUTPUT INSERTED.[Id], INSERTED.[RowVersion]`, and the row and `@@DBTS` then both held `0x00000000000007D1` ✅[^lab-ss]. `rowversion` is an 8-byte number taken from a database-wide counter that increases with every insert or update in a table with such a column; `@@DBTS` returns the counter, and `timestamp` is a synonym of the type ✅[^rowversion].
- *Resolving (step 5).* With the `rowversion` token the update was `UPDATE [Docs] SET [Title] = @p0 OUTPUT INSERTED.[RowVersion] WHERE [Id] = @p1 AND [RowVersion] = @p2;`, so the saving context got the new value back and its next save matched; the stale context's retry needed only `OriginalValues.SetValues(databaseValues)`, as with `xmin` (Worked example) ✅[^lab-ss].

## Worked example
Lab C4 and C5 put a `[Timestamp] byte[]? RowVersion` on `Doc` and ran the same two-writer sequence on SQLite ✅[^lab]. `EnsureCreated` made the column `"RowVersion" BLOB NULL` ✅[^lab].

Without a trigger (C4), the value is never generated:
```console
RowVersion after insert = null
UPDATE "Docs" SET "Title" = @p0
WHERE "Id" = @p1 AND "RowVersion" IS NULL
RETURNING "RowVersion";
context A saved; its RowVersion now = null
context B saved too: last write wins
Title in the database = 'spec v2 (B)'
```
Both `WHERE … IS NULL` clauses matched, so the token protected nothing.

With `AFTER INSERT` and `AFTER UPDATE` triggers that set `RowVersion = randomblob(8)` (C5):
```console
both read RowVersion = 1EA5E7ACC83B6417
UPDATE "Docs" SET "Title" = @p0
WHERE "Id" = @p1 AND "RowVersion" = @p2
RETURNING "RowVersion";
context A saved; RowVersion it holds now = 1EA5E7ACC83B6417
RowVersion in the database = BD3E62770B7547B7
context B: DbUpdateConcurrencyException
context A second save: DbUpdateConcurrencyException (its RowVersion is the pre-trigger value)
```
B's conflict is correct, but A's own next save failed too. EF Core reads the new token back through `RETURNING "RowVersion"`, and SQLite's `RETURNING` emits the values computed before `AFTER` triggers run ✅[^returning]. So A kept the old `1EA5…` while the row held `BD3E…`. The Linux container gave the same sequence with other random values (`6ED42C5C…`, then `93EAB113…` in the row) ✅[^lab-linux].

The same two-writer sequence on PostgreSQL 18.7, with `[Timestamp] public uint Version` mapped to `xmin` (lab C4): A saves twice, then B saves from its first read and retries ✅[^lab-pg].
```console
both read Version = 754; xmin in the database = 754
UPDATE "Docs" SET "Title" = @p0
WHERE "Id" = @p1 AND xmin = @p2
RETURNING xmin;
context A saved; the Version it holds now = 760; xmin in the database = 760
context A saved again with the Version RETURNING gave it; it holds now = 761
context B: DbUpdateConcurrencyException: The database operation was expected to affect 1 row(s), but actually affected 0 row(s); …
entries = 1; current Title = 'spec v2 (B)', original Title = 'spec v1', database Title = 'spec v3 (A again)'; original Version = 754, database Version = 761
retry succeeded; context B holds Version = 762
in the database: Title = 'spec v2 (B)', Version = 762
```
Here the token the saver gets back is the one in the row: PostgreSQL sets `xmin` as part of writing the new row version ✅[^pg-sys], so `RETURNING xmin` reports `760`, and A's second save matched. B's update still carried `754` and matched no row. The retry took the database values (including `Version = 761`) as the new originals and kept B's title, a "client wins" resolution ✅[^lab-pg]. Npgsql 11.0.0, on a fresh cluster with the same steps, printed these lines unchanged, the `xmin` values included ✅[^lab-pg11].

The same sequence on SQL Server 2025, with `[Timestamp] public byte[] RowVersion` (lab C4) ✅[^lab-ss]:
```console
both read RowVersion = 0x00000000000007D1; in the database = 0x00000000000007D1
UPDATE [Docs] SET [Title] = @p0
OUTPUT INSERTED.[RowVersion]
WHERE [Id] = @p1 AND [RowVersion] = @p2;
context A saved; the RowVersion it holds now = 0x00000000000007D2; in the database = 0x00000000000007D2
context A saved again with the RowVersion OUTPUT gave it; it holds now = 0x00000000000007D3
context B: DbUpdateConcurrencyException: The database operation was expected to affect 1 row(s), but actually affected 0 row(s); …
entries = 1; current Title = 'spec v2 (B)', original Title = 'spec v1', database Title = 'spec v3 (A again)'; original RowVersion = 0x00000000000007D1, database RowVersion = 0x00000000000007D3
retry succeeded; context B holds RowVersion = 0x00000000000007D4
in the database: Title = 'spec v2 (B)', RowVersion = 0x00000000000007D4
```
The token behaves like `xmin` here: `OUTPUT INSERTED.[RowVersion]` hands the saver the value now in the row, so A's second save matched; B's update still carried `…07D1` and matched no row; the retry kept B's title, a "client wins" resolution ✅[^lab-ss]. Unlike `xmin`, the values come from one counter for the whole database (`@@DBTS`) ✅[^rowversion], so they went up by one with each of the three updates (`…07D1` to `…07D4`) ✅[^lab-ss].

The opposite choice, "store wins", drops B's change. In lab C7, A saved first, B's save failed, and B called `ReloadAsync()` on the entry instead of retrying ✅[^lab-ss]:
```console
context B: DbUpdateConcurrencyException
before ReloadAsync: state = Modified, Title = 'spec v5 (B)', RowVersion = 0x00000000000007D5
SELECT TOP(1) [d].[Id], [d].[RowVersion], [d].[Title]
FROM [Docs] AS [d]
WHERE [d].[Id] = @p
after ReloadAsync: state = Unchanged, Title = 'spec v5 (A)', original Title = 'spec v5 (A)', RowVersion = 0x00000000000007D9
SaveChanges after the reload returned 0
```
`ReloadAsync` overwrites the entity's property values with the database values and leaves it `Unchanged` ✅[^reload], so nothing was left to save, and A's title stayed in the database ✅[^lab-ss].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| No token at all | Concurrent read-modify-write loses updates without an error ✅[^lab] | Nothing in the `UPDATE` checks what was read ✅[^lab] |
| `[Timestamp]` on SQLite | Column `BLOB NULL`, stays `NULL`, `WHERE … IS NULL` always matches ✅[^lab] | SQLite does not support database-generated tokens ✅[^sqlite] ✅[^concurrency] |
| Token set by an `AFTER` trigger on SQLite | The saving context holds a stale token and fails its next save ✅[^lab] | `RETURNING` does not show changes made by triggers ✅[^returning] |
| Who renews an application-managed token | The application assigns a new value before each save; the docs use `Version = Guid.NewGuid()` ✅[^concurrency] | A `SaveChanges` interceptor can assign a new value on every save; assigning it by hand lets you choose which changes cause conflicts ✅[^concurrency] |
| Delete of a row another writer changed | `DbUpdateConcurrencyException` ✅[^lab] ✅[^concurrency] | The `DELETE` carries the token too: `DELETE FROM "Accounts" WHERE "Id" = @p0 AND "Version" = @p1` ✅[^lab] |
| Insert of a key another writer inserted | A provider-specific exception, not `DbUpdateConcurrencyException` ✅[^concurrency] | The database's unique constraint rejects the second insert ✅[^concurrency] |
| `xmin` token, and the row is updated outside EF Core with no value changed | `UPDATE "Docs" SET "Title" = "Title"` from another connection: `rows affected: 1`, `xmin` 762 → 763, title unchanged; the context that had read 762 got `DbUpdateConcurrencyException` on its next save ✅[^lab-pg] | Every update writes a new row version, whose `xmin` is the updating transaction's ID ✅[^pg-sys]; the token tracks writes, not values |
| `xmin` token, several rows written by one transaction | Two `Docs` inserted by one `SaveChanges` both had `xmin` 764; updating only the first gave it 765 and left the second at 764 ✅[^lab-pg] | `xmin` is a transaction ID, not a per-row counter ✅[^pg-sys]; the check is still per row, because only a write to that row changes it ✅[^lab-pg] |
| No token, PostgreSQL `REPEATABLE READ` instead (Npgsql 10.0.4) | A read the note in a `RepeatableRead` transaction, B saved an increment, A's save failed with `System.InvalidOperationException: An exception has been raised that is likely due to a transient failure.`, inner `DbUpdateException`, inner `PostgresException` `SqlState = 40001`, `could not serialize access due to concurrent update`; not a `DbUpdateConcurrencyException` ✅[^lab-pg] | PostgreSQL rolls back a repeatable-read transaction that updates a row changed after it began, and the application must retry the whole transaction ✅[^pg-iso]. Npgsql's default execution strategy wraps every exception its transient-error detector flags in that `InvalidOperationException` ✅[^npgsql-strategy]. The Npgsql page says that from version 11.0 serialization failures and deadlocks in `SaveChanges` are reported as `DbUpdateConcurrencyException` ✅[^npgsql]; the lab's 11.0.0 run is the next row |
| No token, PostgreSQL `REPEATABLE READ` (Npgsql 11.0.0, EF Core 11.0.0) | The same sequence: A's save failed with `Microsoft.EntityFrameworkCore.DbUpdateConcurrencyException: An error occurred while saving the entity changes. See the inner exception for details.`, inner `Npgsql.PostgresException`, `SqlState = 40001, IsTransient = True, MessageText = could not serialize access due to concurrent update`; no `InvalidOperationException` and no `DbUpdateException` level in the chain; the `fail: CoreEventId.SaveChangesFailed[10000]` log entry that 10.0.4 wrote was gone, only `RelationalEventId.CommandError[20102]` remained ✅[^lab-pg11] | The 11.0 release notes: the default non-retrying execution strategy no longer wraps transient failures in an `InvalidOperationException`, and `40001` and deadlocks (`40P01`) in `SaveChanges` throw `DbUpdateConcurrencyException` with the `PostgresException` as inner exception, including failures in the automatic commit of `SaveChanges` but not an explicit commit by the application ✅[^npgsql11-rn] ✅[^npgsql]. The provider's `NpgsqlDatabase` does the conversion and keeps the message of the `DbUpdateException` it replaces ✅[^src-db11]. EF Core logs `SaveChangesFailed` for every other exception but not for a `DbUpdateConcurrencyException` ✅[^src-dbcontext11]; the provider logs `CoreEventId.OptimisticConcurrencyException` instead ✅[^src-db11], an event EF Core defines at `LogLevel.Debug` ✅[^src-corestrings11], below the probe's warning filter. A token conflict and a serialization failure now share one exception type; the inner `PostgresException` tells them apart ✅[^src-batch11] ✅[^npgsql11-rn] |
| `rowversion` token on SQL Server, and the row is updated outside EF Core with no value changed | `UPDATE Docs SET Title = Title` from another connection: `rows affected: 1`, `RowVersion` `…07D4` → `…07D5`, title unchanged; the context that had read `…07D4` got `DbUpdateConcurrencyException` on its next save ✅[^lab-ss] | Any update statement increments the `rowversion` value, even one that changes no value ✅[^rowversion]; as with `xmin`, the token tracks writes, not values |
| `rowversion` token, several rows written by one `SaveChanges` | The two inserts went out as one `MERGE [Docs] USING (VALUES (@p0, 0), (@p1, 1)) … OUTPUT INSERTED.[Id], INSERTED.[RowVersion], i._Position;` and the rows got different values (`…07D6`, `…07D7`); updating only the first gave it `…07D8` and left the second at `…07D7` ✅[^lab-ss] | Every inserted or modified row receives the next value of the database counter ✅[^rowversion], where `xmin` is shared by all rows one transaction writes ✅[^lab-pg] |
| "Store wins" after a delete conflict, and an update of a row another context deleted (`rowversion`, SQL Server) | B's `DELETE FROM [Docs] OUTPUT 1 WHERE [Id] = @p0 AND [RowVersion] = @p1;` of a row A had changed threw `DbUpdateConcurrencyException`; after `ReloadAsync` (state `Unchanged`, A's title) the same `Remove` and `SaveChanges` returned 1. When A had deleted the row instead, B's update failed the same way, `GetDatabaseValuesAsync` returned `null`, and `ReloadAsync` left the entry `Detached` ✅[^lab-ss] | `ReloadAsync` leaves the entity `Unchanged`, or `Detached` if it no longer exists in the database ✅[^reload]; a "client wins" retry has no database values to merge with, so the code must handle `null` (analysis, ours) |
| No token, SQL Server `SNAPSHOT` instead (with `ALLOW_SNAPSHOT_ISOLATION ON`) | A read the note in a `Snapshot` transaction, B saved an increment, A's save failed with `System.InvalidOperationException: An exception has been raised that is likely due to a transient failure. Consider enabling transient error resiliency by adding 'EnableRetryOnFailure' to the 'UseSqlServer' call.`, inner `DbUpdateException`, inner `SqlException` `Number = 3960`, `Snapshot isolation transaction aborted due to update conflict. …`; not a `DbUpdateConcurrencyException`; A rolled back and `Likes` kept B's value ✅[^lab-ss] | A snapshot transaction sees the data committed when it began, and the database must allow snapshot isolation first ✅[^ss-iso]. EF Core's SQL Server transient-error detector lists error 3960, whose message says to retry the transaction ✅[^ss-transient], and the SQL Server execution strategy used without retries rethrows such errors inside that `InvalidOperationException` ✅[^ss-strategy], the same shape as Npgsql 10.0.4's `40001` above |
| No token, SQL Server `REPEATABLE READ` in the reading transaction only | A read the note (`Likes = 2`) in a `RepeatableRead` transaction; B, with no explicit transaction, also read 2 and saved 3; B's `UPDATE` waited (`LCK_M_X`, blocked by A) while A saved 3 and committed, then ran. Both saves returned 1, no exception, `Likes = 3`: one increment lost ✅[^lab-ss] | Repeatable read holds shared locks on what A read until A's transaction ends, so B's update waits ✅[^ss-iso]; but B's value came from a read before A's update, and nothing in B's `UPDATE` checks it, so the wait delays the lost update without preventing it (analysis, ours). The lab did not run both contexts under repeatable read |
| A database created by EF Core on SQL Server | `EnsureCreated` ran `CREATE DATABASE [efprobe];`, then `IF SERVERPROPERTY('EngineEdition') <> 5 BEGIN ALTER DATABASE [efprobe] SET READ_COMMITTED_SNAPSHOT ON; END;`, and `sys.databases` showed `is_read_committed_snapshot_on = True` ✅[^lab-ss] | The provider's migrations SQL generator writes that statement after every `CREATE DATABASE` ✅[^ss-gen]; `EngineEdition` 5 is SQL Database ✅[^ss-prop], where the option is on by default, while SQL Server's default is off; with it on, read committed reads use row versions instead of shared locks ✅[^ss-iso]. So plain reads in a database EF Core created do not wait for writers, while a database created another way keeps the server default (analysis, ours) |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Database-generated token (`[Timestamp]`, SQL Server `rowversion`) | Protects the whole row with minimum effort ✅[^concurrency], which the lab confirmed on SQL Server ✅[^lab-ss]; on PostgreSQL the `xmin` mapping did the same in the lab, with no column to add ✅[^lab-pg] | Not available on SQLite ✅[^sqlite]; a change to any column, even a cached or unimportant one, causes a conflict ✅[^concurrency]; with `xmin`, so does any `UPDATE` of the row, even one that changes no value ✅[^lab-pg] |
| Application-managed token (`[ConcurrencyCheck]`) | Works on SQLite ✅[^lab] and on PostgreSQL ✅[^lab-pg]; you choose which changes renew it ✅[^concurrency] | Every save path must assign a new value, by hand or in an interceptor ✅[^concurrency] |
| Higher isolation level (repeatable read, snapshot, serializable) | No tokens; the transaction sees the same data across its queries ✅[^concurrency] | The transaction must span all the operations, so it suits work that does not wait for user input; locking implementations block other writers for the whole transaction ✅[^concurrency]. PostgreSQL's repeatable read does not block: it fails the later writer with a serialization error ✅[^concurrency] ✅[^pg-iso], which Npgsql 10.0.4 raised as an `InvalidOperationException` around `DbUpdateException` and `40001` ✅[^lab-pg], and Npgsql 11.0.0 as a `DbUpdateConcurrencyException` around `40001` ✅[^lab-pg11] |
| SQL Server `rowversion` (`[Timestamp] byte[]`) | No code renews it: the server writes a new value on every insert and update ✅[^rowversion], and EF Core reads it back with `OUTPUT INSERTED.[RowVersion]` ✅[^lab-ss] | Any update of the row causes a conflict, even one from outside EF Core that changes no value ✅[^rowversion] ✅[^lab-ss]; one 8-byte column per table ✅[^rowversion] |
| Higher isolation level on SQL Server | `SNAPSHOT` fails the later writer, as PostgreSQL's repeatable read does ✅[^lab-ss] | The failure is error 3960 inside an `InvalidOperationException`, not a `DbUpdateConcurrencyException`, and the database must allow snapshot isolation ✅[^lab-ss] ✅[^ss-iso]; `REPEATABLE READ` in the reading transaction only made the other writer wait until the commit and then let it overwrite with its stale value ✅[^lab-ss] |

## Takeaways
- Give every entity that concurrent requests can edit a concurrency token, and handle `DbUpdateConcurrencyException` with reload-or-merge and a retry. [rule-candidate]
- On SQLite, use an application-managed token assigned on every save; do not rely on `[Timestamp]` or on triggers that change the token. [rule-candidate]
- On PostgreSQL with the Npgsql provider, map `xmin` with a `[Timestamp] uint` property instead of maintaining a token by hand; expect a conflict after any write to the row, including writes from outside EF Core. [rule-candidate]
- On Npgsql 10, catch serialization failures (`40001`) separately: they arrive as `InvalidOperationException`, not as `DbUpdateConcurrencyException`, and the retry is the whole transaction.
- On Npgsql 11, a `DbUpdateConcurrencyException` from `SaveChanges` is either a token conflict (no inner exception) or a serialization failure or deadlock (inner `PostgresException` with `40001` or `40P01`); check the inner exception before choosing between a merge-and-save retry and a retry of the whole transaction, and do not count on the error-level `SaveChangesFailed` log to see them.
- When a model moves between SQL Server and SQLite, test the conflict path on both providers; the same holds for PostgreSQL, where the token, the SQL and the exception for serialization failures differ.
- On SQL Server (provider 10.0.15), use a `[Timestamp] byte[]` property, mapped to `rowversion`, instead of maintaining a token by hand; expect a conflict after any write to the row, including writes from outside EF Core that change no value. [rule-candidate]
- On SQL Server, a `SNAPSHOT` update conflict arrives as an `InvalidOperationException` with `SqlException` 3960 inside, not as `DbUpdateConcurrencyException`; retry the whole transaction. A `REPEATABLE READ` transaction does not stop a writer outside it from overwriting with a stale value.
- For "store wins", call `ReloadAsync` on the conflicting entry and expect `Detached` when the row was deleted; in a "client wins" loop, expect `null` from `GetDatabaseValuesAsync` for a deleted row.

## Verification status
- Verified: 125 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [efprobe.cs](../../research/dotnet/efcore-lab/src/efprobe.cs) (scenario `concurrency`) and [its output](../../research/dotnet/efcore-lab/out/concurrency.txt) — Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, SQLite 3.53.3, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`). [^lab]
- [The Linux output](../../research/dotnet/efcore-lab/out/linux-concurrency.txt) — the same program in `mcr.microsoft.com/dotnet/sdk@sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (runtime 10.0.15, linux/amd64, no network), 2026-12-03. [^lab-linux]
- [pgprobe.cs](../../research/dotnet/efcore-lab/postgres/pgprobe.cs) and [its output](../../research/dotnet/efcore-lab/out/postgres/concurrency.txt) — scenarios C0–C6 against PostgreSQL 18.7 (the native Windows build, a fresh cluster on a local port), Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4, Npgsql 10.0.4, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `postgres/run.sh`). [^lab-pg]
- [The Npgsql 11 copy of pgprobe.cs](../../research/dotnet/efcore-lab/postgres/npgsql11/pgprobe.cs) (only its package line differs), [its output](../../research/dotnet/efcore-lab/out/postgres-npgsql11/concurrency.txt) and [the masked diff against the 10.0.4 output](../../research/dotnet/efcore-lab/out/postgres-npgsql11/compare-concurrency.txt) — EF Core 11.0.0, Npgsql.EntityFrameworkCore.PostgreSQL 11.0.0, Npgsql 11.0.0, runtime 11.0.0 in `mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112` (SDK 11.0.100, Ubuntu 26.04.1 LTS, linux/amd64), against the native PostgreSQL 18.7 build on the Windows host through `host.docker.internal`, a fresh cluster with the T-175 settings, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `postgres/npgsql11/run.sh`). [^lab-pg11]
- [sqlprobe.cs](../../research/dotnet/efcore-lab/sqlserver/sqlprobe.cs) and [its output](../../research/dotnet/efcore-lab/out/sqlserver/concurrency.txt), with [the server version](../../research/dotnet/efcore-lab/out/sqlserver/server.txt) — scenarios C0–C9 against SQL Server 2025 RTM-CU11 (KB5129223) 17.0.5065.9, Enterprise Developer Edition (64-bit) on Linux (Ubuntu 24.04.5 LTS), in `mcr.microsoft.com/mssql/server@sha256:05644dad1266ca3d445d1e8f6d2ebb9a6a03df9a39376e0f7b48917356dca9d9` (linux/amd64, Docker Desktop, port published on 127.0.0.1 only); the probe ran natively on Windows 11 x64 (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, Microsoft.EntityFrameworkCore.SqlServer 10.0.15, Microsoft.Data.SqlClient 6.1.7, on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `sqlserver/run.sh`). [^lab-ss]
- [Concurrency Tokens](https://www.npgsql.org/efcore/modeling/concurrency.html) — Npgsql project, living (read 2026-12-03). Rank 1. (Tier B: the provider's own docs, about the provider.) Backs: PostgreSQL has no auto-updating column, `xmin` holds the latest updating transaction's ID, mapping a `uint` with `[Timestamp]` or `IsRowVersion()`; from 11.0, serialization failures and deadlocks in `SaveChanges` reported as `DbUpdateConcurrencyException`, the automatic commit of `SaveChanges` included and an explicit commit by the application not (re-read 2026-12-03 for the 11.0.0 pass). [^npgsql]
- [11.0 Release Notes](https://www.npgsql.org/efcore/release-notes/11.0.html) — Npgsql project, 2026 (read 2026-12-03). Rank 1. (Tier B: the provider's own docs.) Backs: the default non-retrying execution strategy no longer wraps transient failures in `InvalidOperationException`; `40001` and `40P01` in `SaveChanges` throw `DbUpdateConcurrencyException` with the `PostgresException` as inner exception, automatic commits included, explicit commits not; no automatic retries. [^npgsql11-rn]
- [NpgsqlDatabase.cs at v11.0.0](https://github.com/npgsql/efcore.pg/blob/v11.0.0/src/EFCore.PG/Storage/Internal/NpgsqlDatabase.cs) — Npgsql project, 2026. Rank 1. (Tier B: the provider's own source.) Backs: `SaveChanges` turns a `PostgresException` with `SerializationFailure` or `DeadlockDetected`, alone or inside a `DbUpdateException`, into a `DbUpdateConcurrencyException` that keeps the `DbUpdateException`'s message, and logs `OptimisticConcurrencyException`. [^src-db11]
- [NpgsqlModificationCommandBatch.cs at v11.0.0](https://github.com/npgsql/efcore.pg/blob/v11.0.0/src/EFCore.PG/Update/Internal/NpgsqlModificationCommandBatch.cs) — Npgsql project, 2026. Rank 1. (Tier B: the provider's own source.) Backs: a statement that affects no row throws `DbUpdateConcurrencyException` built from the message and the entries only, with no inner exception. [^src-batch11]
- [NpgsqlExecutionStrategy.cs at v10.0.4](https://github.com/npgsql/efcore.pg/blob/v10.0.4/src/EFCore.PG/Storage/Internal/NpgsqlExecutionStrategy.cs) — Npgsql project, 2026. Rank 1. (Tier B: the provider's own source.) Backs: the default strategy rethrows transient errors as `InvalidOperationException("An exception has been raised that is likely due to a transient failure.")`. [^npgsql-strategy]
- [DbContext.cs at v11.0.0](https://github.com/dotnet/efcore/blob/v11.0.0/src/EFCore/DbContext.cs) — .NET project, 2026. Rank 1. Backs: `SaveChanges` and `SaveChangesAsync` catch `DbUpdateConcurrencyException` apart from other exceptions and log `SaveChangesFailed` only for the others (the v10.0.15 file has the same structure). [^src-dbcontext11]
- [CoreStrings.Designer.cs at v11.0.0](https://github.com/dotnet/efcore/blob/v11.0.0/src/EFCore/Properties/CoreStrings.Designer.cs) — .NET project, 2026. Rank 1. Backs: `CoreEventId.OptimisticConcurrencyException` is defined at `LogLevel.Debug`. [^src-corestrings11]
- [System Columns](https://www.postgresql.org/docs/18/ddl-system-columns.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: `xmin` is the transaction ID of the transaction that inserted the row version, and each update creates a new row version. [^pg-sys]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — PostgreSQL 18 docs, 2026. Rank 1. Backs: a repeatable-read transaction that updates a row changed by a transaction that committed after it began fails with `could not serialize access due to concurrent update`, and must be retried from the beginning. [^pg-iso]
- [Handling Concurrency Conflicts](https://learn.microsoft.com/en-us/ef/core/saving/concurrency) — Microsoft, living. Rank 1. Backs: optimistic concurrency, tokens in the `WHERE` clause, the exception on update and delete but not insert, `[Timestamp]` and `rowversion`, SQLite without generated tokens, application-managed tokens and interceptors, the three value sets and the resolution loop, isolation levels. [^concurrency]
- [SQLite Database Provider - Limitations](https://learn.microsoft.com/en-us/ef/core/providers/sqlite/limitations) — Microsoft, living. Rank 1. Backs: database-generated concurrency tokens not supported on SQLite. [^sqlite]
- [RETURNING](https://sqlite.org/lang_returning.html) — SQLite, living. Rank 1. Backs: `RETURNING` emits values computed before `AFTER` triggers run. [^returning]
- [rowversion (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/data-types/rowversion-transact-sql) — Microsoft, living (read 2026-12-03). Rank 1. Backs: an 8-byte number from a database counter incremented by every insert or update in a table with a `rowversion` column, also by an update that changes no value; `@@DBTS` returns the counter; `timestamp` is its synonym; its use for optimistic concurrency. [^rowversion]
- [SET TRANSACTION ISOLATION LEVEL (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/statements/set-transaction-isolation-level-transact-sql) — Microsoft, living (read 2026-12-03). Rank 1. Backs: `READ_COMMITTED_SNAPSHOT` off by default on SQL Server and on by default on Azure SQL Database, row versions instead of shared locks when it is on; repeatable read holds shared locks until the transaction ends; snapshot sees the data committed at the start of the transaction and needs `ALLOW_SNAPSHOT_ISOLATION ON`. [^ss-iso]
- [SERVERPROPERTY (Transact-SQL)](https://learn.microsoft.com/en-us/sql/t-sql/functions/serverproperty-transact-sql) — Microsoft, living (read 2026-12-03). Rank 1. Backs: `EngineEdition` 5 is SQL Database. [^ss-prop]
- [EntityEntry.ReloadAsync(CancellationToken) Method](https://learn.microsoft.com/en-us/dotnet/api/microsoft.entityframeworkcore.changetracking.entityentry.reloadasync) — Microsoft, living (read 2026-12-03). Rank 1. Backs: reloading overwrites the property values with the database values; the entity is `Unchanged` afterwards, or `Detached` if it no longer exists in the database. [^reload]
- [SqlServerExecutionStrategy.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.SqlServer/Storage/Internal/SqlServerExecutionStrategy.cs) — .NET project, 2026. Rank 1. Backs: the default SQL Server strategy rethrows an exception the transient-error detector flags as `InvalidOperationException` with the original as inner exception. [^ss-strategy]
- [SqlServerTransientExceptionDetector.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.SqlServer/Storage/Internal/SqlServerTransientExceptionDetector.cs) — .NET project, 2026. Rank 1. Backs: error 3960 (snapshot isolation update conflict, "Retry the transaction …") is treated as transient. [^ss-transient]
- [SqlServerMigrationsSqlGenerator.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.SqlServer/Migrations/SqlServerMigrationsSqlGenerator.cs) — .NET project, 2026. Rank 1. Backs: after `CREATE DATABASE`, `IF SERVERPROPERTY('EngineEdition') <> 5 BEGIN ALTER DATABASE … SET READ_COMMITTED_SNAPSHOT ON; END;`. [^ss-gen]

## Related
- `ef-core/dbcontext-and-change-tracking.md` — where the original values in the `WHERE` clause come from.
- `postgresql/transactions-and-locks.md` — isolation levels, row locks and version checks on the database side.
- `postgresql/transactions-and-isolation-deep-dive.md` — the lost-update variants measured on PostgreSQL.
- `ef-core/applying-migrations.md` — concurrent migrations, including the Npgsql provider's migration lock on PostgreSQL and the application lock on SQL Server.
