---
schema: knowledge-doc/v1
type: how-to
topic: postgresql
status: verified
applies-to: ["PostgreSQL 18.7 (postgres:18 image), pgTAP 1.3.4, pg_prove 3.37, measured 2026-12-04", "pgTAP documentation and PostgreSQL 18 section 22.3 (read 2026-12-04)", "Testcontainers: not covered by the steps (not run)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [postgresql/testing-database-code-deep-dive.md]
tags: [postgresql, testing, pgtap, pg_prove, fixtures, rollback, template-database, row-level-security, triggers]
ranked-sources: true
---

# Test constraints, RLS policies and triggers with pgTAP and pg_prove

## Summary
**TL;DR:** Install pgTAP in a test database, write one SQL file per area that runs `plan`, assertions and `finish()` inside `BEGIN … ROLLBACK`, and run the folder with `pg_prove`, whose exit code fails the build ✅[^pgtap] ✅[^lab]. Test row-level security (RLS) as the role the policy targets, force deferred constraints with `SET CONSTRAINTS ALL IMMEDIATE`, and do not assert generated ids: a rolled-back test still advances sequences ✅[^lab]. For tests that must commit, clone a template database per run, with nothing else connected to the template ✅[^tmpl] ✅[^lab].
**Use this when:** you add automated tests for SQL constraints, RLS policies, triggers or migrations against a real PostgreSQL.
**Not this doc:** what each isolation method hides, failure output in full, and Testcontainers → `postgresql/testing-database-code-deep-dive.md`; RLS design → `postgresql/operations-and-migrations.md`.

## Goal & prerequisites
**End state:** `pg_prove` runs every file in `t/` against a test database and exits 0 when all pass, 1 when any fails (the lab's failing run had 2 of 2 tests failing) ✅[^lab].

**Needs:** PostgreSQL 18 (measured on 18.7) and superuser access to a test database ✅[^pgtap]; the pgTAP extension and `pg_prove`. On Debian-based images with the PostgreSQL apt repository, the packages are `postgresql-18-pgtap` (1.3.4) and `libtap-parser-sourcehandler-pgtap-perl` (`pg_prove` 3.37) ✅[^lab]. Spelled-out terms: RLS = row-level security; TAP = Test Anything Protocol; SQLSTATE = the five-character error code PostgreSQL reports.

## Steps
1. **Install the tools** (inside the database container or host):
   ```bash
   apt-get install -y --no-install-recommends postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl
   ```
   In the lab this downloaded 98.6 kB ✅[^lab].
2. **Create the test database, the extension and the schema under test:**
   ```bash
   psql -U postgres -c 'CREATE DATABASE testdb'
   psql -U postgres -d testdb -c 'CREATE EXTENSION pgtap' -f schema.sql
   ```
   pgTAP is added per database with `CREATE EXTENSION` by a superuser ✅[^pgtap].
3. **Write a constraint test** (`t/01-check.sql`):
   ```sql
   BEGIN;
   SELECT plan(4);
   SELECT has_table('accounts');
   SELECT col_has_check('accounts', 'balance');
   SELECT lives_ok($$INSERT INTO accounts (tenant, balance) VALUES ('t1', 0)$$, 'zero balance is allowed');
   SELECT throws_ok($$INSERT INTO accounts (tenant, balance) VALUES ('t1', -1)$$, '23514', NULL, 'negative balance is rejected');
   SELECT * FROM finish();
   ROLLBACK;
   ```
   `throws_ok` takes the SQLSTATE as its second argument ✅[^pgtap]; `23514` is the code the CHECK violation raised ✅[^lab].
4. **Write an RLS test as the policy's role** (`t/02-rls.sql`):
   ```sql
   BEGIN;
   SELECT plan(5);
   SELECT policies_are('accounts', ARRAY['tenant_isolation']);
   SELECT policy_roles_are('accounts', 'tenant_isolation', ARRAY['app_user']);
   SELECT policy_cmd_is('accounts', 'tenant_isolation', 'all');
   INSERT INTO accounts (tenant, balance) VALUES ('t1', 10), ('t1', 20), ('t2', 30);
   SET LOCAL ROLE app_user;
   SET LOCAL app.tenant = 't1';
   SELECT results_eq('SELECT sum(balance) FROM accounts', ARRAY[30::numeric], 'tenant t1 sees only its rows');
   SET LOCAL app.tenant = 't3';
   SELECT is((SELECT count(*) FROM accounts), 0::bigint, 'an unknown tenant sees nothing');
   SELECT * FROM finish();
   ROLLBACK;
   ```
   The policy assertions check the policy list, its roles and its command ✅[^pgtap]; all five passed ✅[^lab].
5. **Write a trigger test** (`t/03-trigger.sql`): `has_trigger`, `trigger_is('accounts', 'accounts_touch', 'touch_updated_at')`, then an `UPDATE` and an `ok()` on the column the trigger sets ✅[^pgtap] ✅[^lab].
6. **Force deferred constraints inside tests** that touch tables with `DEFERRABLE INITIALLY DEFERRED` keys:
   ```sql
   BEGIN;
   SET CONSTRAINTS ALL IMMEDIATE;
   ```
   Without it, a foreign key violation was accepted and never reported because the test rolled back ✅[^lab].
7. **Run the suite:**
   ```bash
   pg_prove -U postgres -d testdb -v t/*.sql
   ```
   `pg_prove` runs a batch of test scripts ✅[^pgtap]; it exited 0 on the passing run and 1 on the failing run ✅[^lab], so use that exit code as the CI (continuous integration) result. Each file runs in its own `psql` session: a `SET` or temporary table left by one file was gone in the next ✅[^rerun]. DDL that a test runs inside its `BEGIN … ROLLBACK` (`CREATE TABLE`, `ALTER TABLE … ADD COLUMN`, `CREATE INDEX`, `DROP TABLE`) was rolled back with it ✅[^rerun].
8. **For tests that must commit, clone a template per run:**
   ```sql
   CREATE DATABASE app_template;            -- load schema.sql and fixture rows into it
   ALTER DATABASE app_template WITH IS_TEMPLATE true;
   CREATE DATABASE test_run_1 TEMPLATE app_template;
   -- run the tests against test_run_1, then
   DROP DATABASE test_run_1;
   ```
   Any database can be a template, and `datistemplate` lets roles with `CREATEDB` clone it ✅[^tmpl]; the clone held the schema, the policy, pgTAP and the 2 fixture rows ✅[^lab]. Disconnect every other session from the template first ✅[^tmpl].

## Verify
| Check | Command | Expected |
|---|---|---|
| Suite passes | `pg_prove -U postgres -d testdb t/*.sql; echo $?` | `All tests successful.`, `Result: PASS`, `0` ✅[^lab] |
| A broken expectation fails the run | add a wrong test, run again | `Failed …`, `Result: FAIL`, `1` ✅[^lab] |
| No rows left behind | `SELECT count(*) FROM accounts;` | `0` ✅[^lab] |
| The clone is complete | in `test_run_1`: `SELECT count(*) FROM accounts;` | the fixture row count (`2` in the lab) ✅[^lab] |

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| `died: 23514: new row … violates check constraint` in a `lives_ok` | The statement under test raised an error ✅[^lab] | Use `throws_ok` with the SQLSTATE if the error is expected ✅[^pgtap] |
| An RLS test sees every row | The test never switched to the role the policy names (`TO app_user` in the lab's schema) ✅[^lab] | `SET LOCAL ROLE` to that role inside the test, as step 4 does ✅[^lab] |
| Tests pass locally, fail in another order | They assert generated ids; rolled-back inserts still advance sequences ✅[^lab] | Assert on business keys, not ids |
| A foreign key bug never shows in tests | The constraint is deferred and the test rolls back ✅[^lab] | `SET CONSTRAINTS ALL IMMEDIATE` (step 6) ✅[^lab] |
| Rows remain after a rolled-back test | They were committed through another connection ✅[^lab] | Run that code against a cloned database instead (step 8) |
| `source database "app_template" is being accessed by other users` | Another session is connected to the template ✅[^tmpl] ✅[^lab] | Close it, then retry ✅[^lab] |

## Rollback
- Drop what the setup created: `DROP DATABASE testdb;`, `DROP DATABASE app_template;` after `ALTER DATABASE app_template WITH IS_TEMPLATE false;`, and the clones; remove the packages with `apt-get remove postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl`.

## Takeaways
- Keep database tests in SQL files run by `pg_prove`, one area per file, each inside `BEGIN … ROLLBACK`. [rule-candidate]
- Test RLS as the role the policy targets, never as a superuser. [rule-candidate]
- Pass the expected SQLSTATE to `throws_ok`.
- Make deferred constraints immediate in tests, and never assert generated ids.
- Use a template clone per run for code that commits or opens its own connections.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/postgresql/testing-db-code-2026-12-04/` ([README](../../research/postgresql/testing-db-code-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7), pgTAP 1.3.4, `pg_prove` 3.37; `schema.sql`, `t/`, `t-fail/`, `fixtures.sql`, `templates.sql`; outputs `out-install.txt`, `out-prove.txt`, `out-fixtures.txt`, `out-templates.txt`. [^lab]
- `research/postgresql/testing-db-code-2026-12-04/t200-rerun/` ([README](../../research/postgresql/testing-db-code-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, cases Q1–Q2, same image and versions: `out/q1.txt` (two files, PIDs 211 and 213, file 2 sees neither the `SET` nor the temp table of file 1, lines 4–15), `out/q2.txt` (DDL checks pass inside the test, lines 6–9; gone after the `ROLLBACK`, lines 16, 39). [^rerun]
- `postgresql/testing-database-code-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [pgTAP documentation](https://pgtap.org/documentation.html) — pgTAP project, living. Rank 1. Backs: Summary, Goal & prerequisites, Steps 2–5, 7, Troubleshooting. [^pgtap]
- [PostgreSQL 18: 22.3 Template Databases](https://www.postgresql.org/docs/18/manage-ag-templatedbs.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, Step 8, Troubleshooting. [^tmpl]

## Related
- `postgresql/testing-database-code-deep-dive.md` — what each isolation method hides, failure output and Testcontainers.
- `postgresql/operations-and-migrations.md` — row-level security and migrations.
