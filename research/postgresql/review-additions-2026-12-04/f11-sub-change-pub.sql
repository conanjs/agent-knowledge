-- F11 end to end, publisher: change rows after the initial copy
\set VERBOSITY verbose
UPDATE full_t SET b = 'x2' WHERE a = 1;
DELETE FROM full_t WHERE a = 2;
UPDATE pk_pub_only SET b = 'x2' WHERE id = 1;
SELECT 'pub full_t' AS t, * FROM full_t ORDER BY a;
