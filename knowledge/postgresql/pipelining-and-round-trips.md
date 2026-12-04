---
schema: knowledge-doc/v1
type: concept
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.7 server (postgres:18 image), libpq 19.0, psycopg 3.2.6, measured 2026-12-04", "PostgreSQL 18 documentation: libpq 32.5 and protocol 54.2 (read 2026-12-04)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [postgresql/pipelining-deep-dive.md]
tags: [postgresql, libpq, pipeline-mode, extended-query-protocol, sync, implicit-transaction, psycopg, round-trips]
ranked-sources: true
---

# PostgreSQL pipeline mode: round trips, sync points and error semantics

## Summary
**TL;DR:** Pipeline mode sends many statements before reading any result, so a batch pays one network round trip instead of one per statement ✅[^libpq]. The price is a coarser unit of failure: an error makes the server skip everything up to the next Sync message, a Sync rolls back the whole implicit transaction before it, and a failed `BEGIN` block stays open and aborted after the Sync ✅[^proto] ✅[^lab]. Put a sync point where you want an independent commit, and treat a `COMMIT` as done only when its result arrives ✅[^libpq].
**Use this when:** a latency-bound service sends many small statements per request, or you use psycopg `conn.pipeline()`, `executemany`, libpq pipeline functions or a driver's batch API and need to know what committed after an error.
**Not this doc:** every measured case with its full result list → `postgresql/pipelining-deep-dive.md`; transaction boundaries and the aborted state outside pipelines → `postgresql/transactions-and-isolation-deep-dive.md`; batch writes in SQL (multi-row `VALUES`, `unnest`) → `postgresql/data-model-and-sql.md`.

## Problem
- A request handler that sends many small `INSERT`s to a distant server waits one network round trip per statement; pipelining helps most when that latency is high ✅[^libpq].
- After turning on pipelining in autocommit mode, one duplicate key in a batch leaves no rows at all, although the earlier statements had already returned success ✅[^lab].
- After one failed explicit transaction in a pipeline, the next segment's first statement failed with `current transaction is aborted` and the rest of that segment was skipped ✅[^lab]. Corrected on 2026-12-04: this read "every later statement on the connection fails"; the lab measured only the next segment.
- `CREATE DATABASE` works in `psql` but fails in the pipelined migration runner with `cannot run inside a transaction block` ✅[^lab].

## Mental model
**Analogy:** a waiter's order pad. Without pipelining the waiter carries one dish order to the kitchen and waits for the plate before taking the next. With pipelining the waiter hands over a ticket with many dishes. A **Sync** is the line drawn under a group: the kitchen serves or bins the group as a whole. If one dish burns, every dish after it up to the line is binned unseen, and the dishes before it in that group are thrown away too. A group the customer opened explicitly (`BEGIN`) is not closed by the line: it waits, spoiled, until someone says `ROLLBACK` (a `COMMIT` is taken as `ROLLBACK` too; Trade-offs).

**Artifact** (lab, PostgreSQL 18.7 ✅[^lab]): one pipeline, every message sent before any result was read; each result line is what libpq returned for the message above it.
```text
INSERT 1   INSERT 2   INSERT 1          INSERT 3          SYNC            INSERT 4     SYNC
OK         OK         FATAL_ERROR       PIPELINE_ABORTED  PIPELINE_SYNC   OK           PIPELINE_SYNC
                      (duplicate key)   (skipped)         (rollback)                   (commit)
rows in t afterwards: [4]
```

## How it works
Three actors:
- **Application** — its job: choose the statements and the sync points, via the driver API (`conn.pipeline()`, `Pipeline.sync()`, `executemany`).
- **libpq** — its job: queue protocol messages and return one result per command, via the socket and `PQgetResult` ✅[^libpq].
- **Server backend** — its job: run commands and open or close transactions, via the extended query protocol ✅[^proto].

```
app ──► libpq: Parse/Bind/Execute × N, Sync ══ one write ══► backend: run 1..N in one implicit transaction
                                                                     Sync → COMMIT (no error) or ROLLBACK (error)
app ◄── libpq: N results + PIPELINE_SYNC    ◄══ one read ═══ backend: results, ReadyForQuery
```

