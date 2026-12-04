-- T-200 Q1, file 2 of 2: reports its backend and whether file 1's session-level traces are visible.
BEGIN;
SELECT plan(1);
SELECT diag('file 02 pg_backend_pid=' || pg_backend_pid());
SELECT diag('file 02 backend_start=' || (SELECT backend_start FROM pg_stat_activity WHERE pid = pg_backend_pid()));
SELECT diag('file 02 app.marker=' || coalesce(current_setting('app.marker', true), '<unset>'));
SELECT diag('file 02 temp table q1_marker=' || coalesce(to_regclass('pg_temp.q1_marker')::text, '<absent>'));
SELECT ok(true, 'file 02 ran');
SELECT * FROM finish();
ROLLBACK;
