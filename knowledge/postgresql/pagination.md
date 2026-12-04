---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Lab: PostgreSQL 18.3 and 19.0"]
last-updated: 2026-12-03
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-03 }
tags: [pagination, keyset, offset, cursor, snapshot, btree]
---

# Pagination: jump to a position, or continue after a row

## Summary
**TL;DR:** `OFFSET` counts from the start of the result; key-based pagination (*keyset*) starts after the values of the last row returned. Both need a unique order. The continuation key fixes a **boundary**; it does not freeze the **data set**. ✅[^limit][^row][^iso]

**Use this when:** designing a load-more list, a back button, numbered pages, or a report export while the data keeps changing.

**Depth:** the ordering contract, indexes, queries in both directions, the contract with the client, concurrent changes and the number of rows actually read.

## Choose by what the reader needs

| Need | Approach that fits | Trade-off |
|---|---|---|
| Jump straight to page 7 of a short catalog | `ORDER BY ... LIMIT $1 OFFSET $2` | Simple; positions can shift between two reads, and the cost grows with the part skipped. ✅[^limit][^iso] |
| Keep scrolling through a long history | Keyset on a sort key that rarely changes, plus a unique tie-breaker column | Needs the boundary from the previous page. The key where page 7 starts is not known in advance. ✅[^row][^idx] |
| Export the data exactly as it was at one moment | A short enough `REPEATABLE READ READ ONLY` transaction, or a separate export | Holding the connection and the snapshot for a long time can hold back the cleanup of old row versions; an export costs storage. ✅[^iso][^vac] |
| Keep the read position on the server | `DECLARE ... CURSOR`, then `FETCH` in the same session | An SQL cursor is not an HTTP token. Without `WITH HOLD` it ends with the transaction; `WITH HOLD` survives a successful commit but still belongs to the session, and when the transaction that created it commits, PostgreSQL copies the rows the cursor represents into a temporary file or memory: expensive if all you want is to keep a position in a large set. ✅[^declare] |

## Design the order before the token

Example table `feed`: each row has `tenant_id` (the group allowed to see it), `created_at timestamptz NOT NULL` (the instant) and `id bigint PRIMARY KEY` (the tie-breaker when instants are equal). Think of a phone book sorted by *surname, then first name*: if you remember only the surname, you skip the other people with that surname. Here `id` is the second part of the bookmark. The default is `ASC NULLS LAST`; `DESC` defaults to `NULLS FIRST`. The physical order of the table, or the order of equal rows, is not a contract you can give the client. ✅[^sort][^limit][^idx]

```sql
CREATE INDEX feed_page ON feed (tenant_id, created_at DESC, id DESC);
-- First page: $1 is the tenant taken from the authenticated context; $2 is the page size + 1.
SELECT created_at, id FROM feed WHERE tenant_id = $1
ORDER BY created_at DESC, id DESC LIMIT $2;

-- Next page: $2 and $3 are the pair of the last row RETURNED, $4 is the size + 1.
SELECT created_at, id FROM feed
WHERE tenant_id = $1 AND (created_at,id) < ($2::timestamptz,$3::bigint)
ORDER BY created_at DESC, id DESC LIMIT $4;
```

Three parts take part: the **client** keeps the token; the **service** checks the token, the permissions and the parameters, then picks one fixed SQL template; **PostgreSQL** compares the key tuple from left to right and returns the rows in order. Diagram: `client → token → service → parameterized SELECT → PostgreSQL → rows → service → page + token`. The `<` sign means *after* because both columns are **descending**. Read `n+1` rows and return at most `n`; the extra row only answers "there is more, as of this read". If you use the extra row as the token, the next page skips that very row. ✅[^row][^limit]

**Going back:** use the pair of the **first** row of the current page. Filter with `>`, then take the rows nearest the boundary in ascending order. This example takes exactly `n` rows to display (if you read one extra row to probe, drop the farthest row *before* reversing the order):

```sql
SELECT created_at,id FROM (
  SELECT created_at,id FROM feed
  WHERE tenant_id=$1 AND (created_at,id)>($2::timestamptz,$3::bigint)
  ORDER BY created_at ASC,id ASC LIMIT $4
) AS prev ORDER BY created_at DESC,id DESC;
```

