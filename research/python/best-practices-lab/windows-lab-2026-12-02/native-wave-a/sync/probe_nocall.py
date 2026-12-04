"""Read-modify-write with no call between read and write, default 5 ms interval, 100,000 and 1,000,000 per thread."""
import sys, threading
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| interval:", sys.getswitchinterval())
for n in (100_000, 1_000_000):
    res = []
    for _ in range(3):
        box = {"n": 0}
        def f():
            for _ in range(n): box["n"] = box["n"] + 1
        ts = [threading.Thread(target=f) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
        res.append(box["n"])
    print(f'box["n"] = box["n"] + 1, 4 x {n:,}: kept {res} of {4 * n:,}')
