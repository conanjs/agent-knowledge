---
schema: deep-dive/v1
topic: postgresql
status: draft
applies-to: ["PostgreSQL 18.7 (postgres:18 image), pgTAP 1.3.4, pg_prove 3.37, measured 2026-12-04", "pgTAP documentation, PostgreSQL 18 section 22.3, Testcontainers for Node.js PostgreSQL module (read 2026-12-04)", "Testcontainers: documentation only, not run"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: postgresql/testing-database-code.md, on: 2026-12-04 }
tags: [postgresql, testing, pgtap, pg_prove, testcontainers, fixtures, rollback, template-database, row-level-security, triggers]
ranked-sources: true
---

# Testing PostgreSQL database code: pgTAP, rollback fixtures and template databases

## Summary
**TL;DR:** Constraints, row-level security (RLS) policies and triggers are code that runs inside the server, so they are tested against a real PostgreSQL: pgTAP writes the tests as SQL that prints TAP (Test Anything Protocol) lines, and `pg_prove` runs the files and turns them into a pass or fail exit code ✅[^pgtap] ✅[^lab]. Wrapping each test in `BEGIN … ROLLBACK` keeps the database clean, but on 18.7 it hid three things: identity sequences still advanced, a deferred foreign key was never checked, and a row committed on a second connection survived ✅[^lab]. Cloning a prepared template database gives each run a fresh copy with schema and fixtures, but only while nothing else is connected to the template ✅[^tmpl] ✅[^lab].
**Use this when:** you need automated tests for SQL constraints, RLS policies, triggers or migrations, or you are choosing between per-test rollback, template cloning and disposable containers (Testcontainers) for test isolation.
**Depth:** pgTAP's structure and the assertions used for constraints, policies and triggers; `pg_prove` output for passing and failing tests; what a rollback fixture does not undo; template cloning and its connection rule; Testcontainers from its documentation (not run). No timing.

## 1. Mental model

**Analogy:** a crash-test track. pgTAP is the set of sensors you bolt to the car (each assertion prints `ok` or `not ok`); `pg_prove` is the track official who reads all sensors and gives one verdict. A rollback fixture is driving every test on the same track and then rewinding the film: the track looks untouched, but the fuel gauge (sequences) still shows what was burned, and anything another driver did on the same track during your run (a second connection) is not rewound. A template database is a factory-fresh spare track you copy before each run; you cannot copy it while someone is still standing on it.

| Term | Plain meaning | Example |
|---|---|---|
| TAP (Test Anything Protocol) | Plain-text test output: a plan line, then `ok` / `not ok` per test | `1..4`, `ok 1 - Table accounts should exist` ✅[^lab] |
| Plan | The number of tests a script promises to run ✅[^pgtap] | `SELECT plan(4);` |
| Rollback fixture | Run each test in a transaction and roll it back ✅[^pgtap] | `BEGIN; … ROLLBACK;` |
| Template database | A database that `CREATE DATABASE … TEMPLATE` copies ✅[^tmpl] | `CREATE DATABASE test_run_1 TEMPLATE app_template` |
| Testcontainers | A library that starts a throwaway database container from test code ✅[^tc] | `new PostgreSqlContainer(IMAGE).start()` |

**Artifact** (lab ✅[^lab]):
```text
$ pg_prove -U postgres -d testdb -v t/*.sql
t/01-check.sql ....
1..4
ok 1 - Table accounts should exist
ok 2 - Column accounts(balance) should have a check constraint
ok 3 - zero balance is allowed
ok 4 - negative balance is rejected
ok
...
All tests successful.
Files=3, Tests=12, ...
Result: PASS
```

## 2. Concept architecture

