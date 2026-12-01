# pg-tx fixes (phase 2), 2026-12-01

Files changed (no others):
- knowledge/postgresql/transactions-and-isolation-deep-dive.md (EN)
- knowledge/postgresql/transactions-and-locks.md (VN)
- knowledge/postgresql/statement-transition-tables.md (TT)

New footnotes:
- EN: `[^pg-update]` (UPDATE manual, version 19, Rank 1), `[^src-postgres]` (postgres.c at REL_19_0, Rank 1) and `[^rerun]` (a local-artifact entry describing the 2026-12-01 re-runs: images, versions, SQL and results). The `[^src-xact]` "Backs:" text now also covers the subxid cache.
- VN: `[^rerun]`, a local entry written in Vietnamese. The `[^wal]` "Backs:" text is extended.
- TT: `[^rerun]`, a local entry. The `[^trigger]` "Backs:" text is extended.

## Applied
- **F1** → EN:16, :59, :119, :246, :248, :289 (new misconception row), :307. READ COMMITTED can raise `40001`:
  - a row moved to another partition by a concurrent UPDATE (UPDATE manual + re-run on 16–19);
  - a hot-standby recovery conflict (postgres.c at REL_19_0).

  The retry-loop and trade-off cells now say "rarely" or "ordinary row conflicts" instead of "never".
- **F2** → EN:81 and :299. States the measured behaviour:
  - a subtransaction gets a subxid only when it writes;
  - `RELEASE SAVEPOINT` keeps the subxid cached; only an abort removes it (source `RecordTransactionAbort` / `CommitSubTransaction`, plus `pg_stat_get_backend_subxact` counts on 16–19);
  - the pitfall fix "Release savepoints" is replaced.

  KB-17: EN:288 is a new §6.1 row that keeps the manual's "(not rolled back or released)" wording, with its source and rank, and says why it holds only for rolled-back subtransactions.
- **F3** → EN:101, :244, :280; VN:37. The snapshot is taken by any statement except transaction control, `SET`/`SHOW`, `LOCK TABLE`, `SAVEPOINT`, `SET TRANSACTION`, `LISTEN`/`NOTIFY`. `COPY`, `DO`, `CREATE TEMP TABLE`, `PREPARE`, `DECLARE`, `EXPLAIN` and `VALUES` also freeze it (measured on 16, 17, 19). The manual's two wordings are kept.
- **F4** → EN:119. Adds "… due to concurrent delete" for an `UPDATE` that meets a deleted row at REPEATABLE READ or SERIALIZABLE.
- **F5** → EN:152. Adds the manual's condition (some transactions insert without checking) and the measured `40001` (both check) vs `23505` (one or neither checks) on 16.13 and 19.0.
- **F6** → TT:55. A trigger with transition tables can name one event only (exact error text). `ON CONFLICT DO UPDATE` fires the INSERT and UPDATE triggers separately, each with only its own rows (manual + 18.7 run).
- **F7** → EN:140. "patterns that no one-at-a-time order could produce" becomes "patterns that could cause a serialization anomaly" (manual wording), plus the measured false positive on 17.12.
- **F8** → TT:53. The cost sentence now cites `[^trigger]`: AFTER-trigger information is saved until the end of the statement, and `BEFORE` is more efficient. It no longer cites CREATE TRIGGER, which says nothing about cost.
- **F9** → EN:220. Keeps the recorded run (200, three `23505` errors) and adds that the numbers vary: a re-run gave n = 200–216 with one to three `23505` errors. The inference now reads "near 200 … mostly".
- **F10** → EN:26. The DEFERRABLE wait is at "the first query", not "the start". The observed write waits now also include "changing the key of" a parent row (lab fkKeyShare).
- **F11** → EN:110 and :296. Lock-then-check needs READ COMMITTED "or SERIALIZABLE for every writer with retries" (lab advisory case 4). This matches advisory-locks.md.
- **F13** → VN:65. The ✅ on the lost-commit-reply sentence moved to a source that supports it: `[^wal]` (runtime-config-wal says `synchronous_commit` decides how much WAL must complete before the server returns "success"). The sentence is marked as an inference.
- **F15** → VN:42. Actors corrected: each session counts both rows, then writes its own row.
- **F16** → EN:270. "never shows uncommitted data" becomes "never shows other transactions' uncommitted data".
- Front matter: EN `applies-to` now notes the 2026-12-01 recheck and source reading. No keys were added, and the dates were not changed.

## Not applied
- **F12** (`transaction_timeout` does not cover prepared transactions): scope. No existing sentence is wrong without it.
- **F14** (lab time window 18:35 in EN vs 18:20 in README; the README run command starts 18.7):
  - Evidence is too weak to say which window is right; locking-deep-dive.md also says 18:35.
  - The README is a research/ lab file, outside this group's editable files.
- **Optional addition, not applied (scope):** EN:136 still says "that case was not measured" for `DO SELECT` against an uncommitted row. My 19.0 run matched the manual (it waited about 0.66 s, then returned the committed row, or inserted its own row after the other transaction rolled back). The sentence is not wrong.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` → `PASS (6 warning(s))`. None of the 6 warnings is in the three changed files; they are KD-6/DD-4 in other topics, plus KD-9 in postgresql/advisory-locks.md, which belongs to another group.
