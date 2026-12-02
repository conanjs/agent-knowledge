---
schema: topic-index/v1
kind: topic
topic: postgresql
last-updated: 2026-12-01
---

# PostgreSQL

PostgreSQL cho người viết và vận hành ứng dụng: từ hình dạng một dòng SQL đến phân trang, tối ưu truy vấn, khóa, đồng bộ và khôi phục. Bắt đầu ở [bản đồ theo câu hỏi](field-map.md) hoặc [lab có thể chạy lại](reproduce-lab.md). Các bài tiếng Việt dùng manual 18 và ghi riêng khác biệt của 19; ba bài tiếng Anh về chế độ khóa, mức cô lập và khóa tư vấn dùng manual 19 và đo trên 16.13–19.0; bài về transition table chạy trên 18.7; không bao gồm mọi cấu hình dịch vụ đám mây hay đồng thời bên trong tiến trình (xem `concurrency/`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [field-map.md](field-map.md) | reference | Lộ trình theo quyết định, ca phản chứng và đường tra tám phần của manual PostgreSQL. | verified |
| [data-model-and-sql.md](data-model-and-sql.md) | deep-dive | Khóa, null, kiểu, thời gian, JSONB, join, mảng, window, CTE, bind tham số và ghi theo lô. | verified |
| [pagination.md](pagination.md) | deep-dive | Offset/keyset, sắp xếp hỗn hợp và null, lùi trang, snapshot, dữ liệu thay đổi và lượng việc ở trang sâu. | verified |
| [query-performance.md](query-performance.md) | deep-dive | EXPLAIN, chỉ mục, cache, bộ nhớ, generic/custom plan và thống kê đa cột có đối chứng. | verified |
| [transactions-and-locks.md](transactions-and-locks.md) | deep-dive | ACID, ảnh đọc, tranh chấp, khóa, retry và hai phiên cùng ra quyết định sai ở REPEATABLE READ. | verified |
| [transactions-and-isolation-deep-dive.md](transactions-and-isolation-deep-dive.md) | deep-dive | Transaction boundaries and the aborted state, when each isolation level takes its snapshot, two writers on one row at every level, `ON CONFLICT`, serializable failures, retries, timeouts, sequences, `NOTIFY` and two-phase commit; measured on PostgreSQL 16.13, 17.12, 18.3 and 19.0 | verified |
| [locking-deep-dive.md](locking-deep-dive.md) | deep-dive | Table and row lock modes with both conflict tables, the wait queue (a waiting `ALTER TABLE` blocks later readers), deadlock detection, `NOWAIT`, `SKIP LOCKED` and `lock_timeout`, `pg_locks` and `pg_blocking_pids`, lock-wait logging and the shared lock table; measured on PostgreSQL 16.13, 17.12, 18.3 and 19.0 | verified |
| [advisory-locks.md](advisory-locks.md) | concept | Advisory locks on application-chosen identifiers: what counts as the same lock, where lock state lives (`pg_locks`), when locks are released, why lock-then-check needs READ COMMITTED and identifier-ordered locking, `lock_timeout` scope and `55P03`; measured on PostgreSQL 16, 17, 18 and 19 | verified |
| [queues-and-events.md](queues-and-events.md) | deep-dive | SKIP LOCKED, quyền nhận việc có hạn, outbox/inbox, chống lặp và LISTEN/NOTIFY. | verified |
| [replication-and-recovery.md](replication-and-recovery.md) | deep-dive | WAL, đọc sau ghi, logical/physical replication, xác nhận commit, dump/restore và khôi phục đến mốc. | verified |
| [operations-and-migrations.md](operations-and-migrations.md) | deep-dive | Ngân sách pool, timeout, role, quyền theo hàng, migration đang phục vụ, vacuum, monitoring và nâng cấp. | verified |
| [specialist-sql.md](specialist-sql.md) | deep-dive | Khoảng và loại trừ, đồ thị có chu trình, tìm từ, partition, view vật hóa, hàm, trigger và bảng ngoài. | verified |
| [statement-transition-tables.md](statement-transition-tables.md) | deep-dive | Summarise one UPDATE with a statement-level trigger and transition tables: two rows, zero rows, unchanged values and savepoint rollback, run on 18.7. | verified |
| [reproduce-lab.md](reproduce-lab.md) | how-to | Chạy lab PostgreSQL 18.3/19.0 bằng image ghim, đọc kết quả đúng/sai và nhận biết giới hạn đo. | verified |

## References
- [PostgreSQL Documentation: Concurrency Control](https://www.postgresql.org/docs/current/mvcc.html) — PostgreSQL Global Development Group, living. Backs: topic scope.
- [PostgreSQL 18 Documentation](https://www.postgresql.org/docs/18/index.html) — PostgreSQL Global Development Group, living. Backs: phạm vi các bài mới.

## Related
- [JDBC: transactions, page boundaries and fetch size](../java/jdbc-transactions-and-paging.md)
- `concurrency/`
- `web-apis/`