```
 test files (t/*.sql) ──► pg_prove ──► psql ── one session per file ──► PostgreSQL (testdb)
   BEGIN;                    │                                              schema under test:
   SELECT plan(n);           │                                              CHECK, RLS policy, trigger
   SELECT assertions …  ◄────┼──── TAP lines ("ok 1 - …")                    pgTAP extension functions
   SELECT * FROM finish();   │
   ROLLBACK;                 └──► summary + exit code (0 pass, 1 fail) ──► CI

 isolation options:  per-test ROLLBACK  │  CREATE DATABASE … TEMPLATE app_template  │  new container per suite
```
pgTAP's script shape and `pg_prove`'s role: ✅[^pgtap]; exit codes and output: ✅[^lab]; `pg_prove` runs the tests by executing `psql` ✅[^pgprove], one session per file ✅[^rerun]: in a T-200 re-run on the same image with `pg_prove` 3.37, two test files got backend PIDs 211 and 213, and a `SET` and a temporary table that the first file left outside its transaction were not visible in the second; the same two files run through one `psql` shared PID 215 and saw both; the installed source handler builds one `psql --file <file>` process per test file ✅[^rerun]; `--runtests` and parallel jobs (`-j`) were not tried (Corrected on 2026-12-04: "one session per file" was marked as lab-verified, but no lab output shows sessions. Updated on 2026-12-04 from the T-200 re-run, case Q1: this read "one session per file (analysis, ours) ⚠️ unverified"); template cloning: ✅[^tmpl]; containers: ✅[^tc].

## 3. How it works

### 3.1 pgTAP
- Installed per database with `CREATE EXTENSION` by a superuser ✅[^pgtap]. In the lab the extension came from the apt package `postgresql-18-pgtap` 1.3.4, and `pg_prove` 3.37 from `libtap-parser-sourcehandler-pgtap-perl` ✅[^lab].
- A test script starts a transaction, declares a plan, runs assertions, calls `finish()` and rolls back ✅[^pgtap].
- `pg_prove` runs a batch of scripts or all xUnit-style test functions ✅[^pgtap]; with `runtests()`, each test function runs in its own transaction and is rolled back, and functions named `startup…`, `setup…`, `teardown…`, `shutdown…` run around them ✅[^pgtap]. Not run here.
- Assertions used ✅[^pgtap]: `has_table`, `col_has_check`, `has_trigger`, `trigger_is` (the trigger calls the named function), `policies_are`, `policy_roles_are`, `policy_cmd_is`, `lives_ok`, `throws_ok` (with a five-character SQLSTATE error code), `results_eq` (row-by-row comparison), `is` (preferred over `ok`), `ok`.

### 3.2 Testing the three kinds of database code
- **CHECK constraint:** `lives_ok` for a valid row and `throws_ok(…, '23514', …)` for an invalid one; both passed ✅[^lab].
- **RLS policy:** the policy's existence, roles and command checked with the policy assertions; then, inside the test transaction, `SET LOCAL ROLE app_user` and `SET LOCAL app.tenant = 't1'` made the policy apply, and `results_eq` saw only tenant t1's sum (30 of 60); an unknown tenant saw 0 rows ✅[^lab]. The test inserted its rows as the superuser before switching role ✅[^lab].
- **Trigger:** `has_trigger`, `trigger_is`, then an `UPDATE` and `ok(updated_at > 'epoch')` ✅[^lab].
- Result: 3 files, 12 tests, `Result: PASS`, exit code 0 ✅[^lab].

### 3.3 Reading a failure
- A deliberately wrong test (expecting a negative balance to be accepted, then one row) reported `Failed test 1` with the full error (`died: 23514: new row … violates check constraint "balance_not_negative"`, detail, table and constraint), `Failed test 2` with `have: 0` and `want: 1`, `Result: FAIL` and exit code 1 ✅[^lab]. A CI (continuous integration) job can fail on that exit code (analysis, ours) ⚠️ unverified.

### 3.4 What a rollback fixture does not undo
- Rows: none were left in `accounts` after both runs ✅[^lab].
- **Sequences:** `BEGIN`, two inserts, `ROLLBACK` left 0 rows but moved `accounts_id_seq.last_value` from 7 to 9 ✅[^lab]. Tests that assert generated id values therefore depend on test order (analysis, ours) ⚠️ unverified.
- **Deferred constraints:** a `DEFERRABLE INITIALLY DEFERRED` foreign key accepted a row pointing at a missing account inside the transaction, and the test rolled back without ever seeing the violation; `SET CONSTRAINTS ALL IMMEDIATE` inside the test, or a real commit, raised `violates foreign key constraint` ✅[^lab].
- **Other connections:** a row inserted and committed through a second connection during the test survived the test's `ROLLBACK` ✅[^lab]. Application code that opens its own connection, or commits, escapes the fixture the same way (analysis, ours) ⚠️ unverified.

