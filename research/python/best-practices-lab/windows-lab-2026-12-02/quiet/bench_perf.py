"""Timing probes for python/best-practices/performance.md (PY-P).
Run: run.sh python3.15 bench_perf.py _run1   (and python3.15t, suffix _ft_run1)
Each group's variants run interleaved in ROUNDS rounds; a round keeps the best of 3 repeats.
Printed: median of the round values per variant, and its ratio to the group's first variant.
"""
import collections, functools, heapq, itertools, operator, os, random, re, statistics, sys, sysconfig, timeit

ROUNDS = 5
random.seed(1)
print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled(), "| loadavg at start:", (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3))
results = []

def group(name, number, variants):
    """variants: list of (label, zero-argument callable doing the whole workload once)."""
    timers = [(label, timeit.Timer(fn)) for label, fn in variants]
    samples = {label: [] for label, _ in variants}
    for _ in range(ROUNDS):
        for label, t in timers:
            samples[label].append(min(t.repeat(repeat=3, number=number)) / number)
    base = statistics.median(samples[variants[0][0]])
    for label, _ in variants:
        med = statistics.median(samples[label])
        print(f"RESULT {name} | {label} | {med:.9f} | ratio {med / base:.2f}", flush=True)

# PY-P2 membership: last element (found) and a missing value
for n in (10, 1_000, 100_000):
    items = list(range(n)); as_set = set(items); last = n - 1
    group(f"PY-P2 membership n={n} hit", 2000 if n < 100_000 else 20,
          [("set", lambda: last in as_set), ("list", lambda: last in items)])
# PY-P3 queue ends
def drain_list(n):
    q = list(range(n))
    while q: q.pop(0)
def drain_deque(n):
    q = collections.deque(range(n))
    while q: q.popleft()
for n in (1_000, 100_000):
    group(f"PY-P3 drain FIFO n={n}", 5 if n == 1_000 else 1,
          [("deque.popleft", lambda: drain_deque(n)), ("list.pop(0)", lambda: drain_list(n))])
# PY-P4 string building
def join_parts(parts): return "".join(parts)
def plus_equal(parts):
    s = ""
    for p in parts: s += p
    return s
def plus_equal_aliased(parts):
    s = ""; keep = None
    for p in parts:
        keep = s            # a second reference to s defeats the in-place shortcut
        s += p
    return s
for n in (1_000, 10_000):
    parts = [f"{i:09d};" for i in range(n)]
    group(f"PY-P4 build string n={n}", 3,
          [("''.join", lambda: join_parts(parts)), ("s += p", lambda: plus_equal(parts)), ("s += p, aliased", lambda: plus_equal_aliased(parts))])
# PY-P5 comprehension vs loop vs map
data = list(range(10_000))
def loop_append():
    out = []
    for x in data: out.append(x * 2)
    return out
group("PY-P5 transform n=10000", 20,
      [("comprehension", lambda: [x * 2 for x in data]), ("for + append", loop_append),
       ("map(lambda)", lambda: list(map(lambda x: x * 2, data)))])
group("PY-P5 builtin transform n=10000", 20,
      [("map(str)", lambda: list(map(str, data))), ("[str(x) for x]", lambda: [str(x) for x in data])])
# PY-P6 built-ins vs a Python loop
big = list(range(100_000))
def loop_sum():
    t = 0
    for x in big: t += x
    return t
group("PY-P6 sum n=100000", 10, [("sum()", lambda: sum(big)), ("for loop", loop_sum)])
# PY-P7 and PY-P8 old tips: aliasing a bound method, local copy of a global
SCALE = 3
def plain_append():
    out = []
    for x in data: out.append(x)
    return out
def aliased_append():
    out = []; append = out.append
    for x in data: append(x)
    return out
def read_global():
    t = 0
    for x in data: t += x * SCALE
    return t
def read_local(scale=SCALE):
    t = 0
    for x in data: t += x * scale
    return t
