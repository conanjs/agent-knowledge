---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "Core examples measured on 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [sql, schema, constraints, null, jsonb, joins, aggregate, window, cte, prepared-statements]
---

# Viết SQL từ hình dạng dữ liệu và quy tắc nghiệp vụ

## Summary
**TL;DR:** Trước khi tối ưu, chốt một dòng đại diện cho cái gì, khóa nào xác định nó và “không có” nghĩa là gì. Một truy vấn trả hai đơn hàng nhưng tính tiền một đơn hai lần là sai ngay cả khi dùng đúng chỉ mục. ✅[^constraints][^table][^agg]

**Use this when:** thiết kế bảng, duyệt truy vấn do thư viện ánh xạ đối tượng (ORM) sinh ra, xử lý dữ liệu nhiều khách hàng hoặc sửa kết quả bị trùng, thiếu hay sai số.

**Depth:** khóa và kiểu, logic ba giá trị, dòng trước/sau join và unnest, tổng hợp, cửa sổ, truy vấn dùng tham số và ghi hàng loạt.

## 1. Bảo vệ quy tắc ngay nơi ghi

Một bảng như sổ cái: số trang nội bộ không thay thế số hóa đơn nghiệp vụ. Với `purchase(id, tenant_id, ref, amount, meta)`, hai tenant được cùng dùng `ref='A'`, một tenant không được đăng ký `A` hai lần. `PRIMARY KEY(id)` và `UNIQUE(tenant_id,ref)` bảo vệ **hai điều khác nhau**. Bản chạy đầy đủ có trong [fixture](../../research/postgresql/application-lab/core.sql). ✅[^constraints][^lab]

| Câu hỏi | Quyết định | Trường hợp ngược |
|---|---|---|
| Sinh khóa có đồng nghĩa với duy nhất? | `GENERATED ... AS IDENTITY` cấp giá trị từ sequence, thêm `PRIMARY KEY` hoặc `UNIQUE` để áp tính duy nhất. | Sequence không phải dãy số nghiệp vụ không khe hở; lần ghi lỗi hoặc rollback vẫn có thể tiêu số. ✅[^identity][^seq] |
| Một giá trị được phép thiếu? | Mặc định cột có thể null. `CHECK(amount>=0)` chấp nhận cả `UNKNOWN`; thêm `NOT NULL` nếu bắt buộc. `UNIQUE` mặc định cho phép nhiều null; `UNIQUE NULLS NOT DISTINCT` coi null như nhau khi xét trùng. | Tỷ giá chưa biết không phải 0. `IS NULL`, `IS DISTINCT FROM` diễn đạt ý định rõ hơn `= NULL`. ✅[^constraints][^cmp] |
| Tham chiếu có đúng tenant? | Nếu khóa cha là `(tenant_id,ref)`, dùng khóa ngoại trên **cả hai** cột khi ý nghĩa là “cha trong cùng tenant”, và đặt `NOT NULL` cho cả hai cột phía con khi tham chiếu là bắt buộc: mặc định (`MATCH SIMPLE`) chỉ cần một cột tham chiếu null là dòng con không bị kiểm tra. Nếu tham chiếu được phép vắng, khai báo `MATCH FULL`: chỉ miễn kiểm khi mọi cột cùng null. Chọn `ON DELETE` phù hợp vòng đời. | Khóa ngoại không tự tạo chỉ mục bên con; cân nhắc chỉ mục theo join/xóa cha. PK/UNIQUE thông thường đã có B-tree duy nhất đỡ phía được tham chiếu. ✅[^constraints][^rerun] |
| Tiền, phép đo và thời gian? | Tiền: `numeric(p,s)` cho phép tính thập phân chính xác trong quy mô chọn, hoặc số nguyên đơn vị nhỏ nhất kèm mã tiền; quy định làm tròn. `timestamptz` cho thời điểm, `date` cho ngày nghiệp vụ. | `numeric(p,s)` làm tròn về scale. `double precision` phù hợp nhiều phép đo gần đúng. `timestamptz` hiển thị theo múi giờ session, không lưu tên múi giờ gốc; lưu tên vùng riêng nếu lịch địa phương cần nó. ✅[^num][^dt] |
| Cột thật, bảng con hay `jsonb`? | Dữ kiện dùng làm khóa, ràng buộc hoặc join thường xuyên: ưu tiên cột kiểu rõ/bảng con. Metadata biến đổi: `jsonb`, ví dụ `meta @> '{"tags":["cold"]}'`. | `jsonb` không giữ khoảng trắng, thứ tự khóa hay các bản sao của cùng khóa. GIN là chỉ mục đảo cho tra phần tử; chọn lớp toán tử theo phép truy vấn, không thêm mặc định vào mọi payload. ✅[^json] |

