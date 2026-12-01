# Second-pass review: pg-tx (2026-12-01)

Files: `knowledge/postgresql/transactions-and-isolation-deep-dive.md` (EN), `statement-transition-tables.md` (TT), `transactions-and-locks.md` (VN).
Validator: `validate-knowledge.mjs` → PASS (5 warnings, none in these three files).

## Findings (most severe first)

**S2-1** · EN:299 (Pitfalls, savepoint row, Fix cell) · gap · high confidence
- **Text:** "Keep the writing subtransactions of one transaction under 64 … so roll back **and then release** the savepoint (`ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s`)"
- **Problem:** three issues.
  - The fix has no scope. `ROLLBACK TO` throws away the savepoint's writes, so "roll back and then release" only helps where that work is being discarded anyway (the error path). Writes you keep have no way to free their subxids.
  - Once the cache has overflowed, `subxact_overflowed` stays `true` until the top-level transaction ends, even after rollbacks empty the cache.
  - "under 64" contradicts §3.1, where 64 released savepoints left `false`. The correct wording is "at most 64".
- **Evidence:**
  - My run on 16.13, 17.12, 18.7 and 19.0, reading from a second session: `SAVEPOINT outer`, then 70 × (`SAVEPOINT s; INSERT; RELEASE SAVEPOINT s`), then `ROLLBACK TO SAVEPOINT outer` → `subxact_count = 0`, `subxact_overflowed = true`.
  - `procarray.c` at REL_19_0, `XidCacheRemoveRunningXids` (raw.githubusercontent.com): it decrements `subxidStatus.count` but never clears `overflowed`.
- **Fix (EN:299, Fix cell):** "Keep the subxids of one transaction at 64 or fewer: smaller transactions, no per-row `EXCEPTION` blocks. `RELEASE SAVEPOINT` does not free a subxid: it stays cached until the top-level transaction ends. Only an abort removes it. So on a path that discards the savepoint's work anyway, roll back **and then release** it (`ROLLBACK TO SAVEPOINT s; RELEASE SAVEPOINT s`). A `ROLLBACK TO` that leaves the savepoint open still overflows in a loop (§3.1). Once the cache has overflowed, it stays marked as overflowed until the transaction ends, even after rollbacks empty it ✅[^src-xact][^rerun]"
  - Also append to the `[^rerun]` entry: "On 16.13, 17.12, 18.7 and 19.0: 70 × `SAVEPOINT s; INSERT ...; RELEASE SAVEPOINT s` inside `SAVEPOINT outer`, then `ROLLBACK TO SAVEPOINT outer`: `subxact_count = 0`, `subxact_overflowed = true`."

**S2-2** · EN:59, :248, :289 (and `[^src-postgres]` at :344) · gap · high confidence
- **Text:** "when a hot-standby query is cancelled by a conflict with recovery" (:59); "from hot-standby queries cancelled by recovery" (:248, :289)
- **Problem:** the claim is true for the cancel case, but recovery conflicts also end whole sessions:
  - a conflict that hits a session inside a subtransaction, or idle in a transaction, ends it with `FATAL` `40001` "terminating connection due to conflict with recovery";
  - a replayed `DROP DATABASE` ends it with `FATAL` `57P04`.

  A retry loop that retries `40001` on the same connection fails in these cases. The `§5.1` "Needs a retry loop" cell is where a reader would act on this.
- **Evidence:**
  - `postgres.c` at REL_19_0, `report_recovery_conflict`:
    - `RECOVERY_CONFLICT_DATABASE` raises `ereport(FATAL, errcode(ERRCODE_DATABASE_DROPPED) …)`;
    - `fatal = IsSubTransaction()`;
    - `DoingCommandRead` (idle) falls through to `ereport(FATAL, errcode(ERRCODE_T_R_SERIALIZATION_FAILURE), "terminating connection due to conflict with recovery")`.
  - Hot Standby manual, https://www.postgresql.org/docs/19/hot-standby.html: "in the case of replaying a DROP DATABASE the entire conflicting session will be terminated. Also, if the conflict is over a lock held by an idle transaction, the conflicting session is terminated".
