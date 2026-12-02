# Review: batch group (knowledge/software-design/batch-commands/)

No factual errors about PostgreSQL, TypeORM, node-postgres, TypeScript or V8 behaviour were found. Every lab output quoted in the docs was reproduced. The findings below are gaps (missing conditions or a missing source) and nits.

## Findings (most severe first)

**B1** · `atomic-writes-and-retries.md:30`, `:35-61` (and the playbook at `verification-playbook.md:39`) · **gap** · confidence high
- **Claim:** "at `READ COMMITTED`, the condition is re-evaluated … B changes **0** rows." The doc never says what B sees at the other isolation levels. The playbook only says the output is "Not that every isolation level … gives the same output".
- **What is true:** "0 rows" happens only at READ COMMITTED. At REPEATABLE READ and SERIALIZABLE, once A commits, B's `UPDATE` fails with SQLSTATE `40001` "could not serialize access due to concurrent update". If A rolls back, B takes the seat (1 row) at all three levels. A TypeORM app gets this behaviour when it calls `dataSource.transaction("REPEATABLE READ", cb)` or when `default_transaction_isolation` has been changed. TypeORM then rolls back and rethrows the error (0.3.31 source: the catch block calls `rollbackTransaction()` and rethrows).
- **Evidence:**
  - My own variant of the lab, `/tmp/kb-review/work-batch/iso.sh`, run as `docker run --rm -i --network none -u postgres --entrypoint bash postgres:17 < iso.sh`, with the same result on postgres:19. Output on 17.12:
    - `B at READ COMMITTED, A did COMMIT … B output: 0 … final: A`
    - `B at REPEATABLE READ, A did COMMIT … ERROR: 40001: could not serialize access due to concurrent update … final: A`
    - `B at SERIALIZABLE, A did COMMIT … ERROR: 40001 …`
    - `… A did ROLLBACK … B output: 1 … final: B` (at all three levels)
  - PG 17 manual, https://www.postgresql.org/docs/17/transaction-iso.html (Repeatable Read section): "if the first updater commits … the repeatable read transaction will be rolled back with the message ERROR: could not serialize access due to concurrent update".
- **Suggested fix** (add after `:61`): "At `REPEATABLE READ` or `SERIALIZABLE`, B does not get 0 rows: once A commits, B's `UPDATE` fails with `40001` (could not serialize access due to concurrent update) and the whole transaction must be retried. This was measured on 17.12 and 19.0. In TypeORM, passing an isolation level to `transaction()` changes the outcome this way, and the wrapper rolls back and rethrows."

**B2** · `atomic-writes-and-retries.md:84` · **gap** · confidence high
- **Claim:** "`40P01` (deadlock) or a lock wait that is too long | … | End/roll back this attempt, classify before retrying".
- **What is true:** a `lock_timeout` expiry has its own SQLSTATE, `55P03` (`lock_not_available`), and the row does not give it. A reader cannot "classify" without that code. For `40P01`, the manual goes further than "classify": it says retrying "may also be advisable". The sibling doc `knowledge/postgresql/transactions-and-isolation-deep-dive.md:157-162` already has the precise table: 40P01 is advisable to retry; 55P03 is not covered by the manual and is the application's choice.
- **Evidence:**
  - https://www.postgresql.org/docs/17/mvcc-serialization-failure-handling.html: "It may also be advisable to retry deadlock failures. These have the SQLSTATE code 40P01".
  - `knowledge/postgresql/locking-deep-dive.md:197` measured `55P03`, "canceling statement due to lock timeout".
- **Suggested fix:** "`40P01` (deadlock) or `55P03` (`lock_timeout` expired) | Not a 'seat already sold' code; `lock_timeout` limits each lock wait, default `0` = off | Roll back this attempt; the manual calls retrying `40P01` advisable, while retrying `55P03` is the application's choice; cap attempts and total time (see [isolation deep dive §3.6](../../postgresql/transactions-and-isolation-deep-dive.md))."

