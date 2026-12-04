-- T-130: simulate a recorded-version mismatch by editing the catalog in a throwaway container.
-- This changes only the recorded number, not the sort order: it shows the warning and the repair commands.
\set ON_ERROR_STOP 0
CREATE TABLE names (n text COLLATE "en-US-x-icu");
INSERT INTO names SELECT 'name' || g FROM generate_series(1, 1000) g;
CREATE INDEX names_n ON names (n);
CREATE TABLE names_libc (n text COLLATE "en_US.utf8");
INSERT INTO names_libc SELECT n FROM names;
CREATE INDEX names_libc_n ON names_libc (n);
\echo --- D1 fake an older recorded version for en-US-x-icu and en_US.utf8
UPDATE pg_collation SET collversion = '1.0' WHERE collname IN ('en-US-x-icu', 'en_US.utf8');
