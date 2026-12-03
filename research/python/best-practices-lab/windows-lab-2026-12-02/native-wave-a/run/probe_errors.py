"""Probes for python/best-practices/errors-and-exceptions.md (PY-E). Run: run.sh python3.15 probe_errors.py"""
import asyncio, contextlib, gc, os, subprocess, sys, textwrap, time, traceback, warnings, weakref

def head(tag): print(f"\n== {tag}", flush=True)
def run(code, *flags):
    r = subprocess.run([sys.executable, "-I", *flags, "-c", textwrap.dedent(code)], capture_output=True, text=True)
    return r.returncode, r.stdout.strip(), r.stderr.strip().splitlines()[-1] if r.stderr.strip() else ""
print(sys.version)

head("PY-E1 a broad try hides a typo")
class Settings:
    offset = 1000
def port_broad(text, cfg):
    try:
        return int(text) + cfg.offest          # typo: offest
    except Exception:
        return 8080
def port_narrow(text, cfg):
    try:
        port = int(text)
    except ValueError:
        return 8080
    return port + cfg.offest
print("broad, valid input '80':", port_broad("80", Settings()))
try:
    port_narrow("80", Settings())
except AttributeError as e:
    print("narrow: AttributeError:", e)

head("PY-E2 what each handler catches")
for exc in (ValueError("bad"), KeyboardInterrupt(), SystemExit(3)):
    caught = []
    for kind in ("bare", "Exception"):
        try:
            try:
                raise exc
            except Exception if kind == "Exception" else BaseException:
                caught.append(kind)
        except BaseException:
            pass
    print(f"{type(exc).__name__:17s} caught by: {caught}")
print("issubclass(KeyboardInterrupt, Exception):", issubclass(KeyboardInterrupt, Exception))

head("PY-E3 chaining headers")
def load(raw):
    try:
        return int(raw)
    except ValueError as err:
        raise LookupError(f"bad id {raw!r}") from err
def load_implicit(raw):
    try:
        return int(raw)
    except ValueError:
        raise LookupError(f"bad id {raw!r}")
def load_hidden(raw):
    try:
        return int(raw)
    except ValueError:
        raise LookupError(f"bad id {raw!r}") from None
for fn in (load, load_implicit, load_hidden):
    try:
        fn("x1")
    except LookupError as e:
        lines = traceback.format_exception(e)
        joint = [l.strip() for l in lines if "above exception" in l]
        print(f"{fn.__name__:13s} cause={e.__cause__!r:42s} suppress={e.__suppress_context__} header={joint}")

head("PY-E4 one base class per package")
class StoreError(Exception): """Base class for errors raised by this package."""
class NotFoundError(StoreError): pass
class ConflictError(StoreError): pass
for exc in (NotFoundError("k1"), ConflictError("k2")):
    try:
        raise exc
    except StoreError as e:
        print("caught", type(e).__name__, "via StoreError")

head("PY-E5 assert disappears under -O")
code = """
def withdraw(balance, amount):
    assert amount <= balance, "insufficient funds"
    return balance - amount
print(withdraw(100, 150))
"""
print("default:", run(code))
print("-O     :", run(code, "-O"))

head("PY-E6 return in finally")
src = "def f():\n    try:\n        raise ValueError('lost')\n    finally:\n        return 'swallowed'\n"
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    code_obj = compile(src, "<finally>", "exec")
print([f"{x.category.__name__}: {x.message}" for x in w])
ns = {}; exec(code_obj, ns); print("f() returned:", ns["f"]())

head("PY-E7 contextlib.suppress")
with contextlib.suppress(FileNotFoundError):
    os.remove("/tmp/pylab/does-not-exist.txt")
print("continued after suppress")

head("PY-E8 add_note")
try:
    try:
        int("4O2")
    except ValueError as e:
        e.add_note("while reading row 17 of orders.csv")
        raise
except ValueError as e:
    print(traceback.format_exception_only(e))

head("PY-E9 except* with a TaskGroup")
async def fail(exc, delay):
    await asyncio.sleep(delay); raise exc
async def main_tg():
    try:
        async with asyncio.TaskGroup() as tg:
            tg.create_task(fail(ValueError("bad amount"), 0.01))
            tg.create_task(fail(KeyError("missing id"), 0.01))
    except* ValueError as eg:
        print("ValueError group:", [str(x) for x in eg.exceptions])
    except* KeyError as eg:
        print("KeyError group:", [repr(x) for x in eg.exceptions])
asyncio.run(main_tg())

head("PY-E10 exit codes")
print("uncaught ValueError:", run("raise ValueError('boom')"))
print("sys.exit('bad config'):", run("import sys; sys.exit('bad config')"))
print("sys.exit(3):", run("import sys; sys.exit(3)"))
print("sys.exit(None):", run("import sys; sys.exit(None)"))

head("PY-E11 swallowing CancelledError defeats a timeout")
async def swallow():
    try:
        await asyncio.sleep(1)
    except asyncio.CancelledError:
        return "pretended to finish"
async def honest():
    await asyncio.sleep(1)
    return "finished"
async def main_timeout():
    for coro in (honest, swallow):
        t0 = time.perf_counter()
        try:
            async with asyncio.timeout(0.05):
                result = await coro()
            print(f"{coro.__name__}: no TimeoutError, result={result!r} after {time.perf_counter() - t0:.2f} s")
        except TimeoutError:
            print(f"{coro.__name__}: TimeoutError after {time.perf_counter() - t0:.2f} s")
asyncio.run(main_timeout())

head("PY-E12 a stored exception keeps the frame's locals alive")
class Big: pass
saved = []
def work():
    big = Big(); ref = weakref.ref(big)
    try:
        1 / 0
    except ZeroDivisionError as e:
        saved.append(e)
    try:
        e
    except NameError as ne:
        print("after the except block:", type(ne).__name__, ne)
    return ref
ref = work()
print("Big alive while the exception is stored:", ref() is not None)
saved.clear()
print("Big alive after clearing it:", ref() is not None)

head("PY-E13 stacklevel points the warning at the caller")
def parse(text, strict=None):
    if strict is None:
        warnings.warn("parse(): pass strict= explicitly", UserWarning, stacklevel=2)
    return text
with warnings.catch_warnings(record=True) as w:
    warnings.simplefilter("always")
    parse("x")                                  # this line is reported
print([(os.path.basename(x.filename), x.lineno) for x in w])