1. **libpq → server (network):** the extended query protocol sends Parse, Bind and Execute for each statement, and the client ends each series with Sync ✅[^proto]. In pipeline mode the client sends several series without waiting, so many statements share one round trip ✅[^libpq].
2. **Server:** with no explicit `BEGIN`, the commands before a Sync form one implicit transaction; the Sync commits it if they succeeded and rolls it back if one failed ✅[^proto].
3. **Server, on an error:** it reports the error, then discards commands until the next Sync ✅[^proto]; libpq reports each skipped command as `PGRES_PIPELINE_ABORTED` ✅[^libpq] ✅[^lab].
4. **Server, explicit blocks:** a Sync does not close a block opened with `BEGIN` ✅[^proto]. Explicit transactions committed before an error stay committed; the one in progress is aborted and later operations are skipped ✅[^libpq] ✅[^lab]. If the failed block ends before a Sync, the next segment's first statement is refused with `current transaction is aborted` ✅[^lab].
5. **Application:** completion is known when the number of sync results equals the number of Syncs sent; counting command results is unreliable because skipped commands return none ✅[^proto]. A commit is confirmed only by its result ✅[^libpq].
6. **psycopg:** it sends a Sync on `Pipeline.sync()`, `commit()`, `rollback()` and block exit; fetch methods only flush ✅[^psycopg]. Autocommit still means one implicit transaction per sync point ✅[^psycopg] ✅[^lab].

## Worked example
Table `t (id int PRIMARY KEY)`, emptied before each run; "dup" inserts an id that already exists; PostgreSQL 18.7, psycopg 3.2.6 on libpq 19.0 ✅[^lab].

| Run | One pipeline | Rows committed |
|---|---|---|
| One Sync for the batch | 1, 2, dup, 3, Sync, 4, Sync | `[4]`: 1 and 2 rolled back, 3 skipped, the next segment fine |
| Sync after each statement | 1, Sync, 2, Sync, dup, Sync, 3, Sync | `[1, 2, 3]` |
| One explicit transaction | BEGIN, 1, 2, dup, 3, COMMIT, Sync, 5, Sync | `[]`: insert 5 refused, the block still aborted |
| Two explicit transactions, one Sync | BEGIN, 1, 2, COMMIT, BEGIN, 3, dup, 4, COMMIT, Sync | `[1, 2]` |
| psycopg `with conn.pipeline()`, autocommit, 1, dup, 2 | no exception until block exit, then `UniqueViolation` | `[]` |
| The same with `p.sync()` after each | `UniqueViolation` on the second; the third succeeds | `[1, 2]` |
| `executemany` of 1, 2, dup, 3, autocommit | `UniqueViolation` | `[]` |
| BEGIN, 7, COMMIT, Sync; connection closed before reading | no result seen | `[7]` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `CREATE DATABASE` second in a segment | Fails with `cannot run inside a transaction block` and rolls back the earlier insert ✅[^lab] | Such commands must be the first after a Sync ✅[^proto] |
| A failed `BEGIN` block, then a Sync | The connection stays in the aborted block ✅[^lab] | Sync does not close a `BEGIN` block ✅[^proto] |
| Insert, `BEGIN`, insert, `COMMIT`, failing insert, one Sync | Both earlier inserts kept, only the last rolled back ✅[^lab] | The explicit `COMMIT` ended the transaction before the failure ✅[^lab] |
| Client disconnects after sending `COMMIT` | The row was committed with no result read ✅[^lab] | Only a received result tells the client; the server may already have committed ✅[^libpq] |
| `COPY` or a string with two statements | Not allowed in pipeline mode ✅[^libpq] | Pipeline mode uses the extended protocol only ✅[^libpq] |
| libpq in blocking mode with a large pipeline | Client and server can deadlock ✅[^libpq] | Both sides' buffers fill; libpq advises non-blocking mode ✅[^libpq] |
| psycopg error line | Raised later than the failing call, at a sync or block exit ✅[^psycopg] ✅[^lab] | Results arrive in batches ✅[^psycopg] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| One Sync per batch | Fewest messages; the batch is all-or-nothing ✅[^proto] | One bad row discards the batch ✅[^lab] |
| A Sync per statement or per unit of work | Each unit commits on its own ✅[^proto] ✅[^lab] | More `ReadyForQuery` messages to track ✅[^proto]; and one commit per Sync: on one laptop without network latency, 10,000 inserts took a median 8.136 s with a Sync after each against 0.166 s with one Sync, and 0.486 s with a Sync after each inside one `BEGIN … COMMIT` ✅[^rerun] |
| Explicit `BEGIN … COMMIT` blocks in the pipeline | Clear transaction scope ✅[^libpq] | A failed block stays aborted after its Sync, and the next segment is refused ✅[^lab]; a `ROLLBACK` restores the session, as the protocol page states for a failed block left by a simple Query message ✅[^proto]. Measured in a pipeline: a `ROLLBACK` sent first after the Sync, then an insert, succeeded ✅[^rerun]; a `COMMIT` sent first also ended the block, answered with the tag `ROLLBACK` ✅[^rerun]. Corrected on 2026-12-04: this read "A failed block must be rolled back before the connection is usable", marked as lab-verified; the lab never sent `ROLLBACK`. Updated on 2026-12-04 from the T-200 re-run, case Q5: the cell then ended "(not measured in a pipeline)" |
| A single set-based statement instead of a pipeline | One statement, server-side ✅[^libpq] | Needs the work to fit one statement ✅[^libpq] |
| Pipelining at all | Fewer round trips when latency is high ✅[^libpq] | More memory on client and server ✅[^libpq] |