- **Fix:**
  - EN:289, second cell: "It does when a concurrent `UPDATE` moved the target row to another partition ✅[^pg-update][^rerun], and on a hot standby when recovery conflicts with the session: the statement is cancelled with `40001`; inside a subtransaction or idle in a transaction, the session is terminated with `40001`, and a replayed `DROP DATABASE` terminates it with `57P04` ✅[^src-postgres]"
  - EN:248: replace "and from hot-standby queries cancelled by recovery;" with "and from hot-standby recovery conflicts, some of which close the connection (retry on a new one);"
  - EN:344 `Backs:` add: "; inside a subtransaction or while idle in a transaction it terminates the session (`FATAL`, `40001`), and a database conflict uses `ERRCODE_DATABASE_DROPPED` (`57P04`)."

**S2-3** · EN:244 (also :101, :280) and VN:37 · gap · high confidence
- **Text (EN:244):** "At the first statement other than transaction control, `SET`/`SHOW`, `LOCK TABLE`, `SAVEPOINT` or `LISTEN`/`NOTIFY`". VN:37 uses the same list.
- **Problem:** the cell is worded as the complete rule, but the source exempts more statements.
- **Evidence:**
  - `src/backend/tcop/pquery.c` at REL_19_0, `PlannedStmtRequiresSnapshot`, returns false for: `TransactionStmt`, `LockStmt`, `VariableSetStmt`, `VariableShowStmt`, `ConstraintsSetStmt`, `FetchStmt`, `ListenStmt`, `NotifyStmt`, `UnlistenStmt`, `CheckPointStmt` and `WaitStmt`.
  - My run on 16.13 and 19.0 (`BEGIN ISOLATION LEVEL REPEATABLE READ`; candidate statement; another session commits an `UPDATE`; `SELECT`): `SET CONSTRAINTS ALL DEFERRED`, `UNLISTEN *`, `CHECKPOINT` and `RESET work_mem` did not take the snapshot.
  - The same run confirms every item the doc lists: `SET LOCAL`, `SHOW`, `LOCK TABLE`, `SAVEPOINT`, `LISTEN` and `NOTIFY` did not take it; `COPY`, `DO`, `EXPLAIN` and `VALUES` did.
- **Fix (EN:244, RR cell):** "At the first statement other than transaction control (including `SAVEPOINT`), `SET`/`RESET`/`SHOW`, `SET CONSTRAINTS`, `LOCK TABLE`, `LISTEN`/`UNLISTEN`/`NOTIFY`, `FETCH` or `CHECKPOINT` (19 also exempts `WAIT FOR`) ✅[^src-pquery]: any `SELECT`/`INSERT`/`UPDATE`/`DELETE`/`MERGE`, and also, as measured, `COPY`, `DO`, `CREATE TEMP TABLE`, `PREPARE` of a statement, `DECLARE` or `EXPLAIN`"
  - New Reference, placed with the Rank 1 entries: "- [src/backend/tcop/pquery.c at REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/tcop/pquery.c) — PostgreSQL source, tag REL_19_0, 2026. Rank 1. Backs: the utility statements that take no snapshot (`PlannedStmtRequiresSnapshot`). [^src-pquery]". Note: the blob URL returned 503 three times during my check; the raw URL returned 200. Re-check it before you commit.
  - EN:101: after "Neither list is complete:" add "the source's exemption list is in §5.1 ✅[^src-pquery];".
  - VN:37: "Theo ảnh chụp ở câu lệnh đầu tiên không thuộc nhóm điều khiển giao dịch (kể cả `SAVEPOINT`), `SET`/`RESET`/`SHOW`, `SET CONSTRAINTS`, `LOCK TABLE`, `LISTEN`/`UNLISTEN`/`NOTIFY`, `CHECKPOINT`, **không phải** thời điểm gửi `BEGIN`."
  - VN `[^rerun]`: add "`SET CONSTRAINTS ALL DEFERRED`, `UNLISTEN *`, `CHECKPOINT`, `RESET` cũng không chốt ảnh (16.13, 19.0)."