**Recommendation for the service interface:** the token can carry `{"v":1,"sort":"new","at":"2026-01-01T01:23:20.000000Z","id":"50001","filter":"open"}`. Keep all the fractional seconds, and use a decimal string for the `bigint` if the client cannot hold the number exactly; do not pass the time through a date type that keeps only milliseconds. When decoding, check the version, the type, the sort direction, the filter and the user's scope; apply the permissions again in `WHERE` and cap the page size; sign the token if you want to detect tampering. Base64 is only an encoding, not access control. There is no need to look the anchor row up again: the values in the token still compare correctly after the anchor row is deleted. This is an application design built on the precision of the time type and on row comparison. ✅[^time][^row]

## One pagination run with a writer cutting in

Below, `k` is an integer that stands in for the instant, to keep it easy to read. Input `(id,k)`: `(105,12),(104,12),(103,11),(102,10),(101,10)`. Two rows per page, `ORDER BY k DESC,id DESC`; two real sessions at `READ COMMITTED`. ✅[^lab][^iso]

| Step | Who does what | Result |
|---|---|---|
| 1 | A reads the first page | `[105,104]`, anchor `(12,104)` |
| 2 | B inserts `(106,13)` and commits | New order `[106,105,104,103,102,101]` |
| 3 | A reads page 2 with `OFFSET 2` | `[104,103]`: 104 repeats because the positions shifted by one |
| 4 | A reads page 2 with `(k,id)<(12,104)` | `[103,102]`; going back from `(11,103)` returns `[105,104]` |
| 5 | B changes the `k` of 102 to 14; A retries from the anchor of step 1 | `[103,101]`: row 102 jumped across the boundary. Keyset does not fix every change |

In a separate snapshot test, A read 6 rows; B inserted and committed one row. A, at `REPEATABLE READ READ ONLY`, still counted 6; a new transaction counted 7. A token sent again after the connection has gone back to the pool cannot rebuild that snapshot by itself. ✅[^lab][^iso]

## Boundaries that make a query right on the first page but wrong on later ones

| Boundary | How to handle it, and why |
|---|---|
| Every row has the same `created_at` | Using only `< last_time` drops every row with that instant; use the pair with `<`, not `<=`, which repeats the anchor row. ✅[^row] |
| `ORDER BY score DESC, id ASC` | After `(s,i)` comes `score < s OR (score=s AND id > i)`, for keys that are not null. `< (s,i)` on the whole pair goes the wrong way among equal scores. With the B-tree `(tenant_id, score DESC, id ASC)`, add the redundant condition `score <= s`: with only the `OR` expression, 18.3/19.0 use it as a `Filter` and scan from the start of the tenant (a test on 100,000 rows, anchor `(7,2)` sitting before every row with score 7: 84,000 rows removed before the page, as with `OFFSET`); with `score <= s` it becomes an `Index Cond` (same anchor `(7,2)`: 4 buffers, same result). The part `score = s AND id > i` is still a `Filter`: an anchor deep inside a group of equal scores still rereads the start of that group (anchor `(7,50007)`, a group of 2,000 rows: 1,001 rows removed). If groups of equal scores are large, read `score = s AND id > i` on its own (all three columns are `Index Cond`) before reading on with `score < s`. ✅[^row][^idx][^multi][^mixplan] |
| `ORDER BY score DESC NULLS LAST, id DESC`, and the score may be empty | Anchor with a score: `score IS NULL OR score < s OR (score=s AND id<i)`. Anchor with a null score: `score IS NULL AND id<i`. A row comparison that stops at a null pair can give `UNKNOWN`, which `WHERE` drops. This `OR` expression with `IS NULL` is also only a `Filter` (test: 77,000 rows removed); to use the index `(tenant_id, score DESC NULLS LAST, id DESC)`, split it into two queries: the part with scores gets `score <= s`, and if the page is not full yet, read on into the `score IS NULL` group (on 18.3 and 19.0 both are `Index Cond`). Declaring `NOT NULL`, where the business rules allow it, is simpler. ✅[^row][^sort][^multi][^mixplan] |
| One parent row, many child rows | Paginate the **parent ids first**, then load the children and restore the parents' order; a `LIMIT` after the join limits joined rows, not parents. ✅[^join] |
| You want an exact total row count | An exact `count(*)` has to work over the whole visible set; `count(*) OVER()` over the whole set can lose the benefit of stopping early. A separate count at `READ COMMITTED` can see a different snapshot; consider returning only `has_more`. ✅[^agg][^iso] |
| You want to use `max(id)` instead of a snapshot | Lab: A took 1 but had not committed; B took 2, committed, then read `id<=2` and saw only `[2]`. After A committed, with the same bound 2, the read saw `[1,2]`. An upper bound keeps out new ids above it; it does not freeze the rows below it. ✅[^seq][^iso][^edges] |

