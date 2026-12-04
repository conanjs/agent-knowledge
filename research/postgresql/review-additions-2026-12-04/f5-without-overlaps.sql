-- F5 (pg-sql): PostgreSQL 18 PRIMARY KEY / UNIQUE (..., period WITHOUT OVERLAPS)
\set VERBOSITY verbose
SELECT version();

\echo '== F5.1 without btree_gist: text column in a WITHOUT OVERLAPS key'
CREATE TABLE booking_nogist (room text NOT NULL, period tstzrange NOT NULL,
  PRIMARY KEY (room, period WITHOUT OVERLAPS));

\echo '== F5.2 integer column without btree_gist'
CREATE TABLE booking_int_nogist (room int NOT NULL, period tstzrange NOT NULL,
  PRIMARY KEY (room, period WITHOUT OVERLAPS));

\echo '== F5.3 with btree_gist'
CREATE EXTENSION btree_gist;
CREATE TABLE booking (room text NOT NULL, period tstzrange NOT NULL,
  PRIMARY KEY (room, period WITHOUT OVERLAPS));
SELECT conname, contype, conperiod, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'booking'::regclass;
SELECT indexrelid::regclass AS index, am.amname, indisunique, indisexclusion, pg_get_indexdef(indexrelid)
  FROM pg_index i JOIN pg_class c ON c.oid = i.indexrelid JOIN pg_am am ON am.oid = c.relam
 WHERE indrelid = 'booking'::regclass;

\echo '== F5.4 back-to-back bookings, then an overlap, then the same range in another room'
INSERT INTO booking VALUES ('blue', '[2026-12-04 09:00+00,2026-12-04 10:00+00)');
INSERT INTO booking VALUES ('blue', '[2026-12-04 10:00+00,2026-12-04 11:00+00)');
INSERT INTO booking VALUES ('blue', '[2026-12-04 09:59+00,2026-12-04 10:01+00)');
INSERT INTO booking VALUES ('green', '[2026-12-04 09:59+00,2026-12-04 10:01+00)');

\echo '== F5.5 empty range'
INSERT INTO booking VALUES ('blue', 'empty');

\echo '== F5.6 UPDATE into an overlap'
UPDATE booking SET period = '[2026-12-04 09:30+00,2026-12-04 10:30+00)' WHERE room = 'green';
SELECT room, period FROM booking ORDER BY room, period;

\echo '== F5.7 the same overlap under a plain UNIQUE (room, period)'
CREATE TABLE booking_plain (room text NOT NULL, period tstzrange NOT NULL CHECK (NOT isempty(period)),
  UNIQUE (room, period));
INSERT INTO booking_plain VALUES ('blue', '[2026-12-04 09:00+00,2026-12-04 10:00+00)');
INSERT INTO booking_plain VALUES ('blue', '[2026-12-04 09:59+00,2026-12-04 10:01+00)');
INSERT INTO booking_plain VALUES ('blue', '[2026-12-04 09:00+00,2026-12-04 10:00+00)');
SELECT count(*) AS plain_rows FROM booking_plain;

\echo '== F5.8 UNIQUE (not PRIMARY KEY) WITHOUT OVERLAPS and a NULL room'
CREATE TABLE booking_u (room text, period tstzrange,
  UNIQUE (room, period WITHOUT OVERLAPS));
SELECT conname, contype, conperiod, pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'booking_u'::regclass;
INSERT INTO booking_u VALUES (NULL, '[2026-12-04 09:00+00,2026-12-04 10:00+00)');
INSERT INTO booking_u VALUES (NULL, '[2026-12-04 09:30+00,2026-12-04 10:30+00)');
INSERT INTO booking_u VALUES ('blue', NULL);
INSERT INTO booking_u VALUES ('blue', 'empty');
SELECT count(*) AS u_rows FROM booking_u;

\echo '== F5.9 the hand-written exclusion constraint for comparison'
CREATE TABLE booking_excl (room text NOT NULL, period tstzrange NOT NULL CHECK (NOT isempty(period)),
  EXCLUDE USING gist (room WITH =, period WITH &&));
INSERT INTO booking_excl VALUES ('blue', '[2026-12-04 09:00+00,2026-12-04 10:00+00)');
INSERT INTO booking_excl VALUES ('blue', '[2026-12-04 09:59+00,2026-12-04 10:01+00)');
INSERT INTO booking_excl VALUES ('blue', 'empty');
