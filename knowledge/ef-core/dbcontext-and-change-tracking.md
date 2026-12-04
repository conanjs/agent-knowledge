---
schema: knowledge-doc/v1
type: concept
topic: ef-core
status: verified
applies-to: ["EF Core 10.0.15 with Microsoft.Data.Sqlite 10.0.15 (SQLite 3.53.3) on .NET 10 (SDK 10.0.401, runtime 10.0.12), Windows 11 x64 native (Smart App Control off)", "The same packages on runtime 10.0.15 in mcr.microsoft.com/dotnet/sdk:10.0 (sha256:046c6df62a10…), linux/amd64"]
last-verified: 2026-12-03
last-updated: 2026-12-04
tags: [ef-core, dbcontext, unit-of-work, change-tracking, snapshot, detectchanges, identity-resolution, asnotracking, dbcontext-pooling, adddbcontextpool, dependency-injection, sqlite, thread-safety]
ranked-sources: true
---

# DbContext lifetime and change tracking in EF Core

## Summary
**TL;DR:** A `DbContext` is one unit of work: a tracking query hands back entities and keeps a snapshot of their original values; `SaveChanges` compares each entity with its snapshot and writes only the columns that changed. A tracking query never overwrites an entity the context already tracks, so a long-lived context returns stale data; `AsNoTracking` keeps nothing and does no identity resolution (5 blogs came back as 50 objects in the lab). `AddDbContext` gives each DI (dependency injection) scope a new context; `AddDbContextPool` reuses instances and resets EF Core's own state (tracked entities, tracking behaviour, connection, transaction, command timeout) but not fields you add to the context.
**Use this when:** choosing between `AddDbContext`, a context factory and `AddDbContextPool`; a query returns old values after another process changed the row; a read-only query uses more memory than expected; `SaveChanges` updates more or fewer columns than you thought; you see "A second operation was started on this context instance"; or state from one request appears in the next.
**Not this doc:** `Include`, split queries and N+1 → `ef-core/loading-related-data.md`; concurrency tokens and `DbUpdateConcurrencyException` → `ef-core/optimistic-concurrency.md`; migrations → `ef-core/applying-migrations.md`; `IQueryable<T>` and expression trees → `dotnet/collections-and-linq/linq.md`; DI lifetimes in general → `dotnet/app-model/dependency-injection.md`.

## Problem
Each of these came out of the lab's small Blog and Post model on SQLite ✅[^lab-tracking] ✅[^lab-pooling]:
- Another context renamed blog 1. The first context ran its query again (one SQL command went to the database) and still returned `Name = 'Blog 1'`.
- Reading 50 posts with their blogs left 55 entities in the change tracker. With `AsNoTracking` the tracker stayed empty, but the 5 blogs came back as 50 separate `Blog` objects.
- A pooled context carried `TenantId = tenant-A`, set while serving one scope, into the next two scopes.
- Two threads sharing one context threw `InvalidOperationException`, while an un-awaited `ToListAsync` on the same context did not throw at all on SQLite.

## Mental model
**Analogy:** a `DbContext` is a clerk sent on one errand with a notepad. For each record fetched from the archive the clerk hands you the card and writes a copy in the notepad (the snapshot). Ask for a card the clerk already holds and you get the same card back, unchanged, even if the archive has a newer version (identity resolution). At the end (`SaveChanges`) the clerk compares every card with its copy and sends only the differences. `AsNoTracking` is asking for photocopies: no notes, and two requests for the same record give two photocopies. A pooled clerk goes back to the pool after the errand with the notepad wiped, but anything you wrote on the clerk's hand (your own fields) is still there.

**Artifact** (lab T6: load post 2, change `Title`, save ✅[^lab-tracking]):
```csharp
var post = await ctx.Posts.SingleAsync(p => p.Id == 2);
post.Title = "B1 post 2 (edited)";
var state = ctx.Entry(post).State;   // Modified: Entry() detects changes for this entity
await ctx.SaveChangesAsync();
```
```console
Post {Id: 2} Modified
    Id: 2 PK
    BlogId: 1 FK
    Title: 'B1 post 2 (edited)' Modified Originally 'B1 post 2'
  Blog: <null>
Executed DbCommand (_ms) [Parameters=[@p1='2', @p0='B1 post 2 (edited)' (Nullable = false) (Size = 18)], …]
UPDATE "Posts" SET "Title" = @p0
WHERE "Id" = @p1
RETURNING 1;
```
The first block is `ChangeTracker.DebugView.LongView` after `Entry(post)` detected the change and before the save; the `UPDATE` names `Title` only, because `BlogId` matched its snapshot.

