---
schema: knowledge-doc/v1
type: reference
topic: python/best-practices
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), macOS 26.1 arm64 (Apple M2), lab of 2026-12-01", "Python 3.15 documentation (threading, queue, concurrent.futures, multiprocessing, asyncio, contextvars, signal, functools, thread safety, free threading) as served on 2026-12-01"]
last-verified: 2026-12-01
last-updated: 2026-12-01
tags: [python, best-practices, concurrency, synchronization, threading, lock, condition, semaphore, event, queue, shutdown, deadlock, executors, contextvars, asyncio, call-soon-threadsafe, multiprocessing, shared-memory, free-threading, signals]
derived-from: [python/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Python best practices: concurrency and synchronization

## Summary
**TL;DR:** Sixteen practices for code that runs threads, processes or `asyncio` tasks: choose the model by the bottleneck, hold one lock across every multi-step update, prefer bounded queues with `shutdown()`, wait on conditions with a predicate, take locks in one order with timeouts, cap concurrency with bounded semaphores, stop workers with events, let executors surface errors, keep per-request state in context variables, cross into an event loop only through its thread-safe calls, lock process-shared values, release shared memory, drain queues before joining, test on the free-threaded build, expect caches to compute more than once, and handle signals on the main thread. The lab's failures were silent: 8 threads created a "single" client 8 times; an unlocked compound update lost 68.5% to 72.2% of 400,000 increments in every free-threaded trial, and on the default build none in five trials but about 60% once threads were switched every microsecond; 4 processes kept 22,737 to 25,970 of 80,000 unlocked increments; and a future completed from another thread woke its task 1.951 s late ✅[^lab].
**Use this when:** you write or review code with `threading`, `concurrent.futures`, `multiprocessing` or `asyncio`, or move threaded code to the free-threaded build.
**Not this doc:** each primitive demonstrated with its output → `python/concurrency/synchronization-deep-dive.md`; how to choose and combine primitives → `python/concurrency/synchronization-primitives.md`; the global interpreter lock (GIL), threads, processes, executors and their measured speed-ups → `python/concurrency/threads-processes-and-the-gil.md`; tasks, `TaskGroup`, cancellation and timeouts → `python/concurrency/asyncio-coroutines-and-tasks.md`; never swallowing `CancelledError` → `python/best-practices/errors-and-exceptions.md`.

## Scope
Practices `PY-K1` to `PY-K16`. The thread examples ran on both builds, the process and `asyncio` examples on the default build, all on 2026-12-01; scripts and outputs are in `python/concurrency/synchronization-deep-dive.md` §4 ✅[^lab]. The race examples ran three to five trials each: the exact counts vary between trials and machines, and a trial can lose nothing, so they show that updates can be lost, not how many. The `Manager` cost is a range over three timing runs. Applies values are defined in `python/best-practices/python-best-practices-lab-deep-dive.md` §2.3: `always` (default choice) · `hot path` · `large data` · `startup` · `untrusted input` · `library code` · `min version` · `free-threaded` · `no gain`.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Race condition | A result that depends on which thread or process happens to run first | Two people editing the same paper form at once: each erases the other's change |
| Check-then-act | Testing a condition, then acting on it as if it were still true | Seeing an empty parking space, then finding it taken when you arrive |
| Deadlock | Two workers each holding what the other needs, both waiting forever | Two cars on a one-lane bridge, each waiting for the other to back up |
| Backpressure | A full queue making the producer wait, so work cannot pile up without limit | A restaurant that stops seating guests while the kitchen is full |
| Event loop | The scheduler that runs `asyncio` tasks on one thread, switching at each `await` | A single waiter serving many tables, moving on while each table reads the menu |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `PY-K1` | Threads added to speed up pure-Python computation; processes for input/output (I/O) waits | Threads for waiting on I/O, or `asyncio` when the libraries offer non-blocking `async` calls; processes, `InterpreterPoolExecutor` or the free-threaded build for central processing unit (CPU)-bound Python | always | Under the GIL only one thread runs Python code at once ✅[^threading]; blocking code called directly in a coroutine delays every task ✅[^asyncio-dev]; measured speed-ups: `python/concurrency/threads-processes-and-the-gil.md` |
| `PY-K2` | `if key not in cache: cache[key] = make()`; `d[k] = d.get(k, 0) + 1` from several threads | One lock held across every step of a check-then-act or read-modify-write, on both builds | always | Read-modify-write is not atomic with the GIL ✅[^faq-library] or without it ✅[^threadsafety]; without a lock 8 threads created a client 8 times on both builds, and the compound update lost increments in every free-threaded trial, and on the default build once the switch interval was cut to 1 microsecond ✅[^lab] |
| `PY-K3` | Threads sharing lists and dicts guarded by locks; sentinel `None` items to stop consumers | A bounded `queue.Queue(maxsize=n)` between producers and consumers; `join()`, then `shutdown()` to end consumers | always; `shutdown` min version 3.13 | After `shutdown()`, `put()` raises `ShutDown`, and `get()` raises it once the queue is empty ✅[^queue]; the lab pipeline summed to 210 with at most 4 queued items, and all workers ended ✅[^lab] |
| `PY-K4` | `cond.wait()` without re-checking state; `if not ready: cond.wait()` | Threads: `cond.wait_for(predicate, timeout=...)`, then check its result; `asyncio`: `await cond.wait_for(predicate)`, inside `asyncio.timeout()` if it needs a limit | always | The docs' waiting loop is `while not predicate(): cv.wait()`, and a timed-out `wait_for` returns a false value ✅[^threading]; the `asyncio` version takes no timeout ✅[^asyncio-sync]; a plain `wait()` after the `notify()` slept its full 0.5 s, `wait_for` returned at once ✅[^lab] |
| `PY-K5` | Two locks taken in different orders in different functions; callbacks run while holding a lock | One global lock order; `acquire(timeout=...)` where a hang would be silent; no foreign code under a lock; `RLock` only for code that re-enters | always | With opposite orders, 0.5 s acquire timeouts fired in both threads on the default build and in one on the free-threaded build; with one order both finished; a `Lock` could not be re-acquired by its holder, an `RLock` could ✅[^lab] |
| `PY-K6` | A `Semaphore` guarding a pool of connections or workers | `BoundedSemaphore(n)` (threads, processes and `asyncio`) | always | It raises `ValueError` on an extra release ✅[^threading]; the plain semaphore grew to 4 silently, the bounded one raised; the pools never exceeded 3 (threads) and 2 (tasks) users ✅[^lab] |
| `PY-K7` | Worker loops with `time.sleep(...)`, stopped by daemon flags or by killing the process | A `threading.Event`: loop on `while not stop.wait(interval):`, then `stop.set()` and `join()` | always | `set()` wakes every waiter ✅[^threading]; `join()` returned 0.000 s (default build) and 0.002 s (free-threaded build) after `set()` ✅[^lab]; daemon threads: `python/concurrency/threads-processes-and-the-gil.md` |
| `PY-K8` | Raw threads whose exceptions only print to stderr; executors never shut down | `with ThreadPoolExecutor(...) as ex:`, results through `as_completed()` and `future.result()`; a `threading.excepthook` for raw threads | always | `with` shuts the executor down ✅[^futures]; `result()` re-raises the call's exception ✅[^futures]; `as_completed` yielded in completion order and the hook received a raw thread's error ✅[^lab] |
| `PY-K9` | `threading.local` holding per-request data in `asyncio` code | `contextvars.ContextVar`; keep `threading.local` for code that is purely threaded | always | Tasks run in a copy of the current context, and `to_thread` propagates it ✅[^asyncio-task]; two tasks on one thread overwrote each other's `threading.local`, while each kept its `ContextVar` ✅[^lab] |
| `PY-K10` | A worker thread that sets an `asyncio` future, puts to an `asyncio.Queue` or calls loop methods directly | `loop.call_soon_threadsafe(...)` or `asyncio.run_coroutine_threadsafe(coro, loop)` from other threads; `asyncio.to_thread()` for blocking calls | always | `asyncio` primitives are not thread-safe ✅[^asyncio-sync]; `call_soon_threadsafe` must be used from other threads ✅[^asyncio-eventloop]; the direct call woke its task 1.951 s late, the thread-safe call at once ✅[^lab] |
| `PY-K11` | `v.value += 1` on a `multiprocessing.Value`; a `Manager` dict updated in a tight loop | `with v.get_lock(): v.value += 1`; batch work per process and send results back instead of updating a proxy per item | hot path | The docs' increment takes `get_lock()`, and manager proxies are slower than shared memory ✅[^multiprocessing]; unlocked, 4 processes kept 22,737 to 25,970 of 80,000 in three trials; a `Manager` update took a median 24.7 to 43.9 µs (microseconds), 29 to 52 times the 0.84 µs of a locked `Value` increment ✅[^lab] |
| `PY-K12` | `SharedMemory` blocks created and never freed | Every process calls `close()`; exactly one calls `unlink()`; or use `SharedMemoryManager` | always | Blocks may outlive their creator, and `unlink()` runs once per block, whatever the number of handles ✅[^shared-memory]; after `unlink()` the name no longer existed ✅[^lab] |
| `PY-K13` | `p.join()` before reading the results the child put on a `multiprocessing.Queue` | Read (`get()`) every item a child produced, then `join()` it | always | A process with unflushed queue items waits before exiting; a manager's queue does not have this issue ✅[^multiprocessing]; the child holding 10 MB was alive after `join(timeout=2)` and exited once the parent read it ✅[^lab] |
| `PY-K14` | Threaded code tested only on the default build; compound operations on shared built-ins trusted to their internal locks; one iterator shared by threads | Test on `python3.15t`; lock compound operations yourself; give each thread its own iterator | free-threaded | The docs recommend `threading.Lock` over the built-ins' internal locks, and warn about shared iterators ✅[^free-threading]; the compound update lost 68.5% to 72.2% of 400,000 increments in every free-threaded trial, against nothing in five default-build trials ✅[^lab] |
| `PY-K15` | `@lru_cache` or `@cached_property` relied on to run an expensive or side-effecting body once | Treat them as caches, not as once-only guarantees; guard true one-time work with a lock | always | The wrapped function may run more than once under threads, and `cached_property` has no lock since 3.12 ✅[^functools]; 8 concurrent first calls ran each body 8 times ✅[^lab] |
| `PY-K16` | `signal.signal(...)` called from a worker thread; signal handlers doing real work in `asyncio` programs | Install handlers on the main thread; in `asyncio`, `loop.add_signal_handler()`; keep handlers short | always | Handlers run only in the main thread, which alone may install them ✅[^signal]; the lab's handler ran in `MainThread`, and a worker thread got `ValueError` ✅[^lab] |

## Lookup notes
### `PY-K1` Choose the model by the bottleneck
**Prefer:** `ThreadPoolExecutor` for many network or disk waits through blocking libraries; `asyncio` when the libraries offer `async` calls; `ProcessPoolExecutor` or `InterpreterPoolExecutor` for CPU-bound Python on the default build
**Avoid:** threads for pure-Python number crunching under the GIL; blocking calls (`urllib.request.urlopen`, `time.sleep`, large file reads) made directly inside a coroutine
**Why:** with the GIL only one thread runs Python code at a time ✅[^threading], so threads overlap waiting but not computing. Blocking code called directly in a coroutine delays every other task and I/O operation by as long as it runs, so the `asyncio` guide sends such code to an executor ✅[^asyncio-dev], for example through `await asyncio.to_thread(func)` ✅[^asyncio-task]. The measured speed-ups of each option on both builds are in `python/concurrency/threads-processes-and-the-gil.md`; this catalog does not repeat them.

### `PY-K2` One lock per multi-step update
**Prefer:** `with lock: if key not in cache: cache[key] = make()` · `with lock: counts[k] = counts.get(k, 0) + 1`
**Avoid:** the same code without the lock, "because the GIL protects it"
**Why:** single operations such as `L.append(x)` are atomic, while `D[x] = D[x] + 1` is not; the documentation for the default build says "When in doubt, use a mutex!" ✅[^faq-library], and the free-threaded build gives the same two answers ✅[^threadsafety]. In the lab `list.append` from 4 threads lost nothing in five trials per build, but the unlocked check-then-act created 8 clients on both builds, and the compound update kept 111,031 to 125,981 of 400,000 increments on the free-threaded build. On the default build it kept all 400,000 in five trials, and 159,740 to 164,684 once threads were switched every microsecond instead of every 5 ms ✅[^lab]: Python switches threads only between bytecode instructions, at a rate `sys.setswitchinterval()` sets ✅[^faq-library].

### `PY-K3` Hand work over through bounded queues
**Prefer:** `jobs = queue.Queue(maxsize=100)`; workers loop on `jobs.get()` and call `task_done()`; the producer calls `jobs.join()` then `jobs.shutdown()`
**Avoid:** shared lists polled by workers; an unbounded queue in front of slow consumers; `None` sentinels counted per worker
**Why:** the queue does its own locking for the items it holds (it does not protect the objects inside them, so a producer stops using an item once it is put, and other shared state keeps its lock), a full bounded queue blocks the producer, and since 3.13 `get()` raises `ShutDown` once a shut-down queue is empty ✅[^queue]; in the lab, `shutdown()` ended both workers blocked in `get()` ✅[^lab]. The lab pipeline (worked example of `python/concurrency/synchronization-primitives.md`) summed 1 to 20 correctly on both builds with at most 4 items queued ✅[^lab]. `asyncio.Queue` has the same `shutdown()` since 3.13 ✅[^asyncio-queue].

### `PY-K4` Wait with a predicate
**Prefer:** `with cond:` then `if not cond.wait_for(lambda: buf, timeout=5): raise TimeoutError("no work")` · in `asyncio`, `async with asyncio.timeout(5):` around `async with cond: await cond.wait_for(lambda: buf)`
**Avoid:** `with cond: cond.wait()` with no state check; changing the state after a `wait_for` that timed out
**Why:** `notify()` wakes a thread waiting on the condition, if any ✅[^threading], so a notification sent before anyone waits wakes no one. The lab's plain `wait()` slept its whole 0.5 s timeout after an early notify, while `wait_for` saw the state and returned at once ✅[^lab]. A timed-out `wait_for` returns the predicate's last value, which evaluates to false ✅[^threading], so code that goes on regardless pops from an empty buffer or overfills a full one; the lab's buffer and readers–writer lock raise `TimeoutError` instead. The `asyncio` `Condition.wait_for(predicate)` has no timeout parameter ✅[^asyncio-sync], so a limit comes from `asyncio.timeout()`.

### `PY-K5` Lock order, timeouts and re-entry
**Prefer:** a fixed order (for example by account id) whenever two locks are held together; `if not lock.acquire(timeout=2): raise TimeoutError(...)` in code that could block for good
**Avoid:** calling callbacks, logging handlers or other components while holding a lock; `Lock` in code that calls itself while holding it
**Why:** in the lab two threads each took one lock, slept 0.05 s, then asked for the other with a 0.5 s timeout. In opposite orders the timeouts fired in both threads on the default build, and in T1 on the free-threaded build, which let T2 finish; in one order both finished ✅[^lab]. Without the timeouts, both opposite-order runs would have hung for good. A `Lock` blocks its own holder (the lab's re-acquire returned `False`), an `RLock` lets the holder in again but must be released by that thread ✅[^lab].

### `PY-K6` Bounded semaphores for pools
**Prefer:** `pool = threading.BoundedSemaphore(10)` with `with pool:` · `asyncio.BoundedSemaphore(10)` for tasks
**Avoid:** `Semaphore(10)` with manual `release()` calls on error paths
**Why:** a bug that releases twice silently adds capacity to a plain semaphore (the lab's grew to 4); `BoundedSemaphore` raises `ValueError` instead ✅[^threading] ✅[^asyncio-sync]. Both kinds held their limits in the lab: 3 threads and 2 tasks at most ✅[^lab].

### `PY-K7` Stop workers with an `Event`
**Prefer:** `while not stop.wait(1.0): poll()` in the worker; `stop.set(); worker.join(timeout=5)` at shutdown
**Avoid:** `while True: poll(); time.sleep(1.0)` stopped by exiting the process
**Why:** `set()` wakes every thread waiting on the event ✅[^threading], so `stop.wait(interval)` both paces the loop and ends it as soon as the event is set: the lab's `join()` returned 0.000 s (default build) and 0.002 s (free-threaded build) after `set()`, printed to the millisecond ✅[^lab]. Why daemon threads are no substitute: `python/concurrency/threads-processes-and-the-gil.md`.

### `PY-K8` Let executors carry errors
**Prefer:** `with ThreadPoolExecutor(max_workers=8) as ex: futures = [ex.submit(f, x) for x in xs]` then `for fut in as_completed(futures): use(fut.result())`
**Avoid:** raw `Thread` objects whose target may raise; executors created and never shut down
**Why:** an exception in a raw thread goes only to `threading.excepthook` ✅[^threading], while a future stores it and `result()` raises it in the caller ✅[^futures]. Using the executor in `with` shuts it down and waits for its work ✅[^futures]. For jobs submitted as 0.15 s, 0.05 s and 0.10 s sleeps, the lab's `as_completed` returned 0.05, 0.1, 0.15; `result()` re-raised the failing job's `ValueError`; and the hook received a raw thread's `ZeroDivisionError` ✅[^lab].

### `PY-K9` Context variables for per-request state
**Prefer:** `request_id: ContextVar[str] = ContextVar("request_id", default="-")`, set at the start of each request task
**Avoid:** `threading.local()` for request data in `asyncio` code
**Why:** all tasks of one loop share its thread, so a thread-local value set by one task is read by the next: the lab's `req1` read `req2` ✅[^lab]. Each task runs in its own copy of the context, and `to_thread` carries it into the worker thread ✅[^asyncio-task]; the lab's `ContextVar` kept `req1` and `req2` apart in both places ✅[^lab].

### `PY-K10` Enter the event loop only through its thread-safe doors
**Prefer:** `loop.call_soon_threadsafe(fut.set_result, value)` · `asyncio.run_coroutine_threadsafe(coro, loop).result(timeout=5)` from a worker thread · `await asyncio.to_thread(blocking_call)` from a coroutine
**Avoid:** `fut.set_result(...)`, `queue.put_nowait(...)` or `loop.call_soon(...)` from another thread
**Why:** `asyncio` objects are not thread-safe ✅[^asyncio-sync], and `call_soon_threadsafe` exists because `call_soon` is not ✅[^asyncio-eventloop]. A direct call can also leave the loop asleep: the lab's task woke 1.951 s after the thread resolved its future, while through `call_soon_threadsafe` it woke at once (0.000 s) ✅[^lab]. The delay matches the loop sleeping until its next timer, the 2 s `wait_for` timeout that started 0.05 s before the thread acted (2 s − 0.05 s ≈ 1.95 s).

### `PY-K11` Locks for shared values; no proxies in hot loops
**Prefer:** `with counter.get_lock(): counter.value += 1` · per-process partial results returned through a pool or queue and combined once
**Avoid:** `counter.value += 1` across processes; `manager_dict[k] += 1` per item
**Why:** each read and each write of a `Value` takes its lock, but `+=` is a read then a write, which is not atomic; the documented increment holds `get_lock()` across both ✅[^multiprocessing]. In the lab 4 processes kept 22,737 to 25,970 of 80,000 unlocked increments over three trials. A `Manager` dict update (`d["n"] = d["n"] + 1`, two calls into the manager's process) took a median 24.70, 43.93 and 34.99 µs in three runs, against 0.84 µs for a locked `Value` increment: 29 to 52 times as long (24.70 / 0.84 ≈ 29; 43.93 / 0.84 ≈ 52) ✅[^lab]. The documentation notes that manager proxies are slower than shared memory ✅[^multiprocessing].

### `PY-K12` Release shared memory
**Prefer:** `with SharedMemoryManager() as smm: block = smm.SharedMemory(size)` · or `shm.close()` in every process and `shm.unlink()` once
**Avoid:** creating blocks and relying on process exit to clean them up
**Why:** shared memory blocks may outlive the process that created them; `unlink()` must run once per block, whatever the number of handles ✅[^shared-memory]. On POSIX (Portable Operating System Interface) systems a resource tracker process also cleans up blocks that all processes left behind, unless `track=False`; on Windows `unlink()` does nothing, and a block disappears once every handle is closed ✅[^shared-memory]. In the lab (macOS), after `unlink()` attaching by name raised `FileNotFoundError` ✅[^lab].

### `PY-K13` Drain, then join
**Prefer:** `results = [q.get(timeout=…) for _ in workers]`, then `for p in workers: p.join()`
**Avoid:** `for p in workers: p.join()` followed by reading `q`
**Why:** a process that has put items on a queue waits, before it exits, until its feeder thread has pushed them into the pipe ✅[^multiprocessing]. The lab's child, holding a 10 MB item, was still alive after `join(timeout=2)`, and exited with code 0 once the parent read the item ✅[^lab].
**Exceptions:** a queue created by a manager does not have this issue ✅[^multiprocessing], at the cost of a call into the manager's process per operation (`PY-K11`). A child can call `cancel_join_thread()` to exit without flushing, which the documentation says is likely to lose the queued data ✅[^multiprocessing].

### `PY-K14` Test on the free-threaded build
**Prefer:** running the threaded test suite on `python3.15t` as well; explicit locks around compound operations; one iterator per thread
**Avoid:** "it never failed in tests" as proof of thread safety
**Why:** the free-threaded build's built-in types use internal locks for single operations, and its documentation still recommends `threading.Lock` rather than relying on them, and warns that sharing an iterator between threads can skip or repeat items ✅[^free-threading]. The same compound update lost 274,019 to 288,969 of 400,000 increments in every free-threaded trial, (400,000 − 125,981) / 400,000 = 68.5% to (400,000 − 111,031) / 400,000 = 72.2%, while all five default-build trials lost nothing ✅[^lab]. A clean run proves nothing: on the default build the same code lost 58.8% to 60.1% once threads were switched every microsecond (`PY-K2`) ✅[^lab].

### `PY-K15` Caches are not once-only
**Prefer:** `with init_lock:` around one-time initialization that must not repeat (opening a pool, writing a file); caches only for pure results
**Avoid:** `@lru_cache` or `@cached_property` on a function whose side effects must happen once
**Why:** the `lru_cache` documentation says the wrapped function may be called more than once when threads call it before the first call has finished, and `cached_property` lost its lock in 3.12 ✅[^functools]. Eight threads calling at once ran each body 8 times in the lab ✅[^lab].

### `PY-K16` Signals on the main thread
**Prefer:** `loop.add_signal_handler(signal.SIGTERM, stop_event.set)` in `asyncio` programs; a handler that only sets a flag or event in threaded programs
**Avoid:** `signal.signal(...)` from worker threads; long work inside a handler
**Why:** Python runs signal handlers only in the main thread of the main interpreter, and only that thread may install them ✅[^signal]. The lab's handler ran in `MainThread`, and a worker thread's `signal.signal()` raised `ValueError: signal only works in main thread of the main interpreter` ✅[^lab]. `add_signal_handler` delivers the signal as a callback on the loop ✅[^asyncio-eventloop].

## Takeaways
- Hold one lock across every check-then-act and read-modify-write on shared state, on both builds. [rule-candidate]
- Prefer bounded queues with `join()` and `shutdown()` to shared state. [rule-candidate]
- Always wait on a condition with `wait_for(predicate)`, and with a timeout, check its result before changing the state. [rule-candidate]
- Never touch `asyncio` objects from another thread except through `call_soon_threadsafe` or `run_coroutine_threadsafe`. [rule-candidate]
- Use `ContextVar`, not `threading.local`, for per-request state in `asyncio` code.
- Read a child process's queued results before joining it; `unlink()` shared memory exactly once.
- Run threaded tests on the free-threaded build.

## Verification status
- Verified: 87 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-01

## References
- Lab: CPython 3.15.2, `python3.15 -I` and `python3.15t -I`, macOS 26.1 arm64 (Apple M2, 8 logical CPUs), 2026-12-01; scripts `sync_threads.py` (both builds), `sync_processes.py`, `sync_asyncio.py` and their outputs in `python/concurrency/synchronization-deep-dive.md` §4, and `sync_pipeline.py` in `python/concurrency/synchronization-primitives.md`. Rank 1 (primary measurement). Backs: Summary, Scope, Catalog, Lookup notes. [^lab]
- [Library and Extension FAQ](https://docs.python.org/3/faq/library.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K2`; Lookup notes `PY-K2` (atomic operations under the GIL). [^faq-library]
- [threading — Thread-based parallelism](https://docs.python.org/3/library/threading.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K1`, `PY-K4`, `PY-K6`, `PY-K7`; Lookup notes `PY-K8`. [^threading]
- [Thread Safety Guarantees](https://docs.python.org/3/library/threadsafety.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K2`. [^threadsafety]
- [queue — A synchronized queue class](https://docs.python.org/3/library/queue.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K3`. [^queue]
- [Queues](https://docs.python.org/3/library/asyncio-queue.html) — Python Software Foundation, living. Rank 1. Backs: Lookup notes `PY-K3`. [^asyncio-queue]
- [concurrent.futures — Launching parallel tasks](https://docs.python.org/3/library/concurrent.futures.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K8`. [^futures]
- [Developing with asyncio](https://docs.python.org/3/library/asyncio-dev.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K1`; Lookup notes `PY-K1` (blocking code). [^asyncio-dev]
- [Coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K9`; Lookup notes `PY-K1` (`to_thread`). [^asyncio-task]
- [Synchronization Primitives](https://docs.python.org/3/library/asyncio-sync.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K4` (`asyncio` `wait_for`), `PY-K10`; Lookup notes `PY-K4`, `PY-K6`. [^asyncio-sync]
- [Event loop](https://docs.python.org/3/library/asyncio-eventloop.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K10`; Lookup notes `PY-K16`. [^asyncio-eventloop]
- [multiprocessing — Process-based parallelism](https://docs.python.org/3/library/multiprocessing.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K11`, `PY-K13`. [^multiprocessing]
- [multiprocessing.shared_memory — Shared memory for direct access across processes](https://docs.python.org/3/library/multiprocessing.shared_memory.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K12`. [^shared-memory]
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K14`. [^free-threading]
- [functools — Higher-order functions and operations on callable objects](https://docs.python.org/3/library/functools.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K15`. [^functools]
- [signal — Set handlers for asynchronous events](https://docs.python.org/3/library/signal.html) — Python Software Foundation, living. Rank 1. Backs: Catalog `PY-K16`. [^signal]

## Related
- `python/best-practices/index.md` — all catalogs.
- `python/concurrency/synchronization-deep-dive.md` — every example and its output (§4).
- `python/concurrency/synchronization-primitives.md` — choosing and combining the primitives.
- `python/concurrency/threads-processes-and-the-gil.md` — threads, processes, executors and the free-threaded build, with speed-ups.
- `concurrency/shared-state-and-data-races.md` — data races across languages.
