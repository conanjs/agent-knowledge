"""Timing probes for python/best-practices/performance.md PY-P6: built-ins against the Python loops they replace.
Same method as bench_perf.py: each group's variants run interleaved in ROUNDS rounds; a round keeps the best of 3 repeats.
Printed: median of the round values per variant, and its ratio to the group's first variant (the built-in form).
Run: run.sh python3.15 bench_builtins.py _run1   (and python3.15t, suffix _ft_run1)"""
import os, random, statistics, sys, timeit

ROUNDS = 5
random.seed(1)
print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled(), "| loadavg at start:", (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3))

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

big = [random.randrange(1_000_000) for _ in range(100_000)]
def loop_max():
    best = big[0]
    for x in big:
        if x > best: best = x
    return best
def loop_min():
    best = big[0]
    for x in big:
        if x < best: best = x
    return best
group("PY-P6 max n=100000", 10, [("max()", lambda: max(big)), ("for loop", loop_max)])
group("PY-P6 min n=100000", 10, [("min()", lambda: min(big)), ("for loop", loop_min)])

# no item matches, so every form visits all 100,000 items
def loop_any():
    for x in big:
        if x < 0: return True
    return False
def loop_all():
    for x in big:
        if not x >= 0: return False
    return True
group("PY-P6 any, no match n=100000", 10,
      [("any(generator)", lambda: any(x < 0 for x in big)), ("for loop with return", loop_any)])
group("PY-P6 all, all match n=100000", 10,
      [("all(generator)", lambda: all(x >= 0 for x in big)), ("for loop with return", loop_all)])

text = "".join(random.choice("abcdefg\n") for _ in range(100_000))
def loop_count():
    n = 0
    for ch in text:
        if ch == "\n": n += 1
    return n
group("PY-P6 count newlines in 100000 characters", 10, [("str.count", lambda: text.count("\n")), ("for loop", loop_count)])
print("loadavg at end:", (os.getloadavg() if hasattr(os, "getloadavg") else (float("nan"),) * 3))
