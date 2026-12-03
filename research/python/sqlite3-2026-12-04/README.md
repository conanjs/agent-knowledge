# sqlite3 lab, 2026-12-04 (tracker item T-84)

Probes behind `knowledge/python/standard-library/sqlite3-databases.md` and `knowledge/python/standard-library/sqlite3-databases-deep-dive.md`. Behaviour only: transactions, placeholders, row factories, adapters and converters, threads and warnings. Nothing is timed.

## Versions

| Interpreter | `-VV` | SQLite library (`sqlite3.sqlite_version`) |
|---|---|---|
| pyenv-win 3.12.7, Windows 11 Pro 10.0.26300 x64 | `Python 3.12.7 (tags/v3.12.7:0b05ead, Oct  1 2024, 03:06:41) [MSC v.1941 64 bit (AMD64)]` | 3.45.3 |
| pyenv-win 3.13.0, same machine | `Python 3.13.0 (tags/v3.13.0:60403a5, Oct  7 2024, 09:38:07) [MSC v.1941 64 bit (AMD64)]` | 3.45.3 |
| WSL Ubuntu-24.04 system `python3` | `Python 3.12.3 (main, Jul 15 2026, 23:46:41) [GCC 13.3.0]` | 3.45.1 |

CPython 3.14 and 3.15 are not on this machine; nothing was downloaded. Their behaviour is in the docs from the "What's New" pages and the `sqlite3` documentation only, marked "not run on 3.14/3.15".

## Files

| File | What it is |
|---|---|
| `probe_sqlite3.py` | Probes S00 to S16; each output line starts with its id. Databases live in a temporary folder that the script deletes |
| `run.sh` | Git Bash runner: `sh run.sh <n>` runs the probe on the two Windows interpreters and in WSL, writes `out/<platform>-<version>-run<n>.txt` (CR stripped, so LF) |
| `wsl_run.sh` | The WSL half, called with `MSYS_NO_PATHCONV=1 wsl -d Ubuntu-24.04 --cd <this folder> -- sh wsl_run.sh` |
| `worked_example.py`, `run_worked.sh`, `out/worked-example.txt` | The concept doc's Worked example, run as printed on all three interpreters (`sh run_worked.sh`) |
| `out/*-run1.txt`, `out/*-run2.txt` | Raw outputs of two full runs; `out/run<n>-date.txt` holds each run's local time |

## Run 1 against run 2

The two runs match line for line except the thread ids in S12 and the object address in S13's `ResourceWarning`.

## Differences between interpreters

| Probe | 3.12.7 (Windows) | 3.13.0 (Windows) | 3.12.3 (Ubuntu) |
|---|---|---|---|
| S08 `SELECT ?1, ?1` with a tuple | no warning | no warning | `DeprecationWarning: Binding 1 ('?1') is a named parameter ...` |
| S13 connection deleted without `close()` | no warning | `ResourceWarning: unclosed database ...` | no warning |
| S14 `connect(":memory:", 5.0)` | no warning | `DeprecationWarning: Passing more than 1 positional argument to sqlite3.connect() is deprecated ...` | no warning |

S08: the CPython source of v3.12.3 warns for every named binding (`if (name != NULL)`), while v3.12.7 skips names starting with `?` (`if (name != NULL && name[0] != '?')`), in `Modules/_sqlite/cursor.c`, `bind_parameters()`.