**B3** · `performance-and-evidence.md:79` · **gap** (the source does not say it) · confidence high
- **Claim:** "never use customer IDs, seat codes or email addresses as labels. Each label combination creates another time series ✅[^9]". Footnote [^9] is the Prometheus *Instrumentation* page.
- **What is true:** the Instrumentation page backs the cost of each labelset ("Each labelset is an additional time series that has RAM, CPU, disk, and network costs"). It does not name user IDs or email addresses. The warning about IDs and emails is on the *Metric and label naming* page.
- **Evidence:** https://prometheus.io/docs/practices/naming/: "Do not use labels to store dimensions with high cardinality (many different label values), such as user IDs, email addresses, or other unbounded sets of values."
- **Suggested fix:** add to [^9]: "[Metric and label naming](https://prometheus.io/docs/practices/naming/) — Prometheus, living. Backs: no user IDs, email addresses or other unbounded values as labels."

**B4** · `atomic-writes-and-retries.md:30` and `:61` · **nit** · confidence high
- **Claims:**
  - "the condition is re-evaluated on the new row version if the statement had to wait for another session's update".
  - "Had A rolled back instead, B could update the still-free row; that is the case the PostgreSQL manual describes".
- **What is true:** the re-check happens only if the first updater **commits** and did not delete the row. If it rolls back, B proceeds with the row it originally found, and there is no re-check. The manual describes both branches, not just the rollback one.
- **Evidence:**
  - https://www.postgresql.org/docs/17/transaction-iso.html: "If the first updater rolls back, then its effects are negated and the second updater can proceed with updating the originally found row. If the first updater commits, … The search condition of the command (the WHERE clause) is re-evaluated".
  - My rollback run: `B at READ COMMITTED, A did ROLLBACK … B output: 1 … final: B`.
- **Suggested fix:**
  - `:30`: "at `READ COMMITTED`, if another session's update made the statement wait and that session commits, the `WHERE` condition is re-evaluated on the committed row version".
  - `:61`: "Had A rolled back instead, B would update the originally found, still-free row (the manual's other branch; measured separately on 17.12 and 19.0, not part of `postgres.sh`)."

**B5** · `atomic-writes-and-retries.md:33` · **nit** · confidence medium
- **Claim:** "Calls to another store through the global manager, sending mail or publishing remote messages do not become part of the transaction".
- **What is true:** the TypeORM pitfall is calls to the **same** database through the global manager, or through a repository not taken from the transactional manager. Those calls run on another pooled connection, outside the transaction. "Another store" hides this case.
- **Evidence:**
  - TypeORM 0.3.31 `docs/docs/advanced-topics/2-transactions.md`: "ALWAYS use the provided instance of entity manager … DO NOT USE GLOBAL ENTITY MANAGER"; "`QueryRunner` provides a single database connection".
  - `src/entity-manager/EntityManager.ts@0.3.31`: `transaction()` uses `this.queryRunner`, otherwise `this.connection.createQueryRunner()`.
- **Suggested fix:** "Calls through the global manager or a repository not obtained from the transaction's manager, even to the same database, run on another connection and are not part of the transaction; neither are other stores, mail or remote messages."

**B6** · `atomic-writes-and-retries.md:94` · **gap** · confidence medium
- **Claim:** "The lab delivers `event-1` twice; only the successful receipt insert increments the counter".
- **What is true:**
  - The two deliveries run **one after the other** at the default READ COMMITTED level (`postgres.sh:74-83`, a sequential `for` loop). The doc does not say so.
  - At READ COMMITTED, a concurrent duplicate would wait and then insert nothing.
  - At REPEATABLE READ, `INSERT … ON CONFLICT DO NOTHING` against a row committed after the snapshot fails with `40001`, as measured in `knowledge/postgresql/transactions-and-isolation-deep-dive.md:132`.
- **Suggested fix:** "The lab delivers `event-1` twice, one after the other, at `READ COMMITTED`; …. Concurrent deliveries at `REPEATABLE READ` can fail with `40001` and need a retry."

