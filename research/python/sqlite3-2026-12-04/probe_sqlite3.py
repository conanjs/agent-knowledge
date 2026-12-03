"""sqlite3 behaviour probes (tracker item T-84). Behaviour only, no timing.

Run: python -I probe_sqlite3.py
Each line starts with a probe id (S01 ...) so outputs from several interpreters can be diffed.
"""
import datetime
import gc
import os
import shutil
import sqlite3
import sys
import tempfile
import threading
import warnings

TMP = tempfile.mkdtemp(prefix="t84-")


def p(pid, *args):
    print(pid, *args, flush=True)


def fresh(name, **kw):
    path = os.path.join(TMP, name)
    if os.path.exists(path):
        os.remove(path)
    return path, sqlite3.connect(path, **kw)


def count(path):
    c = sqlite3.connect(path)
    n = c.execute("SELECT count(*) FROM t").fetchone()[0]
    c.close()
    return n


def caught(fn):
    """Run fn; return ('ok', value, warnings) or (exception type and message, warnings)."""
    with warnings.catch_warnings(record=True) as w:
        warnings.simplefilter("always")
        try:
            r = ("ok", fn())
        except Exception as e:  # noqa: BLE001 - the probe reports every outcome
            r = (f"{type(e).__name__}: {e}",)
    return r + ([f"{x.category.__name__}: {x.message}" for x in w],)


p("S00", sys.version.replace("\n", " "))
p("S00", "sqlite_version", sqlite3.sqlite_version, "threadsafety", sqlite3.threadsafety,
  "paramstyle", sqlite3.paramstyle)
p("S00", "has module attr 'version'", hasattr(sqlite3, "version"),
  "LEGACY_TRANSACTION_CONTROL", getattr(sqlite3, "LEGACY_TRANSACTION_CONTROL", "missing"))

# S01 defaults of a new connection
c = sqlite3.connect(":memory:")
p("S01", "autocommit", c.autocommit, "isolation_level", repr(c.isolation_level),
  "in_transaction", c.in_transaction, "row_factory", c.row_factory)
c.close()

# S02 legacy mode: DDL does not open a transaction, INSERT does, SELECT does not
path, c = fresh("s02.db")
c.execute("CREATE TABLE t(x)")
p("S02", "after CREATE TABLE in_transaction", c.in_transaction)
c.execute("SELECT * FROM t").fetchall()
p("S02", "after SELECT in_transaction", c.in_transaction)
c.execute("INSERT INTO t VALUES (1)")
p("S02", "after INSERT in_transaction", c.in_transaction)
p("S02", "other connection sees rows before commit", count(path))
c.close()
p("S02", "rows after close without commit", count(path))

# S03 legacy mode: executescript commits the pending transaction first
path, c = fresh("s03.db")
c.execute("CREATE TABLE t(x)")
c.execute("INSERT INTO t VALUES (1)")
c.executescript("CREATE TABLE u(y);")
p("S03", "after executescript in_transaction", c.in_transaction, "rows seen by other connection", count(path))
c.close()

# S04 autocommit=False: a transaction is always open, close() rolls back
path, c = fresh("s04.db", autocommit=False)
p("S04", "right after connect in_transaction", c.in_transaction)
c.execute("CREATE TABLE t(x)")
c.commit()
p("S04", "after commit in_transaction", c.in_transaction)
c.execute("INSERT INTO t VALUES (1)")
c.close()
p("S04", "rows after close without commit", count(path))

# S05 autocommit=True: SQLite autocommit, commit() and rollback() do nothing
path, c = fresh("s05.db", autocommit=True)
c.execute("CREATE TABLE t(x)")
c.execute("INSERT INTO t VALUES (1)")
p("S05", "after INSERT in_transaction", c.in_transaction, "rows seen by other connection", count(path))
c.rollback()
p("S05", "rows after rollback()", count(path))
c.execute("BEGIN")
c.execute("INSERT INTO t VALUES (2)")
c.commit()  # documented as no effect in this mode
p("S05", "explicit BEGIN then commit(): in_transaction", c.in_transaction, "rows seen", count(path))
c.execute("COMMIT")
p("S05", "after SQL COMMIT rows seen", count(path))
c.close()

# S06 isolation_level=None in legacy mode: no implicit BEGIN
path, c = fresh("s06.db", isolation_level=None)
c.execute("CREATE TABLE t(x)")
c.execute("INSERT INTO t VALUES (1)")
p("S06", "isolation_level None after INSERT in_transaction", c.in_transaction, "rows seen", count(path))
c.close()

# S07 connection as context manager: commit on success, rollback on error, no close
for mode in ("legacy", False):
    kw = {} if mode == "legacy" else {"autocommit": False}
    path, c = fresh(f"s07-{mode}.db", **kw)
    c.execute("CREATE TABLE t(x)")
    c.commit()
    with c:
        c.execute("INSERT INTO t VALUES (1)")
    p("S07", mode, "after clean with: rows seen", count(path))
    try:
        with c:
            c.execute("INSERT INTO t VALUES (2)")
            raise RuntimeError("boom")
    except RuntimeError:
        pass
    p("S07", mode, "after with that raised: rows seen", count(path),
      "connection still usable", c.execute("SELECT count(*) FROM t").fetchone()[0])
    c.close()

