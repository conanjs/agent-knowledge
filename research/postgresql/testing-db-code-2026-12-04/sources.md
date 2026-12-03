# Sources for T-133 (retrieved 2026-12-04)

Quotes are short excerpts.

1. **pgTAP documentation** — https://pgtap.org/documentation.html
   - Install with `CREATE EXTENSION` as a superuser; test scripts "start a transaction … and then rollback the transaction at the end of the script".
   - `plan()`, `finish()`, `no_plan()`; `pg_prove` runs "a batch of tests scripts or all of your xUnit test functions at once".
   - `runtests()`: each test function "will run within its own transaction, and rolled back"; `startup`, `setup`, `teardown`, `shutdown` name prefixes.
   - `ok()`, `is()` (preferred over `ok()`), `throws_ok()` (second argument a five-character error code), `lives_ok()`, `results_eq()` (row-by-row comparison).
   - `has_table()`, `col_has_check()`, `has_trigger()`, `trigger_is()`, `policies_are()`, `policy_roles_are()`, `policy_cmd_is()`.
2. **PostgreSQL 18, 22.3 Template Databases** — https://www.postgresql.org/docs/18/manage-ag-templatedbs.html
   - Copies `template1` by default; any database can be the template; `datistemplate` lets any user with `CREATEDB` clone it; "no other sessions can be connected to the source database while it is being copied"; `CREATE DATABASE` fails if another connection exists when it starts.
3. **Testcontainers for Node.js, PostgreSQL module** — https://node.testcontainers.org/modules/postgresql/
   - `npm install @testcontainers/postgresql --save-dev`; `await new PostgreSqlContainer(IMAGE).start()`; `getConnectionUri()`.
   - `snapshot()` and `restoreSnapshot()`; snapshot logic "requires dropping the connected database and using the system database"; never use the `postgres` database name with snapshots.
