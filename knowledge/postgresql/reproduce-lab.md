---
schema: knowledge-doc/v1
type: how-to
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.3 and 19.0 official Docker images", "Bash and Docker; measured on Linux arm64 containers"]
last-updated: 2026-12-01
last-verified: 2026-12-01
tags: [lab, reproducibility, explain, concurrent-sessions, backup, replication]
---

# Chạy lại các phép thử PostgreSQL trong cụm dùng một lần

## Summary
**TL;DR:** Một lệnh dựng database trống, tạo dữ liệu giả, chạy kiểm tra có điều kiện đúng/sai, đọc kế hoạch, nhân bản và phục hồi vào cụm khác. Script không nhận URL database, không gắn thư mục dữ liệu của máy chủ và không mở cổng mạng. ✅[^runner][^docker]

**Use this when:** kiểm chứng lại một kết luận trước khi dùng cho thiết kế hoặc so với một phiên bản PostgreSQL được hỗ trợ.

## Goal & prerequisites
Đứng ở thư mục gốc kho kiến thức có `research/postgresql/application-lab/`. Cần Bash, Docker đang chạy và khả năng lấy image chính thức nếu máy chưa có; `psql`, `pg_ctl`, `pg_dump`, `pg_restore`, `pg_basebackup`, `dblink` và `btree_gist` chạy **bên trong** image. Kết quả ghi ngày 2026-12-01 (UTC+7), hai bản Debian Linux arm64. Chọn 18.3 để tái lập phép đo, **không** phải khuyến nghị triển khai bản vá cũ; manual nền được đọc ở nhánh 18.7 và đối chiếu release 19.0. ✅[^runner][^image][^versions][^releases]

## Steps
1. Từ gốc kho, chạy build 18.3 ghim bằng dấu vân tay của image thay vì `latest`:
   ```sh
   bash research/postgresql/application-lab/run.sh postgres@sha256:69e8582b781cb44fa4557b98ed586fe68361e320d9b12f9707494335634f4f3d
   ```
2. Chạy riêng build 19.0 với cùng SQL; nhánh riêng cho 19 còn kiểm lệnh đợi standby replay:
   ```sh
   bash research/postgresql/application-lab/run.sh postgres@sha256:4ea94de574c17f0372722806c949757050fbb1cd7648410fe45d6bba275cc00e
   ```
3. Đọc dòng `version()` và mã thoát trước khi so số. `core.sql` nạp 110.000 dòng; `dblink` tạo backend B thật và chỉ tiến sang bước tiếp theo sau khi lệnh trước hoàn thành. `planner-and-ddl.sql` so hai loại kế hoạch, thống kê, migration và quyền. `specialist.sql` kiểm các cấu trúc chuyên dụng. `boundary-contracts.sql` kiểm khóa hỗn hợp, giá trị null, commit muộn và lượt nhận việc hết hạn. `run.sh` phục hồi dump, chạy các tiến trình PostgreSQL khác thư mục dữ liệu, rồi kiểm subscription bằng một database riêng. Mỗi lần chạy bắt đầu từ trạng thái mới. ✅[^core][^ddl][^special][^edges][^runner]

## Verify
Hai lệnh phải trả mã thoát **0**. Gộp cả stderr (`2>&1`) rồi đếm dòng chứa `PASS`: bản 18.3 có 56, bản 19.0 có 57 vì thêm `WAIT FOR LSN`. Năm dòng trong số đó là `NOTICE` mà psql in ra stderr, nên nếu chỉ lưu stdout sẽ đếm được 51 và 52. Các dòng `EXPLAIN` là quan sát, **không** phải yêu cầu planner phải chọn vĩnh viễn một kiểu scan. Dưới đây là các mốc phân biệt lỗi dữ liệu với sự khác biệt plan bình thường. ✅[^core][^ddl][^special][^edges][^runner][^record][^rerun]

| Mốc kiểm | Kết quả mong đợi trên fixture |
|---|---|
| Phân trang + khóa trùng thời điểm | Hai cách trả `50000 … 49981`; sau ghi chen vào, trang offset có `[104,103]`, trang theo khóa có `[103,102]`. |
| Mức cô lập | Hai bản ghi khác nhau cùng đổi ở `REPEATABLE READ` để lại 0 người trực; lịch `SERIALIZABLE` hủy một transaction với `40001`, còn 1. |
| Chuyển schema và quyền | `NOT VALID` chặn hàng sai mới, validate phát hiện hàng sai cũ; role đọc nhìn thấy 0 trước policy, 1 sau policy. |
| SQL chuyên dụng | Khoảng chồng bị `23P01`, chu trình được đánh dấu, chỉ đọc partition tháng 2, tổng vật hóa `33 → 66` sau refresh. |
| Phục hồi | `110000:e3f2cf7b73f94a99d181754ecbf67d65` ở bảng `feed` cả hai phía; bản khôi phục theo restore point có 42 trong khi primary không còn. Dấu kiểm ở đây để so dữ liệu thử, không phải chữ ký bảo mật. |
| Đồng bộ | Standby tạm dừng: 0 hàng mốc; sau replay: 1. Subscriber chỉ có publication bảng nhận insert/update/delete; không tự nhận cột mới hoặc giá trị hiện tại của sequence. |

