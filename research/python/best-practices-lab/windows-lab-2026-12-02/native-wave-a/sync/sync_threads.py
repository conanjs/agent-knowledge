"""Thread synchronization probes for python/concurrency/synchronization-deep-dive.md.
Run on both builds: python3.15 -I sync_threads.py, then python3.15t -I sync_threads.py (the lab's wrapper also logged the load average, §4.4)
With a timeout: every condition wait (one that times out raises TimeoutError), TH5's barrier waits, the second
acquire in TH6 and TH7, the workers' queue gets and every thread join. Without one: acquires written as `with`
blocks, the start barriers of TH1 and TH12, gets from the queues TH9 fills beforehand, and Queue.join()."""
import concurrent.futures as cf, functools, queue, sys, threading, time

def head(tag): print(f"\n== {tag}", flush=True)
def run_all(fns):
    ts = [threading.Thread(target=f) for f in fns]
    for t in ts: t.start()
    for t in ts: t.join(timeout=10)
print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled())

head("TH1 check-then-act: one-time initialization without and with a lock")
for locked in (False, True):
    cache, created, guard = {}, [], threading.Lock()
    start = threading.Barrier(8)
    def get_client():
        start.wait()
        def create():
            created.append(1); time.sleep(0.001); return object()
        if locked:
            with guard:
                if "db" not in cache: cache["db"] = create()
        else:
            if "db" not in cache: cache["db"] = create()
        return cache["db"]
    run_all([get_client] * 8)
    print(f"lock={locked!s:5s} create() ran {len(created)} times for 8 threads")

head("TH1b single operations vs a compound update, 4 threads x 100,000, five trials")
for trial in (1, 2, 3, 4, 5):
    items, counts = [], {"n": 0}
    def appender():
        for i in range(100_000): items.append(i)
    def incrementer():
        for i in range(100_000): counts["n"] = counts.get("n", 0) + 1
    run_all([appender] * 4); run_all([incrementer] * 4)
    print(f"trial {trial}: list.append: {len(items)} of 400000 | d[k] = d.get(k, 0) + 1: {counts['n']} of 400000")

head("TH1c the same compound update with the switch interval cut from 5 ms to 1 microsecond, three trials")
old_interval = sys.getswitchinterval(); sys.setswitchinterval(1e-6)
for trial in (1, 2, 3):
    counts = {"n": 0}
    run_all([incrementer] * 4)
    print(f"trial {trial}: d[k] = d.get(k, 0) + 1: {counts['n']} of 400000")
sys.setswitchinterval(old_interval)
print("switch interval restored to", sys.getswitchinterval(), "s")

head("TH2 Condition: a bounded buffer, and the lost wake-up")
buf, cv, CAP, seen_max, got = [], threading.Condition(), 3, [0], []
def producer():
    for i in range(10):
        with cv:
            if not cv.wait_for(lambda: len(buf) < CAP, timeout=5):
                raise TimeoutError("producer: the buffer stayed full for 5 s")
            buf.append(i); seen_max[0] = max(seen_max[0], len(buf)); cv.notify_all()
def consumer():
    for _ in range(10):
        with cv:
            if not cv.wait_for(lambda: buf, timeout=5):
                raise TimeoutError("consumer: the buffer stayed empty for 5 s")
            got.append(buf.pop(0)); cv.notify_all()
run_all([producer, consumer])
print("consumed in order:", got == list(range(10)), "| largest buffer seen:", seen_max[0])
ready, cv2 = [False], threading.Condition()
with cv2:
    ready[0] = True; cv2.notify()                      # notified before anyone waits
t0 = time.perf_counter()
with cv2: r1 = cv2.wait(timeout=0.5)
t1 = time.perf_counter()
with cv2: r2 = cv2.wait_for(lambda: ready[0], timeout=0.5)
t2 = time.perf_counter()
print(f"plain wait() after the notify: returned {r1} after {t1 - t0:.2f} s | wait_for(predicate): {r2} after {t2 - t1:.2f} s")