# S08 placeholders
c = sqlite3.connect(":memory:")
c.execute("CREATE TABLE t(a, b)")
p("S08", "qmark ok", caught(lambda: c.execute("INSERT INTO t VALUES (?, ?)", (1, 2)).rowcount))
p("S08", "qmark too few", caught(lambda: c.execute("INSERT INTO t VALUES (?, ?)", (1,))))
p("S08", "named with dict", caught(lambda: c.execute("INSERT INTO t VALUES (:a, :b)", {"a": 3, "b": 4}).rowcount))
p("S08", "named with sequence", caught(lambda: c.execute("INSERT INTO t VALUES (:a, :b)", (5, 6)).rowcount))
p("S08", "numeric ?1 style", caught(lambda: c.execute("SELECT ?1, ?1", (7,)).fetchone()))
p("S08", "string formatting injection demo",
  c.execute("SELECT count(*) FROM t WHERE a = '%s'" % "x' OR '1'='1").fetchone()[0],
  "vs placeholder", c.execute("SELECT count(*) FROM t WHERE a = ?", ("x' OR '1'='1",)).fetchone()[0])
p("S08", "executemany rowcount", c.executemany("INSERT INTO t VALUES (?, ?)", [(8, 9), (10, 11)]).rowcount)
c.close()

# S09 row factories
c = sqlite3.connect(":memory:")
c.execute("CREATE TABLE t(Name, radius)")
c.execute("INSERT INTO t VALUES ('a', 1.5)")
p("S09", "default row", repr(c.execute("SELECT * FROM t").fetchone()))
cur_before = c.cursor()
c.row_factory = sqlite3.Row
r = c.execute("SELECT * FROM t").fetchone()
p("S09", "Row type", type(r).__name__, "keys", r.keys(), "r['RADIUS']", r["RADIUS"], "r[0]", r[0],
  "tuple(r)", tuple(r), "dict(r)", dict(r))
p("S09", "cursor made before assignment returns", repr(cur_before.execute("SELECT * FROM t").fetchone()))
c.row_factory = lambda cur, row: {d[0]: v for d, v in zip(cur.description, row)}
p("S09", "dict factory", c.execute("SELECT * FROM t").fetchone())
c.close()

# S10 default adapters and converters (deprecated in 3.12)
c = sqlite3.connect(":memory:", detect_types=sqlite3.PARSE_DECLTYPES)
c.execute("CREATE TABLE t(d date, ts timestamp)")
p("S10", "insert date/datetime with default adapters",
  caught(lambda: c.execute("INSERT INTO t VALUES (?, ?)",
                           (datetime.date(2026, 12, 4), datetime.datetime(2026, 12, 4, 9, 30))).rowcount))
p("S10", "read back with PARSE_DECLTYPES", caught(lambda: c.execute("SELECT d, ts FROM t").fetchone()))
c.close()
c = sqlite3.connect(":memory:")
c.execute("CREATE TABLE t(d date)")
with warnings.catch_warnings():
    warnings.simplefilter("ignore")
    c.execute("INSERT INTO t VALUES (?)", (datetime.date(2026, 12, 4),))
p("S10", "read back without detect_types", repr(c.execute("SELECT d FROM t").fetchone()))
c.close()

# S11 custom adapter and converter
class Point:
    def __init__(self, x, y):
        self.x, self.y = x, y

    def __repr__(self):
        return f"Point({self.x}, {self.y})"


seen = []
sqlite3.register_adapter(Point, lambda pt: f"{pt.x};{pt.y}")
def convert_point(b):
    seen.append(type(b).__name__)
    x, y = map(float, b.split(b";"))
    return Point(x, y)
sqlite3.register_converter("POINT", convert_point)
c = sqlite3.connect(":memory:", detect_types=sqlite3.PARSE_DECLTYPES | sqlite3.PARSE_COLNAMES)
c.execute("CREATE TABLE t(p point, q)")
c.execute("INSERT INTO t VALUES (?, ?)", (Point(1, 2), Point(3, 4)))
p("S11", "declared type point", c.execute("SELECT p FROM t").fetchone(), "converter got", seen[-1])
p("S11", "undeclared column stored as", repr(c.execute("SELECT q FROM t").fetchone()))
p("S11", "colname [point]", c.execute('SELECT q AS "q [point]" FROM t').fetchone())
c.close()

# S12 check_same_thread
c = sqlite3.connect(":memory:")
out = []
t = threading.Thread(target=lambda: out.append(caught(lambda: c.execute("SELECT 1").fetchone())))
t.start(); t.join()
p("S12", "other thread, check_same_thread default", out[0])
c.close()
c = sqlite3.connect(":memory:", check_same_thread=False)
out = []
t = threading.Thread(target=lambda: out.append(caught(lambda: c.execute("SELECT 1").fetchone())))
t.start(); t.join()
p("S12", "other thread, check_same_thread=False", out[0])
c.close()

# S13 unclosed connection
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    c = sqlite3.connect(":memory:")
    del c
    gc.collect()
p("S13", "warnings when an unclosed connection is deleted", [f"{x.category.__name__}: {x.message}" for x in w])

# S14 connect() with a positional timeout
p("S14", "connect(':memory:', 5.0)", caught(lambda: sqlite3.connect(":memory:", 5.0).close()))

# S15 the module 'version' attribute (removed in 3.14)
p("S15", "sqlite3.version", caught(lambda: sqlite3.version))

# S16 a with block on a connection does not close it; closing is separate
from contextlib import closing
with closing(sqlite3.connect(":memory:")) as c:
    with c:
        c.execute("CREATE TABLE t(x)")
p("S16", "after closing(): execute", caught(lambda: c.execute("SELECT 1")))

shutil.rmtree(TMP)
