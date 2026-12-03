"""T-132 lab: pipeline-mode error semantics at the libpq level (through psycopg.pq) and in psycopg's
high-level API. Functional only, no timing. Run inside the server container:
    python3 /lab/pipeline_lab.py "host=127.0.0.1 user=postgres password=lab dbname=postgres"
"""
import sys
import psycopg
from psycopg import pq

DSN = sys.argv[1]
SYNC = "SYNC"


def reset():
    with psycopg.connect(DSN, autocommit=True) as c:
        c.execute("DROP TABLE IF EXISTS t")
        c.execute("CREATE TABLE t (id int PRIMARY KEY)")
        c.execute("DROP DATABASE IF EXISTS pipe_db")


def rows():
    with psycopg.connect(DSN, autocommit=True) as c:
        return [r[0] for r in c.execute("SELECT id FROM t ORDER BY id")]


def run_lowlevel(name, steps, read=True):
    """Queue every step in one pipeline before reading any result, then read them all."""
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
    if not read:
        conn.finish()  # close without reading a single result
        print("client: closed the connection without reading any result")
        print("table t after:", rows())
        return
    syncs_left = steps.count(SYNC)
    out = []
    while syncs_left:
        conn.consume_input()
        r = conn.get_result()
        if r is None:
            continue  # end of one query's results
        st = pq.ExecStatus(r.status).name
        if st == "PIPELINE_SYNC":
            syncs_left -= 1
        msg = r.error_message.decode().strip().splitlines()[0] if r.error_message else ""
        out.append(st + (f" ({msg})" if msg else ""))
    for i, o in enumerate(out, 1):
        print(f"  result {i}: {o}")
    conn.exit_pipeline_mode()
    conn.finish()
    print("table t after:", rows())


ins = lambda n: f"INSERT INTO t VALUES ({n})"

print("psycopg", psycopg.__version__, "impl", pq.__impl__, "libpq", pq.version())
with psycopg.connect(DSN) as c:
    print(c.execute("SELECT version()").fetchone()[0])

# (a) implicit transaction: one sync point covers everything before it
run_lowlevel("A1 implicit, one Sync for 4 inserts, 3rd fails; then a 2nd segment",
             [ins(1), ins(2), ins(1), ins(3), SYNC, ins(4), SYNC])
# (a2) a Sync after each statement: each statement is its own implicit transaction
run_lowlevel("A2 implicit, Sync after every insert, 3rd fails",
             [ins(1), SYNC, ins(2), SYNC, ins(1), SYNC, ins(3), SYNC])
# (b) one explicit transaction
run_lowlevel("B one explicit BEGIN/COMMIT, 3rd insert fails; then a 2nd segment",
             ["BEGIN", ins(1), ins(2), ins(1), ins(3), "COMMIT", SYNC, ins(5), SYNC])
# (c) two explicit transactions in one sync segment
run_lowlevel("C two explicit transactions before one Sync, the 2nd fails",
             ["BEGIN", ins(1), ins(2), "COMMIT", "BEGIN", ins(3), ins(1), ins(4), "COMMIT", SYNC])
# (c2) the same, with a Sync after each COMMIT
run_lowlevel("C2 two explicit transactions, Sync after each COMMIT, the 1st fails",
             ["BEGIN", ins(1), ins(1), "COMMIT", SYNC, "BEGIN", ins(3), ins(4), "COMMIT", SYNC])
# (c3) statements before an explicit BEGIN in the same segment
run_lowlevel("C3 implicit insert, then BEGIN/insert/COMMIT, then a failing insert, one Sync",
             [ins(1), "BEGIN", ins(2), "COMMIT", ins(2), SYNC])
# (d) a statement that cannot run in a transaction block
run_lowlevel("D1 CREATE DATABASE as the 2nd command after a Sync",
             [ins(1), "CREATE DATABASE pipe_db", SYNC])
run_lowlevel("D2 CREATE DATABASE as the 1st command after a Sync",
             [ins(1), SYNC, "CREATE DATABASE pipe_db", SYNC, "DROP DATABASE pipe_db", SYNC])
# (e) COMMIT sent, result never read
run_lowlevel("E BEGIN/insert/COMMIT/Sync sent, connection closed before reading",
             ["BEGIN", ins(7), "COMMIT", SYNC], read=False)

# (f) psycopg high-level API: which exception, where
print("\n=== F psycopg conn.pipeline(), autocommit, 3 inserts, 2nd fails")
reset()
with psycopg.connect(DSN, autocommit=True) as c:
    try:
        with c.pipeline() as p:
            for n in (1, 1, 2):
                try:
                    c.execute(ins(n))
                    print(f"  execute({n}) queued, no exception yet")
                except Exception as e:
                    print(f"  execute({n}) raised {type(e).__name__}")
    except Exception as e:
        print(f"  pipeline block exit raised {type(e).__module__}.{type(e).__name__}: {str(e).splitlines()[0]}")
print("table t after:", rows())

print("\n=== G psycopg conn.pipeline(), autocommit, p.sync() after each insert, 2nd fails")
reset()
with psycopg.connect(DSN, autocommit=True) as c:
    with c.pipeline() as p:
        for n in (1, 1, 2):
            try:
                c.execute(ins(n))
                p.sync()
                print(f"  insert {n} + sync: ok")
            except Exception as e:
                print(f"  insert {n} + sync raised {type(e).__name__}")
print("table t after:", rows())

print("\n=== H psycopg executemany (pipelined internally since 3.1), autocommit, duplicate in batch")
reset()
with psycopg.connect(DSN, autocommit=True) as c:
    try:
        c.cursor().executemany("INSERT INTO t VALUES (%s)", [(1,), (2,), (1,), (3,)])
    except Exception as e:
        print(f"  executemany raised {type(e).__name__}")
print("table t after:", rows())
