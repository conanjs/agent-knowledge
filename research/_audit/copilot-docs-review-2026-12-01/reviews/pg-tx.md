# Review: pg-tx

Docs: `knowledge/postgresql/transactions-and-isolation-deep-dive.md` (EN), `knowledge/postgresql/transactions-and-locks.md` (VN), `knowledge/postgresql/statement-transition-tables.md` (TT).
Re-runs: 2026-12-01, containers `kbrev-pg-tx-*` on this Mac (arm64). Images: postgres:16 (16.13), postgres:17 (17.12), postgres:latest (18.3), postgres:18 (18.7), postgres:19 (19.0). Client: node-postgres 8.22.0, installed offline from the local npm cache. All containers removed.

### Findings (most severe first)

**F1** · EN:16, :59, :248, :305 · error · high
- **Claim:** at :16, "if the first commits, READ COMMITTED re-checks and acts on the new row version". At :59, `40001` is "raised at REPEATABLE READ and SERIALIZABLE". At :248, READ COMMITTED needs a retry loop "Not for serialization failures". At :305, READ COMMITTED has "No serialization failures from row conflicts".
- **What is true:**
  - READ COMMITTED also gets `40001` when a concurrent `UPDATE` moves the target row to another partition.
  - A query on a hot standby that conflicts with recovery gets `40001` at any isolation level.