### 3.5 Template databases
- `CREATE DATABASE` copies `template1` by default, and any database can be named as the template; `datistemplate` lets any role with `CREATEDB` clone it ✅[^tmpl].
- Measured: a template with the schema, the pgTAP extension and 2 fixture rows cloned into `test_run_1` with 2 rows, 1 policy and pgTAP 1.3.4; a second clone with `STRATEGY = FILE_COPY` into `test_run_2` succeeded but was not inspected ✅[^lab]. Corrected on 2026-12-04: this credited the rows, policy and pgTAP version to both clones; only `test_run_1` was queried.
- No other session may be connected to the source while it is copied; `CREATE DATABASE` fails if one exists when it starts ✅[^tmpl]. Measured: with one session sleeping on `app_template`, the clone failed with `source database "app_template" is being accessed by other users` / `There is 1 other session using the database.`; after that session ended it succeeded ✅[^lab].
- Roles are global across a database cluster, not per database ✅[^roles], so a template clone has no roles to copy, and a schema script that creates roles must tolerate an existing role (analysis, ours) ⚠️ unverified. The lab's `schema.sql` wraps `CREATE ROLE` in a block that ignores `duplicate_object`; it completed (`DO`) when it ran a second time, in `app_template`, after the `testdb` run had created `app_user` ✅[^lab]. Corrected on 2026-12-04: the whole item was marked as unverified analysis; the roles page states the first part and the lab output shows the last.

### 3.6 Testcontainers (documentation only)
- Install `@testcontainers/postgresql`, start `new PostgreSqlContainer(IMAGE).start()`, connect with `getConnectionUri()` ✅[^tc].
- `snapshot()` and `restoreSnapshot()` reset the database between tests; the snapshot logic drops the connected database and works through the system database, so the container database must not be `postgres` ✅[^tc].
- Not run: it needs the host's Docker socket inside a container, a Node.js or Java runtime with the package, and the resource-reaper image, which were outside this run's approved downloads ✅[^lab].

## 4. Worked examples

| Step | Command | Output on 18.7 ✅[^lab] |
|---|---|---|
| Install | `apt-get install postgresql-18-pgtap libtap-parser-sourcehandler-pgtap-perl` | 98.6 kB downloaded; `pg_prove 3.37` |
| Run | `pg_prove -U postgres -d testdb -v t/*.sql` | `Files=3, Tests=12`, `Result: PASS`, exit 0 |
| Failing run | `pg_prove … t-fail/*.sql` | `Failed 2/2 subtests`, `Result: FAIL`, exit 1 |
| Rollback | `BEGIN; INSERT …×2; ROLLBACK;` | rows 0 → 0, sequence 7 → 9 |
| Clone | `CREATE DATABASE test_run_1 TEMPLATE app_template` | 2 rows, 1 policy, pgTAP 1.3.4 |
| Clone with a session open | same, while another session is on the template | `ERROR: source database "app_template" is being accessed by other users` |

## 5. Reference & invariants

| Isolation | Resets | Does not reset | Source |
|---|---|---|---|
| Per-test `ROLLBACK` | rows ✅[^lab]; DDL inside the transaction ✅[^rerun]: in the T-200 re-run, `CREATE TABLE`, `ALTER TABLE accounts ADD COLUMN`, `CREATE INDEX` and `DROP TABLE ledger` inside a pgTAP test passed their `has_table`, `has_column`, `has_index` and `hasnt_table` checks, and after the `ROLLBACK` the catalog was as before (Updated on 2026-12-04 from the T-200 re-run, case Q2: this read "DDL inside the transaction (analysis, ours; not run) ⚠️ unverified"; commands that cannot run in a transaction block were not tried) | sequences, other connections' commits; deferred checks never run | ✅[^pgtap] ✅[^lab] ✅[^rerun] (Corrected on 2026-12-04: the DDL entry was covered by the first two markers, but neither the pgTAP page nor the lab shows DDL being rolled back) |
| `runtests()` functions | each function rolled back | — (not run) | ✅[^pgtap] |
| Template clone per run | the whole database | roles, which are global to the cluster ✅[^roles] (Corrected on 2026-12-04: was "server-wide", marked as unverified analysis) | ✅[^tmpl] ✅[^lab] |
| Testcontainers snapshot | the container database | — (not run) | ✅[^tc] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief or pitfall | What is true |
|---|---|
| "A rolled-back test leaves no trace" | Sequences advanced ✅[^lab] |
| "Constraint tests pass, so the constraint works" | A deferred foreign key was never checked in a rolled-back test ✅[^lab] |
| Testing RLS as the superuser | Use a role the policy applies to; the lab switched with `SET LOCAL ROLE` ✅[^lab] |
| "Clone the template while the app is still connected" | Fails: no other session may be connected ✅[^tmpl] ✅[^lab] |
| "The template carries everything" | Roles are global across the cluster, not part of any one database ✅[^roles], so a database copy does not carry them. Corrected on 2026-12-04: this was marked as unverified analysis |
| `throws_ok` without an error code | Pass the SQLSTATE so a different error does not pass the test ✅[^pgtap] |
| Testcontainers snapshots on the `postgres` database | Not allowed ✅[^tc] |
| Choosing rollback versus cloning versus containers | Rollback is cheapest per test, cloning gives real commits, containers give a fresh server (analysis, ours; not timed) ⚠️ unverified |