Với ngày địa phương, lấy khoảng **nửa mở** `[đầu ngày, đầu ngày kế)`. Tính hai mốc đầu ngày bằng múi giờ nghiệp vụ rồi so cột `timestamptz` gốc bằng `>=` và `<`; tránh mốc “23:59:59” làm rơi phần lẻ của giây. Ngày chuyển giờ mùa hè không nhất thiết dài 24 giờ. Ví dụ đã chạy: `2026-01-01 07:00+07` và `2026-01-01 00:00+00` là một thời điểm. ✅[^dt][^lab]

## 2. Đếm dòng qua từng bước

Đầu vào: `purchase` có `(1,A,12.50),(2,B,0)`; `line(purchase_id,n)` có `(1,1),(1,2)`. Sau `LEFT JOIN` có `(A,1),(A,2),(B,NULL)`; sau `GROUP BY` còn **một dòng cho mỗi đơn**. Đây là lý do phải định nghĩa “một dòng” trước khi viết `SUM`. ✅[^table][^agg][^lab]

```sql
SELECT p.ref, count(*) AS joined_rows, count(l.n) AS items
FROM purchase AS p LEFT JOIN line AS l ON l.purchase_id=p.id
WHERE p.tenant_id=1
GROUP BY p.ref ORDER BY p.ref;
-- ref | joined_rows | items
-- A   |      2      |   2
-- B   |      1      |   0
```

`sum(p.amount)` **sau** phép ghép trên đếm 12.50 hai lần. Nếu cần tổng tiền theo cha và thống kê của nhiều bảng con (hàng hóa, thanh toán), tổng hợp mỗi bảng con về một dòng cho mỗi cha trước khi ghép. `DISTINCT` ở cuối không khôi phục một tổng đã sai. Muốn giữ cha không có con đạt điều kiện, đặt bộ lọc con trong `ON`; `WHERE l.n=1` loại cả dòng null do phép ghép tạo ra. Muốn hỏi “có con hay không” thay vì lấy nội dung con: dùng `EXISTS`. ✅[^table][^agg][^sub]

**Đầu vào là mảng có thứ tự và lặp:** yêu cầu `['B','X','A','B']`. `= ANY($1::text[])` trả các dòng khớp chứ không tái hiện vị trí, phần tử lặp hay phần tử thiếu. Tách mảng thành dòng có số thứ tự (bắt đầu từ 1), ghép trái trên khóa duy nhất, rồi sắp xếp **tường minh**:

```sql
SELECT q.pos, q.ref AS requested, p.id
FROM unnest($1::text[]) WITH ORDINALITY AS q(ref,pos)
LEFT JOIN purchase AS p ON p.tenant_id=$2 AND p.ref=q.ref
ORDER BY q.pos;
-- (1,'B',2), (2,'X',NULL), (3,'A',1), (4,'B',2)
```

Trước `unnest`: **một** mảng. Sau `unnest`: **bốn** dòng. Sau join: vẫn bốn vì khóa phía phải duy nhất, kể cả `X` không tìm thấy. Mảng rỗng cho 0 dòng. Với phép loại trừ, `2 NOT IN (1,NULL)` là `UNKNOWN`, không phải `TRUE`. Dùng `NOT EXISTS` với điều kiện so sánh phù hợp; nếu quy tắc coi hai null là cùng giá trị, dùng `IS NOT DISTINCT FROM`, không ngầm coi hai mẫu SQL luôn tương đương. ✅[^row][^set][^cmp][^lab]

## 3. Tính theo nhóm khác với tính theo cửa sổ

| Cần kết quả | Cách viết | Tại sao |
|---|---|---|
| Một dòng cho mỗi nhóm | `GROUP BY tenant_id`; lọc dòng bằng `WHERE`, lọc kết quả nhóm bằng `HAVING`. | Không `GROUP BY`/`HAVING`: tổng hợp tập rỗng trả một dòng với `count(*)=0`, `sum(...)=NULL`. Có `GROUP BY tenant_id` và không có dòng đầu vào: **không có nhóm, không có dòng kết quả**. Muốn hiện cả tenant chưa có đơn thì bắt đầu từ bảng tenant rồi ghép trái. ✅[^table][^agg][^empty] |
| Giữ mọi dòng và thêm thứ hạng | `row_number() OVER (PARTITION BY tenant_id ORDER BY created_at DESC,id DESC)` | Chọn khóa phân xử duy nhất nếu muốn thứ hạng tất định; lọc `rn=1` ở truy vấn ngoài. ✅[^win][^sort] |
| Tổng chạy theo từng dòng | `sum(amount) OVER (PARTITION BY tenant_id ORDER BY id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)` | Frame mặc định với `ORDER BY` bao gồm các dòng đồng hạng tới hết nhóm của dòng hiện tại; `last_value` không mặc định là dòng cuối cả partition. ✅[^win] |
| Chia truy vấn thành bước | `WITH per_order AS (...) SELECT ...` | CTE (*common table expression*) không luôn là bảng tạm hoặc rào tối ưu. `SELECT` không đệ quy, không gọi hàm `VOLATILE` (như `random()`), tham chiếu 1 lần thường được gộp; `MATERIALIZED`/`NOT MATERIALIZED` đổi lựa chọn với truy vấn đủ điều kiện, nên CTE có `random()` vẫn tính riêng dù ghi `NOT MATERIALIZED`. ✅[^cte][^rerun] |