## How it works
Five actors take part in a read-change-save cycle:
- **Application code** — its job: query, change entities and ask for a save, via LINQ on `DbSet<T>`, plain property setters and `SaveChanges`.
- **DI container or pool** — its job: hand out a context and end its lifetime, via `AddDbContext` (scoped) or `AddDbContextPool`.
- **DbContext** — its job: hold one unit of work, via the instance the container or pool gave out.
- **Change tracker** — its job: keep one entry per tracked entity with its state and original values, via `ChangeTracker` and `Entry(entity)`.
- **Database provider** — its job: run the SQL EF Core generates, via `Microsoft.Data.Sqlite` (ADO.NET).

```
 app code             DbContext + change tracker                         SQLite
 ────────             ──────────────────────────                         ──────
 Posts.Single(..) ──► translate LINQ ────────────────────────────────────► SELECT … WHERE "Id" = 2
                      row → key already tracked? ─ yes ─► return that instance (DB values ignored)
                                                  └ no ─► new entity + snapshot, state Unchanged
 post.Title = "…"     (nothing happens: plain setter)
 SaveChanges() ─────► DetectChanges: entity vs snapshot → Title Modified
                      per entry: Added → INSERT, Modified → UPDATE changed columns, Deleted → DELETE ──► UPDATE "Posts" SET "Title" …
                      success → entries Unchanged, snapshots refreshed
 scope ends ────────► Dispose: tracking ends   |  pooled: reset EF state, return instance to the pool
```

1. **Container: one context per scope.** `AddDbContext` registers the context as a scoped service, so each request scope gets its own instance, disposed when the scope ends ✅[^config]. In the lab three scopes got three instances, and resolving the context twice in one scope returned the same instance ✅[^lab-pooling]. A context is meant for one short unit of work and is not thread-safe ✅[^config]. When the DI scope is too long or too short for the work, `AddDbContextFactory` hands out contexts that the caller creates and disposes ✅[^config].
2. **DbContext: a query result becomes tracked.**
   - Entities are tracked when a query returns them, when `Add`, `Attach` or `Update` is called, or when they are found connected to tracked entities; tracking ends when the context is disposed, the tracker is cleared or the entity is detached ✅[^ct].
   - Before handing an entity to the application, EF Core snapshots it, and keeps a dictionary of tracked instances by key ✅[^efficient]. If a row's key is already tracked, the query returns the existing instance and does not overwrite its current or original values with the database values ✅[^tracking]. In lab T5 the re-query sent its `SELECT`, but the tracked `Name` stayed `'Blog 1'` and the instance was the same object; `AsNoTracking` and `Entry(blog).ReloadAsync()` returned the new name ✅[^lab-tracking].
   - Query results never include entities that were added but not saved ✅[^tracking]: after `Blogs.Add(…)` a query returned 5 blogs while `Blogs.Local` held 6 ✅[^lab-tracking].
