---
schema: deep-dive/v1
topic: python/concurrency
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), Homebrew, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), lab of 2026-12-01 and re-runs of 2026-12-02", "CPython 3.15.2 default build in the python:3.15.2-slim container (Linux aarch64, start method forkserver), re-runs of 2026-12-02", "CPython 3.15.2 free-threaded build (python3.15t, built from source) in a python:3.15.2-slim based container, Linux x86-64 (Intel Core i7-10750H, Docker Desktop on Windows 11), re-run of 2026-12-02", "Both builds of CPython 3.15.2 in Linux x86-64 containers pinned to 8 virtual CPUs on the same laptop, quiet-pass timings of 2026-12-02", "Both python.org builds natively on Windows 11 x64, same laptop, quiet pass and race re-check of 2026-12-03", "CPython 3.15.2 default build (python.org `python` NuGet package) and free-threaded build (python.org `python-freethreaded` NuGet package), Windows 11 x64 native (start method spawn, ProactorEventLoop), same laptop, 2026-12-02 evening, two runs on a loaded machine", "Python 3.15 documentation (threading, queue, concurrent.futures, multiprocessing, asyncio, contextvars, signal, thread safety, free threading) as served on 2026-12-01"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: python/concurrency/synchronization-primitives.md, on: 2026-12-03 }
  - { path: python/best-practices/concurrency-and-synchronization.md, on: 2026-12-03 }
tags: [python, concurrency, synchronization, threading, lock, rlock, condition, semaphore, boundedsemaphore, event, barrier, queue, shutdown, deadlock, readers-writer, multiprocessing, value, manager, shared-memory, asyncio, call-soon-threadsafe, run-coroutine-threadsafe, contextvars, signals, free-threading]
ranked-sources: true
---

# Synchronization in Python, measured: threads, processes and asyncio

## Summary
**TL;DR:** Synchronization is how concurrent code agrees on who may touch shared state when. Python has three families of tools, one per way of running things at once (threads, processes, `asyncio` tasks), with nearly the same names and different rules, and the lab ran 30 small examples of them on CPython 3.15.2 (15 with threads, 6 with processes, 9 with `asyncio`). Without the right primitive, work was lost or delayed: a compound dictionary update from 4 threads lost 68.5% to 72.2% of 400,000 increments in every trial on the free-threaded build, and on the default build none in five trials but 58.8% to 60.1% once threads were switched every microsecond ✅[^lab]. The clean default-build trials were too short to show the race, not protected by the GIL: with 1,000,000 updates per thread at the default switch interval every re-run trial lost 29% to 70% ✅[^rerun]. In the first lab, `v.value += 1` from 4 processes kept 22,737 to 25,970 of 80,000; a future resolved from another thread woke its waiting task 1.951 s late, where `call_soon_threadsafe` woke it at once; and a plain `Condition.wait()` called after the `notify()` waited its full 0.5 s timeout ✅[^lab].
**Use this when:** you share data between threads, processes or tasks; choose between a lock, a condition, a semaphore, an event, a barrier or a queue; connect threads to an event loop; or move threaded code to the free-threaded build.
**Not this doc:** the global interpreter lock (GIL), `Thread`, `join`, daemon threads, start methods, executors and subinterpreters → `python/concurrency/threads-processes-and-the-gil.md`; coroutines, tasks, `TaskGroup`, timeouts and `to_thread` basics → `python/concurrency/asyncio-coroutines-and-tasks.md`; data races in any language → `concurrency/shared-state-and-data-races.md`.
**Depth:** the three families side by side; why a short test hides lost updates on the default build; how each primitive works and what it guarantees, with its source; a check-then-act race, lost updates on both builds, a bounded buffer, a lost wake-up, connection pools, shutdown with an event, barriers that break, a deadlock caught by a timeout, re-entrant locks, thread-local data, priority queues and queue shutdown, futures and `excepthook`, a readers–writer lock, caches under threads, shared values, manager proxies, shared memory, the queue-join deadlock, a cross-process barrier, pipes, every `asyncio` primitive, waking a loop from a thread, context variables, cancellation of a waiter, and signals; with every script and its output on both builds where threads are involved, and the re-runs of 2026-12-02 (§4.5), including a free-threaded run on Linux x86-64 and native Windows runs on both builds.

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
- On 2026-12-02 a review re-ran every script, on the same Mac with the same two builds and in the `python:3.15.2-slim` container (Linux, default build only, start method `forkserver`), and added the probes RR1 to RR8 in §4.5: longer and repeated race trials, statements with and without a call between their read and their write, context variables in threads, writer starvation, the `AS6` timeout, and `multiprocessing.BoundedSemaphore` on macOS. A later check the same day added RR6b to RR8b: a writer-preferring lock, a wake-up with no timer pending, and `BoundedSemaphore` start values 1 to 3 ✅[^rerun].
- Also on 2026-12-02, the free-threaded runs (`sync_threads.py`, RR1 to RR7b except RR7, RR8b and the pipeline of `python/concurrency/synchronization-primitives.md`) were repeated with a free-threaded `python3.15t` built from the 3.15.2 source in a container based on `python:3.15.2-slim`, on Linux x86-64: an Intel Core i7-10750H laptop under Docker Desktop on Windows 11, while the Mac is arm64. The image recipe and the runner are in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2; the results are at the end of §4.5 ✅[^lab-ft-linux].
- A quiet pass on the same laptop later that day timed the thread examples whose output carries a time (TH4, RR6, RR6b, RR7b and the pipeline) on both builds, 3 runs each, with nothing else running and each container pinned to 8 virtual CPUs; it also repeated TH1b, TH1c and TH6 on the default build there. Method and runner in the same §2.2, results at the end of §4.5 ✅[^quiet-x86].
- Late on 2026-12-02 every script of §4.1 to §4.3 and §4.5 ran natively on Windows 11 x64 on the same laptop with the python.org builds of CPython 3.15.2: `sync_processes.py`, `sync_asyncio.py` and RR7 on the default build only, the thread examples (`sync_threads.py`, RR1 to RR6b, RR7b, RR8, RR8b and the pipeline) on both builds. The default build came from the `python` NuGet package, the free-threaded build from the `python-freethreaded` NuGet package. Each ran with `-I`, one at a time, twice, through the runner printed in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2; the results are at the end of §4.5. Other agents' work kept the Windows CPU use at 34.8% to 100% (mostly 100%), so no timing from these runs is compared ✅[^lab-win-native]. The timed examples then ran natively in a quiet pass on 2026-12-03, 3 runs per build, each limited to 8 logical CPUs and started below 15% Windows CPU use, and RR1 to RR4 and RR7b ran once more on the quiet machine; results at the end of §4.5 ✅[^quiet-win].

### 2.3 Where the findings went

This notebook is synthesized into `python/concurrency/synchronization-primitives.md` (how the primitives work and how to choose) and `python/best-practices/concurrency-and-synchronization.md` (the practices, `PY-K`).

## 3. How it works

### 3.1 The GIL does not make compound operations atomic
1. Under the GIL a single operation on a built-in type, such as `L.append(x)`, is atomic, while `i = i+1` and `D[x] = D[x] + 1` are not; the documentation's advice is "When in doubt, use a mutex!" ✅[^faq-library]. On the free-threaded build single operations on built-in types stay safe through internal locks and read-modify-write sequences are still not atomic ✅[^threadsafety], and its guide recommends `threading.Lock` over relying on those internal locks ✅[^free-threading].
2. In five trials, `list.append` from 4 threads kept all 400,000 items every time on both builds. `d[k] = d.get(k, 0) + 1` lost nothing on the default build, and 274,019 to 288,969 of 400,000 in every trial on the free-threaded build ✅[^lab]: 400,000 − 125,981 = 274,019, which is 68.5%; 400,000 − 111,031 = 288,969, which is 72.2%.
3. Python switches threads only between bytecode instructions, and `sys.setswitchinterval()` sets how often it offers to switch ✅[^faq-library]. In 3.15 the default build checks for a pending switch only at some instructions: function entry (`RESUME`, except when resuming after `await` or `yield from`), loop back-edges (`JUMP_BACKWARD`) and the end of most calls to C functions (`CALL`); `CALL_LIST_APPEND`, `CALL_LEN` and `CALL_ISINSTANCE` do not check, and a call to a Python function checks at that function's `RESUME` ✅[^bytecodes]. With the interval cut from 5 ms to 1 microsecond (TH1c), the same update lost 235,316 to 240,260 of 400,000 on the default build in three trials, 58.8% to 60.1% ✅[^lab].
4. The clean default-build trials of TH1b do not show that the GIL protects the update; the test was too short to show the race. One thread's 100,000 updates took 4.5 to 5.5 ms, about one 5 ms switch interval, so the threads barely overlapped; a re-run of the same script on the same interpreter lost updates in 2 of 5 trials (305,843 and 379,531 kept), and none in 40 further trials (4 more runs of the script, and 20 trials of the same loop in RR4). With 1,000,000 updates per thread at the default interval, all 15 trials (one run on the Mac, two in the container) lost 29% to 70%: they kept 1,181,449 to 2,824,497 of 4,000,000 ✅[^rerun]. On an x86-64 laptop, where one thread's 100,000 updates took 9.7 to 15.1 ms, two to three switch intervals, the unchanged TH1b test lost updates on the default build in 10 of 15 trials ✅[^quiet-x86]. Natively on Windows on the same laptop, one thread's 100,000 updates took 6.22 to 8.83 ms, and TH1b lost nothing in 35 quiet trials, while the 1-microsecond interval still lost updates in every trial ✅[^quiet-win].
5. Whether a given statement loses updates on the default build depends on where the interpreter can switch, not on a guarantee. `d[k] = d[k] + 1` and `d[k] += 1` have no call between their read and their write, and on the default build kept every update in the re-runs: both at a 1-microsecond interval (RR3), and the first form, as `box["n"] = box["n"] + 1`, also with 100,000 and 1,000,000 updates per thread at the default interval (RR2). `d[k] = d.get(k, 0) + 1`, whose `get()` call ends just before the write, lost updates in the same tests ✅[^rerun]. All of these are read-modify-write sequences that the documentation says are not atomic ✅[^faq-library] ✅[^threadsafety], so they need a lock. The free-threaded build, not a shorter switch interval, made all three forms lose updates in every trial ✅[^rerun].
6. Sharing one iterator between threads is not thread-safe on the free-threaded build: threads may see items twice or not at all ✅[^free-threading].

### 3.2 `Condition`: a lock plus a waiting room
1. A thread must hold the condition's lock to call `wait()`; otherwise `RuntimeError` ✅[^threading].
2. `wait()` releases the lock, sleeps until `notify()`/`notify_all()` or the timeout, then re-acquires the lock before returning ✅[^threading].
3. A notify reaches only threads already waiting. So the waiting code must test the state it needs, in a loop: the documentation writes it as `while not predicate(): cv.wait()`, which `wait_for(predicate)` does for you ✅[^threading]. With a timeout, `wait_for` returns the predicate's last value, which evaluates to false if the time ran out ✅[^threading], so the caller must check it before changing the state.

