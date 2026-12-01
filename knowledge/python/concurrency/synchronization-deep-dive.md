---
schema: deep-dive/v1
topic: python/concurrency
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), Homebrew, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), lab of 2026-12-01", "Python 3.15 documentation (threading, queue, concurrent.futures, multiprocessing, asyncio, contextvars, signal, thread safety, free threading) as served on 2026-12-01"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: python/concurrency/synchronization-primitives.md, on: 2026-12-01 }
  - { path: python/best-practices/concurrency-and-synchronization.md, on: 2026-12-01 }
tags: [python, concurrency, synchronization, threading, lock, rlock, condition, semaphore, boundedsemaphore, event, barrier, queue, shutdown, deadlock, readers-writer, multiprocessing, value, manager, shared-memory, asyncio, call-soon-threadsafe, run-coroutine-threadsafe, contextvars, signals, free-threading]
ranked-sources: true
---

# Synchronization in Python, measured: threads, processes and asyncio

## Summary
**TL;DR:** Synchronization is how concurrent code agrees on who may touch shared state when. Python has three families of tools, one per way of running things at once (threads, processes, `asyncio` tasks), with nearly the same names and different rules, and the lab ran 30 small examples of them on CPython 3.15.2 (15 with threads, 6 with processes, 9 with `asyncio`). Without the right primitive, work was lost or delayed: a compound dictionary update from 4 threads lost 68.5% to 72.2% of 400,000 increments in every trial on the free-threaded build, and on the default build none in five trials but 58.8% to 60.1% once threads were switched every microsecond; `v.value += 1` from 4 processes kept 22,737 to 25,970 of 80,000; a future resolved from another thread woke its waiting task 1.951 s late, where `call_soon_threadsafe` woke it at once; and a plain `Condition.wait()` called after the `notify()` waited its full 0.5 s timeout ✅[^lab].
**Use this when:** you share data between threads, processes or tasks; choose between a lock, a condition, a semaphore, an event, a barrier or a queue; connect threads to an event loop; or move threaded code to the free-threaded build.
**Not this doc:** the global interpreter lock (GIL), `Thread`, `join`, daemon threads, start methods, executors and subinterpreters → `python/concurrency/threads-processes-and-the-gil.md`; coroutines, tasks, `TaskGroup`, timeouts and `to_thread` basics → `python/concurrency/asyncio-coroutines-and-tasks.md`; data races in any language → `concurrency/shared-state-and-data-races.md`.
**Depth:** the three families side by side; how each primitive works and what it guarantees, with its source; a check-then-act race, lost updates on both builds, a bounded buffer, a lost wake-up, connection pools, shutdown with an event, barriers that break, a deadlock caught by a timeout, re-entrant locks, thread-local data, priority queues and queue shutdown, futures and `excepthook`, a readers–writer lock, caches under threads, shared values, manager proxies, shared memory, the queue-join deadlock, a cross-process barrier, pipes, every `asyncio` primitive, waking a loop from a thread, context variables, cancellation of a waiter, and signals; with every script and its output on both builds where threads are involved.

## 1. Mental model

Concurrent code shares a kitchen. Several cooks (threads, processes or tasks) work at the same time on the same ingredients (shared state). Synchronization is the set of house rules that stops two cooks from reaching into the same pot at once (a lock), makes a cook wait until the soup is ready (a condition or an event), limits how many cooks use the four burners (a semaphore), makes everyone finish the starter before anyone serves the main course (a barrier), and passes plates through a hatch instead of letting everyone walk into the cold room (a queue).

Python offers the same set of rules three times:

| Need | Threads (`threading`, `queue`) | Processes (`multiprocessing`) | Tasks on one event loop (`asyncio`) |
|---|---|---|---|
| Mutual exclusion | `Lock`, `RLock` | `Lock`, `RLock`, `Value(...).get_lock()` | `Lock` |
| Wait for a state | `Condition`, `Event` | `Condition`, `Event` | `Condition`, `Event` |
| Limit concurrency | `Semaphore`, `BoundedSemaphore` | `Semaphore`, `BoundedSemaphore` | `Semaphore`, `BoundedSemaphore` |
| Meet in phases | `Barrier` | `Barrier` | `Barrier` (3.11) |
| Pass work along | `queue.Queue`, `LifoQueue`, `PriorityQueue`, `SimpleQueue` | `Queue`, `JoinableQueue`, `Pipe` | `asyncio.Queue`, `LifoQueue`, `PriorityQueue` |
| Per-worker state | `threading.local` | each process has its own memory | `contextvars.ContextVar` |

The names match, but each family works only inside its own world: `asyncio` primitives are not thread-safe ✅[^asyncio-sync], `threading` primitives cannot be sent to another process (the existing threads doc shows the `TypeError`), and a blocking `threading.Lock.acquire()` inside a coroutine freezes the whole event loop. Crossing between worlds needs the bridges in §3.7.

## 2. Concept architecture

### 2.1 What each primitive guarantees

| Primitive | Guarantee | What it does not do |
|---|---|---|
| `Lock` | One holder at a time; any thread may release it ✅[^threading] | Re-entry by the holder blocks (deadlock) |
| `RLock` | The holding thread may acquire again; it must release as many times ✅[^threading] | Another thread cannot release it |
| `Condition` | `wait()` releases the lock while waiting and re-acquires it before returning ✅[^threading] | Remember a notify that came before the wait |
| `Semaphore` | At most n holders at once ✅[^threading] | Detect an extra release |
| `BoundedSemaphore` | Like `Semaphore`, and raises `ValueError` if the value would exceed its start value ✅[^threading] | Track which thread holds it |
| `Event` | A flag; `wait()` returns once it is set ✅[^threading] | Count how many times it was set |
| `Barrier` | n parties wait until all n arrive; an optional action runs once per round ✅[^threading] | Keep working after a timeout: it breaks for everyone |
| `queue.Queue` | Thread-safe first in, first out (FIFO) queue with blocking `get`/`put`, `task_done`/`join`, `shutdown` (3.13) ✅[^queue] | Order by priority (use `PriorityQueue`); protect the objects passed through it |
| `multiprocessing.Value` | Shared memory with an associated lock ✅[^multiprocessing] | Make `+=` atomic: the lock must be held explicitly |
| `asyncio` primitives | Coordinate tasks of one event loop ✅[^asyncio-sync] | Work across threads |