3. **Application code: a change is not reported.** A plain property setter does not tell EF Core anything; the change is found later by comparing the entity with its snapshot ✅[^detect]. `SaveChanges`, `ChangeTracker.Entries()`, `HasChanges()` and `DbSet.Local` scan every tracked entity; `DbContext.Entry(entity)` and the `EntityEntry` members scan only that entity ✅[^detect]. In lab T6 the debug view still said `Unchanged` (with the new value next to `Originally`) until `ctx.Entry(post)` was read, which returned `Modified` ✅[^lab-tracking].
4. **Change tracker: states decide the SQL.** Each tracked entity is `Added` (insert), `Unchanged` (nothing), `Modified` (update) or `Deleted` (delete); `Detached` means not tracked ✅[^ct]. Tracking is per property, so an update writes only the modified columns ✅[^ct]: lab T6 sent `UPDATE "Posts" SET "Title" = @p0 WHERE "Id" = @p1 RETURNING 1;` ✅[^lab-tracking]. After the save the entry was `Unchanged`, `HasChanges()` was `False`, and a second `SaveChangesAsync` returned 0 and sent no command ✅[^lab-tracking]; when `HasChanges` is false, `SaveChanges` does nothing ✅[^ct].
5. **No-tracking queries: nothing kept, no identity resolution.** `AsNoTracking` skips the tracker, is generally quicker for read-only results, and returns a new instance each time a row appears ✅[^tracking]. `AsNoTrackingWithIdentityResolution` uses a separate, temporary tracker so each row is materialized once, and the context tracks nothing ✅[^tracking]. Lab T1–T3, 50 posts with `Include(p => p.Blog)` over 5 blogs ✅[^lab-tracking]:

   | Query | Tracked entries | Distinct `Blog` objects |
   |---|---|---|
   | default (tracking) | 55 (50 posts + 5 blogs) | 5 |
   | `AsNoTracking()` | 0 | 50 |
   | `AsNoTrackingWithIdentityResolution()` | 0 | 5 |

   A projection of scalar values tracks nothing, but an entity inside an anonymous type is tracked ✅[^tracking]: `Select(b => new { b.Id, b.Name })` left 0 entries and `Select(b => new { Blog = b, PostCount = b.Posts.Count() })` left 5 ✅[^lab-tracking]. `UseQueryTrackingBehavior(QueryTrackingBehavior.NoTracking)` makes no-tracking the context default, and `AsTracking` opts a query back in ✅[^tracking]. Microsoft's benchmark of 10 blogs with 20 posts each measured 993.3 µs and 232.89 KB for `AsNoTracking` against 1,414.7 µs and 380.11 KB for tracking ✅[^efficient]; the page does not say which EF Core version or machine produced its table ✅[^efficient], and the benchmark's source runs each query on SQL Server LocalDB with a new context and one `ToListAsync` per call ✅[^ms-bench]. Lab T1–T3 ran next to other jobs and records no times. The lab's `bench` scenario ran later, alone on the machine, and measured both, for the same query shape, `Posts.Include(p => p.Blog)`, on a new context per iteration ✅[^lab-bench]:

   | Query | Lab, 2,000 posts over 20 blogs: time per query | Lab: allocated per query | Microsoft, 200 posts over 10 blogs: mean | Microsoft: allocated |
   |---|---|---|---|---|
   | `AsTracking()` | 16.500 ms (15.584–17.122) | 2,657.8 KB | 1,414.7 µs | 380.11 KB |
   | `AsNoTracking()` | 9.935 ms (9.171–10.467) | 1,946.2 KB | 993.3 µs | 232.89 KB |
   | `AsNoTrackingWithIdentityResolution()` | 19.044 ms (17.608–19.400) | 3,378.4 KB | not in the benchmark | not in the benchmark |

   - **Conditions.** One laptop (Intel Core i7-10750H, AC power), Windows 11 x64 native (Smart App Control off), one session on 2026-12-03; .NET SDK 10.0.401 with runtime 10.0.12, EF Core 10.0.15, `Microsoft.Data.Sqlite` 10.0.15, SQLite 3.53.3, the file-based app built with `-c Release`. Windows reported 18.5–19.9% CPU use just before each of the three runs ✅[^lab-bench]. The timings are for this machine only.
   - **How the lab numbers are made.** Each run is one process: it seeds 20 blogs with 100 posts each, then runs the three queries in the order of the table, twice, 50 iterations per query and round. Time is a `Stopwatch` over the 50 iterations divided by 50; allocation is the growth of `GC.GetAllocatedBytesForCurrentThread()` over the same 50 iterations divided by 50, in KB of 1,024 bytes ✅[^lab-bench]. The table gives the second round: the median of the three runs with their range for time; the allocation of the three runs differed by 0.4 KB at most.
   - **Why the first round is left out.** The program has no separate warm-up: its first round is the first time each query runs in the process. `AsTracking` runs first, and in the first round it took 62.0–65.2 ms per query, 3.8 to 4.0 times its second-round time, and allocated 2,748.8–2,748.9 KB, 91 KB more ✅[^lab-bench]. The first query initializes the EF model, and each query shape is compiled once and then served from EF Core's query cache ✅[^pool]. The .NET runtime also compiles each method to machine code when it first runs (JIT, just-in-time compilation), first quickly without optimizations, code that "may use more stack space, allocate more memory, and run slower", and later again with optimizations in the background ✅[^jit]. The extra cost was not paid once: a warm-up process with 5 iterations took 639 ms for its first `AsTracking` round (127.8 ms × 5), while the 50-iteration runs took 3.10–3.26 s for it (50 × 62.0–65.2 ms), 2.3–2.4 s more than 50 second-round queries (50 × 15.6–17.1 ms = 0.78–0.86 s), so a one-time cost of that size could not have fitted into the warm-up's 639 ms; and the warm-up's second round, after only 15 queries, still took 62.4 ms per query ✅[^lab-bench]. The program does not separate model building, query compilation and JIT compilation.
   - **What the allocation count covers.** `GetAllocatedBytesForCurrentThread` counts the bytes allocated on the managed heap by the calling thread only, and no native allocations ✅[^alloc]. The measured loop calls the synchronous `ToList()` and contains no `await`, so all of its work runs on the thread that reads the counter, and no continuation can resume on another thread and escape the count ✅[^lab-bench]. With an `await` inside the loop, the code after it can resume on a thread-pool thread (where continuations run: `dotnet/async/synchronization-context-and-configureawait.md`), and what it allocated there would be missing from the count.
   - **What carries over.** Both measurements put tracking above no-tracking. In time: 1.66 times in the lab (16.500 ÷ 9.935) and 1.42 times in Microsoft's table (1,414.7 ÷ 993.3). In allocation: 1.37 times (2,657.8 ÷ 1,946.2) and 1.63 times (380.11 ÷ 232.89). Per post, tracking added 364 bytes and 3.3 µs in the lab ((2,657.8 − 1,946.2) KB × 1,024 ÷ 2,000 posts, and (16.500 − 9.935) ms ÷ 2,000) and 754 bytes and 2.1 µs in Microsoft's table ((380.11 − 232.89) KB × 1,024 ÷ 200, and 421.4 µs ÷ 200). The databases (SQLite in the process against SQL Server LocalDB), versions and machines differ, so the direction carries over and the sizes do not.
   - **`AsNoTrackingWithIdentityResolution` cost the most.** It allocated 1.27 times as much as tracking (3,378.4 ÷ 2,657.8) and took 1.15 times as long (19.044 ÷ 16.500) ✅[^lab-bench], while the context tracked nothing (T3 above). The lab does not show where the extra goes.
