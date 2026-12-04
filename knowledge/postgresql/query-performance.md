---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 planner manual", "Lab: 18.3 and 19.0"]
last-updated: 2026-12-03
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-03 }
tags: [explain, buffers, index, planner, statistics, performance, hot]
---

# Finding and removing wasted work in a query

## Summary
**TL;DR:** Start from the query that makes users wait, get its plan with representative parameters, and find where the estimated row count differs from the actual one, or where the work done exceeds the result needed. Try one change, then compare again **both the result and the cost of reads and writes**. No index or memory size is best for every table. ✅[^ex][^stats][^mem]

**Use this when:** a query is slow for some tenants, slow after a data load, or slow only when it runs through the application.

**Depth:** telling lock waits apart from processing, understanding scans, joins and sorts, choosing an index family, and checking generic and custom plans and multi-column statistics with numbers.

## 1. Find out what it is waiting for

1. The **application** separates the time spent waiting for a connection, running the SQL, reading from the network and converting the result; it records the page size, the frequency and the 95th percentile (95% of requests take no longer than this) per group of parameters. This is a measurement design; the server's plan does not replace a measurement from the client. ✅[^ex]
2. The **operator** looks at `pg_stat_activity` (`state`, `wait_event_type`, `wait_event`) and `pg_blocking_pids(pid)`. A connection waiting on a lock does not get faster because you raise the sort memory. Do not export SQL that holds sensitive data into shared logs. ✅[^mon][^admin]
3. The **server** can group queries of the same structure with `pg_stat_statements`. It must be loaded through `shared_preload_libraries`, and the extension created in the database you read the view from; it needs query identifiers. `calls`, `total_exec_time`, `mean_exec_time`, `rows` and `shared_blks_read` help pick candidates; **an average does not give percentiles**, and the statistics are cumulative, not per trace. Do not reset shared counters just for a trial measurement. ✅[^pgss]

```sql
-- Does not show the statement text or parameter values.
SELECT pid, wait_event_type, wait_event, pg_blocking_pids(pid) AS blockers
FROM pg_stat_activity WHERE datname=current_database() AND state='active';
```

## 2. Read the plan from the bottom up

Picture an assembly line `scan → join → sort → limit`: how many parcels each station puts out matters more than the station's name. `EXPLAIN` estimates; `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` **executes** the query and adds the actual numbers; `TIMING OFF` drops the per-node timing but keeps the total time. `cost` is in the model's own units, not milliseconds. With `loops>1`, `actual rows` is the **average per loop**; multiply it by the number of loops to estimate the total output. A parent node's buffer counts include its children, so do not add them up the tree; `shared hit` is not a disk read, and a `shared read` may still be served from the operating-system cache. ✅[^ex][^sqlx][^mon]

| What you see at the node | What it means | Check next |
|---|---|---|
| `Seq Scan`, or `Bitmap Heap Scan` | A sequential read can be cheap when you need most of **the rows of a table**; a bitmap groups heap addresses by page and can combine indexes, but loses the index order. | The share of rows that match in the real table; do not turn `enable_seqscan` off as a fix. ✅[^ex][^bitmap] |
| A large `Rows Removed by Filter` | The data reached the node and was only then thrown away; tell `Filter` apart from `Index Cond`, which narrows the lookup. | Was it written as `date(col)=...` instead of a range on the original column? Do the filter and the order match the index? ✅[^ex][^expression] |
| `Nested Loop` with a very large inner `loops` | Repeats the inner input for each outer row; good when the outer side is small and the inner side is a lookup, bad when the real outer side is bigger than predicted. | Find the **first node** with a wrong estimate; do not replace every nested loop with a hash join. ✅[^ex] |
| `Hash Join` / `Merge Join` | Hash builds a hash table from the build side and probes it with the other side; merge walks two streams already sorted on the join key. | Hash `Batches>1`, sorts that spill out of memory, the cost of sorting against using an order that already exists. ✅[^ex] |
| `Sort Method: external merge`, `temp read/written` | Temporary files were used; that is not automatically a fault. `work_mem` defaults to 4 MB on PG18 and applies **per operation**, not per request; hashing also has `hash_mem_multiplier`. Many workers and connections multiply the pressure on RAM. | Shrink the input first, try `SET LOCAL work_mem` in a test transaction, and do not raise it for the whole cluster because of one report. ✅[^mem][^ex] |

`EXPLAIN ANALYZE` on an `UPDATE` still updates, waits for locks and fires triggers. `BEGIN ... ROLLBACK` can undo transactional data changes; it does **not** undo sequence numbers already handed out or actions outside the database. Even a `SELECT` can call a function with side effects. Use separate data and limit the statement time; `EXPLAIN` without `ANALYZE` is the first step while you cannot yet execute the query safely. ✅[^sqlx][^seq]

