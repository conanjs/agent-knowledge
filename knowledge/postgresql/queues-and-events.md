---
schema: deep-dive/v1
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18 SQL", "Queue and inbox examples on 18.3 and 19.0"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: postgresql/field-map.md, on: 2026-12-01 }
tags: [queue, outbox, inbox, idempotency, skip-locked, notify, synchronization]
---

# Đồng bộ công việc và sự kiện giữa ứng dụng với hệ thống khác

## Summary
**TL;DR:** Ghi “việc cần gửi” cùng transaction với thay đổi nghiệp vụ để không mất việc giữa hai lần ghi. Bên gửi có thể phải giao **nhiều lần**; bên nhận xử lý như một lần bằng khóa sự kiện và một transaction cho cả việc ghi nhận lẫn cập nhật dữ liệu. Đây là mẫu thiết kế trên ngữ nghĩa commit, khóa và ràng buộc của PostgreSQL, không phải tùy chọn “exactly once” của server. ✅[^tran][^insert][^select][^lab]

**Use this when:** sau khi nhận đơn phải gửi thông báo, nhiều worker cùng lấy việc, hoặc hệ thống đích nhận lại sự kiện sau timeout.

**Depth:** lỗ hổng giữa commit và gửi, outbox/inbox, lease và xác nhận, thông báo tức thời hay lưu bền, giới hạn thứ tự và phạm vi của tính không lặp.

## Điều phải được đồng bộ là gì?

| Hai bên cần thống nhất | Cơ chế | Điều cơ chế không làm |
|---|---|---|
| Hai session tranh một dòng công việc | Transaction, khóa dòng và `SKIP LOCKED` | Không bảo đảm thứ tự tuyệt đối; worker bỏ qua việc mà phiên khác đang khóa, không mở khóa thay cho phiên đó. ✅[^select][^lock] |
| Database và dịch vụ nhận sự kiện | *Outbox* = hộp thư đi bền vững ở nguồn; *inbox* = sổ các sự kiện đã xử lý ở đích | Không biến hai hệ thống thành một transaction. Retry, khóa chống lặp và đối soát vẫn cần. ✅[^tran][^insert] |
| Worker đang kết nối cần được đánh thức | `LISTEN`/`NOTIFY` sau commit, cộng quét bảng bền định kỳ | Không có lịch sử phát lại cho session không lắng nghe. ✅[^listen][^notify] |
| Hai bản PostgreSQL cần hội tụ dữ liệu | Replication vật lý hoặc logic | Không mô tả nghiệp vụ “gửi email” hay thay thế nhật ký gửi nhận của ứng dụng. Xem [nhân bản](replication-and-recovery.md). ✅[^pub] |

## Một đường đi từ yêu cầu tới hiệu ứng

**Bốn tác nhân:** dịch vụ nhận yêu cầu; PostgreSQL nguồn giữ đơn và hộp thư đi; worker giao sự kiện; bên nhận lưu sổ chống lặp và thực hiện thay đổi. `dịch vụ → [đơn + outbox] → worker → [inbox + hiệu ứng] → xác nhận → worker`. Dấu ngoặc vuông là **một transaction tại đúng một database**.

1. **Dịch vụ → nguồn:** trong một `BEGIN ... COMMIT`, ghi đơn số 42 và dòng `outbox(id=7, event_id='evt-7', state='ready')`. Mẫu tối thiểu kiểm cơ chế giao việc; hệ thống thật cần lưu thêm nội dung sự kiện hoặc tham chiếu ổn định, ví dụ `aggregate_id=42, version=1`. Trong lab, rollback xóa cả đơn lẫn ý định gửi. Lỗi unique khi request lặp cần đối chiếu nội dung/khóa yêu cầu thay vì coi mọi xung đột là thành công. ✅[^tran][^insert][^lease]
2. **Worker → nguồn:** nhận một lô, đánh dấu `working`, đặt hạn giữ (*lease*) và một định danh lượt nhận mới; commit sớm. Worker gọi dịch vụ ngoài **sau** commit. Hai workers trong lab: một phiên giữ việc 1, phiên kia dùng `SKIP LOCKED` nhận việc 2; một màn hình “tất cả việc đang chờ” dùng cách đọc này sẽ thiếu việc 1. ✅[^select][^lab]
3. **Worker → đích:** gửi `event_id` ổn định qua mọi lần thử. Nếu đích là database do mình điều khiển, ghi khóa duy nhất vào inbox và thực hiện thay đổi **cùng** transaction. Trong lab một lần rollback rồi hai lần nhận `evt-7` chỉ làm bộ đếm tăng từ 0 lên 1. ✅[^tran][^insert][^lab]
4. **Worker → nguồn:** chỉ đánh dấu đã gửi khi thấy xác nhận và còn sở hữu đúng lượt nhận. Nếu chết sau khi đích nhận nhưng trước khi đánh dấu, worker khác sẽ gửi lại; đó là lý do phải thiết kế bước 3. Nếu đích là nhà cung cấp ngoài không hỗ trợ khóa chống lặp hoặc tra trạng thái, không thể hứa email/thanh toán chỉ xảy ra một lần bằng một khóa trong PostgreSQL nguồn. Đây là suy luận từ hai biên commit độc lập. ✅[^tran]

