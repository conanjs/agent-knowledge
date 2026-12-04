-- F12 (pg-tx), session B (a new session, same server-wide transaction_timeout = 1s)
\set VERBOSITY verbose
SHOW transaction_timeout;
\echo '== F12.4 the prepared transaction is still there and still holds its lock'
SELECT gid, now() - prepared > interval '3 seconds' AS prepared_longer_ago_than_3s FROM pg_prepared_xacts;
SELECT l.locktype, l.mode, l.granted, l.pid, l.virtualtransaction
  FROM pg_locks l WHERE l.relation = 'acct'::regclass OR l.locktype = 'transactionid' ORDER BY 1, 2;
SET lock_timeout = '500ms';
UPDATE acct SET bal = bal + 10 WHERE id = 1;
\echo '== F12.5 only COMMIT PREPARED / ROLLBACK PREPARED ends it'
COMMIT PREPARED 'tx1';
UPDATE acct SET bal = bal + 10 WHERE id = 1;
SELECT * FROM acct;
SELECT count(*) AS prepared_left FROM pg_prepared_xacts;
