"""Compound update with and without a call between read and write, at the 1 microsecond switch interval, default build."""
import sys, threading
sys.setswitchinterval(1e-6)
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| interval:", sys.getswitchinterval())
for label in ("d[k] += 1", "d[k] = d[k] + 1", "d[k] = d.get(k, 0) + 1"):
    res = []
    for _ in range(3):
        d = {"n": 0}
        if label == "d[k] += 1":
            def f():
                for _ in range(100_000): d["n"] += 1
        elif label == "d[k] = d[k] + 1":
            def f():
                for _ in range(100_000): d["n"] = d["n"] + 1
        else:
            def f():
                for _ in range(100_000): d["n"] = d.get("n", 0) + 1
        ts = [threading.Thread(target=f) for _ in range(4)]; [t.start() for t in ts]; [t.join() for t in ts]
        res.append(d["n"])
    print(f"{label:24s} kept {res} of 400000")
