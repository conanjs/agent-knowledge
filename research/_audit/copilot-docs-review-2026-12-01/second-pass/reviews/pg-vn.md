# Second-pass review: pg-vn (10 Vietnamese PostgreSQL docs)

Repo: `<repo root>/knowledge/postgresql/`. Read-only; nothing in the repo was edited.
Runs: PostgreSQL 18.3 (`postgres:latest`) and 19.0 (`postgres:19`), containers `kbrev2-pg-vn-*` (removed after the runs). Scripts and outputs: `/tmp/kb-review/work2-pg-vn/` (`sql/*.sql`, `sql/*.sh`, `repl*.txt`, `lab/out{18,19}.txt`, `lab/err{18,19}.txt`).

## Findings (most severe first)

### F1 · `replication-and-recovery.md:42` · error · confidence high
**Text:** "khoảng 3 s sau truy vấn tiếp theo trên standby lỗi `40001` “canceling statement due to conflict with recovery” … Bật feedback thì `VACUUM` ở primary để lại 500 hàng chết “not yet removable”, vẫn cắt 3 trang trống cuối bảng, và truy vấn vẫn bị hủy với chi tiết “User was holding a relation lock for too long”."
**Problem:** Two parts of the lab account are wrong for the scenario described.
1. A `REPEATABLE READ` transaction that has read the table and is now idle is not "canceled at the next query": the server **terminates the connection** (FATAL). Only a session that is running a statement at that moment gets `ERROR: canceling statement …`. The general sentence "Replay chờ tối đa … rồi hủy truy vấn" has the same gap. The manual also says a lock conflict with an idle transaction terminates the session. This matters to an application: the pool has to drop the connection, not just retry on it.
2. With feedback on, the described steps (DELETE half, then VACUUM while the standby snapshot is open) give "500 dead but not yet removable", **0 pages truncated and no cancellation**. The standby transaction reads on and commits. The lock conflict only happens when VACUUM can actually remove the rows and truncate the empty tail pages, for example when the rows were deleted before the standby snapshot and feedback has caught up. The current text puts together "rows kept" and "3 pages truncated", and that does not reproduce. As written, it suggests feedback does not stop the cancellation in this scenario, which is misleading.