### 3.3 Semaphores, events and barriers
- A semaphore keeps a counter: `acquire()` decrements it and blocks at zero, `release()` increments it; `BoundedSemaphore` raises `ValueError` when a release would push the counter above its start value ✅[^threading]. `multiprocessing.BoundedSemaphore` cannot make that check on macOS when its start value is above 1. The documentation calls it indistinguishable from `Semaphore` there, because `sem_getvalue()` is not implemented ✅[^multiprocessing], and without `sem_getvalue()` CPython checks only a start value of 1 ✅[^mp-semaphore]. On the lab Mac an extra release of `BoundedSemaphore(2)` or `BoundedSemaphore(3)` raised nothing, while `BoundedSemaphore(1)`, and every bounded semaphore in the Linux container, raised `ValueError` ✅[^rerun]. Windows checks every start value: `BoundedSemaphore` passes its start value as the maximum ✅[^mp-synchronize], the Windows code creates the semaphore with that maximum through `CreateSemaphore`, and a release past it fails in `ReleaseSemaphore` with `ERROR_TOO_MANY_POSTS`, which CPython turns into the same `ValueError` ✅[^mp-semaphore]; natively on Windows, start values 1 to 3 all raised it on both builds ✅[^lab-win-native].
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
- `asyncio` primitives ✅[^asyncio-sync] and futures ✅[^asyncio-future] are not thread-safe, like almost all `asyncio` objects ✅[^asyncio-dev]. From another thread, schedule work on the loop with `loop.call_soon_threadsafe()`, which exists because `call_soon()` is not thread-safe ✅[^asyncio-eventloop], or submit a coroutine with `asyncio.run_coroutine_threadsafe()`, which returns a `concurrent.futures.Future` ✅[^asyncio-task].
- Each task runs in a copy of the context that was current when it was created ✅[^asyncio-task], and `asyncio.to_thread()` propagates the current context to the worker thread ✅[^asyncio-task]. A `ContextVar` therefore follows a request through its tasks and into `asyncio.to_thread()` calls. Each thread has its own stack of contexts, so across threads a `ContextVar` behaves much like `threading.local` ✅[^contextvars]. Whether a new `threading.Thread` starts with a copy of the context of the thread that called its `start()` depends on `sys.flags.thread_inherit_context`, which is on by default only on the free-threaded build; on the default build a new thread starts with an empty context ✅[^free-threading]. With the default flags, `loop.run_in_executor()` and a plain `threading.Thread` saw the variable's default value on the default build, and on the free-threaded build a reused pool worker kept the first request's value ✅[^rerun]. `threading.local` belongs to the thread, which all tasks of one loop share.

### 3.8 Signals belong to the main thread
Python runs signal handlers only in the main thread of the main interpreter, and only that thread may install a new handler ✅[^signal]. On Unix, `asyncio` adds `loop.add_signal_handler()` to run a callback on the loop when a signal arrives ✅[^asyncio-eventloop]; no Windows event loop supports it ✅[^asyncio-platforms]. On Windows `signal.signal()` accepts only `SIGABRT`, `SIGFPE`, `SIGILL`, `SIGINT`, `SIGSEGV`, `SIGTERM` and `SIGBREAK`, and `SIGUSR1` exists only on Unix ✅[^signal]. Natively on Windows, `signal.SIGUSR1` was missing, `loop.add_signal_handler()` raised `NotImplementedError` on the default `ProactorEventLoop`, and a `SIGINT` handler installed with `signal.signal()` ran in the main thread, while installing one from another thread raised `ValueError` as on macOS ✅[^lab-win-native].

## 4. Worked examples

### 4.1 Threads, on both builds

`python3.15 -I sync_threads.py`, then `python3.15t -I sync_threads.py`:

```python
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
- **TH1b** In five trials, `list.append` lost nothing on either build. The compound `d[k] = d.get(k, 0) + 1` kept all 400,000 in every trial on the default build, and 111,031 to 125,981 of 400,000 on the free-threaded build. The default-build result reflects a test too short for the threads to interleave, not safety (§3.1, §4.5) ✅[^rerun].
- **TH1c** With the switch interval at 1 microsecond, the default build kept 161,106, 164,684 and 159,740 of 400,000, and the free-threaded build 102,683, 122,246 and 117,571; the script then restored the interval to 0.005 s.
- **TH2** The bounded buffer never held more than 3 items and delivered all 10 in order; no `wait_for` timed out, so no `TimeoutError` was raised. A plain `wait()` that started after the `notify()` returned `False` after 0.50 s, its full timeout; `wait_for` checked the predicate first and returned at once.
- **TH3** The pool never had more than 3 users; an extra `release()` raised the plain semaphore's value to 4 silently, and `BoundedSemaphore` raised `ValueError: Semaphore released too many times`.
- **TH4** The worker stopped 0.000 s (default build) and 0.002 s (free-threaded build) after `stop.set()`, because it waited on the event instead of sleeping.
- **TH5** The barrier action ran once per phase, after all phase-1 steps; with only 2 of 3 parties, both got `BrokenBarrierError` after the timeout.
- **TH6** With opposite lock orders, at least one `acquire(timeout=0.5)` gave up in every run, which let the other thread finish or time out too: here both threads on the default build, and T1 on the free-threaded build. The split comes from timing, not from the build: in 20 re-runs per build (RR4), both threads, only T1 or only T2 timed out on either build ✅[^rerun]. With the same order both completed.
- **TH7** A `Lock` could not be re-acquired by its holder, an `RLock` could; releasing an `RLock` from another thread raised `RuntimeError: cannot release un-acquired lock`.
- **TH9** `Queue.shutdown()` ended both workers with `ShutDown` after the four items were processed.
- **TH10** `as_completed` yielded 0.05, 0.1, 0.15 (completion order); `result()` re-raised the job's `ValueError`; a custom `excepthook` received the raw thread's `ZeroDivisionError`.
- **TH11** The `Condition`-based readers–writer lock let 4 readers in at once and never let a writer overlap them; its waits check `wait_for`'s result and raise on a timeout, and none timed out. The lock prefers readers: while readers keep overlapping, the reader count never reaches 0 and a writer never gets in. In RR6, with 4 readers re-entering every 20 ms, the writer waited until its 2 s timeout on both builds ✅[^rerun]. A writer-preferring version counts waiting writers and makes new readers wait while that count is above zero: under RR6's readers it let the writer in after 0.02 s (default build) and 0.03 s (free-threaded build) (RR6b) ✅[^rerun].
- **TH12** Eight threads calling the same cached function at once ran its body 8 times for `lru_cache` and 8 times for `cached_property`.

### 4.2 Processes

`python3.15 -I sync_processes.py` (start method `spawn`):

```python
"""Process synchronization probes for python/concurrency/synchronization-deep-dive.md.
Run: python3.15 -I sync_processes.py  (macOS uses the spawn start method: everything runs under the __main__ guard)"""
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
Run 3 times: python3.15 -I bench_manager.py"""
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
Run: python3.15 -I sync_asyncio.py"""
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
- **AS6** A future resolved directly from another thread woke its task 1.951 s later, only when the loop woke for the `wait_for` call's own 2 s timeout: in RR7, timeouts of 1, 2 and 3 s woke it 0.942, 1.946 and 2.941 s late ✅[^rerun]. With no timer pending, it woke only when another thread called `call_soon_threadsafe` 4 s later, 3.95 s after the future was resolved (RR7b) ✅[^rerun]. Resolved through `call_soon_threadsafe`, it woke at once. `run_coroutine_threadsafe` returned 42 to the thread.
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

### 4.5 Re-runs and follow-up probes (2026-12-02)

A review re-ran §4.1 to §4.3 and the pipeline of `python/concurrency/synchronization-primitives.md` on 2026-12-02 in two places: on the same Mac with the same Homebrew `python3.15` and `python3.15t` (1-minute load averages about 4.7 to 7.7), and with `python3 -I` in the `python:3.15.2-slim` container. The container runs CPython 3.15.2 built with GCC 14.2.0 on Linux aarch64 with 8 CPUs, default build only, start method `forkserver`. `sync_processes.py` also ran once there with `mp.set_start_method("spawn")` added as the first line under its `__main__` guard. Every other printed line matched §4.1 to §4.3, apart from timings printed to the millisecond. These lines differed ✅[^rerun]:

| Example | First lab, Mac (2026-12-01) | Re-run, Mac | Re-run, container |
|---|---|---|---|
| TH1b default build, `d.get` update, kept of 400,000 | 400,000 in 5 of 5 trials | 400,000, 305,843, 400,000, 379,531, 400,000; then 400,000 in 20 trials of 4 more runs | 400,000 in 5 of 5 trials |
| TH1c default build, 1 microsecond | 159,740 to 164,684 | 161,922 to 203,209 | 160,405, 277,701, 266,960 |
| TH1b / TH1c free-threaded build | 111,031 to 125,981 / 102,683 to 122,246 | 116,465 to 134,536 / 117,786 to 125,460 | no free-threaded build in the image (an x86-64 free-threaded run is at the end of §4.5) |
| TH6 opposite order, default build | both timed out | both timed out | T1 timed out, T2 ok |
| PR1 unlocked, kept of 80,000 | 22,737 to 25,970 | 25,514 to 26,833 | 32,428 to 37,192 (`forkserver`); 34,908 to 44,922 (`spawn`) |
| PR2 median `Manager` update ÷ median locked `Value` increment | 29 to 52 | 32 to 43 (28.30 to 37.83 µs against 0.88 to 0.90 µs) | 91 to 128 (31.29 to 66.96 µs against 0.34 to 0.53 µs) |
| PR5 arrived → released (s) | 0.08, 0.38, 0.68 → 0.7 | 0.09, 0.4, 0.7 → 0.71 | 0.01, 0.31, 0.62 → 0.62 (`forkserver`); 0.08, 0.38, 0.68 → 0.68 (`spawn`) |
| AS6 direct call | 1.951 s | 1.942 s | 1.948 s |
| Pipeline (`sync_pipeline.py`) | 0.09 s on both builds | 0.09 s (default), 0.08 s (free-threaded) | 0.09 s |

The lost counts, the `Manager` ratio and the timings vary between runs and machines. The follow-up probes below ran on the Mac with `python3.15 -I` and `python3.15t -I`, and where noted in the container.

**RR1, the TH1b update with longer loops.** First, one thread's loop of 100,000 updates on the default build, timed five times after a warm-up call:

```python
counts = {'n': 0}
def inc():
    for i in range(100_000): counts['n'] = counts.get('n', 0) + 1
```

```text
one thread, 100,000 updates: ms [4.51, 4.6, 4.71, 5.47, 5.53]
```

Then the same update with 1,000,000 per thread, at the default 5 ms switch interval (`probe_longer.py`):

```python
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
```

```text
3.15.2 | GIL: True | interval: 0.005
4 threads x 1,000,000: kept [2793193, 2324801, 2657376, 2367904, 1604770] of 4000000
```

In the container, two runs:

```text
3.15.2 | GIL: True | interval: 0.005
4 threads x 1,000,000: kept [1981957, 2080603, 2158822, 1505406, 1931849] of 4000000
```

```text
4 threads x 1,000,000: kept [2807806, 2698254, 2824497, 1724173, 1181449] of 4000000
```