## Troubleshooting
| Triệu chứng | Nguyên nhân có thể | Thử gì |
|---|---|---|
| Không thấy `version()` | Docker chưa chạy, không lấy được image, hoặc khởi tạo cụm thất bại. | Chạy `docker version`, kiểm dung lượng trống và quyền truy cập registry; không thay bằng một database đang phục vụ. |
| Cùng kết quả, số ước tính hay thời gian khác | `ANALYZE` lấy mẫu, cache, kiến trúc và tải hệ thống có thể khác. | So đúng tập id trước, rồi mới so nút, estimated/actual rows và loops. Không dùng thời gian một lần làm ngưỡng production. ✅[^stats] |
| Có `Timed out` khi đợi replica/subscription hoặc lỗi khi restore | Đích không đạt trạng thái trong giới hạn hoặc thiếu tài nguyên. | Coi lần đó là **thất bại**, đọc lỗi đầu tiên, chạy lại trong môi trường đủ tài nguyên; không bỏ kiểm tra replay hay dữ liệu. |

## Rollback
Script dùng container riêng `--rm --network none`, chỉ Unix socket và xác thực cục bộ cho lab. Khi thoát, nó xóa **đúng container vừa tạo**, kể cả volume ẩn danh của container. Không có thay đổi schema nào ở database người dùng; các image đã tải có thể còn trong cache Docker. Không chuyển cấu hình `trust` này sang môi trường mạng. ✅[^docker][^runner]

## Takeaways
- Tái lập đúng phiên bản và dữ liệu trước, rồi đổi một biến. Kết quả local không đo được tốc độ mạng, tải đồng thời quy mô lớn, thời gian chuyển vùng hay dữ liệu sản xuất.

## Verification status
- Verified: 6 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) — Docker, living. Backs: network isolation và --rm. [^docker]
- [postgres — Official Image](https://hub.docker.com/_/postgres) — Docker Official Images / PostgreSQL Docker Community, living. Backs: image và khởi tạo. [^image]
- [PostgreSQL 18.7 Documentation](https://www.postgresql.org/docs/18/index.html) — PostgreSQL Global Development Group, living. Backs: phiên bản manual. [^versions]
- [Release 19](https://www.postgresql.org/docs/19/release-19.html) — cùng tác giả, 2026. Backs: khác biệt phiên bản. [^releases]
- [Statistics Used by the Planner](https://www.postgresql.org/docs/18/planner-stats.html) — cùng tác giả, living. Backs: ước tính có lấy mẫu. [^stats]
- [run.sh](../../research/postgresql/application-lab/run.sh) — cô lập, dump/restore, physical standby, PITR, logical mirror và thu dọn. [^runner]
- [core.sql](../../research/postgresql/application-lab/core.sql) — ràng buộc, hai ảnh đọc và hai backend. [^core]
- [planner-and-ddl.sql](../../research/postgresql/application-lab/planner-and-ddl.sql) — kế hoạch, thống kê, migration và role thường. [^ddl]
- [specialist.sql](../../research/postgresql/application-lab/specialist.sql) — dữ liệu và kiểm tra chuyên dụng. [^special]
- [boundary-contracts.sql](../../research/postgresql/application-lab/boundary-contracts.sql) — khóa null/hỗn hợp, watermark và gán lại lease. [^edges]
- [Biên bản kiểm chứng](../../research/postgresql/application-lab/verification.md) — số liệu quan sát theo phiên bản, các điểm đã sửa sau review và giới hạn. [^record]
- Lab review ngày 2026-12-01 — chạy lại hai lệnh ở Steps trên bản sao của thư mục lab (chỉ thêm `--name` cho container), Docker trên macOS arm64, image ghim 18.3 và 19.0: cả hai thoát 0; `grep -c PASS` trên đầu ra gộp `2>&1` cho 56 và 57, chỉ stdout (`grep -c '^PASS'`) cho 51 và 52; dấu kiểm `feed` và các mốc trong bảng dưới khớp. Backs: Verify. [^rerun]

## Related
- [Bản đồ theo câu hỏi](field-map.md)
- [Phân tích hiệu năng](query-performance.md)
