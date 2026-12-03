import queue, sys, threading, time

jobs = queue.Queue(maxsize=4)                 # bounded: put() blocks when 4 items wait
totals = {"done": 0}; totals_lock = threading.Lock()
peak = [0]

def worker():
    while True:
        try:
            n = jobs.get(timeout=5)
        except queue.ShutDown:                 # 3.13+: raised once the queue is shut down and empty
            return
        time.sleep(0.01)                       # stands in for I/O
        with totals_lock:                      # read-modify-write of shared state
            totals["done"] += n
        jobs.task_done()

threads = [threading.Thread(target=worker) for _ in range(3)]
for t in threads: t.start()
t0 = time.perf_counter()
for n in range(1, 21):
    jobs.put(n, timeout=5)                     # waits while the queue is full: backpressure
    peak[0] = max(peak[0], jobs.qsize())
jobs.join(); jobs.shutdown()
for t in threads: t.join(timeout=5)
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled())
print(f"sum {totals['done']} (expected 210) | queue never held more than {peak[0]} items "
      f"| {time.perf_counter() - t0:.2f} s for 20 jobs of 10 ms on 3 workers | workers alive: {sum(t.is_alive() for t in threads)}")
