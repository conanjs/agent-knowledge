# Biên bản kiểm chứng cẩm nang PostgreSQL — 2026-12-01 (UTC+7)

**Phạm vi:** tám bài chuyên sâu tiếng Việt, [bản đồ tra cứu](../../../knowledge/postgresql/field-map.md), [hướng dẫn tái lập](../../../knowledge/postgresql/reproduce-lab.md), hai mục lục được cập nhật và các tệp lab trong thư mục này. Không tính các chuyên khảo tiếng Anh của công việc khác là kết quả kiểm thử của đợt này.

## Bằng chứng lấy từ đâu

| Loại kiểm tra | Cách làm | Kết quả |
|---|---|---|
| Nguồn gốc và ý nghĩa | Đọc manual ghim major, đối chiếu phần mô tả, điều kiện, bảng ngoại lệ và release notes. Tách tính năng 19 khỏi manual nền 18.7. | Mười bài trỏ tới **102 trang PostgreSQL khác nhau**, cộng tài liệu lệnh Docker và trang image chính thức. Kiểm tra GET độc lập: **104/104 trả HTTP 200**. Mã HTTP chỉ chứng minh trang truy cập được; không thay việc đọc nguồn và chạy phản ví dụ. |
| Hành vi của database | Chạy [script](run.sh) từ đầu với từng image ghim trong hướng dẫn, Docker Engine 29.8.2, Linux arm64; mỗi lần tạo cluster mới, chỉ dùng socket cục bộ và dữ liệu sinh. | **18.3: 56** dòng đánh dấu kiểm tra thành công; **19.0: 57** (thêm lệnh đợi standby replay). Cả hai thoát với mã 0 sau khi đã chạy qua backup/restore và logical replication. Các dòng kế hoạch không được tính là ca đúng/sai. |
| Chất lượng tài liệu | Áp dụng trực tiếp [quy trình `review-knowledge-doc` trong kho](../../../plugin/skills/review-knowledge-doc/SKILL.md): kiểm schema, đọc toàn văn, đối chiếu từng ví dụ với SQL/nguồn, kiểm chú thích và liên kết, sửa rồi chạy lại. | `pnpm run verify-before-commit`: validator đạt, **128/128 kịch bản, 797/797 bước**. Năm cảnh báo cấu trúc đã có ở lần chạy trước thay đổi, đều ngoài các bài của cẩm nang. Node 24.22.1, pnpm 12.21.0. |
| Kiểm URL bằng chính validator của kho | Chạy `pnpm run validate-docs-urls` toàn kho; chạy riêng cùng validator với nguyên văn 10 bài và hai mục lục thu gọn theo phạm vi. | **Phạm vi cẩm nang: đạt, 0 cảnh báo** (106 URL gồm nguồn của hai mục lục). Lần quét **toàn kho** kiểm 5.263 URL và không đạt: `software-design/oop/core-concepts.md` có một nguồn về lập trình hướng đối tượng trả HTTP 503; còn có cảnh báo mạng ở các chủ đề khác. Không sửa tài liệu không liên quan. |

## Mẫu kết quả thực tế từ lần chạy cuối

| Phép đo | PostgreSQL 18.3 | PostgreSQL 19.0 |
|---|---|---|
| `OFFSET 50000 LIMIT 20` / tiếp từ khóa trên cùng B-tree; số hàng nút index trả cho `Limit` | 50.020 / 20 | 50.020 / 20 |
| Truy vấn cho 12 hàng `open`: bộ lọc bỏ bao nhiêu hàng khi ép generic plan | 1.188 | 1.188 |
| Lọc đồng thời `region=2 AND depot=23`, số hàng ước tính trước/sau thống kê đa cột; thực tế | 97 → 903; 1.000 | 94 → 983; 1.000 |
| Số người còn trực sau lịch hai người cùng rời ca, `REPEATABLE READ` / `SERIALIZABLE` | 0 / 1; bên thua `40001` | 0 / 1; bên thua `40001` |
| Cùng mốc `id<=2` trước và sau khi transaction giữ id 1 commit | `[2]` → `[1,2]` | `[2]` → `[1,2]` |
| Xác nhận việc sau khi đã gán lại, số hàng cập nhật bởi token cũ / mới | 0 / 1 | 0 / 1 |
| Số hàng mốc trên standby khi pause / sau replay | 0 / 1 | 0 / 1; `WAIT FOR LSN` trả `success` |
| Dấu kiểm các hàng `feed` sau dump/restore | `110000:e3f2cf7b73f94a99d181754ecbf67d65` | Cùng số hàng và dấu kiểm |
| Primary sau lần xóa / restore vật lý đến mốc trước lần xóa | 0 / 1 hàng `id=42` | 0 / 1 hàng `id=42` |

