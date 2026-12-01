---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Lab: PostgreSQL 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [pagination, keyset, offset, cursor, snapshot, btree]
---

# Phân trang: đi tới một vị trí hay đi tiếp sau một dòng

## Summary
**TL;DR:** `OFFSET` đếm từ đầu kết quả; phân trang theo khóa (*keyset*) bắt đầu sau bộ giá trị của dòng cuối đã trả. Cả hai cần thứ tự duy nhất. Khóa tiếp trang xác định **ranh giới**, không đóng băng **tập dữ liệu**. ✅[^limit][^row][^iso]

**Use this when:** thiết kế danh sách tải thêm, nút lùi, trang có số hoặc xuất báo cáo trong khi dữ liệu vẫn thay đổi.

**Depth:** hợp đồng thứ tự, chỉ mục, truy vấn hai chiều, hợp đồng với máy khách, thay đổi đồng thời và số dòng thực đọc.

## Chọn theo điều người đọc cần

| Yêu cầu | Cách phù hợp | Đổi lại |
|---|---|---|
| Nhảy thẳng đến trang 7 của danh mục ngắn | `ORDER BY ... LIMIT $1 OFFSET $2` | Đơn giản; vị trí có thể dịch giữa hai lần đọc, chi phí tăng với phần bỏ qua. ✅[^limit][^iso] |
| Cuộn tiếp qua lịch sử dài | Keyset trên khóa sắp xếp ít thay đổi, cộng cột phân xử duy nhất | Cần ranh giới từ trang trước. Không biết sẵn khóa bắt đầu trang 7. ✅[^row][^idx] |
| Xuất đúng ảnh dữ liệu tại một thời điểm | Transaction `REPEATABLE READ READ ONLY` đủ ngắn, hoặc tạo bản xuất riêng | Giữ kết nối và ảnh đọc lâu có thể cản dọn bản ghi cũ; bản xuất tốn dung lượng. ✅[^iso][^vac] |
| Muốn giữ vị trí đọc phía máy chủ | `DECLARE ... CURSOR` rồi `FETCH` trên cùng session | Cursor SQL không phải token HTTP. Không `WITH HOLD` thì kết thúc theo transaction; `WITH HOLD` còn sau commit thành công nhưng vẫn thuộc session, và khi transaction tạo nó commit, PostgreSQL chép các dòng mà cursor đại diện vào tệp tạm hoặc bộ nhớ: tốn kém nếu chỉ để giữ vị trí trên một tập lớn. ✅[^declare] |

## Thiết kế thứ tự trước khi thiết kế token

Ví dụ bảng `feed`: mỗi dòng có `tenant_id` (nhóm được phép xem), `created_at timestamptz NOT NULL` (thời điểm), `id bigint PRIMARY KEY` (phân xử khi trùng thời điểm). Hình dung tra danh bạ theo *họ, rồi tên*: chỉ ghi nhớ họ sẽ bỏ sót người cùng họ. Ở đây `id` là phần thứ hai của mục đánh dấu. Mặc định `ASC NULLS LAST`; `DESC` mặc định `NULLS FIRST`. Thứ tự vật lý của bảng hoặc của các dòng bằng nhau không phải hợp đồng giao cho máy khách. ✅[^sort][^limit][^idx]

```sql
CREATE INDEX feed_page ON feed (tenant_id, created_at DESC, id DESC);
-- Trang đầu: $1 là tenant lấy từ ngữ cảnh đã xác thực; $2 là kích thước trang + 1.
SELECT created_at, id FROM feed WHERE tenant_id = $1
ORDER BY created_at DESC, id DESC LIMIT $2;

-- Trang sau: $2 và $3 là cặp của dòng cuối ĐÃ TRẢ, $4 là kích thước + 1.
SELECT created_at, id FROM feed
WHERE tenant_id = $1 AND (created_at,id) < ($2::timestamptz,$3::bigint)
ORDER BY created_at DESC, id DESC LIMIT $4;
```

