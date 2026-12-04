---
schema: deep-dive/v1
topic: postgresql
status: draft
applies-to: ["PostgreSQL 18.7 server (postgres:18 image), libpq 19.0 client library, psycopg 3.2.6 (C implementation), measured 2026-12-04", "PostgreSQL 18 documentation: libpq 32.5 and protocol 54.2 (read 2026-12-04)", "PostgreSQL source at REL_18_7: xact.c, postgres.c (read 2026-12-04)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: postgresql/pipelining-and-round-trips.md, on: 2026-12-04 }
tags: [postgresql, libpq, pipeline-mode, extended-query-protocol, sync, implicit-transaction, psycopg, round-trips, error-handling]
ranked-sources: true
---

# PostgreSQL pipeline mode and the extended query protocol: deep dive

## Summary
**TL;DR:** Pipeline mode lets a client send many statements before reading any result, so a batch costs one network round trip instead of one per statement ✅[^libpq]. The unit of failure is the stretch between two Sync messages: an error makes the server skip every later command until the next Sync, and a Sync closes an implicit transaction with a commit or a rollback, but leaves a `BEGIN` block open ✅[^proto] ✅[^lab]. Measured on PostgreSQL 18.7: four inserts behind one Sync with the third failing committed nothing; the same four with a Sync after each committed three; and an explicit block that failed stayed aborted after its Sync, so the next segment was refused too ✅[^lab].
**Use this when:** you turn on pipelining (libpq, psycopg `conn.pipeline()`, `executemany`) and must know which statements committed after an error, where to put sync points, or why a statement fails only inside a pipeline.
**Depth:** the extended query messages (Parse, Bind, Execute, Sync), the implicit transaction and its boundaries, error skipping, twelve measured cases (corrected on 2026-12-04: was "eleven"; the lab has A1, A2, B, C, C2, C3, D1, D2, E, F, G, H) (implicit, one and two explicit transactions, a Sync after each, mixing implicit and explicit, `CREATE DATABASE`, a `COMMIT` whose result was never read, and psycopg's high-level API), the restrictions of pipeline mode, and the client-side rules. Not measured: the latency saving (no timing in this lab). A T-200 re-run added `ROLLBACK` and `COMMIT` after a failed block (§3.3) and timed a Sync after each of 10,000 inserts against one Sync on one machine without network latency (§6).

## 1. Mental model

**Analogy:** a restaurant order pad. Without pipelining, the waiter takes one dish to the kitchen, waits for it, brings it back, then takes the next order: one trip per dish. With pipelining the waiter writes many dishes on one ticket and hands it over at once. A **Sync** is the line drawn under a group of dishes: "close this group". If the kitchen burns one dish, it bins the rest of that group unseen and starts again at the next line. A dish in an explicitly opened group (`BEGIN`) is not closed by the line; that group stays open, burnt, until someone says `ROLLBACK` (a `COMMIT` is taken as `ROLLBACK` too, §3.3).

| Term | Plain meaning | Example |
|---|---|---|
| Simple query protocol | One `Query` message holding SQL text; the server answers it, then `ReadyForQuery` | `psql -c "SELECT 1"` |
| Extended query protocol | Separate Parse, Bind, Execute messages, closed by Sync ✅[^proto] | A parameterized `INSERT ... VALUES ($1)` |
| Sync | A message with no content that ends a series; the server closes an implicit transaction and answers `ReadyForQuery` ✅[^proto] | `PQpipelineSync()`, psycopg `Pipeline.sync()` |
| Implicit transaction | The transaction the server opens itself for statements sent without `BEGIN`, ended by the next Sync ✅[^proto] | Inserts 1–4 behind one Sync |
| Pipeline aborted | The status libpq gives each queued command the server skipped after an error ✅[^libpq] | `PGRES_PIPELINE_ABORTED` |

**Artifact** (lab, PostgreSQL 18.7, libpq 19.0 ✅[^lab]):
```text
sent  : INSERT 1 | INSERT 2 | INSERT 1 | INSERT 3 | SYNC | INSERT 4 | SYNC
  result 1: COMMAND_OK
  result 2: COMMAND_OK
  result 3: FATAL_ERROR (ERROR:  duplicate key value violates unique constraint "t_pkey")
  result 4: PIPELINE_ABORTED
  result 5: PIPELINE_SYNC
  result 6: COMMAND_OK
  result 7: PIPELINE_SYNC
table t after: [4]
```

## 2. Concept architecture

Three actors:
- **Application** — its job: decide the statements and the sync points, via the driver's API (`conn.pipeline()`, `executemany`, `PQsendQueryParams`).
- **libpq (client library)** — its job: buffer and send protocol messages and hand back one result per command, via the socket and `PQgetResult` ✅[^libpq].
- **Server backend** — its job: run each command, open and close transactions, skip after errors, via the extended query protocol ✅[^proto].

```
 application              libpq (client)                       ══ network ══            server backend
 send INSERT 1  ─────►  Parse/Bind/Execute ─┐
 send INSERT 2  ─────►  Parse/Bind/Execute  ├─ one write ────────────────────────►  run 1 (opens implicit tx), run 2
 sync           ─────►  Sync               ─┘                                          Sync: COMMIT implicit tx
                                                                                        ReadyForQuery
 read results   ◄─────  COMMAND_OK, COMMAND_OK, PIPELINE_SYNC  ◄──── one read ─────  results 1, 2, sync
```

Without pipeline mode, libpq sends one command, waits for its result, then sends the next ✅[^libpq], so N statements cost N round trips. With it, results stay queued on the client until the application reads them ✅[^libpq].

## 3. How it works

### 3.1 The extended query messages
1. **Client → server:** Parse sends the query text and creates a prepared statement; Bind fills its parameters into a portal; Execute runs the portal ✅[^proto].
2. **Client → server:** after each series, the client "should issue a Sync message" ✅[^proto].
3. **Server:** on Sync it closes the current transaction if it is not inside a `BEGIN` block, committing if no error happened and rolling back if one did ✅[^proto]. Sync does not close a block opened with `BEGIN` ✅[^proto] ✅[^lab].
4. **Server, on an error:** it sends ErrorResponse, then reads and discards messages until a Sync, then sends ReadyForQuery ✅[^proto].

### 3.2 The implicit transaction in a pipeline
- With no explicit `BEGIN`, the server opens an implicit transaction block for the commands before the next Sync; each Sync commits it if the commands succeeded and rolls it back if one failed ✅[^proto].
- So a failure rolls back the commands that already ran in that segment and skips the rest ✅[^libpq]. Measured: inserts 1 and 2 had returned `COMMAND_OK` and were still rolled back (case A1) ✅[^lab].
- Sync points separate segments that commit independently ✅[^proto]. Measured: with a Sync after every insert, only the duplicate failed and rows 1, 2 and 3 were committed (case A2) ✅[^lab].
- psycopg in autocommit mode does not change this: the statements of a pipeline are still one implicit transaction until the Sync ✅[^psycopg] ✅[^lab].

### 3.3 Explicit transactions in a pipeline
- With several explicit transactions, those committed before the error stay committed, the one in progress is aborted, and every later operation is skipped ✅[^libpq]. Measured: two `BEGIN … COMMIT` blocks before one Sync, the second failing, left rows 1 and 2 of the first block (case C) ✅[^lab].
- The failed block is not closed by the Sync ✅[^proto]. Measured: the next segment's first statement got `current transaction is aborted, commands ignored until end of transaction block`, and the rest of that segment was skipped (cases B and C2) ✅[^lab]. The application must end that block before anything else on that connection ✅[^rerun]. In a T-200 re-run on the same versions, a `ROLLBACK` sent first after the failed block's Sync returned the tag `ROLLBACK`, and the next insert succeeded, whether sent in a later segment or in the same one as the `ROLLBACK` (cases Q5a, Q5b), while an insert sent first was refused as in case B (Q5d) ✅[^rerun]. A `COMMIT` sent first ended the block too: the server answered it with the tag `ROLLBACK`, so nothing of the block was committed, and the next insert succeeded (Q5c) ✅[^rerun]. Corrected on 2026-12-04 from the T-200 re-run, case Q5: this read "The application must send `ROLLBACK` before anything else on that connection (analysis, ours, from the same rule) ⚠️ unverified"; `ROLLBACK` works, but a `COMMIT` also ends the aborted block.
- Mixing: an implicit insert, then `BEGIN`, an insert, `COMMIT`, then a failing insert, all behind one Sync, kept rows 1 and 2 (case C3) ✅[^lab]: the `COMMIT` also committed the insert sent before `BEGIN` in the same segment, and only the statement after it was rolled back. The server source at 18.7 explains why the earlier statement joined the explicit block: once an Execute completes without a Sync, the next command starts an implicit transaction block if none is open, and `BEGIN` then converts that open implicit block into a regular one ("BEGIN converts an implicit transaction block to a regular one"), so the later `COMMIT` also commits what ran before `BEGIN` ✅[^xact-src]. The protocol page states the same rule for several statements in one simple Query message: statements run before a `BEGIN` in an implicit block are "retroactively included into the new regular transaction block" ✅[^proto]. (Updated on 2026-12-04, T-201: "Why the earlier statement joined the explicit block is our reading (the open implicit block became the explicit one)" was marked unverified.)

### 3.4 Statements that cannot run in a transaction block
Such a command fails in a pipeline unless it is the first command after a Sync ✅[^proto]. Measured: `CREATE DATABASE` sent as the second command failed with `cannot run inside a transaction block` and also rolled back the insert before it; sent first after a Sync, it succeeded (cases D1, D2) ✅[^lab].

### 3.5 Reading results and counting completion
- libpq returns `PGRES_PIPELINE_ABORTED` for each queued operation the server skipped, and `PGRES_PIPELINE_SYNC` for each sync point ✅[^libpq] ✅[^lab].
- Completion is known by counting ReadyForQuery messages against the number of Syncs sent; counting command completions is unreliable because skipped commands send none ✅[^proto].
- `PQsendFlushRequest` asks the server to send its buffered results without making a sync point ✅[^libpq]; psycopg's fetch methods flush the query but do not send a Sync ✅[^psycopg].

### 3.6 A COMMIT whose result never arrived
A client "must not assume that work is committed when it sends a COMMIT"; only the received result confirms it, and the application must be able to resume from the last confirmed commit ✅[^libpq]. The reverse also holds: in case E the client sent `BEGIN`, an insert, `COMMIT` and Sync, then closed the connection without reading any result, and the row was committed ✅[^lab]. So after a lost connection the client cannot tell which of the two happened without checking the data (analysis, ours) ⚠️ unverified; one way is an idempotency key the retry can look up ⚠️ unverified.

### 3.7 Restrictions of pipeline mode
- Query strings with several SQL commands, `COPY`, `PQsendQuery` (simple query protocol) and synchronous calls such as `PQexec` are not allowed ✅[^libpq].
- libpq recommends non-blocking mode; in blocking mode the client and server can deadlock when both buffers fill ✅[^libpq].
- Pipelining uses more memory on both client and server ✅[^libpq].
- psycopg needs libpq 14 or later (`Pipeline.is_supported()`) and calls its pipeline support experimental ✅[^psycopg]. The lab's psycopg 3.2.6 (C implementation) ran on libpq 19.0 (`psycopg 3.2.6 impl c libpq 190000`) and its pipelines worked (cases F to H) ✅[^lab]; `is_supported()` itself was not called. Corrected on 2026-12-04: this read "The lab's psycopg 3.2.6 reported `True` with libpq 19.0"; the lab never printed `is_supported()`.

## 4. Worked examples

All on PostgreSQL 18.7 with a table `t (id int PRIMARY KEY)` emptied before each case; "dup" is an insert of an existing id ✅[^lab].

| Case | Messages in one pipeline | Result statuses (in order) | Rows left |
|---|---|---|---|
| A1 | 1, 2, dup, 3, Sync, 4, Sync | OK, OK, ERROR, ABORTED, SYNC, OK, SYNC | `[4]` |
| A2 | 1, Sync, 2, Sync, dup, Sync, 3, Sync | OK, SYNC, OK, SYNC, ERROR, SYNC, OK, SYNC | `[1, 2, 3]` |
| B | BEGIN, 1, 2, dup, 3, COMMIT, Sync, 5, Sync | OK×3, ERROR, ABORTED×2, SYNC, ERROR (block aborted), SYNC | `[]` |
| C | BEGIN, 1, 2, COMMIT, BEGIN, 3, dup, 4, COMMIT, Sync | OK×6, ERROR, ABORTED×2, SYNC | `[1, 2]` |
| C2 | BEGIN, 1, dup, COMMIT, Sync, BEGIN, 3, 4, COMMIT, Sync | OK×2, ERROR, ABORTED, SYNC, ERROR (block aborted), ABORTED×3, SYNC | `[]` |
| C3 | 1, BEGIN, 2, COMMIT, dup of 2, Sync | OK×4, ERROR, SYNC | `[1, 2]` |
| D1 | 1, CREATE DATABASE, Sync | OK, ERROR (cannot run inside a transaction block), SYNC | `[]` |
| D2 | 1, Sync, CREATE DATABASE, Sync, DROP DATABASE, Sync | OK, SYNC, OK, SYNC, OK, SYNC | `[1]` |
| E | BEGIN, 7, COMMIT, Sync; connection closed unread | (none read) | `[7]` |

psycopg's high-level API, autocommit on ✅[^lab]:

| Case | Code | What the application saw | Rows left |
|---|---|---|---|
| F | `with conn.pipeline(): execute(1); execute(1); execute(2)` | every `execute` returned; `UniqueViolation` raised at block exit | `[]` |
| G | the same with `p.sync()` after each `execute` | the second `execute` + `sync` raised `UniqueViolation`; the third succeeded | `[1, 2]` |
| H | `executemany("INSERT …", [(1,),(2,),(1,),(3,)])` | `UniqueViolation` | `[]` |

Case F matches psycopg's warning that the line raising the error depends on when results arrive ✅[^psycopg]. Case H shows that a pipelined `executemany` in autocommit was all-or-nothing in this run, unlike a loop of autocommitted `execute` calls ✅[^lab].

## 5. Reference & invariants

| Rule | Source |
|---|---|
| A Sync ends an implicit transaction: commit on success, rollback on error | ✅[^proto] |
| A Sync does not end a `BEGIN` block, failed or not | ✅[^proto] ✅[^lab] |
| After an error the server skips commands until the next Sync | ✅[^proto] ✅[^lab] |
| Explicit transactions committed before the error stay committed | ✅[^libpq] ✅[^lab] |
| A command that cannot run in a transaction block must be first after a Sync | ✅[^proto] ✅[^lab] |
| Only a received `COMMIT` result confirms a commit | ✅[^libpq] |
| No multi-statement strings, no `COPY`, no simple-query calls in pipeline mode | ✅[^libpq] |
| psycopg syncs on `Pipeline.sync()`, `commit()`, `rollback()` and block exit, not on fetch | ✅[^psycopg] |
| psycopg `executemany` uses pipeline mode (3.1 and later) | ✅[^psycopg] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "Autocommit means each pipelined statement commits alone" | They share one implicit transaction until the Sync ✅[^psycopg] ✅[^lab] |
| "A statement that returned `COMMAND_OK` is safe" | Not until its segment's Sync succeeds; case A1 rolled back two such inserts ✅[^lab] |
| "Sync after an error resets the connection" | Only for implicit transactions; a failed `BEGIN` block stays aborted ✅[^proto] ✅[^lab] |
| "Count command results to know when the batch is done" | Count ReadyForQuery (sync results) instead ✅[^proto] |
| "The error is raised on the line that caused it" | psycopg raises it when results arrive, often at a sync or block exit ✅[^psycopg] ✅[^lab] |
| "A lost connection after sending `COMMIT` means nothing was written" | Case E committed though no result was read ✅[^lab] |
| `CREATE DATABASE`, `VACUUM` and similar inside a pipeline | Commands that cannot run inside a transaction block, such as `CREATE DATABASE`, must be first after a Sync ✅[^proto]; `VACUUM` is one of them ✅[^vacuum] and was not run here. Corrected on 2026-12-04: `VACUUM` was attributed to [^proto], which names only `CREATE DATABASE` |
| Pipelining a read-modify-write loop | Often a single set-based statement is better ✅[^libpq] |
| Sync after every statement to isolate errors | Isolates failures; the libpq page does not say what it costs. A T-200 re-run timed it on one laptop (Docker Desktop, client and server in one container over TCP to `127.0.0.1`, so no network latency to save; defaults `synchronous_commit=on`, `fsync=on`): 10,000 inserts in one pipeline took a median 8.136 s with a Sync after each against 0.166 s with one Sync, 3 runs each ✅[^rerun]. A control with a Sync after each insert inside one `BEGIN … COMMIT` took 0.486 s ✅[^rerun], so most of the cost was the commit that each Sync ends for its implicit transaction, not the Sync message itself (arithmetic on these medians, ours). The first run with a Sync after each took 31.025 s ✅[^rerun]; why was not examined. Updated on 2026-12-04 from the T-200 re-run, case Q6: this read "Isolates failures; the libpq page does not say what it costs, and this lab did not time it ⚠️ unverified" |

## References
- `research/postgresql/pipelining-2026-12-04/` ([README](../../research/postgresql/pipelining-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7, digest `sha256:64c8b0d3…`), psycopg 3.2.6 with libpq 19.0; `pipeline_lab.py`, `run.sh`; outputs `out-pipeline.txt`, `out-env.txt`. [^lab]
- `research/postgresql/pipelining-2026-12-04/t200-rerun/` ([README](../../research/postgresql/pipelining-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, cases Q5–Q6, on the same `postgres:18` image (18.7, `sha256:64c8b0d3…`), psycopg 3.2.6 (C) with libpq 19.0, the same low-level method as `pipeline_lab.py`: `run.sh`, `q5.py`, `q6.py`; raw output `out/q5.txt` (Q5d insert refused line 11; Q5a `ROLLBACK` then insert, rows `[5]`, lines 22–26; Q5b lines 35–38; Q5c `COMMIT` answered `tag=ROLLBACK` line 47, rows `[5]` line 51), `out/q6.txt` (settings lines 3–9; runs lines 11–19; medians a 8.136, b 0.166, c 0.486 lines 21–23), machine state before and after in `out/q6-machine.txt` (only `t200-l4-pipe` running, line 3) and `out/q6-machine-after.txt`. [^rerun]
- [PostgreSQL 18: 32.5 Pipeline Mode](https://www.postgresql.org/docs/18/libpq-pipeline-mode.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.2, §3.3, §3.5–§3.7, §5, §6. [^libpq]
- [PostgreSQL 18: 54.2 Message Flow](https://www.postgresql.org/docs/18/protocol-flow.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §3.1–§3.5, §5, §6; for §3.3's case C3, the "Multiple Statements in a Simple Query" and pipelining passages were re-read on 2026-12-04 in the page's source `doc/src/sgml/protocol.sgml` at tag REL_18_7 (lines 832–839, 1172–1177; excerpt `research/_audit/t201-sources-2026-12-04/sys/pg-3-pipeline-implicit-begin.txt`). [^proto]
- [src/backend/access/transam/xact.c at REL_18_7](https://github.com/postgres/postgres/blob/REL_18_7/src/backend/access/transam/xact.c) — PostgreSQL source, tag REL_18_7, 2026, read 2026-12-04. Rank 1. Backs: §3.3 case C3: `BeginTransactionBlock` turns `TBLOCK_IMPLICIT_INPROGRESS` into `TBLOCK_BEGIN` (lines 3956–3963) and `BeginImplicitTransactionBlock` opens an implicit block (lines 4345–4358); in `src/backend/tcop/postgres.c` at the same tag, a completed Execute sets `XACT_FLAGS_PIPELINING` (lines 2319–2322) and the next command then calls `BeginImplicitTransactionBlock` (lines 2799–2808). Excerpt: `research/_audit/t201-sources-2026-12-04/sys/pg-3-pipeline-implicit-begin.txt`. [^xact-src]
- [psycopg 3: Pipeline mode support](https://www.psycopg.org/psycopg3/docs/advanced/pipeline.html) — psycopg project, living. Rank 1. Backs: §3.2, §3.5, §3.7, §4, §5, §6. [^psycopg]
- [PostgreSQL 18: VACUUM](https://www.postgresql.org/docs/18/sql-vacuum.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: §6 ("`VACUUM` cannot be executed inside a transaction block"). [^vacuum]

## Related
- `postgresql/pipelining-and-round-trips.md` — the concept doc distilled from this deep dive.
- `postgresql/transactions-and-isolation-deep-dive.md` — transaction boundaries and the aborted state outside pipelines.
- `postgresql/data-model-and-sql.md` — parameter binding and batch writes.
