# T-200 re-run, lab L4 cases Q1–Q2: `pg_prove` sessions and DDL inside the pgTAP transaction (PostgreSQL 18.7, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L4 PostgreSQL 18.7", cases Q1 and Q2 (T-200 items 6 and 7). Two ⚠️ claims in `knowledge/postgresql/testing-database-code-deep-dive.md` (main at 3db1bd7) were not backed by this lab's raw output (`../out-prove.txt`):

| Case | Claim |
|---|---|
| Q1 | §2 (line 61, and the diagram at line 52): `pg_prove` runs the tests by executing `psql`, "one session per file (analysis, ours) ⚠️ unverified" |
| Q2 | §5 table (line 112): a per-test `ROLLBACK` also resets "DDL inside the transaction (analysis, ours; not run) ⚠️ unverified" |

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 |
| Image | `postgres:18`, `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`, 669,597,069 bytes (`out/start.txt:2`), the original lab's digest (`../out-env.txt:1`) |
| Server | `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu` (`out/smoke.txt:1`) |
| pgTAP, `pg_prove` | `postgresql-18-pgtap` 1.3.4-2.pgdg13+1, `libtap-parser-sourcehandler-pgtap-perl` 3.37-1.pgdg130+1, `pg_prove 3.37` (`out/install.txt:48–50`), the original lab's versions (`../out-install.txt:5–6, 8`) |
| Container | `t200-l4-pgtap`; the original lab folder mounted read-only at `/lab` (so `/lab/schema.sql` is the original code under test) |
| Network | Default bridge only for the apt step, then `docker network disconnect bridge` (`out/install.txt:51`: `after apt: networks=[]`) |

## Downloads (approved by V; inside the container, removed with it)

| Item | Version | Size (from apt's output) |
|---|---|---|
| apt package lists (`apt-get update`) | trixie, trixie-pgdg | `Fetched 11.8 MB` (`out/install.txt:2`) |
| `libtap-parser-sourcehandler-pgtap-perl` | 3.37-1.pgdg130+1 | 35.1 kB download, 92 KiB installed |
| `postgresql-18-pgtap` | 1.3.4-2.pgdg13+1 | 63.5 kB download, 1,811 KiB installed |
| Both | | `Need to get 98.6 kB of archives`, `1,949 kB of additional disk space` (`out/install.txt:12–13`) |

`--no-install-recommends` as in the original lab; the recommended `libtap-harness-archive-perl` and `pgtap-doc` were not installed.

## Run-time estimate (written before the main run)

About 2 minutes: container start ~10 s, apt install of two small packages ~30 s (the original lab downloaded 98.6 kB), Q1 and Q2 a few seconds each. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh <stage> > out/<stage>.txt 2>&1` for `start`, `smoke`, `install`, `setup`, `q1`, `q2`, `clean`, in that order. `lab.sh` runs inside the container. `out/q1-source.txt` was captured with one extra `docker exec` (`sed -n '295,350p'` of the installed `TAP/Parser/SourceHandler/pgTAP.pm`, command in its first line).

- **setup:** `testdb` from the original `schema.sql` (accounts with CHECK, RLS policy, trigger; ledger with a deferred foreign key; pgTAP extension).
- **Q1:** `t-q1/01-session-a.sql` runs `SET app.marker = …` and `CREATE TEMP TABLE q1_marker` **outside** its `BEGIN … ROLLBACK`, so both survive for the rest of its session; both files print `pg_backend_pid()`, `backend_start`, `app.marker` and whether `q1_marker` exists, with `diag()`. Q1a runs both with `pg_prove -v`; Q1b, a control, runs both files in one `psql` session (`psql -f a -f b`) to show the probe detects a shared session.
- **Q2:** `t-q2/01-ddl.sql`, inside `BEGIN … ROLLBACK`: `CREATE TABLE q2_widgets`, `ALTER TABLE accounts ADD COLUMN q2_note`, `CREATE INDEX q2_accounts_tenant`, `DROP TABLE ledger`, then `has_table`, `has_column`, `has_index`, `hasnt_table`. The catalog state is printed before and after, then `\d accounts`, `\d q2_widgets`, `\d ledger`.

## Results

| Case | Result | Raw output |
|---|---|---|
| Q1a | `pg_prove` gave the two files different backends: PID 211, then PID 213. File 1 saw its own marker and temp table; file 2 saw `app.marker=<unset>` and `temp table q1_marker=<absent>`. `Result: PASS`, exit 0 | `out/q1.txt:4, 6–7, 12, 14–15, 20–21` |
| Q1b | Control, one `psql` with both files: both report PID 215 and file 2 sees `set-by-file-01` and `q1_marker` | `out/q1.txt:24, 26–27, 30, 32–33` |
| Q1 source | `make_iterator` builds one `psql … --file $fn` command per test source and wraps it in `TAP::Parser::Iterator::Process` | `out/q1-source.txt:12, 50, 58` |
| Q2 | Inside the test all four DDL checks passed (`ok 1`–`ok 4`, `Result: PASS`); after the `ROLLBACK`, `q2_widgets` and `q2_accounts_tenant` do not exist, `accounts` has no `q2_note`, and `ledger` exists again: the state equals the state before | `out/q2.txt:2, 6–9, 13, 16`; `\d` output `:17–50` (`Did not find any relation named "q2_widgets"` at `:39`) |

**Reading.**
- Q1: each test file ran in its own backend process with its own session state, and the control shows the probe would have seen a shared session. With the source line, this settles "one session per file" for `pg_prove` 3.37 run on files (not checked: `pg_prove --runtests`, and `-j` parallel jobs).
- Q2: PostgreSQL rolled back the DDL with the rest of the test transaction, including `DROP TABLE ledger` (a table that holds a deferred foreign key) and `ALTER TABLE … ADD COLUMN` on a table with a policy and a trigger. Not tried: commands that cannot run inside a transaction block (for example `CREATE DATABASE`, `CREATE INDEX CONCURRENTLY`); PostgreSQL refuses those inside a transaction block (not run here).

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper (stages above) |
| `lab.sh` | Commands run inside the container |
| `t-q1/01-session-a.sql`, `t-q1/02-session-b.sql` | Q1 pgTAP files |
| `t-q2/01-ddl.sql` | Q2 pgTAP file |
| `out/start.txt` | Container id, image digest and size, network |
| `out/smoke.txt` | `SELECT version()` |
| `out/install.txt` | apt output, installed versions, network after apt |
| `out/setup.txt` | `testdb` creation, pgTAP version |
| `out/q1.txt`, `out/q1-source.txt`, `out/q2.txt` | Raw outputs of Q1 and Q2 |
| `out/clean.txt` | Container removal |
