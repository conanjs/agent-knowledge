---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Range, recursion, full text, pruning, refresh: 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [range, gist, recursion, full-text-search, partitioning, materialized-view, function, trigger, fdw]
---

# Khi SQL cơ bản không đủ: chọn đúng cấu trúc chuyên dụng

## Summary
**TL;DR:** Một khoảng thời gian, một đồ thị, một tài liệu văn bản và một tổng tính sẵn là bốn hình dạng dữ liệu khác nhau. PostgreSQL có toán tử và cấu trúc riêng cho từng hình dạng; hiệu quả và tính đúng phụ thuộc vào câu hỏi đặt ra, không chỉ vào kích thước bảng. ✅[^range][^with][^text][^refresh]

**Use this when:** chống trùng lịch, duyệt phân cấp, tìm từ theo ngôn ngữ, quản lý dữ liệu theo tháng hoặc đổi tốc độ đọc lấy độ mới của báo cáo.

**Depth:** năm tình huống có đầu vào/kết quả chạy thật và ranh giới với lập trình trong database, extension, bảng ngoài.

## 1. Hai lịch có chiếm cùng một phòng cùng lúc?

`tstzrange` là **một giá trị khoảng** chứa hai biên thời gian. `[09:00,10:00)` gồm 09:00, không gồm 10:00; do đó một người có thể rời đúng lúc người sau vào. Với bảng có `room NOT NULL` và `period tstzrange NOT NULL CHECK (NOT isempty(period))`, `UNIQUE(room,period)` chỉ cấm **hai khoảng giống hệt**, không cấm chồng một phần. ✅[^range][^constraints]

```sql
CREATE EXTENSION btree_gist; -- cung cấp lớp toán tử GiST cho text để dùng WITH =
-- Trong định nghĩa bảng:
-- EXCLUDE USING gist (room WITH =, period WITH &&)
```

Ràng buộc *exclusion* cấm hai dòng mà **cả hai** phép so đều đúng; `&&` là có giao nhau. Lab: phòng `blue` nhận `[09:00,10:00)` và `[10:00,11:00)`; thêm `[09:59,10:01)` bị từ chối với `23P01`. Nếu nghiệp vụ đòi hỏi biên hữu hạn hoặc luôn dạng `[)`, hãy thêm ràng buộc cho biên; `NOT isempty` một mình không cấm khoảng mở vô hạn hay các loại biên khác. ✅[^range][^btree][^lab]

## 2. Đồ thị nào có chu trình?

Đầu vào một bảng cạnh `src → dst`: `1→2, 2→3, 3→1`. Phần mở đầu cấp `1`; mỗi bước thay biên hiện tại bằng hàng nối tiếp. Nếu chỉ `UNION ALL` thì dữ liệu vòng có thể sinh mãi. `CYCLE` đánh dấu lần gặp lại khóa trên **đường đi hiện tại**, không có nghĩa mỗi nút xuất hiện tối đa một lần trên toàn đồ thị. ✅[^with]

```sql
WITH RECURSIVE edge(src,dst) AS (VALUES (1,2),(2,3),(3,1)),
walk(node) AS (
  VALUES (1)
  UNION ALL SELECT e.dst FROM walk w JOIN edge e ON e.src=w.node
) CYCLE node SET is_cycle USING path
SELECT node,is_cycle FROM walk ORDER BY cardinality(path);
```

Đầu ra `(1,false),(2,false),(3,false),(1,true)`. Dòng cuối được đánh dấu, không mở rộng nữa. Trong đồ thị nhiều nhánh có thể cần thêm khóa phân xử trong `ORDER BY`; thứ tự duyệt nội bộ không phải hợp đồng thứ tự trả về. ✅[^with][^lab]

## 3. Tìm theo từ, theo chuỗi con hay theo khoảng cách chính tả?

| Ví dụ | Công cụ | Đặc tính |
|---|---|---|
| Tài liệu `running fast`, truy vấn `run` | `to_tsvector('english',body) @@ plainto_tsquery('english','run')` | Vector là danh sách từ đã chuẩn hóa; cấu hình ngôn ngữ quyết định cách tách từ và đưa về gốc. Lab trả tài liệu 1, không trả `blue boat`. Không suy từ tiếng Anh sang tiếng Việt; thử corpus và cấu hình đúng ngôn ngữ. ✅[^text][^lab] |
| Lọc từ trên nhiều tài liệu | GIN cho một `tsvector` hay biểu thức tương ứng | Có chỉ mục cho khớp không đồng nghĩa đã được sắp thứ hạng; nếu cần thứ tự, dùng hàm xếp hạng và khóa phân xử. ✅[^text][^textidx] |
| Mã hàng chứa đoạn ký tự, tên viết hơi sai | `pg_trgm` (extension trigram, các nhóm ba ký tự) | Hỗ trợ similarity và các truy vấn `LIKE`/`ILIKE` thích hợp bằng GIN/GiST; mẫu không cho trích trigram hữu ích có thể rất tốn. Không thay tìm kiếm ngữ nghĩa. ✅[^trgm] |

