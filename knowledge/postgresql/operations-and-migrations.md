---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Migration and role checks: 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [pool, timeout, privileges, rls, migration, vacuum, monitoring, upgrade]
---

# Vận hành PostgreSQL trong vòng đời của một ứng dụng

## Summary
**TL;DR:** Lỗi vận hành thường nằm ở ranh giới: nhiều tiến trình dùng chung giới hạn kết nối; migration giữ khóa trong khi bản ứng dụng cũ vẫn chạy; hoặc user chạy test là chủ bảng nên không thấy chính sách dành cho user thường. Thử đúng vai trò, đúng thứ tự triển khai và có đường lui trước khi lấy kết quả làm bảo đảm. ✅[^conn][^alter][^rls]

**Use this when:** triển khai dịch vụ mới, đổi schema có dữ liệu, truy tìm backlog kết nối hoặc xây checklist trực vận hành.

**Depth:** ngân sách kết nối, thời hạn, phân quyền nhiều tenant, migration nhiều pha, dọn dữ liệu cũ, theo dõi và nâng phiên bản.

## 1. Kết nối cũng là một tài nguyên hữu hạn

Pool giống quầy có số nhân viên cố định: thêm người đứng xếp hàng không tạo thêm nhân viên. **Ba tác nhân:** request mượn kết nối qua pool; pool giữ hoặc trả một kết nối; PostgreSQL gán tài nguyên cho kết nối và thực thi. `request → hàng chờ ở pool → kết nối → backend → SQL`. Một transaction nhiều lệnh cần ở trên **cùng backend**. Trạng thái session (`SET`, bảng tạm, prepared statement có tên, `LISTEN`, khóa tư vấn cấp session) không phải trạng thái của request. Với bộ chia kết nối theo transaction, kiểm tra khả năng cụ thể của sản phẩm và phiên bản; đừng giả định một session logic là một backend vật lý cố định. ✅[^conn][^tx][^set][^listen][^prepare]

**Ví dụ lập ngân sách, không phải mặc định:** nếu DBA dành 80 kết nối cho dịch vụ, 8 tiến trình × pool 10 dùng hết 80; lúc rolling deploy có 12 tiến trình thì `12 × 10 = 120`, vượt 40. Tính cả worker, công cụ vận hành, dịch vụ khác và slot quản trị dự phòng; giảm pool mỗi tiến trình hoặc đặt giới hạn chung, sau đó đo thời gian chờ mượn và tải thực. Nâng `max_connections` tăng tài nguyên server phải dành ra, không phải cách chữa mặc định. ✅[^conn]

| Bộ hẹn giờ ở đâu? | Ý nghĩa | Khi chưa đặt |
|---|---|---|
| Deadline của request / timeout lấy kết nối ở client | Ứng dụng quyết định chờ pool và người dùng bao lâu; hủy request không tự chứng minh server đã hủy lệnh hay đã rollback. | Do driver/pool quy định, không có giá trị chung từ PostgreSQL. |
| `statement_timeout` phía server | Giới hạn **một câu lệnh** từ khi tới server; thời gian đợi khóa có tính vào. | PG18 mặc định `0` = không giới hạn ở cơ chế này. ✅[^timeouts] |
| `lock_timeout` phía server | Giới hạn **mỗi lần chờ lấy khóa**, không phải tổng thời gian transaction. Khi cả hai timeout đều dương, đặt nó bằng hoặc dài hơn `statement_timeout` thường không có ích vì thời hạn của câu lệnh hết trước. | PG18 mặc định `0` = không giới hạn ở cơ chế này. ✅[^timeouts] |
| `idle_in_transaction_session_timeout` | Ngắt session đứng yên chờ lệnh mới **trong** transaction, tránh giữ khóa và ảnh đọc quá lâu. | PG18 mặc định `0`; không giới hạn một truy vấn đang chạy. ✅[^timeouts] |
| `transaction_timeout` (từ PG17) | Giới hạn **toàn bộ** một transaction, cả transaction mở bằng `BEGIN` lẫn transaction ngầm của một câu lệnh; quá hạn thì server **ngắt session**. Nếu nó ngắn hơn hoặc bằng `idle_in_transaction_session_timeout` hay `statement_timeout`, timeout dài hơn bị bỏ qua. Phép đo nằm ở [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) §3.7. Cả nó và `statement_timeout` đều không cắt việc commit đang chờ standby đồng bộ (xem [nhân bản](replication-and-recovery.md) §1). | Mặc định `0` trên 18.3 và 19.0. ✅[^timeouts][^rerun] |

