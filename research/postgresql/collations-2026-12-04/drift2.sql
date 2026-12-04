-- runs in a new session after drift.sql
\set ON_ERROR_STOP 0
\echo --- D2 first use in a new session
SELECT count(*) FROM names WHERE n > 'name5';
SELECT count(*) FROM names_libc WHERE n > 'name5';
\echo --- D3 objects that depend on a collation whose version changed (query from the ALTER COLLATION page)
SELECT pg_describe_object(refclassid, refobjid, refobjsubid) AS "Collation",
       pg_describe_object(classid, objid, objsubid) AS "Object"
  FROM pg_depend d JOIN pg_collation c
       ON refclassid = 'pg_collation'::regclass AND refobjid = c.oid
  WHERE c.collversion <> pg_collation_actual_version(c.oid)
  ORDER BY 1, 2;
\echo --- D4 check the index with amcheck, rebuild it, then refresh the recorded version
CREATE EXTENSION IF NOT EXISTS amcheck;
SELECT bt_index_check('names_n', true);
REINDEX INDEX names_n;
ALTER COLLATION "en-US-x-icu" REFRESH VERSION;
ALTER COLLATION "en_US.utf8" REFRESH VERSION;
SELECT collname, collversion, pg_collation_actual_version(oid) FROM pg_collation WHERE collname IN ('en-US-x-icu','en_US.utf8');
\echo --- D5 refresh with nothing changed
ALTER COLLATION "en-US-x-icu" REFRESH VERSION;
\echo --- D6 database default collation
ALTER DATABASE postgres REFRESH COLLATION VERSION;
