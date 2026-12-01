---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Two concurrent backends: PostgreSQL 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [acid, mvcc, isolation, row-lock, deadlock, serialization, optimistic-lock]
---

# Giao dịch, ảnh đọc và hai người cùng ghi

## Summary
**TL;DR:** `BEGIN`/`COMMIT` gom nhiều thay đổi thành một đơn vị; không tự làm mọi quyết định “đọc rồi ghi” an toàn trước giao dịch khác. Chọn cơ chế theo **điều phải luôn đúng**: ràng buộc, cập nhật có điều kiện, khóa trên tài nguyên chung hoặc mức `SERIALIZABLE` kèm thử lại. ✅[^tx][^iso][^lock][^constraint]

**Use this when:** hai yêu cầu cùng nhận việc, ghi đè trạng thái, giữ chỗ cuối cùng hoặc kiểm tra một quy tắc trải trên nhiều dòng.

**Depth:** ý nghĩa ACID, mặc định ảnh đọc ở từng mức, quy tắc chọn khóa, hai lịch xen kẽ giống nhau cho kết quả khác và cách xử lý lỗi.

## Bốn tính chất và chỗ chúng dừng lại

| Tính chất | Ví dụ chuyển 10 đơn vị từ A sang B | Không được suy ra |
|---|---|---|
| **Atomicity**, nguyên tử | Hai cập nhật cùng commit hoặc cùng rollback. | Email đã gửi qua mạng không tự rollback; `nextval()` cũng không hoàn số. ✅[^tx][^seq] |
| **Consistency**, nhất quán | Ràng buộc như `CHECK(balance>=0)` từ chối giá trị sai. | PostgreSQL không tự biết quy tắc “phải còn một người trực”; ứng dụng phải mô hình hóa nó. ✅[^constraint][^iso] |
| **Isolation**, cô lập | Ảnh đọc quyết định phiên nào thấy thay đổi nào. | Mặc định không phải chạy lần lượt mọi giao dịch. ✅[^iso] |
| **Durability**, bền vững | Với cấu hình ghi bền thông thường, commit đã xác nhận được bảo vệ bởi nhật ký ghi trước (*write-ahead log*, WAL). | Không thay bản sao lưu; `synchronous_commit=off` đổi lời hứa với giao dịch mới xác nhận. ✅[^wal] |

**Mô hình:** đọc như xem ảnh chụp thay vì mở sổ đang bị tẩy. MVCC (*multi-version concurrency control*, quản lý nhiều phiên bản) cho phép đọc phiên bản phù hợp trong khi một phiên khác sửa. Một giao dịch vẫn thấy thay đổi của chính mình. Ảnh đọc không phải khóa để người khác khỏi sửa: có thể đọc cùng một ảnh rồi cập nhật *hai* hàng khác nhau. ✅[^mvcc][^iso]

| `BEGIN ISOLATION LEVEL ...` | Dữ liệu từ giao dịch khác mà `SELECT` thường nhìn thấy | Biên cần nhớ |
|---|---|---|
| `READ UNCOMMITTED` | Trong PostgreSQL hành xử như `READ COMMITTED`. | Không bật được đọc dữ liệu bẩn theo cách này. ✅[^iso] |
| `READ COMMITTED` (mặc định khi cấu hình không đổi) | Ảnh mới đầu mỗi câu lệnh. | Hai lần đọc có thể khác; `UPDATE` gặp hàng đang sửa có thể đợi rồi xét lại `WHERE` trên phiên bản đã commit. ✅[^iso] |
| `REPEATABLE READ` | Theo ảnh chụp ở câu lệnh đầu tiên không thuộc nhóm điều khiển giao dịch (kể cả `SAVEPOINT`), `SET`/`RESET`/`SHOW`, `SET CONSTRAINTS`, `LOCK TABLE`, `LISTEN`/`UNLISTEN`/`NOTIFY`, `CHECKPOINT`, **không phải** thời điểm gửi `BEGIN`. Ngoài truy vấn và lệnh thay đổi dữ liệu, `COPY`, `DO`, `CREATE TEMP TABLE`, `EXPLAIN` cũng chốt ảnh. ✅[^iso][^pquery][^rerun] | PostgreSQL không có phantom read ở mức này; vẫn có thể sai quy tắc trên nhiều hàng (*write skew*). Sửa một hàng đã thay đổi sau ảnh có thể cần thử lại. ✅[^iso] |
| `SERIALIZABLE` | Ảnh nhất quán, cộng theo dõi quan hệ đọc–ghi. | Các giao dịch serializable commit được phải tương đương một thứ tự tuần tự. Có thể báo `40001` thay vì chặn; các đường ghi liên quan cần cùng tuân thiết kế. ✅[^iso][^retry] |

## Thử cùng một quyết định với hai phiên

