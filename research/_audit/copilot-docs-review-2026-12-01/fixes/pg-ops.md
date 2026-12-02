# pg-ops fixes (phase 2) — applied 2026-12-01

Files edited (only these): `knowledge/postgresql/queues-and-events.md`, `replication-and-recovery.md`, `operations-and-migrations.md`, `reproduce-lab.md`, `index.md`. No commit, no git state change, no research/ edits.

Every changed claim has a ✅ with a footnote. Each doc's own runs are recorded as a `[^rerun]` "Lab review ngày 2026-12-01" References entry that describes the run in words; it cites no `/tmp` path.

## Applied

- **F1 (error)** → `operations-and-migrations.md:77`.
  - Replaced "Tách vấn đề giữ WAL do slot khỏi giữ hàng cũ do snapshot".
  - The row now says that long transactions, old prepared transactions and old replication slots all block cleanup and freezing.
  - It names what each slot holds: a logical slot holds `catalog_xmin`; a physical slot holds `xmin` when its standby has `hot_standby_feedback` on.
  - It adds the check `age(xmin)`/`age(catalog_xmin)` and the lab-review result. Footnotes: ✅[^vac][^repcfg] and ✅[^rerun].
  - References gained [^rerun] at line 106.
- **F2 (gap)** → `queues-and-events.md:67`. New paragraph after the NOTIFY paragraph:
  - payload must be under 8000 bytes; the queue is 8 GB;
  - a listener that stays inside a transaction blocks cleanup, and a full queue makes NOTIFY fail at COMMIT, which rolls back an outbox write in the same transaction;
  - LISTEN is tied to the session;
  - monitor `pg_notification_queue_usage()`.

  Lab-review results: 22023 at 8000 bytes; 54000 and a failed business COMMIT with `max_notify_queue_pages=64`. Footnotes: ✅[^listen][^notify] and ✅[^rerun]. The `Backs:` text of the LISTEN and NOTIFY references was widened; [^rerun] was added at line 82.
- **F9 (nit: understated)** → `queues-and-events.md:65`. "có thể được gộp" now reads "chỉ được giao **một** lần; payload khác nhau luôn được giao riêng", matching the manual and `transactions-and-isolation-deep-dive.md`.
- **F3 (gap: source does not back the claim)** → `replication-and-recovery.md:63`.
  - RPO and RTO are now framed as the doc's own design measures, which the manual does not define.
  - Added the manual's data-loss statements for asynchronous streaming, synchronous `on` and PITR/`archive_timeout` ✅[^standby][^wal][^pitr], and the failover rebuild time ✅[^fail].
- **F4 (gap)** → `replication-and-recovery.md:42`.
  - New paragraph "Đọc trên standby có thể bị hủy": conflict causes, `max_standby_streaming_delay` 30 s, `hot_standby_feedback` and its cost ✅[^hot][^repcfg].
  - Lab-review results: 40001 "conflict with recovery", and still cancelled with feedback on, through a lock conflict ✅[^rerun].
  - The physical streaming row (line 48) now points to §1. New reference [^hot] (Hot Standby, PG18) at line 88.
- **F5 (gap)** → `replication-and-recovery.md:36`.
  - New paragraph: the commit wait for a synchronous standby is not ended by `statement_timeout` or `transaction_timeout`, and a cancel leaves the transaction committed locally, shown with the WARNING text.
  - Includes the measured `synchronous_commit` matrix (empty `synchronous_standby_names` versus `'*'`, standby replay paused versus standby stopped) ✅[^standby][^rerun].
  - [^rerun] reference at line 90.
- **F14 (nit: misleading)** → `replication-and-recovery.md:48`. "dùng cùng major trong cấu hình thông thường" now reads "phải cùng major và cùng kiến trúc phần cứng" ✅[^standby].
- **F6 (gap)** → `operations-and-migrations.md:34`. New timeout-table row for `transaction_timeout` (PG17+): whole transaction, ends the session, the "longer one is ignored" rule, link to transactions-and-isolation §3.7, default 0 on 18.3 and 19.0 ✅[^timeouts][^rerun].
- **F7 (gap)** → `operations-and-migrations.md:63`. New paragraph: `ADD … NOT VALID` takes `ACCESS EXCLUSIVE` briefly with no scan; `VALIDATE` takes `SHARE UPDATE EXCLUSIVE` ✅[^alter]. Measured `pg_locks` result ✅[^rerun].
- **F10 (nit: wrong "có thể")** → `operations-and-migrations.md:67`.
  - A volatile default, identity, generated `STORED` or constrained domain column **sẽ** rewrite the table; constant, `now()` and `VIRTUAL` do not ✅[^alter]. Measured with `pg_relation_filenode` ✅[^rerun].
  - `ADD COLUMN … DEFAULT 5` still takes `AccessExclusiveLock`.
- **F15 (nit: misleading Verify number)** → `reproduce-lab.md:34`.
  - 56/57 is the count with `2>&1`; 5 of those lines are stderr NOTICEs, so stdout alone gives 51/52.
  - The existing ✅ gained [^rerun]; References line 73. The ✅ count is unchanged (6), so the Verification status is still correct.
- **F18 (nit: wrong statement)** → `index.md:10`. The scope sentence now says: Vietnamese docs use the 18 manual; the three English lock, isolation and advisory docs use the 19 manual and were measured on 16.13–19.0; the transition-table doc ran on 18.7.

## Not applied

- **F8** (NOT NULL NOT VALID in PG18 / SET NOT NULL skipping its scan via a validated CHECK) → scope. It adds an alternative design; the existing sentence "CHECK(qty>=0) riêng lẻ không cấm NULL" is correct.
- **F11** (UPDATE/DELETE fail on the publisher without a replica identity) → nit. The current text is incomplete, not wrong.
- **F12** (PG19 publishes sequences only via `FOR ALL SEQUENCES`, superuser only; refresh now run on 19.0) → nit. The current text is correct; the "không chạy trong lab" sentence is still true of the doc's own lab.
- **F13** (failover slots 17+, incremental backup 17+) → scope: new features.
- **F16** (statistics step after `pg_upgrade`) → scope. The current text is not wrong.
- **F17** (CREATE INDEX CONCURRENTLY on partitioned tables) → nit. "Trên bảng thường" is not wrong.
- **F19** (root `knowledge/index.md` doc count) → not applied, as instructed: the root index is off-limits.
- **F20** (`verification.md` estimate variance) → not applied: research/ lab files are off-limits.

## Validator

`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: `knowledge validate: 644 docs, 61 deep dives, 182 indexes — FAIL (3)`.

- All 3 FAILs are KB-12 in `postgresql/transactions-and-isolation-deep-dive.md` (`[^pg-update]`, `[^rerun]`, `[^src-postgres]`). That file belongs to another group and is mid-edit.
- The 5 warnings (KD-6, DD-4) are in unrelated docs.
- None of the FAILs or warnings is in the five pg-ops files.