## Mẫu nhận việc nguyên tử

Hợp đồng bảng: `outbox(id bigint PRIMARY KEY, event_id text UNIQUE NOT NULL, state text NOT NULL, lease_until timestamptz, claim_token uuid)`. `$1` là token mới cho lượt nhận, `$2` là cỡ lô dương có giới hạn. Thời hạn 30 giây **minh họa**, không phải mặc định PostgreSQL. `statement_timestamp()` lấy thời điểm bắt đầu câu lệnh, khác `now()` lấy đầu transaction. ✅[^clock][^select]

```sql
WITH picked AS (
  SELECT id FROM outbox
  WHERE state='ready' OR (state='working' AND lease_until <= statement_timestamp())
  ORDER BY id FOR UPDATE SKIP LOCKED LIMIT $2
)
UPDATE outbox AS o
SET state='working', claim_token=$1, lease_until=statement_timestamp()+interval '30 seconds'
FROM picked WHERE o.id=picked.id
RETURNING o.id,o.event_id,o.claim_token;
```

Sau khi dịch vụ đích xác nhận, ví dụ `UPDATE outbox SET state='sent',lease_until=NULL WHERE id=$1 AND claim_token=$2 AND state='working' RETURNING id`. Lab cho lượt thứ nhất hết hạn rồi **gán lại** việc 7: token cũ cập nhật 0 dòng, token mới cập nhật 1. Hết hạn chỉ cho phép nhận lại; nếu chưa bị gán lại, token cũ vẫn khớp điều kiện SQL trên. Không kết quả nào chứng minh bên ngoài chưa nhận sự kiện. Nếu một lô mất nhiều thời gian hơn hạn giữ, gia hạn có điều kiện hoặc giảm lô. Giới hạn thử lại, lưu lỗi và theo dõi tuổi việc cũ nhất. Muốn đúng thứ tự cho từng đơn thì cần phiên bản theo **đơn** và quy tắc xử lý khoảng trống ở đích; `ORDER BY id SKIP LOCKED` một mình không làm được. ✅[^select][^upd][^seq][^lease]

| Điểm dừng | Sau khi khởi động lại | Dấu hiệu kiểm chứng |
|---|---|---|
| Nguồn rollback | Không có đơn và cũng không có ý định gửi | Kiểm tra cả hai cùng transaction. ✅[^tran] |
| Nguồn commit; worker chưa nhận | Việc vẫn `ready`, có thể lấy về sau | Tuổi dòng cũ nhất tăng nếu worker ngừng. ✅[^tran] |
| Worker chết sau claim | Đến hạn, lượt khác có thể nhận; worker cũ có thể còn thực thi | So `claim_token` khi đánh dấu; chống lặp ở đích vẫn bắt buộc. ✅[^upd][^insert] |
| Đã nhận rồi, mất xác nhận | Cùng `event_id` được gửi lại | Inbox unique trong phạm vi một consumer; nếu nhiều consumer độc lập, dùng khóa `(consumer,event_id)`. Thời gian lưu khóa phải phủ khoảng phát lại được chấp nhận. ✅[^insert][^lab] |

**`NOTIFY` làm chuông cửa, không làm hộp thư:** khởi động listener bằng `LISTEN`, **commit trước**, rồi đọc trạng thái ban đầu trong transaction mới; sau đó xử lý tín hiệu và quét bù sau reconnect. Cùng channel và cùng payload gửi nhiều lần trong một transaction chỉ được giao **một** lần; payload khác nhau luôn được giao riêng. Giao thông báo khi transaction gửi commit; session nhận đang trong transaction chỉ giao tới client khi kết thúc transaction đó. Không nhét dữ liệu bí mật vào payload, chỉ dùng tín hiệu để tra bảng có kiểm soát quyền. ✅[^listen][^notify]