**S2-4** · EN:119 (RR/SERIALIZABLE cell) · nit · high confidence
- **Text:** "or "… due to concurrent delete" when an `UPDATE` meets a row the other transaction deleted"
- **Problem:** the statement is true, but the table covers all writers. `DELETE` gets the same message. `SELECT … FOR UPDATE` gets "concurrent delete" only on 19.0; 16.13, 17.12 and 18.7 say "concurrent update".
- **Evidence:** my run, 16.13 and 19.0 at REPEATABLE READ and SERIALIZABLE, against a committed `DELETE`:
  - `UPDATE` → "concurrent delete";
  - `DELETE` → "concurrent delete";
  - `FOR UPDATE` → "concurrent update" on 16.13, "concurrent delete" on 19.0 (17.12 and 18.7 also "concurrent update"; all `40001`).
- **Fix:** "… or "… due to concurrent delete" when an `UPDATE` or `DELETE` meets a row the other transaction deleted (`SELECT … FOR UPDATE` says "concurrent delete" on 19.0 and "concurrent update" on 16.13–18.7) ✅[^rerun]". Add these runs to `[^rerun]`.

**S2-5** · EN:152 · nit · high confidence
- **Text:** "when only the second checked, or neither did, it failed with `23505`"
- **Problem:** the case where only the first transaction checked also gives `23505`. The sentence reads as if that case were untested or different.
- **Evidence:** my run on 16.13 and 19.0 (SERIALIZABLE, same primary key):
  - both checked → `40001` "Canceled on identification as a pivot, during write";
  - first only, second only, or neither checked → `23505`.
- **Fix:** "when only one of them checked, or neither did, the second failed with `23505`".

**S2-6** · EN:5, :81, :346 · nit · high confidence
- **Problem:**
  - (a) EN:81 says the `ROLLBACK TO`-without-`RELEASE` overflow happened "on 18.7 and 19.0". It also happens on 16.13 and 17.12, so "all versions" is correct.
  - (b) `applies-to` lists 18.3 but not 18.7, although §3.1 cites 18.7 results.
  - (c) `[^rerun]`, "Lead reviewer check … on 18.7 … and 19.0, read from a second session on 19.0", has two problems:
    - It suggests a 19.0 session read an 18.7 backend.
    - "Lead reviewer" is a role from today's review process that a later reader cannot place (KB-7).
  - (d) EN:81 says a subtransaction "gets its own transaction ID (subxid) only once it writes". The manual adds that a child's write also assigns xids to all its parents, which is the mechanism the same paragraph relies on.
- **Evidence:**
  - My run (all four versions): 70 × `SAVEPOINT s; INSERT; ROLLBACK TO SAVEPOINT s` gave 64/`true`, with one name or with 70 names.
  - 10 iterations gave `subxact_count = 9`, which confirms the nesting explanation (n − 1).
  - subxacts.html: "This also causes all of a subxid's parents, up to and including the top-level transaction, to be assigned non-virtual transaction ids."
- **Fix:**
  - EN:81: "…only once it, or a subtransaction inside it, writes ✅[^pg-subxacts]" and "…also left 64 and `true` on 16.13, 17.12, 18.7 and 19.0, …"
  - EN:5: "(measured 2026-11-30 UTC, rechecked 2026-12-01; savepoint checks also on 18.7)"
  - EN:346: "Second check, same day, on 18.7 (`postgres:18`) and 19.0, each read from a second session on the same server: …"

**S2-7** · TT:53 · nit · medium confidence
- **Text:** "an `AFTER` trigger's information about the operation is saved until the end of the statement, which is why the manual calls `BEFORE` the more efficient choice when nothing requires `AFTER`"
- **Problem:**
  - The manual's sentence is in its paragraph on row-level `BEFORE`/`AFTER` triggers, and transition tables are allowed only on `AFTER` triggers. In this pattern, `BEFORE` is not an option.
  - The cost that belongs to this pattern is that the transition relations hold every changed row image.
- **Evidence:**
  - trigger-definition.html (18): the sentence follows "Row-level AFTER triggers are most sensibly used…".
  - sql-createtrigger.html: REFERENCING "is only allowed for an AFTER trigger"; transition relations are "row sets that include all of the rows inserted, deleted, or modified by the current SQL statement".
- **Fix:** "Transition data and the aggregation cost something: the transition relations hold every row image the statement changed ✅[^create], and an `AFTER` trigger's event is kept until the end of the statement ✅[^trigger] (the manual's note that `BEFORE` is cheaper is about row-level triggers; transition tables need `AFTER`). Compare the same batch size …"

