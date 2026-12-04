# Testing database code lab, 2026-12-04 (T-133)

Probes behind `[^lab]` in `knowledge/postgresql/testing-database-code.md` and
`knowledge/postgresql/testing-database-code-deep-dive.md`.

**Setup:** Windows 11 Pro x64, Docker Engine 29.9.2 (Linux engine), container `c1-t133-pg` from the official image
`postgres:18` (`postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`). `SELECT
version()`: `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu`. pgTAP 1.3.4 and `pg_prove` 3.37
installed with apt inside the container from the PostgreSQL apt repository the image already configures. Functional
only, no timing.

**Downloads** (inside the container, removed with it):

| Item | Version | Size |
|---|---|---|
| Docker image `postgres:18` | 18.7, digest above | 669,597,069 bytes unpacked (shared by all c1 labs) |
| apt `postgresql-18-pgtap` | 1.3.4-2.pgdg13+1 | 1,811 KiB installed |
| apt `libtap-parser-sourcehandler-pgtap-perl` (provides `pg_prove`) | 3.37-1.pgdg130+1 | 92 KiB installed |
| Both packages together | | 98.6 kB downloaded, 1,949 kB installed (`out-install.txt`) |

| File | What it is |
|---|---|
| `schema.sql` | The code under test: `accounts` with a CHECK constraint, a row-level security policy for `app_user`, a `BEFORE UPDATE` trigger, and `ledger` with a deferred foreign key |
| `t/01-check.sql`, `t/02-rls.sql`, `t/03-trigger.sql` | pgTAP tests, each inside `BEGIN … ROLLBACK` (12 tests) |
| `t-fail/01-wrong-expectation.sql` | A deliberately wrong test, to show a failure report |
| `fixtures.sql` | What a rolled-back test hides: the identity sequence (F1), a deferred foreign key (F2), a second connection (F3) |
| `templates.sql` | A template database with schema and fixture rows, cloned per run (T1–T2) |
| `lab.sh`, `run.sh` | The exact commands; `lab.sh templates` also clones while another session holds the template (T3) |
| `out-install.txt`, `out-prove.txt`, `out-fixtures.txt`, `out-templates.txt`, `out-env.txt` | Raw outputs |

## Results

| Case | Result |
|---|---|
| P1 | `pg_prove -v t/*.sql`: 3 files, 12 tests, `Result: PASS`, exit 0 |
| P2 | the wrong test: `Failed 2/2 subtests`, the `23514` CHECK error and `have: 0 / want: 1` in the report, `Result: FAIL`, exit 1 |
| P3 | 0 rows left in `accounts` after both runs |
| F1 | rows 0 → 0 after `BEGIN; INSERT 2 rows; ROLLBACK`, but `accounts_id_seq.last_value` 7 → 9 |
| F2 | a `DEFERRABLE INITIALLY DEFERRED` foreign key violation is accepted inside the transaction and never reported when the test rolls back; `SET CONSTRAINTS ALL IMMEDIATE` or a commit raises it |
| F3 | a row inserted and committed on a second connection survives the test's `ROLLBACK` |
| T2 | `CREATE DATABASE test_run_1 TEMPLATE app_template` (and `STRATEGY = FILE_COPY`): 2 fixture rows, 1 policy, pgTAP 1.3.4 copied (corrected on 2026-12-04: these counts were queried in `test_run_1` only; `test_run_2` was created with `STRATEGY = FILE_COPY` and only listed, `out-templates.txt` lines 18–33) |
| T3/T4 | with one other session on the template: `source database "app_template" is being accessed by other users`; after it ended: success |

## Run

```bash
bash run.sh     # about 1 minute (the template part waits for a 15-second session)
```

## Not run

- **Testcontainers.** Running it from a container needs the host's Docker socket mounted into that container (full
  control of the host's Docker), a Node.js or Java runtime and the `@testcontainers/postgresql` package installed
  there, and Testcontainers' resource reaper image (`testcontainers/ryuk`), which is not in this run's approved
  downloads (or the reaper turned off). The how-to describes it from its documentation only.
- Timings of rollback fixtures against template cloning (the brief asked for a functional lab).
- `runtests()` xUnit-style test functions; pgTAP from PGXN (the apt package was used).
- PostgreSQL 19.0: only the approved `postgres:18` image was used.
