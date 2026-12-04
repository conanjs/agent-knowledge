"""Testing, logging and debugging probes for python/best-practices/testing-logging-and-debugging.md (PY-Q).
Run: run.sh python3.15 probe_testing.py"""
import io, logging, logging.handlers, os, queue, subprocess, sys, tempfile, textwrap, time, timeit, unittest
from pathlib import Path
from unittest import mock

def head(tag): print(f"\n== {tag}", flush=True)
def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True); path.write_text(textwrap.dedent(text))
def run(args, cwd, env=None):
    r = subprocess.run([sys.executable, *args], cwd=cwd, capture_output=True, text=True, env=env if env is not None else {})
    return r.returncode, [l for l in (r.stdout + r.stderr).splitlines() if l.strip()]
print(sys.version)
work = Path(tempfile.mkdtemp(prefix="testlab-", dir="/tmp/pylab"))
sys.path.insert(0, str(work))

head("PY-Q1 warnings in tests: default vs -W error")
write(work / "legacy.py", """\
    import warnings
    def parse(s):
        warnings.warn("parse() is deprecated", DeprecationWarning, stacklevel=2)
        return int(s)
    """)
write(work / "test_legacy.py", """\
    import unittest, legacy
    class T(unittest.TestCase):
        def test_parse(self):
            self.assertEqual(legacy.parse("4"), 4)
    """)
for flags in ([], ["-W", "error::DeprecationWarning"]):
    code, out = run([*flags, "-m", "unittest", "-q", "test_legacy"], work)
    print(f"{' '.join(flags) or '(default)':28s} exit={code} | {[l for l in out if 'Warning' in l or l.startswith(('OK', 'FAILED'))]}")

head("PY-Q2 patch the name where it is looked up")
write(work / "rates.py", "def fetch_rate(currency):\n    raise RuntimeError('network call')\n")
write(work / "pricing.py", "from rates import fetch_rate\ndef price(amount, currency):\n    return amount * fetch_rate(currency)\n")
import pricing
with mock.patch("rates.fetch_rate", return_value=2.0):
    try:
        pricing.price(10, "EUR")
    except RuntimeError as e:
        print("patch('rates.fetch_rate'): the real function ran:", e)
with mock.patch("pricing.fetch_rate", return_value=2.0):
    print("patch('pricing.fetch_rate'):", pricing.price(10, "EUR"))

head("PY-Q3 autospec rejects calls the real function would reject")
with mock.patch("pricing.fetch_rate", return_value=2.0) as m:
    print("plain mock accepts a wrong call:", pricing.fetch_rate("EUR", "USD", retry=3))
with mock.patch("pricing.fetch_rate", autospec=True, return_value=2.0):
    try:
        pricing.fetch_rate("EUR", "USD", retry=3)
    except TypeError as e:
        print("autospec: TypeError:", e)
m = mock.Mock()
try:
    m.assret_called_once()
except AttributeError as e:
    print("misspelled assert method: AttributeError:", str(e)[:80])

head("PY-Q4 subTest keeps going; assertRaises as a context manager")
class Cases(unittest.TestCase):
    def test_parse(self):
        for text, expected in [("1", 1), ("x", None), ("3", 3), ("", None)]:
            with self.subTest(text=text):
                self.assertEqual(int(text), expected)
    def test_raises(self):
        with self.assertRaisesRegex(ValueError, "invalid literal"):
            int("x")
stream = io.StringIO()
result = unittest.TextTestRunner(stream=stream, verbosity=0).run(unittest.defaultTestLoader.loadTestsFromTestCase(Cases))
print("tests run:", result.testsRun, "| failures:", len(result.failures), "| errors:", len(result.errors),
      "| subtests reported:", [str(t).split(" ")[-1] for t, _ in result.errors])

