"""Memory probes for python/best-practices/memory.md (PY-M). Run: run.sh python3.15 probe_memory.py (and python3.15t)"""
import array, collections, dataclasses, functools, gc, sys, tracemalloc, weakref
from typing import NamedTuple

def head(tag): print(f"\n== {tag}", flush=True)
def traced(fn):
    """Return (bytes still allocated after fn, peak bytes during fn), measured by tracemalloc."""
    gc.collect(); tracemalloc.start(); tracemalloc.reset_peak()
    base = tracemalloc.get_traced_memory()[0]
    keep = fn()
    cur, peak = tracemalloc.get_traced_memory()
    tracemalloc.stop()
    del keep
    return cur - base, peak - base
print(sys.version, "| GIL enabled:", sys._is_gil_enabled())

head("PY-M1 a generator keeps one item alive; a list keeps all")
for label, fn in (("sum([x*x for x in range(N)])", lambda: sum([x * x for x in range(1_000_000)])),
                  ("sum(x*x for x in range(N))", lambda: sum(x * x for x in range(1_000_000)))):
    cur, peak = traced(fn)
    print(f"{label:30s} peak {peak / 1e6:8.2f} MB")

head("PY-M2 bytes per instance, 100,000 instances with two fields")
class Plain:
    def __init__(self, x, y): self.x = x; self.y = y
class Slotted:
    __slots__ = ("x", "y")
    def __init__(self, x, y): self.x = x; self.y = y
@dataclasses.dataclass
class DC:
    x: int
    y: int
@dataclasses.dataclass(slots=True)
class DCSlots:
    x: int
    y: int
class NT(NamedTuple):
    x: int
    y: int
N = 100_000
xs = list(range(10_000, 10_000 + N))     # ints created before measuring, so only the containers are counted
kinds = {"plain class": lambda: [Plain(v, v) for v in xs], "class with __slots__": lambda: [Slotted(v, v) for v in xs],
         "dataclass": lambda: [DC(v, v) for v in xs], "dataclass(slots=True)": lambda: [DCSlots(v, v) for v in xs],
         "NamedTuple": lambda: [NT(v, v) for v in xs], "tuple": lambda: [(v, v) for v in xs], "dict": lambda: [{"x": v, "y": v} for v in xs]}
list_overhead, _ = traced(lambda: [None for v in xs])
for label, fn in kinds.items():
    cur, _ = traced(fn)
    print(f"{label:24s} {(cur - list_overhead) / N:6.1f} bytes per instance")

head("PY-M3 a million integers: list vs array vs bytes")
vals = list(range(10_000, 1_010_000))
cur_list, _ = traced(lambda: [v + 1 for v in vals])
cur_arr, _ = traced(lambda: array.array("q", (v + 1 for v in vals)))
cur_b, _ = traced(lambda: bytes(v % 256 for v in vals))
print(f"list[int] {cur_list / 1e6:.1f} MB | array('q') {cur_arr / 1e6:.1f} MB | bytes (0-255 only) {cur_b / 1e6:.1f} MB")
shared = [int(s) is int(s) for s in ("256", "1024", "1025")]
print("the same int object returned for 256, 1024, 1025:", shared, "(values above the shared range were used above)")

head("PY-M4 slicing bytes copies; slicing a memoryview does not")
blob = bytes(50_000_000)
cur_copy, _ = traced(lambda: blob[1_000:40_000_000])
cur_view, _ = traced(lambda: memoryview(blob)[1_000:40_000_000])
print(f"bytes slice {cur_copy / 1e6:.1f} MB | memoryview slice {cur_view / 1e3:.1f} kB")
view = memoryview(blob)[:10]; del blob
print("the view still reads the buffer after `del blob`:", len(view.obj), "bytes kept alive")
del view

head("PY-M5 lru_cache on a method keeps every self alive")
class Report:
    def __init__(self, n): self.n = n
    @functools.lru_cache(maxsize=None)
    def total(self): return self.n * 2
class Report2:
    def __init__(self, n): self.n = n
    @functools.cached_property
    def total(self): return self.n * 2
for cls in (Report, Report2):
    r = cls(3); ref = weakref.ref(r); r.total if cls is Report2 else r.total(); del r; gc.collect()
    print(f"{cls.__name__} with {'lru_cache' if cls is Report else 'cached_property'}: instance alive after del: {ref() is not None}")
print("Report.total cache_info:", Report.total.cache_info())

head("PY-M7 a parent/child cycle waits for the collector; a weak back-reference does not")
class Node:
    def __init__(self, parent=None, weak=False):
        self.children = []
        self.parent = (weakref.ref(parent) if weak else parent) if parent is not None else None
        if parent is not None: parent.children.append(self)
gc.disable()
for weak in (False, True):
    root = Node(); child = Node(root, weak=weak); probe = weakref.ref(root)
    del root, child
    print(f"weak back-reference={weak}: root freed at once: {probe() is None}", end="")
    found = gc.collect()
    print(f" | after gc.collect(): {probe() is None} (collector found {found} objects)")
gc.enable()

head("PY-M8 tracemalloc snapshot diff points at the growing line")
leak = []
def handle(i): leak.append("x" * 100 + str(i))
tracemalloc.start()
s1 = tracemalloc.take_snapshot()
for i in range(20_000): handle(i)
s2 = tracemalloc.take_snapshot()
top = s2.compare_to(s1, "lineno")[0]
print(f"top growth: {top.traceback[0].filename.split('/')[-1]}:{top.traceback[0].lineno} +{top.size_diff / 1e6:.2f} MB in {top.count_diff} blocks")
tracemalloc.stop(); leak.clear()

head("PY-M9 getsizeof is shallow")
names = [f"customer-{i:06d}" for i in range(1_000)]
print("sys.getsizeof(list of 1000 strings):", sys.getsizeof(names), "| with its strings:", sys.getsizeof(names) + sum(map(sys.getsizeof, names)))

head("PY-M12 object header sizes on this build")
print({k: sys.getsizeof(v) for k, v in {"int 10**6": 10**6, "float": 1.5, "empty str": "", "tuple()": (), "[]": [], "{}": {}, "object()": object()}.items()})

head("PY-M10 interning repeated strings")
src = "alpha beta gamma delta " * 250_000
cur_plain, _ = traced(lambda: src.split())
cur_int, _ = traced(lambda: [sys.intern(w) for w in src.split()])
toks = src.split()[:5]
print(f"1,000,000 tokens of 4 words: split() {cur_plain / 1e6:.1f} MB | interned {cur_int / 1e6:.1f} MB | split() made separate objects for equal words: {toks[0] is not toks[4]}")

head("PY-M11 instance attributes: same order in __init__ vs added later vs varying order")
class Same:
    def __init__(self, v): self.a = v; self.b = v; self.c = v
class Late:
    def __init__(self, v): self.a = v
def _late(v):
    o = Late(v); o.b = v; o.c = v; return o
def _mixed(v):
    o = Late(v)
    if v % 2: o.b = v; o.c = v
    else: o.c = v; o.b = v
    return o
def _viewed(v):
    o = Same(v); vars(o); return o
for label, fn in (("all set in __init__", lambda: [Same(v) for v in xs]),
                  ("two added after creation", lambda: [_late(v) for v in xs]),
                  ("added in varying order", lambda: [_mixed(v) for v in xs]),
                  ("set in __init__, then vars(o)", lambda: [_viewed(v) for v in xs])):
    cur, _ = traced(fn)
    print(f"{label:30s} {(cur - list_overhead) / N:6.1f} bytes per instance")
