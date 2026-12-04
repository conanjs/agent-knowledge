# T-200 re-run, lab L4 case Q4: `NOT (doc @? …)` when `@?` suppresses an error (PostgreSQL 18.7, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L4 PostgreSQL 18.7", case Q4. `knowledge/postgresql/jsonb-querying-and-indexing.md` (main at 3db1bd7) says that a NULL from a suppressed error "makes `WHERE NOT (doc @? …)` drop that row too (analysis, ours, from SQL's three-valued logic) ⚠️ unverified" (§3.3, line 73) and repeats it in the §6 pitfall row (line 136). The original lab (`../out-subscripting.txt`) measured that `'{"a":1}' @? 'strict $.b'` returns NULL, but never filtered rows with `NOT`.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 |
| Image | `postgres:18`, `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`, 669,597,069 bytes (`out/start.txt:2`), the original lab's digest (`../out-env.txt:6`) |
| Server | `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)` (`out/smoke.txt:1`, `out/q4.txt:3`) |
| Container | `t200-l4-jsonb`, `--network none` (`out/start.txt:3`); this folder mounted read-only at `/lab` |
| Downloads | None |

## Run-time estimate (written before the main run)

Under 1 minute: container start ~10 s, Q4 under a second (two rows). No download. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh <stage> > out/<stage>.txt 2>&1` for `start`, `smoke`, `q4`, `clean`. `q4.sql` creates `q4` with two rows, `{"a":1}` and `{"b":1}`, and shows NULL as `<NULL>`.

## Results

| Query | Result | Raw output |
|---|---|---|
| Per row, `doc @? 'strict $.b'` | row 1 `{"a": 1}`: `<NULL>`; row 2 `{"b": 1}`: `t` | `out/q4.txt:14–15` |
| Per row, `NOT (…)` / `(…) IS NOT TRUE` | row 1: `<NULL>` / `t`; row 2: `f` / `f` | `out/q4.txt:14–15` |
| Lax `doc @? '$.b'` and its `NOT` | row 1: `f` / `t`; row 2: `t` / `f` | `out/q4.txt:14–15` |
| `count(*) WHERE NOT (doc @? 'strict $.b')` | **0** | `out/q4.txt:21` |
| `count(*) WHERE (doc @? 'strict $.b') IS NOT TRUE` | **1** | `out/q4.txt:21` |
| `count(*) WHERE NOT (doc @? '$.b')` (lax) | 1 | `out/q4.txt:21` |
| `'{"a":"x"}' @@ '$.a > 1'`, its `NOT`, `IS NOT TRUE` | `<NULL>`, `<NULL>`, `t` | `out/q4.txt:27` |

**Reading.** The row without `b` makes strict `@?` suppress the error and return NULL, `NOT NULL` is NULL, and `WHERE` drops it: the "rows without `b`" query returned 0 rows instead of 1. `IS NOT TRUE` keeps it, and so does the lax path, which returns false rather than NULL for a missing key. `@@` behaves the same way for a suppressed wrong-type comparison.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper |
| `q4.sql` | Q4 |
| `out/start.txt`, `out/smoke.txt`, `out/q4.txt`, `out/clean.txt` | Raw outputs |