**B7** · `performance-and-evidence.md:67` · **nit** (the cited sources do not say it) · confidence medium
- **Claim:** "a client-side deadline does not roll back changes in the store. ✅[^5][^7]"
- **What is true:** the claim itself is right. But [^5] (MDN `Promise.all`) and [^7] (gRPC *Deadlines*) do not say it. The Deadlines page only says "the server application is responsible for stopping any activity it has spawned". The supporting sentence is on the gRPC *Status Codes* page.
- **Evidence:** https://grpc.io/docs/guides/status-codes/, DEADLINE_EXCEEDED: "For operations that change the state of the system, this error may be returned even if the operation has completed successfully."
- **Suggested fix:** add "[Status Codes](https://grpc.io/docs/guides/status-codes/) — gRPC, living. Backs: `DEADLINE_EXCEEDED` after a completed state change." to [^7].

**B8** · `performance-and-evidence.md:52` · **nit** · confidence medium
- **Claim:** "At `n=10`, `scanSort` ranged 2.29–5.31 µs and `rankSort` 1.65–3.52 µs: the ranges overlap." (µs = microseconds)
- **What is true:** this held for the recorded run only. In 6 reruns on the same host and Node version, the ranges overlapped in 2 and did not in 4. The medians differed by 0.50–0.60 µs every time (doc: 0.41 µs). The conclusion ("not a threshold") still stands.
- **Evidence:** `node measure.mjs`, n=10 line, min/max of `scanSort` against `rankSort`:

  | Run | `scanSort` min–max | `rankSort` min–max | Overlap? |
  |---|---|---|---|
  | Host 1 | 2.25–3.88 | 1.62–2.16 | no |
  | Host 2 | 2.17–3.41 | 1.67–2.10 | no |
  | Host 3 | 2.41–3.62 | 1.86–2.77 | yes |
  | Host 4 | 2.17–2.78 | 1.60–1.97 | no |
  | Host 5 | 2.18–2.67 | 1.52–1.84 | no |
  | node:24.22.1-bookworm-slim container | 2.37–5.88 | 1.85–3.26 | yes |

- **Suggested fix:** "In that run the `n=10` ranges overlapped (`scanSort` 2.29–5.31 µs, `rankSort` 1.65–3.52 µs); in reruns they sometimes did not, but the medians never differed by more than about 0.6 µs."

**B9** · `software-design/functional-modeling/immutability.md:89,96` vs `validation-and-error-contracts.md:75` · **nit** (contradiction between docs) · confidence medium
- **Claim (batch doc):** "A local array that is freshly created and then `push`ed to does not break observable purity". The core in `contract.mts:38-50` uses `issues.push`.
- **What the other doc says:** `immutability.md:89`: "Functional-pipeline rules keep mutation out of core transformation steps". `:96`: local mutation "Requires a recorded performance reason and tests proving no shared mutation leaks." A reader gets two different rules for the same core.
- **Suggested fix** (in the batch doc): "This is looser than the stance in [immutability](../functional-modeling/immutability.md), which keeps mutation out of core steps unless a measured reason is recorded; here the local `push` is a readability choice, and the frozen-input tests are the leak check."

**B10** · `validation-and-error-contracts.md:109` · **nit** (KB-7: stands alone) · confidence low
- **Claim:** "Feature really disabled / configuration unreadable | A cautious policy may block both; in metrics, keep `disabled` apart from `dependency_error`".
- **Problem:** the seat example never has a feature switch or a configuration read. The row reads like a leftover from a specific codebase. It contains no company identifiers, so KB-2 (company-neutral) itself is fine.
- **Suggested fix:** "A rule input such as the booking window cannot be read | Error of the call, not a business refusal; in metrics keep `dependency_error` apart from `refused` | Do not blame the caller's data because a dependency is unavailable".

**B11** · `atomic-writes-and-retries.md:5`, `:111-113` · **nit** · confidence high
- **Problem 1:** `applies-to: ["PostgreSQL 17.12", …]` is narrower than the evidence. `postgres.sh` gives the identical four lines on 18.7 and 19.0.
- **Problem 2:** the doc overlaps without a link:
  - `knowledge/postgresql/transactions-and-isolation-deep-dive.md` §3.4: the per-level row re-check table.
  - The same doc's §3.6: the retry table.
  - `knowledge/postgresql/queues-and-events.md`: outbox/inbox, with the same "counter 0→1 after a duplicate" lab.
