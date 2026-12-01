---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 planner manual", "Lab: 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [explain, buffers, index, planner, statistics, performance, hot]
---

# Tìm và sửa lượng việc thừa trong một truy vấn

## Summary
**TL;DR:** Bắt đầu từ truy vấn gây chờ cho người dùng, lấy kế hoạch với tham số đại diện, tìm chỗ số dòng ước tính khác số thực hoặc lượng việc vượt quá kết quả cần. Thử một thay đổi rồi so lại **cả kết quả lẫn chi phí đọc và ghi**. Không có chỉ mục hay kích thước bộ nhớ tối ưu cho mọi bảng. ✅[^ex][^stats][^mem]

**Use this when:** truy vấn chậm ở một số tenant, chậm sau nhập dữ liệu hoặc chỉ chậm khi chạy qua ứng dụng.

**Depth:** tách chờ khóa khỏi xử lý, hiểu scan/join/sort, chọn họ chỉ mục, kiểm tra plan chung/riêng và thống kê đa cột bằng số liệu.

## 1. Xác định đang chờ gì

1. **Ứng dụng** tách thời gian đợi lấy kết nối, chạy SQL, đọc mạng và chuyển đổi kết quả; ghi kích thước trang, tần suất, phân vị 95 (95% yêu cầu không lâu hơn mức này) theo nhóm tham số. Đây là thiết kế đo lường; kế hoạch server không thay phép đo từ máy khách. ✅[^ex]
2. **Người vận hành** nhìn `pg_stat_activity` (`state`, `wait_event_type`, `wait_event`) và `pg_blocking_pids(pid)`. Một kết nối đang chờ khóa không nhanh hơn chỉ vì tăng bộ nhớ sort. Không xuất SQL có dữ liệu nhạy cảm vào log chia sẻ. ✅[^mon][^admin]
3. **Server** có thể gom truy vấn cùng cấu trúc bằng `pg_stat_statements`. Cần nạp vào `shared_preload_libraries` và tạo extension trong database dùng để đọc view; cần query identifier. `calls`, `total_exec_time`, `mean_exec_time`, `rows`, `shared_blks_read` giúp chọn mẫu; **trung bình không cho biết phân vị**, thống kê là tích lũy, không phải từng trace. Không reset bộ đếm dùng chung chỉ để đo thử. ✅[^pgss]

```sql
-- Không hiển thị văn bản câu lệnh hoặc giá trị tham số.
SELECT pid, wait_event_type, wait_event, pg_blocking_pids(pid) AS blockers
FROM pg_stat_activity WHERE datname=current_database() AND state='active';
```

## 2. Đọc kế hoạch từ dưới lên

Hình dung chuyền hàng `scan → join → sort → limit`; mỗi trạm xuất bao nhiêu kiện quan trọng hơn tên của trạm. `EXPLAIN` ước tính, `EXPLAIN (ANALYZE, BUFFERS, TIMING OFF)` **thực thi** và thêm số thực; `TIMING OFF` bỏ thời gian từng nút, vẫn có thời gian tổng kết. `cost` là đơn vị mô hình, không phải mili giây. Với `loops>1`, `actual rows` là **số trung bình mỗi vòng**, nhân với số vòng để ước lượng đầu ra tổng. Số buffer của nút cha gồm cả con, không cộng dọc cây; `shared hit` không phải đọc đĩa, `shared read` cũng có thể trúng cache hệ điều hành. ✅[^ex][^sqlx][^mon]

