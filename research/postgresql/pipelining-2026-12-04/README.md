# Pipeline mode lab, 2026-12-04 (T-132)

Probes behind `[^lab]` in `knowledge/postgresql/pipelining-and-round-trips.md` and
`knowledge/postgresql/pipelining-deep-dive.md`.

**Setup:** Windows 11 Pro x64, Docker Engine 29.9.2 (Linux engine). Server and client run in one container
`c1-t132-pg` from the official image `postgres:18`
(`postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`), `SELECT version()`:
`PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5) on x86_64-pc-linux-gnu`. The client connects over TCP to `127.0.0.1`.
Client: psycopg 3.2.6 (C implementation) from Debian's `python3-psycopg` package, linked to the image's libpq 19.0
(`libpq5 19.0-2.pgdg13+1`: the image ships the newest libpq from the PostgreSQL apt repository). Functional only,
no timing and no added latency.

**Downloads** (all inside the container, removed with it):

| Item | Version | Size |
|---|---|---|
| Docker image `postgres:18` (Docker Hub official image) | 18.7, digest above | 669,597,069 bytes unpacked (shared by all c1 labs) |
| apt `python3-psycopg`, `python3-psycopg-c` | 3.2.6-1 | 735 KiB + 1,297 KiB installed |
| apt dependencies `python3`, `python3.13`, `libpython3.13-stdlib`, `python3-typing-extensions` and others pulled in | 3.13.5, 4.13.2 | about 10 MiB installed (`out-env.txt`) |

| File | What it is |
|---|---|
| `pipeline_lab.py` | Cases A1–E use libpq directly through `psycopg.pq` (queue every message, then read every result); F–H use psycopg's `conn.pipeline()` and `executemany` |
| `run.sh` | The exact commands: start the container, install psycopg, run the lab, record versions, remove the container and its volume |
| `out-pipeline.txt` | Every case: what was sent, each result status in order, and the rows of `t` afterwards |
| `out-env.txt` | Package versions, `SELECT version()`, the image digest |

| Case | Sent (one pipeline) | Rows committed |
|---|---|---|
| A1 | 4 inserts (3rd duplicate), Sync, insert 4, Sync | `[4]` |
| A2 | Sync after every insert, 3rd duplicate | `[1, 2, 3]` |
| B | BEGIN, 4 inserts (3rd duplicate), COMMIT, Sync, insert 5, Sync | `[]`: insert 5 fails, the block is still open and aborted |
| C | Two BEGIN…COMMIT blocks before one Sync, 2nd fails | `[1, 2]` |
| C2 | Sync after each COMMIT, 1st block fails | `[]`: the 2nd block is refused, the 1st is still aborted |
| C3 | insert 1, BEGIN, insert 2, COMMIT, insert 2 (duplicate), Sync | `[1, 2]` |
| D1/D2 | `CREATE DATABASE` 2nd after a Sync / 1st after a Sync | fails, and insert 1 is rolled back / succeeds |
| E | BEGIN, insert 7, COMMIT, Sync; client closes before reading | `[7]` |
| F | psycopg `conn.pipeline()`, autocommit, 3 inserts, 2nd duplicate | `[]`; `UniqueViolation` at block exit |
| G | the same with `p.sync()` after each | `[1, 2]` |
| H | `executemany`, autocommit, duplicate in a batch of 4 | `[]` |

## Run

```bash
bash run.sh     # about 1 minute, most of it apt
```

## Not run

- The latency comparison with `tc netem` named in the tracker item: the brief for this run asked for a functional lab
  without timing. The round-trip saving is taken from the libpq documentation.
- PostgreSQL 19.0 server: only the approved `postgres:18` image was used (the client library is libpq 19.0).
- Drivers other than psycopg (pgx, node-postgres).
