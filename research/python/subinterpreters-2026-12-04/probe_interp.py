"""Behaviour probes for concurrent.interpreters and InterpreterPoolExecutor.
Each output line starts with its probe id. Nothing is timed."""
import sys, pickle, threading
from concurrent import interpreters
from concurrent.futures import InterpreterPoolExecutor


def out(pid, *a):
    print(pid, *a, flush=True)


def square(n):
    return n * n


def boom(n):
    raise ValueError(f"bad {n}")


def whoami(_):
    from concurrent import interpreters as i
    return i.get_current().id


out("I00", sys.version.split()[0], "gil_enabled", sys._is_gil_enabled(),
    "supports_isolated_interpreters", sys.implementation.supports_isolated_interpreters)

# I01 create, exec, call, list_all, whence
interp = interpreters.create()
out("I01", "main id", interpreters.get_main().id, "new id", interp.id, "whence", repr(interp.whence))
out("I01", "list_all ids", sorted(i.id for i in interpreters.list_all()))
interp.exec('print("I01 printed inside the subinterpreter", flush=True)')
out("I01", "call(square, 7) ->", interp.call(square, 7))

# I02 modules are separate objects: an attribute set in the sub is not seen in main
interp.exec("import sys; sys.c4_marker = 'set in sub'")
out("I02", "main sees sys.c4_marker:", hasattr(sys, "c4_marker"))
interp.exec("import sys; print('I02 sub sees sys.c4_marker:', getattr(sys, 'c4_marker', None), flush=True)")

# I03 a list through prepare_main is a copy
data = [1, 2, 3]
try:
    interp.prepare_main(data=data)
    out("I03", "prepare_main(list) accepted")
except Exception as e:
    out("I03", "prepare_main(list) ->", type(e).__name__, str(e))
interp.prepare_main(tup=(1, "two", None))
interp.exec("print('I03 sub got tuple', tup, flush=True)")

# I04 Queue: a list arrives as a copy; str/int/tuple arrive equal
q = interpreters.create_queue()
lst = ["a"]
q.put(lst)
got = q.get()
out("I04", "list equal", got == lst, "same object", got is lst)
for obj in ("text", 42, (1, "x", None), 1.5, b"raw"):
    q.put(obj); g = q.get()
    out("I04", type(obj).__name__, "equal", g == obj)

# I05 memoryview is shared: the sub writes into the main buffer
buf = bytearray(b"aaaa")
mv = memoryview(buf)
q.put(mv)
interp.prepare_main(q=q)
interp.exec("mv = q.get(); mv[0:2] = b'ZZ'; print('I05 sub wrote', bytes(mv), flush=True)")
out("I05", "main buffer after sub write", bytes(buf))

# I06 a mutable dict sent through a Queue to the sub, changed there, not seen in main
d = {"n": 1}
q.put(d)
interp.exec("x = q.get(); x['n'] = 99; print('I06 sub dict', x, flush=True)")
out("I06", "main dict", d)

# I07 objects that cannot be sent
def make_closure():
    k = 5
    return lambda: k
for label, obj in [("lambda", lambda: 1), ("closure", make_closure()), ("threading.Lock", threading.Lock()),
                   ("generator", (i for i in range(3)))]:
    try:
        q.put(obj)
        r = q.get()
        out("I07", label, "sent OK ->", type(r).__name__, "| same object", r is obj, "| call ->", r() if callable(r) else None)
    except Exception as e:
        out("I07", label, "->", type(e).__module__ + "." + type(e).__qualname__, "| cause:",
            type(e.__cause__).__name__ if e.__cause__ else None, "|", str(e)[:120])
out("I07", "NotShareableError MRO", [c.__name__ for c in interpreters.NotShareableError.__mro__])

# I08 an uncaught exception in the sub becomes ExecutionFailed
try:
    interp.exec("raise KeyError('missing')")
except interpreters.ExecutionFailed as e:
    out("I08", "ExecutionFailed:", str(e).splitlines()[0])
    out("I08", "excinfo.type", e.excinfo.type, "msg", repr(e.excinfo.msg))
try:
    interp.call(boom, 1)
except Exception as e:
    out("I08", "call(boom) raised", type(e).__name__, "| cause", type(e.__cause__).__name__ if e.__cause__ else None)

# I09 call_in_thread returns a threading.Thread
t = interp.call_in_thread(square, 3)
out("I09", "call_in_thread returns", type(t).__name__); t.join()

# I10 close; a closed interpreter
interp.close()
try:
    interp.exec("pass")
except Exception as e:
    out("I10", "exec after close ->", type(e).__name__, str(e)[:80])

# I11 InterpreterPoolExecutor: functions defined in __main__, results, separate interpreters
with InterpreterPoolExecutor(max_workers=2) as ex:
    out("I11", "map(square)", list(ex.map(square, range(5))))
    ids = set(ex.map(whoami, range(8)))
    out("I11", "worker interpreter ids", sorted(ids), "main id", interpreters.get_current().id)
    fut = ex.submit(boom, 2)
    try:
        fut.result()
    except Exception as e:
        out("I11", "exception", type(e).__name__, repr(str(e)), "| __cause__", type(e.__cause__).__name__)
    try:
        out("I11", "lambda ->", ex.submit(lambda: 1).result())
    except Exception as e:
        out("I11", "lambda ->", type(e).__name__, str(e)[:120])

# I12 extension modules: single-phase init vs multi-phase init in a subinterpreter
for mod in ("legacyext", "_testsinglephase", "_testmultiphase"):
    sub = interpreters.create()
    try:
        __import__(mod)
        main_ok = "imports in main"
    except Exception as e:
        main_ok = f"main import failed: {type(e).__name__}: {e}"
    try:
        sub.exec(f"import {mod}")
        out("I12", mod, "|", main_ok, "| sub: imported")
    except interpreters.ExecutionFailed as e:
        out("I12", mod, "|", main_ok, "| sub:", e.excinfo.type.__name__ if hasattr(e.excinfo.type, '__name__') else e.excinfo.type, "|", e.excinfo.msg)
    sub.close()
out("I99", "done")