| Thấy gì ở nút | Diễn giải | Kiểm tra tiếp |
|---|---|---|
| `Seq Scan`, hoặc `Bitmap Heap Scan` | Đọc tuần tự có thể rẻ khi cần phần lớn **số dòng của một bảng**; bitmap gom địa chỉ heap theo trang, có thể kết hợp chỉ mục nhưng mất thứ tự chỉ mục. | Tỷ lệ khớp trên bảng thật; không ép tắt `enable_seqscan` như một bản sửa. ✅[^ex][^bitmap] |
| `Rows Removed by Filter` lớn | Dữ liệu đã tới nút rồi mới bị loại; phân biệt `Filter` với `Index Cond` giới hạn tra cứu. | Có viết `date(col)=...` thay vì khoảng trên cột gốc? Bộ lọc và thứ tự có khớp chỉ mục? ✅[^ex][^expression] |
| `Nested Loop`, inner `loops` rất lớn | Lặp đầu vào trong cho từng dòng ngoài; tốt khi ngoài nhỏ và trong tra được, tệ khi ngoài thực tế lớn hơn dự báo. | Xem **nút đầu tiên** ước sai; đừng thay mọi nested loop bằng hash join. ✅[^ex] |
| `Hash Join` / `Merge Join` | Hash tạo bảng băm cho phía xây, dò phía kia; merge đi qua hai luồng đã sắp theo khóa ghép. | Hash `Batches>1`, sort ngoài bộ nhớ, chi phí sắp vs. tận dụng thứ tự có sẵn. ✅[^ex] |
| `Sort Method: external merge`, `temp read/written` | Có dùng tệp tạm, không mặc nhiên là lỗi. `work_mem` mặc định 4 MB trên PG18, theo **phép toán**, không theo request; hash có thêm `hash_mem_multiplier`. Nhiều worker và kết nối nhân áp lực RAM. | Giảm dữ liệu đầu vào trước, thử `SET LOCAL work_mem` trong transaction thử nghiệm, không nâng toàn cụm vì một báo cáo. ✅[^mem][^ex] |

`EXPLAIN ANALYZE` cho `UPDATE` vẫn cập nhật, chờ khóa và chạy trigger. `BEGIN ... ROLLBACK` có thể hoàn tác thay đổi dữ liệu có tính giao dịch, **không** hoàn tác số sequence đã cấp hoặc hành động ngoài database. Ngay cả `SELECT` có thể gọi hàm gây side effect. Dùng dữ liệu riêng, hạn chế thời gian câu lệnh; `EXPLAIN` không `ANALYZE` là bước đầu khi chưa thể thực thi an toàn. ✅[^sqlx][^seq]

## 3. Chọn chỉ mục theo toán tử và số dòng

| Kiểu/kỹ thuật | Bài toán điển hình | Điều kiện hoặc giá phải trả |
|---|---|---|
| B-tree; hash | B-tree cho `=`, khoảng và thứ tự; hash cho so bằng. | Khi đã có B-tree cho thứ tự/phạm vi, một hash bổ sung cần có lợi ích đo được. ✅[^types][^order] |
| B-tree nhiều cột | `WHERE tenant_id=? ORDER BY created_at DESC,id DESC`. Bắt đầu bằng phần bằng, theo sau bằng khoảng/thứ tự cần quét. | “Thiếu cột trái là không dùng được” không đúng. PG18 có *skip scan*: có thể dò nhiều lần nếu ít giá trị phân biệt ở cột đầu và cách đó rẻ. Hướng hỗn hợp cần xét từng cột. ✅[^multi][^order] |
| GIN; GiST, SP-GiST | GIN giống mục lục từ → tài liệu, hợp tìm phần tử `jsonb`/mảng với lớp toán tử tương ứng. GiST/SP-GiST là khung cho các kiểu tra cứu như phạm vi/vị trí. | Toán tử phải có lớp hỗ trợ; không thay thế B-tree để trả thứ tự scalar tùy ý. Một số lớp GiST/SP-GiST hỗ trợ tìm láng giềng gần theo toán tử khoảng cách. ✅[^types][^json] |
| BRIN (*block range index*) | Tóm tắt từng nhóm trang, hữu ích khi thời gian tương quan với vị trí vật lý ở bảng lớn. | Nhỏ nhưng loại theo nhóm, cần kiểm tra lại dòng; thời gian phân bố ngẫu nhiên có thể loại được rất ít trang. ✅[^types] |
| Chỉ mục biểu thức / một phần | `lower(email)` cho phép so trên kết quả chuẩn hóa; `WHERE state='open'` chỉ giữ nhóm hiếm. | Biểu thức được duy trì lúc ghi. Planner phải chứng minh bộ lọc truy vấn kéo theo điều kiện chỉ mục một phần ngay lúc lập plan. ✅[^expression][^partial] |
| `INCLUDE` và `Index Only Scan` | Cột kèm là dữ liệu trả về chứ không phải khóa thu hẹp. Với access method phù hợp, đủ cột thì có thể đọc từ chỉ mục. | Nếu trang heap chưa đánh dấu **all-visible** (mọi tuple nhìn thấy cho mọi transaction), vẫn phải kiểm tra heap: xem `Heap Fetches`. Cột to làm chỉ mục to; đổi cột được index có thể mất cơ hội HOT. ✅[^cover][^hot] |

