-- T-130 lab: collations on PostgreSQL 18. psql -X -f collations.sql (errors are expected and shown).
\set ON_ERROR_STOP 0
\pset null '(null)'
SELECT version();
SELECT datname, datlocprovider, datcollate, datctype, datlocale, datcollversion
FROM pg_database WHERE datname = current_database();
SHOW server_encoding;

\echo === O1 sort order of the same words under five collations
CREATE TEMP TABLE w (s text);
INSERT INTO w VALUES ('a'),('B'),('b'),('A'),('é'),('e'),('f'),('Z'),('ä'),('ß'),('-a'),('a-'),('10'),('9'),('Ö'),('o');
SELECT string_agg(s, ' ' ORDER BY s COLLATE "C")              AS "C",
       string_agg(s, ' ' ORDER BY s COLLATE pg_c_utf8)        AS pg_c_utf8,
       string_agg(s, ' ' ORDER BY s COLLATE pg_unicode_fast)  AS pg_unicode_fast,
       string_agg(s, ' ' ORDER BY s COLLATE "en_US.utf8")     AS "en_US.utf8 (libc)",
       string_agg(s, ' ' ORDER BY s COLLATE "en-US-x-icu")    AS "en-US-x-icu"
FROM w \gx

\echo === O2 case mapping: upper, lower, casefold under the builtin and ICU collations
SELECT 'pg_c_utf8' AS coll, upper('straße' COLLATE pg_c_utf8) AS upper_strasse, lower('İ' COLLATE pg_c_utf8) AS lower_dotted_i, casefold('Straße' COLLATE pg_c_utf8) AS casefold;
SELECT 'pg_unicode_fast' AS coll, upper('straße' COLLATE pg_unicode_fast) AS upper_strasse, lower('İ' COLLATE pg_unicode_fast) AS lower_dotted_i, casefold('Straße' COLLATE pg_unicode_fast) AS casefold;
SELECT 'en-US-x-icu' AS coll, upper('straße' COLLATE "en-US-x-icu") AS upper_strasse, lower('İ' COLLATE "en-US-x-icu") AS lower_dotted_i, casefold('Straße' COLLATE "en-US-x-icu") AS casefold;
SELECT 'C' AS coll, upper('straße' COLLATE "C") AS upper_strasse, lower('İ' COLLATE "C") AS lower_dotted_i, casefold('Straße' COLLATE "C") AS casefold;

\echo === N1 a case-insensitive nondeterministic collation (ICU, level 2)
CREATE COLLATION ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false);
CREATE COLLATION ci_ai (provider = icu, locale = 'und-u-ks-level1', deterministic = false);
SELECT 'abc' = 'ABC' COLLATE ci AS eq_case, 'é' = 'e' COLLATE ci AS eq_accent_level2,
       'é' = 'E' COLLATE ci_ai AS eq_accent_level1, 'abc' = 'ABC' COLLATE "C" AS eq_c;
\echo === N2 LIKE, ILIKE, regular expressions, SIMILAR TO
SELECT 'AbC' LIKE 'abc' COLLATE ci AS like_eq, 'ABCdef' LIKE 'abc%' COLLATE ci AS like_prefix,
       'xAbCx' LIKE '%B__' COLLATE ci AS like_wild, 'xAbCx' LIKE '%B_' COLLATE ci AS like_wild_one_char;
SELECT 'AbC' ILIKE 'abc' COLLATE ci AS ilike;
SELECT 'AbC' ~ 'abc' COLLATE ci AS regex;
SELECT 'AbC' SIMILAR TO 'abc' COLLATE ci AS similar;
\echo === N3 UNIQUE, DISTINCT, GROUP BY under ci
CREATE TABLE users_ci (email text COLLATE ci UNIQUE);
INSERT INTO users_ci VALUES ('Alice@Example.com');
INSERT INTO users_ci VALUES ('alice@example.COM');
SELECT count(*) AS rows_kept FROM users_ci;
SELECT DISTINCT s COLLATE ci AS distinct_ci FROM (VALUES ('Bob'),('BOB'),('bob')) v(s);
SELECT s COLLATE ci AS grp, count(*) FROM (VALUES ('Bob'),('BOB'),('bob'),('Ann')) v(s) GROUP BY 1 ORDER BY 1;
\echo === N4 B-tree deduplication: the same 200000 values (4 distinct) indexed under "C" and under ci
CREATE TABLE dup (v_c text COLLATE "C", v_ci text COLLATE ci);
INSERT INTO dup SELECT x, x FROM (SELECT (ARRAY['red','green','blue','black'])[1 + g % 4] AS x FROM generate_series(1, 200000) g) s;
CREATE INDEX dup_c ON dup (v_c);
CREATE INDEX dup_ci ON dup (v_ci);
SELECT relname, pg_relation_size(oid) AS bytes, pg_size_pretty(pg_relation_size(oid)) AS size
FROM pg_class WHERE relname IN ('dup_c','dup_ci') ORDER BY 1;
CREATE EXTENSION IF NOT EXISTS pageinspect;
SELECT 'dup_c' AS idx, allequalimage FROM bt_metap('dup_c') UNION ALL SELECT 'dup_ci', allequalimage FROM bt_metap('dup_ci');
\echo === N5 an index on a ci column for equality and for LIKE (sequential scans disabled)
SET enable_seqscan = off;
EXPLAIN (COSTS OFF) SELECT * FROM users_ci WHERE email = 'ALICE@example.com';
EXPLAIN (COSTS OFF) SELECT * FROM users_ci WHERE email LIKE 'alice%';
RESET enable_seqscan;
\echo === N6 nondeterministic collation with the builtin or libc provider
CREATE COLLATION bad1 (provider = builtin, locale = 'C.UTF-8', deterministic = false);
CREATE COLLATION bad2 (provider = libc, locale = 'en_US.utf8', deterministic = false);

\echo === V1 recorded versus actual collation versions
SELECT collname, collprovider, collversion, pg_collation_actual_version(oid) AS actual
FROM pg_collation WHERE collname IN ('C','POSIX','ucs_basic','pg_c_utf8','pg_unicode_fast','en_US.utf8','en-US-x-icu','und-x-icu','ci') ORDER BY collname;
SELECT datname, datcollversion, pg_database_collation_actual_version(oid) AS actual FROM pg_database WHERE datname = current_database();
