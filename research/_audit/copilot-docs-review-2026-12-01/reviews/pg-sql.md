# Review: pg-sql group (data-model-and-sql, pagination, query-performance, specialist-sql, field-map)

Lab re-run: copy at `/tmp/kb-review/work-pg-sql/application-lab/` (only change: `--name kbrev-pg-sql-$RUNNAME` added to `docker run`), `bash run.sh postgres:latest` (18.3) and `bash run.sh postgres:19` (19.0). Both exit 0; 56 / 57 `PASS` lines, same as verification.md. Extra probes: `/tmp/kb-review/work-pg-sql/extra/e1.sql`, `e2.sql`, `e3.sql` plus inline psql, on both images. Outputs: `/tmp/kb-review/work-pg-sql/out-18.txt`, `out-19.txt`.

## Findings (most severe first)

**F1** · `pagination.md:80` (and `:81`) · error · confidence high
- **Claim:** "Sau `(s,i)` là `score < s OR (score=s AND id > i)` … Kiểm tra plan, cân nhắc B-tree `(tenant_id, score DESC, id ASC)`." Row 81 gives the same OR form for `DESC NULLS LAST`.
- **What is true:** with exactly that index, the OR predicate is **not** an index condition. The scan starts at the first entry of the tenant and filters every row before the anchor, so a deep page costs about as much as `OFFSET`, which is the cost keyset paging is meant to avoid. Adding the redundant bound `score <= s` turns it into an `Index Cond`. The NULLS LAST form behaves the same way.
- **Evidence:** 18.3 and 19.0, 100,000 rows, `score = g%50`, index `(tenant_id, score DESC, id ASC)`:
  - OR form alone: `Index Cond: (tenant_id = 1)`, `Filter: ((score < 7) OR ((score = 7) AND (id > 2)))`, `Rows Removed by Filter: 84000`, `Buffers: shared hit=1 read=324`.
  - Same query plus `AND score <= 7`: `Index Cond: ((tenant_id = 1) AND (score <= 7))`, `Buffers: shared hit=4`, and the same 20 ids (`same_result = t`).
  - NULLS LAST case (index `(tenant_id, score DESC NULLS LAST, id DESC)`, the doc's OR form): `Rows Removed by Filter: 77000`.
  - NULLS LAST split into two queries on 19.0: the non-null part with `score <= 7` gets `Index Cond ... (score <= 7)` (8 buffers); the null part `score IS NULL AND id < i` gets `Index Cond: ((tenant_id = 1) AND (score IS NULL) AND (id < 50000))` (5 buffers).
- **Suggested fix (row 80):** "Sau `(s,i)` là `score < s OR (score = s AND id > i)` với khóa không null; thêm điều kiện thừa `score <= s` để B-tree `(tenant_id, score DESC, id ASC)` dùng nó làm `Index Cond`. Nếu chỉ có vế `OR`, trên 18.3/19.0 planner quét từ đầu tenant rồi lọc (`Rows Removed by Filter` tăng theo độ sâu như `OFFSET`)."
- **Suggested fix (row 81):** "Để dùng được chỉ mục, tách thành hai truy vấn: phần có điểm `score <= s AND (score < s OR (score = s AND id < i))`, rồi nếu chưa đủ trang thì đọc nhóm null bằng `score IS NULL AND id < i`."

**F2** · `query-performance.md:63` (table at 65–68) · gap · confidence high
- **Claim:** "Lab ép `plan_cache_mode` riêng cho từng trường hợp … Ở mặc định `auto`, PostgreSQL có thể cân nhắc cả plan theo giá trị thực (*custom*) và plan dùng lại …"
- **What is true:** the PREPARE manual gives the actual rule. The first five executions use custom plans. After that the server uses the generic plan when its estimated cost is not much higher than the average custom cost. With the default `auto`, the lab's own statement switches to the slow generic plan on the 6th execution.
- **Evidence:**
  - https://www.postgresql.org/docs/18/sql-prepare.html: "the first five executions are done with custom plans … Subsequent executions use the generic plan if its cost is not so much higher …"
  - Re-run on 18.3 and 19.0 (same `feed` fixture and `feed_open` index, `plan_cache_mode = auto`): after 5 × `EXECUTE upcoming(1,'open')`, `pg_prepared_statements` shows `generic_plans 0 | custom_plans 5`. The 6th execution plans `Index Scan using feed_pkey`, `Filter: ((tenant_id = $1) AND (state = $2))`, and the counter becomes `generic_plans 1`.
  - `EXECUTE upcoming(2,'open')` with that generic plan: `Rows Removed by Filter: 101188`, `Buffers: shared hit=1023`. The custom plan for tenant 1 needed 3 buffers.
  - PostgreSQL 19 adds generic/custom plan counts to `pg_stat_statements` (release notes), which helps spot this case.
- **Suggested fix:** "Ở mặc định `auto`, 5 lần thực thi đầu dùng custom plan, từ lần thứ 6 server có thể chuyển sang generic plan nếu chi phí ước tính không cao hơn nhiều; chính truy vấn lab này chuyển sang `feed_pkey` ở lần thứ 6 trên cả 18.3 và 19.0 (tenant 2: loại 101.188 dòng). Kiểm tra `generic_plans`/`custom_plans` trong `pg_prepared_statements` (PG19 có thêm trong `pg_stat_statements`)."

**F3** · `data-model-and-sql.md:77` · gap · confidence high
- **Claim:** "`INSERT ... ON CONFLICT (tenant_id,ref) DO NOTHING RETURNING id` trả **0** dòng khi không chèn; không lấy đó làm `id` của dòng cũ." The doc says its examples were measured on 18.3 and 19.0.
- **What is true:** this is correct for `DO NOTHING`. But PostgreSQL 19 adds `ON CONFLICT (...) DO SELECT [FOR UPDATE|...] RETURNING`, which returns the existing row atomically. That is exactly the "get or create" case this sentence warns about, and the doc does not mention it.
- **Evidence:**
  - Release 19 notes: "Add support for INSERT ... ON CONFLICT DO SELECT ... RETURNING".
  - https://www.postgresql.org/docs/19/sql-insert.html: "`ON CONFLICT DO SELECT` returns the existing row that conflicts …; a `RETURNING` clause must be provided."
  - Test, `INSERT INTO p2 (tenant_id, ref) VALUES (1,'A') ON CONFLICT (tenant_id, ref) DO SELECT RETURNING id`: 18.3 gives `ERROR: syntax error at or near "SELECT"`; 19.0 returns `id = 1`.
- **Suggested fix:** add "Từ PostgreSQL 19 có `ON CONFLICT (tenant_id,ref) DO SELECT [FOR UPDATE] RETURNING id` để nhận `id` của dòng đã tồn tại trong cùng câu lệnh; trên 18 cần đọc lại bằng câu riêng."

**F4** · `field-map.md:21` · gap · confidence medium
- **Claim:** "PostgreSQL 18 là bản manual nền; các khác biệt quan trọng của 19 được ghi riêng."
- **What is true:** only `replication-and-recovery.md` records PG19 differences (`WAIT FOR LSN`, sequence sync). I checked both against the 19 manual and they are correct. The four docs of this group record none, although PG19 changes points they make:
  - `ON CONFLICT DO SELECT` (F3).
  - `pg_stat_statements` generic/custom plan counts (F2).
  - "Change full text search and pg_trgm to use the database's locale provider for character classification when parsing text". This affects `specialist-sql.md:53`, which says the text-search configuration decides how words are split.
- **Evidence:** https://www.postgresql.org/docs/19/release-19.html (items quoted above); grep of `knowledge/postgresql/*.md` for "19": PG19 statements appear only in replication-and-recovery.md and reproduce-lab.md.
- **Suggested fix:** "PostgreSQL 18 là bản manual nền; khác biệt của 19 hiện chỉ được ghi riêng cho nhân bản (WAIT, đồng bộ sequence) và `ON CONFLICT DO SELECT`; các bài khác chưa rà hết release notes 19." Alternatively, add the missing notes to the deep dives.

**F5** · `specialist-sql.md:24`–32 · gap · confidence high
- **Claim:** "`UNIQUE(room,period)` chỉ cấm **hai khoảng giống hệt** …", then the only remedy offered is a hand-written `EXCLUDE USING gist`.
- **What is true:** plain `UNIQUE` does behave as stated. But the doc's base manual (PG18) also has `PRIMARY KEY/UNIQUE (room, period WITHOUT OVERLAPS)`. This is enforced like `EXCLUDE USING gist (room WITH =, period WITH &&)`, rejects empty ranges by itself, and still needs `btree_gist` for the `text` column.
- **Evidence:**
  - https://www.postgresql.org/docs/18/sql-createtable.html: "`UNIQUE (id, valid_at WITHOUT OVERLAPS)` behaves like `EXCLUDE USING GIST (id WITH =, valid_at WITH &&)` … Empty ranges/multiranges are not permitted … you can use other types by adding the btree_gist extension".
  - Test on 18.3 and 19.0: an overlapping insert fails with `23P01 conflicting key value violates exclusion constraint "bw_pkey"`; inserting `'empty'` fails with `23514 empty WITHOUT OVERLAPS value found in column "period"`.
- **Suggested fix:** "Từ PG18 có thể khai báo `PRIMARY KEY (room, period WITHOUT OVERLAPS)`: PostgreSQL thực thi như `EXCLUDE USING gist (room WITH =, period WITH &&)`, tự từ chối khoảng rỗng (`23514`) và vẫn cần `btree_gist` cho cột `text`."

**F6** · `specialist-sql.md:74` · gap · confidence high
- **Claim:** "trigger đảm bảo mọi writer cùng chạy logic khi thao tác tương ứng kích hoạt."
- **What is true:** "mọi writer" is too broad. `TRUNCATE` does not fire row `DELETE` triggers. A session with `session_replication_role = replica` skips ordinary triggers, and logical-replication apply runs in that mode. `ALTER TABLE ... DISABLE TRIGGER` also turns them off.
- **Evidence:** 18.3, `AFTER DELETE FOR EACH ROW` trigger that writes to `audit_log`:
  - `DELETE ... WHERE id=1` gives 1 log row; then `TRUNCATE` of 2 rows: still 1.
  - `SET session_replication_role = replica; DELETE ... WHERE id=4`: still 1.
- **Suggested fix:** "Trigger theo dòng chạy cho mọi `INSERT/UPDATE/DELETE` thông thường, nhưng không chạy khi `TRUNCATE` (chỉ có trigger `TRUNCATE` mức statement), khi `session_replication_role = replica` (kể cả apply của logical replication) hoặc khi trigger bị `DISABLE`."

**F7** · `specialist-sql.md:75` · gap · confidence high
- **Claim:** "Không mặc định có commit hai pha phân tán giữa mọi server."
- **What is true:** "Không mặc định" implies 2PC can be switched on, but postgres_fdw does not support it at all. The same manual section also gives a semantic trap the row omits: the remote transaction runs at `REPEATABLE READ` (or `SERIALIZABLE`) even when the local one is `READ COMMITTED`.
- **Evidence:** https://www.postgresql.org/docs/18/postgres-fdw.html F.38.4:
  - "it is currently not supported by `postgres_fdw` to prepare the remote transaction for two-phase commit"
  - "otherwise it uses `REPEATABLE READ` isolation level … might be surprising for a `READ COMMITTED` local transaction".
- **Suggested fix:** "`postgres_fdw` không hỗ trợ commit hai pha cho transaction từ xa; transaction từ xa chạy ở `REPEATABLE READ` (hoặc `SERIALIZABLE`) dù transaction cục bộ là `READ COMMITTED`, nên các câu sau trong cùng transaction thấy cùng ảnh dữ liệu từ xa."

**F8** · `data-model-and-sql.md:30` · gap · confidence high
- **Claim:** "dùng khóa ngoại trên **cả hai** cột khi ý nghĩa là 'cha trong cùng tenant'."
- **What is true:** the default `MATCH SIMPLE` skips the check when any referencing column is NULL. A child row with `tenant_id` NULL and a non-existent `ref` is accepted.
- **Evidence:**
  - https://www.postgresql.org/docs/18/ddl-constraints.html (MATCH SIMPLE/FULL; a referencing row need not satisfy the FK if any of its columns is null).
  - Test on 18.3 and 19.0: `INSERT INTO child VALUES (NULL,'nope')` succeeds with no parent row (`child_rows_bypassing_fk = 1`).
- **Suggested fix:** "Đặt `NOT NULL` cho cả hai cột khóa ngoại (hoặc dùng `MATCH FULL`); với `MATCH SIMPLE` mặc định, chỉ cần một cột null là PostgreSQL bỏ qua kiểm tra khóa ngoại."

**F9** · `pagination.md:29` · gap · confidence high
- **Claim:** "`WITH HOLD` còn sau commit thành công nhưng vẫn thuộc session."
- **What is true:** the statement is correct but leaves out the cost. At commit the server copies all rows of a held cursor into a temporary file or memory. A `WITH HOLD` cursor over a large list therefore materializes the whole result. It also cannot be used with `FOR UPDATE`, and it is removed if the creating transaction aborts.
- **Evidence:**
  - https://www.postgresql.org/docs/18/sql-declare.html: "the rows represented by a held cursor are copied into a temporary file or memory area"; "if the creating transaction is aborted, the cursor is removed".
  - Test: a non-holdable cursor after `COMMIT` gives `34000 cursor "c2" does not exist`; the held cursor still fetches.
- **Suggested fix:** "`WITH HOLD` còn dùng được sau commit thành công trong cùng session, nhưng lúc commit server chép toàn bộ kết quả còn lại vào tệp tạm/bộ nhớ; không dùng cho tập lớn chỉ để giữ vị trí trang."

**F10** · `pagination.md:59` · nit · confidence high
- **Claim:** the sample token is `{"at":"2026-01-01T01:23:20.123456Z","id":"50001", …}`.
- **What is true:** in the lab, row 50001 has `created_at = 01:23:20` exactly. Plugging this token into the lab query does not continue after 50001: it re-reads the 9 rows that share 01:23:20 and come before 50001 in the order.
- **Evidence:** 18.3/19.0: `(created_at,id) < ('2026-01-01T01:23:20.123456Z', 50001)` returns `{50010,50009,50008…}`. The lab's correct continuation returns `50000 … 49981`.
- **Suggested fix:** "token có thể mang `{"v":1,"sort":"new","at":"2026-01-01T01:23:20Z","id":"50001",...}` (giá trị thời gian phải là đúng giá trị của dòng cuối đã trả, đủ micro giây)".

**F11** · `data-model-and-sql.md:71` · nit · confidence high
- **Claim:** "`SELECT` không đệ quy, không side effect, tham chiếu 1 lần thường được gộp."
- **What is true:** the manual defines "side-effect-free" as "a `SELECT` containing no volatile functions". A CTE that calls `random()` is never inlined, even with `NOT MATERIALIZED`.
- **Evidence:** https://www.postgresql.org/docs/18/queries-with.html (quoted). Test on 18.3/19.0: `WITH w AS NOT MATERIALIZED (SELECT id, random() r FROM t) SELECT * FROM w WHERE id=5` plans `CTE Scan on w / Filter: (id = 5)`. Without `random()`, the same query becomes `Index Only Scan ... Index Cond: (id = 5)`.
- **Suggested fix:** "`SELECT` không đệ quy và không gọi hàm `VOLATILE` (ví dụ `random()`, `nextval()`), tham chiếu 1 lần, sẽ được gộp; `NOT MATERIALIZED` không ép gộp được CTE có hàm `VOLATILE`."

**F12** · `data-model-and-sql.md:77` · nit · confidence high
- **Claim:** "`WHERE existing.version < EXCLUDED.version`".
- **What is true:** `existing` is only valid if the target table is aliased.
- **Evidence:** 18.3/19.0: without the alias, `ERROR: missing FROM-clause entry for table "existing"`; with `INSERT INTO ev AS existing …` the update applies.
- **Suggested fix:** "`INSERT INTO t AS existing ... ON CONFLICT (...) DO UPDATE ... WHERE existing.version < EXCLUDED.version`".

**F13** · `specialist-sql.md:27` · nit · confidence high
- **Claim:** "`CREATE EXTENSION btree_gist; -- cung cấp toán tử so bằng text cho GiST`".
- **What is true:** the `=` operator already exists. btree_gist adds the GiST **operator class**. Without it the error is about the operator class.
- **Evidence:** 18.3/19.0 without the extension: `42704 data type text has no default operator class for access method "gist"`.
- **Suggested fix:** "`-- thêm lớp toán tử GiST cho text (thiếu nó: lỗi 42704 "no default operator class for access method gist")`".

**F14** · `query-performance.md:59` · nit · confidence high
- **Claim:** the HOT paragraph says HOT needs room on the same page, and stops there.
- **What is true:** the cited page names `fillfactor` as the lever for leaving that room.
- **Evidence:** https://www.postgresql.org/docs/18/storage-hot.html: "You can increase the likelihood of sufficient page space for HOT updates by decreasing a table's fillfactor."
- **Suggested fix:** append "Giảm `fillfactor` của bảng cập nhật nhiều để chừa chỗ cho HOT, đổi lại bảng lớn hơn."

**F15** · `query-performance.md:26` · nit · confidence medium
- **Claim:** "cần query identifier".
- **What is true:** the identifier is computed automatically when the module is loaded, because the default `compute_query_id = auto`. The phrase reads like an extra setup step.
- **Evidence:** https://www.postgresql.org/docs/18/pgstatstatements.html ("done automatically if compute_query_id is set to auto or on"); `SHOW compute_query_id` gives `auto` on 18.3/19.0.
- **Suggested fix:** "query identifier được tính tự động khi `compute_query_id = auto` (mặc định); chỉ cần cấu hình nếu đã tắt."

Contradictions with `locking-deep-dive.md`, `transactions-and-isolation-deep-dive.md`, `java/jdbc-transactions-and-paging.md` (and `java/pagination-in-java.md`) on pagination and plan points: **none found**. They agree on:
- `OFFSET` repeating a row after an insert;
- keyset not being a snapshot;
- keeping microseconds in the token;
- sequence values not being returned on rollback;
- server cursors living only inside the transaction unless held;
- non-concurrent `REFRESH` taking `ACCESS EXCLUSIVE`, which specialist-sql does not contradict.

## Checked and correct

**Lab re-run** (both images): all `lab_check`s pass, and every quoted lab value matches. The table lists each quoted value against my run and verification.md.

| Doc and line | Quoted value | My 18.3 run | My 19.0 run | verification.md |
|---|---|---|---|---|
| pagination.md:90 | `OFFSET` index node 50,020 rows vs keyset 20 | 50020 / 20 | 50020 / 20 | 50.020 / 20 |
| pagination.md:90 | Index Only Scan, loops=1, `Heap Fetches: 0` | same | same | — |
| pagination.md:63–73 | five-step concurrency table and RR snapshot 6/6/7 | match | match | — |
| pagination.md:84–86 | late-commit `[2]→[1,2]`; mixed/NULL anchors `[3,4]`, `[6,5]`, `[5]` | match | match | match |
| query-performance.md:65–68 | custom: `Index Only Scan using feed_open`, 12 rows; generic: `Index Scan using feed_pkey`, `Rows Removed by Filter: 1188` | match | match | match |
| query-performance.md:72–75 | estimates 97→903 (18.3), 94→983 (19.0); actual 1000; Seq Scan both times | 107→1013; 1000; Seq Scan | 95→970; 1000; Seq Scan | 97→903 / 94→983 |
| data-model-and-sql.md:45–59 | `A 2 2 / B 1 0`; unnest result `(1,B,2),(2,X,NULL),(3,A,1),(4,B,2)` | match | match | — |
| specialist-sql.md:32 | overlap rejected with `23P01` | match | match | — |
| specialist-sql.md:47 | CYCLE output, exact doc query: `1 f, 2 f, 3 f, 1 t` | match | match | — |
| specialist-sql.md:53 | full-text search `run` → doc 1 | match | match | — |
| specialist-sql.md:59 | partition plan reads only `reading_feb` | match | match | — |
| specialist-sql.md:68 | materialized view 33 → 66 | match | match | — |

The extended-statistics estimates differ from the doc, but this is sampling noise that the doc already discloses; the conclusion does not change.

**data-model-and-sql.md:** about 30 claims checked; all correct except F3, F8, F11 and F12. Confirmed by test or source:
- Identity columns are not unique by themselves (ddl-identity-columns quote).
- `CHECK` accepts NULL (1 row inserted).
- `UNIQUE` allows two NULLs; `NULLS NOT DISTINCT` rejects the second with `23505`.
- `2 NOT IN (1,NULL)` is NULL; `IS DISTINCT FROM` semantics.
- `numeric(12,2)` rounds (1.005→1.01).
- jsonb drops duplicate keys and keeps the last value (`{"a": 3, "b": 1}`).
- `timestamptz` instant equality.
- Empty aggregate: `count 0 / sum NULL`, and zero rows with `GROUP BY`.
- Default window frame includes peers (30/30/60 vs ROWS 10/30/60); `last_value` follows the frame.
- CTE inlining once vs twice referenced; `NOT MATERIALIZED` forces inlining; `MATERIALIZED` blocks pushdown.
- Duplicate source keys with `ON CONFLICT DO UPDATE` give `21000 … cannot affect row a second time`.
- `DO NOTHING RETURNING` gives 0 rows.
- MERGE vs ON CONFLICT wording matches transaction-iso.html.

**pagination.md:** about 25 claims checked; all correct except F1, F9 and F10. Confirmed:
- NULLS default ordering.
- Row comparison is used as an `Index Cond` on the same-direction index.
- n+1 logic and the backward-page query.
- Non-held cursor gone after commit (`34000`).
- `OFFSET` cost grows linearly (`OFFSET 90000` → 90,020 index rows).

**query-performance.md:** about 30 claims checked; all correct except F2, F14 and F15. Confirmed against sql-explain, using-explain, monitoring-stats, indexes-multicolumn, storage-hot and runtime-config:
- `TIMING OFF` still measures total time.
- loops average; buffers include child nodes; `cost` is arbitrary units.
- Kernel cache is not distinguished in I/O stats.
- `work_mem` 4MB per operation; `hash_mem_multiplier` 2.
- PG18 skip scan wording; HOT conditions including the BRIN exception.
- Partial index matched at plan time.
- `EXPLAIN ANALYZE` executes side effects.
- In 18, `ANALYZE` adds `Buffers` without `BUFFERS` (locality plans show `Buffers:`). The doc does not misstate this.

**specialist-sql.md:** about 22 claims checked; all correct except F5, F6, F7 and F13. Confirmed:
- `btree_gist` is required for `text WITH =` (`42704` without it).
- CYCLE is checked on the current path.
- `CONCURRENTLY` refresh: an unpopulated view gives `0A000 … not populated`; a view without a unique index gives `55000`.
- A partitioned `UNIQUE` without the partition key gives `0A000 … must include all partitioning columns`.
- Volatility categories; FDW `WHERE` pushdown.

**field-map.md:** about 15 claims checked; all correct except F4.
- The 8 parts of the PG18 manual and their contents (Regression Tests in Part III, ECPG and information_schema in Part IV, archive modules in Part V, pg_ctl/postgres as server applications) match the manual.
- The catalog rows agree with the 8 deep dives.
- PG19 claims checked against the release notes and the 19 manual:
  - replication-and-recovery's `WAIT FOR LSN … WITH (MODE 'standby_replay', TIMEOUT '10s')` ran and returned `success` on 19.0;
  - sequence sync (`FOR ALL SEQUENCES`, `REFRESH SEQUENCES`, not continuous) matches logical-replication-sequences.html.
- The cited reference titles match the pages.

## Not checked
- The full URL sweep (verification.md claims 104/104 HTTP 200) was not re-run; I opened about 15 cited pages and all loaded.
- KB-1..17 structure and the validator were not re-run, per the brief.
- The other four deep dives (transactions-and-locks, queues-and-events, replication-and-recovery, operations-and-migrations) were read only for agreement with the field-map and their PG19 claims, not reviewed line by line.
- The backup/restore, standby and PITR parts of run.sh ran and passed, but their doc claims belong to other groups.
- jsonb GIN `jsonb_ops` vs `jsonb_path_ops`: the docs make no specific claim, so nothing to check.
- No timing or performance claims were re-measured beyond plan row and buffer counts.