## 4. Biên ứng dụng, đường đọc và đường ghi

1. **Truy vấn:** truyền `$1,$2` và giá trị riêng, không ghép chuỗi đầu vào vào SQL. Tham số là **giá trị**, không phải tên cột, tên bảng hay `ASC/DESC`; ánh xạ lựa chọn của người dùng vào danh sách mẫu đã biết. `PREPARE` phía SQL là một cơ chế có vòng đời session; gửi tham số qua driver không có nghĩa mọi lệnh phải là prepared statement có tên. ✅[^libpq][^prep]
2. **Đọc:** thay kiểu “1 lần lấy cha + N lần lấy con” bằng một truy vấn theo lô hoặc số truy vấn cố định. Chỉ lấy cột cần; so số lần qua mạng, số byte và số dòng *sau join*, không chỉ số câu SQL. Ví dụ 2 con × 3 thanh toán cho một cha có thể sinh 6 dòng trước tổng hợp. Đây là lựa chọn thiết kế từ ngữ nghĩa join, không phải “một truy vấn luôn nhanh hơn”. ✅[^table]
3. **Ghi:** `INSERT ... ON CONFLICT (tenant_id,ref) DO NOTHING RETURNING id` trả **0** dòng khi không chèn; không lấy đó làm `id` của dòng cũ. PostgreSQL 19 thêm `ON CONFLICT (tenant_id,ref) DO SELECT RETURNING id`, trả `id` của dòng đã có trong cùng câu lệnh; 18 báo lỗi cú pháp với dạng này. `DO UPDATE` có phân xử bằng chỉ mục/ràng buộc duy nhất phù hợp, không đồng nghĩa `MERGE` có cùng bảo đảm khi hai người đồng thời thấy “chưa tồn tại”. Cập nhật có điều kiện `INSERT INTO purchase AS existing ... DO UPDATE ... WHERE existing.version < EXCLUDED.version` (tên `existing` phải được khai báo làm alias; không có alias thì viết tên bảng, ví dụ `purchase.version`; mẫu giả định bảng có thêm cột `version`) giúp bỏ sự kiện cũ nếu phiên bản được định nghĩa đáng tin. ✅[^ins][^iso][^rel19][^ins19][^rerun]
4. **Nhập số lượng lớn:** `COPY ... FROM STDIN` đưa dữ liệu từ máy khách vào bảng đệm; kiểm tra, khử trùng theo khóa và chính sách chọn bản thắng, rồi ghi sang bảng đích trong transaction. Các dòng nguồn trùng khóa có thể khiến một `INSERT ... ON CONFLICT DO UPDATE` cố cập nhật cùng dòng hai lần và lỗi. Chạy `ANALYZE` sau thay đổi lớn; cân bằng kích thước lô với thời gian khóa, chi phí rollback và lưu lượng nhật ký. ✅[^copy][^load][^ins]

