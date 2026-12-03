"""T-159, timing for a quiet machine: absolute per-item costs of the three PY-P6 / PY-P4 cases whose Windows ratios
differed, so that builds on the same CPU can be compared directly (the earlier passes printed only ratios).
Same method as bench_perf.py: each group's variants run interleaved in ROUNDS rounds; a round keeps the best of
3 repeats; printed is the median of the rounds, in nanoseconds per item (per list item, per character, per part).
Also prints which allocator family the environment asks for, since PYTHONMALLOC is read only without -E / -I.
Run (see the deep dive for the full runner): python -I t159_quiet.py
     PYTHONMALLOC=mimalloc python -P -s t159_quiet.py      (env var honoured: no -E, so not -I)
     python -I t159_quiet.py --smoke                        (tiny counts, correctness only)"""
import os, platform, random, statistics, sys, timeit

SMOKE = "--smoke" in sys.argv
ROUNDS = 1 if SMOKE else 5
SCALE = 100 if SMOKE else 1  # smoke: 100 times fewer calls per repeat
random.seed(1)
print(sys.version.split("\n")[0], "|", platform.system(), platform.machine(), "| GIL enabled:", sys._is_gil_enabled(),
      "| PYTHONMALLOC:", os.environ.get("PYTHONMALLOC") if not sys.flags.ignore_environment else "(ignored, -E)",
      "| cpu_count:", os.cpu_count(), "| smoke:", SMOKE)


def group(name, items, number, variants):
    number = max(1, number // SCALE)
    timers = [(label, timeit.Timer(fn)) for label, fn in variants]
    samples = {label: [] for label, _ in variants}
    for _ in range(ROUNDS):
        for label, t in timers:
            samples[label].append(min(t.repeat(repeat=3, number=number)) / number)
    for label, _ in variants:
        med = statistics.median(samples[label])
        print(f"RESULT {name} | {label} | {med * 1e9 / items:8.2f} ns per item | {med * 1e6:10.2f} us per call", flush=True)


big = [random.randrange(1_000_000) for _ in range(100_000)]
def loop_max():
    best = big[0]
    for x in big:
        if x > best: best = x
    return best
group("PY-P6 max n=100000", len(big), 10, [("max()", lambda: max(big)), ("for loop", loop_max)])

text = "".join(random.choice("abcdefg\n") for _ in range(100_000))
def loop_count():
    n = 0
    for ch in text:
        if ch == "\n": n += 1
    return n
group("PY-P6 count newlines n=100000", len(text), 10, [("str.count", lambda: text.count("\n")), ("for loop", loop_count)])

def join_parts(parts): return "".join(parts)
def plus_equal(parts):
    s = ""
    for p in parts: s += p
    return s
for n in (1000, 10000):
    parts = [f"{i:09d};" for i in range(n)]
    assert plus_equal(parts) == join_parts(parts)
    group(f"PY-P4 build string n={n}", n, 300_000 // n, [("''.join", lambda: join_parts(parts)), ("s += p", lambda: plus_equal(parts))])