**RR2, no call between the read and the write**, at the default interval (`probe_nocall.py`):

```python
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
```

```text
3.15.2 | GIL: True | interval: 0.005
box["n"] = box["n"] + 1, 4 x 100,000: kept [400000, 400000, 400000] of 400,000
box["n"] = box["n"] + 1, 4 x 1,000,000: kept [4000000, 4000000, 4000000] of 4,000,000
```

```text
3.15.2 | GIL: False | interval: 0.005
box["n"] = box["n"] + 1, 4 x 100,000: kept [218371, 312751, 98881] of 400,000
box["n"] = box["n"] + 1, 4 x 1,000,000: kept [1397643, 1298974, 1480736] of 4,000,000
```

A container run of the same test on the default build kept every update in 3 of 3 trials at both sizes.

**RR3, three forms of the update at a 1-microsecond interval** (`probe_switch.py`):

```python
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
```

```text
3.15.2 | GIL: True | interval: 1e-06
d[k] += 1                kept [400000, 400000, 400000] of 400000
d[k] = d[k] + 1          kept [400000, 400000, 400000] of 400000
d[k] = d.get(k, 0) + 1   kept [162899, 164710, 187501] of 400000
```

```text
3.15.2 | GIL: False | interval: 1e-06
d[k] += 1                kept [138588, 149210, 198386] of 400000
d[k] = d[k] + 1          kept [138590, 108447, 125086] of 400000
d[k] = d.get(k, 0) + 1   kept [109389, 105002, 97640] of 400000
```

In the container (default build), `d[k] += 1` and `d[k] = d[k] + 1` kept 400,000 in 3 of 3 trials, and `d[k] = d.get(k, 0) + 1` kept 197,224, 193,686 and 170,258.

**RR4, TH1b and TH6 repeated 20 times** (`probe_repeat.py 20`):

```python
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
```

```text
3.15.2 (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL: True | switch interval: 0.005
TH1b x20: trials that lost updates: 0 of 20; kept min 400000 max 400000
TH6 opposite order x20: {'T1 ok, T2 timed out': 9, 'T1 timed out, T2 timed out': 5, 'T1 timed out, T2 ok': 6}
```

```text
3.15.2 free-threading build (main, Oct 25 2026, 16:57:51) [Clang 21.0.0 (clang-2100.3.34.2)] | GIL: False | switch interval: 0.005
TH1b x20: trials that lost updates: 20 of 20; kept min 98781 max 129948
TH6 opposite order x20: {'T1 timed out, T2 timed out': 10, 'T1 timed out, T2 ok': 9, 'T1 ok, T2 timed out': 1}
```

```text
3.15.2 (main, Nov 24 2026, 05:02:22) [GCC 14.2.0] | GIL: True | switch interval: 0.005
TH1b x20: trials that lost updates: 0 of 20; kept min 400000 max 400000
TH6 opposite order x20: {'T1 timed out, T2 ok': 9, 'T1 ok, T2 timed out': 9, 'T1 timed out, T2 timed out': 2}
```

**RR5, a `ContextVar` in threads** (`probe_ctx_threads.py`, then `probe_ctx_pool.py` with one reused pool worker):

```python
import asyncio, contextvars, sys, threading
rid = contextvars.ContextVar("rid", default="-")
async def main():
    rid.set("req1")
    loop = asyncio.get_running_loop()
    out = {}
    out["asyncio.to_thread"] = await asyncio.to_thread(rid.get)
    out["loop.run_in_executor"] = await loop.run_in_executor(None, rid.get)
    box = []
    t = threading.Thread(target=lambda: box.append(rid.get())); t.start(); t.join()
    out["threading.Thread"] = box[0]
    print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| thread_inherit_context:", sys.flags.thread_inherit_context, "|", out)
asyncio.run(main())
```

```text
3.15.2 | GIL: True | thread_inherit_context: 0 | {'asyncio.to_thread': 'req1', 'loop.run_in_executor': '-', 'threading.Thread': '-'}
3.15.2 | GIL: False | thread_inherit_context: 1 | {'asyncio.to_thread': 'req1', 'loop.run_in_executor': 'req1', 'threading.Thread': 'req1'}
```

```python
import asyncio, concurrent.futures as cf, contextvars, sys
rid = contextvars.ContextVar("rid", default="-")
async def handle(name, loop, pool):
    rid.set(name)
    return name, await loop.run_in_executor(pool, rid.get), await asyncio.to_thread(rid.get)
async def main():
    loop = asyncio.get_running_loop()
    with cf.ThreadPoolExecutor(max_workers=1) as pool:
        out = [await handle(n, loop, pool) for n in ("req1", "req2")]
    print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled(), "| (task value, run_in_executor saw, to_thread saw):", out)
asyncio.run(main())
```

```text
3.15.2 | GIL: True | (task value, run_in_executor saw, to_thread saw): [('req1', '-', 'req1'), ('req2', '-', 'req2')]
3.15.2 | GIL: False | (task value, run_in_executor saw, to_thread saw): [('req1', 'req1', 'req1'), ('req2', 'req1', 'req2')]
```

**RR6, writer starvation in TH11's lock** (`probe_rwlock_starve.py`). It uses TH11's `RWLock` class with one change: `acquire_write(self, timeout=5)` passes `timeout` to `wait_for`. The driver code:

```python
rw, stop, reads = RWLock(), threading.Event(), [0]
def reader(offset):
    time.sleep(offset)
    while not stop.is_set():
        rw.acquire_read(); time.sleep(0.02); reads[0] += 1; rw.release_read()
readers = [threading.Thread(target=reader, args=(i * 0.005,)) for i in range(4)]
[r.start() for r in readers]; time.sleep(0.1)
t0 = time.perf_counter()
try:
    rw.acquire_write(timeout=2); print(f"writer got in after {time.perf_counter() - t0:.2f} s"); rw.release_write()
except TimeoutError as e:
    print(f"writer: TimeoutError after {time.perf_counter() - t0:.2f} s while readers completed {reads[0]} reads")
stop.set(); [r.join() for r in readers]
print(sys.version.split()[0], "| GIL:", sys._is_gil_enabled())
```

```text
writer: TimeoutError after 2.01 s while readers completed 320 reads
3.15.2 | GIL: True
```

```text
writer: TimeoutError after 2.01 s while readers completed 321 reads
3.15.2 | GIL: False
```

**RR7, what woke AS6's task** (`probe_as6.py`, default build):

```python
"""AS6 direct-mode lag as a function of the wait_for timeout: does the lag track the wait_for's own timer?"""
import asyncio, threading, time, sys
async def main():
    loop = asyncio.get_running_loop()
    for tmo in (1.0, 2.0, 3.0):
        fut = loop.create_future()
        def resolve():
            time.sleep(0.05); fut.set_result(time.perf_counter())
        threading.Thread(target=resolve).start()
        try:
            sent = await asyncio.wait_for(fut, timeout=tmo)
            print(f"wait_for timeout={tmo}: woke {time.perf_counter() - sent:.3f} s after the thread resolved the future")
        except TimeoutError:
            print(f"wait_for timeout={tmo}: TimeoutError")
print(sys.version.split()[0]); asyncio.run(main())
```

```text
3.15.2
wait_for timeout=1.0: woke 0.942 s after the thread resolved the future
wait_for timeout=2.0: woke 1.946 s after the thread resolved the future
wait_for timeout=3.0: woke 2.941 s after the thread resolved the future
```

**RR8, `multiprocessing` semaphores and queues on macOS and Linux** (`probe_mp_bsem.py`, on the Mac with `python3.15 -I`, then in the container):

```python
import multiprocessing as mp, sys, threading, asyncio
print(sys.platform, sys.version.split()[0], "| start method:", mp.get_start_method())
if __name__ == "__main__":
    b = mp.BoundedSemaphore(2)
    try:
        b.release(); print("multiprocessing.BoundedSemaphore(2).release(): no error; get_value():", end=" ")
        try: print(b.get_value())
        except NotImplementedError as e: print("NotImplementedError", e)
    except ValueError as e:
        print("multiprocessing.BoundedSemaphore(2).release(): ValueError:", e)
    q = mp.Queue()
    print("multiprocessing.Queue has shutdown:", hasattr(q, "shutdown"), "| task_done:", hasattr(q, "task_done"), "| join:", hasattr(q, "join"))
    jq = mp.JoinableQueue()
    print("JoinableQueue has task_done/join/shutdown:", hasattr(jq, "task_done"), hasattr(jq, "join"), hasattr(jq, "shutdown"))
    c = mp.Condition(); print("multiprocessing.Condition has wait_for:", hasattr(c, "wait_for"))
    import inspect
    print("asyncio.Condition.wait_for signature:", inspect.signature(asyncio.Condition.wait_for), "| wait:", inspect.signature(asyncio.Condition.wait))
    v = mp.Value("i", 0); print("Value lock type:", type(v.get_lock()).__name__, v.get_lock())
```

```text
darwin 3.15.2 | start method: spawn
multiprocessing.BoundedSemaphore(2).release(): no error; get_value(): NotImplementedError
multiprocessing.Queue has shutdown: False | task_done: False | join: False
JoinableQueue has task_done/join/shutdown: True True False
multiprocessing.Condition has wait_for: True
asyncio.Condition.wait_for signature: (self, predicate) | wait: (self)
Value lock type: RLock <RLock(None, 0)>
```

```text
linux 3.15.2 | start method: forkserver
multiprocessing.BoundedSemaphore(2).release(): ValueError: semaphore or lock released too many times
multiprocessing.Queue has shutdown: False | task_done: False | join: False
JoinableQueue has task_done/join/shutdown: True True False
multiprocessing.Condition has wait_for: True
asyncio.Condition.wait_for signature: (self, predicate) | wait: (self)
Value lock type: RLock <RLock(None, 0)>
```

A later check on 2026-12-02 added three follow-ups, on the Mac with `python3.15 -I` and `python3.15t -I`, and for RR8b also in the container.

**RR6b, a writer-preferring variant under RR6's readers** (`rw_writer_pref.py`). It runs RR6's driver unchanged against this lock, in which readers also wait while a writer is waiting:

```python
class WPRWLock:
    def __init__(self): self._cv = threading.Condition(); self._readers = 0; self._writer = False; self._waiting_writers = 0
    def acquire_read(self):
        with self._cv:
            if not self._cv.wait_for(lambda: not self._writer and self._waiting_writers == 0, timeout=5):
                raise TimeoutError("reader")
            self._readers += 1
    def release_read(self):
        with self._cv:
            self._readers -= 1
            if self._readers == 0: self._cv.notify_all()
    def acquire_write(self, timeout=5):
        with self._cv:
            self._waiting_writers += 1
            try:
                if not self._cv.wait_for(lambda: not self._writer and self._readers == 0, timeout=timeout):
                    raise TimeoutError("writer")
            finally:
                self._waiting_writers -= 1
            self._writer = True
    def release_write(self):
        with self._cv:
            self._writer = False; self._cv.notify_all()
RWLock = WPRWLock
```

```text
writer got in after 0.02 s
3.15.2 | GIL: True
```