**Evidence:**
- Hot Standby manual (https://www.postgresql.org/docs/18/hot-standby.html, §26.4.2): "if the conflict is over a lock held by an idle transaction, the conflicting session is terminated". The same page says `hot_standby_feedback` "prevents VACUUM from removing recently-dead rows and so cleanup conflicts do not occur."
- `/tmp/kb-review/work2-pg-vn/repl18.txt`, `repl19.txt`, `repl2_*.txt` and `repl3_*.txt` show the same results on 18.3 and 19.0. The standby is a second postmaster with `max_standby_streaming_delay=2s`, the table has 1,000 rows, and autovacuum is off.
  - A, feedback off, idle RR session: VACUUM "truncated 18 to 9 pages". The standby client gets `FATAL: terminating connection due to conflict with recovery`, `DETAIL: User query might have needed to see row versions that must be removed.`, then "server closed the connection unexpectedly".
  - A2, feedback off, session inside `SELECT pg_sleep(6), count(*)`: `ERROR: canceling statement due to conflict with recovery` with the same detail, then ROLLBACK.
  - B, feedback on, same steps as the doc: "tuples: 0 removed, 1000 remain, 500 are dead but not yet removable", "pages: 0 removed". The standby's second query returns 1000 and the transaction commits.
  - B5, feedback on, rows deleted before the standby snapshot and a 12 s wait so feedback catches up: VACUUM "truncated 18 to 9 pages". The idle standby session gets `FATAL: terminating connection due to conflict with recovery`, `DETAIL: User was holding a relation lock for too long.`

**Fix:** replace from "Replay chờ tối đa" to the end of the paragraph with:
> Replay chờ tối đa `max_standby_streaming_delay` (mặc định 30 s) rồi hủy câu lệnh đang chạy; nếu session xung đột đang đứng yên trong transaction thì server **ngắt cả kết nối**. `hot_standby_feedback=on` (mặc định `off`) tránh xung đột do dọn dẹp, đổi lại primary giữ hàng chết lâu hơn; nó không tránh xung đột khóa. ✅[^hot][^repcfg] Lab review 18.3/19.0, standby đặt `max_standby_streaming_delay=2s`, bảng 1.000 hàng: transaction `REPEATABLE READ` trên standby đọc bảng rồi đứng yên; primary `DELETE` 500 hàng rồi `VACUUM` (cắt 18 → 9 trang). Khoảng 2 s sau, session standby bị ngắt: `FATAL: terminating connection due to conflict with recovery`, chi tiết “User query might have needed to see row versions that must be removed”. Nếu lúc đó session đang chạy một câu lệnh thì chỉ câu lệnh ấy bị hủy (`ERROR: canceling statement due to conflict with recovery`). Bật feedback, cùng kịch bản: `VACUUM` để lại 500 hàng chết “not yet removable”, không cắt trang, transaction trên standby đọc tiếp và commit. Nhưng nếu các hàng đã bị xóa trước snapshot của standby, `VACUUM` vẫn dọn và cắt các trang trống cuối bảng; khóa `ACCESS EXCLUSIVE` của bước cắt này vẫn ngắt session đang giữ khóa bảng (“User was holding a relation lock for too long”). Ứng dụng đọc trên replica cần bỏ kết nối đã bị ngắt, mở kết nối mới rồi retry, hoặc quay về primary. ✅[^rerun]

Also update the `[^rerun]` entry (line 90). Replace "một transaction `REPEATABLE READ` trên standby trong lúc primary `DELETE` + `VACUUM`, có và không có `hot_standby_feedback`" with:
> một transaction `REPEATABLE READ` trên standby (đứng yên, hoặc đang chạy `pg_sleep`) trong lúc primary `DELETE` + `VACUUM`, có và không có `hot_standby_feedback`; thêm một lần bật feedback mà hàng bị xóa trước snapshot của standby để `VACUUM` cắt trang cuối

### F2 · `pagination.md:80` · gap (conclusion not scoped) · confidence high
**Text:** "có `score <= s` thì nó thành `Index Cond` (4 buffer, cùng kết quả)."
**Problem:** The extra bound only moves the scan start to the beginning of the `score = s` group. The `score = s AND id > i` branch stays a `Filter`. A page that starts deep inside a large tie group therefore still re-reads the group from its start, which is OFFSET-like inside the group. The "4 buffer" result holds only because the test anchor `(7,2)` sits at the start of the score-7 group.
**Evidence:** Re-run on 18.3 and 19.0 (same table: 100,000 rows, `score = g % 50`, index `(tenant_id, score DESC, id ASC)`):
- Anchor `(7,2)`: OR-only gives `Rows Removed by Filter: 84000`, `Buffers … read=324` (325 in total). With `score <= 7`, `Index Cond: ((tenant_id = 1) AND (score <= 7))`, 4 buffers, same ids. This matches the doc.
- Anchor `(7,50007)` with `score <= 7`: `Rows Removed by Filter: 1001` (8 buffers).
- `score = 7 AND id > 50007`: `Index Cond: ((tenant_id = 1) AND (score = 7) AND (id > 50007))`, nothing filtered.

Outputs: `/tmp/kb-review/work2-pg-vn/sql/mix.sql`, re-run inline.

**Fix:** append to the cell, before the ✅:
> Vế `score = s AND id > i` vẫn là `Filter`: neo nằm sâu trong một nhóm cùng điểm vẫn đọc lại phần đầu nhóm (neo `(7,50007)`, nhóm 2.000 dòng: loại 1.001 dòng). Nếu nhóm bằng điểm lớn, đọc riêng `score = s AND id > i` (cả ba cột là `Index Cond`) rồi mới đọc tiếp `score < s`.

Add to `[^mixplan]`:
> Neo `(7,50007)` có `score <= 7` → `Rows Removed by Filter: 1001`; `score = 7 AND id > 50007` → `Index Cond: ((tenant_id = 1) AND (score = 7) AND (id > 50007))`.

### F3 · `specialist-sql.md:75` · gap (unmarked claim in a `verified` doc) · confidence high
**Text:** "Suy ra: không có bảo đảm \"tất cả hoặc không\" giữa các máy chủ; nếu lỗi xảy ra giữa các lần commit, một bên có thể đã commit còn bên kia thì không."
**Problem:** The sentence carries neither ✅ nor ⚠️, but the doc is `status: verified`. The manual does not state it; it only says that commits happen serially by default and that two-phase commit is not supported. The claim is true, and it can be verified.
**Evidence:** Lab on 18.3 and 19.0 (`/tmp/kb-review/work2-pg-vn/sql/fdw.sh`). Two databases `r1` and `r2` behind two `postgres_fdw` servers. Each table has a `UNIQUE … DEFERRABLE INITIALLY DEFERRED` constraint, so one remote `COMMIT TRANSACTION` fails.
- The local client gets `ERROR: duplicate key value violates unique constraint "u"`, `CONTEXT: remote SQL command: COMMIT TRANSACTION`.
- The other remote still kept its new row: on 18.3 in case 1 (`r1` had 1 row); on 19.0 in cases 2 and 3 (`r2` had the row). Which server commits first varies.
- Manual (https://www.postgresql.org/docs/18/postgres-fdw.html): "The remote transaction is committed or aborted when the local transaction commits or aborts" and "it is currently not supported by postgres_fdw to prepare the remote transaction for two-phase commit".

**Fix:** replace the "Suy ra: …" sentence with:
> Vì vậy không có bảo đảm "tất cả hoặc không" giữa các máy chủ. Lab review 18.3/19.0: hai database sau hai server `postgres_fdw`, ràng buộc unique `DEFERRABLE INITIALLY DEFERRED` làm một lệnh `COMMIT TRANSACTION` từ xa lỗi; client nhận `ERROR` (`CONTEXT: remote SQL command: COMMIT TRANSACTION`) nhưng máy chủ kia đã commit dòng mới. ✅[^rerun]

Update `[^rerun]` (line 95):
> Lần chạy trigger và `postgres_fdw`, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) và 19.0 (`postgres:19`), cụm Docker dùng một lần: (1) bảng 3 dòng có trigger `AFTER DELETE FOR EACH ROW` ghi vào bảng nhật ký; `DELETE` 1 dòng → 1 dòng nhật ký; `TRUNCATE` 2 dòng còn lại → vẫn 1; chèn 1 dòng, `SET session_replication_role = replica`, `DELETE` dòng đó → vẫn 1; sau `ALTER TABLE … ENABLE ALWAYS TRIGGER` → 2. (2) Hai database `r1`, `r2` sau hai server `postgres_fdw`, mỗi bảng có `UNIQUE … DEFERRABLE INITIALLY DEFERRED`; một transaction cục bộ ghi vào cả hai, một bên trùng khóa: `COMMIT` lỗi với `CONTEXT: remote SQL command: COMMIT TRANSACTION`, bên còn lại vẫn có dòng mới (thứ tự commit giữa hai server không cố định).

### F4 · `pagination.md:81` and `:107` · nit (understated scope) · confidence high
**Text:** "(trên 19.0 cả hai là `Index Cond`)"; the reference says "trên 19.0, truy vấn …".
**Problem:** The split works the same on 18.3, so a reader may wrongly conclude that 18 cannot do it.
**Evidence:** Re-run on 18.3 gives the same plans as 19.0. The scored part has `Index Cond: ((tenant_id = 1) AND (score <= 7))`; the null part has `Index Cond: ((tenant_id = 1) AND (score IS NULL) AND (id < 50000))`; the OR form removes 77000 rows on both. A union of the two split queries returns the same ids as the OR form (`split_same = t`).
**Fix:** "(trên 18.3 và 19.0 cả hai là `Index Cond`)". In `[^mixplan]`: "trên 18.3 và 19.0, truy vấn …".

### F5 · `specialist-sql.md:74` · nit (missing exception, same manual paragraph) · confidence high
**Text:** "trigger mặc định không chạy trong phiên `session_replication_role = replica` …"
**Problem:** The cited source also says that this mode turns off **all foreign-key checks**, a bigger risk than skipped triggers. It also leaves the exception implicit: triggers set to `ENABLE ALWAYS` still fire.
**Evidence:** https://www.postgresql.org/docs/18/runtime-config-client.html: "Since foreign keys are implemented as triggers, setting this parameter to replica also disables all foreign key checks". Lab on 18.3 and 19.0: after `ENABLE ALWAYS TRIGGER` the replica-mode delete logged a row (count 1 → 2).
**Fix:** after "…khi áp thay đổi." insert:
> Ở chế độ này kiểm tra khóa ngoại cũng tắt (khóa ngoại được cài bằng trigger); chỉ trigger đặt `ENABLE ALWAYS` hoặc `ENABLE REPLICA` vẫn chạy.

### F6 · `query-performance.md:70` · nit (Vietnamese and scope) · confidence medium
**Text:** "Để mặc định `auto`, chính câu lệnh này … so `generic_plans`/`custom_plans` và plan của lần thực thi thứ 6 trở đi."
**Problems:**
- "Để mặc định" reads as "in order to default"; it should be "Khi để mặc định".
- "Lần thực thi thứ 6" counts executions of the same prepared statement in one session. A driver may switch to a named prepared statement only after several calls, and `pg_prepared_statements` shows only the current session. PostgreSQL 19 adds per-query counts to `pg_stat_statements`.

**Evidence:**
- The numbers re-ran exactly on both versions: 5/0, then 6th execution `Index Scan using feed_pkey`, 5/1, `Rows Removed by Filter: 101188`, `shared hit=1023`.
- Release 19 (https://www.postgresql.org/docs/19/release-19.html): "Add generic and custom plan counts to pg_stat_statements". Columns `generic_plan_calls` and `custom_plan_calls` exist on 19.0 and are absent on 18.3.

**Fix:**
> Khi để mặc định `auto`, chính câu lệnh này chuyển sang plan generic `feed_pkey` ở lần `EXECUTE` thứ 6 trên cả 18.3 và 19.0 (`pg_prepared_statements`: `custom_plans` 5, `generic_plans` 1). Với tenant 2, plan đó loại 101.188 dòng (1.023 buffer) để trả 12. Khi truy vấn chỉ chậm sau vài lần chạy qua ứng dụng, so plan của lần thực thi thứ 6 trở đi **của cùng prepared statement trong cùng session**; `pg_prepared_statements` chỉ cho thấy session hiện tại, còn driver có thể chỉ chuyển sang prepared statement có tên sau vài lần gọi. PostgreSQL 19 thêm `generic_plan_calls`/`custom_plan_calls` vào `pg_stat_statements`. ✅[^prep][^autoplan]

Add the Release 19 reference if this is kept.

### F7 · `data-model-and-sql.md:77` · nit · confidence high
**Text:** "`INSERT INTO purchase AS existing ... WHERE existing.version < EXCLUDED.version` (cần alias `existing` cho bảng đích)"
**Problem:** The alias is needed only to use the name `existing`. Without an alias, the table name works. Also, `purchase` as defined in §1 has no `version` column.
**Evidence:** Re-run on 18.3 and 19.0: `… ON CONFLICT (k) DO UPDATE … WHERE ev.version < EXCLUDED.version` updated the row; the unaliased `existing.version` gives `missing FROM-clause entry for table "existing"`. PG19 INSERT doc: "have access to the existing row using the table's name (or an alias)".
**Fix:** replace the parenthesis with:
> (tên `existing` phải được khai báo làm alias; không có alias thì viết tên bảng, ví dụ `purchase.version`; mẫu giả định bảng có thêm cột `version`)

### F8 · `data-model-and-sql.md:30` · nit (scope) · confidence medium
**Text:** "đặt `NOT NULL` cho cả hai cột phía con … (`MATCH FULL` chỉ miễn khi mọi cột cùng null)"
**Problem:** The text does not say what to do when the reference is optional. `NOT NULL` is then not possible, and `MATCH FULL` is the tool. The facts are correct: on 18.3 and 19.0, MATCH SIMPLE accepted `(NULL,'nope')`, `(1,NULL)` and `(9,NULL)`; MATCH FULL rejected `(NULL,'nope')` with "MATCH FULL does not allow mixing of null and nonnull key values" and accepted `(NULL,NULL)`.
**Fix:**
> …và đặt `NOT NULL` cho cả hai cột phía con khi tham chiếu là bắt buộc: mặc định (`MATCH SIMPLE`) chỉ cần một cột tham chiếu null là dòng con không bị kiểm tra. Nếu tham chiếu được phép vắng, khai báo `MATCH FULL`: chỉ miễn kiểm khi mọi cột cùng null.

### F9 · `operations-and-migrations.md:31,34` · nit (cross-doc consistency) · confidence high
**Text:** the `transaction_timeout` row says "Giới hạn **toàn bộ** một transaction … quá hạn thì server **ngắt session**".
**Problem:** Neither this timeout nor `statement_timeout` bounds a commit that waits for a synchronous standby. `replication-and-recovery.md` §1 says so, but a reader of this table would assume the commit is bounded.
**Evidence:** Re-run on 18.3 and 19.0 with `synchronous_standby_names='*'` and the standby stopped. Under `statement_timeout=1000`, `transaction_timeout=1000`, and a `BEGIN … COMMIT` block with `transaction_timeout=1000`, the commit was still `wait_event=SyncRep` after 4 s. After `pg_cancel_backend` the client got `WARNING: canceling wait for synchronous replication … already committed locally` + `INSERT 0 1` / `COMMIT`, and the session stayed usable.
**Fix:** append to the `transaction_timeout` cell:
> Cả nó và `statement_timeout` đều không cắt việc commit đang chờ standby đồng bộ (xem [nhân bản](replication-and-recovery.md) §1).

### F10 · `replication-and-recovery.md:63` · nit (pre-existing; global rule on abbreviations) · confidence high
**Text:** "**RPO** = …; **RTO** = …"
**Problem:** The abbreviations are never spelled out.
**Fix:**
> **RPO** (*recovery point objective*) = …; **RTO** (*recovery time objective*) = …

### F11 · `research/postgresql/application-lab/verification.md:43` (outside the 10 docs, cited as `[^record]` by `reproduce-lab.md`) · nit · confidence high
**Problem:** It still says `LISTEN/NOTIFY` was only checked against the manual and not run. `queues-and-events.md:67` now reports a lab run of NOTIFY, so the record no longer matches the doc.
**Fix:** add a line, or leave it alone and accept that the record describes the first pass only.

## Verified

- **index.md:** 1 changed claim, the version scope of the English docs, checked against the `applies-to` of `locking-deep-dive.md`, `transactions-and-isolation-deep-dive.md`, `advisory-locks.md` and `statement-transition-tables.md`. KB-13 ok. Clean.
- **field-map.md:** 1 changed claim, the list of 19 differences. It matches the docs: WAIT and sequences are in replication, DO SELECT is in data-model. KB-13 ok, because the old "các khác biệt quan trọng" was an over-claim. Clean.
- **data-model-and-sql.md:**
  - 4 changed claims, all re-run on 18.3 and 19.0: MATCH SIMPLE/FULL, the CTE with `random()` staying a `CTE Scan` under `NOT MATERIALIZED`, `DO SELECT` (syntax error on 18; returns `id=1` on 19, requires `RETURNING` and a conflict target), and the alias.
  - Checked against the PG19 INSERT page and the Release 19 notes.
  - KB-13 ok: "không side effect" was replaced by the manual's own definition (no volatile functions).
  - F7, F8.
- **pagination.md:**
  - 3 changed claims. WITH HOLD was checked against the DECLARE manual ("rows represented by a held cursor are copied into a temporary file or memory area").
  - The token `.000000Z` matches the lab anchor: core.sql's `Index Cond` shows `'2026-01-01 01:23:20+00'`, `'50001'`.
  - The mixed-direction numbers re-ran exactly: 84000, 325 → 4 buffers, 77000. Multicolumn Indexes manual rule ok.
  - KB-13: replacing `.123456` lost the microsecond illustration, but the reason (match the lab row) is valid.
  - F2, F4.
- **query-performance.md:** 2 changed claims; the PREPARE rule and the 6th-execution switch re-ran with identical numbers on both versions. KB-13 ok. F6.
- **specialist-sql.md:** 4 changed claims. btree_gist comment ok. TRUNCATE and `session_replication_role` re-ran on both versions (+ ENABLE ALWAYS); `postgres_fdw` text matches the manual verbatim; the fdw inference was verified by a new lab. KB-13 ok. F3, F5.
- **queues-and-events.md:** 6 changed claims, all re-run on both versions and checked against the NOTIFY and LISTEN manual pages:
  - a/a/b in one transaction is delivered as a, b, and only after commit;
  - the same payload in two transactions is delivered twice;
  - a 7999-byte payload is ok, 8000 bytes gives `22023 payload string too long`;
  - with 64 queue pages and the listener in `BEGIN`, the server warns `01000 NOTIFY queue is 50% full` with "PID … among those with the oldest transactions", then `54000 too many notifications in the NOTIFY queue` at `PreCommit_Notify`;
  - outbox insert + `pg_notify` + COMMIT fails, and 0 outbox rows remain.

  KB-13 ok. Clean.
- **replication-and-recovery.md:**
  - Sync-wait paragraph (line 36): every sub-claim re-ran on both versions. With empty names, all modes return while replay is paused. With `'*'`, off/local/remote_write/on return and remote_apply waits in `SyncRep`. With the standby stopped, `local` returns while `on` waits in SyncRep despite either timeout. Cancel gives WARNING + `INSERT 0 1`.
  - The manual sentence "may never be completed" was confirmed.
  - The physical-row requirements and the RPO row were checked against warm-standby, continuous-archiving and failover.
  - Line 55 (unchanged) agrees with the PG19 "Replicating Sequences" page.
  - KB-13 ok. F1, F10.
- **operations-and-migrations.md:**
  - The `transaction_timeout` row was checked against the manual verbatim; defaults are 0 on both versions.
  - Lock levels re-ran: `AccessExclusiveLock` after `ADD … NOT VALID`, `ShareUpdateExclusiveLock` after VALIDATE.
  - Rewrite forms were checked against the ALTER TABLE 18 notes and re-run with `pg_relation_filenode`. Rewrite for `random()`, `clock_timestamp()`, identity, STORED and a domain with CHECK (with or without a default); no rewrite for `DEFAULT 5`, `now()`, VIRTUAL and plain nullable. `DEFAULT 5` still holds `AccessExclusiveLock`.
  - Slots: the physical slot has `xmin` when feedback is on, the logical slot has `catalog_xmin`, and the Routine Vacuuming manual names `age(xmin)`/`age(catalog_xmin)` and old prepared transactions.
  - KB-13 ok: the removed "Tách vấn đề giữ WAL do slot…" was misleading, since slots also hold rows.
  - §3.7 anchor in the isolation deep dive exists.
  - F9.
- **reproduce-lab.md:** I re-ran both pinned digests from a copy of the lab (only `--name` added). Both exit 0. Stdout `^PASS` = 51 / 52; stderr has 5 `NOTICE: PASS` lines each, so `2>&1 | grep -c PASS` = 56 / 57. The `feed` digest `110000:e3f2cf7b73f94a99d181754ecbf67d65` and the table milestones match. Clean (see F11 for its record file).
- **Footnotes, links and validator:**
  - In all 10 files every `[^x]` used is defined, there are no orphans or duplicates, and every local link exists.
  - No `/tmp` path or private identifier appears.
  - The new reference URLs (indexes-multicolumn, sql-truncate, runtime-config-client, 19/sql-insert, hot-standby, 19/release-19) return 200.
  - `validate-knowledge.mjs` passes, with 0 warnings in `postgresql/`.

## Not checked
- `pnpm run test-tools` and a fresh `--urls` run; I reused the 200 statuses from `/tmp/kb-review/url-status-new.txt` and WebFetch.
- The PG19 manual's wording for NOTIFY, hot standby and `transaction_timeout`; I read the 18 pages, and behaviour was re-run on 19.0.
- The 18 → 19 `postgres_fdw` READ ONLY propagation (Release 19). It does not change any sentence in these docs.