## References
- [Constraints](https://www.postgresql.org/docs/18/ddl-constraints.html) — PostgreSQL Global Development Group, living. Backs: kiểm tra và ràng buộc khóa. [^constraints]
- [Identity Columns](https://www.postgresql.org/docs/18/ddl-identity-columns.html) — cùng tác giả, living. Backs: sinh giá trị. [^identity]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — cùng tác giả, living. Backs: sequence và rollback. [^seq]
- [Comparison Functions and Operators](https://www.postgresql.org/docs/18/functions-comparison.html) — cùng tác giả, living. Backs: so sánh null. [^cmp]
- [Numeric Types](https://www.postgresql.org/docs/18/datatype-numeric.html) — cùng tác giả, living. Backs: tiền và độ chính xác. [^num]
- [Date/Time Types](https://www.postgresql.org/docs/18/datatype-datetime.html) — cùng tác giả, living. Backs: mốc thời gian và múi giờ. [^dt]
- [JSON Types](https://www.postgresql.org/docs/18/datatype-json.html) — cùng tác giả, living. Backs: lưu trữ và tìm JSONB. [^json]
- [Table Expressions](https://www.postgresql.org/docs/18/queries-table-expressions.html) — cùng tác giả, living. Backs: outer join, nhóm. [^table]
- [Aggregate Functions](https://www.postgresql.org/docs/18/functions-aggregate.html) — cùng tác giả, living. Backs: đếm và tổng. [^agg]
- [Subquery Expressions](https://www.postgresql.org/docs/18/functions-subquery.html) — cùng tác giả, living. Backs: EXISTS. [^sub]
- [Row and Array Comparisons](https://www.postgresql.org/docs/18/functions-comparisons.html) — cùng tác giả, living. Backs: ANY và NOT IN. [^row]
- [Set Returning Functions](https://www.postgresql.org/docs/18/functions-srf.html) — cùng tác giả, living. Backs: ordinality. [^set]
- [Window Functions](https://www.postgresql.org/docs/18/functions-window.html) — cùng tác giả, living. Backs: thứ hạng và frame. [^win]
- [Sorting Rows](https://www.postgresql.org/docs/18/queries-order.html) — cùng tác giả, living. Backs: tie-breaker. [^sort]
- [WITH Queries](https://www.postgresql.org/docs/18/queries-with.html) — cùng tác giả, living. Backs: materialization. [^cte]
- [Command Execution Functions](https://www.postgresql.org/docs/18/libpq-exec.html) — cùng tác giả, living. Backs: gửi câu lệnh và tham số riêng. [^libpq]
- [PREPARE](https://www.postgresql.org/docs/18/sql-prepare.html) — cùng tác giả, living. Backs: phạm vi session. [^prep]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — cùng tác giả, living. Backs: upsert, RETURNING và alias bảng đích. [^ins]
- [INSERT (PostgreSQL 19)](https://www.postgresql.org/docs/19/sql-insert.html) — cùng tác giả, living. Backs: `ON CONFLICT DO SELECT` trả dòng đã có, bắt buộc `RETURNING`. [^ins19]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — cùng tác giả, 2026. Backs: `ON CONFLICT DO SELECT ... RETURNING` là tính năng mới của 19. [^rel19]
- [Transaction Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) — cùng tác giả, living. Backs: MERGE so với ON CONFLICT. [^iso]
- [COPY](https://www.postgresql.org/docs/18/sql-copy.html) — cùng tác giả, living. Backs: dữ liệu qua STDIN. [^copy]
- [Populating a Database](https://www.postgresql.org/docs/18/populate.html) — cùng tác giả, living. Backs: nạp và phân tích dữ liệu. [^load]
- [Fixture SQL](../../research/postgresql/application-lab/core.sql) — phép thử ràng buộc, join, null, mảng, thời điểm và JSONB. [^lab]
- [Đối chứng tập rỗng](../../research/postgresql/application-lab/boundary-contracts.sql) — phân biệt không có nhóm với một dòng có giá trị đếm 0. [^empty]
- Lần chạy kiểm tra bổ sung, 2026-12-01 — PostgreSQL 18.3 (`postgres:latest`) và 19.0 (`postgres:19`), cụm Docker dùng một lần, cùng kết quả trên hai bản trừ mục 3. (1) Cha `PRIMARY KEY (tenant_id, ref)`, con có khóa ngoại hai cột mặc định: `INSERT INTO child VALUES (NULL,'nope')` được nhận dù không có cha (kiểm lại cùng ngày: `(1,NULL)`, `(9,NULL)` cũng được nhận); cùng khóa ngoại khai báo `MATCH FULL`: `(NULL,'nope')` lỗi “MATCH FULL does not allow mixing of null and nonnull key values”, `(NULL,NULL)` được nhận. (2) `WITH w AS NOT MATERIALIZED (SELECT id, random() r FROM t) SELECT * FROM w WHERE id=5` vẫn là `CTE Scan`; bỏ `random()` thì thành `Index Only Scan ... Index Cond: (id = 5)`. (3) `INSERT ... VALUES (1,'A') ON CONFLICT (tenant_id, ref) DO SELECT RETURNING id` trên dòng đã có: 18.3 lỗi `syntax error at or near "SELECT"`, 19.0 trả `id = 1`. (4) `ON CONFLICT (k) DO UPDATE ... WHERE existing.version < EXCLUDED.version` không có alias: `missing FROM-clause entry for table "existing"`; viết `INSERT INTO ev AS existing ...` thì cập nhật chạy; không alias mà viết `WHERE ev.version < EXCLUDED.version` cũng cập nhật chạy. [^rerun]

## Related
- [Phân trang](pagination.md)
- [Ràng buộc giữa những lần ghi đồng thời](transactions-and-locks.md)
