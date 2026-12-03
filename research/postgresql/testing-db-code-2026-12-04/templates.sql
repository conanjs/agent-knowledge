-- T-133: template cloning. Run as postgres on database postgres.
\set ON_ERROR_STOP 0
\echo === T1 build a template database with schema and fixture rows
DROP DATABASE IF EXISTS app_template;
CREATE DATABASE app_template;
\c app_template
\i /lab/schema.sql
INSERT INTO accounts (tenant, balance) VALUES ('t1', 100), ('t2', 200);
\c postgres
ALTER DATABASE app_template WITH IS_TEMPLATE true;
\echo === T2 clone it per test run
CREATE DATABASE test_run_1 TEMPLATE app_template;
CREATE DATABASE test_run_2 TEMPLATE app_template STRATEGY = FILE_COPY;
\c test_run_1
SELECT count(*) AS cloned_rows, (SELECT count(*) FROM pg_policies WHERE tablename = 'accounts') AS policies,
       (SELECT extversion FROM pg_extension WHERE extname = 'pgtap') AS pgtap FROM accounts;
\c postgres
SELECT datname, datistemplate FROM pg_database WHERE datname LIKE 'app_template' OR datname LIKE 'test_run_%' ORDER BY 1;