```text
writer got in after 0.03 s
3.15.2 | GIL: False
```

**RR7b, a directly resolved future with no timer pending** (`as6_nowake.py`):

```python
import asyncio, threading, time, sys
async def main():
    loop = asyncio.get_running_loop()
    fut = loop.create_future()
    def resolve():
        time.sleep(0.05); fut.set_result(time.perf_counter())
    def watchdog():
        time.sleep(4.0); loop.call_soon_threadsafe(lambda: None)   # the only other wake-up source
    threading.Thread(target=resolve).start(); threading.Thread(target=watchdog, daemon=True).start()
    sent = await fut                                                # no timeout, no timer pending
    print(f"{sys.version.split()[0]} GIL {sys._is_gil_enabled()}: woke {time.perf_counter() - sent:.3f} s after the direct set_result (watchdog at 4 s)")
asyncio.run(main())
```

```text
3.15.2 GIL True: woke 3.952 s after the direct set_result (watchdog at 4 s)
3.15.2 GIL False: woke 3.951 s after the direct set_result (watchdog at 4 s)
```

**RR8b, `multiprocessing.BoundedSemaphore` with start values 1 to 3** (`bsem1.py`, on the Mac, then in the container):

```python
import multiprocessing as mp, sys
if __name__ == "__main__":
    for n in (1, 2, 3):
        b = mp.BoundedSemaphore(n)
        try: b.release(); print(sys.platform, f"BoundedSemaphore({n}).release() on a full semaphore: no error")
        except ValueError as e: print(sys.platform, f"BoundedSemaphore({n}).release() on a full semaphore: ValueError: {e}")
```

```text
darwin BoundedSemaphore(1).release() on a full semaphore: ValueError: semaphore or lock released too many times
darwin BoundedSemaphore(2).release() on a full semaphore: no error
darwin BoundedSemaphore(3).release() on a full semaphore: no error
```

```text
linux BoundedSemaphore(1).release() on a full semaphore: ValueError: semaphore or lock released too many times
linux BoundedSemaphore(2).release() on a full semaphore: ValueError: semaphore or lock released too many times
linux BoundedSemaphore(3).release() on a full semaphore: ValueError: semaphore or lock released too many times
```

What it shows ✅[^rerun]:
- **RR1** One thread's 100,000 updates took about one 5 ms switch interval, so TH1b's default-build threads barely interleaved. With 1,000,000 updates per thread, all 15 default-build trials lost updates: 29% to 70%, keeping 1,181,449 to 2,824,497 of 4,000,000.
- **RR2, RR3** On the default build, the forms with no call between the read and the write lost nothing, even at 1 microsecond; the `d.get` form lost updates. On the free-threaded build all three forms lost updates in every trial.
- **RR4** Over 20 runs each, both threads, only T1 or only T2 timed out on either build. TH1b's update lost nothing in 20 default-build trials and lost updates in 20 of 20 free-threaded trials.
- **RR5** On the default build only `asyncio.to_thread` carried the task's `ContextVar` into a thread. On the free-threaded build every new thread copied the context of the thread that started it, so the reused pool worker showed `req1` to `req2`.
- **RR6** With readers that kept overlapping, TH11's writer never got the lock and timed out after 2 s on both builds. **RR6b** The writer-preferring variant let the writer in after 0.02 s (default build) and 0.03 s (free-threaded build) under the same readers.
- **RR7** The late wake-up tracked the `wait_for` timeout: each lag was the timeout minus the thread's 0.05 s sleep. **RR7b** With no timer pending, the task woke only when another thread called `call_soon_threadsafe` 4 s later, 3.95 s after the future was resolved, on both builds.
- **RR8** On macOS an extra release of `multiprocessing.BoundedSemaphore(2)` raised nothing, while on Linux it raised `ValueError`. Neither `multiprocessing.Queue` nor `JoinableQueue` has `shutdown()`. **RR8b** On macOS a start value of 1 still raised `ValueError`, while 2 and 3 did not; on Linux all three raised.

**The free-threaded build on Linux x86-64 (2026-12-02).** The free-threaded probes ran twice more, one script at a time, with `python3.15t -I` in the `pylab-ft:3.15.2` image: CPython 3.15.2, free-threaded build compiled with GCC 14.2.0 (`thread_inherit_context` 1), Linux x86-64 on an Intel Core i7-10750H with 12 CPUs. The recipe and the runner are in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2; RR6 and RR6b were assembled as described above, and RR7, which ran on the default build only, was left out. The 1-minute load average inside the engine's virtual machine was 1.96 to 7.04. Apart from the version line, `sync_threads.py` printed the macOS free-threaded output of §4.1 except for the TH1b and TH1c counts and TH4's join delay (0.001 s), and both runs printed the same lines apart from the lost counts. The lines that carry counts or outcomes ✅[^lab-ft-linux]:

| Example | Mac, free-threaded build (first lab; re-run) | Linux x86-64, free-threaded build (two runs) |
|---|---|---|
| TH1b `d.get` update, kept of 400,000 | 111,031 to 125,981; 116,465 to 134,536 | 131,715 to 148,170 in 10 of 10 trials |
| TH1c, 1-microsecond interval, kept of 400,000 | 102,683 to 122,246; 117,786 to 125,460 | 129,702 to 145,763 in 6 of 6 trials |
| TH6 opposite order, one trial per run | T1 timed out, T2 ok (first lab) | T1 timed out, T2 ok in both runs |
| RR1, 4 threads × 1,000,000, kept of 4,000,000 | not run on this build | 1,296,657 to 1,415,184 in 10 of 10 trials |
| RR2 `box["n"] = box["n"] + 1`, 4 × 100,000 / 4 × 1,000,000 | 98,881 to 312,751 / 1,298,974 to 1,480,736 | 129,381 to 163,534 / 1,364,222 to 1,596,562 |
| RR3 at 1 microsecond: `d[k] += 1` / `d[k] = d[k] + 1` / `d.get` form, kept of 400,000 | 138,588 to 198,386 / 108,447 to 138,590 / 97,640 to 109,389 | 121,177 to 160,890 / 134,274 to 185,363 / 128,932 to 138,283 |
| RR4 TH1b × 20 | 20 of 20 trials lost updates (98,781 to 129,948 kept) | 20 of 20 in each run (127,105 to 169,056 kept) |
| RR4 TH6 opposite order × 20 | both timed out 10, only T1 9, only T2 1 | only T1 timed out, in 20 of 20 trials of each run |
| RR5 `ContextVar` in threads | `to_thread`, `run_in_executor` and `Thread` all saw `req1`; the reused pool worker kept `req1` for `req2` | the same |
| RR6 TH11's lock under overlapping readers | writer: `TimeoutError` after 2.01 s | writer: `TimeoutError` after 2.00 s in both runs |
| RR6b writer-preferring lock | writer in after 0.03 s | writer in after 0.02 s in both runs |
| RR7b future resolved directly, no timer pending | woke 3.951 s after `set_result`, at the 4 s watchdog | the same, 3.951 s in both runs |
| RR8b `multiprocessing.BoundedSemaphore(1)` to `(3)`, extra release | macOS: only a start value of 1 raised | all three raised `ValueError`, as on Linux with the default build |
| Pipeline (`sync_pipeline.py`) | sum 210, queue peak 4, no worker left | the same |

What it shows ✅[^lab-ft-linux]:
- On Linux x86-64 the free-threaded build lost updates in every trial of every compound form, as on the arm64 Mac: TH1b kept 131,715 to 148,170 of 400,000, so it lost 63.0% to 67.1%, and the forms with no call between the read and the write (RR2, RR3), which kept every update on the default build, lost updates here too. How many were lost varied with the run and the machine: the x86-64 counts are near the Mac's, not equal to them.
- TH6's opposite-order trial ended with only T1 timed out in all 42 trials of these two loaded, unpinned runs, while on the Mac every split occurred. Which thread gives up depends on timing, and the timing of those runs favoured T2 each time; in the quiet pass below, pinned to 8 CPUs, the three free-threaded runs gave all three splits. A timeout ended every deadlock.
- RR5, RR6, RR6b, RR7b, RR8b and the pipeline behaved as on the Mac, and RR8b as on Linux with the default build. The times printed by TH4, RR6, RR6b, RR7b and the pipeline (0.07 s here) are not compared from these runs, because other work loaded the machine; the quiet pass below timed them, along with RR6's read count (413 in both runs here).

**Quiet pass on x86-64 (2026-12-02), both builds.** Later the same day, with nothing else running on the laptop, `sync_threads.py`, `probe_rwlock_starve.py` (RR6), `rw_writer_pref.py` (RR6b), `as6_nowake.py` (RR7b) and `sync_pipeline.py` ran 3 times on each build, one container per run, pinned with `--cpuset-cpus=0-7` to 8 of the virtual machine's 12 virtual CPUs, so that each run saw 8 CPUs like the M2: the default build in the `python:3.15.2-slim` linux/amd64 image, the free-threaded build in `pylab-ft:3.15.2`. Before and after each run, the WSL 2 virtual machine's 1-minute load average was 0.13 to 0.82 and the Windows CPU use 5.0% to 15.0%. The runner and the method are in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2 ✅[^quiet-x86]:

| Line | Mac: default / free-threaded build (first lab) | x86-64 quiet, default build (3 runs) | x86-64 quiet, free-threaded build (3 runs) |
|---|---|---|---|
| TH1b `d.get` update, kept of 400,000, 5 trials per run | 400,000 in 5 of 5 / 111,031 to 125,981 | lost updates in 10 of 15 trials: 151,511 to 398,782 kept, 400,000 in the other 5 | 127,824 to 142,644 in 15 of 15 |
| TH1c, 1-microsecond interval, 3 trials per run | 159,740 to 164,684 / 102,683 to 122,246 | 147,038 to 170,139 | 128,035 to 146,669 |
| TH4 join after `stop.set()` | 0.000 s / 0.002 s | 0.000 s | 0.000 s |
| TH6 opposite order, one trial per run | both timed out / T1 timed out, T2 ok | T1 timed out, T2 ok in 3 of 3 | T1 only, both, T2 only (one run each) |
| RR6 TH11's writer under overlapping readers | `TimeoutError` after 2.01 s, 320 / 321 reads | `TimeoutError` after 2.00 s, 414 reads | `TimeoutError` after 2.00 s, 413 to 414 reads |
| RR6b writer-preferring lock: writer in after | 0.02 s / 0.03 s | 0.02 s | 0.02 s |
| RR7b woke after the direct `set_result` | 3.952 s / 3.951 s | 3.950 to 3.951 s | 3.951 s |
| Pipeline: 20 jobs of 10 ms on 3 workers | 0.09 s / 0.09 s (re-run 0.09 / 0.08 s) | 0.07 s | 0.07 s |

Every pipeline run printed the sum 210, a queue peak of 4 and no worker left alive. The default build's lost updates in TH1b fit the explanation of §3.1: one thread's 100,000 updates took 9.70 to 15.07 ms on this machine, two to three 5 ms switch intervals, so the threads overlapped, where the M2 took 4.5 to 5.5 ms. That figure comes from `rr1_one_thread.py`, RR1's single-thread timing, run 3 times on the default build with the same pinning (load average 0.19 before and after):