Hai bác sĩ `1,2` đang trực. Quy tắc: chỉ được rời ca khi thấy còn người khác. **Ba tác nhân:** A đếm số người đang trực (cả hai hàng) rồi ghi hàng 1; B đếm như vậy rồi ghi hàng 2; PostgreSQL phát ảnh đọc và phân xử commit. `A → đọc 2 → ghi 1 = nghỉ → COMMIT`; `B → đọc 2 → ghi 2 = nghỉ → COMMIT hoặc 40001`. Hai session đều dùng **cùng** mức cô lập trong mỗi lần chạy. ✅[^iso][^lab]

| Bước | A | B | Ý nghĩa |
|---|---|---|---|
| 1 | `SELECT count(*) ... WHERE on_call` → 2 | Cùng truy vấn → 2 | Cả hai lần đọc xong trước lần ghi đầu. |
| 2 | `UPDATE roster SET on_call=false WHERE id=1` | `UPDATE ... WHERE id=2` | Hai hàng khác nhau; khóa một hàng không bảo vệ cả điều kiện đếm. |
| 3, chạy ở `REPEATABLE READ` | Commit | Commit | Còn **0**, trái nghiệp vụ. |
| 3, chạy lại từ đầu ở `SERIALIZABLE` | Commit | Lịch thử này nhận `40001` khi commit | Còn **1**. Không dựa vào việc chính phiên B sẽ luôn là bên bị hủy. |

## Chọn cơ chế nhỏ nhất đủ bảo vệ quy tắc

| Quy tắc | Mẫu | Điều kiện và phản ví dụ |
|---|---|---|
| Chỉ một hàng theo khóa nghiệp vụ | `UNIQUE (tenant_id,ref)` + `INSERT ... ON CONFLICT ...` | Hai `SELECT` thấy chưa tồn tại không tương đương ràng buộc. `FOR UPDATE` khóa hàng tìm thấy, không khóa hàng chưa tồn tại. ✅[^constraint][^ins][^lock] |
| Chỉ trừ nếu còn đủ | `UPDATE stock SET qty=qty-$2 WHERE id=$1 AND $2>0 AND qty >= $2 RETURNING qty` | Tất cả writer phải giữ cùng quy tắc; 0 hàng nghĩa không cập nhật (id thiếu, lượng không hợp lệ hoặc không đủ). `NOT NULL` và `CHECK(qty>=0)` là chốt cuối. ✅[^iso][^upd][^constraint] |
| Không ghi đè bản chỉnh sửa mới hơn | `UPDATE draft SET body=$3,version=version+1 WHERE id=$1 AND version=$2 RETURNING version` | 0 hàng thì đọc lại hoặc báo xung đột; không “retry” bằng cách ghi đè mù. Mọi đường ghi phải tăng version. ✅[^upd][^iso] |
| Cần đọc rồi đổi cùng hàng | `SELECT ... FOR UPDATE` **trong transaction**, rồi cập nhật qua cùng kết nối | Chặn writer/locker xung đột nhưng `SELECT` thường vẫn đọc phiên bản nhìn thấy được. `NOWAIT` báo lỗi thay chờ; `SKIP LOCKED` bỏ qua hàng bị khóa, hợp lấy việc chứ không hợp báo cáo đủ hàng. ✅[^lock][^sel] |
| Quy tắc qua nhiều hàng/bảng | Tạo một nơi sở hữu khóa nghiệp vụ chung, hoặc phối hợp mọi writer qua cùng hàng cha/định danh tư vấn, hoặc dùng `SERIALIZABLE` + retry toàn giao dịch. | Với phương án phối hợp: lấy khóa xong mới kiểm tra mọi bảng bằng **câu lệnh riêng** ở `READ COMMITTED`. Chỉ khóa hàng cha không thay đổi ở `REPEATABLE READ` không làm mới ảnh của các hàng con. Mọi writer phải dùng cùng quy ước. [Phân tích riêng về khóa tư vấn](advisory-locks.md). ✅[^iso][^lock] |

## Chờ khóa, hủy và thử lại