Ba thành phần: **máy khách** giữ token; **dịch vụ** kiểm tra token, quyền và tham số rồi chọn một mẫu SQL cố định; **PostgreSQL** so bộ khóa từ trái sang phải và trả dòng theo thứ tự. Sơ đồ: `máy khách → token → dịch vụ → SELECT có tham số → PostgreSQL → dòng → dịch vụ → trang + token`. Dấu `<` là *sau* vì cả hai cột đang **giảm dần**. Đọc `n+1` dòng, trả tối đa `n`; dòng dư chỉ trả lời “còn nữa ở lần đọc này”. Nếu dùng dòng dư làm token, trang tiếp theo sẽ bỏ qua chính dòng đó. ✅[^row][^limit]

**Đi lùi:** dùng cặp của dòng **đầu** trang hiện tại. Lọc `>` rồi lấy các hàng gần ranh giới nhất theo chiều tăng. Ví dụ lấy đúng `n` hàng để hiển thị (nếu đọc thêm một hàng để dò, bỏ hàng xa nhất *trước* khi đảo lại):

```sql
SELECT created_at,id FROM (
  SELECT created_at,id FROM feed
  WHERE tenant_id=$1 AND (created_at,id)>($2::timestamptz,$3::bigint)
  ORDER BY created_at ASC,id ASC LIMIT $4
) AS prev ORDER BY created_at DESC,id DESC;
```

**Khuyến nghị cho giao diện dịch vụ:** token có thể mang `{"v":1,"sort":"new","at":"2026-01-01T01:23:20.000000Z","id":"50001","filter":"open"}`. Giữ đủ phần giây và dùng chuỗi thập phân cho `bigint` nếu máy khách không giữ nguyên được số; không chuyển qua kiểu ngày chỉ có mili giây. Khi giải mã, kiểm tra phiên bản, kiểu, hướng sắp xếp, bộ lọc và phạm vi người dùng; áp quyền lại trong `WHERE`, giới hạn kích thước trang; dùng chữ ký nếu muốn phát hiện token đã bị sửa. Base64 chỉ là biểu diễn, không phải quyền truy cập. Không cần tra lại dòng neo: bộ giá trị trong token vẫn so sánh được khi dòng neo bị xóa. Đây là thiết kế ứng dụng dựa trên độ chính xác của kiểu thời gian và phép so hàng. ✅[^time][^row]

## Một lần phân trang có người ghi chen vào

`k` dưới đây là số nguyên thay thời điểm cho dễ nhìn. Đầu vào `(id,k)`: `(105,12),(104,12),(103,11),(102,10),(101,10)`. Mỗi trang hai dòng, `ORDER BY k DESC,id DESC`; hai session thực, mức `READ COMMITTED`. ✅[^lab][^iso]

| Bước | Ai làm gì | Kết quả |
|---|---|---|
| 1 | A đọc trang đầu | `[105,104]`, neo `(12,104)` |
| 2 | B thêm `(106,13)` và commit | Thứ tự mới `[106,105,104,103,102,101]` |
| 3 | A đọc trang 2 bằng `OFFSET 2` | `[104,103]`: lặp 104 vì vị trí dịch một chỗ |
| 4 | A đọc trang 2 bằng `(k,id)<(12,104)` | `[103,102]`; đi lùi từ `(11,103)` trả `[105,104]` |
| 5 | B đổi `k` của 102 thành 14; A thử lại từ neo bước 1 | `[103,101]`: dòng 102 đã nhảy qua ranh giới. Keyset không chữa được mọi thay đổi |

Trong phép thử ảnh đọc riêng, A đọc 6 dòng; B chèn và commit một dòng. A ở `REPEATABLE READ READ ONLY` vẫn đếm 6, transaction mới đếm 7. Một token gửi lại sau khi connection đã trả về pool không thể tự tái tạo ảnh đó. ✅[^lab][^iso]

## Những biên làm truy vấn đúng ở trang đầu nhưng sai ở trang sau

