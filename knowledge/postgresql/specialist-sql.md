---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Range, recursion, full text, pruning, refresh: 18.3 and 19.0", "WITHOUT OVERLAPS keys: 18.7 and 17.12 (2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-04 }
tags: [range, gist, recursion, full-text-search, partitioning, materialized-view, function, trigger, fdw]
---

# When basic SQL is not enough: picking the right specialized structure

## Summary
**TL;DR:** A time range, a graph, a text document and a precomputed total are four different shapes of data. PostgreSQL has operators and structures for each shape; speed and correctness depend on the question you ask, not only on the size of the table. ✅[^range][^with][^text][^refresh]

**Use this when:** preventing double bookings, walking a hierarchy, searching words in a given language, managing data by month, or trading report freshness for read speed.

**Depth:** five cases with real inputs and run results (the booking case also with PostgreSQL 18's `WITHOUT OVERLAPS` key), and the boundaries of programming inside the database, extensions and foreign tables.

## 1. Do two bookings take the same room at the same time?

`tstzrange` is **one range value** that holds two time bounds. `[09:00,10:00)` includes 09:00 and excludes 10:00, so one person can leave exactly when the next one comes in. With a table that has `room NOT NULL` and `period tstzrange NOT NULL CHECK (NOT isempty(period))`, `UNIQUE(room,period)` forbids only **two identical ranges**, not a partial overlap. ✅[^range][^constraints]

```sql
CREATE EXTENSION btree_gist; -- provides a GiST operator class for text, so it can be used WITH =
-- In the table definition:
-- EXCLUDE USING gist (room WITH =, period WITH &&)
```

An *exclusion* constraint forbids two rows for which **both** comparisons are true; `&&` means "overlaps". Lab: room `blue` takes `[09:00,10:00)` and `[10:00,11:00)`; adding `[09:59,10:01)` is rejected with `23P01`. If the business needs finite bounds, or always the `[)` form, add a constraint on the bounds; `NOT isempty` alone does not forbid infinite ranges or other kinds of bounds. ✅[^range][^btree][^lab]

**PostgreSQL 18: declare the rule as a key instead.** `PRIMARY KEY (room, period WITHOUT OVERLAPS)` (or `UNIQUE (…)`) checks the last column for overlap instead of equality. The manual says such a key behaves like `EXCLUDE USING GIST (room WITH =, period WITH &&)` and is backed by a GiST index; the `WITHOUT OVERLAPS` column must be a range or multirange, empty ranges are not allowed, and a `text` or `integer` column in the key needs `btree_gist`, as with the hand-written constraint. ✅[^createtable][^rel18] Lab on 18.7 ✅[^lab1204]:

```sql
CREATE EXTENSION btree_gist;
CREATE TABLE booking (room text NOT NULL, period tstzrange NOT NULL,
  PRIMARY KEY (room, period WITHOUT OVERLAPS));
INSERT INTO booking VALUES ('blue', '[2026-12-04 09:00+00,2026-12-04 10:00+00)');  -- INSERT 0 1
INSERT INTO booking VALUES ('blue', '[2026-12-04 10:00+00,2026-12-04 11:00+00)');  -- INSERT 0 1: touching is not overlapping
INSERT INTO booking VALUES ('blue', '[2026-12-04 09:59+00,2026-12-04 10:01+00)');
-- ERROR:  23P01: conflicting key value violates exclusion constraint "booking_pkey"
-- DETAIL:  Key (room, period)=(blue, ["2026-12-04 09:59:00+00","2026-12-04 10:01:00+00")) conflicts with
--          existing key (room, period)=(blue, ["2026-12-04 09:00:00+00","2026-12-04 10:00:00+00")).
INSERT INTO booking VALUES ('blue', 'empty');
-- ERROR:  23514: empty WITHOUT OVERLAPS value found in column "period" in relation "booking"
```

| Case | Result on 18.7 |
|---|---|
| The same `CREATE TABLE` without `btree_gist` | `42704: data type text has no default operator class for access method "gist"` (the same error, naming `integer`, for an `integer` column) |
| What the key creates | `pg_constraint`: `contype p`, `conperiod t`; index `booking_pkey` uses GiST with `indisunique` and `indisexclusion` both true |
| The overlapping range in another room (`green`) | Accepted |
| `UNIQUE (room, period WITHOUT OVERLAPS)` on nullable columns | Two overlapping rows with a NULL `room` are both accepted, and so is a NULL `period`; only `'empty'` is rejected. Use `PRIMARY KEY` or declare the columns `NOT NULL` |
| The same statements on 17.12 | `42601: syntax error at or near "WITHOUT"`: the feature is new in 18 |

Compared with the hand-written `EXCLUDE`, the key rejects `'empty'` without a separate `CHECK (NOT isempty(period))`, and it reads as what it is: the identity of a booking. The `EXCLUDE` form is still the one that works before 18, and the one to use for a rule that is not a key (for example "no overlap unless one booking is cancelled", with a `WHERE` clause). ✅[^createtable][^constraints][^lab1204]

## 2. Which graph has a cycle?

The input is an edge table `src → dst`: `1→2, 2→3, 3→1`. The starting part gives `1`; each step replaces the current frontier with the rows that follow it. With only `UNION ALL`, cyclic data could produce rows forever. `CYCLE` marks a key seen again on the **current path**; it does not mean that each node appears at most once in the whole graph. ✅[^with]

```sql
WITH RECURSIVE edge(src,dst) AS (VALUES (1,2),(2,3),(3,1)),
walk(node) AS (
  VALUES (1)
  UNION ALL SELECT e.dst FROM walk w JOIN edge e ON e.src=w.node
) CYCLE node SET is_cycle USING path
SELECT node,is_cycle FROM walk ORDER BY cardinality(path);
```

The output is `(1,false),(2,false),(3,false),(1,true)`. The last row is marked and is not expanded any further. In a graph with many branches you may need a tie-breaker key in `ORDER BY`; the internal traversal order is not a contract for the order of the results. ✅[^with][^lab]

## 3. Search by word, by substring, or by spelling distance?

| Example | Tool | Properties |
|---|---|---|
| Document `running fast`, query `run` | `to_tsvector('english',body) @@ plainto_tsquery('english','run')` | A vector is a list of normalized words; the language configuration decides how words are split and reduced to their stem. The lab returns document 1, not `blue boat`. Do not carry conclusions from English over to Vietnamese; test with a corpus and the configuration of the right language. ✅[^text][^lab] |
| Filtering words across many documents | GIN on a `tsvector`, or on the matching expression | Having an index does not mean the matches are ranked; if you need an order, use a ranking function and a tie-breaker key. ✅[^text][^textidx] |
| A product code that contains a substring, a slightly misspelled name | `pg_trgm` (the trigram extension: groups of three characters) | Supports similarity and suitable `LIKE`/`ILIKE` queries through GIN/GiST; a pattern from which no useful trigrams can be extracted can be very expensive. Not a replacement for semantic search. ✅[^trgm] |

## 4. Skipping whole child tables is not the same as an index lookup inside one table

The fixture `reading(day,device,value)` is partitioned by monthly ranges. The row `('2026-01-31',7,11)` goes into January; `('2026-02-01',7,22)` goes into February, because the upper bound of `FOR VALUES FROM ... TO ...` is **exclusive**. `WHERE day=DATE '2026-02-01'` gets a plan that reads only `reading_feb`: the other partitions were excluded by the **partition bounds**, not by an index lookup. After that, the planner still has to choose how to scan inside February. ✅[^part][^lab]

| When it helps | Counter-example and cost |
|---|---|
| Time-based data, usually read by a range of days, where expired data must be removed in large batches. | Filtering only by `device`, with no condition on `day`, may have to read many partitions; too many partitions raise the cost of planning and management. Check `EXPLAIN` with real parameters; pruning can happen at planning time or at execution time. ✅[^part] |
| `PRIMARY KEY(day,device)` fits if each device has only one value per day. | A `UNIQUE` key or PK on a partitioned table must contain every partition-key column; for this constraint the partition key may not contain expressions or function calls. Do not conclude that `device` is unique across all months; if you need a global identifier, design the place that owns that key. ✅[^part] |

## 5. Read very often, accept a stale result

An ordinary view stores the query; a *materialized view* stores the result, like a snapshot. In the lab, the sum of device 7's two readings is `11+22=33`. Insert another `33`: the materialized view still returns **33**; after `REFRESH MATERIALIZED VIEW CONCURRENTLY device_sum` it returns **66**. This trades freshness for less computation at read time; it is not a cache that expires by itself. The `CONCURRENTLY` form needs a view that already holds data and a `UNIQUE` index on plain columns that covers every row; only one refresh at a time can run for the same view. ✅[^view][^mat][^refresh][^lab]

## Move logic into the server, or keep it in the application?

| Mechanism | Use when | What to check before you choose |
|---|---|---|
| SQL function / PL/pgSQL | Grouping repeated data operations close to the data; a trigger runs the same logic for every writer whenever the matching operation fires it. | Volatility is a promise to the planner: `VOLATILE` (the default); `STABLE`, stable within one statement for the same arguments; `IMMUTABLE`, which must give the same result for the same arguments. A promise that is too strong can make the server reuse a wrong result. Row-level triggers differ from statement-level triggers. An `ON DELETE` trigger does not fire on `TRUNCATE`; by default, triggers do not fire in a session with `session_replication_role = replica`, the mode the logical replication system sets while it applies changes. In this mode foreign-key checks are off too, because foreign keys are implemented as triggers; a trigger set to `ENABLE ALWAYS` still fires. ✅[^vol][^trigger][^truncate][^srr][^rerun] |
| Foreign data wrapper (`postgres_fdw`) | Accessing remote PostgreSQL tables as foreign tables. | One SQL statement may still travel over the network; look at the plan and at the conditions pushed down, and avoid pulling a large table back to filter it locally. A remote transaction commits or aborts with the local transaction, by default one server after another; `postgres_fdw` does not support preparing the remote transaction for two-phase commit. ✅[^fdw] So there is no "all or nothing" guarantee across servers: if an error happens between the commits, one side may have committed while the other has not. Review lab on 18.3/19.0: two databases behind two `postgres_fdw` servers, with a `DEFERRABLE INITIALLY DEFERRED` unique constraint making one remote `COMMIT TRANSACTION` fail; the client got an `ERROR` (`CONTEXT: remote SQL command: COMMIT TRANSACTION`), but the other server had already committed the new row. ✅[^rerun] |

## References
- [Range Types](https://www.postgresql.org/docs/18/rangetypes.html) — PostgreSQL Global Development Group, living. Backs: bounds and operators. [^range]
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — same author, living. Backs: exclusion. [^constraints]
- [CREATE TABLE](https://www.postgresql.org/docs/18/sql-createtable.html) — same author, living; read 2026-12-04. Backs: §1 `PRIMARY KEY`/`UNIQUE (…, column WITHOUT OVERLAPS)` behaves like `EXCLUDE USING GIST (… WITH =, … WITH &&)`, uses a GiST index, needs a range or multirange, rejects empty ranges, needs `btree_gist` for non-range columns; `EXCLUDE … WHERE (predicate)`. [^createtable]
- [Release 18](https://www.postgresql.org/docs/18/release-18.html) — same author, 2025 (released 2025-09-25); read 2026-12-04. Backs: §1 non-overlapping `PRIMARY KEY` and `UNIQUE` constraints are new in 18. [^rel18]
- [btree_gist](https://www.postgresql.org/docs/18/btree-gist.html) — same author, living. Backs: scalar operator classes in GiST. [^btree]
- [WITH Queries](https://www.postgresql.org/docs/18/queries-with.html) — same author, living. Backs: recursion and cycles. [^with]
- [Controlling Text Search](https://www.postgresql.org/docs/18/textsearch-controls.html) — same author, living. Backs: normalization and ranking. [^text]
- [Preferred Index Types for Text Search](https://www.postgresql.org/docs/18/textsearch-indexes.html) — same author, living. Backs: indexes for word search. [^textidx]
- [pg_trgm](https://www.postgresql.org/docs/18/pgtrgm.html) — same author, living. Backs: similarity. [^trgm]
- [Table Partitioning](https://www.postgresql.org/docs/18/ddl-partitioning.html) — same author, living. Backs: pruning and uniqueness. [^part]
- [CREATE VIEW](https://www.postgresql.org/docs/18/sql-createview.html) — same author, living. Backs: ordinary views. [^view]
- [CREATE MATERIALIZED VIEW](https://www.postgresql.org/docs/18/sql-creatematerializedview.html) — same author, living. Backs: stored results. [^mat]
- [REFRESH MATERIALIZED VIEW](https://www.postgresql.org/docs/18/sql-refreshmaterializedview.html) — same author, living. Backs: the conditions for a refresh. [^refresh]
- [Function Volatility Categories](https://www.postgresql.org/docs/18/xfunc-volatility.html) — same author, living. Backs: what a function promises. [^vol]
- [CREATE TRIGGER](https://www.postgresql.org/docs/18/sql-createtrigger.html) — same author, living. Backs: trigger scope. [^trigger]
- [TRUNCATE](https://www.postgresql.org/docs/18/sql-truncate.html) — same author, living. Backs: `TRUNCATE` does not fire `ON DELETE` triggers. [^truncate]
- [Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — same author, living. Backs: `session_replication_role = replica` turns off triggers and rules by default, foreign-key checks included; logical replication uses it while applying changes. [^srr]
- [postgres_fdw](https://www.postgresql.org/docs/18/postgres-fdw.html) — same author, living. Backs: remote queries and transaction management. [^fdw]
- [Specialist SQL lab](../../research/postgresql/application-lab/specialist.sql) — bookings, graph, search, partitions, refresh. [^lab]
- Trigger and `postgres_fdw` run, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) and 19.0 (`postgres:19`), throwaway Docker clusters, same results on both versions. (1) A 3-row table with an `AFTER DELETE FOR EACH ROW` trigger that writes to a log table; `DELETE` of 1 row → 1 log row; `TRUNCATE` of the 2 remaining rows → still 1; insert 1 row, `SET session_replication_role = replica`, `DELETE` that row → still 1; after `ALTER TABLE … ENABLE ALWAYS TRIGGER`, insert and then `DELETE` 1 more row in the same mode → 2. (2) Two databases `r1`, `r2` behind two `postgres_fdw` servers, each table with `UNIQUE … DEFERRABLE INITIALLY DEFERRED` and an existing row 100; one local transaction inserts a new row on one side and a duplicate row 100 on the other: `COMMIT` fails with `duplicate key value violates unique constraint` and `CONTEXT: remote SQL command: COMMIT TRANSACTION`, but the other side keeps the new row (on 18.3 when the duplicate side was `r2`, on 19.0 when it was `r1`; the commit order between the two servers is not fixed). [^rerun]
- Review-additions lab, 2026-12-04 — [`research/postgresql/review-additions-2026-12-04/`](../../research/postgresql/review-additions-2026-12-04/README.md): `f5-without-overlaps.sql` run by `run.sh` on `postgres:18` (18.7, `sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`) and `postgres:17` (17.12, `sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`), Docker Desktop 29.9.2 linux/amd64. Raw output `out/f5-pg18.txt`: lines 13 and 20 (`42704` for `text` and `integer` without `btree_gist`), 35 (`contype p`, `conperiod t`), 43 (GiST, `indisunique`, `indisexclusion`), 49–54 (touching range accepted; the `23P01` error and its `DETAIL`), 59–60 (other room accepted), 64 (`23514` for `empty`), 111–118 (NULL `room` and NULL `period` accepted under `UNIQUE`, `empty` rejected); `out/f5-pg17.txt` line 13 (`42601` on 17.12). [^lab1204]

## Related
- [Data model and SQL](data-model-and-sql.md)
- [Measuring and choosing indexes](query-performance.md)