- **Evidence:**
  - The UPDATE manual (https://www.postgresql.org/docs/19/sql-update.html, Notes) says: session 2's `UPDATE` or `DELETE` "will detect the row movement and raise a serialization failure error (which always returns with an SQLSTATE code '40001')".
  - Measured on 16.13, 17.12, 18.3 and 19.0. Session 1 ran `UPDATE pm SET part=2 WHERE id=1` on a list-partitioned table and committed after 1.5 s. Session 2, at READ COMMITTED, ran `UPDATE`, `DELETE` and `SELECT ... FOR UPDATE` on that row, and each got `ERROR: 40001: tuple to be locked was already moved to another partition due to concurrent update`.
  - The source at REL_19_0 (`src/backend/tcop/postgres.c`, `report_recovery_conflict`) reports "canceling statement due to conflict with recovery" with `ERRCODE_T_R_SERIALIZATION_FAILURE`.
- **Suggested fix:**
  - At :248: "Rarely: `40001` still comes from a row that a concurrent `UPDATE` moved to another partition, and from hot-standby queries cancelled by recovery; also retry `40P01` and any lock timeout you choose to retry."
  - At :305: "No serialization failures from ordinary row conflicts (cross-partition row moves still give `40001`)."
  - At :16, add "(except when the row was moved to another partition, which gives `40001`)".

**F2** · EN:81, :297 · error · high
- **Claim:** at :81, "up to 64 open subtransaction IDs are cached". At :297, the pitfall is "Overhead beyond 64 open subtransactions", and its fix is "Release savepoints, avoid per-row `EXCEPTION` blocks".
- **What is true:**
  - `RELEASE SAVEPOINT` does not shrink the per-backend subxid cache. Only `ROLLBACK TO SAVEPOINT` removes entries.
  - Only subtransactions that wrote (got an XID) count.
  - The manual's parenthetical "(not rolled back or released)" contradicts this measurement.
- **Evidence:** measured with `pg_stat_get_backend_subxact()` read from a second session, with the same results on 16.13, 17.12, 18.3 and 19.0:

  | Case | Result |
  |---|---|
  | 70 × `SAVEPOINT s; INSERT; RELEASE SAVEPOINT s` | `count=64 overflowed=t` |
  | 70 × `SAVEPOINT; INSERT; ROLLBACK TO SAVEPOINT; RELEASE` | `count=0 overflowed=f` |
  | 70 × `SAVEPOINT; SELECT 1; RELEASE` | `count=0 overflowed=f` |
  | 70 PL/pgSQL `EXCEPTION` blocks that insert | `count=64 overflowed=t` |
  | 64 × `SAVEPOINT; INSERT; RELEASE` | `count=64 overflowed=f` |

  The subxacts manual page (https://www.postgresql.org/docs/19/subxacts.html) says "Up to 64 open subxids are cached ... The more subtransactions each transaction keeps open (not rolled back or released)".
  - Version detail: from 17, the `pg_subtrans` cache size is configurable. `subtransaction_buffers` is 32 × 8 kB on 17 and 19 and absent on 16.
- **Suggested fix:**
  - At :297: "Many writing savepoints or `EXCEPTION` blocks in one transaction | Once more than 64 subtransactions have written (got a subxid), the backend's subxid cache overflows and other sessions must look up `pg_subtrans`. Measured on 16.13–19.0: `RELEASE SAVEPOINT` does not shrink the count; `ROLLBACK TO SAVEPOINT` does | Keep writing subtransactions per transaction under 64 (smaller transactions, no per-row `EXCEPTION` blocks); releasing savepoints does not help."
  - At :81: "up to 64 subxids (subtransactions that wrote and were not rolled back; measured: released ones still count) ...".

**F3** · EN:101, :244, :280 (also VN:37; advisory-locks.md §5 repeats it) · gap · high
- **Claim:** REPEATABLE READ and SERIALIZABLE take the snapshot "at the start of the first query or data-modification statement (`SELECT`, `INSERT`, `UPDATE`, `DELETE` or `MERGE`)", and "the measurement below agrees with the list".
- **What is true:**
  - The list is not exhaustive. Many other statements also freeze the snapshot.
  - Only transaction control, `SET`/`SHOW`, `LOCK TABLE`, `SAVEPOINT`, `SET TRANSACTION` and `LISTEN`/`NOTIFY` left it unfrozen in the measurement.
  - The lab tested only `SET`, `LOCK TABLE` and `SELECT 1`.
- **Evidence:** measured on 16.13, 17.12 and 19.0. Each run was `BEGIN ISOLATION LEVEL REPEATABLE READ; <stmt>`, then another session committed an `UPDATE`, then `SELECT`.
  - Frozen by: `COPY (SELECT 1) TO STDOUT`, `DO $$ BEGIN END $$`, `CREATE TEMP TABLE`, `PREPARE p1 AS SELECT 1`, `DECLARE c CURSOR FOR SELECT 1`, `EXPLAIN SELECT 1`, `VALUES (1)`.
  - Not frozen by: `SET LOCAL`, `SHOW`, `LOCK TABLE`, `SAVEPOINT`, `SET TRANSACTION READ ONLY`, `LISTEN`, `NOTIFY`.
- **Suggested fix:**
  - At :101: "REPEATABLE READ and SERIALIZABLE take theirs at the first statement that is not transaction control, `SET`/`SHOW`, `LOCK TABLE`, `SAVEPOINT` or `LISTEN`/`NOTIFY`. Measured: `COPY`, `DO`, `CREATE TEMP TABLE`, `PREPARE`, `DECLARE`, `EXPLAIN` and `VALUES` froze it just as `SELECT` does. The manual's list (`SELECT`, `INSERT`, `UPDATE`, `DELETE`, `MERGE`) names the common cases."
  - At VN:37: "Theo ảnh chụp ở câu lệnh đầu tiên không thuộc nhóm điều khiển giao dịch, `SET`/`SHOW`, `LOCK TABLE`, `SAVEPOINT`, `LISTEN`/`NOTIFY` (đo được: `COPY`, `DO`, `CREATE`, `PREPARE`, `DECLARE`, `EXPLAIN` cũng chốt ảnh), **không phải** thời điểm gửi `BEGIN`."

**F4** · EN:119 · error · high
- **Claim:** in the row "commits a change or delete", REPEATABLE READ/SERIALIZABLE "Fails: 'could not serialize access due to concurrent update' (`40001`)".
- **What is true:** when the other transaction deleted the row, `UPDATE`/`DELETE` fails with "could not serialize access due to concurrent delete".
- **Evidence:**
  - Measured on 16.13, 17.12, 18.3 and 19.0, at both REPEATABLE READ and SERIALIZABLE: `UPDATE acct ... WHERE id=1` after another transaction committed `DELETE ... WHERE id=1` gave `ERROR: 40001: could not serialize access due to concurrent delete`.
  - For `SELECT ... FOR UPDATE` the message was "concurrent update" on 16–18 and "concurrent delete" on 19.0.
- **Suggested fix:** "Fails with `40001`: 'could not serialize access due to concurrent update', or '... due to concurrent delete' when the other transaction deleted the row."

**F5** · EN:152 · gap · high
- **Claim:** "Unique-constraint violations between overlapping serializable transactions can still occur even after checking that the key is absent".
- **What is true:** the doc drops the manual's condition. When *all* serializable inserters check first, the loser gets `40001`. A `23505` appears when some transaction inserts without checking.
- **Evidence:**
  - Manual (https://www.postgresql.org/docs/19/transaction-iso.html): "This can be avoided by making sure that *all* Serializable transactions that insert potentially conflicting keys explicitly check if they can do so first."
  - Measured on 16.13 and 19.0:

    | Case | Result |
    |---|---|
    | Both transactions `SELECT` the key, then `INSERT` it | `40001` "read/write dependencies ... Canceled on identification as a pivot, during write" |
    | Only the second transaction checks | `23505` |
    | Neither checks | `23505` |
- **Suggested fix:** "If every serializable transaction checks that a key is absent before inserting it, the loser gets `40001` (measured on 16.13 and 19.0); a `23505` can still appear when some serializable transaction inserts the key without checking first, so the manual advises that all of them check."

**F6** · TT:55 · gap · high
- **Claim:** "Foreign-key cascades, several events, or partitioned tables | Do not generalise 'one statement = one batch' ...".
- **What is true:**
  - A trigger with transition tables cannot name more than one event at all.
  - With `INSERT ... ON CONFLICT DO UPDATE`, the `INSERT` trigger and the `UPDATE` trigger each see only their own rows.
- **Evidence:**
  - CREATE TRIGGER (https://www.postgresql.org/docs/18/sql-createtrigger.html): "Multiple events can be specified using `OR`, except when transition relations are requested."
  - On 18.7, `CREATE TRIGGER t1 AFTER INSERT OR UPDATE ON tt REFERENCING NEW TABLE AS nt ...` failed with `ERROR: transition tables cannot be specified for triggers with more than one event`.
  - An upsert of 3 rows (1 conflicting) fired `t8u UPDATE rows=1` and `t8i INSERT rows=2`.
- **Suggested fix:** "Several events: a trigger with transition tables can name only one event (`INSERT OR UPDATE ... REFERENCING` is rejected); one `INSERT ... ON CONFLICT DO UPDATE` fires the `INSERT` and `UPDATE` triggers separately, each seeing only its own rows."

**F7** · EN:140 · nit · high
- **Claim:** SERIALIZABLE monitors "for read/write dependency patterns that no one-at-a-time order could produce; when it sees one, it fails a transaction".
- **What is true:**
  - Serializable Snapshot Isolation (SSI) fails on patterns that *could* cause an anomaly, so it also fails some schedules that have a serial order (false positives).
  - The manual says "detection of the conditions which could cause a serialization anomaly will trigger a serialization failure".
- **Evidence:**
  - Measured on 17.12, on a table with no index and 4 rows. T1 read `id=1` and updated `id=2`; T2 read `id=3` and updated `id=4`.
  - The reads and writes were disjoint, yet T2's `COMMIT` failed with `40001` "Canceled on identification as a pivot, during commit attempt". The cause was the relation-level `SIReadLock`s from sequential scans.
- **Suggested fix:** "...monitoring for read/write dependency patterns that could produce an anomaly; when it sees one it fails a transaction with `40001`, sometimes even when a serial order existed (for example after sequential scans, which lock the whole relation)."

**F8** · TT:53 · gap · medium
- **Claim:** "Very large batches | Transition data and the aggregation cost something ... ✅[^create]".
- **What is true:** the CREATE TRIGGER page contains no statement about cost. The trigger-definition page has the relevant one: "the BEFORE case is more efficient, since the information about the operation doesn't have to be saved until end of statement".
- **Evidence:** read https://www.postgresql.org/docs/18/sql-createtrigger.html in full (no cost or performance sentence about transition relations). Read https://www.postgresql.org/docs/18/trigger-definition.html.
- **Suggested fix:** "Transition rows are kept until the end of the statement ✅[^trigger]; measure the same batch with and without the trigger, since a two-row example says nothing about throughput."

**F9** · EN:220 · nit · high
- **Claim:** the naive read-then-write run "gave `n = 200` instead of 800 and three `23505` errors", with "Same results on all four versions".
- **What is true:** the exact numbers vary from run to run.
- **Evidence:** a rerun of `patterns.mjs upsertCounter` gave:
  - n = 204 (16.13), 207 (17.12), 203 (18.3) and 216 (19.0);
  - `23505` counts of 3, 1, 3 and 3;
  - three more runs on 17.12 gave n = 200, 200 and 205.

  The `ON CONFLICT` total was exactly 800 every time.
- **Suggested fix:** "...gave `n = 200` with three `23505` errors in the recorded run (a rerun gave 200–216 and one to three errors), far below 800."

**F10** · EN:26 · nit · high
- **Claim:**
  - "the start of a `SERIALIZABLE READ ONLY DEFERRABLE` transaction" waits;
  - "Among plain writes, waits came from ... or deleting a parent row that an uncommitted insert referenced".
- **What is true:**
  - The deferrable wait happens at the first query, not at `BEGIN`. The doc's own lab shows `BEGIN` returning in 0.000 s and the `SELECT` waiting 0.710 s; :269 says "before its first read".
  - Changing the parent's key also waited.
- **Evidence:**
  - `out/tx-17.txt` deferrable scenario.
  - `out/locks-17.txt` fkKeyShare: `UPDATE parent SET id = 2 WHERE id = 1 -> ERROR 55P03 ... (0.306s)`, reproduced.
- **Suggested fix:** "...or deleting, or changing the key of, a parent row ...; and the first query of a `SERIALIZABLE READ ONLY DEFERRABLE` transaction (§3.5)."

**F11** · EN:110, :294 · nit (contradiction with advisory-locks.md:208) · medium
- **Claim:** "the advisory 'lock, then check' pattern needs READ COMMITTED".
- **What is true:**
  - advisory-locks.md (:46, :187, :208) and the lab (`out/advisory-17.txt` case 4) show that SERIALIZABLE for every writer also prevents the race: one writer got `40001` and must retry.
  - :150 of EN itself cites this table.
- **Suggested fix:** "...needs READ COMMITTED, or SERIALIZABLE for every writer with retries ([advisory-locks.md](advisory-locks.md))."

**F12** · EN:296–298, §3.9 · nit · high
- **Claim:** the fix for long-lived transactions is "`idle_in_transaction_session_timeout`, `transaction_timeout` (17+)". The next row covers forgotten prepared transactions.
- **What is true:** the manual says, under `transaction_timeout`: "Prepared transactions are not subject to this timeout."
- **Evidence:** https://www.postgresql.org/docs/19/runtime-config-client.html.
- **Suggested fix:** add to §3.9: "`transaction_timeout` does not apply to prepared transactions ✅[^pg-client], so nothing ends a forgotten one except `COMMIT PREPARED` or `ROLLBACK PREPARED`."

**F13** · VN:65 · gap · medium
- **Claim:** "Khi mất phản hồi ngay lúc commit, ứng dụng không thể kết luận chắc là thất bại ... ✅[^tx][^codes]".
- **What is true:** the claim is reasonable, but neither cited page says it. The tutorial does not mention it. The error-code appendix only lists names, for example `08007 transaction_resolution_unknown`.
- **Suggested fix:** "Khi mất phản hồi ngay lúc commit, kết quả là không xác định: giao dịch có thể đã commit. Đây là suy luận từ việc server commit trước khi gửi phản hồi, không phải câu trích từ manual; dùng khóa yêu cầu để tra kết quả thay vì lặp side effect."

**F14** · EN:341 vs research README · nit · high
- The EN lab note says "2026-11-30 17:46–18:35 UTC". The README and advisory-locks [^24] say "17:46–18:20 UTC".
- README "How to run" has `img=postgres:$v; [ $v = 18 ] && img=postgres:18`, a no-op that starts `postgres:18`. On this machine that tag is 18.7, not the 18.3 (`postgres:latest`) that the docs report.
- **Suggested fix:**
  - Align the time window in one place.
  - In the README, use `[ $v = 18 ] && img=postgres:latest` or pin the 18.3 digest `postgres@sha256:69e8582b781cb44fa4557b98ed586fe68361e320d9b12f9707494335634f4f3d`.

**F15** · VN:42 · nit · medium
- **Claim:** "A đọc và ghi hàng 1; B đọc và ghi hàng 2".
- **What is true:** each session counts both rows (`count(*) WHERE on_call`) and writes one row. The write skew needs exactly this overlap in reads, which the step table on the next lines shows.
- **Suggested fix:** "A đếm cả hai hàng rồi ghi hàng 1; B đếm cả hai hàng rồi ghi hàng 2."

**F16** · EN:270 · nit · high
- **Claim:** "READ UNCOMMITTED never shows uncommitted data".
- **What is true:** a transaction always sees its own uncommitted changes.
- **Suggested fix:** "READ UNCOMMITTED never shows other transactions' uncommitted data."

Contradictions between VN and EN: none found on overlapping points. Both agree on:
- READ UNCOMMITTED = READ COMMITTED;
- the snapshot per statement or per transaction, not at `BEGIN`;
- REPEATABLE READ has no phantoms but allows write skew;
- SERIALIZABLE `40001` at the second commit;
- retry advice for `40001`/`40P01`/`23505`/`55P03`;
- lock-then-check at READ COMMITTED;
- sequences and durability.

Both share the narrow snapshot list (F3). With locking-deep-dive.md there is no contradiction. Its :24 lists `ACCESS EXCLUSIVE` as the only case where a read waits; EN adds the `DEFERRABLE` wait, which is a snapshot wait, not a lock.

### Checked and correct

**EN, about 110 claims checked.**

Labs re-run on 16.13, 17.12, 18.3 and 19.0:
- `tx.mjs` (all scenarios): match. Only process IDs and timings differ, within 1–6 ms.
- `patterns.mjs`: match, except the naive counter (F9) and the queue job order, which is not claimed.
- `locks.mjs onConflict,forUpdateRecheck,uniqueInsertWait,fkKeyShare,savepointReleasesLocks`: match.
- `verify2.mjs` and `artifact.mjs` on 17.12: match.
- `patterns.mjs` two-phase commit on a 17.12 container with `max_prepared_transactions=5`: match.

Confirmed:
- **Aborted transaction:** `25P02` and its text; `idle in transaction (aborted)`; `COMMIT` returns tag `ROLLBACK`. The COMMIT manual confirms: "identical to that of ROLLBACK, including the command tag output".
- **Savepoint artifact:** the table ends as {1,3}.
- **Multi-statement message:** it rolls back as one, and `SAVEPOINT` inside it fails with `25P01` "SAVEPOINT can only be used in transaction blocks". The manual says so too.
- **READ UNCOMMITTED:** read 100, not 999.
- **Isolation runs:**
  - READ COMMITTED read 100 then 200, and the count went 3 then 4. REPEATABLE READ stayed stable.
  - Write skew: REPEATABLE READ ended with both doctors off call; SERIALIZABLE failed the second `COMMIT` with `40001`.
- **REPEATABLE READ snapshot-start table:** 111 / 222 / 444 / 222.
- **Lost-update variants:** waits of 0.503, 0.507, 0.505 and 0.407 s on 17.12, with finals 110, 120, `40001` and `UPDATE 0`.
- **The `website.hits` example:** `DELETE 0`, final rows [10,11].
- **`FOR UPDATE ... LIMIT 1`:** row 2 at READ COMMITTED, `40001` at REPEATABLE READ.
- **`ON CONFLICT`:**
  - DO NOTHING at READ COMMITTED: `INSERT 0` after 0.403–0.407 s. DO UPDATE: `n = 2`.
  - Both give `40001` at REPEATABLE READ.
  - `DO SELECT`: 19.0 returned the row; 16–18 gave `42601`.
  - `DO SELECT` without `RETURNING` on 19.0: "ON CONFLICT DO SELECT requires a RETURNING clause".
  - Newly measured on 19.0: `DO SELECT` against an uncommitted conflicting row waited (0.67 s) and returned the committed row (n=7), or inserted its own row (n=50) when the other transaction rolled back. This matches the manual.
  - 4 sessions × 200 upserts gave exactly 800.
- **SERIALIZABLE:** `SIReadLock`s were one page-level and one relation-level per session. The `mytab` example ended with 6 rows at REPEATABLE READ and 5 at SERIALIZABLE, with the reason-code text.
- **Deferrable reader:** waited 0.709–0.711 s; the blocking process was the writer; the wait event was `IPC`/`SafeSnapshot`.
- **Sequences:** 1, 2, 3.
- **Timeouts:**
  - `statement_timeout`: `57014` after 0.501–0.506 s, then `25P02`.
  - `idle_in_transaction_session_timeout`: `25P03` with its text.
  - `transaction_timeout`: `25P04` with its text; `42704` on 16; node-postgres reports "not queryable".
  - All timeouts default to 0.
- **NOTIFY:** `a`,`a`,`b` arrived as `a`,`b`; a rolled-back notification never arrived; `LISTEN` takes effect at commit; 7999 bytes were delivered and 8000 bytes failed with `22023`.
- **Two-phase commit:** `55000` "prepared transactions are disabled"; prepared locks held with a NULL process ID; `55P03`; `COMMIT PREPARED` releases them.
- **Read-only transaction:** `25006`.

Manual pages read:
- COMMIT; subxacts; transaction-iso, including the `DO SELECT` paragraph and the unique-violation text; applevel-consistency; mvcc-serialization-failure-handling; mvcc-caveats, including `REPACK (CONCURRENTLY)` and the REPEATABLE READ maximum on hot standby; protocol-flow; runtime-config-client; sql-prepare-transaction; sql-insert; sql-notify; xact-locking; transaction-id (67.1); functions-sequence (9.18).
- Release 19, released 2026-11-19: `DO SELECT`, and `NOTIFY` waking only listening backends.
- `docs/19/release-17.html`: exists and backs `transaction_timeout`.

**VN, about 25 claims checked.**
- Re-ran `application-lab/core.sql` on 18.3 and 19.0 in fresh `--network none` containers: all 27 PASS lines appeared on both. They include REPEATABLE READ write skew ending at 0 on call, SERIALIZABLE `40001` at B's commit leaving 1 on call, `SKIP LOCKED` claiming job 2, and the inbox giving one effect.
- The level table, the mechanism table and the error-code guidance agree with the manual (`40001`, `40P01`, `55P03` for `NOWAIT`/`lock_timeout` as measured in the locks lab, `23505`) and with EN.

**TT, all claims checked.**
- Re-ran `statement-transition.sql` with the doc's exact command on `postgres:18@sha256:64c8b0d…` (18.7), exit 0.
- Output: `UPDATE 2`/`0`/`1`, `PASS update-two=(2,6) update-none=(0,0) update-same=(1,0)` and `PASS rollback removes both base update and fourth batch`. This matches the table.
- Restrictions confirmed on 18.7:
  - column list: "transition tables cannot be specified for triggers with column lists";
  - `BEFORE`: "transition table name can only be specified for an AFTER trigger";
  - constraint trigger with `REFERENCING`: syntax error;
  - `TRUNCATE`: "not supported";
  - `OLD TABLE` on an `INSERT` trigger: rejected;
  - a statement-level trigger on a partitioned parent saw rows from both partitions (rows=3);
  - `ROW` triggers with transition tables are rejected on partitions and on partitioned tables.
- The zero-row statement firing, `sum` of an empty set being `NULL`, `NEW`/`OLD` being null in statement triggers, and the `VOLATILE` rule all match the cited pages.

### Not checked
- The TypeORM half of `driver.mjs`: `typeorm` 0.3.31's dependency tree is not in the local npm cache (`npm install --offline` failed with ENOTCACHED on `brace-expansion`). The node-postgres `25P02`/`55P03` behaviour was confirmed through `tx.mjs`/`locks.mjs` and the saved `out/driver-*.txt`.
- Not measured by the docs, and not re-run here:
  - `idle_session_timeout`;
  - asynchronous-commit crash loss;
  - `TRUNCATE`/`REPACK` MVCC-unsafety;
  - catalog visibility;
  - the hot-standby limits (checked against the manual and source only);
  - the split of transition sets under foreign-key cascades (manual only).
- The 4 ms / 2 ms timing spreads were compared against the saved outputs and one rerun only.