```python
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
```

```text
3.15.2 | GIL: True | one thread, 100,000 updates: ms [9.95, 10.27, 10.28, 11.61, 12.02]
3.15.2 | GIL: True | one thread, 100,000 updates: ms [10.31, 11.17, 12.08, 13.22, 15.07]
3.15.2 | GIL: True | one thread, 100,000 updates: ms [9.7, 9.81, 9.86, 9.9, 9.92]
```

The load log of the quiet-pass thread runs:

```text
sync_threads run1 start 18:14:32 WSL VM load averages: 0.66 0.49 0.23 | Windows CPU (2 s): 8.7%
sync_threads run1 end   18:14:38 WSL VM load averages: 0.77 0.52 0.24 | Windows CPU (2 s): 8.0%
sync_threads run2 start 18:14:40 WSL VM load averages: 0.70 0.51 0.24 | Windows CPU (2 s): 8.9%
sync_threads run2 end   18:14:46 WSL VM load averages: 0.65 0.50 0.23 | Windows CPU (2 s): 10.3%
sync_threads run3 start 18:14:48 WSL VM load averages: 0.65 0.50 0.23 | Windows CPU (2 s): 6.0%
sync_threads run3 end   18:14:54 WSL VM load averages: 0.59 0.49 0.23 | Windows CPU (2 s): 11.2%
sync_threads ft_run1 start 18:14:56 WSL VM load averages: 0.55 0.48 0.23 | Windows CPU (2 s): 6.2%
sync_threads ft_run1 end   18:15:02 WSL VM load averages: 0.82 0.54 0.25 | Windows CPU (2 s): 10.0%
sync_threads ft_run2 start 18:15:04 WSL VM load averages: 0.76 0.53 0.25 | Windows CPU (2 s): 10.6%
sync_threads ft_run2 end   18:15:11 WSL VM load averages: 0.70 0.52 0.25 | Windows CPU (2 s): 11.1%
sync_threads ft_run3 start 18:15:13 WSL VM load averages: 0.70 0.52 0.25 | Windows CPU (2 s): 13.4%
sync_threads ft_run3 end   18:15:19 WSL VM load averages: 0.64 0.51 0.25 | Windows CPU (2 s): 14.6%
probe_rwlock_starve run1 start 18:15:21 WSL VM load averages: 0.59 0.50 0.25 | Windows CPU (2 s): 12.9%
probe_rwlock_starve run1 end   18:15:26 WSL VM load averages: 0.54 0.50 0.24 | Windows CPU (2 s): 7.5%
probe_rwlock_starve run2 start 18:15:28 WSL VM load averages: 0.54 0.50 0.24 | Windows CPU (2 s): 8.7%
probe_rwlock_starve run2 end   18:15:32 WSL VM load averages: 0.50 0.49 0.24 | Windows CPU (2 s): 5.2%
probe_rwlock_starve run3 start 18:15:35 WSL VM load averages: 0.54 0.50 0.25 | Windows CPU (2 s): 12.4%
probe_rwlock_starve run3 end   18:15:39 WSL VM load averages: 0.50 0.49 0.25 | Windows CPU (2 s): 7.3%
probe_rwlock_starve ft_run1 start 18:15:41 WSL VM load averages: 0.50 0.49 0.25 | Windows CPU (2 s): 9.0%
probe_rwlock_starve ft_run1 end   18:15:46 WSL VM load averages: 0.45 0.48 0.24 | Windows CPU (2 s): 5.0%
probe_rwlock_starve ft_run2 start 18:15:48 WSL VM load averages: 0.45 0.48 0.24 | Windows CPU (2 s): 8.6%
probe_rwlock_starve ft_run2 end   18:15:53 WSL VM load averages: 0.42 0.47 0.24 | Windows CPU (2 s): 9.1%
probe_rwlock_starve ft_run3 start 18:15:55 WSL VM load averages: 0.38 0.46 0.24 | Windows CPU (2 s): 7.4%
probe_rwlock_starve ft_run3 end   18:16:00 WSL VM load averages: 0.35 0.46 0.24 | Windows CPU (2 s): 6.7%
rw_writer_pref run1 start 18:16:02 WSL VM load averages: 0.35 0.46 0.24 | Windows CPU (2 s): 8.9%
rw_writer_pref run1 end   18:16:04 WSL VM load averages: 0.49 0.48 0.25 | Windows CPU (2 s): 7.9%
rw_writer_pref run2 start 18:16:06 WSL VM load averages: 0.49 0.48 0.25 | Windows CPU (2 s): 7.8%
rw_writer_pref run2 end   18:16:09 WSL VM load averages: 0.49 0.48 0.25 | Windows CPU (2 s): 13.3%
rw_writer_pref run3 start 18:16:11 WSL VM load averages: 0.53 0.49 0.25 | Windows CPU (2 s): 10.3%
rw_writer_pref run3 end   18:16:14 WSL VM load averages: 0.53 0.49 0.25 | Windows CPU (2 s): 10.9%
rw_writer_pref ft_run1 start 18:16:16 WSL VM load averages: 0.48 0.48 0.25 | Windows CPU (2 s): 12.7%
rw_writer_pref ft_run1 end   18:16:19 WSL VM load averages: 0.48 0.48 0.25 | Windows CPU (2 s): 11.1%
rw_writer_pref ft_run2 start 18:16:21 WSL VM load averages: 0.45 0.47 0.25 | Windows CPU (2 s): 8.7%
rw_writer_pref ft_run2 end   18:16:24 WSL VM load averages: 0.45 0.47 0.25 | Windows CPU (2 s): 12.4%
rw_writer_pref ft_run3 start 18:16:26 WSL VM load averages: 0.41 0.47 0.25 | Windows CPU (2 s): 7.7%
rw_writer_pref ft_run3 end   18:16:28 WSL VM load averages: 0.41 0.47 0.25 | Windows CPU (2 s): 10.6%
as6_nowake run1 start 18:16:30 WSL VM load averages: 0.38 0.46 0.25 | Windows CPU (2 s): 9.1%
as6_nowake run1 end   18:16:37 WSL VM load averages: 0.35 0.45 0.25 | Windows CPU (2 s): 9.4%
as6_nowake run2 start 18:16:40 WSL VM load averages: 0.32 0.44 0.25 | Windows CPU (2 s): 7.3%
as6_nowake run2 end   18:16:47 WSL VM load averages: 0.29 0.43 0.24 | Windows CPU (2 s): 9.7%
as6_nowake run3 start 18:16:49 WSL VM load averages: 0.29 0.43 0.24 | Windows CPU (2 s): 6.1%
as6_nowake run3 end   18:16:56 WSL VM load averages: 0.25 0.42 0.24 | Windows CPU (2 s): 12.4%
as6_nowake ft_run1 start 18:16:58 WSL VM load averages: 0.25 0.42 0.24 | Windows CPU (2 s): 9.6%
as6_nowake ft_run1 end   18:17:04 WSL VM load averages: 0.29 0.42 0.24 | Windows CPU (2 s): 10.3%
as6_nowake ft_run2 start 18:17:07 WSL VM load averages: 0.29 0.42 0.24 | Windows CPU (2 s): 8.1%
as6_nowake ft_run2 end   18:17:13 WSL VM load averages: 0.27 0.41 0.24 | Windows CPU (2 s): 15.0%
as6_nowake ft_run3 start 18:17:15 WSL VM load averages: 0.24 0.41 0.24 | Windows CPU (2 s): 10.4%
as6_nowake ft_run3 end   18:17:22 WSL VM load averages: 0.22 0.40 0.24 | Windows CPU (2 s): 11.1%
sync_pipeline run1 start 18:17:24 WSL VM load averages: 0.22 0.40 0.24 | Windows CPU (2 s): 10.7%
sync_pipeline run1 end   18:17:27 WSL VM load averages: 0.21 0.39 0.24 | Windows CPU (2 s): 12.8%
sync_pipeline run2 start 18:17:29 WSL VM load averages: 0.21 0.39 0.24 | Windows CPU (2 s): 8.3%
sync_pipeline run2 end   18:17:31 WSL VM load averages: 0.19 0.39 0.24 | Windows CPU (2 s): 10.1%
sync_pipeline run3 start 18:17:33 WSL VM load averages: 0.19 0.39 0.24 | Windows CPU (2 s): 9.4%
sync_pipeline run3 end   18:17:36 WSL VM load averages: 0.17 0.38 0.23 | Windows CPU (2 s): 8.8%
sync_pipeline ft_run1 start 18:17:38 WSL VM load averages: 0.17 0.38 0.23 | Windows CPU (2 s): 8.5%
sync_pipeline ft_run1 end   18:17:41 WSL VM load averages: 0.16 0.37 0.23 | Windows CPU (2 s): 11.4%
sync_pipeline ft_run2 start 18:17:43 WSL VM load averages: 0.16 0.37 0.23 | Windows CPU (2 s): 8.1%
sync_pipeline ft_run2 end   18:17:46 WSL VM load averages: 0.15 0.37 0.23 | Windows CPU (2 s): 9.4%
sync_pipeline ft_run3 start 18:17:48 WSL VM load averages: 0.15 0.37 0.23 | Windows CPU (2 s): 8.0%
sync_pipeline ft_run3 end   18:17:50 WSL VM load averages: 0.13 0.36 0.23 | Windows CPU (2 s): 7.8%
```

What the quiet pass shows ✅[^quiet-x86]:
- The default build lost updates in TH1b's short test on this machine in 10 of 15 trials, where the M2 lost none in its first 5: the same test, with each thread's loop now two to three switch intervals long. A short test that passes on one machine can fail on another; the update needs a lock on both builds.
- The free-threaded build lost updates in every trial, as before. TH6's split varied between runs on the free-threaded build and stayed at "T1 timed out, T2 ok" on the default build.
- The waits behaved as on the Mac on both builds: TH11's writer starved until its 2.00 s timeout, the writer-preferring lock let it in after 0.02 s, the directly resolved future woke only at the 4 s watchdog (3.950 to 3.951 s after `set_result`), and the pipeline finished its 20 jobs of 10 ms on 3 workers in 0.07 s, close to the 0.07 s that 20 × 10 ms ÷ 3 allows.

**Native Windows (2026-12-02), both builds.** The same laptop then ran the scripts natively on Windows 11 x64 (method in §2.2): CPython 3.15.2 from python.org, `3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]` for the default build and the `free-threading build` of the same tag (`thread_inherit_context` 1) from the `python-freethreaded` NuGet package. Windows uses the `spawn` start method and the `ProactorEventLoop`. Two runs per script, one script at a time, while other agents kept the CPU busy (34.8% to 100%, mostly 100%). Apart from the version line, process ids and times, every line matched the macOS output of the same build except those in the table ✅[^lab-win-native]:

| Example | Mac, default / free-threaded build (first lab; RR rows from the re-run) | Windows, default build (two runs) | Windows, free-threaded build (two runs) |
|---|---|---|---|
| TH1 check-then-act without a lock, `create()` calls for 8 threads | 8 / 8 | 8, 8 | 8, 4 |
| TH1b `d.get` update, kept of 400,000, 5 trials per run | 400,000 in 5 of 5 / 111,031 to 125,981 | 400,000 in 9 of 10; one trial kept 399,549 | lost updates in 10 of 10: 88,151 to 381,897 |
| TH1c, 1-microsecond interval, 3 trials per run | 159,740 to 164,684 / 102,683 to 122,246 | 160,386 to 398,946, lost updates in 6 of 6 | 99,383 to 340,733 in 5 of 6; one trial kept 400,000 |
| TH6 opposite order, one trial per run | both timed out / T1 timed out, T2 ok | T1 timed out, T2 ok; then T1 ok, T2 timed out | the same as the default build |
| PR1 unlocked `v.value += 1`, kept of 80,000, 3 trials per run | 22,737 to 25,970 | 25,076 to 59,220 in 5 of 6; one trial kept 80,000 | — |
| AS9 `SIGUSR1` through `loop.add_signal_handler()` | handled in `MainThread` | `AttributeError: module 'signal' has no attribute 'SIGUSR1'`, and the script ended there (exit 1) | — |
| RR1, 4 threads × 1,000,000, kept of 4,000,000, 5 trials per run | 1,604,770 to 2,793,193 / not run | 1,757,927 to 2,777,831 in 10 of 10 | 1,144,774 to 3,000,000 in 10 of 10 |
| RR2 `box["n"] = box["n"] + 1`, 4 × 100,000 / 4 × 1,000,000, 3 trials per run | every update kept / 98,881 to 312,751 and 1,298,974 to 1,480,736 | every update kept | 400,000 in 4 of 6 trials, 228,316 and 399,998 in the others / 1,575,458 to 2,828,868 in 6 of 6 |
| RR3 at 1 microsecond: `d[k] += 1` / `d[k] = d[k] + 1` / `d.get` form, 3 trials per run | every update kept in the first two forms, the `d.get` form lost / every form lost in every trial | the same as the Mac: 166,445 to 344,259 kept in the `d.get` form | lost updates in 13 of 18 trials; 5 kept 400,000; counts as low as 100,000 |
| RR4 TH1b × 20 | 0 of 20 / 20 of 20 trials lost updates | 1 of 20 (327,775 kept), then 0 of 20 | 15 of 20, then 13 of 20 (101,527 kept at least) |
| RR4 TH6 opposite order × 20 | T1 ok 9, both timed out 5, T2 ok 6 / both 10, T2 ok 9, T1 ok 1 | {T2 ok: 14, both: 1, T1 ok: 5}; {T2 ok: 12, both: 1, T1 ok: 2, **both ok: 5**} | {**both ok: 11**, T2 ok: 6, T1 ok: 3}; {**both ok: 14**, T1 ok: 2, T2 ok: 4} |
| RR6 TH11's writer under overlapping readers | `TimeoutError` after 2.01 s | `TimeoutError` after 2.00 and 2.04 s | `TimeoutError` after 2.01 and 2.78 s |
| RR6b writer-preferring lock: writer in after | 0.02 s / 0.03 s | 0.02 s, 0.02 s | 0.05 s, 0.13 s |
| RR7 lag of the direct `set_result` with `wait_for(timeout=1, 2, 3)` | 0.942, 1.946, 2.941 s | 0.942 to 0.955, 1.955 to 1.968, 2.924 to 2.950 s | — |
| RR7b woke after the direct `set_result` (watchdog at 4 s) | 3.952 s / 3.951 s | 3.951 and 3.996 s; in 4 more runs 3.990, 0.087, 0.020 and 0.118 s | 0.363 and 0.167 s; in 4 more runs 0.953, 0.261, 1.044 and 0.500 s |
| RR8 extra release of `multiprocessing.BoundedSemaphore(2)` | macOS: no error | `ValueError: semaphore or lock released too many times` | the same |
| RR8b `BoundedSemaphore(1)` to `(3)`, extra release | macOS: only a start value of 1 raised | all three raised `ValueError` | all three raised `ValueError` |
| Pipeline (`sync_pipeline.py`) | sum 210, queue peak 4, no worker left | the same | the same |

In the TH6 rows, "T2 ok" stands for "T1 timed out, T2 ok", "T1 ok" for "T1 ok, T2 timed out", "both" for both timed out, and "both ok" for both threads getting both locks. RR5 printed the macOS lines on each build, and RR8's other lines (no `shutdown()` on either `multiprocessing` queue, `wait_for` on `multiprocessing.Condition`, the `asyncio.Condition` signatures, the `Value` lock type) matched the Mac and Linux.

The early RR7b wake-ups contradicted the Mac and Linux runs, so `as6_nowake.py` ran 8 more times with one change, `time.sleep(1.0)` instead of `time.sleep(0.05)` before `fut.set_result(...)`, which gives the event loop a full second to reach its blocking wait first. Output, alternating builds:

```text
3.15.2 GIL False: woke 3.083 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL True: woke 3.003 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL False: woke 2.986 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL True: woke 3.003 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL False: woke 3.028 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL True: woke 3.007 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL False: woke 3.081 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
3.15.2 GIL True: woke 3.051 s after the direct set_result (resolver slept 1.0 s, watchdog at 4 s)
```

AS9 on Windows (`as9_win.py`, default build, the same output by hand and in the second run):

```python
"""AS9 on Windows: SIGUSR1 and SIGUSR2 do not exist there, so this uses SIGINT; and the event loop's add_signal_handler.
Run: python -I as9_win.py"""
import asyncio, signal, sys, threading

print(sys.version.split()[0], "|", sys.platform, "| SIGUSR1 defined:", hasattr(signal, "SIGUSR1"),
      "| signals defined:", sorted(s.name for s in signal.Signals))


async def main():
    loop = asyncio.get_running_loop()
    print("event loop:", type(loop).__name__)
    try:
        loop.add_signal_handler(signal.SIGINT, lambda: None)
        print("loop.add_signal_handler(SIGINT): ok")
    except NotImplementedError as e:
        print("loop.add_signal_handler(SIGINT): NotImplementedError", e)
    handled = []
    old = signal.signal(signal.SIGINT, lambda *a: handled.append(threading.current_thread().name))
    signal.raise_signal(signal.SIGINT)
    await asyncio.sleep(0.05)
    signal.signal(signal.SIGINT, old)
    print("signal.signal(SIGINT) handler, after raise_signal: ran in", handled)
    errs = []
    def from_thread():
        try:
            signal.signal(signal.SIGINT, lambda *a: None)
        except ValueError as e:
            errs.append(str(e))
    t = threading.Thread(target=from_thread); t.start(); t.join(5)
    print("signal.signal() from another thread: ValueError:", errs)

asyncio.run(main())
```

```text
3.15.2 | win32 | SIGUSR1 defined: False | signals defined: ['CTRL_BREAK_EVENT', 'CTRL_C_EVENT', 'SIGABRT', 'SIGBREAK', 'SIGFPE', 'SIGILL', 'SIGINT', 'SIGSEGV', 'SIGTERM']
event loop: ProactorEventLoop
loop.add_signal_handler(SIGINT): NotImplementedError 
signal.signal(SIGINT) handler, after raise_signal: ran in ['MainThread']
signal.signal() from another thread: ValueError: ['signal only works in main thread of the main interpreter']
```

What it shows ✅[^lab-win-native]:
- **The races are real on Windows too, and load hides some of them.** Every compound form lost updates on Windows: on the default build, TH1c lost updates in 6 of 6 trials and RR1 in 10 of 10, and TH1b's short test lost updates in 2 of the 50 trials of TH1b and RR4. On the free-threaded build, where the Mac and Linux lost updates in every trial, 22 of the 96 trials of TH1b, TH1c and RR1 to RR4 kept every update (in TH1c, RR2 at 100,000, RR3 and RR4), and RR4's TH6 trials often ended with both threads getting both locks. With every CPU busy, the threads of a trial seldom ran at the same moment, so they had fewer chances to interleave. A clean trial on a busy machine therefore proves even less than a clean trial on a quiet one; without the load, every free-threaded trial lost updates again (the quiet runs below).
- **Bounded semaphores are checked on Windows** for every start value, as on Linux, unlike macOS (§3.3).
- **Signals:** `SIGUSR1` does not exist and the event loop cannot take signal handlers, so `sync_asyncio.py`'s AS9 stopped with `AttributeError`; the `SIGINT` version showed that a handler still runs in the main thread and can only be installed there (§3.8).
- **RR7b:** a future resolved directly from another thread woke its task only at the 4 s watchdog in every run where the loop was already waiting (all 8 runs with a 1 s delay, and 3 of the 12 runs with 0.05 s), as on the Mac and Linux. In the other 9 runs it woke 0.020 to 1.044 s after `set_result`. A likely cause: on the busy machine the loop had not yet started its wait when the other thread resolved the future, so it found the callback on its next pass; the 1 s runs support that, and on the quiet machine every run woke at the watchdog (below), but the lab did not trace the loop. Either way the direct call is not thread-safe, and only `call_soon_threadsafe` wakes the loop for sure (§3.7).
- **Processes:** with `spawn` on Windows, PR3's shared memory, PR4's queue-join deadlock and PR6's pipe behaved as on the Mac; PR1's unlocked increments lost updates in 5 of 6 trials, and PR5's barrier released all three processes together.
- TH4, RR6, RR6b, PR5 and the pipeline printed times; they are not compared from these runs. The native quiet pass below timed them, and re-checked the race probes without load.

**Native quiet pass on Windows (2026-12-03), both builds.** The timed examples then ran natively on Windows with nothing else running, through `quiet_native.ps1` (`python/best-practices/python-best-practices-lab-deep-dive.md` §2.2): `sync_threads.py`, `probe_rwlock_starve.py` (RR6), `rw_writer_pref.py` (RR6b), `as6_nowake.py` (RR7b) and `sync_pipeline.py` 3 times per build, and `bench_manager.py` (PR2) and `rr1_one_thread.py` 3 times on the default build. Each run was limited to 8 logical CPUs and started only when the Windows CPU use was below 15% (4.6% to 15.0% at the starts as printed, 5.1% to 23.5% at the ends) ✅[^quiet-win]:

| Line | Mac: default / free-threaded build (first lab) | x86-64 Linux quiet, default / free-threaded build | Windows quiet, default build (3 runs) | Windows quiet, free-threaded build (3 runs) |
|---|---|---|---|---|
| TH1b `d.get` update, kept of 400,000, 5 trials per run | 400,000 in 5 of 5 / 111,031 to 125,981 | lost updates in 10 of 15 / 127,824 to 142,644 | 400,000 in 15 of 15 | 134,772 to 144,342 in 15 of 15 |
| TH1c, 1-microsecond interval, 3 trials per run | 159,740 to 164,684 / 102,683 to 122,246 | 147,038 to 170,139 / 128,035 to 146,669 | 162,577 to 169,222 | 135,442 to 146,971 |
| TH4 join after `stop.set()` | 0.000 s / 0.002 s | 0.000 s / 0.000 s | 0.000 s | 0.000 s |
| TH6 opposite order, one trial per run | both timed out / T1 timed out, T2 ok | T1 timed out, T2 ok in 3 of 3 / all three splits | both timed out in 2, T1 timed out and T2 ok in 1 | both timed out in 3 of 3 |
| RR6 TH11's writer under overlapping readers | `TimeoutError` after 2.01 s, 320 / 321 reads | 2.00 s, 414 / 413 to 414 reads | `TimeoutError` after 2.01 s, 411 to 412 reads | `TimeoutError` after 2.01 s, 370 to 411 reads |
| RR6b writer-preferring lock: writer in after | 0.02 s / 0.03 s | 0.02 s / 0.02 s | 0.02 s | 0.02 s |
| RR7b woke after the direct `set_result` | 3.952 s / 3.951 s | 3.950 to 3.951 s / 3.951 s | 3.950 to 3.951 s | 3.950 s |
| Pipeline: 20 jobs of 10 ms on 3 workers | 0.09 s / 0.09 s | 0.07 s / 0.07 s | 0.07 s | 0.07 s |
| PR2 median `Manager` update ÷ median locked `Value` increment | 29 to 52 (default build) | not run | 105 to 111 (107.23 to 122.58 µs against 1.01 to 1.10 µs) | — |
| RR1's single thread, 100,000 updates | 4.5 to 5.5 ms | 9.70 to 15.07 ms | 6.22 to 8.83 ms | — |

Every pipeline run printed the sum 210, a queue peak of 4 and no worker left alive. On the quiet machine the free-threaded build lost updates in every trial again, and the directly resolved future woke only at the watchdog on both builds, so the wave-A exceptions in the table above came from the load. To check the other race probes as well, RR1 to RR4 on the free-threaded build, RR4 on the default build and RR7b on both builds ran once more on 2026-12-03 (01:26 to 01:28 local time), one at a time with the same scripts and interpreters as the wave-A runs, at a Windows CPU use of 6.5% to 24.6% around the runs with one reading of 73.6% ✅[^quiet-win]:

```text
ft  RR1  4 threads x 1,000,000: kept [1324881, 1398127, 1359336, 1340964, 1364217] of 4000000
ft  RR2  box["n"] = box["n"] + 1, 4 x 100,000: kept [128405, 134540, 136692] of 400,000
ft  RR2  box["n"] = box["n"] + 1, 4 x 1,000,000: kept [1336559, 1239411, 1380940] of 4,000,000
ft  RR3  d[k] += 1                kept [130883, 142783, 148093] of 400000
ft  RR3  d[k] = d[k] + 1          kept [134479, 138788, 140795] of 400000
ft  RR3  d[k] = d.get(k, 0) + 1   kept [128789, 134210, 132743] of 400000
ft  RR4  TH1b x20: trials that lost updates: 20 of 20; kept min 132672 max 147392
ft  RR4  TH6 opposite order x20: {'T1 timed out, T2 timed out': 10, 'T1 timed out, T2 ok': 4, 'T1 ok, T2 timed out': 6}
def RR4  TH1b x20: trials that lost updates: 0 of 20; kept min 400000 max 400000
def RR4  TH6 opposite order x20: {'T1 timed out, T2 timed out': 10, 'T1 ok, T2 timed out': 6, 'T1 timed out, T2 ok': 4}
RR7b: woke 3.950 to 3.951 s after the direct set_result in 3 of 3 runs per build (watchdog at 4 s)
```

The lines are the probes' own output lines with the build (`ft` free-threaded, `def` default) and the example added in front; the RR7b line sums up six one-line outputs.

What the quiet runs show ✅[^quiet-win]:
- **Without load, Windows behaved like the Mac and Linux.** The free-threaded build lost updates in every trial of every compound form (TH1b, TH1c, RR1 to RR4: 64 of 64 trials), and TH6's opposite-order trials always ended in a timeout, never with both threads succeeding. The clean free-threaded trials and the "both ok" TH6 outcomes of the busy runs therefore came from the load, as suspected.
- **RR7b:** the directly resolved future woke its task only at the 4 s watchdog in all 12 quiet runs on both builds, as on the Mac and Linux.
- **The default build's short TH1b test lost nothing** in 15 quiet trials and 20 RR4 trials on Windows, where Linux on the same CPU lost updates in 10 of 15: one thread's 100,000 updates took 6.22 to 8.83 ms natively, about 1.2 to 1.8 switch intervals, against 9.70 to 15.07 ms in Linux, so the threads overlapped less. TH1c's 1-microsecond interval still lost updates in every trial.
- **A `Manager` proxy cost more relative to shared memory on Windows:** a median update took 105 to 111 times a locked `Value` increment, against 29 to 52 on the Mac (macOS, `spawn`) and 91 to 128 in the Linux container.
- The waits matched the other platforms: TH11's writer starved until its 2.01 s timeout, the writer-preferring lock let it in after 0.02 s, and the pipeline took 0.07 s.

## 5. Reference & invariants

| Invariant | Evidence |
|---|---|
| Every read-modify-write or check-then-act on shared state needs one lock held across all its steps, on both builds | §3.1 ✅[^faq-library] ✅[^threadsafety], §4.1 TH1, TH1b, TH1c ✅[^lab], §4.5 RR1 to RR3 ✅[^rerun] |
| A condition wait always re-checks its predicate (`wait_for`), because a notify is not stored | §3.2 ✅[^threading], §4.1 TH2 ✅[^lab] |
| Locks taken together are always taken in one global order; blocking acquisitions in risky code carry a timeout | §4.1 TH6 ✅[^lab], §4.5 RR4 ✅[^rerun] |
| A queue makes its own `put` and `get` safe, not the objects passed through it or other shared state; `shutdown()` ends consumers cleanly (3.13) | §3.4 ✅[^queue] |
| Process-shared values need their lock taken explicitly; `Manager` proxies are slower than shared memory | §3.6 ✅[^multiprocessing], §4.2 PR1, PR2 ✅[^lab] |
| Shared memory is closed by every user and unlinked by exactly one (on POSIX systems) | §3.6 ✅[^shared-memory] |
| A process's queue is drained before the process is joined | §3.6 ✅[^multiprocessing], §4.2 PR4 ✅[^lab] |
| An event loop is touched from other threads only through `call_soon_threadsafe` or `run_coroutine_threadsafe` | §3.7 ✅[^asyncio-eventloop], §4.3 AS6 ✅[^lab] |
| Per-request state in `asyncio` code lives in a `ContextVar`, not in `threading.local` | §3.7 ✅[^contextvars], §4.3 AS7 ✅[^lab] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief | What happens instead | Where |
|---|---|---|
| "The GIL makes my code thread-safe" | Only single operations are atomic; check-then-act raced on both builds (8 creations), and compound updates lost increments in every free-threaded trial, and on the default build once threads switched more often or each ran longer than a switch interval | §4.1 TH1, TH1b, TH1c; §4.5 RR1 |
| "No test ever failed, so the counter is fine" | Five default-build trials lost nothing, yet the same code lost 58.8% to 60.1% once the switch interval was cut to 1 microsecond, 29% to 70% with 1,000,000 updates per thread at the default interval, and every free-threaded trial lost 68.5% to 72.2%. On an x86-64 laptop the unchanged default-build test lost updates in 10 of 15 trials. On the default build, forms with no call between the read and the write lost nothing even then, and are still not atomic: a race that does not show up is still a race | §4.1 TH1b, TH1c; §4.5 RR1 to RR3 |
| "`notify()` before `wait()` is harmless" | The notify is lost; a plain `wait()` sleeps until its timeout or forever | §4.1 TH2 |
| "An extra `release()` is harmless" | A plain semaphore grows silently and admits more users than the resource has; only `BoundedSemaphore` notices | §4.1 TH3 |
| "`lru_cache` and `cached_property` compute once" | Under concurrent first calls both computed 8 times; since 3.12 `cached_property` has no lock | §4.1 TH12; `python/iteration-and-functional/decorators-and-functools.md` |
| "A `Manager` dict is a shared dict" | It is a proxy to a server process; an update cost 29 to 52 times a locked `Value` increment, and a read-then-write through it is two separate calls | §4.2 PR2 |
| "`join()` then `get()` is the natural order" | A child with unread queue items may never exit; read first, then join | §4.2 PR4 |
| "`asyncio.Lock` or a future can be used from a thread" | Calls from other threads are not thread-safe; the loop may not wake (1.951 s late in the lab) | §4.3 AS6 |
| "A readers–writer lock lets everyone in eventually" | TH11's lock prefers readers: with readers that kept overlapping, the writer never got in and timed out after 2 s | §4.5 RR6 |
| "A `ContextVar` follows the request into any thread" | Only `asyncio.to_thread` copied it on the default build; `run_in_executor` and a plain `Thread` saw the default, and on the free-threaded build a reused pool worker kept the first request's value | §4.5 RR5 |
| "`threading.local` is fine in async code" | All tasks of a loop share the thread, so they share its locals | §4.3 AS7 |

Limits of this lab: one machine for the first lab; five trials for TH1b, three for TH1c and PR1, three runs of the `Manager` timing, and one run for every other example. The re-runs of 2026-12-02 (§4.5) added a second run of every example on the Mac, a run of the default build on Linux in the `python:3.15.2-slim` container, and repeated trials for TH1b and TH6. A free-threaded run on Linux x86-64 the same day (end of §4.5) added a second architecture and operating system for the free-threaded thread examples; its timings are not compared, because other work loaded the machine ✅[^lab-ft-linux]. A quiet pass on that laptop, pinned to 8 virtual CPUs, then timed TH4, RR6, RR6b, RR7b and the pipeline on both builds ✅[^quiet-x86]. Races are probabilistic: the exact lost counts will differ between runs and machines, and a trial can lose nothing, so the probes establish that updates can be lost, not how many. Windows was first left untested (its default start method is also `spawn`); later on 2026-12-02 every script ran natively on Windows, twice, on a machine that other work kept busy, so those runs compare outcomes, not times, and their free-threaded trials lost updates less often than on the Mac and Linux (end of §4.5) ✅[^lab-win-native]; a quiet native pass a few hours later timed the timed examples and found the free-threaded build losing updates in every trial again ✅[^quiet-win]. Signal behaviour on Windows differs (§3.8).