Mẫu cho một transaction nhạy độ trễ: `BEGIN; SET LOCAL lock_timeout='500ms'; SET LOCAL statement_timeout='2s'; ... COMMIT;`. Hai giá trị là ví dụ, không phải khuyến nghị cho mọi workload. Xác nhận bằng `SHOW` trên **đúng** database/role. Nếu lệnh lỗi, rollback trước khi dùng lại kết nối; `SET LOCAL` hết hiệu lực lúc transaction kết thúc. ✅[^set][^timeouts][^tx]

## 2. Bảo vệ dữ liệu theo hai lớp

**Lớp đối tượng:** tách role chủ sở hữu/migration khỏi role ứng dụng. Cấp `USAGE` schema và chỉ các quyền bảng/sequence cần; quyền trên đối tượng đã tồn tại và `ALTER DEFAULT PRIVILEGES` cho đối tượng tạo sau bởi **đúng role** là hai việc khác nhau. Schema là không gian tên, không phải database riêng; không đưa schema mà user không tin cậy được phép `CREATE` vào `search_path` của mã đặc quyền. Dùng tham số cho giá trị. Đối với kết nối libpq qua mạng, `sslmode=verify-full` kiểm chuỗi tin cậy và tên máy; không suy từ “đã mã hóa” thành “đã xác thực đúng máy”. ✅[^priv][^defpriv][^schema][^tls]

**Lớp hàng (RLS, row-level security):** quyền `SELECT` cho biết có được truy vấn bảng hay không; policy xác định **hàng nào** được thấy. `USING` lọc hàng hiện có, `WITH CHECK` kiểm hàng mới của thao tác chèn/cập nhật. RLS bật mà không có policy cho user thường → mặc định không thấy hàng. Chủ bảng thường vượt RLS trừ khi `FORCE ROW LEVEL SECURITY`; superuser/`BYPASSRLS` không phải user để kiểm thử tính cô lập tenant. RLS không điều khiển thao tác toàn bảng như `TRUNCATE`. ✅[^rls]

```sql
-- owned_note(owner_name name, memo text) đã bật RLS.
CREATE POLICY notes_read ON owned_note FOR SELECT USING (owner_name=current_user);
```

Lab có hai hàng `('lab_reader','alpha')`, `('another_reader','beta')`. Kết quả khi `SET ROLE lab_reader` đã có quyền SELECT: trước policy **0** hàng; sau policy **chỉ `alpha`**. Mẫu này dùng một database role để minh họa, không suy ra mỗi end user của hệ thống phải có một role. Nếu dùng một login chung cho mọi tenant, `current_user` đó không tự phân biệt tenant. Context tenant phải đến từ biên xác thực đáng tin và được quản lý đúng vòng đời kết nối. ✅[^rls][^lab]

## 3. Migration có người dùng đang ghi

**Ví dụ bổ sung một quy tắc số lượng không âm.** Có một hàng cũ `qty=-5`. Đưa luật vào ngay mà chưa quét toàn bảng, sửa dữ liệu cũ rồi xác thực:

