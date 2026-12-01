# Review report — group `pg-ops`

Docs: `knowledge/postgresql/queues-and-events.md`, `replication-and-recovery.md`, `operations-and-migrations.md`, `reproduce-lab.md`, `index.md` (repo `<repo root>`, read-only).
Work dir: `/tmp/kb-review/work-pg-ops/` (lab copy, extra scripts under `scripts/`, outputs `out18.txt`, `out19.txt`, `repl18.txt`, `repl19.txt`, `sql18.txt`, `sql19.txt`, `notify18.txt`, `notify19.txt`).
Images: `postgres@sha256:69e8582b…` = `postgres:latest` (18.3), `postgres@sha256:4ea94de5…` = `postgres:19` (19.0). All `kbrev-pg-ops-*` containers and the `kbrev-pg-ops-net` network were removed at the end.

## Findings (most severe first)

**F1** · `operations-and-migrations.md:74` · **error** · confidence high
- **Claim:** in the row "Ghi ít nhưng tuổi transaction ID cao": "Tách vấn đề giữ WAL do slot khỏi giữ hàng cũ do snapshot."
- **What is true:** replication slots do more than retain WAL. They also hold back row cleanup and freezing:
  - a logical slot holds `catalog_xmin`;
  - a physical slot whose standby runs `hot_standby_feedback=on` holds `xmin`.

  The manual's wraparound recovery steps name old slots as a cause of high XID age. Splitting "slot = WAL" from "snapshot = rows" in this row points the reader away from a documented cause.
- **Evidence:**
  - https://www.postgresql.org/docs/18/routine-vacuuming.html §24.1.5, step 3: "Drop any old replication slots. Use pg_replication_slots to find slots where age(xmin) or age(catalog_xmin) is large."
  - My run on 18.3, same on 19.0. `pg_replication_slots` showed `cdc_probe|logical||786` (catalog_xmin 786) and `sb1|physical|786|` (xmin 786, after the standby set `hot_standby_feedback=on`).
  - Primary `VACUUM (VERBOSE)`: with feedback off, `tuples: 500 removed`; with feedback on, `tuples: 0 removed, 1000 remain, 500 are dead but not yet removable`.
- **Suggested fix:** "Ngoài transaction/snapshot mở lâu và prepared transaction, replication slot cũ cũng giữ `xmin`/`catalog_xmin` (logical slot, hoặc physical slot của standby bật `hot_standby_feedback`), nên vừa giữ WAL vừa cản dọn hàng và freezing; kiểm `age(xmin)`, `age(catalog_xmin)` trong `pg_replication_slots`."

**F2** · `queues-and-events.md:65` · **gap** · confidence high
- **Claim:** "`NOTIFY` làm chuông cửa, không làm hộp thư …" ✅[^listen][^notify]. The paragraph never gives NOTIFY's limits or its failure mode.
- **What is true:**
  - The payload must be shorter than 8000 bytes in the default configuration.
  - The notification queue (8 GB in a standard installation) is not cleaned up while a session that ran `LISTEN` stays inside a transaction. When the queue is full, "transactions calling NOTIFY will fail at commit".
  - So if `NOTIFY`/`pg_notify` runs in the same transaction as the outbox insert, which is the natural "doorbell" design, a stuck listener makes the **business commit** fail.
  - LISTEN registrations live in the session; they are cleared when the session ends (sql-listen).
- **Evidence:**
  - https://www.postgresql.org/docs/18/sql-notify.html: "If this queue becomes full, transactions calling NOTIFY will fail at commit … no cleanup can take place if a session executes LISTEN and then enters a transaction for a very long time"; "must be shorter than 8000 bytes".
  - My run on 18.3 and 19.0 with `-c max_notify_queue_pages=64`, a dblink listener `LISTEN ch; BEGIN; SELECT 1`, then about 300 autocommit `pg_notify('ch', repeat('x',7990))`:
    - `WARNING: 01000: NOTIFY queue is 50% full … HINT: The NOTIFY queue cannot be emptied until that process ends its current transaction.`
    - then `ERROR: 54000: too many notifications in the NOTIFY queue` (`PreCommit_Notify`).
    - Then `BEGIN; INSERT INTO outbox_n VALUES (4); SELECT pg_notify('ch','wake'); COMMIT;` failed at `COMMIT` with 54000, and row 4 was absent.
    - After the listener committed, `pg_notification_queue_usage()` went back to 0.
  - Payload: 7999 bytes was accepted; 8000 bytes gave `ERROR: 22023: payload string too long`.