## Takeaways
- Place a Sync at every boundary where work must commit independently; with psycopg, call `Pipeline.sync()` or `commit()` there. [rule-candidate]
- After an error inside an explicit block in a pipeline, send `ROLLBACK` before reusing the connection.
- Treat a `COMMIT` as unconfirmed until its result arrives; make retries idempotent. [rule-candidate]
- Send `CREATE DATABASE` and other commands that cannot run in a transaction block as the first command after a Sync, or outside the pipeline.
- Expect psycopg to raise a pipeline error at a sync point or block exit, not on the failing `execute`.

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/postgresql/pipelining-2026-12-04/` ([README](../../research/postgresql/pipelining-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7), psycopg 3.2.6, libpq 19.0; `pipeline_lab.py`, `run.sh`; outputs `out-pipeline.txt`, `out-env.txt`. [^lab]
- `research/postgresql/pipelining-2026-12-04/t200-rerun/` ([README](../../research/postgresql/pipelining-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, cases Q5–Q6, same image and client: `out/q5.txt` (`ROLLBACK` then insert after a failed block, rows `[5]`, lines 22–26; `COMMIT` answered `tag=ROLLBACK`, line 47), `out/q6.txt` (10,000 inserts, medians 8.136 s, 0.166 s, 0.486 s, lines 21–23; only this lab's container running, `out/q6-machine.txt` line 3). [^rerun]
- `postgresql/pipelining-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [PostgreSQL 18: 32.5 Pipeline Mode](https://www.postgresql.org/docs/18/libpq-pipeline-mode.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Problem, How it works 1, 3–5, Edge cases, Trade-offs. [^libpq]
- [PostgreSQL 18: 54.2 Message Flow](https://www.postgresql.org/docs/18/protocol-flow.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, How it works 1–5, Edge cases, Trade-offs. [^proto]
- [psycopg 3: Pipeline mode support](https://www.psycopg.org/psycopg3/docs/advanced/pipeline.html) — psycopg project, living. Rank 1. Backs: How it works 6, Edge cases. [^psycopg]

## Related
- `postgresql/pipelining-deep-dive.md` — all twelve measured cases (corrected on 2026-12-04: was "eleven") with full result lists.
- `postgresql/transactions-and-isolation-deep-dive.md` — the aborted transaction state.
- `postgresql/data-model-and-sql.md` — parameter binding and batch writes.