The lab also ran two `score` cases: from anchor `(7,2)`, with scores descending and ids ascending, the next page holds ids `[3,4]`; with scores descending `NULLS LAST` and ids descending, going from `(5,4)` into the null group returns `[6,5]`, and from `(NULL,6)` only `[5]` is left. All three queries still filter by tenant before taking the page. ✅[^edges]

## Checking the cost

On 110,000 rows, 100,000 of them in tenant 1, after `VACUUM (ANALYZE)`, with every 10 ids sharing one instant, both queries return `50000 … 49981`. The node **below** `Limit` emits `50,020` rows with `OFFSET 50000` (50,000 skipped + 20 returned), against `20` once the anchor `50001` is known. Both use the same `Index Only Scan`, one loop, and read no extra tuples from the heap in this measurement. This is the work of the executor node, not a promise about response time or disk reads. If every request has to find the anchor with that same `OFFSET 50000`, the cost has only moved to another query. ✅[^lab][^limit][^idx]

## References
- [LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html) — PostgreSQL Global Development Group, living. Backs: cost, unique order. [^limit]
- [Sorting Rows (ORDER BY)](https://www.postgresql.org/docs/18/queries-order.html) — same author, living. Backs: direction and nulls. [^sort]
- [Row and Array Comparisons](https://www.postgresql.org/docs/18/functions-comparisons.html) — same author, living. Backs: boundary conditions. [^row]
- [Indexes and ORDER BY](https://www.postgresql.org/docs/18/indexes-ordering.html) — same author, living. Backs: B-tree, scan direction. [^idx]
- [Multicolumn Indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html) — same author, living. Backs: equality on the leading column and an inequality on the next column bound the part of the index that is scanned. [^multi]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — same author, living. Backs: snapshots. [^iso]
- [Routine Vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) — same author, living. Backs: long transactions and cleanup. [^vac]
- [DECLARE](https://www.postgresql.org/docs/18/sql-declare.html) — same author, living. Backs: the lifetime of a server-side cursor. [^declare]
- [Date/Time Types](https://www.postgresql.org/docs/18/datatype-datetime.html) — same author, living. Backs: time precision. [^time]
- [Table Expressions](https://www.postgresql.org/docs/18/queries-table-expressions.html) — same author, living. Backs: row counts after a join. [^join]
- [Aggregate Functions](https://www.postgresql.org/docs/18/functions-aggregate.html) — same author, living. Backs: the cost of counting. [^agg]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — same author, living. Backs: handing out numbers, and rollback. [^seq]
- [Lab SQL and generated data](../../research/postgresql/application-lab/core.sql) — boundaries, snapshots, two plans on 18.3 and 19.0. [^lab]
- [Edge cases of the continuation key](../../research/postgresql/application-lab/boundary-contracts.sql) — mixed keys, nulls and ids that commit late. [^edges]
- Mixed-direction keyset plan run, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) and 19.0 (`postgres:19`), throwaway Docker clusters. A table of 100,000 rows in tenant 1, `score = g % 50`, index `(tenant_id, score DESC, id ASC)`, `VACUUM ANALYZE`, `EXPLAIN (ANALYZE, TIMING OFF)` for 20 rows after the anchor `(7,2)`: only the `OR` expression → `Index Cond: (tenant_id = 1)`, `Filter: ((score < 7) OR ((score = 7) AND (id > 2)))`, `Rows Removed by Filter: 84000`, 325 buffers; with `score <= 7` added → `Index Cond: ((tenant_id = 1) AND (score <= 7))`, 4 buffers, the same 20 ids. Anchor `(7,50007)` in the middle of the score-7 group (2,000 rows): with `score <= 7`, still `Rows Removed by Filter: 1001`; the query `score = 7 AND id > 50007` → `Index Cond: ((tenant_id = 1) AND (score = 7) AND (id > 50007))`, no row filtered (rechecked the same day on 18.3 and 19.0). Variant with a null `score` on every id divisible by 10, index `(tenant_id, score DESC NULLS LAST, id DESC)`, anchor `(7,50000)`: the `OR` expression with `score IS NULL` → `Rows Removed by Filter: 77000` (both versions); on 18.3 and 19.0 the query `score <= 7 AND (score < 7 OR (score = 7 AND id < 50000))` has `Index Cond ... (score <= 7)`, and the query `score IS NULL AND id < 50000` has `Index Cond ... (score IS NULL) AND (id < 50000)`. [^mixplan]

## Related
- [Reading plans and choosing indexes](query-performance.md)
- [Rerun the measurements](reproduce-lab.md)