## 4. Bỏ qua cả bảng con khác với tra chỉ mục trong một bảng

Fixture `reading(day,device,value)` phân vùng theo khoảng tháng. Dòng `('2026-01-31',7,11)` vào tháng 1; `('2026-02-01',7,22)` vào tháng 2 vì cận trên của `FOR VALUES FROM ... TO ...` là **loại trừ**. `WHERE day=DATE '2026-02-01'` có plan chỉ đọc `reading_feb`: loại partition nhờ **biên partition**, không nhờ tìm trong chỉ mục. Sau đó planner vẫn phải chọn cách quét bên trong tháng 2. ✅[^part][^lab]

| Khi có lợi | Phản ví dụ và chi phí |
|---|---|
| Dữ liệu theo thời gian, thường đọc một khoảng ngày, cần tách dữ liệu quá hạn theo lô lớn. | Chỉ lọc theo `device` không ràng `day` có thể phải đọc nhiều partition; quá nhiều partition tăng chi phí lập plan và quản lý. Kiểm tra `EXPLAIN` với tham số thật, pruning có thể xảy ra khi lập hoặc thực thi. ✅[^part] |
| `PRIMARY KEY(day,device)` phù hợp nếu mỗi máy chỉ có một giá trị/ngày. | Khóa `UNIQUE`/PK ở bảng phân vùng cần chứa mọi cột khóa phân vùng; khóa phân vùng không được chứa biểu thức hay lời gọi hàm cho ràng buộc này. Không suy ra `device` là duy nhất giữa mọi tháng; nếu cần mã toàn cục, thiết kế nơi sở hữu khóa đó. ✅[^part] |

## 5. Đọc rất nhiều lần, chấp nhận kết quả cũ

View thông thường lưu câu truy vấn; *materialized view* (khung nhìn vật hóa) lưu kết quả như ảnh chụp. Trong lab tổng hai lần đọc của thiết bị 7 là `11+22=33`. Chèn thêm `33`: view vật hóa vẫn trả **33**; sau `REFRESH MATERIALIZED VIEW CONCURRENTLY device_sum` trả **66**. Đó là đổi độ mới lấy lượng tính toán lúc đọc, không phải cache tự hết hạn. Dạng `CONCURRENTLY` cần view đã có dữ liệu và một `UNIQUE` index dùng cột thường, bao phủ mọi hàng; chỉ một lần refresh tại một thời điểm cho cùng view. ✅[^view][^mat][^refresh][^lab]

## Chuyển logic vào server hay để ở ứng dụng?

| Cơ chế | Dùng khi | Điều phải kiểm trước khi chọn |
|---|---|---|
| SQL function / PL/pgSQL | Gom thao tác dữ liệu lặp lại gần dữ liệu; trigger chạy cùng logic cho các writer khi thao tác tương ứng kích hoạt. | Volatility là cam kết với planner: `VOLATILE` (mặc định), `STABLE` ổn định trong một statement theo đối số, `IMMUTABLE` cùng đối số phải cho cùng kết quả. Gán quá mạnh có thể dùng lại kết quả sai. Trigger theo dòng khác trigger theo statement. Trigger `ON DELETE` không chạy khi `TRUNCATE`; trigger mặc định không chạy trong phiên `session_replication_role = replica`, chế độ mà hệ thống logical replication đặt khi áp thay đổi. Ở chế độ này kiểm tra khóa ngoại cũng tắt, vì khóa ngoại được cài bằng trigger; trigger đã đặt `ENABLE ALWAYS` thì vẫn chạy. ✅[^vol][^trigger][^truncate][^srr][^rerun] |
| Foreign data wrapper (`postgres_fdw`) | Truy cập bảng PostgreSQL từ xa như foreign table. | Một câu SQL vẫn có thể qua mạng; xem kế hoạch và phần điều kiện được đẩy xuống, tránh kéo bảng lớn về để lọc. Transaction từ xa commit hoặc hủy theo transaction cục bộ, mặc định lần lượt từng máy chủ; `postgres_fdw` không hỗ trợ chuẩn bị transaction từ xa cho commit hai pha. ✅[^fdw] Vì vậy không có bảo đảm "tất cả hoặc không" giữa các máy chủ: nếu lỗi xảy ra giữa các lần commit, một bên có thể đã commit còn bên kia thì không. Lab review 18.3/19.0: hai database sau hai server `postgres_fdw`, ràng buộc unique `DEFERRABLE INITIALLY DEFERRED` làm một lệnh `COMMIT TRANSACTION` từ xa lỗi; client nhận `ERROR` (`CONTEXT: remote SQL command: COMMIT TRANSACTION`) nhưng máy chủ kia đã commit dòng mới. ✅[^rerun] |