```sql
ALTER TABLE migration_demo ADD CONSTRAINT positive_qty CHECK (qty>=0) NOT VALID;
-- Triển khai mã mới; sửa dữ liệu cũ theo đúng nghiệp vụ, theo lô.
ALTER TABLE migration_demo VALIDATE CONSTRAINT positive_qty;
```

Lab: sau `NOT VALID`, thêm `qty=-1` **bị từ chối**; `VALIDATE` **thất bại** vì hàng `-5` đã tồn tại. Sửa hàng đó thành 0 trong fixture và validate lại thành công (`convalidated=true`). `NOT VALID` không có nghĩa là tắt quy tắc cho mọi lần ghi; cũng không bỏ nhu cầu lấy khóa khi thay schema. `CHECK(qty>=0)` riêng lẻ không cấm `NULL`. ✅[^alter][^constraints][^lab]

Hai bước lấy khóa khác nhau, và đó là lý do tách đôi: `ADD CONSTRAINT … CHECK … NOT VALID` lấy `ACCESS EXCLUSIVE` nhưng không quét bảng nên chỉ giữ ngắn (vẫn nên đặt `lock_timeout`); `VALIDATE CONSTRAINT` quét toàn bảng nhưng chỉ giữ `SHARE UPDATE EXCLUSIVE`, nên đọc và ghi vẫn chạy. ✅[^alter] Lab review 18.3/19.0 đọc `pg_locks` của chính session trong transaction: `AccessExclusiveLock` sau `ADD … NOT VALID`, `ShareUpdateExclusiveLock` sau `VALIDATE`. ✅[^rerun]

| Pha | Làm gì | Nếu có sự cố |
|---|---|---|
| Mở rộng | Thêm cột tương thích ngược; chuẩn bị giá trị mặc định và tính nullable. Thêm cột với default không volatile (hằng số, `now()`) không viết lại bảng; default volatile (`random()`, `clock_timestamp()`), cột identity, cột generated `STORED` hoặc kiểu domain có ràng buộc **sẽ** viết lại toàn bảng và chỉ mục. ✅[^alter] Lab review 18.3/19.0 so `pg_relation_filenode` trước/sau: đổi với `random()`, `clock_timestamp()`, identity và `STORED`; không đổi với `DEFAULT 5`, `DEFAULT now()` và cột generated `VIRTUAL` của PG18. ✅[^rerun] | Phân biệt **tránh rewrite** với **không lấy khóa**: `ADD COLUMN … DEFAULT 5` không viết lại nhưng vẫn giữ `AccessExclusiveLock` (lab review). Giới hạn chờ khóa, chọn cửa sổ thích hợp, kiểm tra blocker. ✅[^alter][^lock][^rerun] |
| Chuyển dữ liệu | Ghi tương thích với cả hai phiên bản; backfill theo khóa ổn định, lô ngắn, có checkpoint và điều kiện không ghi đè giá trị mới. | Khởi động lại từ checkpoint, đếm/sampling giá trị sai; theo dõi WAL, replica lag và dead tuples. ✅[^upd][^vac][^mon] |
| Tạo chỉ mục | Trên bảng thường đang ghi, `CREATE INDEX CONCURRENTLY` cho phép ghi tiếp nhưng tốn thêm lần quét/đợi. | Không chạy trong transaction block kể cả wrapper tự bọc của migration tool. Xem `pg_index.indisvalid` sau lỗi, xử lý chỉ mục invalid có chủ đích. Không suy từ “concurrently” thành không có bất kỳ lock nào. ✅[^ci] |
| Chuyển đọc rồi thu hẹp | Validate trước khi dựa vào luật, chuyển luồng đọc, quan sát; chỉ xóa cấu trúc cũ sau khi không còn writer cũ hoặc nhu cầu rollback ứng dụng. | Rollback binary không phục hồi được dữ liệu do `DROP` xóa; cần bản sao/khôi phục đã diễn tập. ✅[^alter][^pitr] |

## 4. Dọn dẹp, theo dõi, nâng cấp