6. **Pool: reuse with a reset.** `AddDbContextPool` keeps disposed contexts in a pool and hands them out again after resetting their state; the pool holds at most `poolSize` instances (default 1024), and beyond that new instances are created and not kept ✅[^pool]. The lab compared the two registrations over three scopes ✅[^lab-pooling]:
   - `AddDbContext`: three instances (`lease=0`), the constructor and `OnConfiguring` ran three times.
   - `AddDbContextPool`: one instance with `lease` 1, 2, 3; the constructor and `OnConfiguring` ran once, as the docs say for `OnConfiguring` ✅[^pool].
   - With `poolSize: 1` and two scopes open at once, both rounds needed two instances, but only one was reused in the second round (`lease=2`); the other was new (`lease=1`).
   - A pooled instance used after its scope ended threw `ObjectDisposedException: Cannot access a disposed context instance.`

   What the reset covers: in the 10.0.15 source, a new lease restores the change tracker's `AutoDetectChangesEnabled`, `QueryTrackingBehavior`, `LazyLoadingEnabled` and cascade timings, the database's `AutoTransactionBehavior` and `AutoSavepointsEnabled`, and the event handlers from a snapshot taken when the context was first configured ✅[^src-ctx]; the relational connection disposes the current transaction, resets the command timeout and closes the connection when EF Core owns it ✅[^src-conn]. Fields you add to your context are not in that list: the docs warn that a pooled context is effectively a singleton and that `OnConfiguring` cannot set per-request state such as a tenant ID ✅[^pool]. See the Worked example.