**S2-8** · VN:65 · nit · medium confidence
- **Text:** "… Dùng khóa yêu cầu để tra kết quả thay vì lặp side effect. ✅[^tx]"
- **Problem:** the trailing ✅ covers two things:
  - the advice to use a request key;
  - the pool lifecycle (take a connection, `BEGIN`, …, give it back).

  tutorial-transactions.html says neither. It only says that a block's changes are invisible to other sessions until commit, which backs the claim that a transaction belongs to one session.
- **Fix:** put the marker after the claim it backs: "…`COMMIT` hoặc `ROLLBACK`, sau đó mới trả về ✅[^tx]." Leave the request-key sentence as advice, with no ✅.

**S2-9** · EN:341 · nit (unchanged content) · high confidence
- **Text:** `[PostgreSQL: Documentation: 17: E.13. Release 17](https://www.postgresql.org/docs/19/release-17.html)`
- **Problem:** the URL redirects to `/docs/17/release-17.html`. The entry's title is that page's title, not the docs/19 URL's.
- **Evidence:** `curl -L`: HTTP 200, effective URL https://www.postgresql.org/docs/17/release-17.html, title "PostgreSQL: Documentation: 17: E.13. Release 17".
- **Fix:** use the URL `https://www.postgresql.org/docs/17/release-17.html`.

No `error`-level findings: every new factual claim I checked is correct as stated. S2-1 to S2-3 are scope gaps a reader could act on wrongly.

## Verified

**EN (transactions-and-isolation-deep-dive.md):** 17 changed claims verified, all correct as stated (scope gaps above).

Claims checked against sources:
- READ COMMITTED partition-move `40001`, at TL;DR, :59, :119, :246, :248, :289 and :307: UPDATE manual 19 wording, plus a rerun with SQLSTATE `40001` and the message "tuple to be locked was already moved to another partition due to concurrent update". `UPDATE`, `DELETE` and `FOR UPDATE` on 16.13 and 19.0; `UPDATE` on 17.12 and 18.7.
- Hot-standby `40001`: `report_recovery_conflict` exists at REL_19_0 and uses `ERRCODE_T_R_SERIALIZATION_FAILURE` for the cancel. See S2-2 for the termination cases.
- Subxid cache:
  - xact.c at REL_19_0: `RecordTransactionAbort` calls `XidCacheRemoveRunningXids` only when `isSubXact`, with the comment quoted in the doc. `CommitSubTransaction` calls only `AtSubCommit_childXids` and no cache removal.
  - Measured on all four versions:

    | Shape (from a second session) | `subxact_count` | `subxact_overflowed` |
    |---|---|---|
    | 70 × RELEASE | 64 | true |
    | 64 × RELEASE | 64 | false |
    | 70 × ROLLBACK TO | 64 | true |
    | 10 × ROLLBACK TO | 9 | false |
    | 70 × ROLLBACK TO, 70 names | 64 | true |
    | 70 × ROLLBACK TO + RELEASE | 0 | false |
    | 70 × `SELECT 1` savepoints | 0 | false |
    | 70 inserting `EXCEPTION` blocks | 64 | true |
    | released inside a rolled-back outer savepoint | 0 | true |

  - The manual's "(not rolled back or released)" text matches the quote in the §6.1 row. Its KB-17 handling is fine.
- Snapshot-taking statements: 14 statements on 16.13 and 19.0, consistent with `PlannedStmtRequiresSnapshot`.
- The doc's "concurrent delete" message is confirmed. Its scope is S2-4.
- SERIALIZABLE unique key: 4 combinations on 16.13 and 19.0. Only "both checked" gives `40001`.
- SSI false positive on an unindexed four-row table: second `COMMIT` → `40001`, "pivot, during commit attempt", on 17.12 and 19.0.
- Claims checked against the lab outputs:
  - deferrable wait at the first query, 0.709–0.711 s (tx-16…19);
  - fkKeyShare `UPDATE parent SET id = 2` waits until `55P03`;
  - advisory case 4 (both SERIALIZABLE → `40001`);
  - manual wordings for SERIALIZABLE monitoring and unique violations (transaction-iso.html 19).