| Dấu hiệu | Cơ chế và phép kiểm tra | Tránh kết luận sai |
|---|---|---|
| Nhiều update/delete, bảng vẫn to | MVCC giữ phiên bản cũ; `VACUUM` thường trả chỗ **cho bảng dùng lại**, `ANALYZE` cập nhật thống kê planner. Xem `n_dead_tup`, `last_autovacuum`, `last_autoanalyze` trong `pg_stat_user_tables` cùng tuổi transaction. | `n_dead_tup` là **ước tính**; không phải cứ vacuum xong tệp sẽ nhỏ. `VACUUM FULL` viết lại và cần khóa mạnh; autovacuum không tự làm `FULL`. ✅[^vac][^mon] |
| Ghi ít nhưng tuổi transaction ID cao | Freezing bảo vệ việc so sánh định danh giao dịch hữu hạn. Transaction mở lâu, prepared transaction cũ và replication slot cũ đều cản dọn bản cũ và freezing. Slot không chỉ giữ WAL: logical slot giữ `catalog_xmin`, physical slot của standby bật `hot_standby_feedback` giữ `xmin`; kiểm `age(xmin)`, `age(catalog_xmin)` trong `pg_replication_slots`. ✅[^vac][^repcfg] Lab review 18.3/19.0: logical slot mới tạo có `catalog_xmin`, slot của standby có `xmin` sau khi bật feedback, và `VACUUM` ở primary báo 500 hàng chết “not yet removable”. ✅[^rerun] | Không tắt autovacuum để né chi phí mà bỏ qua wraparound. Có [bài chuyên về freezing](../performance/postgresql-mvcc-xid-wraparound-deep-dive.md). ✅[^vac][^repcfg] |
| Độ trễ đột biến | Đối chiếu wait events, số kết nối, WAL/checkpoint, I/O, tệp tạm, query thay đổi, replication và dung lượng đĩa cùng trục thời gian. | Cache hit cao không chứng minh độ trễ thấp; kết nối chờ khóa vẫn có cache tốt. ✅[^mon][^wal] |
| Đổi phiên bản | Phân biệt cập nhật **minor** trong cùng major và chuyển **major**. Đọc release notes, kiểm tra extension/collation, thử `pg_upgrade --check` nếu chọn nâng tại chỗ, hoặc dump/restore hay logical replication tùy ràng buộc downtime. | `--check` là kiểm tra điều kiện chứ không chứng minh cutover/rollback thành công. Diễn tập bằng bản sao, kiểm kết quả và các plan quan trọng sau nâng. ✅[^up][^pgu] |