head("TH3 Semaphore caps concurrency; BoundedSemaphore catches an extra release")
pool, active, peak, mu = threading.Semaphore(3), [0], [0], threading.Lock()
def use_connection():
    with pool:
        with mu: active[0] += 1; peak[0] = max(peak[0], active[0])
        time.sleep(0.02)
        with mu: active[0] -= 1
run_all([use_connection] * 10)
print("most connections in use at once:", peak[0])
s, b = threading.Semaphore(3), threading.BoundedSemaphore(3)
s.release(); print("Semaphore(3) after an extra release: value", s._value)
try:
    b.release()
except ValueError as e:
    print("BoundedSemaphore(3).release(): ValueError:", e)

head("TH4 stop a worker with an Event")
stop, ticks = threading.Event(), [0]
def worker():
    while not stop.wait(0.05): ticks[0] += 1
t = threading.Thread(target=worker); t.start(); time.sleep(0.3)
t0 = time.perf_counter(); stop.set(); t.join(timeout=5)
print(f"worker ticked {ticks[0]} times; joined {time.perf_counter() - t0:.3f} s after stop.set(); alive: {t.is_alive()}")

head("TH5 Barrier: phases, an action per phase, and a broken barrier")
log = []
bar = threading.Barrier(3, action=lambda: log.append("phase done"))
def phased(name):
    for phase in (1, 2):
        log.append(f"{name}{phase}"); bar.wait(timeout=5)
run_all([functools.partial(phased, n) for n in "abc"])
print(log.count("phase done"), "actions;", "all phase-1 steps before the first action:", log.index("phase done") == 3)
bar2, outcome = threading.Barrier(3, timeout=0.3), []
def arrive():
    try:
        bar2.wait(); outcome.append("passed")
    except threading.BrokenBarrierError:
        outcome.append("BrokenBarrierError")
run_all([arrive, arrive])                             # only 2 of 3 parties arrive
print("2 of 3 parties:", outcome, "| broken:", bar2.broken)

head("TH6 deadlock: opposite lock order, detected with acquire(timeout=)")
for ordered in (False, True):
    a, b2, result = threading.Lock(), threading.Lock(), []
    def task(first, second, name):
        with first:
            time.sleep(0.05)
            if second.acquire(timeout=0.5):
                result.append(f"{name} ok"); second.release()
            else:
                result.append(f"{name} timed out")
    t1 = threading.Thread(target=task, args=(a, b2, "T1"))
    t2 = threading.Thread(target=task, args=((a, b2, "T2") if ordered else (b2, a, "T2")))
    t1.start(); t2.start(); t1.join(5); t2.join(5)
    print(f"{'same order    ' if ordered else 'opposite order'}: {sorted(result)}")

head("TH7 Lock vs RLock on re-entry; RLock release by another thread")
for lk in (threading.Lock(), threading.RLock()):
    with lk:
        again = lk.acquire(timeout=0.2)
        if again: lk.release()
    print(f"{type(lk).__name__:6s} re-acquired by its owner: {again}")
rl, err = threading.RLock(), []
rl.acquire()
def other():
    try:
        rl.release()
    except RuntimeError as e:
        err.append(str(e))
run_all([other]); rl.release()
print("RLock released by another thread:", err)

head("TH8 threading.local")
local, seen = threading.local(), []
def setter(name):
    local.user = name; time.sleep(0.01); seen.append((name, local.user))
local.user = "main"
run_all([functools.partial(setter, n) for n in ("ana", "bo")])
print(sorted(seen), "| main still sees:", local.user)

head("TH9 queues: priority, LIFO, and shutdown (3.13)")
pq = queue.PriorityQueue()
for item in [(3, "low"), (1, "urgent"), (2, "normal")]: pq.put(item)
print("PriorityQueue:", [pq.get()[1] for _ in range(3)], "| LifoQueue:", end=" ")
lq = queue.LifoQueue(); [lq.put(i) for i in (1, 2, 3)]; print([lq.get() for _ in range(3)])
jobs, done = queue.Queue(), []
def drain():
    while True:
        try:
            item = jobs.get(timeout=5)
        except queue.ShutDown:
            done.append("ShutDown"); return
        done.append(item); jobs.task_done()