### 2.2 Lab method

- Machine and builds: an Apple M2 (8 logical CPUs) on macOS 26.1; `python3.15` (the default build, with the GIL, the global interpreter lock) and `python3.15t` (the free-threaded build) of CPython 3.15.2 ✅[^lab].
- `sync_threads.py` ran on both builds; `sync_processes.py`, `bench_manager.py` and `sync_asyncio.py` ran on the default build only. All ran in isolated mode (`-I`) from `/tmp/pylab`, one at a time; macOS uses the `spawn` start method ✅[^lab].
- Timeouts guard most waits, and a condition wait that times out raises `TimeoutError` instead of going on. In the thread script every condition wait, TH5's barrier waits, the second acquire in TH6 and TH7, the workers' queue gets and every thread join have a timeout; acquires written as `with` blocks, the start barriers of TH1 and TH12, gets from the queues TH9 fills beforehand, and `queue.Queue.join()` have none. In the process script every join, queue get and barrier wait has a timeout, but PR1's `with v.get_lock():` acquires and PR6's `recv()` do not. In the `asyncio` script only AS6, AS8 and AS9 wait with a timeout, so a broken example there could hang instead of reporting ✅[^lab].
- The race examples ran several trials, because a race loses a different number of updates every time: TH1b five, TH1c and PR1 three each; `bench_manager.py` ran three times. The 1-minute load average was 3.63 to 10.10, logged before and after each run (§4.4); the other results are counts, orders and outcomes ✅[^lab].

### 2.3 Where the findings went

This notebook is synthesized into `python/concurrency/synchronization-primitives.md` (how the primitives work and how to choose) and `python/best-practices/concurrency-and-synchronization.md` (the practices, `PY-K`).

## 3. How it works

### 3.1 The GIL does not make compound operations atomic
1. Under the GIL a single operation on a built-in type, such as `L.append(x)`, is atomic, while `i = i+1` and `D[x] = D[x] + 1` are not; the documentation's advice is "When in doubt, use a mutex!" ✅[^faq-library]. On the free-threaded build single operations on built-in types stay safe through internal locks and read-modify-write sequences are still not atomic ✅[^threadsafety], and its guide recommends `threading.Lock` over relying on those internal locks ✅[^free-threading].
2. In five trials, `list.append` from 4 threads kept all 400,000 items every time on both builds. `d[k] = d.get(k, 0) + 1` lost nothing on the default build, and 274,019 to 288,969 of 400,000 in every trial on the free-threaded build ✅[^lab]: 400,000 − 125,981 = 274,019, which is 68.5%; 400,000 − 111,031 = 288,969, which is 72.2%.
3. Python switches threads only between bytecode instructions, and `sys.setswitchinterval()` sets how often it offers to switch ✅[^faq-library]. With the interval cut from 5 ms to 1 microsecond (TH1c), the same update lost 235,316 to 240,260 of 400,000 on the default build in three trials, 58.8% to 60.1% ✅[^lab]. The clean default-build trials were luck of scheduling, not a guarantee.
4. Sharing one iterator between threads is not thread-safe on the free-threaded build: threads may see items twice or not at all ✅[^free-threading].

### 3.2 `Condition`: a lock plus a waiting room
1. A thread must hold the condition's lock to call `wait()`; otherwise `RuntimeError` ✅[^threading].
2. `wait()` releases the lock, sleeps until `notify()`/`notify_all()` or the timeout, then re-acquires the lock before returning ✅[^threading].
3. A notify reaches only threads already waiting. So the waiting code must test the state it needs, in a loop: the documentation writes it as `while not predicate(): cv.wait()`, which `wait_for(predicate)` does for you ✅[^threading]. With a timeout, `wait_for` returns the predicate's last value, which evaluates to false if the time ran out ✅[^threading], so the caller must check it before changing the state.

### 3.3 Semaphores, events and barriers
- A semaphore keeps a counter: `acquire()` decrements it and blocks at zero, `release()` increments it; `BoundedSemaphore` raises `ValueError` when a release would push the counter above its start value ✅[^threading].
- An `Event` is one flag: `set()` wakes every waiter, `clear()` resets it ✅[^threading].
- A `Barrier` releases its parties together once all have called `wait()`; a timeout or `abort()` breaks it, and every waiting or later caller gets `BrokenBarrierError` ✅[^threading].

### 3.4 Queues and shutdown
`queue.Queue` does its own locking for the items it holds ✅[^queue]; it does not protect the objects passed through it, or any other state the producer and consumers share. `task_done()` and `join()` let a producer wait until every item was processed, and since 3.13 `shutdown()` makes waiting `get()` calls raise `ShutDown` once the queue is empty, so consumers can stop without sentinel values ✅[^queue]. `asyncio.Queue` has the same `shutdown()` since 3.13, raising `QueueShutDown` ✅[^asyncio-queue].

### 3.5 Errors in threads and futures
An exception in a `Thread`'s target goes to `threading.excepthook`, which prints it by default; the thread does not report it to the code that started it ✅[^threading]. A `concurrent.futures` future stores the exception and raises it again from `result()` ✅[^futures].

### 3.6 Processes share nothing unless asked
- `multiprocessing.Value` and `Array` put data in shared memory, guarded by an associated lock that synchronizes each read and each write; `+=` is a read and a write and is not atomic, so the documentation's increment is `with counter.get_lock(): counter.value += 1` ✅[^multiprocessing].
- A `Manager` runs a server process that holds the real objects; other processes manipulate them through proxies, whose methods invoke the corresponding methods of the object in that process, and the documentation notes that this is slower than shared memory ✅[^multiprocessing].
- `shared_memory.SharedMemory` blocks may outlive the process that created them: every process calls `close()` when done, and exactly one calls `unlink()` to free the block ✅[^shared-memory]. On POSIX (Portable Operating System Interface) systems a resource tracker process also cleans up blocks that every process left behind, unless `track=False`; on Windows a block is deleted once all its handles are closed, and `unlink()` has no effect ✅[^shared-memory].
- A process that has put items on a `multiprocessing.Queue` waits, before exiting, until a feeder thread has flushed them into the pipe; joining it before the items are read can deadlock ✅[^multiprocessing].