## References
- [Connections and Authentication](https://www.postgresql.org/docs/18/runtime-config-connection.html) — PostgreSQL Global Development Group, living. Backs: giới hạn kết nối. [^conn]
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — cùng tác giả, living. Backs: session và transaction. [^tx]
- [SET](https://www.postgresql.org/docs/18/sql-set.html) — cùng tác giả, living. Backs: session/local. [^set]
- [LISTEN](https://www.postgresql.org/docs/18/sql-listen.html) — cùng tác giả, living. Backs: trạng thái listener. [^listen]
- [PREPARE](https://www.postgresql.org/docs/18/sql-prepare.html) — cùng tác giả, living. Backs: prepared statement của session. [^prepare]
- [Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — cùng tác giả, living. Backs: timeout và mặc định. [^timeouts]
- [Privileges](https://www.postgresql.org/docs/18/ddl-priv.html) — cùng tác giả, living. Backs: quyền trên đối tượng. [^priv]
- [ALTER DEFAULT PRIVILEGES](https://www.postgresql.org/docs/18/sql-alterdefaultprivileges.html) — cùng tác giả, living. Backs: đối tượng tương lai. [^defpriv]
- [Schemas](https://www.postgresql.org/docs/18/ddl-schemas.html) — cùng tác giả, living. Backs: search_path. [^schema]
- [SSL Support](https://www.postgresql.org/docs/18/libpq-ssl.html) — cùng tác giả, living. Backs: verify-full. [^tls]
- [Row Security Policies](https://www.postgresql.org/docs/18/ddl-rowsecurity.html) — cùng tác giả, living. Backs: policy và ngoại lệ. [^rls]
- [ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html) — cùng tác giả, living. Backs: NOT VALID, khóa và rewrite. [^alter]
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — cùng tác giả, living. Backs: null và CHECK. [^constraints]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — cùng tác giả, living. Backs: khóa của DDL. [^lock]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — cùng tác giả, living. Backs: backfill có điều kiện. [^upd]
- [CREATE INDEX](https://www.postgresql.org/docs/18/sql-createindex.html) — cùng tác giả, living. Backs: tạo đồng thời và invalid index. [^ci]
- [Routine Vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) — cùng tác giả, living. Backs: dọn phiên bản và freezing. [^vac]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — cùng tác giả, living. Backs: quan sát. [^mon]
- [Replication](https://www.postgresql.org/docs/18/runtime-config-replication.html) — cùng tác giả, living. Backs: WAL retention. [^repcfg]
- [Write Ahead Log](https://www.postgresql.org/docs/18/runtime-config-wal.html) — cùng tác giả, living. Backs: checkpoint. [^wal]
- [Continuous Archiving and Point-in-Time Recovery](https://www.postgresql.org/docs/18/continuous-archiving.html) — cùng tác giả, living. Backs: rollback dữ liệu. [^pitr]
- [Upgrading a PostgreSQL Cluster](https://www.postgresql.org/docs/18/upgrading.html) — cùng tác giả, living. Backs: minor/major. [^up]
- [pg_upgrade](https://www.postgresql.org/docs/18/pgupgrade.html) — cùng tác giả, living. Backs: kiểm tra tương thích. [^pgu]
- [Lab migration và RLS](../../research/postgresql/application-lab/planner-and-ddl.sql) — đo bằng role thường và dữ liệu cũ vi phạm. [^lab]
- Lab review ngày 2026-12-01 — image `postgres:latest` (18.3) và `postgres:19` (19.0), mặc định: trong một transaction chạy từng lệnh `ALTER TABLE` (`ADD CONSTRAINT … CHECK … NOT VALID`, `VALIDATE CONSTRAINT`, `ADD COLUMN` với default hằng, `now()`, `random()`, `clock_timestamp()`, identity, generated `STORED`/`VIRTUAL`) rồi đọc `pg_locks` của chính session và so `pg_relation_filenode` trước/sau; đọc `pg_settings` cho các timeout; trên cụm có standby streaming, tạo logical slot rồi đọc `xmin`/`catalog_xmin` trong `pg_replication_slots`, và chạy `VACUUM (VERBOSE)` ở primary khi standby bật `hot_standby_feedback`. Chạy lại cùng ngày trên cùng hai image: thêm cột kiểu domain `CHECK (VALUE > 0)` (có và không có default) cũng đổi `pg_relation_filenode`; primary đặt `synchronous_standby_names='*'`, standby đã dừng, `INSERT` dưới `statement_timeout=1000`, dưới `transaction_timeout=1000`, và một khối `BEGIN … COMMIT` dưới `transaction_timeout=1000` đều còn `wait_event=SyncRep` sau 4 s, chỉ dừng khi `pg_cancel_backend` (WARNING “already committed locally”, session vẫn dùng tiếp được). Backs: khóa của NOT VALID/VALIDATE, rewrite khi thêm cột, mặc định `transaction_timeout`, timeout không cắt commit chờ standby đồng bộ, slot giữ `xmin`. [^rerun]

## Related
- [Nhân bản và khôi phục](replication-and-recovery.md)
- [Chỉ mục và kế hoạch](query-performance.md)
