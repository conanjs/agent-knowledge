---
schema: knowledge-doc/v1
type: concept
topic: ef-core
status: verified
applies-to: ["EF Core 10.0.15 with Microsoft.Data.Sqlite 10.0.15 (SQLite 3.53.3) on .NET 10 (SDK 10.0.401, runtime 10.0.12), Windows 11 x64 native (Smart App Control off)", "The same packages on runtime 10.0.15 in mcr.microsoft.com/dotnet/sdk:10.0 (sha256:046c6df62a10…), linux/amd64"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [ef-core, optimistic-concurrency, concurrency-token, concurrencycheck, timestamp, rowversion, dbupdateconcurrencyexception, lost-update, sqlite, returning, triggers, isolation-level]
ranked-sources: true
---

# Optimistic concurrency in EF Core, and why SQLite needs an application-managed token

## Summary
**TL;DR:** Without a concurrency token, two requests that read the same row and both save it lose one update silently (last write wins). A concurrency token makes EF Core add `AND "<token>" = @original` to every `UPDATE` and `DELETE`; when another writer changed the row, zero rows match and `SaveChanges` throws `DbUpdateConcurrencyException`, which you resolve by reloading or merging with the database values and retrying. SQL Server can generate the token (`rowversion`), but SQLite cannot: in the lab a `[Timestamp] byte[]` stayed `NULL` and protected nothing, and setting it from an `AFTER` trigger caused false conflicts because `RETURNING` reports the pre-trigger value. On SQLite, use an application-managed token (`[ConcurrencyCheck]` or `IsConcurrencyToken()`) that the code changes on every save.
**Use this when:** two users or jobs can edit the same row, you see `DbUpdateConcurrencyException`, you choose between `[Timestamp]`, `[ConcurrencyCheck]` and a stricter isolation level, or you port a model with `rowversion` from SQL Server to SQLite.
**Not this doc:** how the change tracker keeps original values → `ef-core/dbcontext-and-change-tracking.md`; locks, isolation levels and lost updates inside a database → `postgresql/transactions-and-locks.md` and `postgresql/transactions-and-isolation-deep-dive.md`; concurrent migrations → `ef-core/applying-migrations.md`.

## Problem
Lab C1: two contexts read `Note 1` (`Likes = 0`), each added 1 and saved. Both saves succeeded and the database held `Likes = 1`: one increment was lost and nothing reported it ✅[^lab]. The same pattern with a `[Timestamp] byte[] RowVersion` property on SQLite also let the second writer overwrite the first (lab C4) ✅[^lab], although the same attribute protects a SQL Server table ✅[^concurrency].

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
3. **Database: zero rows.** If another writer changed the token, the statement matches no row and `SaveChanges` throws `DbUpdateConcurrencyException`; the same holds for deleting a concurrently modified row, while a duplicate insert gives the provider's unique-constraint error instead ✅[^concurrency]. Lab C3, a delete after another context renamed the account, threw the same exception and message ✅[^lab].
4. **Application code: who changes the token.** `[Timestamp]` / `IsRowVersion()` maps to a database-generated token such as SQL Server `rowversion`, which changes on every update ✅[^concurrency]. SQLite has no such type, and the SQLite provider lists database-generated concurrency tokens as unsupported ✅[^concurrency] ✅[^sqlite]. `[ConcurrencyCheck]` / `IsConcurrencyToken()` makes any property a token that the application must assign on every save, for example a new `Guid` ✅[^concurrency]; that is the form that works on SQLite (lab C2) ✅[^lab].
5. **Application code: resolving.** The exception's `Entries` give three sets of values: current (what you tried to write), original (what you read) and database (what is there now, from `GetDatabaseValuesAsync`) ✅[^concurrency]. The documented loop is: catch, decide the values, set `OriginalValues` to the database values so the next check passes, and save again until no conflict remains ✅[^concurrency]. Lab C2 had `entries = 1; current Balance = 70, original Balance = 100, database Balance = 150`; the code re-applied its −30 to 150, set a new `Version`, called `entry.OriginalValues.SetValues(databaseValues)` and the retry stored 120 ✅[^lab].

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

## Edge cases
| Case | What happens | Why |
|---|---|---|
| No token at all | Concurrent read-modify-write loses updates without an error ✅[^lab] | Nothing in the `UPDATE` checks what was read ✅[^lab] |
| `[Timestamp]` on SQLite | Column `BLOB NULL`, stays `NULL`, `WHERE … IS NULL` always matches ✅[^lab] | SQLite does not support database-generated tokens ✅[^sqlite] ✅[^concurrency] |
| Token set by an `AFTER` trigger on SQLite | The saving context holds a stale token and fails its next save ✅[^lab] | `RETURNING` does not show changes made by triggers ✅[^returning] |
| Who renews an application-managed token | The application assigns a new value before each save; the docs use `Version = Guid.NewGuid()` ✅[^concurrency] | A `SaveChanges` interceptor can assign a new value on every save; assigning it by hand lets you choose which changes cause conflicts ✅[^concurrency] |
| Delete of a row another writer changed | `DbUpdateConcurrencyException` ✅[^lab] ✅[^concurrency] | The `DELETE` carries the token too: `DELETE FROM "Accounts" WHERE "Id" = @p0 AND "Version" = @p1` ✅[^lab] |
| Insert of a key another writer inserted | A provider-specific exception, not `DbUpdateConcurrencyException` ✅[^concurrency] | The database's unique constraint rejects the second insert ✅[^concurrency] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Database-generated token (`[Timestamp]`, SQL Server `rowversion`) | Protects the whole row with minimum effort ✅[^concurrency] | Not available on SQLite ✅[^sqlite]; a change to any column, even a cached or unimportant one, causes a conflict ✅[^concurrency] |
| Application-managed token (`[ConcurrencyCheck]`) | Works on SQLite ✅[^lab]; you choose which changes renew it ✅[^concurrency] | Every save path must assign a new value, by hand or in an interceptor ✅[^concurrency] |
| Higher isolation level (repeatable read, snapshot, serializable) | No tokens; the transaction sees the same data across its queries ✅[^concurrency] | The transaction must span all the operations, so it suits work that does not wait for user input; locking implementations block other writers for the whole transaction ✅[^concurrency] |

## Takeaways
- Give every entity that concurrent requests can edit a concurrency token, and handle `DbUpdateConcurrencyException` with reload-or-merge and a retry. [rule-candidate]
- On SQLite, use an application-managed token assigned on every save; do not rely on `[Timestamp]` or on triggers that change the token. [rule-candidate]
- When a model moves between SQL Server and SQLite, test the conflict path on both providers.

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [efprobe.cs](../../research/dotnet/efcore-lab/src/efprobe.cs) (scenario `concurrency`) and [its output](../../research/dotnet/efcore-lab/out/concurrency.txt) — Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, SQLite 3.53.3, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`). [^lab]
- [The Linux output](../../research/dotnet/efcore-lab/out/linux-concurrency.txt) — the same program in `mcr.microsoft.com/dotnet/sdk@sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (runtime 10.0.15, linux/amd64, no network), 2026-12-03. [^lab-linux]
- [Handling Concurrency Conflicts](https://learn.microsoft.com/en-us/ef/core/saving/concurrency) — Microsoft, living. Rank 1. Backs: optimistic concurrency, tokens in the `WHERE` clause, the exception on update and delete but not insert, `[Timestamp]` and `rowversion`, SQLite without generated tokens, application-managed tokens and interceptors, the three value sets and the resolution loop, isolation levels. [^concurrency]
- [SQLite Database Provider - Limitations](https://learn.microsoft.com/en-us/ef/core/providers/sqlite/limitations) — Microsoft, living. Rank 1. Backs: database-generated concurrency tokens not supported on SQLite. [^sqlite]
- [RETURNING](https://sqlite.org/lang_returning.html) — SQLite, living. Rank 1. Backs: `RETURNING` emits values computed before `AFTER` triggers run. [^returning]

## Related
- `ef-core/dbcontext-and-change-tracking.md` — where the original values in the `WHERE` clause come from.
- `postgresql/transactions-and-locks.md` — isolation levels, row locks and version checks on the database side.
- `postgresql/transactions-and-isolation-deep-dive.md` — the lost-update variants measured on PostgreSQL.