## Verification status
- Verified: 118 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: CPython 3.15.2, `python3.15 -I` and `python3.15t -I`, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), 2026-12-01, one run at a time at 1-minute load averages of 3.63 to 10.10 (§4.4); scripts `sync_threads.py` (both builds), `sync_processes.py`, `bench_manager.py` (three runs) and `sync_asyncio.py` with their outputs in §4.1 to §4.4. Rank 1 (primary measurement). Backs: Summary, §2–§5. [^lab]
- Re-runs: 2026-12-02. All §4 scripts and the pipeline of `python/concurrency/synchronization-primitives.md` ran again with `python3.15 -I` and `python3.15t -I` (CPython 3.15.2, Homebrew) on the same Mac, and with `python3 -I` in the `python:3.15.2-slim` container (CPython 3.15.2, GCC 14.2.0, Linux aarch64, default build, `forkserver`; once with `spawn`); probes RR1 to RR8, and the follow-ups RR6b, RR7b and RR8b run later the same day (on the Mac with both builds; RR8b also in the container), are in §4.5 with their code and output. Results: the qualitative outputs matched; TH1b's update lost updates on the default build in 2 of 45 trials on the Mac and none of 25 in the container at 100,000 updates per thread, and in all 15 trials (29% to 70%) at 1,000,000; forms with no call between read and write kept every update on the default build and lost updates on the free-threaded build; TH6's split varied on both builds; `ContextVar` reached threads only through `to_thread` on the default build; TH11's writer starved, and a writer-preferring variant let the writer in after 0.02 to 0.03 s; AS6's lag tracked the `wait_for` timeout, and with no timer pending the task woke only at another thread's `call_soon_threadsafe` 4 s later; an extra release of `multiprocessing.BoundedSemaphore(2)` or `(3)` raised nothing on macOS, while `BoundedSemaphore(1)` there and every start value on Linux raised `ValueError`. Counts and timings vary between runs. Rank 1 (primary measurement). Backs: Summary, §2.2, §3.1, §3.3, §3.7, §4.1, §4.3, §4.5, §5, §6. [^rerun]
- Free-threaded re-run on Linux x86-64: 2026-12-02, `python3.15t -I` (CPython 3.15.2 free-threaded build, compiled from the 3.15.2 source tarball with GCC 14.2.0) in the image `pylab-ft:3.15.2`, based on the linux/amd64 variant of `python:3.15.2-slim`, `--network none`, Docker Desktop 29.9.2 on Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H, 12 CPUs in the container); the recipe and the runner are in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2. Scripts: `sync_threads.py`, RR1 to RR6b, RR7b, RR8b and `sync_pipeline.py`, as printed in §4.1, §4.5 and `python/concurrency/synchronization-primitives.md`; results at the end of §4.5. Other agents' work ran on the machine at the same time (1-minute load average 1.96 to 7.04 inside the engine's virtual machine), so timings are not compared. Two runs. Results: every compound update lost updates in every trial (TH1b kept 131,715 to 148,170 of 400,000); TH6's opposite order timed out only T1 in all 42 trials; the other outcomes matched the Mac's free-threaded runs, and RR8b matched Linux. Rank 1 (primary measurement). Backs: §2.2, §4.5, §6. [^lab-ft-linux]
- Quiet pass on x86-64: 2026-12-02, 18:14–18:18 local time, the same laptop with nothing else running; `sync_threads.py`, `probe_rwlock_starve.py`, `rw_writer_pref.py`, `as6_nowake.py` and `sync_pipeline.py`, 3 runs per build, the default build (`python3 -I`) in the `python:3.15.2-slim` linux/amd64 image and the free-threaded build (`python3.15t -I`) in `pylab-ft:3.15.2`, one container per run, `--network none`, `--cpuset-cpus=0-7` (8 of the virtual machine's 12 virtual CPUs); `rr1_one_thread.py` 3 times on the default build with the same pinning; 1-minute load average of the WSL 2 virtual machine 0.13 to 0.82 and Windows CPU use 5.0% to 15.0% around the runs. Results, script and load log at the end of §4.5; runner in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2. Rank 1 (primary measurement). Backs: §2.2, §3.1, §4.5, §6. [^quiet-x86]
- Native Windows lab: 2026-12-02, 23:39 to 23:56 local time, the same laptop (Intel Core i7-10750H, 12 logical CPUs), Windows 11 Pro 10.0.26300 x64, Smart App Control off. CPython 3.15.2 from python.org: the default build from the `python` NuGet package (`python -I`) and the free-threaded build from the `python-freethreaded` NuGet package (`python3.15t.exe -I`), both Authenticode-signed by the Python Software Foundation; the download checks and the runner are in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2. Two runs: `sync_processes.py`, `sync_asyncio.py` and RR7 on the default build; `sync_threads.py`, RR1 to RR6b, RR7b, RR8, RR8b and the pipeline on both builds; then by hand `as6_nowake.py` 4 more times per build, an 8-run variant of it with a 1 s delay before `set_result`, and `as9_win.py` (results and scripts at the end of §4.5). Other agents' work kept the Windows CPU use at 34.8% to 100%, so timings are not compared. Results: the outcomes matched the Mac's apart from the table at the end of §4.5; Windows checked every `BoundedSemaphore` start value; `SIGUSR1` and `loop.add_signal_handler()` are missing; free-threaded trials kept every update in 22 of 96; a directly resolved future sometimes woke its task early on the busy machine, and always at the watchdog when the loop was already waiting. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: §2.2, §3.3, §3.8, §4.5, §6. [^lab-win-native]
- Native quiet pass on Windows: 2026-12-03, 00:35–00:46 local time, the same laptop with nothing else running, Windows 11 Pro 10.0.26300 x64; CPython 3.15.2 python.org default build (`python -I`) and free-threaded build (`python3.15t.exe -I`); `sync_threads.py`, `probe_rwlock_starve.py`, `rw_writer_pref.py`, `as6_nowake.py` and `sync_pipeline.py` 3 times per build, `bench_manager.py` and `rr1_one_thread.py` 3 times on the default build, each run limited to 8 logical CPUs and started below 15% Windows CPU use; runner in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.2. Re-check on the quiet machine, 01:26–01:28: `probe_longer.py`, `probe_nocall.py`, `probe_switch.py` and `probe_repeat.py 20` on the free-threaded build, `probe_repeat.py 20` on the default build and `as6_nowake.py` 3 times per build (Windows CPU use 6.5% to 24.6% around the runs, one reading of 73.6%). Results at the end of §4.5. Programs and outputs: [`research/python/best-practices-lab/windows-lab-2026-12-02/`](../../../research/python/best-practices-lab/windows-lab-2026-12-02/README.md). Rank 1 (primary measurement). Backs: §2.2, §3.1, §4.5, §6. [^quiet-win]
- [CPython source: Lib/multiprocessing/synchronize.py at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Lib/multiprocessing/synchronize.py) — CPython core developers, 2026. Rank 1. Backs: §3.3 (`BoundedSemaphore` passes its start value as the maximum value of its `SemLock`, `Semaphore` passes `SEM_VALUE_MAX`; read on 2026-12-02). [^mp-synchronize]
- [threading — Thread-based parallelism](https://docs.python.org/3/library/threading.html) — Python Software Foundation, living. Rank 1. Backs: §2.1, §3.2, §3.3, §3.5, §5. [^threading]
- [Library and Extension FAQ](https://docs.python.org/3/faq/library.html) — Python Software Foundation, living. Rank 1. Backs: §3.1 (which operations are atomic under the GIL), §5. [^faq-library]
- [queue — A synchronized queue class](https://docs.python.org/3/library/queue.html) — Python Software Foundation, living. Rank 1. Backs: §2.1, §3.4, §5. [^queue]
- [CPython source: Python/bytecodes.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/bytecodes.c) — CPython core developers, 2026. Rank 1. Backs: §3.1 (where the default build checks for a thread switch: the `RESUME`, `JUMP_BACKWARD` and generic `CALL` macros include `_CHECK_PERIODIC_IF_NOT_YIELD_FROM`, `_CHECK_PERIODIC` and `_CHECK_PERIODIC_AT_END`; `CALL_LIST_APPEND`, `CALL_LEN` and `CALL_ISINSTANCE` include none). [^bytecodes]
- [Thread Safety Guarantees](https://docs.python.org/3/library/threadsafety.html) — Python Software Foundation, living. Rank 1. Backs: §3.1 (free-threaded build), §5. [^threadsafety]
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html) — Python Software Foundation, living. Rank 1. Backs: §3.1, §3.7 (`thread_inherit_context`: on by default only on the free-threaded build). [^free-threading]
- [concurrent.futures — Launching parallel tasks](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living. Rank 1. Backs: §3.5. [^futures]
- [multiprocessing — Process-based parallelism](https://docs.python.org/3/library/multiprocessing.html) — Python Software Foundation, living. Rank 1. Backs: §2.1, §3.3 (`BoundedSemaphore` on macOS), §3.6, §5. [^multiprocessing]
- [CPython source: Modules/_multiprocessing/semaphore.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Modules/_multiprocessing/semaphore.c) — CPython core developers, 2026. Rank 1. Backs: §3.3 (where `sem_getvalue()` is broken, `release()` checks only a semaphore whose start value is 1; on Windows the semaphore is created with `CreateSemaphore(NULL, val, max, NULL)`, and a `ReleaseSemaphore` that fails with `ERROR_TOO_MANY_POSTS` raises `ValueError("semaphore or lock released too many times")`, read on 2026-12-02). [^mp-semaphore]
- [multiprocessing.shared_memory — Shared memory for direct access across processes](https://docs.python.org/3/library/multiprocessing.shared_memory.html) — Python Software Foundation, living. Rank 1. Backs: §3.6, §5. [^shared-memory]
- [Synchronization Primitives](https://docs.python.org/3/library/asyncio-sync.html) — Python Software Foundation, living. Rank 1. Backs: §1, §2.1, §3.7. [^asyncio-sync]
- [Futures](https://docs.python.org/3/library/asyncio-future.html) — Python Software Foundation, living. Rank 1. Backs: §3.7 (`asyncio.Future` is not thread-safe). [^asyncio-future]
- [Developing with asyncio](https://docs.python.org/3/library/asyncio-dev.html) — Python Software Foundation, living. Rank 1. Backs: §3.7 (almost all `asyncio` objects are not thread-safe). [^asyncio-dev]
- [Platform Support](https://docs.python.org/3/library/asyncio-platforms.html) — Python Software Foundation, living. Rank 1. Backs: §3.8 (no signal handlers on Windows event loops). [^asyncio-platforms]
- [Queues](https://docs.python.org/3/library/asyncio-queue.html) — Python Software Foundation, living. Rank 1. Backs: §3.4. [^asyncio-queue]
- [Event loop](https://docs.python.org/3/library/asyncio-eventloop.html) — Python Software Foundation, living. Rank 1. Backs: §3.7, §3.8, §5. [^asyncio-eventloop]
- [Coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html) — Python Software Foundation, living. Rank 1. Backs: §3.7. [^asyncio-task]
- [contextvars — Context Variables](https://docs.python.org/3/library/contextvars.html) — Python Software Foundation, living. Rank 1. Backs: §3.7 (each thread has its own context stack), §5. [^contextvars]
- [signal — Set handlers for asynchronous events](https://docs.python.org/3/library/signal.html) — Python Software Foundation, living. Rank 1. Backs: §3.8 (handlers run in the main thread; on Windows `signal()` takes only `SIGABRT`, `SIGFPE`, `SIGILL`, `SIGINT`, `SIGSEGV`, `SIGTERM` or `SIGBREAK`; `SIGUSR1` is Unix only). [^signal]

## Related
- `python/concurrency/synchronization-primitives.md` — how to choose and combine the primitives (synthesized from this notebook).
- `python/best-practices/concurrency-and-synchronization.md` — the practices, `PY-K`.
- `python/concurrency/threads-processes-and-the-gil.md` — the GIL, threads, processes, executors and the free-threaded build.
- `python/concurrency/asyncio-coroutines-and-tasks.md` — coroutines, tasks, cancellation and timeouts.
- `concurrency/shared-state-and-data-races.md` — data races across languages.