- **Suggested fix:** "Payload phải ngắn hơn 8000 byte (cấu hình mặc định). Hàng đợi thông báo (8 GB mặc định) không được dọn khi một session đã `LISTEN` giữ transaction mở lâu; khi đầy, mọi transaction gọi `NOTIFY` thất bại lúc `COMMIT` (SQLSTATE 54000), nên nếu `NOTIFY` nằm cùng transaction với outbox thì chính giao dịch nghiệp vụ bị rollback. Listener cần một kết nối riêng ở chế độ session và không giữ transaction mở; theo dõi `pg_notification_queue_usage()`."

**F3** · `replication-and-recovery.md:59` · **gap** (cited source does not back the claim, and the RPO per setup is missing) · confidence high
- **Claim:** "Xác định **RPO** = lượng dữ liệu theo thời gian được phép mất; **RTO** = thời gian chấp nhận gián đoạn …" ✅[^pitr][^fail].
- **What is true:** neither cited page defines RPO or RTO; the terms do not appear on either page. The doc also never says what data loss each setup allows, although the manual does:
  - asynchronous streaming: loss "proportional to the replication delay at the time of failover";
  - `synchronous_commit=on` with a synchronous standby: a committed transaction is lost only if the primary and all synchronous standbys suffer storage corruption;
  - archive/PITR: only completed WAL segments are archived, and `archive_timeout` bounds how old the unarchived data can be.
- **Evidence:**
  - Opened https://www.postgresql.org/docs/18/continuous-archiving.html and https://www.postgresql.org/docs/18/warm-standby-failover.html: no "RPO", "RTO", "recovery point objective" or "recovery time objective".
  - https://www.postgresql.org/docs/18/warm-standby.html §26.2.8: "The amount of data loss is proportional to the replication delay at the time of failover."
  - runtime-config-wal: `on` "ensures the transaction will not be lost unless both the primary and all synchronous standbys suffer corruption of their database storage."
  - continuous-archiving: "To put a limit on how old unarchived data can be, you can set archive_timeout …"
