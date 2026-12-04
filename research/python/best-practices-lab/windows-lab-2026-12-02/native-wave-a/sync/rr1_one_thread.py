"""RR1's first part: one thread's loop of 100,000 TH1b updates, timed five times after a warm-up call."""
import sys, time
counts = {'n': 0}
def inc():
    for i in range(100_000): counts['n'] = counts.get('n', 0) + 1
inc()
times = []
for _ in range(5):
    t0 = time.perf_counter(); inc(); times.append(round((time.perf_counter() - t0) * 1e3, 2))
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| one thread, 100,000 updates: ms", sorted(times))
