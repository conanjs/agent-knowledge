-- T-200 Q2: DDL inside the pgTAP test transaction, then ROLLBACK.
BEGIN;
SELECT plan(4);
CREATE TABLE q2_widgets (id int PRIMARY KEY);
ALTER TABLE accounts ADD COLUMN q2_note text;
CREATE INDEX q2_accounts_tenant ON accounts (tenant);
DROP TABLE ledger;
SELECT has_table('q2_widgets');
SELECT has_column('accounts', 'q2_note');
SELECT has_index('accounts', 'q2_accounts_tenant');
SELECT hasnt_table('ledger');
SELECT * FROM finish();
ROLLBACK;