## Những chỗ review đã sửa hoặc buộc phải thêm phép thử

| Vị trí sau sửa | Vấn đề | Thay đổi và lý do |
|---|---|---|
| [data-model-and-sql.md](../../../knowledge/postgresql/data-model-and-sql.md):43,68 | Một mã đơn có thể dùng cho nhiều tenant; câu “đếm tập rỗng trả 0” có thể hiểu sai khi có `GROUP BY`. | Giới hạn truy vấn mẫu trong đúng tenant; thêm đối chứng thực tế: tổng hợp toàn tập rỗng trả một dòng, nhóm theo tenant thì không có dòng. |
| [pagination.md](../../../knowledge/postgresql/pagination.md):81–86 | Ví dụ chỉ dùng khóa không null cùng hướng dễ bị áp dụng sai cho thứ tự hỗn hợp hoặc cho `max(id)`. | Thử hướng ngược từng cột, đi vào/đi tiếp trong nhóm null và id được cấp trước nhưng commit sau. |
| [query-performance.md](../../../knowledge/postgresql/query-performance.md):40 | Lý do dùng quét tuần tự nằm ở phần dữ liệu cần đọc, không phải số bảng trong truy vấn. | Sửa thành phần lớn số dòng của **một** bảng; phân biệt ước tính với số thực và số lượng đầu ra với thời gian. |
| [transactions-and-locks.md](../../../knowledge/postgresql/transactions-and-locks.md):59 | Chỉ nói “khóa hàng cha trước” có thể khiến người đọc dùng một snapshot cũ để kiểm hàng con. | Nêu rõ mọi writer phối hợp, kiểm trong câu lệnh sau khi giữ khóa ở `READ COMMITTED`, hoặc dùng chiến lược có retry phù hợp. |
| [queues-and-events.md](../../../knowledge/postgresql/queues-and-events.md):56 | “Lease hết hạn” khác với “worker khác đã giành được lease”. | Kiểm bằng hai token thật. Chỉ khi việc đã được gán lại thì điều kiện so token mới chắc chắn bác xác nhận cũ. Không suy ra bên ngoài chưa nhận việc. |
| [replication-and-recovery.md](../../../knowledge/postgresql/replication-and-recovery.md):34–38 | `remote_apply` có thể bị hiểu là chờ replica dù không chọn synchronous standby; flush LSN có thể đi sau một commit bất đồng bộ. | Ghi cả điều kiện lựa chọn standby, chế độ xác nhận và mốc đọc **sau** commit. Tách xác nhận ghi bền khỏi khả năng nhìn thấy ở ảnh đọc mới. |

## Giới hạn

- Không truy cập database dự án hay dữ liệu khách hàng; không có kết quả throughput, độ trễ theo phân vị, định cỡ máy hoặc chi phí sản xuất. Số hàng ở nút kế hoạch không phải phép đo thời gian đầu-cuối.
- Hai tiến trình trên cùng máy kiểm được ngữ nghĩa WAL; không phải phép thử mất vùng, đứt mạng hay chia đôi primary. Restore được kiểm ở cả cấp database và cấp cluster nhưng không bao gồm dịch vụ ngoài, cấu hình nhà cung cấp hoặc khóa mã hóa sản xuất.
- Chi tiết TOAST/FDW, một số tùy chọn quản trị và refresh sequence riêng của 19 được đối chiếu tài liệu, không được trình bày như đã chạy thử. `LISTEN/NOTIFY` đã được chạy thử trong đợt review ngày 2026-12-01 trên 18.3 và 19.0 (gộp thông báo, giới hạn payload, hàng đợi đầy làm commit thất bại); cách chạy và kết quả ghi ở mục References của [queues-and-events.md](../../../knowledge/postgresql/queues-and-events.md). Hai phần “cách thiết kế” và “server bảo đảm” được ghi riêng.
