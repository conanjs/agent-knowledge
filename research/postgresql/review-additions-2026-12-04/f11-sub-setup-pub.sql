-- F11 end to end, publisher database "pub": FULL identity without a key; a key on the publisher only
\set VERBOSITY verbose
SHOW wal_level;
CREATE TABLE full_t (a int, b text);
ALTER TABLE full_t REPLICA IDENTITY FULL;
CREATE TABLE pk_pub_only (id int PRIMARY KEY, b text);
INSERT INTO full_t VALUES (1, 'x'), (2, 'y'), (3, 'z');
INSERT INTO pk_pub_only VALUES (1, 'x'), (2, 'y');
CREATE PUBLICATION p_e2e FOR TABLE full_t, pk_pub_only;
-- the subscription lives in the same cluster, so create its slot first (CREATE SUBSCRIPTION manual)
SELECT slot_name FROM pg_create_logical_replication_slot('s_e2e', 'pgoutput');
