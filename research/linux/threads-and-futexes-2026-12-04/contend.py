#!/usr/bin/env python3
"""Workload for the perf attempt: N threads share one threading.Lock for a few loops."""
import sys, threading
n = int(sys.argv[1]); loops = 2000
lk = threading.Lock(); c = [0]
def work():
    for _ in range(loops):
        with lk:
            c[0] += 1
ts = [threading.Thread(target=work) for _ in range(n)]
[t.start() for t in ts]; [t.join() for t in ts]
print("threads", n, "count", c[0])