group("PY-P7 method alias n=10000", 20, [("out.append(x)", plain_append), ("append = out.append", aliased_append)])
group("PY-P8 global vs local n=10000", 20, [("global SCALE", read_global), ("local scale", read_local)])
# PY-P9 exceptions: miss rates
table = {i: i for i in range(10_000)}
for miss in (0.0, 0.01, 0.1, 0.5):
    keys = [i if random.random() >= miss else -i - 1 for i in range(10_000)]
    def eafp():
        for k in keys:
            try: v = table[k]
            except KeyError: v = None
    def get():
        for k in keys: v = table.get(k)
    def lbyl():
        for k in keys: v = table[k] if k in table else None
    group(f"PY-P9 lookup 10000 keys, miss={miss:.0%}", 5, [("dict.get", get), ("try/except KeyError", eafp), ("if k in d", lbyl)])
# PY-P10 top-k and PY-P11 sort keys
nums = [random.random() for _ in range(100_000)]
group("PY-P10 smallest 10 of 100000", 3, [("heapq.nsmallest", lambda: heapq.nsmallest(10, nums)), ("sorted()[:10]", lambda: sorted(nums)[:10])])
group("PY-P10 smallest 1 of 100000", 3, [("min()", lambda: min(nums)), ("sorted()[0]", lambda: sorted(nums)[0])])
rows = [(i, random.random()) for i in range(10_000)]
cmp = functools.cmp_to_key(lambda a, b: (a[1] > b[1]) - (a[1] < b[1]))
group("PY-P11 sort 10000 rows by field 1", 5,
      [("key=itemgetter(1)", lambda: sorted(rows, key=operator.itemgetter(1))), ("key=lambda", lambda: sorted(rows, key=lambda r: r[1])),
       ("cmp_to_key", lambda: sorted(rows, key=cmp))])
# PY-P12 caching a pure function
def fib(n): return n if n < 2 else fib(n - 1) + fib(n - 2)
@functools.cache
def fib_cached(n): return n if n < 2 else fib_cached(n - 1) + fib_cached(n - 2)
def fib_cold():
    fib_cached.cache_clear(); return fib_cached(24)
group("PY-P12 fib(24)", 3, [("@cache, cold each run", fib_cold), ("plain recursion", lambda: fib(24))])
# PY-P13 regex: compiled pattern vs module-level function with the internal cache
pat_text = r"(\d{4})-(\d{2})-(\d{2})"
pat = re.compile(pat_text)
lines = [f"2026-{m:02d}-{d:02d} ok" for m in range(1, 13) for d in range(1, 29)] * 30
group("PY-P13 regex 10080 matches", 5,
      [("compiled.match", lambda: [pat.match(s) for s in lines]), ("re.match(text, s)", lambda: [re.match(pat_text, s) for s in lines])])
# PY-P14 flattening
for n in (100, 1_000):
    lists = [list(range(10)) for _ in range(n)]
    group(f"PY-P14 flatten {n} lists of 10", 5 if n == 100 else 1,
          [("chain.from_iterable", lambda: list(itertools.chain.from_iterable(lists))),
           ("nested comprehension", lambda: [x for sub in lists for x in sub]), ("sum(lists, [])", lambda: sum(lists, []))])
# PY-P15 formatting and PY-P16 call overhead
name, count = "orders", 1234
group("PY-P15 format one line", 20_000,
      [("f-string", lambda: f"{name}: {count}"), ("str.format", lambda: "{}: {}".format(name, count)),
       ("% operator", lambda: "%s: %s" % (name, count)), ("+ and str()", lambda: name + ": " + str(count))])
def sq(x): return x * x
group("PY-P16 square 10000 numbers", 20,
      [("inline x * x", lambda: [x * x for x in data]), ("helper sq(x)", lambda: [sq(x) for x in data])])
words = [f"w{i}" for i in range(100_000)]
group("PY-P16 join 100000 strings", 5,
      [("join(list comprehension)", lambda: ",".join([w.upper() for w in words])), ("join(generator)", lambda: ",".join(w.upper() for w in words))])
print("loadavg at end:", (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3))
