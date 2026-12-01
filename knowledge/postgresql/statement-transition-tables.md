---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18; ordinary table, AFTER UPDATE FOR EACH STATEMENT", "Lab: 18.7, Linux arm64"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into: []
tags: [server-programming, trigger, transition-table, plpgsql, savepoint]
---

# Summarising one UPDATE statement with transition tables

## Summary
**TL;DR:** A statement-level trigger can receive two row sets from one `UPDATE`: the old images and the new images. On the ordinary table in this example, updating two rows produced one summary row, and an `UPDATE` that matched no rows still fired the trigger. The summary and the source change roll back together. ✅[^create][^trigger][^lab]

**Use this when:** recording per-statement change totals for every application that writes SQL, or telling "rows matched" apart from "values actually changed".

**Depth:** who builds the row sets, row-level vs statement-level, the empty and unchanged cases, rollback to a savepoint, and the cost and limits of server-side logic.

## 1. One report for the whole batch

Think of a stock-take sheet with a **before** and an **after** column for the whole batch, not one call per item. For an ordinary table `transfer(id, units)`, write to `change_batch(rows_touched, net_units)`: how many rows the statement updated, and total new units minus total old units. This example also wants a record for an `UPDATE` that matched nothing. ✅[^create][^lab]

```sql
CREATE TRIGGER measure_batch AFTER UPDATE ON transfer
REFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows
FOR EACH STATEMENT EXECUTE FUNCTION pg_temp.summarize_update();
```

1. The client sends **one** `UPDATE`. PostgreSQL finds and updates the matching rows.
2. PostgreSQL exposes `before_rows` and `after_rows` to the `AFTER` trigger that declared them. They exist for this firing only; they are not history tables. The single-row `OLD`/`NEW` records are not the data source of a statement-level trigger. ✅[^create][^pl]
3. The function runs one `INSERT … SELECT`: `count(*)` over the new rows, and the new sum minus the old sum. `sum` over an empty set is `NULL`, so each side uses `coalesce(…, 0)`. No pairing of old and new rows by physical order is needed. ✅[^agg][^lab]
4. The client commits or rolls back. `AFTER` means after the operation, **not** after commit: the `change_batch` row rolls back with the source change. An HTTP call made from the trigger would not roll back. ✅[^trigger][^tx]

## 2. Results on PostgreSQL 18.7

Input `(1,10), (2,20)`. The statements below run in order inside **one** transaction; the fixture uses temporary tables and a function in the session's temporary schema. ✅[^lab]

| Statement | `(rows_touched, net_units)` | Why |
|---|---|---|
| `UPDATE transfer SET units = units + 3` | `(2, 6)` | Old 10, 20; new 13, 23 |
| `UPDATE … SET units = units WHERE id = 99` | `(0, 0)` | No rows; the statement-level trigger still fires |
| `UPDATE … SET units = units WHERE id = 1` | `(1, 0)` | One row matched, value unchanged: "one update" is not "one unit more" |
| Savepoint, set id 1 to 100, roll back to the savepoint | No fourth summary; `units = 13` | Both effects came after the same savepoint |

If the rule is local to a row, such as `units >= 0`, a `CHECK` constraint says it more directly than a trigger. To compare item by item, join the two sets on a stable business key; if that key can change too, use another identifier or a row-level trigger with `OLD`/`NEW`. For a durable notification, store the **intent** in the same transaction and let a worker send it after commit. ✅[^create][^pl][^tx]

## 3. When not to use this pattern