head("PY-Q5 cleanups run even when setUp fails")
log = []
class Fixture(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(); self.addCleanup(self.tmp.cleanup); self.addCleanup(log.append, "cleanup ran")
        raise RuntimeError("setUp failed half-way")
    def tearDown(self): log.append("tearDown ran")
    def test_x(self): pass
unittest.TextTestRunner(stream=io.StringIO()).run(unittest.defaultTestLoader.loadTestsFromTestCase(Fixture))
print(log)

head("PY-Q6 set order of strings depends on the hash seed")
for seed in ("1", "2"):
    code, out = run(["-c", "print(list({'apple', 'banana', 'cherry', 'date'}))"], work, env={"PYTHONHASHSEED": seed})
    print(f"PYTHONHASHSEED={seed}:", out[0])
import random
print("random.Random(7) twice:", random.Random(7).random() == random.Random(7).random())

head("PY-Q8 the cost of an f-string in a disabled debug call")
class Expensive:
    calls = 0
    def __str__(self): Expensive.calls += 1; return "expensive"
logger = logging.getLogger("probe"); logger.setLevel(logging.INFO); logger.propagate = False
obj = Expensive()
for label, stmt in (("f-string", lambda: logger.debug(f"state {obj}")), ("%-arguments", lambda: logger.debug("state %s", obj))):
    Expensive.calls = 0
    t = min(timeit.repeat(stmt, number=100_000, repeat=3)) / 100_000
    print(f"{label:12s} {t * 1e9:6.0f} ns per disabled call, __str__ called {Expensive.calls} times")
print("isEnabledFor(DEBUG):", logger.isEnabledFor(logging.DEBUG))

head("PY-Q9 logger.exception records the traceback")
buf = io.StringIO(); h = logging.StreamHandler(buf); h.setFormatter(logging.Formatter("%(levelname)s %(message)s"))
logger.addHandler(h)
try:
    {}["missing"]
except KeyError:
    logger.exception("order lookup failed")
print([l for l in buf.getvalue().splitlines() if l and not l.startswith("  ")])
logger.removeHandler(h)

head("PY-Q10 a slow handler blocks the caller; QueueHandler does not")
class SlowHandler(logging.Handler):
    def emit(self, record): time.sleep(0.005)
for mode in ("direct", "queued"):
    lg = logging.getLogger(f"slow.{mode}"); lg.propagate = False; lg.setLevel(logging.INFO)
    if mode == "direct":
        lg.addHandler(SlowHandler()); listener = None
    else:
        q = queue.SimpleQueue(); lg.addHandler(logging.handlers.QueueHandler(q))
        listener = logging.handlers.QueueListener(q, SlowHandler()); listener.start()
    t0 = time.perf_counter()
    for i in range(100): lg.info("request %d", i)
    t_calls = time.perf_counter() - t0
    if listener: listener.stop()
    print(f"{mode:7s} 100 log calls took {t_calls * 1000:7.1f} ms in the caller")

head("PY-Q11 faulthandler dumps a hung program's stack")
write(work / "hang.py", """\
    import faulthandler, time
    faulthandler.dump_traceback_later(0.3, exit=True)
    def wait_for_lock():
        time.sleep(5)
    wait_for_lock()
    """)
code, out = run(["-I", "hang.py"], work)
print("exit:", code, "|", [l.strip() for l in out][:4])

head("PY-Q12 PYTHONBREAKPOINT=0 turns breakpoint() into a no-op")
code, out = run(["-c", "breakpoint(); print('continued past breakpoint()')"], work, env={"PYTHONBREAKPOINT": "0"})
print(code, out)

head("PY-Q13 doctest checks the examples in docstrings")
write(work / "money.py", '''\
    def cents(amount):
        """Convert an amount in euros to cents.

        >>> cents(1.15)
        115
        """
        return int(amount * 100)
    ''')
code, out = run(["-I", "-m", "doctest", "money.py"], work)
print("exit:", code, "|", [l for l in out if l.startswith(("Expected", "Got", "    1", "***Test Failed"))], out[out.index("Got:") + 1].strip() if "Got:" in out else "")

head("PY-Q14 unittest --durations lists the slowest tests")
write(work / "test_speed.py", """\
    import time, unittest
    class T(unittest.TestCase):
        def test_fast(self): pass
        def test_slow(self): time.sleep(0.3)
    """)
code, out = run(["-E", "-s", "-m", "unittest", "--durations", "1", "test_speed"], work)   # not -I: unittest must import test_speed from the current folder
print([l for l in out if "Slowest" in l or "test_slow" in l])
