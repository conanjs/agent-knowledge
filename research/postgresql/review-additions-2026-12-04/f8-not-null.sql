-- F8 (pg-ops): PostgreSQL 18 NOT NULL ... NOT VALID, VALIDATE CONSTRAINT, and SET NOT NULL with a validated CHECK
\set VERBOSITY verbose
SELECT version();
CREATE TABLE m2 (id int PRIMARY KEY, v int);
INSERT INTO m2 SELECT g, g FROM generate_series(1, 1000) g;
UPDATE m2 SET v = NULL WHERE id = 7;

\echo '== F8.1 ADD CONSTRAINT ... NOT NULL ... NOT VALID: lock held, catalog state'
BEGIN;
ALTER TABLE m2 ADD CONSTRAINT m2_v_nn NOT NULL v NOT VALID;
SELECT mode FROM pg_locks WHERE relation = 'm2'::regclass AND pid = pg_backend_pid() ORDER BY mode;
COMMIT;
SELECT conname, contype, convalidated, pg_get_constraintdef(oid) FROM pg_constraint WHERE conname = 'm2_v_nn';
SELECT attname, attnotnull FROM pg_attribute WHERE attrelid = 'm2'::regclass AND attname = 'v';

\echo '== F8.2 a new NULL is rejected while the constraint is NOT VALID'
INSERT INTO m2 VALUES (2001, NULL);

\echo '== F8.3 VALIDATE with the old NULL still there'
ALTER TABLE m2 VALIDATE CONSTRAINT m2_v_nn;

\echo '== F8.4 repair, then VALIDATE: lock held, catalog state'
UPDATE m2 SET v = 0 WHERE v IS NULL;
BEGIN;
ALTER TABLE m2 VALIDATE CONSTRAINT m2_v_nn;
SELECT mode FROM pg_locks WHERE relation = 'm2'::regclass AND pid = pg_backend_pid() ORDER BY mode;
COMMIT;
SELECT conname, contype, convalidated FROM pg_constraint WHERE conname = 'm2_v_nn';
SELECT attname, attnotnull FROM pg_attribute WHERE attrelid = 'm2'::regclass AND attname = 'v';

\echo '== F8.5 SET NOT NULL on a column that has a NOT VALID not-null constraint'
CREATE TABLE m3 (id int PRIMARY KEY, v int);
INSERT INTO m3 SELECT g, g FROM generate_series(1, 1000) g;
ALTER TABLE m3 ADD CONSTRAINT m3_v_nn NOT NULL v NOT VALID;
SET client_min_messages = debug1;
BEGIN;
ALTER TABLE m3 ALTER COLUMN v SET NOT NULL;
SELECT mode FROM pg_locks WHERE relation = 'm3'::regclass AND pid = pg_backend_pid() ORDER BY mode;
COMMIT;
RESET client_min_messages;
SELECT conname, contype, convalidated FROM pg_constraint WHERE conrelid = 'm3'::regclass AND contype = 'n';

\echo '== F8.6 SET NOT NULL with no CHECK: DEBUG1 messages'
CREATE TABLE m_scan (id int PRIMARY KEY, qty int);
INSERT INTO m_scan SELECT g, g FROM generate_series(1, 1000) g;
SET client_min_messages = debug1;
BEGIN;
ALTER TABLE m_scan ALTER COLUMN qty SET NOT NULL;
SELECT mode FROM pg_locks WHERE relation = 'm_scan'::regclass AND pid = pg_backend_pid() ORDER BY mode;
COMMIT;
RESET client_min_messages;

\echo '== F8.7 SET NOT NULL after a validated CHECK (qty IS NOT NULL): DEBUG1 messages'
CREATE TABLE m (id int PRIMARY KEY, qty int);
INSERT INTO m SELECT g, g FROM generate_series(1, 1000) g;
ALTER TABLE m ADD CONSTRAINT m_qty_nn CHECK (qty IS NOT NULL) NOT VALID;
ALTER TABLE m VALIDATE CONSTRAINT m_qty_nn;
SET client_min_messages = debug1;
BEGIN;
ALTER TABLE m ALTER COLUMN qty SET NOT NULL;
SELECT mode FROM pg_locks WHERE relation = 'm'::regclass AND pid = pg_backend_pid() ORDER BY mode;
COMMIT;
RESET client_min_messages;

\echo '== F8.8 SET NOT NULL with the CHECK still NOT VALID: DEBUG1 messages'
CREATE TABLE m_nv (id int PRIMARY KEY, qty int);
INSERT INTO m_nv SELECT g, g FROM generate_series(1, 1000) g;
ALTER TABLE m_nv ADD CONSTRAINT m_nv_qty_nn CHECK (qty IS NOT NULL) NOT VALID;
SET client_min_messages = debug1;
ALTER TABLE m_nv ALTER COLUMN qty SET NOT NULL;
RESET client_min_messages;
