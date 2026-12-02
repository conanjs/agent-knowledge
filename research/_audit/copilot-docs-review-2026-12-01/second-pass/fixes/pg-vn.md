# pg-vn second-pass fixes (applied 2026-12-01)

## Applied
- **F1** → `replication-and-recovery.md:42, :48, :90`
  - :42: replay now cancels the running statement, and an idle-in-transaction standby session is disconnected (manual says so for lock conflicts; the lab also shows it for cleanup conflicts).
  - :42 lab text: idle session → `FATAL 40001 terminating connection…`; session running a statement → `ERROR 40001 canceling statement…`.
  - :42, feedback on: the doc's own scenario gives 500 rows "not yet removable", no truncation and no cancellation; only when rows were deleted before the standby snapshot does truncation (18 → 9 pages) disconnect the session ("relation lock for too long").
  - :42 advice: drop the connection, reconnect, then retry.
  - :48: "bị hủy, hoặc session bị ngắt".
  - :90: `[^rerun]` describes the re-runs (verbose SQLSTATEs, both feedback variants).
- **F2** → `pagination.md:80, :107`. Kept 84.000 rows / 4 buffers, now tied to anchor `(7,2)`, which sits before every score-7 row. Added that `score = s AND id > i` stays a `Filter`: anchor `(7,50007)` in the 2,000-row group removes 1,001 rows. Suggests reading `score = s AND id > i` separately, which gets a 3-column `Index Cond`. `[^mixplan]` records both anchors.
- **F3** → `specialist-sql.md:75, :95`. "Suy ra: …" became a sourced statement with lab evidence: a deferred unique constraint fails one remote `COMMIT TRANSACTION`, yet the other server kept its row. ✅[^rerun]; `[^rerun]` now covers 18.3 and 19.0 plus the fdw run.
- **F4** → `pagination.md:81, :107`. "trên 19.0" → "trên 18.3 và 19.0" for the NULLS LAST split.
- **F5** → `specialist-sql.md:74, :92, :95`. Added that replica mode also turns off FK checks (manual), and that `ENABLE ALWAYS` triggers still fire (lab, count 1 → 2). The `[^srr]` Backs line was updated.
- **F6** → `query-performance.md:70, :97–98, :103`.
  - "Để mặc định" → "Khi để mặc định".
  - Scoped to the same prepared statement in the same session (`pg_prepared_statements` shows only the current session; PREPARE manual).
  - Added `generic_plan_calls`/`custom_plan_calls` in PG19 `pg_stat_statements`, backed by a new `[^rel19]` Release 19 entry and a column check on 19.0 vs 18.3 in `[^autoplan]`.
- **F7** → `data-model-and-sql.md:77, :106`. The alias note now says `existing` must be declared as an alias, otherwise use the table name (`purchase.version`), and that the example assumes a `version` column. `[^rerun]` adds the `ev.version` run.
- **F8** → `data-model-and-sql.md:30, :106`. `NOT NULL` applies when the reference is mandatory (`MATCH SIMPLE` default); an optional reference should use `MATCH FULL`. `[^rerun]` adds the MATCH FULL results.
- **F9** → `operations-and-migrations.md:34, :106`. The `transaction_timeout` row now says neither it nor `statement_timeout` cuts a commit waiting for a sync standby, linking to replication §1. `[^rerun]` adds the SyncRep timeout run and the domain-column rewrite run.
- **F10** → `replication-and-recovery.md:63`. RPO/RTO spelled out (*recovery point objective* / *recovery time objective*).
- **F11** → `research/postgresql/application-lab/verification.md:43`. NOTIFY was taken out of the "checked against the docs only" list. It now says NOTIFY was run in the 2026-12-01 review on 18.3/19.0, recorded in the References of `queues-and-events.md`. Nothing else in the file changed; the "TOAST/FDW" wording is kept, even though fdw commit was also run.

## Not applied
- None.

## Validator
`knowledge validate: 644 docs, 61 deep dives, 182 indexes — PASS (6 warning(s))`. None of the warnings are in pg-vn files. The one new warning, KB-16 on `[^src-pquery]` in `transactions-and-isolation-deep-dive.md`, belongs to another group. Footnotes in all 6 edited docs resolve (no undefined, unused or duplicate entries), and there are no `/tmp` paths.
