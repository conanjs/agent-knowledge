BEGIN;
SELECT plan(3);
SELECT has_trigger('accounts', 'accounts_touch');
SELECT trigger_is('accounts', 'accounts_touch', 'touch_updated_at');
INSERT INTO accounts (tenant, balance) VALUES ('t1', 5);
UPDATE accounts SET balance = 6 WHERE tenant = 't1';
SELECT ok((SELECT updated_at > 'epoch' FROM accounts WHERE tenant = 't1'), 'UPDATE sets updated_at');
SELECT * FROM finish();
ROLLBACK;
