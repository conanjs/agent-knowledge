---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 and named PostgreSQL 19 differences", "Physical and logical labs: 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [wal, replication, cdc, durability, backup, restore, pitr, failover]
---

# Khi nào bản sao thấy dữ liệu và khi nào bản sao lưu cứu được dữ liệu

## Summary
**TL;DR:** Máy chính xác nhận ghi, máy dự phòng ghi nhật ký xuống đĩa và máy dự phòng **áp dụng** thay đổi là ba mốc khác nhau. Standby cũng phát lại một lệnh xóa hợp lệ. Muốn lấy lại dữ liệu, cần một bản còn giữ trạng thái cũ hoặc bản sao lưu có thể phục hồi đến **trước** lần xóa. ✅[^wal][^standby][^pitr][^lab]

**Use this when:** đọc sau khi ghi bị thiếu, cần đồng bộ một số bảng, đổi máy chính, hoặc cần chứng minh backup có thể khôi phục.

**Depth:** WAL, commit đồng bộ/bất đồng bộ, vị trí phát lại, replication vật lý/logic, khác biệt 18–19, khôi phục bản dump và theo thời điểm.

## 1. Theo một lần commit qua bản sao vật lý

**Ba tác nhân:** máy khách gửi giao dịch; máy chính tạo và chuyển WAL (*write-ahead log*, nhật ký đủ để phát lại thay đổi); standby nhận và phát lại. Hình dung sổ kế toán: **đã nhận sổ** khác **đã nhập các bút toán vào báo cáo**. `client → primary → WAL gửi → standby ghi → flush bền → replay → SELECT mới`. WAL phải bền trước khi các trang dữ liệu tương ứng cần được ghi bền; commit không có nghĩa mọi trang bảng đã được ghi riêng tại thời điểm đó. ✅[^intro][^wal][^standby]

| `synchronous_commit` ở primary | Cam kết khi có standby đồng bộ phù hợp và lưu trữ hoạt động đúng | Không được suy ra |
|---|---|---|
| `off` | Có thể trả thành công trước cả local flush; các giao dịch vừa xác nhận có thể mất nếu crash. | Không giống tắt `fsync`; không nên thay đổi toàn cụm vì một số giao dịch chấp nhận mất. ✅[^wal] |
| `local` | Chờ WAL bền ở máy chính, không chờ standby. | Không bảo đảm vừa ghi đã đọc được trên standby. ✅[^wal] |
| `remote_write` | Chờ local flush và standby ghi vào hệ thống tệp. | Crash hệ điều hành standby khác crash tiến trình: dữ liệu chưa nhất thiết bền ở ổ đĩa bên đó. ✅[^wal] |
| `on` (mặc định) | Chờ local flush và flush bền của standby đồng bộ được yêu cầu. | Có thể standby chưa replay. Nếu `synchronous_standby_names` rỗng (mặc định), **không chờ standby**. ✅[^wal][^repcfg] |
| `remote_apply` | Còn chờ bản ghi commit đã replay trên standby đồng bộ được yêu cầu. | Không áp cho mọi replica tùy ý hoặc một ảnh đọc cũ đã mở. Thiếu đủ standby đồng bộ theo cấu hình có thể làm commit chờ. ✅[^wal][^standby][^iso] |

Nếu `synchronous_standby_names` rỗng, cả bốn chế độ **khác `off`** chỉ có bảo đảm local flush giống `on`; chọn `remote_apply` riêng lẻ không biến replica bất đồng bộ thành đồng bộ. ✅[^wal][^repcfg]

**Commit chờ standby đồng bộ không có hạn chót từ timeout của câu lệnh.** Commit có thể không bao giờ hoàn tất nếu standby đồng bộ bị sập. ✅[^standby] Trong lúc chờ đó, `statement_timeout` và `transaction_timeout` không cắt được việc chờ. Hủy backend (`pg_cancel_backend` hoặc client gửi cancel) chỉ dừng chờ: transaction **đã commit cục bộ**, client nhận WARNING “canceling wait for synchronous replication … The transaction has already committed locally” kèm thẻ thành công (`INSERT 0 1`). Không coi một lần hủy hay timeout ở client là “chưa ghi”. Lab review 18.3/19.0, primary đặt `synchronous_standby_names='*'`: khi standby tạm dừng replay, `off`, `local`, `remote_write` và `on` trả ngay (standby vẫn 0 hàng), còn `remote_apply` đứng ở `wait_event=SyncRep`; khi standby dừng hẳn, `local` trả ngay, còn `on` vẫn ở `SyncRep` sau 4 s dù đặt `statement_timeout=1s` hoặc `transaction_timeout=1s`, rồi cho WARNING trên sau `pg_cancel_backend`. Khi `synchronous_standby_names` rỗng, cả bốn chế độ khác `off` trả ngay dù replay đang tạm dừng. ✅[^rerun]