## Worked example
Lab P2 ✅[^lab-pooling]: `PoolCtx` counts its constructor and `OnConfiguring` calls and has a public `TenantId`. In scope 1 the code sets `TenantId = "tenant-A"` and `QueryTrackingBehavior = NoTracking`, tracks two blogs, sets `CommandTimeout = 5`, opens the connection by hand, begins a transaction and saves a third blog without committing; then the scope ends. Output, condensed:
```console
== P2 AddDbContextPool<PoolCtx>: three scopes, one after another
  scope 1: instance=a22a9b40 lease=1 | at start: tracked = 0, TenantId = null, QueryTrackingBehavior = TrackAll, connection = Closed, transaction = none, CommandTimeout = null, blogs in database = 2
  scope 1 sets TenantId = tenant-A, QueryTrackingBehavior = NoTracking, CommandTimeout = 5, tracks 2 blogs, opens the connection by hand, begins a transaction and saves a blog without committing (blogs seen inside = 3)
    constructor calls so far = 1, OnConfiguring calls so far = 1
  scope 2: instance=a22a9b40 lease=2 | at start: tracked = 0, TenantId = tenant-A, QueryTrackingBehavior = TrackAll, connection = Closed, transaction = none, CommandTimeout = null, blogs in database = 2
    constructor calls so far = 1, OnConfiguring calls so far = 1
  scope 3: instance=a22a9b40 lease=3 | at start: tracked = 0, TenantId = tenant-A, …
```
Reading it:
- **Same object, new lease.** `instance=a22a9b40` is `ContextId.InstanceId`; `lease` counts how often the pool handed it out. The constructor and `OnConfiguring` ran once for three scopes.
- **EF Core's state was reset.** The tracker was empty, `QueryTrackingBehavior` was back to `TrackAll`, the command timeout back to `null`, the hand-opened connection `Closed` and the transaction gone; the uncommitted blog was rolled back (2 blogs, not 3).
- **Your state was not.** `TenantId = tenant-A` reached scopes 2 and 3. With `AddDbContext` (P1) each scope started with `TenantId = null` on a fresh instance.
- **Same on Linux.** The run in the .NET 10 SDK container printed the same lines except for the GUIDs ✅[^lab-linux].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A per-request value (tenant, user) stored in a field of a pooled context | The value from an earlier request is still set ✅[^lab-pooling] | The pool resets only EF Core's own services ✅[^src-ctx] ✅[^src-conn]; the docs' fix is a scoped factory that takes a pooled context from `AddPooledDbContextFactory` and sets the tenant on each one it hands out ✅[^pool] |
| State in the ADO.NET connection or driver that your code changed | Not reset by EF Core; restore it before the context goes back to the pool ✅[^pool] | In the lab a connection opened with `OpenConnectionAsync` was closed by the reset ✅[^lab-pooling], because EF Core owned it ✅[^src-conn]; other driver state is outside that reset |
| Row changed in the database after the context tracked it | A tracking query keeps the old values ✅[^lab-tracking] | Already-tracked entities are not overwritten ✅[^tracking]; use a new context, `AsNoTracking`, or `Entry(e).ReloadAsync()` ✅[^lab-tracking] |
| Debug view read right after a property change | State `Unchanged`, new value shown beside `Originally` ✅[^lab-tracking] | The debug view reads current values from the object, but detection has not run yet ✅[^detect] |
| Un-awaited `ToListAsync` on SQLite | The task was already complete on return, and a second call on the same context did not throw ✅[^lab-tracking] | `Microsoft.Data.Sqlite` runs async ADO.NET methods synchronously ✅[^sqlite-async]; with other providers, a call not awaited before the next one uses the context concurrently, which EF Core does not support ✅[^config], so tests on SQLite can hide the missing `await` |
| Two threads query one context | `InvalidOperationException: An attempt was made to use the context instance while it is being configured. … This can happen if a second operation is started on this context instance before a previous operation completed. …` ✅[^lab-tracking] (corrected on 2026-12-04 from the raw files: was "A second operation was started on this context instance before a previous operation completed. …", which the lab did not print) | EF Core detects some concurrent use; undetected use is undefined behaviour ✅[^config] |
| An `InvalidOperationException` from EF Core code | The context may be left unrecoverable ✅[^config] | Such exceptions signal a program error, not a condition to retry on the same instance ✅[^config] |
| Thousands of tracked entities | Change detection, which runs on `SaveChanges`, `Entries()` and the other scanning methods, can become a noticeable cost ✅[^detect] | Every scan compares each tracked entity with its snapshot ✅[^detect]; turn `AutoDetectChangesEnabled` off only around code that a profile shows is slow ✅[^detect] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `AddDbContext` (scoped) | Simple; every scope starts clean, including your own fields ✅[^lab-pooling] | Setup cost per instance; Microsoft measured 701.6 µs and 50.38 KB against 350.1 µs and 4.63 KB with pooling for a one-row query ✅[^pool] |
| `AddDbContextPool` / `PooledDbContextFactory` | Setup paid once per instance ✅[^pool] | Custom state leaks between scopes ✅[^lab-pooling]; `OnConfiguring` runs once ✅[^pool] |
| `AddDbContextFactory` | Several units of work in one scope, or none tied to a scope ✅[^config] | The caller must dispose each context ✅[^config] |
| Tracking query | Identity resolution, change detection, `SaveChanges` writes changed columns only ✅[^ct] | Snapshot memory and time per entity ✅[^efficient], 364 bytes and 3.3 µs per post over `AsNoTracking` in the lab's bench ✅[^lab-bench]; stale values in a long-lived context ✅[^lab-tracking] |
| `AsNoTracking` | No snapshot or dictionary work ✅[^efficient] | Duplicate objects for repeated rows ✅[^lab-tracking]; changes are not saved ✅[^tracking] |
| `AsNoTrackingWithIdentityResolution` | One object per row, and the context tracks nothing ✅[^tracking] ✅[^lab-tracking] | In the lab's bench it allocated 1.27 times as much as a tracking query and took 1.15 times as long ✅[^lab-bench] |

