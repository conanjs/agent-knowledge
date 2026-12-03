"""Summarize timing runs: ratio range per variant on each build, and free-threaded/default time ratio.
Run: python3.15 -I summarize_perf.py [stem]   (stem defaults to bench_perf; reads <stem>_run{1,2,3}.out and <stem>_ft_run{1,2,3}.out)"""
import os, re, statistics, sys
here = os.path.dirname(os.path.abspath(__file__))
stem = sys.argv[1] if len(sys.argv) > 1 else "bench_perf"
pat = re.compile(r"^RESULT (.+?) \| (.+?) \| ([0-9.]+) \| ratio ([0-9.]+)")
def load(prefix):
    data = {}
    for r in (1, 2, 3):
        for line in open(os.path.join(here, f"{stem}_{prefix}{r}.out")):
            m = pat.match(line)
            if m:
                key = (m[1], m[2])
                data.setdefault(key, []).append((float(m[3]), float(m[4])))
    return data
default, ft = load("run"), load("ft_run")
print(f"{'group | variant':62s} {'ratio, default (3 runs)':24s} {'ratio, free-threaded':22s} {'ft/default time':>15s}")
for key in default:
    d, f = default[key], ft[key]
    rd = f"{min(r for _, r in d):.2f}-{max(r for _, r in d):.2f}"
    rf = f"{min(r for _, r in f):.2f}-{max(r for _, r in f):.2f}"
    slow = statistics.median(t for t, _ in f) / statistics.median(t for t, _ in d)
    print(f"{key[0] + ' | ' + key[1]:62s} {rd:24s} {rf:22s} {slow:15.2f}")
if stem == "bench_perf":
    allslow = [statistics.median(t for t, _ in ft[k]) / statistics.median(t for t, _ in default[k]) for k in default]
    print(f"PY-P17 free-threaded/default time over {len(allslow)} variants: median {statistics.median(allslow):.2f}, min {min(allslow):.2f}, max {max(allslow):.2f}")