workers = [threading.Thread(target=drain) for _ in range(2)]
[w.start() for w in workers]
for i in range(4): jobs.put(i)
jobs.join(); jobs.shutdown(); [w.join(5) for w in workers]
print("processed:", sorted(x for x in done if x != "ShutDown"), "| workers ended by:", done.count("ShutDown"), "ShutDown exceptions")

head("TH10 futures: completion order, exceptions, and threading.excepthook")
def job(delay, fail=False):
    time.sleep(delay)
    if fail: raise ValueError(f"job {delay} failed")
    return delay
with cf.ThreadPoolExecutor(max_workers=3) as ex:
    futs = [ex.submit(job, d) for d in (0.15, 0.05, 0.10)]
    print("as_completed order:", [f.result() for f in cf.as_completed(futs, timeout=5)])
    bad = ex.submit(job, 0.01, True)
    try:
        bad.result(timeout=5)
    except ValueError as e:
        print("future.result() re-raised:", e)
caught = []
old_hook = threading.excepthook
threading.excepthook = lambda args: caught.append(f"{args.exc_type.__name__} in {args.thread.name}")
t = threading.Thread(target=lambda: 1 / 0, name="report-thread"); t.start(); t.join(5)
threading.excepthook = old_hook
print("excepthook saw:", caught)

head("TH11 a readers-writer lock built from Condition")
class RWLock:
    def __init__(self): self._cv = threading.Condition(); self._readers = 0; self._writer = False
    def acquire_read(self):
        with self._cv:
            if not self._cv.wait_for(lambda: not self._writer, timeout=5):
                raise TimeoutError("reader: a writer held the lock for 5 s")
            self._readers += 1
    def release_read(self):
        with self._cv:
            self._readers -= 1
            if self._readers == 0: self._cv.notify_all()
    def acquire_write(self):
        with self._cv:
            if not self._cv.wait_for(lambda: not self._writer and self._readers == 0, timeout=5):
                raise TimeoutError("writer: readers or a writer held the lock for 5 s")
            self._writer = True
    def release_write(self):
        with self._cv:
            self._writer = False; self._cv.notify_all()
rw, stats, smu = RWLock(), {"readers": 0, "max_readers": 0, "overlap": 0, "writer": False}, threading.Lock()
def reader():
    for _ in range(20):
        rw.acquire_read()
        with smu:
            stats["readers"] += 1; stats["max_readers"] = max(stats["max_readers"], stats["readers"])
            if stats["writer"]: stats["overlap"] += 1
        time.sleep(0.001)
        with smu: stats["readers"] -= 1
        rw.release_read()
def writer():
    for _ in range(10):
        rw.acquire_write()
        with smu:
            stats["writer"] = True
            if stats["readers"]: stats["overlap"] += 1
        time.sleep(0.001)
        with smu: stats["writer"] = False
        rw.release_write()
run_all([reader] * 4 + [writer])
print("most readers at once:", stats["max_readers"], "| reader/writer overlaps:", stats["overlap"])

head("TH12 functools caches under threads")
calls = {"lru": 0, "prop": 0}
start = threading.Barrier(8)
@functools.lru_cache(maxsize=None)
def slow_square(x):
    calls["lru"] += 1; time.sleep(0.05); return x * x
class Report:
    @functools.cached_property
    def total(self):
        calls["prop"] += 1; time.sleep(0.05); return 42
rep = Report()
def use_caches():
    start.wait(); slow_square(7); rep.total
run_all([use_caches] * 8)
print(f"8 threads, one argument: lru_cache body ran {calls['lru']} times, cached_property body ran {calls['prop']} times")

head("TH13 Timer cancelled before it fires")
fired = []
tm = threading.Timer(0.2, lambda: fired.append(True)); tm.start(); tm.cancel(); time.sleep(0.3)
print("timer fired:", bool(fired))