HOT (*heap-only tuple*) có thể tránh ghi entry chỉ mục mới khi phiên bản mới vừa cùng trang và không đổi cột được chỉ mục tham chiếu, với ngoại lệ chỉ mục tóm tắt như BRIN trong PG18. Vì vậy “thêm chỉ mục để đọc nhanh” cũng là một quyết định trên đường **ghi**; đo số byte, độ trễ ghi và tần suất sử dụng chứ không chỉ một `SELECT`. ✅[^hot]

## 4. Hai thí nghiệm phân biệt nguyên nhân

**Cùng một truy vấn, khác lượng thông tin khi lập kế hoạch.** Trên 110.000 dòng, `state='open'` ở mỗi dòng thứ 100. Chỉ mục một phần: `(tenant_id,id) WHERE state='open'`. Truy vấn nhận hai tham số, trả 12 id đầu cho tenant 1. Lab ép `plan_cache_mode` riêng cho từng trường hợp để kiểm tra cơ chế; **không** suy ra ORM luôn chọn một trong hai. Ở mặc định `auto`, 5 lần thực thi đầu dùng plan theo giá trị thực (*custom*); sau đó server dùng plan dùng lại không biết giá trị (*generic*) nếu chi phí ước tính của nó không cao hơn nhiều so với trung bình các plan custom. ✅[^partial][^prep][^lab]

| Trường hợp thực chạy | Kế hoạch thấy trên cả 18.3 và 19.0 | Lý do |
|---|---|---|
| Ép custom, tham số là `'open'` | `Index Only Scan using feed_open`, trả 12 | Planner biết vị từ của chỉ mục đúng. |
| Ép generic, vẫn truyền `'open'` | `Index Scan using feed_pkey`, trả 12, loại 1.188 dòng | `$2` cũng có thể là `'closed'`; plan dùng cho cả hai giá trị không thể dựa trên chỉ mục chỉ chứa `'open'`. |

Khi để mặc định `auto`, chính câu lệnh này chuyển sang plan generic `feed_pkey` ở lần `EXECUTE` thứ 6 trên cả 18.3 và 19.0 (`pg_prepared_statements`: `custom_plans` 5, `generic_plans` 1). Với tenant 2, plan đó loại 101.188 dòng (1.023 buffer) để trả 12. Khi truy vấn chỉ chậm sau vài lần chạy qua ứng dụng, so `generic_plans`/`custom_plans` và plan từ lần thực thi thứ 6 trở đi **của cùng prepared statement trong cùng session**: `pg_prepared_statements` chỉ liệt kê prepared statement của session đang truy vấn nó. PostgreSQL 19 có thêm số lần dùng plan generic/custom cho từng truy vấn trong `pg_stat_statements` (`generic_plan_calls`, `custom_plan_calls`; 18.3 chưa có hai cột này). ✅[^prep][^autoplan][^rel19]

**Ước đúng hơn không đồng nghĩa nhanh hơn.** Tạo 100.000 dòng, `depot=g%100`, `region=depot/10` (chia số nguyên), mỗi depot có đúng 1.000 dòng. Lọc `region=2 AND depot=23`: hai điều kiện không độc lập. Sau `CREATE STATISTICS locality_corr (dependencies,mcv) ON region,depot FROM locality; ANALYZE locality;`, planner có thông tin tương quan. Một lần chạy cho kết quả dưới đây; `ANALYZE` lấy mẫu nên số ước tính sẽ khác khi chạy lại. Không có chỉ mục trong cả hai phép đo. ✅[^stats][^lab]

| Phiên bản | Ước tính trước → sau | Thực tế | Loại scan |
|---|---:|---:|---|
| 18.3 | 97 → 903 | 1.000 | tuần tự cả hai lần |
| 19.0 | 94 → 983 | 1.000 | tuần tự cả hai lần |

**Khi xác nhận tối ưu:** giữ nguyên dữ liệu/kết quả, thu plan cả khóa phổ biến và hiếm, trang đầu và sâu; ghi phiên bản, cấu hình, trạng thái cache, tải đồng thời. Đo nhiều lượt xen kẽ trước/sau và phân vị từ phía client. Tách thời gian chờ pool/khóa khỏi thời gian thực thi; không đổi `effective_cache_size` với kỳ vọng nó cấp thêm RAM (đó là ước tính dành cho planner). ✅[^ex][^cfg][^pgss]