## 3. Choose an index by operator and row count

| Type or technique | Typical problem | Condition or price |
|---|---|---|
| B-tree; hash | B-tree for `=`, ranges and order; hash for equality. | When a B-tree already serves the order or range, an extra hash index needs a measured benefit. ✅[^types][^order] |
| Multi-column B-tree | `WHERE tenant_id=? ORDER BY created_at DESC,id DESC`. Start with the equality part, followed by the range or order to scan. | "Without the leftmost column it cannot be used" is not true. PG18 has *skip scan*: it can probe the index several times if the leading column has few distinct values and that is cheap. Mixed directions need checking column by column. ✅[^multi][^order] |
| GIN; GiST, SP-GiST | GIN works like the word → page index at the back of a book; it suits finding elements of `jsonb` or arrays with the matching operator class. GiST and SP-GiST are frameworks for lookups such as ranges and positions. | The operator must have a supporting class; they do not replace a B-tree for returning an arbitrary scalar order. Some GiST and SP-GiST classes support nearest-neighbour search through a distance operator. ✅[^types][^json] |
| BRIN (*block range index*) | Summarizes each group of pages; useful in a large table when time correlates with physical position. | Small, but it excludes whole groups and rows must be rechecked; randomly scattered times may exclude very few pages. ✅[^types] |
| Expression or partial index | `lower(email)` lets you compare on the normalized result; `WHERE state='open'` keeps only the rare group. | The expression is maintained at write time. The planner must prove, while planning, that the query's filter implies the partial index's condition. ✅[^expression][^partial] |
| `INCLUDE` and `Index Only Scan` | Included columns are data to return, not keys that narrow the search. With a suitable access method, if the index holds every column needed, the read can come from the index alone. | If a heap page is not yet marked **all-visible** (every tuple on it visible to every transaction), the heap must still be checked: look at `Heap Fetches`. Large columns make the index large; changing an indexed column can lose the chance of a HOT update. ✅[^cover][^hot] |

HOT (*heap-only tuple*) can avoid writing new index entries when the new row version fits on the same page and no column that an index refers to changes, with an exception in PG18 for summarizing indexes such as BRIN. So "add an index to read faster" is also a decision on the **write** path; measure bytes, write latency and how often the index is used, not just one `SELECT`. ✅[^hot]

## 4. Two experiments that tell causes apart

**The same query, with different information at planning time.** On 110,000 rows, `state='open'` on every 100th row. Partial index: `(tenant_id,id) WHERE state='open'`. The query takes two parameters and returns the first 12 ids for tenant 1. The lab forces `plan_cache_mode` separately for each case to check the mechanism; it does **not** follow that an ORM always ends up with one of the two. At the default `auto`, the first 5 executions use a plan built for the actual values (*custom*); after that the server uses a reusable plan that does not know the values (*generic*) if its estimated cost is not much higher than the average of the custom plans. ✅[^partial][^prep][^lab]

| Case actually run | Plan seen on both 18.3 and 19.0 | Reason |
|---|---|---|
| Forced custom, parameter `'open'` | `Index Only Scan using feed_open`, returns 12 | The planner knows the index's predicate holds. |
| Forced generic, still passing `'open'` | `Index Scan using feed_pkey`, returns 12, 1,188 rows removed | `$2` could also be `'closed'`; a plan used for both values cannot rely on an index that holds only `'open'`. |

At the default `auto`, this same statement switched to the generic `feed_pkey` plan at the 6th `EXECUTE` on both 18.3 and 19.0 (`pg_prepared_statements`: `custom_plans` 5, `generic_plans` 1). For tenant 2, that plan removed 101,188 rows (1,023 buffers) to return 12. When a query is slow only after a few runs through the application, compare `generic_plans`/`custom_plans` and the plan from the 6th execution on, **for the same prepared statement in the same session**: `pg_prepared_statements` lists only the prepared statements of the session that queries it. PostgreSQL 19 adds per-query counts of generic and custom plan use to `pg_stat_statements` (`generic_plan_calls`, `custom_plan_calls`; 18.3 does not have these two columns). ✅[^prep][^autoplan][^rel19]

**A better estimate does not mean a faster query.** Create 100,000 rows, `depot=g%100`, `region=depot/10` (integer division), so each depot has exactly 1,000 rows. Filter `region=2 AND depot=23`: the two conditions are not independent. After `CREATE STATISTICS locality_corr (dependencies,mcv) ON region,depot FROM locality; ANALYZE locality;`, the planner knows about the correlation. One run gave the results below; `ANALYZE` samples, so the estimates will differ when you run it again. Neither measurement had an index. ✅[^stats][^lab]