- **No copy:** different language and wording, so KB-8 is not breached.
- **Suggested fix:** `applies-to: ["PostgreSQL 17.12, 18.7, 19.0", …]`; add to Related: "[Isolation levels and retries](../../postgresql/transactions-and-isolation-deep-dive.md) · [Queues, outbox and inbox](../../postgresql/queues-and-events.md)".

**B12** · `performance-and-evidence.md:29` · **nit** · confidence high
- **Claim:** "`rankSort` … Still sorts; the table has a fixed cost".
- **What is true:** the table costs `n` insertions on every call and grows with `n`, as the same row says: "Builds `n` entries".
- **Suggested fix:** "Still sorts, and builds an `n`-entry table on every call".

**B13** · `knowledge/software-design/index.md:25` · **nit** · confidence high
- **Problem:** the new row links `batch-commands/index.md`, while every other row links the folder form (`ddd/`, `oop/` …).
- **Suggested fix:** `[batch-commands/](batch-commands/)`.

## Checked and correct

**Labs re-run:** all passed and match the docs.

| Lab | Where and how | Result |
|---|---|---|
| `contract.test.mjs` | Host Node 24.22.1 (type stripping); `node:24.22.1-bookworm-slim` container | `tests 9, pass 9, fail 0` on both — match |
| `tsc` type check | TypeScript 5.9.3, taken from the local pnpm store (no download), with the playbook flags `--strict --target ES2022 --module NodeNext --noEmit`, from a copy of the repo root | Exit 0 — match. Also exit 0 with TS 6.0.3. The `describe`/`impossible` snippet compiles unchanged. Adding a third `Decision` kind gives `TS2345 … not assignable to parameter of type 'never'`, which confirms the `never` claim |
| `postgres.sh` | postgres:17 (17.12), :18 (18.7), :19 (19.0); `--network none`, user `postgres` | The four quoted lines are identical on all three, exit 0 — match. The playbook command, run verbatim from a copy of the repo root with only `--name` added, also matches |
| `measure.mjs` | Host twice in full, plus three more times for the n=10 line; container once | Counts identical to the doc everywhere (see below). Timing shape matches (see below) |

`measure.mjs` counts, identical in every run:

| n | Comparisons | Slots | `rankSort` entries / lookups |
|---|---|---|---|
| 10 | 60 | 655 | 10 / 120 |
| 100 | 1,280 | 129,287 | 100 / 2,560 |
| 1000 | 19,265 | 19,288,780 | 1,000 / 38,530 |

`measure.mjs` medians in µs. The order `scanSort` ≫ `rankSort` > `bucketWalk` holds at every size, and the `scanSort`/`rankSort` gap at n=1000 is 58–75×:

| n | Doc | My host run |
|---|---|---|
| 10 | 2.43 / 2.02 / 1.00 | 2.37 / 1.77 / 0.80 |
| 100 | 652 / 73.6 / 12.4 | 358 / 44.0 / 10.0 |
| 1000 | 119,141 / 1,579 / 227 | 49,903 / 838 / 114 |

The doc's recorded run looks loaded (n=1000 `scanSort` max/min 3.9×, mine 1.2×). No conclusion changes.

**Extra runs (mine):** `iso.sh` crosses READ COMMITTED, REPEATABLE READ and SERIALIZABLE with A committing or rolling back, on 17.12 and 19.0 (evidence for B1 and B4). Every container was named `kbrev-batch-*` and removed.

**Per doc:**