## Takeaways
- Keep a context to one unit of work: one request, one job, or one `using` block from a factory; never share it across threads. [rule-candidate]
- Use `AsNoTracking` for read-only queries, and `AsNoTrackingWithIdentityResolution` when the result repeats the same rows and code compares references. [rule-candidate]
- With `AddDbContextPool`, keep per-request values out of context fields, or set them every time through a scoped factory. [rule-candidate]
- Expect a tracking query to return what the context already holds; reload or use a new context when the database may have changed.
- Test async code against the production database provider too: SQLite runs async calls synchronously and hides missing awaits.

## Verification status
- Verified: 87 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [efprobe.cs](../../research/dotnet/efcore-lab/src/efprobe.cs) (scenario `tracking`) and [its output](../../research/dotnet/efcore-lab/out/tracking.txt) — Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`, `run.sh`). [^lab-tracking]
- [efprobe.cs](../../research/dotnet/efcore-lab/src/efprobe.cs) (scenario `pooling`) and [its output](../../research/dotnet/efcore-lab/out/pooling.txt) — same machine and versions, 2026-12-03. [^lab-pooling]
- [The Linux pooling output](../../research/dotnet/efcore-lab/out/linux-pooling.txt) and [the Linux tracking output](../../research/dotnet/efcore-lab/out/linux-tracking.txt) — the same program in `mcr.microsoft.com/dotnet/sdk@sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (SDK 10.0.404, runtime 10.0.15, linux/amd64, no network), 2026-12-03. [^lab-linux]
- [efprobe.cs](../../research/dotnet/efcore-lab/src/efprobe.cs) (scenario `bench`, `Scenarios.Bench`) and [its outputs](../../research/dotnet/efcore-lab/out/bench-quiet/runlog.txt) (`out/bench-quiet/`: `warmup.txt`, `run1.txt` to `run3.txt`, `runlog.txt`) — `dotnet run src/efprobe.cs -c Release -- bench <work> 50`, three runs after one with 5 iterations, alone on the machine, each started when Windows reported under 20% CPU use; Windows 11 x64 native (Smart App Control off), Intel Core i7-10750H on AC power, .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, SQLite 3.53.3, 2026-12-03 13:37–13:38 UTC+7 (`research/dotnet/efcore-lab/README.md`, quiet-wave pass). [^lab-bench]
- [DbContext Lifetime, Configuration, and Initialization](https://learn.microsoft.com/en-us/ef/core/dbcontext-configuration/) — Microsoft, living. Rank 1. Backs: unit of work, scoped `AddDbContext`, `AddDbContextFactory`, not thread-safe, await immediately, the concurrent-use exception, unrecoverable state after `InvalidOperationException`. [^config]
- [Advanced Performance Topics](https://learn.microsoft.com/en-us/ef/core/performance/advanced-performance-topics) — Microsoft, living. Rank 1. Backs: context pooling, `poolSize` 1024, `OnConfiguring` once, effectively a singleton, the tenant factory, driver state not reset, the pooling benchmark; query compilation cached by query shape, and the model initialized by the first operation such as the first query (the bench's first round). [^pool]
- [Change Tracking - EF Core](https://learn.microsoft.com/en-us/ef/core/change-tracking/) — Microsoft, living. Rank 1. Backs: how entities become tracked and stop being tracked, entity states, per-property tracking, `HasChanges`. [^ct]
- [Change Detection and Notifications](https://learn.microsoft.com/en-us/ef/core/change-tracking/change-detection) — Microsoft, living. Rank 1. Backs: snapshot comparison, methods that detect changes, local detection in `Entry`, the debug view before detection, `AutoDetectChangesEnabled`. [^detect]
- [Tracking vs. No-Tracking Queries](https://learn.microsoft.com/en-us/ef/core/querying/tracking) — Microsoft, living. Rank 1. Backs: tracked entities not overwritten, added entities not in results, `AsNoTracking`, `AsNoTrackingWithIdentityResolution`, projections, default tracking behaviour. [^tracking]
- [Efficient Querying](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying) — Microsoft, living. Rank 1. Backs: snapshot and identity dictionary costs, the tracking benchmark (10 blogs with 20 posts each, its table, no EF Core version or machine named). [^efficient]
- [QueryTrackingBehavior.cs](https://github.com/dotnet/EntityFramework.Docs/blob/main/samples/core/Benchmarks/QueryTrackingBehavior.cs) — .NET project (EF Core docs samples), living. Rank 1. Backs: the tracking benchmark's source: SQL Server LocalDB, a new context and one `ToListAsync` with `Include(p => p.Blog)` per call. [^ms-bench]
- [GC.GetAllocatedBytesForCurrentThread](https://learn.microsoft.com/en-us/dotnet/api/system.gc.getallocatedbytesforcurrentthread) — Microsoft, living. Rank 1. Backs: bytes allocated on the managed heap by the current thread, no native allocations. [^alloc]
- [Compilation config settings](https://learn.microsoft.com/en-us/dotnet/core/runtime-config/compilation) — Microsoft, living. Rank 1. Backs: tiered compilation, quick JIT code that may allocate more and run slower, optimized code generated in the background. [^jit]
- [Async limitations - Microsoft.Data.Sqlite](https://learn.microsoft.com/en-us/dotnet/standard/data/sqlite/async) — Microsoft, living. Rank 1. Backs: async ADO.NET methods run synchronously on SQLite. [^sqlite-async]
- [DbContext.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore/DbContext.cs) — .NET project, 2026. Rank 1. Backs: what a new pool lease restores (`SetLeaseInternal`, `SnapshotConfiguration`). [^src-ctx]
- [RelationalConnection.cs at v10.0.15](https://github.com/dotnet/efcore/blob/v10.0.15/src/EFCore.Relational/Storage/RelationalConnection.cs) — .NET project, 2026. Rank 1. Backs: the connection reset (transaction, command timeout, owned connection closed). [^src-conn]

## Related
- `ef-core/loading-related-data.md` — how `Include`, split queries and lazy loading fill navigations, and the filtered-`Include` surprise that tracking causes.
- `ef-core/optimistic-concurrency.md` — the original values kept by the tracker become the `WHERE` clause of a concurrency check.
- `dotnet/app-model/dependency-injection.md` — scoped lifetimes and captive dependencies, which decide when a scoped context is disposed.
- `dotnet/async/tasks-and-async-await.md` — awaiting each call before the next.
