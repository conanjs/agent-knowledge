"""T-200 L4 Q5: after a failed explicit block in a pipeline, does ROLLBACK restore the connection?
Same low-level method as ../pipeline_lab.py (psycopg.pq, every message queued before any result is read),
plus the command tag of each result. Behaviour only, no timing. Run inside the server container:
    python3 /lab/q5.py "host=127.0.0.1 user=postgres password=lab dbname=postgres"
"""
import sys
import psycopg
from psycopg import pq

DSN = sys.argv[1]
SYNC = "SYNC"
ins = lambda n: f"INSERT INTO t VALUES ({n})"


def reset():
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("DROP TABLE IF EXISTS t")
        c.execute("CREATE TABLE t (id int PRIMARY KEY)")


def rows():
    with psycopg.connect(DSN, autocommit=True) as c:
        return [r[0] for r in c.execute("SELECT id FROM t ORDER BY id")]


def run(name, steps):
    reset()
    conn = pq.PGconn.connect(DSN.encode())
    assert conn.status == pq.ConnStatus.OK
    conn.enter_pipeline_mode()
    for s in steps:
        if s == SYNC:
            conn.pipeline_sync()
        else:
            conn.send_query_params(s.encode(), None)
    conn.flush()
    print(f"\n=== {name}")
    print("sent  :", " | ".join(steps))
    syncs_left = steps.count(SYNC)
    n = 0
    while syncs_left:
        conn.consume_input()
        r = conn.get_result()
        if r is None:
            continue
        n += 1
        st = pq.ExecStatus(r.status).name
        if st == "PIPELINE_SYNC":
            syncs_left -= 1
        tag = r.command_status.decode() if r.command_status else ""
        msg = r.error_message.decode().strip().splitlines()[0] if r.error_message else ""
        print(f"  result {n}: {st}" + (f" tag={tag}" if tag else "") + (f" ({msg})" if msg else ""))
    conn.exit_pipeline_mode()
    conn.finish()
    print("table t after:", rows())


print("psycopg", psycopg.__version__, "impl", pq.__impl__, "libpq", pq.version())
with psycopg.connect(DSN) as c:
    print(c.execute("SELECT version()").fetchone()[0])

run("Q5d control (the original case B shape): failed BEGIN block, Sync, then an insert",
    ["BEGIN", ins(1), ins(1), "COMMIT", SYNC, ins(5), SYNC])
run("Q5a failed BEGIN block, Sync, ROLLBACK, Sync, then an insert",
    ["BEGIN", ins(1), ins(1), "COMMIT", SYNC, "ROLLBACK", SYNC, ins(5), SYNC])
run("Q5b failed BEGIN block, Sync, ROLLBACK and an insert in the same segment",
    ["BEGIN", ins(1), ins(1), "COMMIT", SYNC, "ROLLBACK", ins(5), SYNC])
run("Q5c failed BEGIN block, Sync, COMMIT (instead of ROLLBACK), Sync, then an insert",
    ["BEGIN", ins(1), ins(1), "COMMIT", SYNC, "COMMIT", SYNC, ins(5), SYNC])