**Thực nghiệm, hai tiến trình PostgreSQL khác thư mục dữ liệu:** standby đang chạy và đã xác nhận trạng thái `paused`; primary chèn hàng `id=99` rồi commit, không cấu hình standby đồng bộ. Đọc mới ở standby được **0** hàng. Sau resume và đợi vị trí replay đạt mốc đã lấy trên primary **sau commit**, truy vấn mới được **1**. Như vậy “nhận thành công từ máy chính” không phải hợp đồng *read-your-writes* trên replica bất kỳ. Lab dùng Unix socket trên cùng máy, không đo độ trễ mạng thực. ✅[^lab][^admin][^standby]

**Thiết kế đọc sau ghi:** đơn giản nhất là mở lần đọc mới trên primary vừa xác nhận ghi. Hoặc truyền mốc WAL (*log sequence number*, LSN) **không sớm hơn bản ghi commit**, đợi đúng standby của cùng lịch sử WAL áp dụng đến mốc rồi mới mở ảnh đọc. Lab lấy `pg_current_wal_flush_lsn()` sau commit với `synchronous_commit=on` và không có standby đồng bộ. Nếu dùng `off`, vị trí đã flush có thể còn sau lưng giao dịch vừa xác nhận: không dùng phép đo đó như cùng một bảo đảm. PG18 có thể so `pg_last_wal_replay_lsn()` với mốc trong vòng đợi có thời hạn; nếu quá hạn, chuyển sang primary hoặc báo chưa đồng bộ. PG19 thêm `WAIT FOR LSN ... WITH (MODE 'standby_replay', TIMEOUT '10s')`; lab đã chạy riêng trên 19.0. Không so số LSN trần giữa hai cụm hoặc timeline phân nhánh sau failover. `write_lag`/`replay_lag` không phải đồng hồ đếm ngược chính xác đến lúc theo kịp. ✅[^wait][^wal][^admin][^mon][^pitr][^lab]

**Đọc trên standby có thể bị hủy.** Replay xung đột với truy vấn đang chạy trên standby khi gặp bản ghi dọn dẹp của `VACUUM` xóa hàng mà snapshot của truy vấn còn thấy, hoặc khóa `ACCESS EXCLUSIVE` lấy ở primary. Replay chờ tối đa `max_standby_streaming_delay` (mặc định 30 s) rồi hủy câu lệnh đang chạy; session đang đứng yên trong transaction thì bị **ngắt cả kết nối** (manual nêu điều này cho xung đột khóa; lab dưới đây thấy cả với xung đột do dọn dẹp). `hot_standby_feedback=on` (mặc định `off`) tránh xung đột do dọn dẹp, đổi lại primary giữ hàng chết lâu hơn; nó không tránh xung đột khóa. ✅[^hot][^repcfg] Lab review 18.3/19.0, standby đặt `max_standby_streaming_delay=2s`, bảng 1.000 hàng: transaction `REPEATABLE READ` trên standby đọc bảng rồi đứng yên; primary `DELETE` 500 hàng rồi `VACUUM` (cắt 18 → 9 trang). Sau hạn chờ, session standby bị ngắt: `FATAL` `40001` “terminating connection due to conflict with recovery”, chi tiết “User query might have needed to see row versions that must be removed”. Nếu lúc đó session đang chạy một câu lệnh (`pg_sleep`) thì chỉ câu lệnh ấy bị hủy: `ERROR` `40001` “canceling statement due to conflict with recovery”, cùng chi tiết. Bật feedback, cùng kịch bản: `VACUUM` để lại 500 hàng chết “not yet removable”, không cắt trang, transaction trên standby đọc tiếp và commit. Nhưng nếu các hàng đã bị xóa trước snapshot của standby (và feedback đã cập nhật), `VACUUM` vẫn dọn và cắt các trang trống cuối bảng (18 → 9); khóa `ACCESS EXCLUSIVE` của bước cắt này vẫn ngắt session đang giữ khóa bảng, chi tiết “User was holding a relation lock for too long”. Ứng dụng đọc trên replica cần bỏ kết nối đã bị ngắt, mở kết nối mới rồi retry, hoặc quay về primary. ✅[^rerun]