- **`index.md` (6 claims).** Counts are right (3 deep dives + 1 how-to, 9 tests). Every relative link resolves. The `knowledge/index.md` row says "6 subtopics", which is right: design-principles, oop, ddd, architecture-styles, functional-modeling, batch-commands.
- **`validation-and-error-contracts.md` (22 claims).** Confirmed:
  - The size limit is counted before deduplication.
  - The trim / ASCII 1–8 / uppercase order, so `ß` is rejected before it could become `SS`.
  - `[" s2 ","S1","s2"]` → `["S2","S1"]`.
  - Stage 1: first reason per code (missing → closed → taken) and a batch-wide barrier.
  - Stage 2 collects every reason (unpaid, unconfirmed).
  - The worked run `S2/unpaid, S2/unconfirmed, S1/unconfirmed`, and its "S1 closed" variant.
  - The `flatMap` counter-example (`closed,unpaid` against `closed`).
  - 27 triples; all 6 row permutations (the nested pair loop does cover all 6).
  - The duplicate-row throw.
  - Zod `parse`/`safeParse` (zod.dev/basics).
  - TS exhaustiveness (Handbook).
  - `Map.set` replaces the value (ECMA-262).
  - gRPC INVALID_ARGUMENT, FAILED_PRECONDITION, UNAVAILABLE and DEADLINE_EXCEEDED wording (grpc.io status-codes).
- **`atomic-writes-and-retries.md` (28 claims).** Confirmed:
  - The two-session schedule; A returns 1 row and B 0 at READ COMMITTED.
  - The `pg_blocking_pids` observation.
  - The partial match, rollback and outbox state.
  - The receipt lab.
  - `lock_timeout` applies per lock acquisition; the default 0 means off.
  - 40001: retry the whole transaction.
  - 23505 needs care before retrying (manual §13.5).
  - Advisory locks are app-enforced; use a consistent lock order (manual §13.3).
  - TypeORM 0.3.31:
    - Use the provided `EntityManager`.
    - The isolation level is the first argument of `transaction()`.
    - The callback's return leads to commit; a throw leads to rollback and rethrow, and the runner is released.
    - `QueryRunner` is a single connection.

    Source checked: docs and `EntityManager.ts` at tag 0.3.31.
  - MDN `Promise.all` says rejection "does not cancel the remaining operations".
  - AWS Builders' Library article:
    - Author is Malcolm Featonby.
    - The key is scoped to the caller.
    - The token and the mutations are recorded as one ACID operation.
    - A parameter mismatch gives a validation error.
    - Retention depends on the service.
    - Responses are "semantically equivalent".
  - AWS outbox page: same transaction, the lost-after-commit window, duplicates, and an idempotent consumer.
  - No company names, hosts or identifiers (KB-2). A grep of the private repos found no matching comparator or reason-code shapes.
- **`performance-and-evidence.md` (25 claims).** Confirmed:
  - The `[C/y, B/x, B/z]` example.
  - The slot-count formula.
  - The measurement method matches `measure.mjs`: warm-up 6 calls, 9 rotated rounds, median of per-call averages, checksum.
  - ECMA-262 "sublinear on the number of elements" for `Map`.
  - Sort stability; a shallow copy.
  - node-postgres: one query at a time per client, in FIFO (first in, first out) order.
  - `EXPLAIN ANALYZE` executes the statement; cost units are arbitrary.
  - `performance.now()` returns milliseconds.
  - Arithmetic: 20+30 = 50 ms; max(20,30) = 30 ms; 1×2/100 = 0.02 µs.
  - V8 13.6.233.17-node.58 matches the host.
- **`verification-playbook.md` (15 claims; every command run as written).**
  - All expected outputs match.
  - The "6 ✅" count is right.
  - Node docs: type stripping is on by default since v23.6 and does no type checking.
  - No tsconfig at the repo root, so the `tsc` file-argument command is unaffected.

## Not checked

- **TypeORM and Zod not executed:** no project with them was wired up. The claims were checked against TypeORM 0.3.31 source and docs, and against zod.dev.
- **Opened for status only (HTTP 200, text not re-read):** PostgreSQL `dml-returning`, `ddl-constraints`, `sql-insert` and `tutorial-transactions`; the Docker `container run` reference; MDN `Array.prototype.sort`. They back only routine claims.
- **TypeORM GitHub link:** `curl` got 503 (rate limit), but WebFetch confirmed the page exists at tag 0.3.31.
- **Advisory-lock re-read at READ COMMITTED (`atomic-writes-and-retries.md:32`):** not run. It was checked against the manual only.