## References
- [Using EXPLAIN](https://www.postgresql.org/docs/18/using-explain.html) — PostgreSQL Global Development Group, living. Backs: các nút, vòng lặp, cost. [^ex]
- [EXPLAIN](https://www.postgresql.org/docs/18/sql-explain.html) — cùng tác giả, living. Backs: buffers, timing và tác động thực thi. [^sqlx]
- [The Cumulative Statistics System](https://www.postgresql.org/docs/18/monitoring-stats.html) — cùng tác giả, living. Backs: wait event và cache. [^mon]
- [System Administration Functions](https://www.postgresql.org/docs/18/functions-admin.html) — cùng tác giả, living. Backs: tìm phiên chặn. [^admin]
- [pg_stat_statements](https://www.postgresql.org/docs/18/pgstatstatements.html) — cùng tác giả, living. Backs: điều kiện bật và cách đọc bộ đếm. [^pgss]
- [Resource Consumption](https://www.postgresql.org/docs/18/runtime-config-resource.html) — cùng tác giả, living. Backs: ngân sách sort/hash. [^mem]
- [Combining Multiple Indexes](https://www.postgresql.org/docs/18/indexes-bitmap-scans.html) — cùng tác giả, living. Backs: bitmap và thứ tự. [^bitmap]
- [Index Types](https://www.postgresql.org/docs/18/indexes-types.html) — cùng tác giả, living. Backs: họ chỉ mục và toán tử. [^types]
- [Multicolumn Indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html) — cùng tác giả, living. Backs: skip scan, cột tiền tố. [^multi]
- [Indexes and ORDER BY](https://www.postgresql.org/docs/18/indexes-ordering.html) — cùng tác giả, living. Backs: chiều và thứ tự. [^order]
- [Indexes on Expressions](https://www.postgresql.org/docs/18/indexes-expressional.html) — cùng tác giả, living. Backs: tính biểu thức khi ghi. [^expression]
- [Partial Indexes](https://www.postgresql.org/docs/18/indexes-partial.html) — cùng tác giả, living. Backs: suy ra vị từ. [^partial]
- [JSON Types](https://www.postgresql.org/docs/18/datatype-json.html) — cùng tác giả, living. Backs: GIN và toán tử JSONB. [^json]
- [Index-Only Scans and Covering Indexes](https://www.postgresql.org/docs/18/indexes-index-only-scans.html) — cùng tác giả, living. Backs: visibility map và INCLUDE. [^cover]
- [Heap-Only Tuples](https://www.postgresql.org/docs/18/storage-hot.html) — cùng tác giả, living. Backs: điều kiện HOT. [^hot]
- [PREPARE](https://www.postgresql.org/docs/18/sql-prepare.html) — cùng tác giả, living. Backs: generic/custom plan; prepared statement chỉ sống trong session, xem qua `pg_prepared_statements`. [^prep]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — cùng tác giả, 2026. Backs: `pg_stat_statements` thêm số lần dùng plan generic và custom. [^rel19]
- [Statistics Used by the Planner](https://www.postgresql.org/docs/18/planner-stats.html) — cùng tác giả, living. Backs: lấy mẫu, thống kê đa cột. [^stats]
- [Query Planning](https://www.postgresql.org/docs/18/runtime-config-query.html) — cùng tác giả, living. Backs: effective_cache_size. [^cfg]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — cùng tác giả, living. Backs: hiệu ứng không rollback. [^seq]
- [SQL đối chứng](../../research/postgresql/application-lab/planner-and-ddl.sql) — hai chế độ plan, dữ liệu tương quan. [^lab]
- Lần chạy `plan_cache_mode = auto`, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) và 19.0 (`postgres:19`), cụm Docker dùng một lần: dựng `feed`, `feed_page`, `VACUUM (ANALYZE)` như `core.sql` và `feed_open` như SQL đối chứng, `PREPARE upcoming` giữ nguyên, không đặt `plan_cache_mode`; 5 lần `EXECUTE upcoming(1,'open')` → `custom_plans` 5, `generic_plans` 0; lần thứ 6 → `Index Scan using feed_pkey`, `Filter: ((tenant_id = $1) AND (state = $2))`, `generic_plans` 1; `EXPLAIN (ANALYZE) EXECUTE upcoming(2,'open')` → `Rows Removed by Filter: 101188`, `Buffers: shared hit=1023`. Sau `CREATE EXTENSION pg_stat_statements`, `pg_attribute` của view có `generic_plan_calls` và `custom_plan_calls` trên 19.0, không có trên 18.3. [^autoplan]

## Related
- [Kế hoạch cho phân trang sâu](pagination.md)
- [Chạy lại phép đo](reproduce-lab.md)