## 2. Đồng bộ cấp cụm, cấp bảng hay cấp nghiệp vụ?

| Cơ chế | Đơn vị, đường đi | Phù hợp | Biên |
|---|---|---|---|
| Physical streaming | Base backup cấp cụm + WAL vật lý, standby phát lại | Dự phòng và tải đọc; primary và standby phải cùng major và cùng kiến trúc phần cứng | Không chọn riêng một bảng; xóa nhầm cũng phát lại. Truy vấn đọc trên standby có thể bị hủy, hoặc session bị ngắt, khi replay xung đột (§1). Tránh hai primary cùng nhận ghi sau failover: phải cô lập đường ghi cũ trước khi chuyển lưu lượng. ✅[^standby][^hot][^fail] |
| Logical publication/subscription | Publisher công bố thay đổi; mặc định subscriber copy ban đầu rồi áp thay đổi ở các bảng được công bố | Di chuyển một phần dữ liệu, kể cả giữa major tương thích | `UPDATE`/`DELETE` cần *replica identity* để tìm đúng hàng ở đích, thường là khóa chính. Nếu nguồn dùng identity khác `FULL`, đích cũng cần identity phù hợp trên cùng hoặc ít cột hơn. `FULL` có thể đắt hơn. Không tự chuyển DDL; lỗi ràng buộc/schema có thể làm apply dừng. ✅[^pub][^sub][^restr][^conf] |
| Change data capture (CDC), đọc luồng thay đổi | Consumer dùng logical decoding và lưu mốc đã xử lý | Tạo chỉ mục tìm kiếm hay bản chiếu ngoài PostgreSQL | Sau crash có thể nhận lại bản ghi; slot giữ WAL nếu consumer tụt lại. Theo dõi `restart_lsn`, `confirmed_flush_lsn`, dung lượng WAL và giới hạn giữ; đánh đổi giới hạn đĩa với nguy cơ phải đồng bộ lại. ✅[^decode][^repcfg] |
| Outbox nghiệp vụ | Ứng dụng ghi ý định có `event_id`, worker gửi nội dung có nghĩa nghiệp vụ | Ví dụ “đã chấp thuận đơn”, không chỉ “UPDATE một dòng” | Cần hợp đồng chống lặp và thứ tự ở consumer; xem [hộp thư đi](queues-and-events.md). |

**Lab logic:** hai database trong cùng cụm, bảng đích được **tạo trước**. Publication chỉ công bố `sync_item`; sau lần copy đầu, đích thấy lần lượt `before`, rồi `[after,second]`, rồi `[after]`. `ADD COLUMN extra` không tạo cột ở đích; sequence identity đích vẫn chưa phát số dù giá trị id trong hàng đã được copy. Lab tạo logical slot trước khi tạo subscription trong cùng cụm để không chờ chính giao dịch tạo slot. ✅[^lab][^sub][^restr]

**Khác biệt phiên bản quan trọng:** với PostgreSQL **18**, native logical replication không đồng bộ giá trị sequence. PostgreSQL **19** có thể công bố sequence: sao chép ban đầu hoặc yêu cầu `ALTER SUBSCRIPTION ... REFRESH SEQUENCES`; **không liên tục phát mỗi `nextval()`** và DDL vẫn phải điều phối. Không lấy kết quả publication **chỉ có bảng** ở trên để kết luận PG19 không có tính năng này. Tính năng refresh sequence đã đối chiếu manual, không chạy trong lab. ✅[^restr][^seq19][^rel19]

## 3. Backup chỉ được chứng minh khi restore được

