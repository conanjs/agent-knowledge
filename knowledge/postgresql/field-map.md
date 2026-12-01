---
schema: knowledge-doc/v1
type: reference
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 manual", "PostgreSQL 19 release notes"]
last-updated: 2026-12-01
last-verified: 2026-12-01
derived-from: [postgresql/data-model-and-sql.md, postgresql/pagination.md, postgresql/query-performance.md, postgresql/transactions-and-locks.md, postgresql/queues-and-events.md, postgresql/replication-and-recovery.md, postgresql/operations-and-migrations.md, postgresql/specialist-sql.md]
tags: [learning-path, reference, code-review, architecture, coverage]
---

# Bản đồ kiến thức PostgreSQL theo quyết định kỹ thuật

## Summary
**TL;DR:** Bắt đầu từ câu hỏi cần trả lời, rồi chọn bài có ví dụ và phép thử tương ứng. Bảng thứ hai bao phủ đường tra cứu tới cả tám phần của manual, kể cả phần mà cẩm nang không tự kiểm thử.

**Use this when:** lên lộ trình học, duyệt thay đổi liên quan database, hoặc tìm nguồn chính thức trước khi đưa ra một bảo đảm.

## Scope
Các bài chuyên sâu tập trung vào PostgreSQL cho phát triển và vận hành ứng dụng. Phạm vi khác nhau theo bằng chứng: **lab** là kết quả đã chạy trên dữ liệu tổng hợp; **manual** là hành vi đã đối chiếu tài liệu chính thức; **thiết kế** là lựa chọn rút ra từ hai loại bằng chứng ấy, không phải mặc định hay cam kết của nhà cung cấp. PostgreSQL 18 là bản manual nền; khác biệt của 19 chỉ được ghi riêng ở chỗ nó đổi một kết luận đã viết (lệnh `WAIT`, đồng bộ sequence qua logical replication, `ON CONFLICT DO SELECT`), không phải bản rà toàn bộ release notes 19. ✅[^manual][^release]

## Catalog

| Thứ tự học / câu hỏi khi review | Đọc và thực hành | Bằng chứng để yêu cầu trong một thay đổi thật |
|---|---|---|
| 1. Một hàng là gì? Ai duy trì tính duy nhất? | [Kiểu, ràng buộc và SQL](data-model-and-sql.md) | Lệnh định nghĩa cấu trúc bảng; trường hợp null, trùng, nhiều khách hàng (tenant); hình dạng dòng trước/sau join. |
| 2. Hiển thị trang kế hay tái tạo danh sách cố định? | [Phân trang](pagination.md) | Thứ tự duy nhất, trang đầu/cuối/lùi, thời điểm trùng, chèn/xóa giữa trang; plan ở trang sâu. |
| 3. Chờ khóa, ước tính sai hay đọc quá nhiều? | [Kế hoạch và chỉ mục](query-performance.md) | Tham số đại diện, `EXPLAIN`, số dòng/vòng, buffer và phép đo từ phía ứng dụng. |
| 4. Hai lần ghi hợp lệ riêng lẻ có thể cùng sai không? | [Giao dịch và khóa](transactions-and-locks.md); [khóa tư vấn](advisory-locks.md) | Hai backend độc lập, kiểm tra sau cả hai lần commit; cả writer hợp tác và writer không tham gia quy ước. |
| 5. Đã commit nhưng chưa gửi, hoặc gửi lại thì sao? | [Hàng đợi và sự kiện](queues-and-events.md) | Dừng thử từng bên trước/sau xác nhận, kiểm khóa chống lặp và thứ tự theo từng đối tượng. |
| 6. “Đã đồng bộ” là đã ghi bền hay đã nhìn thấy? | [Nhân bản và phục hồi](replication-and-recovery.md) | Mốc replay, một lần đọc mới trên đúng standby, phục hồi đến một mốc dữ liệu biết trước. |
| 7. Làm sao đổi schema mà phiên bản ứng dụng cũ còn dùng được? | [Kết nối, quyền, vận hành và migration](operations-and-migrations.md) | Test bằng role thường, khóa của DDL, bản cũ/mới chạy song song, phương án phục hồi dữ liệu. |
| 8. Bài toán có cấu trúc đặc biệt không? | [Range, đệ quy, tìm từ, phân vùng, view vật hóa](specialist-sql.md) | Lịch liền biên/chồng lấn, đồ thị có vòng, dữ liệu sang tháng mới, đọc trước/sau refresh. |

