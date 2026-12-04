-- F12 (pg-tx), session A: transaction_timeout = 1s for the whole server; prepare a transaction, then idle past the limit
\set VERBOSITY verbose
SELECT version();
SHOW transaction_timeout;
SHOW max_prepared_transactions;
CREATE TABLE acct (id int PRIMARY KEY, bal int);
INSERT INTO acct VALUES (1, 100);

\echo '== F12.1 prepare a transaction that holds a row lock'
BEGIN;
UPDATE acct SET bal = bal + 1 WHERE id = 1;
PREPARE TRANSACTION 'tx1';
SELECT gid, owner, database FROM pg_prepared_xacts;
\echo '== F12.2 sleep 3 s in the shell (three times the limit), then look again from this session'
\! sleep 3
SELECT gid, now() - prepared > interval '1 second' AS prepared_longer_ago_than_limit FROM pg_prepared_xacts;

\echo '== F12.3 control: an ordinary open transaction (no lock on acct) idle past the same limit'
BEGIN;
SELECT count(*) FROM pg_class;
\! sleep 3
SELECT 'control transaction still alive';
