---
schema: knowledge-doc/v1
type: concept
topic: ef-core
status: verified
applies-to: ["EF Core 10.0.15 with Microsoft.Data.Sqlite 10.0.15 (SQLite 3.53.3) on .NET 10 (SDK 10.0.401, runtime 10.0.12), Windows 11 x64 native (Smart App Control off)", "The same packages on runtime 10.0.15 in mcr.microsoft.com/dotnet/sdk:10.0 (sha256:046c6df62a10…), linux/amd64"]
last-verified: 2026-12-03
last-updated: 2026-12-04
tags: [ef-core, n-plus-one, lazy-loading, explicit-loading, eager-loading, include, filtered-include, cartesian-explosion, split-query, assplitquery, projection, logto, sql-logging, sqlite]
ranked-sources: true
---

# Loading related data in EF Core: N+1, Include and split queries

## Summary
**TL;DR:** A navigation such as `blog.Posts` is filled in one of three ways: lazily or explicitly, one query per parent (the N+1 pattern: 1 + 5 commands for 5 blogs in the lab); eagerly with `Include`, one query with `JOIN`s; or with `Include` plus `AsSplitQuery`, one query per collection. One `JOIN` query over two sibling collections returns a cross product (500 rows for 5 blogs with 10 posts and 10 contributors each), and EF Core warns about it; the split form returned 105 rows in 3 commands but loses single-query consistency. A projection loads only the columns you name. Log the SQL with `LogTo` to see which shape you got.
**Use this when:** a page issues one query per row, a query with several `Include`s is slow or returns far more rows than entities, you see `MultipleCollectionIncludeWarning`, you choose between single and split queries, or a filtered `Include` returns rows the filter should have removed.
**Not this doc:** how tracking and identity resolution work → `ef-core/dbcontext-and-change-tracking.md`; `IQueryable<T>` and deferred execution → `dotnet/collections-and-linq/linq.md`; indexes and query plans → `postgresql/` and the database's own docs.

## Problem
A loop that prints every blog's posts looks the same whichever way the posts are loaded, but in the lab it cost between 1 and 6 SQL commands and between 50 and 500 rows for the same 5 blogs ✅[^lab]:

| Loading | Commands | Rows returned |
|---|---|---|
| Lazy loading, touching `blog.Posts` in a loop | 6 | 5 blogs, then 10 posts per blog (50 posts seen) |
| `Include(b => b.Posts)` | 1 | 50 |
| `Include(b => b.Posts).Include(b => b.Contributors)` | 1 | 500 |
| The same with `AsSplitQuery()` | 3 | 5 + 50 + 50 = 105 |

Nothing in the C# tells which one ran; only the SQL log does.

## Mental model
**Analogy:** fetching a family photo album from an archive. N+1 is walking to the desk once for the list of families and then once more for each family's photos. `Include` is one trip with one big table where every photo row repeats the family's details; ask for photos and letters in one table and every photo is paired with every letter. A split query is one trip per kind of item (families, then photos, then letters), each list short, but three trips, and the archive may change between them.

**Artifact** (lab L4 and L5, the same query without and with `AsSplitQuery()` ✅[^lab]):
```csharp
var blogs = await ctx.Blogs.Include(b => b.Posts).Include(b => b.Contributors).ToListAsync();
var split = await ctx.Blogs.Include(b => b.Posts).Include(b => b.Contributors).AsSplitQuery().ToListAsync();
```
```sql
-- single query: 1 command, 500 rows
SELECT "b"."Id", "b"."Name", "p"."Id", "p"."BlogId", "p"."Title", "c"."Id", "c"."BlogId", "c"."Name"
FROM "Blogs" AS "b"
LEFT JOIN "Posts" AS "p" ON "b"."Id" = "p"."BlogId"
LEFT JOIN "Contributors" AS "c" ON "b"."Id" = "c"."BlogId"
ORDER BY "b"."Id", "p"."Id"
-- split query: 3 commands, 5 + 50 + 50 rows
SELECT "b"."Id", "b"."Name" FROM "Blogs" AS "b" ORDER BY "b"."Id"
SELECT "p"."Id", "p"."BlogId", "p"."Title", "b"."Id" FROM "Blogs" AS "b" INNER JOIN "Posts" AS "p" ON "b"."Id" = "p"."BlogId" ORDER BY "b"."Id"
SELECT "c"."Id", "c"."BlogId", "c"."Name", "b"."Id" FROM "Blogs" AS "b" INNER JOIN "Contributors" AS "c" ON "b"."Id" = "c"."BlogId" ORDER BY "b"."Id"
```
The split statements are joined onto one line each here; the log prints them over several lines.