| Biên | Cách xử lý và lý do |
|---|---|
| Mọi dòng cùng `created_at` | Chỉ dùng `< last_time` bỏ hết dòng bằng thời điểm đó; dùng cặp và `<`, không dùng `<=` lặp dòng neo. ✅[^row] |
| `ORDER BY score DESC, id ASC` | Sau `(s,i)` là `score < s OR (score=s AND id > i)` với khóa không null. Phép `< (s,i)` trên cả cặp là sai hướng ở phần bằng điểm. Với B-tree `(tenant_id, score DESC, id ASC)`, thêm điều kiện thừa `score <= s`: nếu chỉ có vế `OR`, 18.3/19.0 dùng nó làm `Filter` và quét từ đầu tenant (lần thử 100.000 dòng, neo `(7,2)` đứng trước mọi dòng điểm 7: loại 84.000 dòng trước trang, như `OFFSET`); có `score <= s` thì nó thành `Index Cond` (cùng neo `(7,2)`: 4 buffer, cùng kết quả). Vế `score = s AND id > i` vẫn là `Filter`: neo nằm sâu trong một nhóm cùng điểm vẫn đọc lại phần đầu nhóm (neo `(7,50007)`, nhóm 2.000 dòng: loại 1.001 dòng). Nếu nhóm bằng điểm lớn, đọc riêng `score = s AND id > i` (cả ba cột là `Index Cond`) rồi mới đọc tiếp `score < s`. ✅[^row][^idx][^multi][^mixplan] |
| `ORDER BY score DESC NULLS LAST, id DESC`, điểm có thể trống | Neo có điểm: `score IS NULL OR score < s OR (score=s AND id<i)`. Neo null: `score IS NULL AND id<i`. So hàng dừng ở cặp null có thể cho `UNKNOWN`, bị `WHERE` bỏ. Biểu thức `OR` có `IS NULL` này cũng chỉ là `Filter` (lần thử: loại 77.000 dòng); muốn dùng chỉ mục `(tenant_id, score DESC NULLS LAST, id DESC)`, tách hai truy vấn: phần có điểm thêm `score <= s`, nếu chưa đủ trang thì đọc tiếp nhóm `score IS NULL` (trên 18.3 và 19.0 cả hai là `Index Cond`). Đặt `NOT NULL` nếu đúng nghiệp vụ sẽ đơn giản hơn. ✅[^row][^sort][^multi][^mixplan] |
| Có một dòng cha, nhiều dòng con | Phân trang **id cha trước**, rồi mới tải các con và khôi phục thứ tự cha; `LIMIT` sau join giới hạn số dòng đã ghép, không phải số cha. ✅[^join] |
| Muốn tổng số dòng chính xác | `count(*)` chính xác phải làm việc trên tập nhìn thấy; `count(*) OVER()` trên toàn tập có thể làm mất lợi ích dừng sớm. Đếm riêng ở `READ COMMITTED` có thể thấy ảnh khác; cân nhắc chỉ trả `has_more`. ✅[^agg][^iso] |
| Muốn dùng `max(id)` thay snapshot | Lab: A nhận 1 nhưng chưa commit; B nhận 2, commit rồi đọc `id<=2` chỉ thấy `[2]`. Sau khi A commit, vẫn mốc 2 nhưng thấy `[1,2]`. Mốc trên chặn id mới lớn hơn nó, không đóng băng các dòng ở dưới nó. ✅[^seq][^iso][^edges] |

Lab cũng chạy hai trường hợp `score`: từ neo `(7,2)` với điểm giảm, id tăng, trang kế chứa id `[3,4]`; với điểm giảm `NULLS LAST`, id giảm, từ `(5,4)` đi vào nhóm null trả `[6,5]`, từ `(NULL,6)` chỉ còn `[5]`. Cả ba truy vấn vẫn lọc tenant trước khi lấy trang. ✅[^edges]

## Kiểm chứng chi phí

Trên 110.000 dòng, trong đó 100.000 thuộc tenant 1, đã `VACUUM (ANALYZE)`, mỗi 10 id cùng thời điểm, cả hai truy vấn trả `50000 … 49981`. Nút **dưới** `Limit` xuất `50.020` dòng với `OFFSET 50000` (50.000 bỏ + 20 trả), so với `20` khi đã có neo `50001`. Cả hai dùng cùng `Index Only Scan`, một vòng, không đọc thêm tuple từ heap trong lần đo này. Đây là lượng việc của nút thực thi, không phải cam kết thời gian phản hồi hay số lần đọc đĩa. Nếu phải tìm neo bằng chính `OFFSET 50000` ở **mỗi** request thì chỉ chuyển chi phí sang truy vấn khác. ✅[^lab][^limit][^idx]