### 3.7 Bridges between threads and an event loop
- `asyncio` primitives and futures are not thread-safe ✅[^asyncio-sync]. From another thread, schedule work on the loop with `loop.call_soon_threadsafe()`, which exists because `call_soon()` is not thread-safe ✅[^asyncio-eventloop], or submit a coroutine with `asyncio.run_coroutine_threadsafe()`, which returns a `concurrent.futures.Future` ✅[^asyncio-task].
- Each task runs in a copy of the context that was current when it was created ✅[^asyncio-task], and `asyncio.to_thread()` propagates the current context to the worker thread ✅[^asyncio-task]. A `ContextVar` therefore follows a request through tasks and threads ✅[^contextvars], while `threading.local` belongs to the thread, which all tasks of one loop share.

### 3.8 Signals belong to the main thread
Python runs signal handlers only in the main thread of the main interpreter, and only that thread may install a new handler ✅[^signal]. `asyncio` adds `loop.add_signal_handler()` to run a callback on the loop when a signal arrives ✅[^asyncio-eventloop].

## 4. Worked examples

### 4.1 Threads, on both builds

`python3.15 -I sync_threads.py`, then `python3.15t -I sync_threads.py`:

```python
"""Thread synchronization probes for python/concurrency/synchronization-deep-dive.md.
Run on both builds: run.sh python3.15 sync_threads.py "" ; run.sh python3.15t sync_threads.py _ft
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
```

Default build:

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: True

== TH1 check-then-act: one-time initialization without and with a lock
lock=False create() ran 8 times for 8 threads
lock=True  create() ran 1 times for 8 threads

== TH1b single operations vs a compound update, 4 threads x 100,000, five trials
trial 1: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 400000 of 400000
trial 2: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 400000 of 400000
trial 3: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 400000 of 400000
trial 4: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 400000 of 400000
trial 5: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 400000 of 400000

== TH1c the same compound update with the switch interval cut from 5 ms to 1 microsecond, three trials
trial 1: d[k] = d.get(k, 0) + 1: 161106 of 400000
trial 2: d[k] = d.get(k, 0) + 1: 164684 of 400000
trial 3: d[k] = d.get(k, 0) + 1: 159740 of 400000
switch interval restored to 0.005 s

== TH2 Condition: a bounded buffer, and the lost wake-up
consumed in order: True | largest buffer seen: 3
plain wait() after the notify: returned False after 0.50 s | wait_for(predicate): True after 0.00 s

== TH3 Semaphore caps concurrency; BoundedSemaphore catches an extra release
most connections in use at once: 3
Semaphore(3) after an extra release: value 4
BoundedSemaphore(3).release(): ValueError: Semaphore released too many times

== TH4 stop a worker with an Event
worker ticked 5 times; joined 0.000 s after stop.set(); alive: False

== TH5 Barrier: phases, an action per phase, and a broken barrier
2 actions; all phase-1 steps before the first action: True
2 of 3 parties: ['BrokenBarrierError', 'BrokenBarrierError'] | broken: True

== TH6 deadlock: opposite lock order, detected with acquire(timeout=)
opposite order: ['T1 timed out', 'T2 timed out']
same order    : ['T1 ok', 'T2 ok']

== TH7 Lock vs RLock on re-entry; RLock release by another thread
lock   re-acquired by its owner: False
RLock  re-acquired by its owner: True
RLock released by another thread: ['cannot release un-acquired lock']

== TH8 threading.local
[('ana', 'ana'), ('bo', 'bo')] | main still sees: main

== TH9 queues: priority, LIFO, and shutdown (3.13)
PriorityQueue: ['urgent', 'normal', 'low'] | LifoQueue: [3, 2, 1]
processed: [0, 1, 2, 3] | workers ended by: 2 ShutDown exceptions

== TH10 futures: completion order, exceptions, and threading.excepthook
as_completed order: [0.05, 0.1, 0.15]
future.result() re-raised: job 0.01 failed
excepthook saw: ['ZeroDivisionError in report-thread']

== TH11 a readers-writer lock built from Condition
most readers at once: 4 | reader/writer overlaps: 0

== TH12 functools caches under threads
8 threads, one argument: lru_cache body ran 8 times, cached_property body ran 8 times