## How it works
Four actors decide how many queries run:
- **Application code** — its job: ask for related data, via `Include`, `AsSplitQuery`, a `Select` projection, `Entry(…).Collection(…).Load()`, or by reading a navigation property.
- **Query translator** — its job: turn the LINQ tree into one or more SQL statements, via the relational provider (SQLite here).
- **Lazy loader** — its job: run a query when an unloaded navigation is read, via the proxies package or an injected `ILazyLoader`.
- **Change tracker** — its job: connect loaded entities to each other (navigation fix-up), via the identity map of the context.

```
 code                                   translator / lazy loader                SQL sent
 ────                                   ────────────────────────                ────────
 Blogs.ToList(); foreach … b.Posts ───► 1 query, then 1 per blog on access ───► SELECT Blogs; SELECT Posts WHERE BlogId=@p  × N
 Blogs.Include(Posts) ────────────────► 1 query, LEFT JOIN, ordered by key ───► rows = Σ posts (blog columns repeated)
 Include(Posts).Include(Contributors) ► 1 query, 2 sibling LEFT JOINs ───────► rows = Σ posts × contributors  (+ warning 20504)
   .AsSplitQuery() ───────────────────► 1 query per collection, same ORDER BY ► rows = blogs + posts + contributors
 Select(b => new { b.Name, Titles }) ─► 1 query with only those columns ─────► rows = Σ posts, nothing tracked
```

1. **Lazy loader: one query per navigation read.** With lazy loading, a blog's `Posts` are queried when the property is first read, so a loop over N blogs adds N queries to the first one: the N+1 problem ✅[^efficient]. Lazy loading needs either the `Microsoft.EntityFrameworkCore.Proxies` package and `virtual` navigations, or an `ILazyLoader` injected into the entity ✅[^lazy]. The lab used the second form (a private constructor taking `ILazyLoader`, no extra package) and logged 6 commands for 5 blogs, the last five identical except for `@p` ✅[^lab]:
   ```sql
   SELECT "p"."Id", "p"."BlogId", "p"."Title"
   FROM "Posts" AS "p"
   WHERE "p"."BlogId" = @p          -- Parameters=[@p='1'], then '2' … '5'
   ```
   Explicit loading in a loop (`await ctx.Entry(b).Collection(x => x.Posts).LoadAsync()` per blog) sent the same 6 commands ✅[^lab]: explicit loading also costs an extra round trip per call ✅[^efficient]. Microsoft recommends avoiding lazy loading because it makes N+1 easy to trigger, while eager and explicit loading show in the code where each round trip happens ✅[^efficient].
2. **Translator, `Include`: one query with joins.** EF Core loads related entities in a relational database by adding `JOIN`s to a single query ✅[^efficient]. Lab L3, `Include(b => b.Posts)`: one `LEFT JOIN`, `ORDER BY "b"."Id"`, 50 rows for 50 posts ✅[^lab]. Each row repeats the blog's columns, which matters only when the principal has a large column ✅[^split].
3. **Translator, sibling collections: the cross product.** Two collections at the same level make the database return every post paired with every contributor of the same blog ("cartesian explosion"); collections nested with `ThenInclude` do not ✅[^split]. Lab L4 returned 5 × 10 × 10 = 500 rows to build 105 entities ✅[^lab]. EF Core logs a warning when a query loads more than one collection, no splitting behaviour is configured globally, and the query has neither `AsSingleQuery` nor `AsSplitQuery` ✅[^split]; the lab logged `RelationalEventId.MultipleCollectionIncludeWarning[20504]`, whose text suggests `ConfigureWarnings(w => w.Throw(RelationalEventId.MultipleCollectionIncludeWarning))` to find the query ✅[^lab].
4. **Translator, `AsSplitQuery`: one query per collection.** Split queries send an extra SQL query for each included collection instead of a `JOIN` ✅[^split]; one-to-one navigations are still joined ✅[^split]. Lab L5: 3 commands, the second and third join the blogs again (`INNER JOIN`) and order by the blog key, 105 rows ✅[^lab]. `UseQuerySplittingBehavior(QuerySplittingBehavior.SplitQuery)` makes splitting the default and `AsSingleQuery()` opts one query out ✅[^split].
5. **Translator, ordering across split queries.** Before EF Core 10, a split query with `Skip`/`Take` needed a fully unique ordering, or each split query could see different rows ✅[^split]; EF Core 10 keeps the ordering the same across the split queries, adding the key inside the subquery too ✅[^whatsnew10]. Lab L7, `AsSplitQuery().Include(b => b.Posts).OrderBy(b => b.Name).Take(2)`: the first command `ORDER BY "b"."Name", "b"."Id"` with `LIMIT @p`; the second repeats that ordering and `LIMIT @p` in its subquery `"b0"` and orders its outer query `ORDER BY "b0"."Name", "b0"."Id"` ✅[^lab] (corrected on 2026-12-04 from the raw files: was "both commands `ORDER BY "b"."Name", "b"."Id"` with `LIMIT @p`").
6. **Translator, projections.** A `Select` that names the needed columns fetches only those ✅[^efficient]. Lab L6, `Select(b => new { b.Name, Titles = b.Posts.Select(p => p.Title).ToList() })`: one command reading `"b"."Name", "b"."Id", "p"."Title", "p"."Id"`, 50 rows, nothing tracked ✅[^lab].
7. **Change tracker: fix-up.** In a tracking query, EF Core connects newly loaded entities to entities already tracked and the other way round ✅[^explicit]. That is why a filtered `Include` in a tracking context can return entities its filter excludes (Edge cases) ✅[^eager].