| Version | Estimate before → after | Actual | Scan type |
|---|---:|---:|---|
| 18.3 | 97 → 903 | 1,000 | sequential both times |
| 19.0 | 94 → 983 | 1,000 | sequential both times |

**When you confirm an optimization:** keep the data and the result the same; capture the plan for both common and rare keys, and for first and deep pages; record the version, the configuration, the cache state and the concurrent load. Measure several interleaved before and after rounds, with percentiles from the client side. Separate the time spent waiting for the pool or a lock from the execution time; do not change `effective_cache_size` expecting it to give the server more RAM (it is only an estimate for the planner). ✅[^ex][^cfg][^pgss]

## References
- [Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html) — PostgreSQL Global Development Group, living. Backs: nodes, loops, cost. [^ex]
- [EXPLAIN](https://www.postgresql.org/docs/18/sql-explain.html) — same author, living. Backs: buffers, timing and the effects of executing. [^sqlx]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — same author, living. Backs: wait events and cache. [^mon]
- [System Administration Functions](https://www.postgresql.org/docs/18/functions-admin.html) — same author, living. Backs: finding the blocking session. [^admin]
- [pg_stat_statements](https://www.postgresql.org/docs/18/pgstatstatements.html) — same author, living. Backs: how to enable it and read its counters. [^pgss]
- [Resource Consumption](https://www.postgresql.org/docs/18/runtime-config-resource.html) — same author, living. Backs: the sort and hash budget. [^mem]
- [Combining Multiple Indexes](https://www.postgresql.org/docs/18/indexes-bitmap-scans.html) — same author, living. Backs: bitmaps and order. [^bitmap]
- [Index Types](https://www.postgresql.org/docs/18/indexes-types.html) — same author, living. Backs: index families and operators. [^types]
- [Multicolumn Indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html) — same author, living. Backs: skip scan, leading columns. [^multi]
- [Indexes and ORDER BY](https://www.postgresql.org/docs/18/indexes-ordering.html) — same author, living. Backs: direction and order. [^order]
- [Indexes on Expressions](https://www.postgresql.org/docs/18/indexes-expressional.html) — same author, living. Backs: the expression is computed at write time. [^expression]
- [Partial Indexes](https://www.postgresql.org/docs/18/indexes-partial.html) — same author, living. Backs: proving the predicate. [^partial]
- [JSON Types](https://www.postgresql.org/docs/18/datatype-json.html) — same author, living. Backs: GIN and the JSONB operators. [^json]
- [Index-Only Scans and Covering Indexes](https://www.postgresql.org/docs/18/indexes-index-only-scans.html) — same author, living. Backs: the visibility map and INCLUDE. [^cover]
- [Heap-Only Tuples](https://www.postgresql.org/docs/18/storage-hot.html) — same author, living. Backs: the conditions for HOT. [^hot]
- [PREPARE](https://www.postgresql.org/docs/18/sql-prepare.html) — same author, living. Backs: generic and custom plans; a prepared statement lives only within its session and shows in `pg_prepared_statements`. [^prep]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — same author, 2026. Backs: `pg_stat_statements` adds counts of generic and custom plan use. [^rel19]
- [Statistics Used by the Planner](https://www.postgresql.org/docs/18/planner-stats.html) — same author, living. Backs: sampling, multi-column statistics. [^stats]
- [Query Planning](https://www.postgresql.org/docs/18/runtime-config-query.html) — same author, living. Backs: effective_cache_size. [^cfg]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — same author, living. Backs: effects that a rollback does not undo. [^seq]
- [Control SQL](../../research/postgresql/application-lab/planner-and-ddl.sql) — two plan modes, correlated data. [^lab]
- `plan_cache_mode = auto` run, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) and 19.0 (`postgres:19`), throwaway Docker clusters: built `feed`, `feed_page` and `VACUUM (ANALYZE)` as in `core.sql`, and `feed_open` as in the control SQL, `PREPARE upcoming` unchanged, `plan_cache_mode` not set; 5 runs of `EXECUTE upcoming(1,'open')` → `custom_plans` 5, `generic_plans` 0; the 6th → `Index Scan using feed_pkey`, `Filter: ((tenant_id = $1) AND (state = $2))`, `generic_plans` 1; `EXPLAIN (ANALYZE) EXECUTE upcoming(2,'open')` → `Rows Removed by Filter: 101188`, `Buffers: shared hit=1023`. After `CREATE EXTENSION pg_stat_statements`, the view's `pg_attribute` rows include `generic_plan_calls` and `custom_plan_calls` on 19.0, and not on 18.3. [^autoplan]

## Related
- [Plans for deep pagination](pagination.md)
- [Rerun the measurements](reproduce-lab.md)