## References
- [LIMIT and OFFSET](https://www.postgresql.org/docs/18/queries-limit.html) — PostgreSQL Global Development Group, living. Backs: chi phí, thứ tự duy nhất. [^limit]
- [Sorting Rows (ORDER BY)](https://www.postgresql.org/docs/18/queries-order.html) — cùng tác giả, living. Backs: chiều và null. [^sort]
- [Row and Array Comparisons](https://www.postgresql.org/docs/18/functions-comparisons.html) — cùng tác giả, living. Backs: điều kiện ranh giới. [^row]
- [Indexes and ORDER BY](https://www.postgresql.org/docs/18/indexes-ordering.html) — cùng tác giả, living. Backs: B-tree, hướng quét. [^idx]
- [Multicolumn Indexes](https://www.postgresql.org/docs/18/indexes-multicolumn.html) — cùng tác giả, living. Backs: điều kiện bằng ở cột đầu và bất đẳng thức ở cột kế tiếp giới hạn phần chỉ mục được quét. [^multi]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — cùng tác giả, living. Backs: ảnh đọc. [^iso]
- [Routine Vacuuming](https://www.postgresql.org/docs/18/routine-vacuuming.html) — cùng tác giả, living. Backs: transaction dài và dọn dẹp. [^vac]
- [DECLARE](https://www.postgresql.org/docs/18/sql-declare.html) — cùng tác giả, living. Backs: vòng đời cursor phía server. [^declare]
- [Date/Time Types](https://www.postgresql.org/docs/18/datatype-datetime.html) — cùng tác giả, living. Backs: độ chính xác thời gian. [^time]
- [Table Expressions](https://www.postgresql.org/docs/18/queries-table-expressions.html) — cùng tác giả, living. Backs: số dòng sau join. [^join]
- [Aggregate Functions](https://www.postgresql.org/docs/18/functions-aggregate.html) — cùng tác giả, living. Backs: chi phí đếm. [^agg]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — cùng tác giả, living. Backs: cấp số và rollback. [^seq]
- [Lab SQL và dữ liệu sinh](../../research/postgresql/application-lab/core.sql) — ranh giới, ảnh đọc, hai kế hoạch trên 18.3 và 19.0. [^lab]
- [Các ca biên của khóa tiếp trang](../../research/postgresql/application-lab/boundary-contracts.sql) — khóa hỗn hợp, null và id commit muộn. [^edges]
- Lần chạy plan keyset hướng hỗn hợp, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) và 19.0 (`postgres:19`), cụm Docker dùng một lần. Bảng 100.000 dòng tenant 1, `score = g % 50`, chỉ mục `(tenant_id, score DESC, id ASC)`, `VACUUM ANALYZE`, `EXPLAIN (ANALYZE, TIMING OFF)` cho 20 dòng sau neo `(7,2)`: chỉ vế `OR` → `Index Cond: (tenant_id = 1)`, `Filter: ((score < 7) OR ((score = 7) AND (id > 2)))`, `Rows Removed by Filter: 84000`, 325 buffer; thêm `score <= 7` → `Index Cond: ((tenant_id = 1) AND (score <= 7))`, 4 buffer, cùng 20 id. Neo `(7,50007)` nằm giữa nhóm điểm 7 (2.000 dòng): có `score <= 7` vẫn `Rows Removed by Filter: 1001`; truy vấn `score = 7 AND id > 50007` → `Index Cond: ((tenant_id = 1) AND (score = 7) AND (id > 50007))`, không dòng nào bị lọc (kiểm lại cùng ngày trên 18.3 và 19.0). Biến thể `score` null ở mỗi id chia hết cho 10, chỉ mục `(tenant_id, score DESC NULLS LAST, id DESC)`, neo `(7,50000)`: vế `OR` có `score IS NULL` → `Rows Removed by Filter: 77000` (cả hai bản); trên 18.3 và 19.0, truy vấn `score <= 7 AND (score < 7 OR (score = 7 AND id < 50000))` có `Index Cond ... (score <= 7)` và truy vấn `score IS NULL AND id < 50000` có `Index Cond ... (score IS NULL) AND (id < 50000)`. [^mixplan]

## Related
- [Đọc kế hoạch và chọn chỉ mục](query-performance.md)
- [Chạy lại phép đo](reproduce-lab.md)
