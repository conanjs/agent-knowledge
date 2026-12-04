# T-200 re-run, lab L4 cases Q5–Q6: `ROLLBACK` after a failed pipeline block, and the cost of a Sync per statement (PostgreSQL 18.7, 2026-12-04)

## What and why

T-200 plan `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L4 PostgreSQL 18.7", cases Q5 and Q6. Two ⚠️ claims in `knowledge/postgresql/pipelining-deep-dive.md` (main at 3db1bd7) were not backed by this lab's raw output (`../out-pipeline.txt`):

| Case | Claim |
|---|---|
| Q5 | §3.3 (line 80): after a failed `BEGIN` block, "The application must send `ROLLBACK` before anything else on that connection (analysis, ours, from the same rule) ⚠️ unverified". The typed `postgresql/pipelining-and-round-trips.md` Trade-offs row says a `ROLLBACK` restores the session "(not measured in a pipeline)" |
| Q6 | §6 (line 152): "Sync after every statement to isolate errors: Isolates failures; the libpq page does not say what it costs, and this lab did not time it ⚠️ unverified" |

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H, 6 cores, 12 logical processors, 34,136,264,704 bytes of RAM), Git Bash, Docker Desktop, Docker Engine 29.9.2, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2 (`out/q6-machine.txt`) |
| Image | `postgres:18`, `postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328`, 669,597,069 bytes (`out/start.txt:2`), the original lab's digest (`../out-env.txt:9`) |
| Server | `PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)` (`out/smoke.txt:1`); defaults `synchronous_commit=on`, `fsync=on`, `wal_sync_method=fdatasync`, `commit_delay=0`, `shared_buffers=128MB` (`out/q6.txt:3–9`) |
| Client | psycopg 3.2.6, C implementation, libpq 19.0 (`out/q5.txt:1`), the original lab's versions (`../out-pipeline.txt:1`); in the server container, TCP to `127.0.0.1` |
| Container | `t200-l4-pipe`; this folder mounted read-only at `/lab` |
| Network | Default bridge only for the apt step, then `docker network disconnect bridge` (`out/install.txt:100`: `after apt: networks=[]`) |

## Downloads (approved by V; inside the container, removed with it)

| Item | Version | Size (from apt's output) |
|---|---|---|
| apt package lists (`apt-get update`) | trixie, trixie-pgdg | `Fetched 11.8 MB` (`out/install.txt:2`) |
| `python3-psycopg` | 3.2.6-1 | 124 kB download, 735 KiB installed |
| `python3-psycopg-c` | 3.2.6-1 | 343 kB download, 1,297 KiB installed |
| apt dependencies: `libexpat1` 2.9.0-1~deb13u1, `libpython3.13-minimal`, `python3.13-minimal`, `libpython3.13-stdlib`, `python3.13` 3.13.5-2+deb13u5, `python3-minimal`, `libpython3-stdlib`, `python3` 3.13.5-1, `media-types` 13.0.0, `python3-typing-extensions` 4.13.2-1 | | about 6,116 kB download together (6,583 − 124 − 343; the other 10 `Get:` lines) |
| All 12 packages | | `Need to get 6,583 kB of archives`, `25.8 MB of additional disk space` (`out/install.txt:16–22`, `Get:` lines `:23–34`) |

`--no-install-recommends`; the recommended `ca-certificates` was not installed. The original lab used apt's defaults and recorded "about 10 MiB installed" for the main packages; the download size was not recorded there.

## Run-time estimate (written before the main run)

About 3 minutes: container start ~10 s, apt install ~30–60 s (the original lab: "about 1 minute, most of it apt"), Q5 a few seconds, Q6 smoke (100 inserts) a second, Q6 main run 3 rounds × 3 modes × 10,000 inserts, estimated 1–2 minutes (per-statement commits dominate; Docker Desktop's WSL 2 disk makes each commit's WAL flush cost unknown in advance).

## How to run

From this folder, in Git Bash: `sh run.sh <stage> > out/<stage>.txt 2>&1` for `start`, `smoke`, `install`, `q5`, `q6-smoke`, `machine` (saved as `out/q6-machine.txt`), `q6`, `machine` again (saved as `out/q6-machine-after.txt`), `clean`.

- **Q5** (`q5.py`): the original lab's low-level method (`psycopg.pq`: every message queued in one pipeline before any result is read), plus each result's command tag. A failed explicit block is `BEGIN`, insert 1, insert 1 (duplicate), `COMMIT`, Sync. Then: Q5d (control, the original case B shape) an insert and Sync; Q5a `ROLLBACK`, Sync, insert 5, Sync; Q5b `ROLLBACK` and insert 5 in one segment; Q5c `COMMIT` instead of `ROLLBACK`.
- **Q6** (`q6.py`): the same low-level method, libpq in blocking mode, 10,000 `INSERT INTO t VALUES (i)` per run, each run on a freshly created `t (id int PRIMARY KEY)` after a `CHECKPOINT` (both outside the timer). The timer runs from `enter_pipeline_mode()` to the last `PIPELINE_SYNC` result. Modes: **a** a Sync after each insert; **b** one Sync after all inserts; **c** (control) `BEGIN`, a Sync after each insert, `COMMIT`, Sync: as many Syncs as **a**, but one commit as in **b**, which separates the cost of the Sync messages from the cost of the commits that **a**'s implicit transactions add. 3 rounds, each round a, b, c in that order. After each run the script checks `count(*), min(id), max(id)`.

**Timing conditions (Q6 only; the brief allowed timing for Q6).** This lab ran alone: `docker ps` listed only `t200-l4-pipe` before and after the run, host CPU load 12 % before and 1 % after (`out/q6-machine.txt:3`, `:16`; `out/q6-machine-after.txt:3`, `:16`). One machine, one container, no added network latency: the numbers are this laptop's, not a general figure.

## Results

### Q5

| Case | Results after the failed block's Sync | Rows | Raw output |
|---|---|---|---|
| Q5d control | insert 5: `FATAL_ERROR (current transaction is aborted, commands ignored until end of transaction block)` | `[]` | `out/q5.txt:11, 13` |
| Q5a | `ROLLBACK`: `COMMAND_OK tag=ROLLBACK`, Sync; insert 5: `COMMAND_OK tag=INSERT 0 1` | `[5]` | `out/q5.txt:22–26` |
| Q5b | `ROLLBACK` `COMMAND_OK tag=ROLLBACK`, insert 5 `COMMAND_OK` in the same segment | `[5]` | `out/q5.txt:35–38` |
| Q5c | `COMMIT`: `COMMAND_OK tag=ROLLBACK`; insert 5: `COMMAND_OK` | `[5]` | `out/q5.txt:47–51` |

**Reading.** A `ROLLBACK` as the first statement after the failed block's Sync ended the block, and the next statement succeeded, in its own segment or in the same one. A `COMMIT` did the same: on the aborted block the server answered with the tag `ROLLBACK`, so nothing of the block was committed. Anything else first (Q5d) was refused.

### Q6

| Mode | Syncs | Runs (s) | Median (s) | Raw output |
|---|---|---|---|---|
| a, a Sync after each insert | 10,000 | 31.025, 8.136, 7.895 | 8.136 | `out/q6.txt:11, 14, 17, 21` |
| b, one Sync | 1 | 0.163, 0.166, 0.169 | 0.166 | `out/q6.txt:12, 15, 18, 22` |
| c, control: Sync after each insert inside one `BEGIN … COMMIT` | 10,001 | 0.486, 0.485, 0.500 | 0.486 | `out/q6.txt:13, 16, 19, 23` |

Every run: 10,000 `COMMAND_OK` inserts (10,002 in mode c, with `BEGIN` and `COMMIT`), 0 errors, `(10000, 1, 10000)` rows (`out/q6.txt:11–19`). Smoke at 100 inserts: `out/q6-smoke.txt:11–13`.

**Reading** (arithmetic on the medians above, ours):
- a / b: 8.136 / 0.166 ≈ 49 times slower with a Sync after each insert.
- c / b: 0.486 / 0.166 ≈ 2.9 times: 10,000 extra Sync messages without extra commits added about 0.32 s, about 32 µs per Sync.
- a − c: about 7.65 s for 9,999 extra commits, about 0.77 ms per commit: most of mode a's cost is the commit (with its WAL flush, `synchronous_commit=on`) that each Sync ends, not the Sync message.
- Round 1 of mode a took 31.025 s against 8.136 and 7.895 s in rounds 2 and 3; the other modes did not vary like this. Why was not examined.
- Mode a and c queued 20,000 and 20,003 messages (inserts plus Syncs, and `BEGIN`/`COMMIT`) before reading a result, with libpq in blocking mode, and no run hung; libpq's page warns that blocking mode can deadlock when both buffers fill. One data point, not a rule.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper (stages above) |
| `q5.py`, `q6.py` | Q5 and Q6, run inside the container |
| `out/start.txt`, `out/smoke.txt`, `out/install.txt` | Container start, `SELECT version()`, apt output and versions |
| `out/q5.txt` | Q5 raw output |
| `out/q6-smoke.txt` | Q6 at 100 inserts, 1 round (fail-fast smoke) |
| `out/q6-machine.txt`, `out/q6-machine-after.txt` | Machine state before and after Q6: `docker ps`, `docker stats`, `docker info`, host CPU, load and memory |
| `out/q6.txt` | Q6 raw output |
| `out/clean.txt` | Container removal |