| Cần đạt | Phương án | Kiểm chứng và giới hạn |
|---|---|---|
| Chuyển một database hoặc phục hồi chọn đối tượng | `pg_dump -Fc` rồi `pg_restore` vào database trống; bản dump có ảnh nhất quán. Các role/tablespace cấp cụm không nằm trong dump một database. | Lab chạy restore thật rồi so **110.000** dòng `feed` bằng số lượng và dấu kiểm trên bốn cột đã sắp theo id; đối chiếu còn ràng buộc unique của `purchase`. Cùng cụm nên role đã có sẵn; đây không phải kiểm tra khôi phục toàn bộ môi trường. ✅[^dump][^restore][^lab] |
| Quay **cả cụm** về ngay trước lỗi, PITR (*point-in-time recovery*) | Base backup vật lý xong trước mốc đích + chuỗi WAL **liên tục** từ lúc bắt đầu backup đến mốc đó. Khôi phục vào thư mục mới, đúng timeline và target. | Lab tạo restore point `lab_keep_42` sau khi chèn 42, rồi xóa 42 trên primary. Một cụm tách biệt phục hồi đến restore point: primary có **0**, cụm khôi phục có **1**. Dump SQL không làm base cho PITR. ✅[^base][^pitr][^lab] |
| Chịu mất cả vùng/hỏng thiết bị | Giữ bản sao lưu tách biệt, quyền truy cập và khóa mã hóa có thể phục hồi; diễn tập khôi phục sạch | Bài dùng hai thước đo thiết kế mà manual PostgreSQL không định nghĩa: **RPO** (*recovery point objective*) = lượng dữ liệu theo thời gian được phép mất; **RTO** (*recovery time objective*) = thời gian chấp nhận gián đoạn, đo từ sự cố đến khi ứng dụng đọc/ghi đúng, không chỉ thời gian chép tệp. Manual cho biết phần có thể mất theo cấu hình: streaming bất đồng bộ mất các giao dịch đã commit nhưng chưa tới standby, tỷ lệ với độ trễ lúc failover; `synchronous_commit=on` với standby đồng bộ không mất giao dịch đã xác nhận trừ khi cả primary và mọi standby đồng bộ cùng hỏng lưu trữ; PITR chỉ có các segment WAL đã archive, và `archive_timeout` giới hạn tuổi phần chưa archive. ✅[^standby][^wal][^pitr] Sau failover còn mất thời gian dựng lại standby mới. ✅[^fail] Lab cục bộ không đo hai mục tiêu này. |

**Checklist diễn tập:** (1) chọn dữ liệu kiểm chứng trước và sau một mốc; (2) phục hồi trong cụm không nhận lưu lượng; (3) đối chiếu ràng buộc, quyền, sequence cho lần ghi kế tiếp và truy vấn nghiệp vụ chứ không chỉ thấy server mở cổng; (4) ghi lượng mất thật và thời gian mở dịch vụ; (5) xác minh lại sau nâng major. Không đặt kho WAL duy nhất cùng ổ với primary như lab dùng để minh họa. ✅[^pitr][^dump][^standby]