## References
- `research/postgresql/testing-db-code-2026-12-04/` ([README](../../research/postgresql/testing-db-code-2026-12-04/README.md)) — lab of 2026-12-04: `postgres:18` (18.7, digest `sha256:64c8b0d3…`), pgTAP 1.3.4, `pg_prove` 3.37; `schema.sql`, `t/`, `t-fail/`, `fixtures.sql`, `templates.sql`, `lab.sh`, `run.sh`; outputs `out-install.txt`, `out-prove.txt`, `out-fixtures.txt`, `out-templates.txt`, `out-env.txt`. [^lab]
- `research/postgresql/testing-db-code-2026-12-04/t200-rerun/` ([README](../../research/postgresql/testing-db-code-2026-12-04/t200-rerun/README.md)) — lab re-run of 2026-12-04 for T-200, cases Q1–Q2, on the same `postgres:18` image (18.7, `sha256:64c8b0d3…`), pgTAP 1.3.4, `pg_prove` 3.37: `run.sh`, `lab.sh`, `t-q1/`, `t-q2/`; raw output `out/q1.txt` (PIDs 211 and 213 lines 4 and 12, file 2's `app.marker=<unset>` and `<absent>` temp table lines 14–15, `Result: PASS` line 20; one-`psql` control with PID 215 and both traces lines 24–33), `out/q1-source.txt` (`make_iterator` line 12, `push @command, '--file', $fn` line 50, `TAP::Parser::Iterator::Process->new` line 58), `out/q2.txt` (state before line 2, `ok 1`–`ok 4` lines 6–9, state after line 16, `Did not find any relation named "q2_widgets"` line 39). [^rerun]
- [pgTAP documentation](https://pgtap.org/documentation.html) — pgTAP project, living. Rank 1. Backs: Summary, §1, §2, §3.1, §5, §6. [^pgtap]
- [PostgreSQL 18: 22.3 Template Databases](https://www.postgresql.org/docs/18/manage-ag-templatedbs.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: Summary, §1, §2, §3.5, §5, §6. [^tmpl]
- [Testcontainers for Node.js: PostgreSQL module](https://node.testcontainers.org/modules/postgresql/) — Testcontainers project, living. Rank 1. Backs: §1, §2, §3.6, §5, §6. [^tc]
- [TAP::Parser::SourceHandler::pgTAP](https://metacpan.org/pod/TAP::Parser::SourceHandler::pgTAP) — pgTAP project, the CPAN distribution that provides `pg_prove`, version 3.37 (released 2025-03-30). Rank 1. Backs: §2 ("The pgTAP tests are run by executing `psql`"). [^pgprove]
- [PostgreSQL 18: Chapter 21 Database Roles](https://www.postgresql.org/docs/18/database-roles.html) — PostgreSQL Global Development Group, 2025. Rank 1. Backs: §3.5, §5, §6 ("Database roles are global across a database cluster installation (and not per individual database)"). [^roles]

## Related
- `postgresql/testing-database-code.md` — the how-to distilled from this deep dive.
- `postgresql/operations-and-migrations.md` — row-level security and migrations.
- `postgresql/reproduce-lab.md` — running the engine-behaviour labs.
