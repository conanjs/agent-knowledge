-- T-133: what a per-test rollback hides, and template-database cloning.
\set ON_ERROR_STOP 0
\echo === F1 a rolled-back test leaves no rows, but the identity sequence moved
SELECT count(*) AS rows_before, (SELECT last_value FROM accounts_id_seq) AS seq_before FROM accounts;
BEGIN;
INSERT INTO accounts (tenant, balance) VALUES ('t1', 1), ('t1', 2);
ROLLBACK;
SELECT count(*) AS rows_after, (SELECT last_value FROM accounts_id_seq) AS seq_after FROM accounts;
\echo === F2 a deferred foreign key is checked only at COMMIT: a test that rolls back never sees the violation
BEGIN;
INSERT INTO ledger (account_id) VALUES (999999);
SELECT 'insert accepted inside the transaction' AS note;
ROLLBACK;
\echo --- F2b the same with SET CONSTRAINTS ALL IMMEDIATE inside the test
BEGIN;
SET CONSTRAINTS ALL IMMEDIATE;
INSERT INTO ledger (account_id) VALUES (999999);
ROLLBACK;
\echo --- F2c the same, committed
INSERT INTO ledger (account_id) VALUES (999999);
\echo === F3 work committed on a second connection escapes the test transaction
SELECT count(*) AS rows_before FROM accounts;
BEGIN;
INSERT INTO accounts (tenant, balance) VALUES ('in-test-tx', 1);
\! psql -U postgres -d testdb -XAtc "INSERT INTO accounts (tenant, balance) VALUES ('second-connection', 1)"
ROLLBACK;
SELECT tenant FROM accounts ORDER BY id;