The SQL above came from `LogTo` filtered to `RelationalEventId.CommandExecuted`; `LogTo` takes a delegate plus event IDs, categories, a minimum level or a custom filter, and filtering there is cheaper than in the delegate ✅[^logging]. Since EF Core 10, parameters are named after the variable or member (`@city` instead of `@__city_0`), with a number added only when needed to keep names unique ✅[^break10]; the lab's logs show `@p` ✅[^lab].

## Worked example
Lab L1 against L3 on the same database (5 blogs, 10 posts each), condensed from the output ✅[^lab]:
```console
== L1 lazy loading (ILazyLoader, no proxies package): loop over blogs, touch blog.Posts
    |       SELECT "b"."Id", "b"."Name"
    |       FROM "Blogs" AS "b"
    |       Executed DbCommand (_ms) [Parameters=[@p='1'], CommandType='Text', CommandTimeout='30']
    |       SELECT "p"."Id", "p"."BlogId", "p"."Title" FROM "Posts" AS "p" WHERE "p"."BlogId" = @p
    |       … the same command for @p='2', '3', '4', '5'
  posts seen = 50: commands executed = 6
== L3 eager loading: Blogs.Include(b => b.Posts)
    |       SELECT "b"."Id", "b"."Name", "p"."Id", "p"."BlogId", "p"."Title"
    |       FROM "Blogs" AS "b"
    |       LEFT JOIN "Posts" AS "p" ON "b"."Id" = "p"."BlogId"
    |       ORDER BY "b"."Id"
  blogs = 5, posts = 50: commands executed = 1
  rows returned by the SQL: 50
```
Reading it: the lazy version paid one round trip per blog (6 in total) and the eager one paid one; with 1,000 blogs the first would send 1,001 commands. Both filled the same 50 posts. The probe counts commands from the `CommandExecuted` log events and counts rows by re-running each logged statement. The Linux container printed the same SQL and counts ✅[^lab-linux].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Filtered `Include` (`Include(b => b.Posts.Where(p => p.Title.EndsWith(" 1")))`) in a context that already tracks all 10 posts of blog 1 | `blog.Posts.Count` = 10; the same query in a fresh context gave 1 ✅[^lab] | Navigation fix-up adds every tracked related entity; the docs suggest no-tracking or a new context ✅[^eager] |
| Filtered `Include` result read later | The navigation counts as loaded, so lazy or explicit loading will not fetch the missing items ✅[^eager] | — |
| Split query while another process writes | The queries may see different data ✅[^split] | Consistency holds within one query, not across several; a serializable or snapshot transaction helps at a cost ✅[^split] |
| Split query on a database without multiple active result sets | Earlier results are buffered in memory before the next query runs ✅[^split] | SQLite and SQL Server with MARS (Multiple Active Result Sets) can read several result sets at once, most databases cannot ✅[^split]; EF Core buffers a split query unless MARS is enabled on SQL Server ✅[^efficient] |
| Split query with reference navigations too | Every split query repeats the joins to the references ✅[^split] | — |
| Several collections are really needed | Pick per query: single query (one round trip, one consistent snapshot, duplicated rows) or split (more round trips, buffering) ✅[^split] | There is no strategy that fits every case ✅[^split] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Lazy loading | Navigations fill themselves | One round trip per navigation read (N+1) ✅[^efficient] ✅[^lab]; hidden in the code ✅[^efficient] |
| Explicit loading (`Entry(…).Collection(…).Load()`) | Load only when needed, visible in the code ✅[^efficient] | One round trip per call ✅[^lab] |
| `Include`, single query | One round trip; one consistent result ✅[^split] | Cross product with sibling collections ✅[^split] ✅[^lab]; principal columns repeated ✅[^split] |
| `Include` + `AsSplitQuery` | Rows ≈ sum of the collections ✅[^lab] | One round trip per collection, buffering, no cross-query consistency ✅[^split] |
| Projection (`Select`) | Only the named columns ✅[^efficient] ✅[^lab] | Anonymous results are not tracked, so they cannot be saved back ✅[^split] |