| Phần manual PG18 | Chủ đề để tra tiếp và ví dụ về câu hỏi | Độ phủ của cẩm nang |
|---|---|---|
| I. Tutorial | Cluster, database, schema, bảng; khởi tạo và truy vấn đầu tiên. ✅[^tutorial] | Có fixture dựng lại từ đầu trong [hướng dẫn lab](reproduce-lab.md). Không thay sách nhập môn từng câu lệnh. |
| II. The SQL Language | Cú pháp, DDL/DML, kiểu và ép kiểu, toán tử, hàm, truy vấn, chỉ mục, MVCC, tìm kiếm văn bản, truy vấn song song. ✅[^sql] | Có deep dive về phần ứng dụng; danh sách mọi hàm/lớp toán tử tra ở manual. |
| III. Server Administration | Cài đặt, role, xác thực, cấu hình, locale/collation (quy tắc so chữ), quan sát, bảo trì, HA, WAL, JIT (biên dịch lúc chạy) và bộ kiểm thử PostgreSQL. ✅[^admin] | Có migration, quyền trên hàng, nhân bản và phục hồi. TLS liên vùng, chọn máy, tải cực đại và failover sản xuất cần phép thử môi trường riêng. |
| IV. Client Interfaces | libpq, large objects, SQL nhúng trong C và `information_schema`. Khi cần metadata portable, phân biệt view chuẩn với catalog riêng PostgreSQL. ✅[^client] | Có nguyên tắc tham số/kết nối; không kiểm mọi ORM, driver hoặc pooler bên thứ ba. |
| V. Server Programming | Hàm, trigger, event trigger, rules, ngôn ngữ thủ tục, SPI (giao diện gọi server từ mã mở rộng), background worker, logical decoding và module archive. ✅[^server] | Mẫu trigger/volatility và CDC được dẫn nguồn; không có lab viết extension bằng C. |
| VI. Reference | Cú pháp/biến thể của từng lệnh SQL, công cụ máy khách và chương trình máy chủ (`psql`, `pg_dump`, `pg_restore`, `postgres`, `pg_ctl`). ✅[^ref] | Command đã dùng có thể chạy lại; kiểm phiên bản tool trước khi áp dụng ở server khác. |
| VII. Internals | Parser → chuyển qua hệ luật (*rewrite*) → planner → executor; protocol, catalog, page layout, TOAST (lưu giá trị lớn), access method, transaction internals. ✅[^internals][^overview][^toast] | Có cách đọc đầu ra planner và hệ quả của MVCC; mã nguồn executor, định dạng wire và thiết kế access method là nhánh đọc tiếp. |
| VIII. Appendixes | Mã SQLSTATE, từ khóa dành riêng, tương thích chuẩn, giới hạn, các module đi kèm và release notes. ✅[^appendix] | Dùng mã lỗi cụ thể trong bài; không suy phiên bản cũ có tính năng được ghi ở release mới. |

## Lookup notes
Đánh giá một đề xuất bằng **ca làm nó sai**: truy vấn trả đúng ở trang đầu nhưng neo có null; role chủ bảng thấy đúng nhưng role ứng dụng không thấy; replica có WAL nhưng chưa replay. Chọn lại chiến lược nếu hợp đồng của người dùng không chấp nhận kết quả ở ca đó. Những tình huống failover đa vùng, tải thật, extension bên ngoài và mọi cấu hình nhà cung cấp là **ngoài tập đã đo**, không phải “đã kiểm thử toàn bộ PostgreSQL”.

## Takeaways
- Khi cần cú pháp hoặc điều kiện chính xác của một major, tra manual ghim phiên bản; khi cần biết kế hoạch hoặc độ trễ thực của ứng dụng, lấy dữ liệu của ứng dụng và kiểm tra.

## Verification status
- Verified: 9 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- [PostgreSQL 18.7 Documentation](https://www.postgresql.org/docs/18/index.html) — PostgreSQL Global Development Group, living. Backs: phạm vi. [^manual]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — cùng tác giả, 2026. Backs: biên phiên bản. [^release]
- [Tutorial](https://www.postgresql.org/docs/18/tutorial.html) — cùng tác giả, living. Backs: phần I. [^tutorial]
- [The SQL Language](https://www.postgresql.org/docs/18/sql.html) — cùng tác giả, living. Backs: phần II. [^sql]
- [Server Administration](https://www.postgresql.org/docs/18/admin.html) — cùng tác giả, living. Backs: phần III. [^admin]
- [Client Interfaces](https://www.postgresql.org/docs/18/client-interfaces.html) — cùng tác giả, living. Backs: phần IV. [^client]
- [Server Programming](https://www.postgresql.org/docs/18/server-programming.html) — cùng tác giả, living. Backs: phần V. [^server]
- [Reference](https://www.postgresql.org/docs/18/reference.html) — cùng tác giả, living. Backs: phần VI. [^ref]
- [Internals](https://www.postgresql.org/docs/18/internals.html) — cùng tác giả, living. Backs: phần VII. [^internals]
- [Overview of PostgreSQL Internals](https://www.postgresql.org/docs/18/overview.html) — cùng tác giả, living. Backs: các pha xử lý câu lệnh. [^overview]
- [TOAST](https://www.postgresql.org/docs/18/storage-toast.html) — cùng tác giả, living. Backs: giá trị lớn. [^toast]
- [Appendixes](https://www.postgresql.org/docs/18/appendixes.html) — cùng tác giả, living. Backs: phần VIII. [^appendix]

## Related
- [Chỉ mục bài học](index.md)
- [Chạy lại các tình huống](reproduce-lab.md)