- READ UNCOMMITTED "other transactions'" wording.

Labs re-run (copies in /tmp/kb-review/work2-pg-tx/lab, Node 24.22.1 container, pg 8.22.0 from `pnpm install --offline`):
- `tx.mjs 19`: identical to `out/tx-19.txt`, apart from timings and process IDs.
- `locks.mjs 19` (fkKeyShare, uniqueInsertWait, onConflict, savepointReleasesLocks, forUpdateRecheck): identical apart from xid numbers and one leftover-table line in the original.
- `patterns.mjs upsertCounter`, two runs each on 19.0 and 17.12: always `n = 800` with no errors for the upsert, and `n = 200` with three `23505` for the naive counter. This is consistent with the doc's "200–216".
- Spot-checked numbers, all match the outputs:
  - 0.503 / 0.507 / 0.505 / 0.407 s;
  - `ON CONFLICT` 0.403–0.407 s;
  - `statement_timeout` 0.501–0.506 s;
  - `SIReadLock` page + relation per transaction;
  - `DO SELECT` (19 ok, 16–18 `42601`).

KB-13: 19 units removed, each replaced by corrected or extended text, with nothing correct lost. One sentence was dropped: the iso-page wording "could be read as including SET or LOCK TABLE …; the measurement below agrees with the list". The new "Neither list is complete" text supersedes it correctly. The old "Release savepoints" fix was wrong, as the measurements show.

**TT (statement-transition-tables.md):** 3 changed claims verified.
- The one-event error: `0A000` "transition tables cannot be specified for triggers with more than one event", for both `INSERT OR UPDATE` and `INSERT OR DELETE` on 18.7.
- `ON CONFLICT DO UPDATE` fires the `UPDATE` trigger with 1 row and the `INSERT` trigger with 2. This is confirmed by CREATE TRIGGER (18) as well.
- The `[^trigger]` cost sentence exists in the manual; see S2-7 for its context.
- The §4 command with the pinned digest (present locally): both `PASS` lines, exit 0.
- KB-13: the removed `[^create]` citation for cost was unsupported (the CREATE TRIGGER page has no cost statement). The removal is correct.

**VN (transactions-and-locks.md):** 3 changed claims verified.
- Snapshot list: correct, but incomplete (S2-3).
- Actors: correct; matches `core.sql`.
- `[^wal]` "success indication" wording: confirmed in runtime-config-wal (18).
- `core.sql` re-run on 18.7 and 19.0 (dblink): every `PASS`, including write skew (0 on call) and SERIALIZABLE `40001` (1 on call).
- KB-13 fine.
- VN and EN agree on every topic both docs cover:
  - READ UNCOMMITTED;
  - the per-statement snapshot at READ COMMITTED;
  - the start of the REPEATABLE READ snapshot;
  - write skew at REPEATABLE READ and SERIALIZABLE;
  - the retry rules for `40001`, `40P01`, `55P03` and `23505`;
  - lock-then-check at READ COMMITTED or SERIALIZABLE;
  - sequences and durability.

  The VN doc never claims READ COMMITTED cannot raise `40001`.

**Footnotes:** every `[^x]` used in each doc has a References entry. The new entries (`[^pg-update]`, `[^src-postgres]`, `[^rerun]` ×3) are well formed. The new EN URLs return HTTP 200 with matching titles. Local paths exist. No reference cites `/tmp` or a private identifier; the `/tmp` paths in TT §4 are inside the container command. The KB-14 order is correct: all external entries are Rank 1, with local entries last.

## Not checked
- No hot-standby recovery conflict was reproduced (source and manual only).
- `advisory.mjs`, `verify2.mjs` and `driver.mjs` were not re-run, and only 5 `locks.mjs` scenarios were. Nothing was re-run on 18.3 (`postgres:latest`).
- `idle_session_timeout` and two-phase commit: unchanged and not re-run.
- `pnpm run validate-docs-urls` was not run. The new URLs were checked one by one with curl.
- The GitHub blob URL for `pquery.c` (suggested in S2-3) returned 503 during the check, while the raw URL returned 200.

All `kbrev2-pg-tx-*` containers and the `kbrev2-pg-tx-net` network were removed. Scripts are in /tmp/kb-review/work2-pg-tx/.