## Takeaways
- Log the SQL (`LogTo` filtered to `RelationalEventId.CommandExecuted`) in development and look at the number of commands per request. [rule-candidate]
- Do not enable lazy loading in server code; load with `Include` or a projection when you know what the page needs. [rule-candidate]
- Treat `MultipleCollectionIncludeWarning` as a decision point: choose `AsSplitQuery` or `AsSingleQuery` per query, or set the default. [rule-candidate]
- Use filtered `Include` in a fresh or no-tracking context, or expect extra tracked items in the navigation.

## Verification status
- Verified: 56 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [efprobe.cs](../../research/dotnet/efcore-lab/src/efprobe.cs) (scenario `loading`) and [its output](../../research/dotnet/efcore-lab/out/loading.txt) — Windows 11 x64 native (Smart App Control off), .NET SDK 10.0.401, runtime 10.0.12, EF Core 10.0.15, SQLite 3.53.3, run on 2026-12-03 (`research/dotnet/efcore-lab/README.md`). [^lab]
- [The Linux output](../../research/dotnet/efcore-lab/out/linux-loading.txt) — the same program in `mcr.microsoft.com/dotnet/sdk@sha256:046c6df62a10abcd536338aeefa0aba0faa63d028f35250e50ef62feb2a034db` (runtime 10.0.15, linux/amd64, no network), 2026-12-03. [^lab-linux]
- [Efficient Querying](https://learn.microsoft.com/en-us/ef/core/performance/efficient-querying) — Microsoft, living. Rank 1. Backs: JOINs for related data, N+1 with lazy loading and the advice to avoid it, projections, internal buffering of split queries. [^efficient]
- [Single vs. Split Queries](https://learn.microsoft.com/en-us/ef/core/querying/single-split-queries) — Microsoft, living. Rank 1. Backs: cartesian explosion, data duplication, split queries, the warning conditions, global configuration, unique ordering before EF 10, one-to-one joins, the drawbacks of split queries. [^split]
- [Eager Loading of Related Data](https://learn.microsoft.com/en-us/ef/core/querying/related-data/eager) — Microsoft, living. Rank 1. Backs: filtered `Include` with tracking, the navigation counted as loaded. [^eager]
- [Lazy Loading of Related Data](https://learn.microsoft.com/en-us/ef/core/querying/related-data/lazy) — Microsoft, living. Rank 1. Backs: proxies and `virtual` navigations, `ILazyLoader` without proxies, the N+1 warning. [^lazy]
- [Explicit Loading of Related Data](https://learn.microsoft.com/en-us/ef/core/querying/related-data/explicit) — Microsoft, living. Rank 1. Backs: `Entry(…).Collection(…).Load()`, fix-up of tracked entities. [^explicit]
- [What's New in EF Core 10](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/whatsnew) — Microsoft, living. Rank 1. Backs: consistent ordering for split queries. [^whatsnew10]
- [Breaking changes in EF Core 10 (EF10)](https://learn.microsoft.com/en-us/ef/core/what-is-new/ef-core-10.0/breaking-changes) — Microsoft, living. Rank 1. Backs: simplified SQL parameter names. [^break10]
- [Simple logging](https://learn.microsoft.com/en-us/ef/core/logging-events-diagnostics/simple-logging) — Microsoft, living. Rank 1. Backs: `LogTo`, its filters and their cost. [^logging]

## Related
- `ef-core/dbcontext-and-change-tracking.md` — identity resolution and the change tracker behind navigation fix-up.
- `dotnet/collections-and-linq/linq.md` — `IQueryable<T>` and why a query is translated rather than run in memory.
- `performance/` — round trips, tail latency and measuring a query under load.
