"""Repeat TH1b's compound update (default switch interval) and TH6's opposite-order timeouts N times."""
import sys, threading, time
N = int(sys.argv[1]) if len(sys.argv) > 1 else 20
print(sys.version.split("\n")[0], "| GIL:", sys._is_gil_enabled(), "| switch interval:", sys.getswitchinterval())
kept = []
for _ in range(N):
    counts = {"n": 0}
    def inc():
        for i in range(100_000): counts["n"] = counts.get("n", 0) + 1
    ts = [threading.Thread(target=inc) for _ in range(4)]
    [t.start() for t in ts]; [t.join() for t in ts]
    kept.append(counts["n"])
lossy = [k for k in kept if k < 400_000]
print(f"TH1b x{N}: trials that lost updates: {len(lossy)} of {N}; kept min {min(kept)} max {max(kept)}")
outcomes = {}
for _ in range(N):
    a, b, result = threading.Lock(), threading.Lock(), []
    def task(first, second, name):
        with first:
            time.sleep(0.05)
            if second.acquire(timeout=0.5): result.append(f"{name} ok"); second.release()
            else: result.append(f"{name} timed out")
    t1 = threading.Thread(target=task, args=(a, b, "T1")); t2 = threading.Thread(target=task, args=(b, a, "T2"))
    t1.start(); t2.start(); t1.join(5); t2.join(5)
    key = ", ".join(sorted(result)); outcomes[key] = outcomes.get(key, 0) + 1
print(f"TH6 opposite order x{N}:", outcomes)