| Condition | Consequence |
|---|---|
| Very large batches | Transition data and the aggregation cost something: the transition relations hold every row image the statement changed ✅[^create], and an `AFTER` trigger's event is kept until the end of the statement ✅[^trigger] (the manual's note that `BEFORE` is cheaper is about row-level triggers; transition tables need `AFTER` ✅[^create]). Compare the same batch size and transaction with and without the trigger; a two-row example says nothing about throughput. |
| Work must happen before the write, or the table is a foreign table | This pattern is `AFTER` on an ordinary table, not a constraint trigger. For `UPDATE`, a trigger with transition relations cannot use a column list (`UPDATE OF col`). Read the exact conditions in `CREATE TRIGGER` before changing the object type. ✅[^create] |
| Foreign-key cascades, several events, or partitioned tables | Do not generalise "one statement = one batch" from this ordinary table; referential actions can split changes into several transition sets. A trigger with transition tables can name only one event: `AFTER INSERT OR UPDATE ... REFERENCING NEW TABLE` fails with "transition tables cannot be specified for triggers with more than one event". One `INSERT ... ON CONFLICT DO UPDATE` fires the `INSERT` and the `UPDATE` trigger separately, each seeing only its own rows. ✅[^create][^rerun] |
| Marking the function `IMMUTABLE` to "speed it up" | Volatility is a promise to the planner, not a priority. A function with side effects must be `VOLATILE` (the default); `STABLE` is not a name for "rarely changes". ✅[^vol] |

## 4. Re-run

From the repository root, with a local Docker engine. The command starts a fresh cluster that listens only on a Unix socket inside the container and takes no real database address. The two `PASS` lines print only after their data checks pass; the SQL opens a transaction and ends with `ROLLBACK`. `ON_ERROR_STOP` makes any SQL error a non-zero exit. ✅[^psql][^lab]

```sh
docker run --rm -i --network none -u postgres \
  postgres:18@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328 \
  sh -ec 'initdb -D /tmp/labdata -A trust --no-locale >/dev/null
    pg_ctl -D /tmp/labdata -l /tmp/lab.log -o "-k /tmp -c listen_addresses=" -w start >/dev/null
    psql -X -v ON_ERROR_STOP=1 -h /tmp -d postgres
    pg_ctl -D /tmp/labdata -m fast -w stop >/dev/null' < research/postgresql/statement-transition.sql
```

## References
- [CREATE TRIGGER](https://www.postgresql.org/docs/18/sql-createtrigger.html) — PostgreSQL Global Development Group, living. Backs: `REFERENCING` (only on `AFTER` triggers; transition relations hold every row the statement changed), restrictions, multiple transition sets. [^create]
- [Overview of Trigger Behavior](https://www.postgresql.org/docs/18/trigger-definition.html) — same publisher, living. Backs: timing, statement-level firing with zero rows, `AFTER` information kept until the end of the statement (said in the row-level trigger paragraph). [^trigger]
- [Trigger Functions](https://www.postgresql.org/docs/18/plpgsql-trigger.html) — same publisher, living. Backs: `RETURNS trigger`, `OLD`/`NEW`. [^pl]
- [Aggregate Functions](https://www.postgresql.org/docs/18/functions-aggregate.html) — same publisher, living. Backs: `sum` of no rows is null. [^agg]
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — same publisher, living. Backs: atomicity, savepoints. [^tx]
- [Function Volatility Categories](https://www.postgresql.org/docs/18/xfunc-volatility.html) — same publisher, living. Backs: side effects and planner promises. [^vol]
- [psql](https://www.postgresql.org/docs/18/app-psql.html) — same publisher, living. Backs: running a script, stopping on error. [^psql]
- [statement-transition.sql](../../research/postgresql/statement-transition.sql) — DDL, fixture and checks run on 18.7. [^lab]
- Review re-run, 2026-12-01, PostgreSQL 18.7 (`postgres:18`, the digest pinned in §4): the §4 command printed both `PASS` lines and exited 0. On a table `tt(id int PRIMARY KEY, units int)`, `CREATE TRIGGER t1 AFTER INSERT OR UPDATE ON tt REFERENCING NEW TABLE AS nt FOR EACH STATEMENT ...` failed with "transition tables cannot be specified for triggers with more than one event". With one `AFTER INSERT` and one `AFTER UPDATE` statement trigger, each with `REFERENCING NEW TABLE`, `INSERT INTO tt VALUES (1,5),(2,5),(3,5) ON CONFLICT (id) DO UPDATE SET units = excluded.units` against an existing row 1 fired the `UPDATE` trigger with 1 row and the `INSERT` trigger with 2. [^rerun]

## Related
- [Specialist SQL structures](specialist-sql.md)
- [Coordinating work after commit](queues-and-events.md)
