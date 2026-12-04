-- F11 (pg-ops): UPDATE/DELETE on a published table without a replica identity, and the fixes
\set VERBOSITY verbose
SELECT version();
SHOW wal_level;
CREATE TABLE noid (a int, b text);
CREATE TABLE pk_t (id int PRIMARY KEY, b text);
CREATE TABLE ins_only (a int, b text);
CREATE TABLE unpublished (a int, b text);
INSERT INTO noid VALUES (1, 'x'), (2, 'y');
INSERT INTO pk_t VALUES (1, 'x'), (2, 'y');
INSERT INTO ins_only VALUES (1, 'x');
INSERT INTO unpublished VALUES (1, 'x');
CREATE PUBLICATION p_all FOR TABLE noid, pk_t;
CREATE PUBLICATION p_ins FOR TABLE ins_only WITH (publish = 'insert');
SELECT relname, relreplident FROM pg_class WHERE relname IN ('noid', 'pk_t', 'ins_only', 'unpublished') ORDER BY relname;

\echo '== F11.1 no primary key, default replica identity, publication publishes everything'
INSERT INTO noid VALUES (3, 'z');
UPDATE noid SET b = 'x2' WHERE a = 1;
DELETE FROM noid WHERE a = 2;

\echo '== F11.2 the same statements on a table with a primary key'
UPDATE pk_t SET b = 'x2' WHERE id = 1;
DELETE FROM pk_t WHERE id = 2;

\echo '== F11.3 no primary key, but the publication publishes inserts only'
UPDATE ins_only SET b = 'x2' WHERE a = 1;
DELETE FROM ins_only WHERE a = 1;

\echo '== F11.4 no primary key, in no publication'
UPDATE unpublished SET b = 'x2' WHERE a = 1;

\echo '== F11.5 REPLICA IDENTITY FULL'
ALTER TABLE noid REPLICA IDENTITY FULL;
SELECT relname, relreplident FROM pg_class WHERE relname = 'noid';
UPDATE noid SET b = 'x2' WHERE a = 1;
DELETE FROM noid WHERE a = 2;

\echo '== F11.6 REPLICA IDENTITY USING INDEX needs a unique index on NOT NULL columns'
CREATE TABLE ui (a int, b text);
CREATE UNIQUE INDEX ui_a ON ui (a);
ALTER TABLE ui REPLICA IDENTITY USING INDEX ui_a;
ALTER TABLE ui ALTER COLUMN a SET NOT NULL;
ALTER TABLE ui REPLICA IDENTITY USING INDEX ui_a;
ALTER PUBLICATION p_all ADD TABLE ui;
INSERT INTO ui VALUES (1, 'x');
UPDATE ui SET b = 'x2' WHERE a = 1;

\echo '== F11.7 REPLICA IDENTITY NOTHING'
ALTER TABLE pk_t REPLICA IDENTITY NOTHING;
UPDATE pk_t SET b = 'x3' WHERE id = 1;
