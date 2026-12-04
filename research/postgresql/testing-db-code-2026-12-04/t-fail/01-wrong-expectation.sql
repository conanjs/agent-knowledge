-- A deliberately wrong test, to show what a failure looks like.
BEGIN;
SELECT plan(2);
SELECT lives_ok($$INSERT INTO accounts (tenant, balance) VALUES ('t1', -5)$$, 'expects a negative balance to be accepted (wrong)');
SELECT is((SELECT count(*) FROM accounts), 1::bigint, 'expects one row');
SELECT * FROM finish();
ROLLBACK;
