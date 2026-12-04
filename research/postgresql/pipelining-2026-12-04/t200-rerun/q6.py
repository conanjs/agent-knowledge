"""T-200 L4 Q6: wall time of N inserts in one pipeline, a Sync after each versus one Sync (plus a control).
Same low-level method as ../pipeline_lab.py (psycopg.pq, libpq in blocking mode, every message queued
before any result is read). Client and server in one container over TCP 127.0.0.1, so there is no network
latency to save: the numbers show the server-side and protocol cost of the extra Syncs, not round trips.
    python3 /lab/q6.py "<dsn>" <N> <rounds>
Modes, each run on a freshly created table t (id int PRIMARY KEY) after a CHECKPOINT (both outside the timing):
  a  per-stmt-sync : INSERT i, Sync                       (N Syncs; N implicit transactions, N commits)
  b  one-sync      : INSERT 1 .. INSERT N, Sync           (1 Sync; 1 implicit transaction, 1 commit)
  c  control       : BEGIN, (INSERT i, Sync) x N, COMMIT, Sync
                     (N+1 Syncs but 1 explicit transaction, 1 commit: separates Sync messages from commits)
The timer runs from enter_pipeline_mode() to reading the last PIPELINE_SYNC result.
"""
import statistics
import sys
import time
import psycopg
from psycopg import pq

DSN, N, ROUNDS = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
SYNC = None


def steps(mode):
    if mode == "a":
        for i in range(1, N + 1):
            yield f"INSERT INTO t VALUES ({i})"
            yield SYNC
    elif mode == "b":
        for i in range(1, N + 1):
            yield f"INSERT INTO t VALUES ({i})"
        yield SYNC
    else:
        yield "BEGIN"
        for i in range(1, N + 1):
            yield f"INSERT INTO t VALUES ({i})"
            yield SYNC
        yield "COMMIT"
        yield SYNC


def prepare():
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("DROP TABLE IF EXISTS t")
        c.execute("CREATE TABLE t (id int PRIMARY KEY)")
        c.execute("CHECKPOINT")


def check():
    with psycopg.connect(DSN, autocommit=True) as c:
        return c.execute("SELECT count(*), min(id), max(id) FROM t").fetchone()


def run(mode):
    prepare()
    msgs = list(steps(mode))
    syncs = sum(1 for s in msgs if s is SYNC)
    conn = pq.PGconn.connect(DSN.encode())
    assert conn.status == pq.ConnStatus.OK
    t0 = time.perf_counter()
    conn.enter_pipeline_mode()
    for s in msgs:
        if s is SYNC:
            conn.pipeline_sync()
        else:
            conn.send_query_params(s.encode(), None)
    conn.flush()
    left, ok, bad, other = syncs, 0, 0, 0
    while left:
        conn.consume_input()
        r = conn.get_result()
        if r is None:
            continue
        st = r.status
        if st == pq.ExecStatus.PIPELINE_SYNC:
            left -= 1
        elif st == pq.ExecStatus.COMMAND_OK:
            ok += 1
        elif st in (pq.ExecStatus.FATAL_ERROR, pq.ExecStatus.PIPELINE_ABORTED):
            bad += 1
        else:
            other += 1
    t1 = time.perf_counter()
    conn.exit_pipeline_mode()
    conn.finish()
    cnt = check()
    return t1 - t0, syncs, ok, bad, other, cnt


print("psycopg", psycopg.__version__, "impl", pq.__impl__, "libpq", pq.version())
with psycopg.connect(DSN) as c:
    print(c.execute("SELECT version()").fetchone()[0])
    for g in ("synchronous_commit", "fsync", "wal_sync_method", "commit_delay", "shared_buffers", "wal_level", "max_wal_size"):
        print(f"{g}={c.execute(f'SHOW {g}').fetchone()[0]}")
print(f"N={N} rounds={ROUNDS} order per round: a, b, c")
times = {"a": [], "b": [], "c": []}
for rnd in range(1, ROUNDS + 1):
    for mode in ("a", "b", "c"):
        dt, syncs, ok, bad, other, cnt = run(mode)
        times[mode].append(dt)
        print(f"round {rnd} mode {mode}: {dt:.3f} s  syncs={syncs} command_ok={ok} errors={bad} other={other} "
              f"rows(count,min,max)={cnt}")
print("--- summary (seconds)")
for mode, label in (("a", "per-stmt-sync"), ("b", "one-sync"), ("c", "control")):
    v = times[mode]
    print(f"mode {mode} {label:14s} runs={', '.join(f'{x:.3f}' for x in v)}  min={min(v):.3f} median={statistics.median(v):.3f} max={max(v):.3f}")
