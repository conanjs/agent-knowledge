-- T-200 Q1, file 1 of 2: leaves two session-level traces outside its transaction, then reports its backend.
SET app.marker = 'set-by-file-01';
CREATE TEMP TABLE q1_marker (x int);
BEGIN;
SELECT plan(1);
SELECT diag('file 01 pg_backend_pid=' || pg_backend_pid());
SELECT diag('file 01 backend_start=' || (SELECT backend_start FROM pg_stat_activity WHERE pid = pg_backend_pid()));
SELECT diag('file 01 app.marker=' || coalesce(current_setting('app.marker', true), '<unset>'));
SELECT diag('file 01 temp table q1_marker=' || coalesce(to_regclass('pg_temp.q1_marker')::text, '<absent>'));
SELECT ok(true, 'file 01 ran');
SELECT * FROM finish();
ROLLBACK;