== TH13 Timer cancelled before it fires
timer fired: False
```

Free-threaded build:

```text
3.15.2 free-threading build (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: False

== TH1 check-then-act: one-time initialization without and with a lock
lock=False create() ran 8 times for 8 threads
lock=True  create() ran 1 times for 8 threads

== TH1b single operations vs a compound update, 4 threads x 100,000, five trials
trial 1: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 111031 of 400000
trial 2: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 125981 of 400000
trial 3: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 120950 of 400000
trial 4: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 120447 of 400000
trial 5: list.append: 400000 of 400000 | d[k] = d.get(k, 0) + 1: 124459 of 400000

== TH1c the same compound update with the switch interval cut from 5 ms to 1 microsecond, three trials
trial 1: d[k] = d.get(k, 0) + 1: 102683 of 400000
trial 2: d[k] = d.get(k, 0) + 1: 122246 of 400000
trial 3: d[k] = d.get(k, 0) + 1: 117571 of 400000
switch interval restored to 0.005 s

== TH2 Condition: a bounded buffer, and the lost wake-up
consumed in order: True | largest buffer seen: 3
plain wait() after the notify: returned False after 0.50 s | wait_for(predicate): True after 0.00 s

== TH3 Semaphore caps concurrency; BoundedSemaphore catches an extra release
most connections in use at once: 3
Semaphore(3) after an extra release: value 4
BoundedSemaphore(3).release(): ValueError: Semaphore released too many times

== TH4 stop a worker with an Event
worker ticked 5 times; joined 0.002 s after stop.set(); alive: False

== TH5 Barrier: phases, an action per phase, and a broken barrier
2 actions; all phase-1 steps before the first action: True
2 of 3 parties: ['BrokenBarrierError', 'BrokenBarrierError'] | broken: True

== TH6 deadlock: opposite lock order, detected with acquire(timeout=)
opposite order: ['T1 timed out', 'T2 ok']
same order    : ['T1 ok', 'T2 ok']

== TH7 Lock vs RLock on re-entry; RLock release by another thread
lock   re-acquired by its owner: False
RLock  re-acquired by its owner: True
RLock released by another thread: ['cannot release un-acquired lock']

== TH8 threading.local
[('ana', 'ana'), ('bo', 'bo')] | main still sees: main

== TH9 queues: priority, LIFO, and shutdown (3.13)
PriorityQueue: ['urgent', 'normal', 'low'] | LifoQueue: [3, 2, 1]
processed: [0, 1, 2, 3] | workers ended by: 2 ShutDown exceptions

== TH10 futures: completion order, exceptions, and threading.excepthook
as_completed order: [0.05, 0.1, 0.15]
future.result() re-raised: job 0.01 failed
excepthook saw: ['ZeroDivisionError in report-thread']

== TH11 a readers-writer lock built from Condition
most readers at once: 4 | reader/writer overlaps: 0

== TH12 functools caches under threads
8 threads, one argument: lru_cache body ran 8 times, cached_property body ran 8 times

== TH13 Timer cancelled before it fires
timer fired: False
```

What it shows ✅[^lab]:
- **TH1** Eight threads that each checked `if "db" not in cache` before creating the client created it 8 times; the same check under a lock created it once.
- **TH1b** In five trials, `list.append` lost nothing on either build. The compound `d[k] = d.get(k, 0) + 1` kept all 400,000 in every trial on the default build, and 111,031 to 125,981 of 400,000 on the free-threaded build.
- **TH1c** With the switch interval at 1 microsecond, the default build kept 161,106, 164,684 and 159,740 of 400,000, and the free-threaded build 102,683, 122,246 and 117,571; the script then restored the interval to 0.005 s.
- **TH2** The bounded buffer never held more than 3 items and delivered all 10 in order; no `wait_for` timed out, so no `TimeoutError` was raised. A plain `wait()` that started after the `notify()` returned `False` after 0.50 s, its full timeout; `wait_for` checked the predicate first and returned at once.
- **TH3** The pool never had more than 3 users; an extra `release()` raised the plain semaphore's value to 4 silently, and `BoundedSemaphore` raised `ValueError: Semaphore released too many times`.
- **TH4** The worker stopped 0.000 s (default build) and 0.002 s (free-threaded build) after `stop.set()`, because it waited on the event instead of sleeping.
- **TH5** The barrier action ran once per phase, after all phase-1 steps; with only 2 of 3 parties, both got `BrokenBarrierError` after the timeout.
- **TH6** With opposite lock orders, `acquire(timeout=0.5)` gave up in both threads on the default build, and in T1 on the free-threaded build, which let T2 finish; with the same order both completed.
- **TH7** A `Lock` could not be re-acquired by its holder, an `RLock` could; releasing an `RLock` from another thread raised `RuntimeError: cannot release un-acquired lock`.
- **TH9** `Queue.shutdown()` ended both workers with `ShutDown` after the four items were processed.
- **TH10** `as_completed` yielded 0.05, 0.1, 0.15 (completion order); `result()` re-raised the job's `ValueError`; a custom `excepthook` received the raw thread's `ZeroDivisionError`.
- **TH11** The `Condition`-based readers–writer lock let 4 readers in at once and never let a writer overlap them; its waits check `wait_for`'s result and raise on a timeout, and none timed out.
- **TH12** Eight threads calling the same cached function at once ran its body 8 times for `lru_cache` and 8 times for `cached_property`.

### 4.2 Processes

`python3.15 -I sync_processes.py` (start method `spawn`):

```python
"""Process synchronization probes for python/concurrency/synchronization-deep-dive.md.
Run: run.sh python3.15 sync_processes.py  (macOS uses the spawn start method: everything runs under the __main__ guard)"""
import multiprocessing as mp, os, sys, time
from multiprocessing import shared_memory
from multiprocessing.managers import SharedMemoryManager

def add_unlocked(v, n):
    for _ in range(n): v.value += 1
def add_locked(v, n):
    for _ in range(n):
        with v.get_lock(): v.value += 1
def write_shared(name):
    shm = shared_memory.SharedMemory(name=name)
    shm.buf[:5] = b"hello"; shm.close()
def put_big(q):
    q.put(b"x" * 10_000_000)
def at_barrier(b, t0, out):
    arrived = time.perf_counter() - t0
    b.wait(timeout=10)
    out.put((round(arrived, 2), round(time.perf_counter() - t0, 2)))
def slow_arrival(b, t0, out, delay):
    time.sleep(delay); at_barrier(b, t0, out)
def echo(conn):
    msg = conn.recv(); conn.send({"echo": msg, "pid_differs": os.getpid() != msg["from"]}); conn.close()

def head(tag): print(f"\n== {tag}", flush=True)

if __name__ == "__main__":
    print(sys.version.split("\n")[0], "| start method:", mp.get_start_method(), "| cpu_count:", os.cpu_count())

    head("PR1 Value: += across 4 processes x 20,000, without and with get_lock(), three trials each")
    for fn in (add_unlocked, add_locked):
        totals = []
        for _ in range(3):
            v = mp.Value("i", 0)
            ps = [mp.Process(target=fn, args=(v, 20_000)) for _ in range(4)]
            [p.start() for p in ps]; [p.join(60) for p in ps]
            totals.append(v.value)
        print(f"{fn.__name__:12s} totals {totals} of 80000")

    # PR2, the cost of a Manager proxy, is timed with repetitions in bench_manager.py

    head("PR3 shared memory: attach by name, then close and unlink")
    shm = shared_memory.SharedMemory(create=True, size=16)
    p = mp.Process(target=write_shared, args=(shm.name,)); p.start(); p.join(30)
    print("parent reads what the child wrote:", bytes(shm.buf[:5]))
    shm.close(); shm.unlink()
    try:
        shared_memory.SharedMemory(name=shm.name)
    except FileNotFoundError:
        print("after unlink, attaching by name: FileNotFoundError")
    with SharedMemoryManager() as smm:
        sl = smm.ShareableList([1, 2.5, "ok", None])
        print("ShareableList:", list(sl), "| released when the manager block ends")

    head("PR4 joining a process before reading its queue")
    q = mp.Queue()
    p = mp.Process(target=put_big, args=(q,)); p.start()
    p.join(timeout=2)
    print("join(timeout=2) before get(): child still alive =", p.is_alive())
    data = q.get(timeout=10); p.join(timeout=10)
    print(f"after get() ({len(data)} bytes): alive = {p.is_alive()}, exit code = {p.exitcode}")

    head("PR5 a Barrier across processes")
    b, out, t0 = mp.Barrier(3), mp.Queue(), time.perf_counter()
    ps = [mp.Process(target=slow_arrival, args=(b, t0, out, d)) for d in (0.0, 0.3, 0.6)]
    [p.start() for p in ps]; res = sorted(out.get(timeout=30) for _ in ps); [p.join(30) for p in ps]
    print("(arrived s, released s):", res)

    head("PR6 a Pipe carries picklable objects between processes")
    parent, child = mp.Pipe()
    p = mp.Process(target=echo, args=(child,)); p.start()
    parent.send({"from": os.getpid(), "items": [1, 2, 3]})
    print(parent.recv(), "|", p.join(30) or p.exitcode)
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | start method: spawn | cpu_count: 8

== PR1 Value: += across 4 processes x 20,000, without and with get_lock(), three trials each
add_unlocked totals [24456, 25970, 22737] of 80000
add_locked   totals [80000, 80000, 80000] of 80000

== PR3 shared memory: attach by name, then close and unlink
parent reads what the child wrote: b'hello'
after unlink, attaching by name: FileNotFoundError
ShareableList: [1, 2.5, 'ok', None] | released when the manager block ends

== PR4 joining a process before reading its queue
join(timeout=2) before get(): child still alive = True
after get() (10000000 bytes): alive = False, exit code = 0

== PR5 a Barrier across processes
(arrived s, released s): [(0.08, 0.7), (0.38, 0.7), (0.68, 0.7)]

== PR6 a Pipe carries picklable objects between processes
{'echo': {'from': 98061, 'items': [1, 2, 3]}, 'pid_differs': True} | 0
```

PR2, the cost of a `Manager` proxy, `python3.15 -I bench_manager.py`, run three times:

```python
"""PR2 for python/concurrency/synchronization-deep-dive.md: one Manager dict update against one locked Value increment.
Same method as bench_perf.py: the two variants run interleaved in 5 rounds; a round keeps the best of 3 timeit repeats.
Run 3 times: run.sh python3.15 bench_manager.py _run1   (then _run2, _run3)"""
import multiprocessing as mp, os, statistics, sys, timeit

def main():
    print(sys.version.split()[0], "| start method:", mp.get_start_method(),
          "| load average at start:", " ".join(f"{x:.2f}" for x in os.getloadavg()))
    with mp.Manager() as m:
        d, v = m.dict(n=0), mp.Value("i", 0)
        def manager_update():                  # a read and a write: two messages to the manager's process
            d["n"] = d["n"] + 1
        def locked_increment():
            with v.get_lock(): v.value += 1
        variants = (("Manager dict update", manager_update, 200), ("Value under get_lock()", locked_increment, 20_000))
        samples = {label: [] for label, _, _ in variants}
        for _ in range(5):
            for label, fn, number in variants:
                samples[label].append(min(timeit.repeat(fn, number=number, repeat=3)) / number)
    for label, _, number in variants:
        xs = samples[label]
        print(f"{label:24s} min {min(xs) * 1e6:8.2f} us | median {statistics.median(xs) * 1e6:8.2f} us per operation ({number:,} calls x 3 repeats x 5 rounds)")
    ratio = statistics.median(samples[variants[0][0]]) / statistics.median(samples[variants[1][0]])
    print(f"median Manager update / median locked increment: {ratio:.0f}")
    print("load average at end:", " ".join(f"{x:.2f}" for x in os.getloadavg()))

if __name__ == "__main__":
    main()
```

```text
3.15.2 | start method: spawn | load average at start: 3.63 5.44 7.49
Manager dict update      min    23.57 us | median    24.70 us per operation (200 calls x 3 repeats x 5 rounds)
Value under get_lock()   min     0.84 us | median     0.84 us per operation (20,000 calls x 3 repeats x 5 rounds)
median Manager update / median locked increment: 29
load average at end: 3.63 5.44 7.49
```

```text
3.15.2 | start method: spawn | load average at start: 3.63 5.44 7.49
Manager dict update      min    32.85 us | median    43.93 us per operation (200 calls x 3 repeats x 5 rounds)
Value under get_lock()   min     0.84 us | median     0.84 us per operation (20,000 calls x 3 repeats x 5 rounds)
median Manager update / median locked increment: 52
load average at end: 3.63 5.44 7.49
```

```text
3.15.2 | start method: spawn | load average at start: 3.63 5.44 7.49
Manager dict update      min    34.46 us | median    34.99 us per operation (200 calls x 3 repeats x 5 rounds)
Value under get_lock()   min     0.83 us | median     0.84 us per operation (20,000 calls x 3 repeats x 5 rounds)
median Manager update / median locked increment: 42
load average at end: 3.63 5.44 7.49
```

What it shows ✅[^lab]:
- **PR1** In three trials, unlocked `v.value += 1` from 4 processes kept 24,456, 25,970 and 22,737 of 80,000 increments; under `get_lock()` all 80,000 every time.
- **PR2** One update through a `Manager` dict, `d["n"] = d["n"] + 1` (two proxy calls), took a median 24.70, 43.93 and 34.99 µs (microseconds) in the three runs, against 0.84 µs for a locked `Value` increment: 29 to 52 times as long.
- **PR3** The child wrote `hello` into a block it attached by name; after `unlink()` the name no longer existed.
- **PR4** A child that had put 10 MB on a queue was still alive after `join(timeout=2)`; once the parent read the item, it exited with code 0.
- **PR5** Three processes arriving at 0.08, 0.38 and 0.68 s all left the barrier at 0.7 s.

### 4.3 asyncio

`python3.15 -I sync_asyncio.py`:

```python
"""asyncio synchronization and thread-bridging probes for python/concurrency/synchronization-deep-dive.md.
Run: run.sh python3.15 sync_asyncio.py"""
import asyncio, contextvars, os, signal, sys, threading, time

def head(tag): print(f"\n== {tag}", flush=True)

async def as1_event():
    head("AS1 Event: one signal releases every waiting task")
    go, started, t0 = asyncio.Event(), [], time.perf_counter()
    async def runner(i):
        await go.wait(); started.append((i, round(time.perf_counter() - t0, 2)))
    tasks = [asyncio.create_task(runner(i)) for i in range(5)]
    await asyncio.sleep(0.2); go.set(); await asyncio.gather(*tasks)
    print("all 5 started at:", sorted({t for _, t in started}))

async def as2_condition():
    head("AS2 Condition.wait_for: wait until the state is right")
    cond, stock, log = asyncio.Condition(), [], []
    async def consumer():
        async with cond:
            await cond.wait_for(lambda: len(stock) >= 3); log.append(f"took {stock[:3]}")
    async def producer():
        for i in range(3):
            await asyncio.sleep(0.05)
            async with cond:
                stock.append(i); log.append(f"put {i}"); cond.notify_all()
    await asyncio.gather(consumer(), producer())
    print(log)

async def as3_semaphores():
    head("AS3 Semaphore caps concurrency; BoundedSemaphore catches an extra release")
    sem, active, peak = asyncio.Semaphore(2), [0], [0]
    async def fetch():
        async with sem:
            active[0] += 1; peak[0] = max(peak[0], active[0]); await asyncio.sleep(0.05); active[0] -= 1
    await asyncio.gather(*(fetch() for _ in range(6)))
    print("most fetches at once:", peak[0])
    try:
        asyncio.BoundedSemaphore(2).release()
    except ValueError as e:
        print("BoundedSemaphore(2).release(): ValueError:", e)

async def as4_barrier():
    head("AS4 Barrier (3.11)")
    bar, log = asyncio.Barrier(3), []
    async def step(name, delay):
        await asyncio.sleep(delay); log.append(f"{name} arrived"); await bar.wait(); log.append(f"{name} passed")
    await asyncio.gather(step("a", 0.0), step("b", 0.05), step("c", 0.1))
    print(log)

async def as5_queue_shutdown():
    head("AS5 Queue.shutdown (3.13) ends the consumers")
    q, done = asyncio.Queue(), []
    async def consumer(name):
        while True:
            try:
                item = await q.get()
            except asyncio.QueueShutDown:
                done.append(f"{name}: QueueShutDown"); return
            done.append(f"{name}: {item}"); q.task_done()
    workers = [asyncio.create_task(consumer(n)) for n in ("w1", "w2")]
    for i in range(4): await q.put(i)
    await q.join(); q.shutdown(); await asyncio.gather(*workers)
    print(sorted(done))

async def as6_threads():
    head("AS6 waking the loop from another thread: unsafe call vs call_soon_threadsafe")
    loop = asyncio.get_running_loop()
    for mode in ("direct", "threadsafe"):
        fut = loop.create_future()
        def resolve():
            time.sleep(0.05)
            if mode == "direct": fut.set_result(time.perf_counter())       # wrong: not thread-safe
            else: loop.call_soon_threadsafe(fut.set_result, time.perf_counter())
        threading.Thread(target=resolve).start()
        try:
            sent = await asyncio.wait_for(fut, timeout=2)
            print(f"{mode:10s}: woke {time.perf_counter() - sent:.3f} s after the thread resolved the future")
        except TimeoutError:
            print(f"{mode:10s}: the waiting task did not wake within 2 s")
    async def compute(x):
        await asyncio.sleep(0.01); return x * 2
    result = []
    t = threading.Thread(target=lambda: result.append(asyncio.run_coroutine_threadsafe(compute(21), loop).result(timeout=5)))
    t.start()
    while t.is_alive(): await asyncio.sleep(0.01)
    print("run_coroutine_threadsafe from a thread returned:", result)

request_id = contextvars.ContextVar("request_id", default="-")
tl = threading.local()
async def as7_context():
    head("AS7 threading.local is shared by tasks on one thread; ContextVar is per task")
    seen = []
    async def handle(rid):
        tl.rid = rid; request_id.set(rid)
        await asyncio.sleep(0.01 * (3 - int(rid[-1])))      # let the other tasks run in between
        in_thread = await asyncio.to_thread(request_id.get)
        seen.append((rid, tl.rid, request_id.get(), in_thread))
    await asyncio.gather(*(handle(f"req{i}") for i in (1, 2)))
    for rid, local_val, ctx_val, thread_val in sorted(seen):
        print(f"{rid}: threading.local={local_val} ContextVar={ctx_val} ContextVar in to_thread={thread_val}")

async def as8_cancel_waiting():
    head("AS8 cancelling a task that waits for a lock leaves the lock consistent")
    lock = asyncio.Lock()
    async def holder():
        async with lock: await asyncio.sleep(0.1)
    async def waiter():
        async with lock: return "got it"
    h = asyncio.create_task(holder()); await asyncio.sleep(0)
    w = asyncio.create_task(waiter()); await asyncio.sleep(0.01)
    w.cancel()
    try:
        await w
    except asyncio.CancelledError:
        print("waiter cancelled; lock still held by holder:", lock.locked())
    await h
    print("after holder finished: locked =", lock.locked(), "| a new waiter gets it:", await asyncio.wait_for(waiter(), 1))

async def as9_signals():
    head("AS9 signal handlers run in the main thread")
    loop, got = asyncio.get_running_loop(), asyncio.Event()
    loop.add_signal_handler(signal.SIGUSR1, lambda: (print("SIGUSR1 handled in", threading.current_thread().name), got.set()))
    os.kill(os.getpid(), signal.SIGUSR1)
    await asyncio.wait_for(got.wait(), 2); loop.remove_signal_handler(signal.SIGUSR1)
    errs = []
    def from_thread():
        try:
            signal.signal(signal.SIGUSR2, lambda *a: None)
        except ValueError as e:
            errs.append(str(e))
    t = threading.Thread(target=from_thread); t.start(); t.join(5)
    print("signal.signal() from another thread: ValueError:", errs)

async def main():
    print(sys.version.split("\n")[0], "| GIL enabled:", sys._is_gil_enabled())
    for step in (as1_event, as2_condition, as3_semaphores, as4_barrier, as5_queue_shutdown, as6_threads, as7_context, as8_cancel_waiting, as9_signals):
        await step()
asyncio.run(main())
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL enabled: True

== AS1 Event: one signal releases every waiting task
all 5 started at: [0.2]

== AS2 Condition.wait_for: wait until the state is right
['put 0', 'put 1', 'put 2', 'took [0, 1, 2]']

== AS3 Semaphore caps concurrency; BoundedSemaphore catches an extra release
most fetches at once: 2
BoundedSemaphore(2).release(): ValueError: BoundedSemaphore released too many times

== AS4 Barrier (3.11)
['a arrived', 'b arrived', 'c arrived', 'c passed', 'a passed', 'b passed']

== AS5 Queue.shutdown (3.13) ends the consumers
['w1: 0', 'w1: 1', 'w1: 2', 'w1: 3', 'w1: QueueShutDown', 'w2: QueueShutDown']

== AS6 waking the loop from another thread: unsafe call vs call_soon_threadsafe
direct    : woke 1.951 s after the thread resolved the future
threadsafe: woke 0.000 s after the thread resolved the future
run_coroutine_threadsafe from a thread returned: [42]

== AS7 threading.local is shared by tasks on one thread; ContextVar is per task
req1: threading.local=req2 ContextVar=req1 ContextVar in to_thread=req1
req2: threading.local=req2 ContextVar=req2 ContextVar in to_thread=req2

== AS8 cancelling a task that waits for a lock leaves the lock consistent
waiter cancelled; lock still held by holder: True
after holder finished: locked = False | a new waiter gets it: got it

== AS9 signal handlers run in the main thread
SIGUSR1 handled in MainThread
signal.signal() from another thread: ValueError: ['signal only works in main thread of the main interpreter']
```

What it shows ✅[^lab]:
- **AS1–AS5** One `Event.set()` released 5 tasks at 0.2 s; `Condition.wait_for` waited until 3 items existed; the semaphore kept 2 fetches at most; `BoundedSemaphore` caught the extra release; `Queue.shutdown()` ended both consumers.
- **AS6** A future resolved directly from another thread woke its task 1.951 s later, when an unrelated timer happened to wake the loop; resolved through `call_soon_threadsafe` it woke at once. `run_coroutine_threadsafe` returned 42 to the thread.
- **AS7** Two tasks on one thread overwrote each other's `threading.local` value (`req1` read `req2`), while each kept its own `ContextVar`, which also reached `to_thread`.
- **AS8** Cancelling a task waiting for a lock did not disturb the holder; after the holder finished, the lock was free for the next waiter.
- **AS9** The `SIGUSR1` handler ran in `MainThread`; `signal.signal()` from another thread raised `ValueError: signal only works in main thread of the main interpreter`.

### 4.4 Load during the runs

The 1-minute, 5-minute and 15-minute load averages, logged before and after each run:

```text
sync_processes.py python3.15 start 09:45:38 load averages: 3.92 5.56 7.56
sync_processes.py python3.15 end   09:45:44 load averages: 3.63 5.44 7.49
bench_manager.py python3.15 start 09:45:44 load averages: 3.63 5.44 7.49
bench_manager.py python3.15 end   09:45:44 load averages: 3.63 5.44 7.49
bench_manager.py python3.15 start 09:45:44 load averages: 3.63 5.44 7.49
bench_manager.py python3.15 end   09:45:45 load averages: 3.63 5.44 7.49
bench_manager.py python3.15 start 09:45:45 load averages: 3.63 5.44 7.49
bench_manager.py python3.15 end   09:45:46 load averages: 3.63 5.44 7.49
sync_asyncio.py python3.15 start 09:48:42 load averages: 5.20 5.10 6.94
sync_asyncio.py python3.15 end   09:48:46 load averages: 5.02 5.07 6.92
sync_threads.py python3.15 start 10:15:44 load averages: 10.10 7.19 6.47
sync_threads.py python3.15 end   10:15:47 load averages: 9.85 7.18 6.47
sync_threads.py python3.15t start 10:15:47 load averages: 9.85 7.18 6.47
sync_threads.py python3.15t end   10:15:50 load averages: 9.22 7.10 6.44
```

## 5. Reference & invariants

| Invariant | Evidence |
|---|---|
| Every read-modify-write or check-then-act on shared state needs one lock held across all its steps, on both builds | §3.1 ✅[^faq-library] ✅[^threadsafety], §4.1 TH1, TH1b, TH1c ✅[^lab] |
| A condition wait always re-checks its predicate (`wait_for`), because a notify is not stored | §3.2 ✅[^threading], §4.1 TH2 ✅[^lab] |
| Locks taken together are always taken in one global order; blocking acquisitions in risky code carry a timeout | §4.1 TH6 ✅[^lab] |
| A queue makes its own `put` and `get` safe, not the objects passed through it or other shared state; `shutdown()` ends consumers cleanly (3.13) | §3.4 ✅[^queue] |
| Process-shared values need their lock taken explicitly; `Manager` proxies are slower than shared memory | §3.6 ✅[^multiprocessing], §4.2 PR1, PR2 ✅[^lab] |
| Shared memory is closed by every user and unlinked by exactly one (on POSIX systems) | §3.6 ✅[^shared-memory] |
| A process's queue is drained before the process is joined | §3.6 ✅[^multiprocessing], §4.2 PR4 ✅[^lab] |
| An event loop is touched from other threads only through `call_soon_threadsafe` or `run_coroutine_threadsafe` | §3.7 ✅[^asyncio-eventloop], §4.3 AS6 ✅[^lab] |
| Per-request state in `asyncio` code lives in a `ContextVar`, not in `threading.local` | §3.7 ✅[^contextvars], §4.3 AS7 ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief | What happens instead | Where |
|---|---|---|
| "The GIL makes my code thread-safe" | Only single operations are atomic; check-then-act raced on both builds (8 creations), and compound updates lost increments in every free-threaded trial, and on the default build once threads switched more often | §4.1 TH1, TH1b, TH1c |
| "No test ever failed, so the counter is fine" | Five default-build trials lost nothing, yet the same code lost 58.8% to 60.1% once the switch interval was cut to 1 microsecond, and every free-threaded trial lost 68.5% to 72.2%: a race that does not show up is still a race | §4.1 TH1b, TH1c |
| "`notify()` before `wait()` is harmless" | The notify is lost; a plain `wait()` sleeps until its timeout or forever | §4.1 TH2 |
| "An extra `release()` is harmless" | A plain semaphore grows silently and admits more users than the resource has; only `BoundedSemaphore` notices | §4.1 TH3 |
| "`lru_cache` and `cached_property` compute once" | Under concurrent first calls both computed 8 times; since 3.12 `cached_property` has no lock | §4.1 TH12; `python/iteration-and-functional/decorators-and-functools.md` |
| "A `Manager` dict is a shared dict" | It is a proxy to a server process; an update cost 29 to 52 times a locked `Value` increment, and a read-then-write through it is two separate calls | §4.2 PR2 |
| "`join()` then `get()` is the natural order" | A child with unread queue items may never exit; read first, then join | §4.2 PR4 |
| "`asyncio.Lock` or a future can be used from a thread" | Calls from other threads are not thread-safe; the loop may not wake (1.951 s late in the lab) | §4.3 AS6 |
| "`threading.local` is fine in async code" | All tasks of a loop share the thread, so they share its locals | §4.3 AS7 |

Limits of this lab: one machine; five trials for TH1b, three for TH1c and PR1, three runs of the `Manager` timing, and one run for every other example. Races are probabilistic: the exact lost counts will differ between runs and machines, and a trial can lose nothing, so the probes establish that updates can be lost, not how many. Windows was not tested (its default start method is also `spawn`); signal behaviour on Windows differs and is documented separately in the `signal` module.

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- Lab: CPython 3.15.2, `python3.15 -I` and `python3.15t -I`, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), 2026-12-01, one run at a time at 1-minute load averages of 3.63 to 10.10 (§4.4); scripts `sync_threads.py` (both builds), `sync_processes.py`, `bench_manager.py` (three runs) and `sync_asyncio.py` with their outputs in §4. Rank 1 (primary measurement). Backs: Summary, §2–§5. [^lab]
- [threading — Thread-based parallelism](https://docs.python.org/3/library/threading.html) — Python Software Foundation, living. Rank 1. Backs: §2.1, §3.2, §3.3, §3.5, §5. [^threading]
- [Library and Extension FAQ](https://docs.python.org/3/faq/library.html) — Python Software Foundation, living. Rank 1. Backs: §3.1 (which operations are atomic under the GIL), §5. [^faq-library]
- [queue — A synchronized queue class](https://docs.python.org/3/library/queue.html) — Python Software Foundation, living. Rank 1. Backs: §2.1, §3.4, §5. [^queue]
- [Thread Safety Guarantees](https://docs.python.org/3/library/threadsafety.html) — Python Software Foundation, living. Rank 1. Backs: §3.1 (free-threaded build), §5. [^threadsafety]
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html) — Python Software Foundation, living. Rank 1. Backs: §3.1. [^free-threading]
- [concurrent.futures — Launching parallel tasks](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living. Rank 1. Backs: §3.5. [^futures]
- [multiprocessing — Process-based parallelism](https://docs.python.org/3/library/multiprocessing.html) — Python Software Foundation, living. Rank 1. Backs: §2.1, §3.6, §5. [^multiprocessing]
- [multiprocessing.shared_memory — Shared memory for direct access across processes](https://docs.python.org/3/library/multiprocessing.shared_memory.html) — Python Software Foundation, living. Rank 1. Backs: §3.6, §5. [^shared-memory]
- [Synchronization Primitives](https://docs.python.org/3/library/asyncio-sync.html) — Python Software Foundation, living. Rank 1. Backs: §1, §2.1, §3.7. [^asyncio-sync]
- [Queues](https://docs.python.org/3/library/asyncio-queue.html) — Python Software Foundation, living. Rank 1. Backs: §3.4. [^asyncio-queue]
- [Event loop](https://docs.python.org/3/library/asyncio-eventloop.html) — Python Software Foundation, living. Rank 1. Backs: §3.7, §3.8, §5. [^asyncio-eventloop]
- [Coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html) — Python Software Foundation, living. Rank 1. Backs: §3.7. [^asyncio-task]
- [contextvars — Context Variables](https://docs.python.org/3/library/contextvars.html) — Python Software Foundation, living. Rank 1. Backs: §3.7, §5. [^contextvars]
- [signal — Set handlers for asynchronous events](https://docs.python.org/3/library/signal.html) — Python Software Foundation, living. Rank 1. Backs: §3.8. [^signal]

## Related
- `python/concurrency/synchronization-primitives.md` — how to choose and combine the primitives (synthesized from this notebook).
- `python/best-practices/concurrency-and-synchronization.md` — the practices, `PY-K`.
- `python/concurrency/threads-processes-and-the-gil.md` — the GIL, threads, processes, executors and the free-threaded build.
- `python/concurrency/asyncio-coroutines-and-tasks.md` — coroutines, tasks, cancellation and timeouts.
- `concurrency/shared-state-and-data-races.md` — data races across languages.