## References
- [Write-Ahead Logging](https://www.postgresql.org/docs/18/wal-intro.html) — PostgreSQL Global Development Group, living. Backs: trình tự ghi. [^intro]
- [Write Ahead Log](https://www.postgresql.org/docs/18/runtime-config-wal.html) — cùng tác giả, living. Backs: các mức xác nhận. [^wal]
- [Log-Shipping Standby Servers](https://www.postgresql.org/docs/18/warm-standby.html) — cùng tác giả, living. Backs: streaming và synchronous standby. [^standby]
- [Replication](https://www.postgresql.org/docs/18/runtime-config-replication.html) — cùng tác giả, living. Backs: mặc định và retention slot. [^repcfg]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — cùng tác giả, living. Backs: ảnh đọc cũ. [^iso]
- [System Administration Functions](https://www.postgresql.org/docs/18/functions-admin.html) — cùng tác giả, living. Backs: LSN, pause và resume. [^admin]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — cùng tác giả, living. Backs: giới hạn số liệu lag. [^mon]
- [WAIT](https://www.postgresql.org/docs/19/sql-wait.html) — cùng tác giả, living. Backs: lệnh riêng của PG19. [^wait]
- [Failover](https://www.postgresql.org/docs/18/warm-standby-failover.html) — cùng tác giả, living. Backs: cô lập primary cũ và khôi phục dịch vụ. [^fail]
- [Publication](https://www.postgresql.org/docs/18/logical-replication-publication.html) — cùng tác giả, living. Backs: identity và thay đổi bảng. [^pub]
- [Restrictions](https://www.postgresql.org/docs/18/logical-replication-restrictions.html) — cùng tác giả, living. Backs: DDL và sequence trong 18. [^restr]
- [Conflicts](https://www.postgresql.org/docs/18/logical-replication-conflicts.html) — cùng tác giả, living. Backs: xung đột ở đích. [^conf]
- [Logical Decoding Concepts](https://www.postgresql.org/docs/18/logicaldecoding-explanation.html) — cùng tác giả, living. Backs: vị trí đã xử lý, redelivery, slot. [^decode]
- [CREATE SUBSCRIPTION](https://www.postgresql.org/docs/18/sql-createsubscription.html) — cùng tác giả, living. Backs: cùng cluster và slot. [^sub]
- [Replicating Sequences](https://www.postgresql.org/docs/19/logical-replication-sequences.html) — cùng tác giả, living. Backs: sequence PG19 và giới hạn refresh. [^seq19]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — cùng tác giả, 2026. Backs: tính năng mới. [^rel19]
- [pg_dump](https://www.postgresql.org/docs/18/app-pgdump.html) — cùng tác giả, living. Backs: phạm vi dump. [^dump]
- [pg_restore](https://www.postgresql.org/docs/18/app-pgrestore.html) — cùng tác giả, living. Backs: phục hồi archive. [^restore]
- [pg_basebackup](https://www.postgresql.org/docs/18/app-pgbasebackup.html) — cùng tác giả, living. Backs: bản sao vật lý. [^base]
- [Continuous Archiving and Point-in-Time Recovery](https://www.postgresql.org/docs/18/continuous-archiving.html) — cùng tác giả, living. Backs: chuỗi WAL, target và timeline. [^pitr]
- [Hot Standby](https://www.postgresql.org/docs/18/hot-standby.html) — cùng tác giả, living. Backs: xung đột giữa truy vấn trên standby và replay, `hot_standby_feedback`. [^hot]
- [Thực nghiệm khôi phục và nhân bản](../../research/postgresql/application-lab/run.sh) — phép thử đủ hai bản. [^lab]
- Lab review ngày 2026-12-01 — image `postgres:latest` (18.3) và `postgres:19` (19.0), primary và standby streaming ở hai container trên một mạng Docker riêng (`pg_basebackup -R -X stream -C -S sb1`, standby đặt `max_standby_streaming_delay=2s`): `INSERT` với từng mức `synchronous_commit` khi `synchronous_standby_names` rỗng hoặc `'*'`, khi standby tạm dừng replay hoặc đã dừng, đọc `wait_event` sau 2–4 s rồi `pg_cancel_backend`; một transaction `REPEATABLE READ` trên standby trong lúc primary `DELETE` + `VACUUM`, có và không có `hot_standby_feedback`. Chạy lại cùng ngày trên cùng hai image, standby là postmaster thứ hai trong cùng container (`pg_basebackup -R -X stream -C -S sb1`, `max_standby_streaming_delay=2s`), bảng 1.000 hàng, `autovacuum_enabled=off`, `psql` với `\set VERBOSITY verbose`: session standby đứng yên sau `SELECT count(*)` → `FATAL: 40001: terminating connection due to conflict with recovery`; session đang chạy `SELECT pg_sleep(6), count(*)` → `ERROR: 40001: canceling statement due to conflict with recovery`; bật feedback rồi `DELETE` + `VACUUM` sau khi standby đã mở snapshot → `500 are dead but not yet removable`, `pages: 0 removed`, transaction standby commit bình thường; bật feedback, `DELETE` trước rồi đợi 12 s cho feedback cập nhật, mới mở snapshot trên standby và `VACUUM` → `truncated 18 to 9 pages` và session standby bị ngắt với chi tiết “User was holding a relation lock for too long”. Backs: §1 commit chờ standby đồng bộ, đọc trên standby bị hủy hoặc bị ngắt. [^rerun]

## Related
- [Chạy lại lab](reproduce-lab.md)
- [Vận hành ứng dụng và thay đổi dữ liệu đang phục vụ](operations-and-migrations.md)
