# pg-sql fixes (phase 2), 2026-12-01

I edited only the 5 docs in my group, made no commits, and did not touch any research/ file. All new claims are marked ✅ and cite either a PostgreSQL 18/19 manual page I opened or a lab run I did myself. Each lab run is written up in the doc's References as a plain-text entry: what ran, image and version, date, result. No /tmp paths are cited.

## Applied
- **F1** (error) · `pagination.md:80-81`
  - Row 80 (`ORDER BY score DESC, id ASC`): now says to add the redundant bound `score <= s`. With the `OR` predicate alone, 18.3 and 19.0 apply it as a `Filter` (84,000 rows removed). With the bound it becomes an `Index Cond` (4 buffers, same result).
  - Row 81 (NULLS LAST): now notes that the `OR` form is also only a `Filter` (77,000 rows removed). It splits the query in two: the scored part plus `score <= s`, then the null bucket. On 19.0 both parts are an `Index Cond`.
  - Two new references: `[^multi]` (Multicolumn Indexes page) and `[^mixplan]` (the run on 18.3 and 19.0) at :97 and :107.
- **F2** (gap) · `query-performance.md:63` and `:70`
  - The `auto` sentence now states the manual's rule: the first 5 executions use a custom plan, then the server switches to the generic plan when its cost is not much higher.
  - New paragraph after the table: in this lab's own statement, the 6th `EXECUTE` switches to the `feed_pkey` generic plan on 18.3 and 19.0 (`custom_plans` 5, `generic_plans` 1). For tenant 2 that plan removes 101,188 rows (1,023 buffers).
  - New reference `[^autoplan]` (the run) at :102.
- **F3** (gap, scope rule: an existing sentence is incomplete for 19) · `data-model-and-sql.md:77`
  - One sentence added: PostgreSQL 19 has `ON CONFLICT (tenant_id,ref) DO SELECT RETURNING id`, which returns the existing row's id; 18 rejects it with a syntax error.
  - New references `[^ins19]` (INSERT page, 19 manual) and `[^rel19]` (Release 19 notes), plus `[^rerun]`.
- **F4** (gap) · `field-map.md:21`
  - "các khác biệt quan trọng của 19 được ghi riêng" is narrowed: 19 differences are recorded only where they change a written conclusion (`WAIT`, sequence sync, `ON CONFLICT DO SELECT`), not as a full pass over the 19 release notes.
  - Still 9 ✅ claims, so Verification status is unchanged.
- **F6** (gap) · `specialist-sql.md:74`
  - "trigger đảm bảo mọi writer" is softened to "chạy cùng logic cho các writer".
  - Two exceptions added: `TRUNCATE` does not fire `ON DELETE` triggers, and default triggers do not fire under `session_replication_role = replica`, the mode logical replication uses when applying changes.
  - New references `[^truncate]` (TRUNCATE page) and `[^srr]` (Client Connection Defaults page), plus `[^rerun]` (trigger run on 18.3) at :91, :92 and :95.
- **F7** (gap) · `specialist-sql.md:75`
  - "Không mặc định có commit hai pha" is replaced. It now says the remote transaction commits or aborts with the local one, and `postgres_fdw` does not support preparing it for two-phase commit (postgres_fdw page, F.38.4).
- **F8** (gap) · `data-model-and-sql.md:30`
  - Added: declare both foreign-key columns `NOT NULL`, because by default one null referencing column exempts the row (`MATCH FULL` exempts only when all are null). Source: ddl-constraints page.
  - Run evidence in `[^rerun]`: a child row `(NULL,'nope')` with no parent was accepted.
- **F9** (gap) · `pagination.md:29`
  - Added the cost of `WITH HOLD`: when the creating transaction commits, PostgreSQL copies the cursor's rows into a temporary file or memory (DECLARE page).
- **F10** (nit, misleading) · `pagination.md:59`
  - The sample token's time `01:23:20.123456Z` becomes `01:23:20.000000Z`, the real time of lab row 50001. The old value restarted the page at 50010.
- **F11** (nit, misleading) · `data-model-and-sql.md:71`
  - "không side effect" becomes "không gọi hàm `VOLATILE` (như `random()`)", the manual's own definition.
  - Added that a CTE using `random()` is still computed separately even with `NOT MATERIALIZED` (run in `[^rerun]`).
- **F12** (nit, code would not run) · `data-model-and-sql.md:77`
  - `WHERE existing.version < EXCLUDED.version` now comes with `INSERT INTO purchase AS existing ...` and a note that the alias is needed.
  - The `[^ins]` "Backs" line now also covers the target-table alias. Run in `[^rerun]`.
- **F13** (nit, inaccurate) · `specialist-sql.md:27`
  - The SQL comment now says btree_gist provides a GiST operator class for `text`, not an operator.
- **New lab-run reference** · `data-model-and-sql.md:106`
  - `[^rerun]` covers four checks: the FK with a null column, the CTE with `random()`, `DO SELECT` on 18.3 and 19.0, and the alias error.

## Not applied
- **F5** (`WITHOUT OVERLAPS`, specialist-sql.md:24): scope. The existing sentence about plain `UNIQUE(room,period)` is correct; PG18 `PRIMARY KEY/UNIQUE (..., period WITHOUT OVERLAPS)` would be a new alternative design.
- **F7, second half** (remote transaction runs at `REPEATABLE READ` even when the local one is `READ COMMITTED`): scope. It is a pure addition; the corrected 2PC sentence is right without it.
- **F4 extras** (PG19 full-text search / `pg_trgm` locale-provider change, `pg_stat_statements` generic/custom plan counts, EXPLAIN `IO` option): scope. After narrowing field-map:21, no existing sentence is wrong without them.
- **F14** (HOT and `fillfactor`): nit, pure addition; the current text is correct.
- **F15** ("cần query identifier"): nit; the text is technically true (computed automatically under the default `compute_query_id = auto`), not wrong.
- **Extended-statistics estimates** (query-performance.md:72-75): not a finding. The doc already says the numbers vary between runs, and my run (107→1013 on 18.3, 95→970 on 19.0) does not change the conclusion. Numbers left unchanged.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: 644 docs, 61 deep dives.
- 0 FAIL and 0 warnings in my 5 files.
- 1 FAIL elsewhere: `KB-12 postgresql/transactions-and-isolation-deep-dive.md: footnote [^rerun] is used but no References entry carries it`. That file is not in my group (it belongs to pg-tx).
- 5 warnings, all old and all in other topics (KD-6, DD-4).
