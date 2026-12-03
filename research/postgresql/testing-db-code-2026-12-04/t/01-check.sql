BEGIN;
SELECT plan(4);
SELECT has_table('accounts');
SELECT col_has_check('accounts', 'balance');
SELECT lives_ok($$INSERT INTO accounts (tenant, balance) VALUES ('t1', 0)$$, 'zero balance is allowed');
SELECT throws_ok($$INSERT INTO accounts (tenant, balance) VALUES ('t1', -1)$$, '23514', NULL, 'negative balance is rejected');
SELECT * FROM finish();
ROLLBACK;