- **Suggested fix:** remove the ✅ from the definitions (they are the doc's own terms) and add: "Mức mất dữ liệu theo cấu hình: streaming bất đồng bộ mất phần giao dịch chưa tới standby, tỷ lệ với độ trễ lúc failover; `synchronous_commit=on` với standby đồng bộ không mất giao dịch đã xác nhận trừ khi cả primary và mọi standby đồng bộ hỏng lưu trữ; PITR từ kho WAL mất phần WAL chưa được lưu, giới hạn bởi `archive_timeout` và độ trễ archive."

**F4** · `replication-and-recovery.md:44` (also §1 at :38) · **gap** · confidence high
- **Claim:** physical streaming suits "Dự phòng và tải đọc". The read-after-write design reads on the standby.
- **What is true:** queries on a hot standby can be cancelled by replay conflicts:
  - vacuum cleanup records;
  - `ACCESS EXCLUSIVE` locks, including the truncation lock taken by `VACUUM`.

  The settings involved:
  - `max_standby_streaming_delay` (default 30 s) caps how long replay waits before cancelling conflicting queries.
  - `hot_standby_feedback` (default off) avoids only the cleanup conflicts, at the price of bloat on the primary. It does not avoid lock conflicts.
- **Evidence:**
  - https://www.postgresql.org/docs/18/hot-standby.html §26.4.2 (causes; hot_standby_feedback "may result in undesirable table bloat"). https://www.postgresql.org/docs/18/runtime-config-replication.html: "The default is 30 seconds"; hot_standby_feedback "default value is off".
  - My run, standby container on a private network with `max_standby_streaming_delay=2s`. A `REPEATABLE READ` read on the standby, then primary `DELETE` + `VACUUM`. About 3 s later: `ERROR: 40001: canceling statement due to conflict with recovery / DETAIL: User query might have needed to see row versions that must be removed.`
  - With `hot_standby_feedback=on`: the primary kept "500 are dead but not yet removable", and the standby query was still cancelled with `DETAIL: User was holding a relation lock for too long.`
  - Identical on 18.3 and 19.0.
- **Suggested fix:** "Truy vấn trên hot standby có thể bị hủy (SQLSTATE 40001, `conflict with recovery`) khi replay gặp bản ghi dọn dẹp của VACUUM hoặc khóa `ACCESS EXCLUSIVE`; `max_standby_streaming_delay` (mặc định 30 s) quyết định replay chờ bao lâu, `hot_standby_feedback=on` chỉ tránh xung đột do dọn dẹp và đổi lại làm phình bảng ở primary. Ứng dụng đọc trên replica phải retry."

**F5** · `replication-and-recovery.md:31–32` · **gap** · confidence high
- **Claim:** "Thiếu đủ standby đồng bộ theo cấu hình có thể làm commit chờ."
- **What is true:**
  - `statement_timeout` and `transaction_timeout` do not end this wait.
  - Cancelling the backend (`pg_cancel_backend`, or a client cancel) only stops the waiting. The transaction is already committed locally, and the client receives a WARNING plus a success tag.
  - A timeout or cancel on the client therefore cannot be read as "not committed".
- **Evidence:** my runs on 18.3 and 19.0, with the primary set to `synchronous_standby_names='*'`.
  - Standby replay paused, `synchronous_commit=remote_apply`; and, separately, standby stopped, `synchronous_commit=on` with `statement_timeout=1s`, then with `transaction_timeout=1s`. After 4 s the backend was still at `wait_event=SyncRep`.
  - `pg_cancel_backend` then gave `WARNING: canceling wait for synchronous replication due to user request / DETAIL: The transaction has already committed locally, but might not have been replicated to the standby.` followed by `INSERT 0 1`, and the row was visible on the primary.
  - Controls: `local`, `remote_write` and `on` with replay paused returned at once, and the standby still showed 0 rows. With `synchronous_standby_names` empty, all four non-`off` modes returned while replay was paused. Both controls confirm lines 28–34.
- **Suggested fix:** "Lúc chờ standby đồng bộ ở bước commit, `statement_timeout` và `transaction_timeout` không cắt được (đã đo trên 18.3 và 19.0); hủy backend chỉ dừng chờ, transaction đã commit cục bộ và client nhận WARNING kèm thông báo thành công, nên không được coi lần hủy/timeout đó là chưa ghi."

**F6** · `operations-and-migrations.md:28–33` · **gap** · confidence high
- **Claim:** the timeout table has `statement_timeout`, `lock_timeout` and `idle_in_transaction_session_timeout`. It says `lock_timeout` is "không phải tổng thời gian transaction" but gives no setting that does cap the transaction.
- **What is true:**
  - `transaction_timeout` (PostgreSQL 17+, default 0) terminates a session whose transaction runs longer than the limit, for both explicit and single-statement transactions.
  - `idle_session_timeout` exists too; the manual warns against it behind connection poolers.
  - `transactions-and-isolation-deep-dive.md` §3.7 already covers `transaction_timeout`, measured (25P04).
- **Evidence:** https://www.postgresql.org/docs/18/runtime-config-client.html (transaction_timeout: "Terminate any session that spans longer than the specified amount of time in a transaction … If transaction_timeout is shorter or equal to idle_in_transaction_session_timeout or statement_timeout then the longer timeout is ignored"). `pg_settings` on 18.3 and 19.0: `transaction_timeout | 0`.
- **Suggested fix:** add the row "`transaction_timeout` (từ PG17) | Giới hạn toàn bộ một transaction, kể cả transaction một câu lệnh; khi hết hạn server **ngắt session** (25P04) | Mặc định `0`. Xem [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.7."

**F7** · `operations-and-migrations.md:52–60` · **gap** · confidence high
- **Claim:** the `NOT VALID` → `VALIDATE` example. "`NOT VALID` … cũng không bỏ nhu cầu lấy khóa khi thay schema."
- **What is true:** the doc never states the lock levels, which are the reason the two-step pattern exists:
  - `ADD CONSTRAINT … CHECK … NOT VALID` takes `ACCESS EXCLUSIVE` briefly and skips the scan;
  - `VALIDATE CONSTRAINT` scans while holding only `SHARE UPDATE EXCLUSIVE`, so reads and writes continue.
- **Evidence:**
  - https://www.postgresql.org/docs/18/sql-altertable.html: VALIDATE CONSTRAINT "acquires a SHARE UPDATE EXCLUSIVE lock"; "most forms of ADD table_constraint require an ACCESS EXCLUSIVE lock".
  - My run on 18.3 and 19.0: `pg_locks` held by the session was `AccessExclusiveLock` after `ADD CONSTRAINT m_qty_chk CHECK (qty >= 0) NOT VALID`, and `ShareUpdateExclusiveLock` after `VALIDATE CONSTRAINT`.
  - This is consistent with `locking-deep-dive.md:93`.
- **Suggested fix:** "Bước `ADD … NOT VALID` vẫn lấy `ACCESS EXCLUSIVE` nhưng chỉ trong chốc lát vì không quét bảng (đặt `lock_timeout` và retry); bước `VALIDATE` quét toàn bảng nhưng chỉ giữ `SHARE UPDATE EXCLUSIVE`, nên đọc/ghi vẫn chạy."

**F8** · `operations-and-migrations.md:60` · **gap** · confidence high (version for PG18 feature: high; release where SET NOT NULL scan skipping began: not checked)
- **Claim:** "`CHECK(qty>=0)` riêng lẻ không cấm `NULL`." No safe way to add NOT NULL is given.
- **What is true:**
  - PostgreSQL 18 accepts `ALTER TABLE … ADD CONSTRAINT … NOT NULL col NOT VALID`, then `VALIDATE CONSTRAINT` under `SHARE UPDATE EXCLUSIVE`.
  - `SET NOT NULL` skips its table scan when a valid `CHECK (col IS NOT NULL)` exists, though it still takes `ACCESS EXCLUSIVE`.
- **Evidence:**
  - sql-altertable 18: "NOT VALID, which is currently only allowed for foreign-key, CHECK, and not-null constraints"; "if a valid CHECK constraint exists … which proves no NULL can exist, then the table scan is skipped".
  - My run on 18.3 and 19.0:
    - `ADD CONSTRAINT m2_v_nn NOT NULL v NOT VALID` → `AccessExclusiveLock`.
    - A new NULL → `23502`.
    - `VALIDATE` with an old NULL → `23502: column "v" of relation "m2" contains null values`.
    - After the repair, `VALIDATE` → `ShareUpdateExclusiveLock`; `pg_constraint` shows `contype=n`, `convalidated=t`.
    - `SET NOT NULL` after a validated `CHECK (qty IS NOT NULL)` → `DEBUG: existing constraints on column "m.qty" are sufficient to prove that it does not contain nulls`, holding `AccessExclusiveLock`.
- **Suggested fix:** "Muốn cấm `NULL` không khóa lâu: trên PG18 dùng `ADD CONSTRAINT … NOT NULL qty NOT VALID` rồi `VALIDATE CONSTRAINT` (chỉ `SHARE UPDATE EXCLUSIVE`); hoặc validate một `CHECK (qty IS NOT NULL)` trước để `SET NOT NULL` bỏ qua lần quét (vẫn lấy `ACCESS EXCLUSIVE` ngắn)."

**F9** · `queues-and-events.md:65` · **nit** (wording that understates, and a cross-doc inconsistency) · confidence high
- **Claim:** "Cùng channel, cùng payload trong một transaction **có thể** được gộp."
- **What is true:** the manual is definite: "only one instance of the notification event is delivered to listeners". `transactions-and-isolation-deep-dive.md:184` states it as definite, with a measurement.
- **Evidence:** sql-notify 18 quote above. My run on 18.3 and 19.0: `NOTIFY ch,'a'; NOTIFY ch,'a'; NOTIFY ch,'b'` in one transaction. The listener saw nothing before COMMIT, then `a`, `b`. While the listener was itself inside a transaction it saw 0 notifications, and saw `c` right after its own COMMIT (this confirms the rest of line 65).
- **Suggested fix:** "Cùng channel và cùng payload gửi nhiều lần trong một transaction chỉ được giao **một** lần; payload khác nhau luôn được giao riêng, theo thứ tự gửi."

**F10** · `operations-and-migrations.md:64` · **nit** · confidence high
- **Claim:** "default volatile **có thể** buộc viết lại."
- **What is true:**
  - The manual says a volatile DEFAULT "will cause the entire table and its indexes to be rewritten".
  - The same holds for an identity column, a stored generated column and a domain type with constraints.
  - A virtual generated column (18) never needs a rewrite.
- **Evidence:** sql-altertable 18 (quote above). My run on 18.3 and 19.0, using `pg_relation_filenode('m')` before and after each step:
  - unchanged after `DEFAULT 5`, `DEFAULT now()` and `GENERATED … VIRTUAL`;
  - changed after `DEFAULT random()` (1000 distinct values), `DEFAULT clock_timestamp()`, `GENERATED ALWAYS AS IDENTITY` and `GENERATED … STORED`;
  - `ADD COLUMN … DEFAULT 5` still held `AccessExclusiveLock`.
- **Suggested fix:** "Thêm cột với default không volatile không cần viết lại bảng; default volatile (`random()`, `clock_timestamp()`), cột identity, cột generated `STORED` hoặc domain có ràng buộc **sẽ** viết lại toàn bảng và chỉ mục dưới `ACCESS EXCLUSIVE`."

**F11** · `replication-and-recovery.md:45` · **nit** · confidence high
- **Claim:** "`UPDATE`/`DELETE` cần *replica identity* để tìm đúng hàng ở đích."
- **What is true:** if the table has no usable replica identity and is in a publication that publishes updates/deletes, the `UPDATE`/`DELETE` fails **on the publisher**. It is not merely skipped on the subscriber.
- **Evidence:**
  - https://www.postgresql.org/docs/18/logical-replication-publication.html: "Attempting such operations will result in an error on the publisher."
  - My run on 18.3 and 19.0: `ERROR: 55000: cannot update table "noid" because it does not have a replica identity and publishes updates`.
- **Suggested fix:** "Nếu bảng trong publication không có replica identity dùng được, chính lệnh `UPDATE`/`DELETE` trên nguồn bị lỗi (55000)."

**F12** · `replication-and-recovery.md:51` · **nit** (missing conditions; the statement that it was not run can now be updated) · confidence high
- **Claim:** "PostgreSQL 19 có thể công bố sequence … Tính năng refresh sequence đã đối chiếu manual, không chạy trong lab."
- **What is true:**
  - Sequences can be published only with `FOR ALL SEQUENCES`; the 19 grammar has no per-sequence list.
  - That clause requires a superuser, and the publisher must run 19+.
  - The behaviour matches the doc.
- **Evidence:**
  - https://www.postgresql.org/docs/19/sql-createpublication.html synopsis (`ALL SEQUENCES` only; "require the invoking user to be a superuser"). https://www.postgresql.org/docs/19/logical-replication-sequences.html: "requires the publisher to be running PostgreSQL 19 or later".
  - My 19.0 run, publisher and subscriber in two containers: after `CREATE SUBSCRIPTION … PUBLICATION ptab, pseq`, the subscriber had `seq1=100/true` and `lt_id_seq=3/true`. After 5 `nextval` on the publisher (value 105) the subscriber still had 100. After `ALTER SUBSCRIPTION subx REFRESH SEQUENCES` it had 105 and 4.
  - 18.3: `CREATE PUBLICATION pseq FOR ALL SEQUENCES` → `42601 syntax error at or near "SEQUENCES"`.
  - `ADD COLUMN` was not replicated on either version. The next insert stopped apply with `logical replication target relation "public.lt" is missing replicated column: "extra"` (apply_error_count=2), which confirms "lỗi … schema có thể làm apply dừng".
- **Suggested fix:** "PG19 chỉ công bố sequence qua `FOR ALL SEQUENCES` (cần superuser, publisher phải là 19+); giá trị được chép khi tạo subscription và khi `ALTER SUBSCRIPTION … REFRESH SEQUENCES`, không theo từng `nextval()` (đã chạy trên 19.0: 100 → vẫn 100 sau 5 lần `nextval` ở nguồn → 105 sau refresh)."

**F13** · `replication-and-recovery.md` §2–§3 (and "Use this when: … đổi máy chính") · **gap** (coverage) · confidence high
- **Claim:** the doc promises failover and backup guidance but leaves out two 17+ features that change the advice.
- **What is true:**
  1. **Failover slots (17+).** Without them, a logical subscriber or CDC consumer cannot resume from the promoted standby. They need the `failover` option of `CREATE SUBSCRIPTION`, or `pg_create_logical_replication_slot(..., failover)`, plus `sync_replication_slots=on` on the standby.
  2. **Incremental backup (17+).** `pg_basebackup --incremental=<manifest>` plus `pg_combinebackup`, which needs `summarize_wal=on`.
- **Evidence:**
  - https://www.postgresql.org/docs/18/logicaldecoding-explanation.html ("The logical replication slots on the primary can be synchronized to the hot standby by using the failover parameter … enabling sync_replication_slots on the standby is required"). https://www.postgresql.org/docs/18/app-pgbasebackup.html ("--incremental only works with server version 17 and later"). runtime-config-wal (summarize_wal "must be enabled in order to perform an incremental backup").
  - My run on 18.3 and 19.0: a full backup of 39.8 MB, an incremental of 22.2 MB, and the combined backup started and returned `{1,2}` (the row inserted between the two backups was present).
- **Suggested fix:** add two lines. "Từ PG17, slot logical có thể đồng bộ sang standby (`failover`, `sync_replication_slots`) để subscriber/CDC tiếp tục sau khi promote; không bật thì phải tạo lại slot và đồng bộ lại." "Từ PG17, `pg_basebackup --incremental` + `pg_combinebackup` (cần `summarize_wal=on`) giảm dung lượng base backup; khôi phục cần đủ chuỗi full + incremental."

**F14** · `replication-and-recovery.md:44` · **nit** · confidence high
- **Claim:** "dùng cùng major trong cấu hình thông thường."
- **What is true:** this is a hard requirement, not a convention. Different major versions generally cannot ship WAL to each other, and the hardware architecture must match.
- **Evidence:** https://www.postgresql.org/docs/18/warm-standby.html: "log shipping between servers running different major PostgreSQL release levels is not possible"; "the hardware architecture must be the same".
- **Suggested fix:** "bắt buộc cùng major và cùng kiến trúc phần cứng (khác minor thường chạy được nhưng không được hỗ trợ chính thức)."

**F15** · `reproduce-lab.md:34` · **nit** · confidence high
- **Claim:** "Ở bản 18.3 có 56 dòng kết quả mang nhãn `PASS`, trên 19.0 có 57."
- **What is true:** the counts hold only when stderr is merged into the output. 5 of the lines are `NOTICE:  PASS …` messages that psql writes to stderr, so stdout alone gives 51 and 52.
- **Evidence:** my runs, as written apart from an added `--name`:
  - `grep -c PASS` on output captured with `2>&1`: 56 (18.3) and 57 (19.0);
  - `grep -c '^PASS'`, which is what stdout holds: 51 and 52;
  - example stderr line: `NOTICE:  PASS CHECK SQLSTATE 23514`.
- **Suggested fix:** "Gộp `2>&1` rồi đếm: 56 dòng chứa `PASS` ở 18.3 và 57 ở 19.0 (trong đó 5 dòng `NOTICE` đi qua stderr; chỉ stdout là 51 và 52)."

**F16** · `operations-and-migrations.md:76` · **nit** · confidence high
- **Claim:** the upgrade row says to check important plans after the upgrade, but gives no step for statistics.
- **What is true:**
  - `pg_upgrade` (18 docs) transfers most optimizer statistics but not `CREATE STATISTICS` objects.
  - The manual tells you to run `vacuumdb --all --analyze-in-stages --missing-stats-only`, then `vacuumdb --all --analyze-only`.
  - This matters here because query-performance.md relies on extended statistics.
- **Evidence:** https://www.postgresql.org/docs/18/pgupgrade.html Step 15 (quoted: "This does not transfer all statistics, such as those created explicitly with CREATE STATISTICS …").
- **Suggested fix:** "Sau `pg_upgrade`, chạy `vacuumdb --all --analyze-in-stages --missing-stats-only` rồi `vacuumdb --all --analyze-only`; thống kê mở rộng (`CREATE STATISTICS`) không được chuyển."

**F17** · `operations-and-migrations.md:66` · **nit** · confidence high
- **Claim:** "Trên bảng thường đang ghi, `CREATE INDEX CONCURRENTLY` …". Everything else in the row was confirmed: run inside `BEGIN` → `25001`; a failed unique concurrent build left `d_v` with `indisvalid=f`.
- **What is true:** the partitioned-table case is not stated. It fails, and the manual gives a workaround.
- **Evidence:** my run on 18.3 and 19.0: `ERROR: 0A000: cannot create index on partitioned table "pt" concurrently`. sql-createindex 18: "Concurrent builds for indexes on partitioned tables are currently not supported … build the index on each partition individually and then finally create the partitioned index non-concurrently".
- **Suggested fix:** "Không dùng được trên bảng partitioned (0A000): tạo `CONCURRENTLY` trên từng partition rồi tạo chỉ mục ở bảng cha không `CONCURRENTLY` (chỉ thay metadata)."

**F18** · `index.md:10` · **nit** · confidence high
- **Claim:** "Các bài mới dùng manual 18 và ghi riêng khác biệt của 19."
- **What is true:** `locking-deep-dive.md`, `transactions-and-isolation-deep-dive.md` and `advisory-locks.md` cite the PostgreSQL **19** manual (`/docs/19/…`) and were measured on 16.13–19.0. `statement-transition-tables.md` was run on 18.7.
- **Evidence:** the References sections of those docs, e.g. `locking-deep-dive.md:335` and `advisory-locks.md:223`.
- **Suggested fix:** "Các bài tiếng Việt dùng manual 18 và ghi riêng khác biệt của 19; ba bài tiếng Anh về khóa, mức cô lập và khóa tư vấn dùng manual 19 và đo trên 16.13–19.0."

**F19** · `knowledge/index.md:32` (root row for postgresql; index-related, outside the five files) · **nit** · confidence high
- **Claim:** the Docs column says "topic index and learning path", where sibling rows give counts.
- **What is true:**
  - The folder holds 14 v1 docs: 11 deep dives, 1 concept, 1 reference and 1 how-to.
  - The learning path is the Catalog of `field-map.md`, not the index.
- **Suggested fix:** "11 deep dives + 1 concept + 1 reference + 1 how-to".

**F20** · `research/postgresql/application-lab/verification.md:20` · **nit** · confidence high
- **Claim:** estimated rows "97 → 903" (18.3) and "94 → 983" (19.0).
- **What is true:** these estimates come from `ANALYZE` sampling and did not reproduce. My runs gave 100 → 983 (18.3) and 102 → 950 (19.0); the actual 1000 matches.
- **Evidence:** `out18.txt`/`out19.txt` `Seq Scan on locality (… rows=100 …)` / `(… rows=983 …)` on 18.3, and `rows=102` / `rows=950` on 19.0.
- **Suggested fix:** append "(ước tính thay đổi giữa các lần chạy vì `ANALYZE` lấy mẫu)".

## Checked and correct

**Labs re-run**
- `run.sh` was run as written from a copy, with one change: `--name kbrev-pg-ops-lab-<tag>` added. Images: `postgres@sha256:69e8582b…` (18.3) and `postgres@sha256:4ea94de5…` (19.0). **Match** on both:
  - exit 0;
  - version strings `18.3 (Debian 18.3-1.pgdg13+1) … aarch64` and `19.0 (Debian 19.0-2.pgdg13+1) … aarch64`;
  - dump/restore digest `110000:e3f2cf7b73f94a99d181754ecbf67d65` on both;
  - standby marker 0 while paused → 1 after replay;
  - `WAIT FOR LSN … ('standby_replay', '10s')` → `success` on 19.0;
  - PITR: primary 0, recovered 1;
  - table-only publication: copy/update/insert/delete replicated, DDL and sequence not;
  - EXPLAIN index rows 50020/20, and generic plan `Rows Removed by Filter: 1188`.
- Mismatch: planner estimates only (F20).

**Extra experiments** (each on 18.3 and 19.0, in containers on a private internal network):
- SKIP LOCKED in two sessions;
- inbox under concurrent duplicates;
- NOTIFY timing, folding, payload size and queue full;
- primary + streaming standby: `synchronous_commit` matrix, hot-standby conflicts, slot WAL retention and invalidation, incremental backup;
- logical replication of sequences, DDL and replica identity in two containers;
- ALTER TABLE lock modes and rewrites, NOT NULL NOT VALID, CREATE INDEX CONCURRENTLY, lock_timeout / statement_timeout on DDL;
- RLS owner / FORCE / BYPASSRLS / TRUNCATE;
- public schema `CREATE`.

**queues-and-events.md** (about 20 claims checked)

Confirmed:
- SKIP LOCKED gives an inconsistent view, so a "pending" list built that way misses locked work. My run: `FOR UPDATE SKIP LOCKED` list `{2}` versus plain list `{1,2}` while B held job 1. The sql-select quote supports it.
- The claim CTE matches the lab, and the lease reassignment works: old token 0 rows, new token 1.
- Outbox rollback removes both the order and the outbox row.
- Inbox idempotency:
  - lab: one rollback then two deliveries → counter 1;
  - concurrent duplicate: B blocked (`dblink_is_busy=1`) until A committed, then 0 rows;
  - when A rolled back, B applied it, and the final counter was 2 for two events.
- `statement_timestamp` versus `now()`.
- LISTEN-then-commit-then-read rule (sql-listen Notes).
- NOTIFY is delivered only at the sender's COMMIT, never after a ROLLBACK.
- A listener inside a transaction receives only after its own COMMIT.

**replication-and-recovery.md** (about 30 claims checked)

Confirmed:
- The `synchronous_commit` table against runtime-config-wal, and by my run:
  - with `synchronous_standby_names` empty, local / remote_write / on / remote_apply all returned while replay was paused, and the standby had 0 rows;
  - with `'*'`: off / local / remote_write / on returned while paused; remote_apply waited (`IPC/SyncRep`); after resume, remote_apply returned and the standby had 1 row;
  - with `'*'` and the standby stopped, `on` waited and `local` returned.
- Line 34 ("cả bốn chế độ khác off chỉ … như on").
- `write_lag` / `replay_lag` are not catch-up predictions (monitoring-stats quote).
- WAIT syntax and modes (sql-wait 19). Release-19 items: WAIT, sequence sync, no DDL replication, no synchronous_commit change.
- Logical: copy_data default true; the same-cluster slot hang (create-subscription quote); the identity rule "same or fewer columns".
- Logical decoding can redeliver after a crash.
- Slots retain WAL. My run: `max_slot_wal_keep_size=-1` → `reserved`, 64 MB behind; at 48MB → `lost`, `wal_removed`.
- pg_dump: consistent export; roles and tablespaces need pg_dumpall.
- PITR: the stop point must be after the end of the base backup; pg_dump cannot serve PITR.
- STONITH (warm-standby-failover).

**operations-and-migrations.md** (about 30 claims checked)

Confirmed:
- Pool arithmetic. `max_connections` "leads to higher allocation of those resources, including shared memory".
- Timeouts and defaults (`0` on both versions):
  - `statement_timeout` includes lock waits: `57014` while blocked behind a reader;
  - `lock_timeout` per acquisition: `55P03` on `ALTER TABLE` behind an `ACCESS SHARE` holder;
  - `SET LOCAL statement_timeout='200ms'` applied inside `BEGIN`, and `SHOW` gave 0 afterwards.
- Default privileges apply only to objects created later by the named role (alter-default-privileges quote). Rules on `search_path` and schema `CREATE` (ddl-schemas). Public `CREATE` denied to an ordinary role on 18.3 and 19.0 (`42501`).
- RLS claims, all reproduced:
  - default deny;
  - owner sees all without FORCE (`{o1,u1,x1}`) and only `{o1}` with FORCE;
  - superuser and BYPASSRLS see all even with FORCE;
  - TRUNCATE by a policy-limited user removed all 3 rows.
- Lab NOT VALID / VALIDATE results.
- CREATE INDEX CONCURRENTLY: `25001` inside a transaction block, and an INVALID index left after failure.
- VACUUM does not shrink the file, `VACUUM FULL` takes `ACCESS EXCLUSIVE`, autovacuum never runs FULL, `n_dead_tup` is an estimate.
- Minor versus major upgrade methods; `pg_upgrade --check` only checks.
- Link `../performance/postgresql-mvcc-xid-wraparound-deep-dive.md` exists.

**reproduce-lab.md** (15 claims)

Confirmed:
- Both commands work as written; both digests are present locally and resolve to 18.3 and 19.0.
- Every expected value in the Verify table matched.
- `--rm --network none`, `listen_addresses=''`, and `trap 'docker rm -fv'`: no lab container remained after the runs.
- 6 ✅ marks, matching "Verified: 6".

**index.md**
- 14 rows match the 14 v1 docs in the folder.
- Type and status columns match each doc's front matter.
- All link targets exist: `concurrency/`, `web-apis/`, `../java/jdbc-transactions-and-paging.md`.
- The order follows the field-map learning path 1–8, with the English lock, isolation and advisory docs placed after step 4. That makes sense.

**Contradictions with other docs**
- No direct contradiction with `locking-deep-dive.md`: lock modes for ADD CHECK NOT VALID, CREATE INDEX CONCURRENTLY and SKIP LOCKED, and the "lock_timeout ≥ statement_timeout is pointless" rule all agree.
- No direct contradiction with `advisory-locks.md`: session state in a pool.
- `transactions-and-isolation-deep-dive.md` differs only on NOTIFY folding ("có thể" versus "delivered once", F9). It covers `transaction_timeout` and the 8000-byte payload limit that this group's docs omit (F6, F2).
- KB-2 and KB-7: no company names, hosts or chat leftovers found.

## Not checked
- LISTEN through a transaction-pooling proxy (PgBouncer or similar): no such image on the machine, and downloads are not allowed. Only the manual's "registrations are cleared when the session ends" was checked.
- The default 8 GB NOTIFY queue: reproduced with `max_notify_queue_pages=64` instead.
- Real network latency, RPO and RTO; split-brain; cross-host TLS `verify-full`.
- `pg_upgrade --check`: each image has only one major version's binaries.
- Failover-slot synchronization (17+): checked in the manual, not run.
- `verification.md`'s URL counts (102 pages, 104/104 HTTP 200) and validator scenario counts.
- The Docker Hub image page text.
