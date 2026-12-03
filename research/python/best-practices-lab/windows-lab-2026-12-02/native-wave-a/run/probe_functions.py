"""Probes for python/best-practices/functions-and-api-design.md (PY-F). Run: run.sh python3.15 probe_functions.py"""
import functools, inspect, os, pickle, sys, textwrap, warnings

def head(tag): print(f"\n== {tag}", flush=True)
print(sys.version)

head("PY-F1 keyword-only options")
def connect(host, *, timeout=10.0, verify=True):
    return (host, timeout, verify)
print(connect("db", timeout=2.5))
try:
    connect("db", 2.5, False)
except TypeError as e:
    print("TypeError:", e)

head("PY-F2 positional-only parameters")
def scale(value, /, factor=2):
    return value * factor
print(scale(3), scale(3, factor=10))
try:
    scale(value=3)
except TypeError as e:
    print("TypeError:", e)
def render(template, /, **fields):
    return template.format(**fields)
print(render("{template} by {name}", template="report", name="ana"))

head("PY-F3 a mutable default is shared; a sentinel tells 'not given' from None")
def add(item, bucket=[]):
    bucket.append(item); return bucket
print(add(1), add(2), add(3))
_MISSING = object()
def lookup(key, default=_MISSING):
    table = {"a": 1}
    if key in table: return table[key]
    if default is _MISSING: raise KeyError(key)
    return default
print(lookup("zz", None), end=" | ")
try:
    lookup("zz")
except KeyError as e:
    print("KeyError:", e)

head("PY-F4 an error code flows on; an exception stops")
s = "report.csv"
print(repr(s[s.find("#"):]), "<- find() returned -1 and the slice kept the last character")
try:
    s.index("#")
except ValueError as e:
    print("ValueError:", e)

head("PY-F5 a function that sorts its argument in place changes the caller's list")
def top2_inplace(scores): scores.sort(reverse=True); return scores[:2]
def top2(scores): return sorted(scores, reverse=True)[:2]
mine = [3, 9, 1, 7]
print(top2(mine), mine)
print(top2_inplace(mine), mine)

head("PY-F6 a generator is consumed once")
evens = (x for x in range(7) if x % 2 == 0)
print(sum(evens), sum(evens))

head("PY-F7 closures bind late")
print([f() for f in [lambda: i for i in range(3)]])
print([f() for f in [lambda i=i: i for i in range(3)]])
print([f() for f in [functools.partial(pow, i, 2) for i in range(3)]])

head("PY-F8 lambdas cannot be pickled; partial of a module-level function can")
try:
    pickle.dumps(lambda x: x * 2)
except Exception as e:
    print(type(e).__name__ + ":", str(e)[:90])
print(len(pickle.dumps(functools.partial(pow, exp=2))), "bytes for partial(pow, exp=2)")

head("PY-F9 decorators without and with functools.wraps")
def plain(fn):
    def wrapper(*args, **kwargs): return fn(*args, **kwargs)
    return wrapper
def kept(fn):
    @functools.wraps(fn)
    def wrapper(*args, **kwargs): return fn(*args, **kwargs)
    return wrapper
def resize(width, height=100):
    """Resize the canvas."""
for deco in (plain, kept):
    w = deco(resize)
    print(deco.__name__, "->", w.__name__, inspect.signature(w), repr(w.__doc__))

head("PY-F10 DeprecationWarning is shown for __main__ code only, by default")
here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(here, "legacy_api.py"), "w") as f:
    f.write(textwrap.dedent('''\
        import warnings
        @warnings.deprecated("old_total() is deprecated; use total()")
        def old_total(xs): return sum(xs)
        def older_total(xs):
            warnings.warn("older_total() is deprecated", DeprecationWarning, stacklevel=2)
            return sum(xs)
    '''))
with open(os.path.join(here, "consumer.py"), "w") as f:
    f.write("import legacy_api\ndef run(): return legacy_api.old_total([1, 2]) + legacy_api.older_total([3])\n")
sys.path.insert(0, here)
import legacy_api, consumer
print("call from __main__:", flush=True)
legacy_api.old_total([1]); legacy_api.older_total([1])
sys.stderr.flush()
print("call from module consumer:", consumer.run(), flush=True)
print("__deprecated__ attribute:", legacy_api.old_total.__deprecated__)

head("PY-F11 singledispatch instead of an isinstance chain")
@functools.singledispatch
def describe(x): return f"object {x!r}"
@describe.register
def _(x: int): return f"int {x}"
@describe.register
def _(x: list): return f"list of {len(x)}"
class Celsius(float): pass
@describe.register
def _(x: Celsius): return f"{float(x)} °C"
print(describe(3), "|", describe([1, 2]), "|", describe(Celsius(21.5)), "|", describe("x"))