Chuông cửa cũng có giới hạn. Payload phải ngắn hơn 8000 byte ở cấu hình mặc định. Hàng đợi thông báo (8 GB ở cài đặt chuẩn) không được dọn khi một session đã `LISTEN` giữ transaction mở lâu; khi đầy, mọi transaction gọi `NOTIFY` **thất bại lúc commit**. Nếu `NOTIFY` nằm cùng transaction với dòng outbox thì chính giao dịch nghiệp vụ bị rollback. Đăng ký `LISTEN` gắn với session và mất khi session kết thúc, nên listener cần một kết nối giữ nguyên session và không được giữ transaction mở; theo dõi `pg_notification_queue_usage()`. ✅[^listen][^notify] Lab review 18.3/19.0: `a`, `a`, `b` gửi trong một transaction tới listener thành `a`, `b`, và chỉ sau commit; payload 7999 byte được nhận, 8000 byte lỗi `22023`. Với `max_notify_queue_pages=64` và listener đứng trong transaction, server cảnh báo hàng đợi đầy 50% kèm PID của session đang giữ, rồi `pg_notify` lỗi `54000` “too many notifications in the NOTIFY queue”; `BEGIN; INSERT` vào outbox, `pg_notify(...)`, `COMMIT` thất bại ở `COMMIT` và dòng outbox không còn. ✅[^rerun]

## References
- [Transactions](https://www.postgresql.org/docs/18/tutorial-transactions.html) — PostgreSQL Global Development Group, living. Backs: biên commit cục bộ; thiết kế outbox là suy luận của bài. [^tran]
- [INSERT](https://www.postgresql.org/docs/18/sql-insert.html) — cùng tác giả, living. Backs: dedup bằng ràng buộc. [^insert]
- [SELECT](https://www.postgresql.org/docs/18/sql-select.html) — cùng tác giả, living. Backs: SKIP LOCKED và tính không đầy đủ. [^select]
- [Explicit Locking](https://www.postgresql.org/docs/18/explicit-locking.html) — cùng tác giả, living. Backs: vòng đời khóa. [^lock]
- [UPDATE](https://www.postgresql.org/docs/18/sql-update.html) — cùng tác giả, living. Backs: claim/ack có điều kiện. [^upd]
- [Date/Time Functions and Operators](https://www.postgresql.org/docs/18/functions-datetime.html) — cùng tác giả, living. Backs: đồng hồ transaction và statement. [^clock]
- [Sequence Manipulation Functions](https://www.postgresql.org/docs/18/functions-sequence.html) — cùng tác giả, living. Backs: giới hạn về thứ tự cấp số. [^seq]
- [LISTEN](https://www.postgresql.org/docs/18/sql-listen.html) — cùng tác giả, living. Backs: cách bắt đầu lắng nghe; đăng ký mất khi session kết thúc. [^listen]
- [NOTIFY](https://www.postgresql.org/docs/18/sql-notify.html) — cùng tác giả, living. Backs: thời điểm, gộp thông báo, phạm vi, giới hạn payload, hàng đợi đầy. [^notify]
- [Publication](https://www.postgresql.org/docs/18/logical-replication-publication.html) — cùng tác giả, living. Backs: nhân bản thay đổi bảng. [^pub]
- [Lab hai worker và inbox](../../research/postgresql/application-lab/core.sql) — đo cạnh tranh và hiệu ứng đếm. [^lab]
- [Lab hộp thư đi và quyền xác nhận](../../research/postgresql/application-lab/boundary-contracts.sql) — rollback cả cặp, hết hạn và gán lại trước khi xác nhận. [^lease]
- Lab review ngày 2026-12-01 — image `postgres:latest` (18.3) và `postgres:19` (19.0): listener là kết nối `dblink` thứ hai (`LISTEN ch`, đọc bằng `dblink_get_notify`), gửi `NOTIFY` trong và ngoài transaction, payload 7999/8000 byte; một cụm riêng chạy với `max_notify_queue_pages=64`, listener giữ transaction mở trong khi gửi khoảng 300 `pg_notify` payload 7990 byte, rồi thử một transaction ghi outbox kèm `pg_notify`. Backs: gộp thông báo, giới hạn payload, hàng đợi đầy làm commit thất bại. [^rerun]

## Related
- [Giao dịch và khóa](transactions-and-locks.md)
- [Nhân bản và khôi phục](replication-and-recovery.md)