## References
- [Range Types](https://www.postgresql.org/docs/18/rangetypes.html) — PostgreSQL Global Development Group, living. Backs: biên và toán tử. [^range]
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — cùng tác giả, living. Backs: exclusion. [^constraints]
- [btree_gist](https://www.postgresql.org/docs/18/btree-gist.html) — cùng tác giả, living. Backs: lớp toán tử scalar trong GiST. [^btree]
- [WITH Queries](https://www.postgresql.org/docs/18/queries-with.html) — cùng tác giả, living. Backs: đệ quy và chu trình. [^with]
- [Controlling Text Search](https://www.postgresql.org/docs/18/textsearch-controls.html) — cùng tác giả, living. Backs: chuẩn hóa và xếp hạng. [^text]
- [Preferred Index Types for Text Search](https://www.postgresql.org/docs/18/textsearch-indexes.html) — cùng tác giả, living. Backs: chỉ mục cho tìm từ. [^textidx]
- [pg_trgm](https://www.postgresql.org/docs/18/pgtrgm.html) — cùng tác giả, living. Backs: so tương đồng. [^trgm]
- [Table Partitioning](https://www.postgresql.org/docs/18/ddl-partitioning.html) — cùng tác giả, living. Backs: pruning và uniqueness. [^part]
- [CREATE VIEW](https://www.postgresql.org/docs/18/sql-createview.html) — cùng tác giả, living. Backs: view thường. [^view]
- [CREATE MATERIALIZED VIEW](https://www.postgresql.org/docs/18/sql-creatematerializedview.html) — cùng tác giả, living. Backs: kết quả có lưu. [^mat]
- [REFRESH MATERIALIZED VIEW](https://www.postgresql.org/docs/18/sql-refreshmaterializedview.html) — cùng tác giả, living. Backs: điều kiện refresh. [^refresh]
- [Function Volatility Categories](https://www.postgresql.org/docs/18/xfunc-volatility.html) — cùng tác giả, living. Backs: cam kết của hàm. [^vol]
- [CREATE TRIGGER](https://www.postgresql.org/docs/18/sql-createtrigger.html) — cùng tác giả, living. Backs: phạm vi trigger. [^trigger]
- [TRUNCATE](https://www.postgresql.org/docs/18/sql-truncate.html) — cùng tác giả, living. Backs: `TRUNCATE` không kích hoạt trigger `ON DELETE`. [^truncate]
- [Client Connection Defaults](https://www.postgresql.org/docs/18/runtime-config-client.html) — cùng tác giả, living. Backs: `session_replication_role = replica` tắt trigger và rule mặc định, kể cả kiểm tra khóa ngoại; logical replication dùng nó khi áp thay đổi. [^srr]
- [postgres_fdw](https://www.postgresql.org/docs/18/postgres-fdw.html) — cùng tác giả, living. Backs: truy vấn từ xa và quản lý transaction. [^fdw]
- [Lab SQL chuyên dụng](../../research/postgresql/application-lab/specialist.sql) — lịch, đồ thị, tìm kiếm, partition, refresh. [^lab]
- Lần chạy trigger và `postgres_fdw`, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) và 19.0 (`postgres:19`), cụm Docker dùng một lần, cùng kết quả trên hai bản. (1) Bảng 3 dòng có trigger `AFTER DELETE FOR EACH ROW` ghi vào bảng nhật ký; `DELETE` 1 dòng → 1 dòng nhật ký; `TRUNCATE` 2 dòng còn lại → vẫn 1; chèn 1 dòng, `SET session_replication_role = replica`, `DELETE` dòng đó → vẫn 1; sau `ALTER TABLE … ENABLE ALWAYS TRIGGER`, chèn rồi `DELETE` thêm 1 dòng trong cùng chế độ → 2. (2) Hai database `r1`, `r2` sau hai server `postgres_fdw`, mỗi bảng có `UNIQUE … DEFERRABLE INITIALLY DEFERRED` và sẵn dòng 100; một transaction cục bộ chèn dòng mới vào một bên và dòng 100 trùng vào bên kia: `COMMIT` lỗi `duplicate key value violates unique constraint` với `CONTEXT: remote SQL command: COMMIT TRANSACTION`, nhưng bên còn lại vẫn giữ dòng mới (trên 18.3 khi bên trùng là `r2`, trên 19.0 khi bên trùng là `r1`; thứ tự commit giữa hai server không cố định). [^rerun]

## Related
- [Mô hình dữ liệu và SQL](data-model-and-sql.md)
- [Đo và chọn chỉ mục](query-performance.md)
