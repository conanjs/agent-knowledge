"""TH1b's compound update with 10x more iterations per thread, default 5 ms switch interval."""
import sys, threading
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| interval:", sys.getswitchinterval())
res = []
for _ in range(5):
    counts = {"n": 0}
    def inc():
        for i in range(1_000_000): counts["n"] = counts.get("n", 0) + 1
    ts = [threading.Thread(target=inc) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
    res.append(counts["n"])
print("4 threads x 1,000,000: kept", res, "of 4000000")