- **Trật tự khóa:** giao dịch A giữ hàng 1 đợi 2, B giữ 2 đợi 1 tạo vòng chờ (*deadlock*). PostgreSQL hủy một bên với `40P01`. Giữ transaction ngắn, lấy cùng loại tài nguyên theo cùng thứ tự, không giữ khóa qua cuộc gọi mạng chậm. Thứ tự này giảm **vòng chờ đó**, không chứng minh mọi tương tác với mọi khóa khác đều an toàn. ✅[^lock][^codes]
- **Xử lý theo mã lỗi** (*SQLSTATE*, mã 5 ký tự), không so chuỗi thông báo. `40001` → rollback, bắt đầu lại **toàn bộ** logic đọc–quyết định–ghi; `40P01` thường có thể retry tương tự. `55P03` là không lấy được khóa (gồm `NOWAIT`/`lock_timeout`); `23505` là vi phạm duy nhất, có thể là kết quả nghiệp vụ. Không tự retry mọi lỗi toàn vẹn. Giới hạn số lần/thời hạn và thêm khoảng đợi ngẫu nhiên là chính sách ứng dụng. ✅[^retry][^codes][^timeouts]
- **Vòng đời kết nối:** một transaction thuộc một kết nối. Ở pool phải lấy một kết nối, `BEGIN`, chạy tất cả truy vấn bằng kết nối đó, `COMMIT` hoặc `ROLLBACK`, sau đó mới trả về ✅[^tx]. Server chỉ trả tín hiệu "success" cho client sau khi phần ghi WAL mà `synchronous_commit` yêu cầu đã xong ✅[^wal]; vì vậy khi mất phản hồi ngay lúc commit, giao dịch có thể đã commit và ứng dụng không thể kết luận chắc là thất bại chỉ vì mất mạng (suy luận từ thứ tự đó). Dùng khóa yêu cầu để tra kết quả thay vì lặp side effect.

## References
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — PostgreSQL Global Development Group, living. Backs: nhóm lệnh, rollback, session. [^tx]
- [Introduction](https://www.postgresql.org/docs/18/mvcc-intro.html) — cùng tác giả, living. Backs: giới thiệu MVCC ở chương Concurrency Control. [^mvcc]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — cùng tác giả, living. Backs: từng mức và write skew. [^iso]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — cùng tác giả, living. Backs: khóa dòng, chờ, deadlock. [^lock]
- [Serialization Failure Handling](https://www.postgresql.org/docs/18/mvcc-serialization-failure-handling.html) — cùng tác giả, living. Backs: retry toàn transaction. [^retry]
- [PostgreSQL Error Codes](https://www.postgresql.org/docs/18/errcodes-appendix.html) — cùng tác giả, living. Backs: SQLSTATE. [^codes]
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — cùng tác giả, living. Backs: phạm vi các ràng buộc. [^constraint]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — cùng tác giả, living. Backs: nextval. [^seq]
- [Write Ahead Log](https://www.postgresql.org/docs/18/runtime-config-wal.html) — cùng tác giả, living. Backs: ghi bền và điều kiện commit; `synchronous_commit` quy định phần ghi WAL phải xong trước khi server trả "success" cho client. [^wal]
- [SELECT](https://www.postgresql.org/docs/18/sql-select.html) — cùng tác giả, living. Backs: khóa, SKIP LOCKED. [^sel]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — cùng tác giả, living. Backs: xử lý xung đột. [^ins]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — cùng tác giả, living. Backs: cập nhật có điều kiện. [^upd]
- [Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — cùng tác giả, living. Backs: timeout và transaction. [^timeouts]
- [Hai backend trong lab](../../research/postgresql/application-lab/core.sql) — timeline và SQLSTATE thực tế. [^lab]
- Lần kiểm tra lại khi review, 2026-12-01: chạy lại `core.sql` trên PostgreSQL 18.3 (`postgres:latest`) và 19.0 (`postgres:19`), mọi dòng `PASS` đều đạt, gồm write skew ở `REPEATABLE READ` (còn 0 người trực) và `40001` ở `SERIALIZABLE` (còn 1); thêm hai phiên `psql` trên 16.13, 17.12 và 19.0: `BEGIN ISOLATION LEVEL REPEATABLE READ`, một câu lệnh thử, phiên kia commit một `UPDATE`, rồi `SELECT`. `SET`, `SHOW`, `LOCK TABLE`, `SAVEPOINT`, `SET TRANSACTION`, `LISTEN`, `NOTIFY` không chốt ảnh; `COPY (SELECT 1) TO STDOUT`, `DO`, `CREATE TEMP TABLE`, `PREPARE ... AS SELECT 1`, `DECLARE ... CURSOR`, `EXPLAIN SELECT 1`, `VALUES (1)` chốt ảnh như `SELECT`. Lần chạy thứ hai cùng ngày trên 16.13 và 19.0, cùng cách làm: `SET CONSTRAINTS ALL DEFERRED`, `UNLISTEN *`, `CHECKPOINT`, `RESET work_mem` cũng không chốt ảnh. Backs: mốc chốt ảnh ở `REPEATABLE READ`. [^rerun]
- [src/backend/tcop/pquery.c tại REL_19_0](https://github.com/postgres/postgres/blob/REL_19_0/src/backend/tcop/pquery.c) — PostgreSQL Global Development Group, 2026. Backs: danh sách lệnh tiện ích không lấy ảnh (`PlannedStmtRequiresSnapshot`). [^pquery]

## Related
- [Khóa tư vấn theo định danh ứng dụng](advisory-locks.md)
- [Giao việc và đồng bộ qua ranh giới transaction](queues-and-events.md)
