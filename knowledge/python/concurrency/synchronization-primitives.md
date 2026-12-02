---
schema: knowledge-doc/v1
type: concept
topic: python/concurrency
status: verified
applies-to: ["CPython 3.15.2 default build (python3.15) and free-threaded build (python3.15t), macOS 26.1 arm64, lab of 2026-12-01 and re-runs of 2026-12-02", "CPython 3.15.2 default build in the python:3.15.2-slim container (Linux aarch64), re-runs of 2026-12-02", "Python 3.15 documentation (threading, queue, multiprocessing, asyncio) as served on 2026-12-01"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [python, concurrency, synchronization, lock, condition, semaphore, event, barrier, queue, message-passing, deadlock, lock-ordering, multiprocessing, shared-memory, asyncio, contextvars, free-threading]
derived-from: [python/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Choosing and combining synchronization primitives

## Summary
**TL;DR:** Pick the primitive by the question the code asks: "only one at a time?" is a `Lock`, "wait until something is true?" is a `Condition` (or an `Event` for a one-way flag), "at most n at once?" is a `Semaphore`, "everyone at this point before anyone goes on?" is a `Barrier`, and "hand work to someone else?" is a queue, which often removes the need for the others when each item belongs to one worker at a time. Use the family that matches how the code runs (threads, processes or `asyncio` tasks) and do not use one family's primitives in another. Between threads and an event loop, enter the loop from another thread through `call_soon_threadsafe` or `run_coroutine_threadsafe`, and send blocking work from the loop to a thread with `asyncio.to_thread()`, which also carries the task's context variables, or `loop.run_in_executor()` ✅[^asyncio-eventloop] ✅[^asyncio-task], which in the lab's re-run did not carry them ✅[^lab]. In the lab a bounded queue with `shutdown()` and one lock ran a 20-job pipeline correctly on both builds, while unsynchronized versions of the same ideas lost updates or woke 1.951 s late ✅[^lab].
**Use this when:** you design how threads, processes or tasks share data, or debug a lost update, a hang or a slow wake-up.
**Not this doc:** every primitive demonstrated with its output → `python/concurrency/synchronization-deep-dive.md`; the global interpreter lock (GIL), threads, processes and executors → `python/concurrency/threads-processes-and-the-gil.md`; tasks, cancellation and timeouts → `python/concurrency/asyncio-coroutines-and-tasks.md`; the practices in one table → `python/best-practices/concurrency-and-synchronization.md`.

## Problem
Concurrent code fails in ways tests rarely show. Eight threads that each check "is the client created yet?" create it eight times; a counter updated from four threads kept only 27.8% to 31.5% of its increments on the free-threaded build (111,031 to 125,981 of 400,000), and on the default build lost about 60% of them once threads were switched every microsecond, and 29% to 70% once each thread ran 1,000,000 updates instead of 100,000; a consumer that starts waiting just after the producer's signal sleeps until its timeout, or forever without one; two threads that take the same two locks in opposite order block each other; and an `asyncio` future completed from a worker thread may not wake its task until something unrelated wakes the loop ✅[^lab]. Each failure has a matching primitive, but only if the code first decides which kind of coordination it needs.

## Mental model
**Analogy:** a restaurant kitchen. The single knife sharpener is a `Lock` (one cook at a time). The pass, where cooks wait until the waiter shouts "order up", is a `Condition`; the lights going on at opening time are an `Event`. Four burners are a `Semaphore(4)`. "Nobody serves the main course until every table has finished its starter" is a `Barrier`. The ticket rail between waiters and cooks is a queue: waiters do not walk into the kitchen to cook, they hang a ticket, and the rail's length limits how far ahead they can get.

**Artifact:** the decision, as a table.

| The code needs to … | Threads | Processes | `asyncio` tasks |
|---|---|---|---|
| Change shared state in several steps | `with lock:` around all steps | `with value.get_lock():` | `async with lock:` |
| Wait until a condition holds | `cond.wait_for(pred)` | `cond.wait_for(pred)` | `await cond.wait_for(pred)` |
| Signal "start" or "stop" once | `Event` | `Event` | `Event` |
| Allow at most n at once | `BoundedSemaphore(n)` | `BoundedSemaphore(n)`; on macOS with n > 1 it cannot catch an extra release ✅[^multiprocessing] ✅[^lab] | `BoundedSemaphore(n)` |
| Hand work over | `queue.Queue(maxsize=n)` + `shutdown()` | `multiprocessing.JoinableQueue`, or a `Queue` with sentinel values or a known item count | `asyncio.Queue(maxsize=n)` + `shutdown()` |
| Keep per-worker state | `threading.local` | separate memory | `contextvars.ContextVar` |

## How it works
Four actors take part when work crosses a boundary:
- **Producer** — its job: create work items, via `put()` on a queue.
- **Queue** — its job: hold items and block producers when full and consumers when empty, via its internal lock and conditions ✅[^queue].
- **Consumers** — their job: take items and change shared results, via `get()` and a lock around each shared update.
- **Coordinator** (often the producer) — its job: know when all work is done and stop the consumers, via `join()` and `shutdown()` ✅[^queue].

1. **Producer → queue:** `put(item)` blocks while the queue holds `maxsize` items, which slows the producer to the consumers' pace (backpressure).
2. **Queue → consumer:** `get()` blocks until an item exists; no other consumer can receive the same item.
3. **Consumer:** processes the item; if it changes state that other consumers also change, it holds one lock across the read and the write, because a read-modify-write is not atomic on either build ✅[^faq-library] ✅[^threadsafety]; then it calls `task_done()`.
4. **Coordinator:** `join()` returns when every item that was put has been marked done; `shutdown()` then makes each waiting `get()` raise `ShutDown` (3.13), so consumers return without sentinel values ✅[^queue].

Tasks use the same shape with `asyncio.Queue`, which has the same `shutdown()` since 3.13 ✅[^asyncio-queue]. Processes need a variant: `multiprocessing.Queue` has none of `task_done()`, `join()` and `shutdown()`, and `JoinableQueue` adds the first two ✅[^multiprocessing], so consumers stop on sentinel values or after a known number of items, and the parent reads every result before joining the processes ✅[^multiprocessing]. When the shared state cannot be avoided, four rules keep locks safe:
- **One lock per invariant, held for all its steps.** Checking and acting under separate lock acquisitions is the check-then-act race ✅[^lab].
- **Condition waits re-check a predicate.** A notify reaches only threads already waiting, so `wait_for(pred)` checks first ✅[^threading].
- **One global lock order.** Two locks taken in opposite orders can deadlock; `acquire(timeout=...)` turns a silent hang into an error you can see ✅[^lab].
- **No unknown code under a lock.** A callback that tries to take the same `Lock` again blocks for good (in the lab a `Lock` refused its own holder), and one that takes another lock can create the opposite-order deadlock above ✅[^lab]. Code you control that takes no other lock and does not block, such as arithmetic on local values, is safe to run under the lock.

## Worked example
A pipeline of 20 jobs through a queue of at most 4 items, 3 worker threads, one shared total under a lock, and a clean stop with `shutdown()`:

```python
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
```

`python3.15 -I sync_pipeline.py`, then the same with `python3.15t`:

```text
3.15.2 | GIL: True
sum 210 (expected 210) | queue never held more than 4 items | 0.09 s for 20 jobs of 10 ms on 3 workers | workers alive: 0
```

```text
3.15.2 | GIL: False
sum 210 (expected 210) | queue never held more than 4 items | 0.09 s for 20 jobs of 10 ms on 3 workers | workers alive: 0
```

Reading it ✅[^lab]: on both builds the total was 210, the sum of 1 to 20, so no update was lost; the queue never held more than its 4 slots, so the producer was held back; the 20 jobs of 10 ms took 0.09 s on 3 workers, close to the 0.07 s that 20 × 10 ms ÷ 3 allows; and after `shutdown()` no worker was left alive. Without `totals_lock`, `totals["done"] += n` from three workers would be a read-modify-write, which is not atomic on either build ✅[^faq-library] ✅[^threadsafety]: the deep dive's TH1b lost such updates in every free-threaded trial, and TH1c on the default build once threads were switched every microsecond ✅[^lab]. That variant of the pipeline was not run; with only 20 updates a race might not show at all. A re-run on 2026-12-02 printed the same sums, peaks and worker counts, in 0.09 s (default build) and 0.08 s (free-threaded build) on the Mac and 0.09 s in the `python:3.15.2-slim` container ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `notify()` before the other thread calls `wait()` | A plain `wait()` sleeps until its timeout (0.5 s in the lab) or forever ✅[^lab] | A notify is not stored; `wait_for(pred)` checks the predicate first ✅[^threading] |
| An extra `release()` on a `Semaphore` | The counter grows to 4 and admits a fourth user silently ✅[^lab] | Only `BoundedSemaphore` checks against the start value ✅[^threading] |
| One party never reaches a `Barrier` with a timeout | Every waiter gets `BrokenBarrierError` ✅[^lab] | A timeout breaks the barrier for all parties ✅[^threading] |
| The holder of a `Lock` acquires it again | It blocks until another thread releases the lock, which usually means forever (the lab's `acquire(timeout=0.2)` returned `False`) ✅[^lab] | Use `RLock` for code that re-enters ✅[^threading] |
| A process is joined before its queue items are read | `join()` waits: the child was still alive after a 2 s timeout ✅[^lab] | The child's feeder thread must flush the items first ✅[^multiprocessing] |
| `v.value += 1` on a `multiprocessing.Value` from 4 processes | 22,737 to 25,970 of 80,000 increments kept in three trials ✅[^lab] | Each read and each write takes the value's lock, but `+=` is a read then a write and is not atomic; hold `get_lock()` across both ✅[^multiprocessing] |
| An `asyncio` future completed from a worker thread | Its task woke 1.951 s late in the lab ✅[^lab] | `asyncio` objects are not thread-safe; use `call_soon_threadsafe` ✅[^asyncio-eventloop] |
| `threading.local` in `asyncio` code | Two tasks on one thread overwrote each other's value ✅[^lab] | Tasks share the thread; each task runs in its own copy of the context, so each keeps its own `ContextVar` value ✅[^asyncio-task] |
| Code tested only on the default build | With 100,000 updates per thread, compound updates lost nothing in five default-build trials and 68.5% to 72.2% in every free-threaded trial; with 1,000,000 per thread the default build lost updates in every trial too, and an update with no call between its read and its write lost nothing there even then ✅[^lab] | Each default-build thread finished its 100,000 updates in about one 5 ms switch interval, so the threads hardly interleaved ✅[^lab], and the default build checks for a switch only at some instructions, such as the end of most calls to C functions ✅[^bytecodes]; without the GIL, threads really run Python at the same time ✅[^free-threading] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Shared state + locks | Lowest overhead per operation; easy to add to existing code | Every new access must remember the lock; deadlocks and races appear later |
| Message passing (queues) | Each item has one owner at a time, as long as the producer stops using it after `put()`; a thread or `asyncio` queue created with a positive `maxsize` adds backpressure, and `shutdown()` (3.13) ends its consumers ✅[^queue] ✅[^asyncio-queue] | One hand-off per item; a different program shape; the queue protects neither the items nor other shared state; process queues have no `shutdown()`, so their consumers stop on sentinel values or a known item count ✅[^multiprocessing] |
| Processes (`Value`, shared memory) | True parallelism with the GIL; crashes stay isolated | Explicit locks and cleanup (`close()` everywhere, `unlink()` once) ✅[^shared-memory]; pickling for everything else |
| `Manager` proxies | Share dicts and lists across processes with familiar syntax | Every operation is a call into the manager's process, slower than shared memory ✅[^multiprocessing]: 29 to 52 times a locked `Value` update in the lab ✅[^lab] |
| `asyncio` primitives | No lock needed for code that runs between two `await`s, because no other task of the loop runs until the current one awaits ✅[^asyncio-dev] (an update that spans an `await` still needs `asyncio.Lock`); cheap tasks | Only within one loop and one thread; blocking calls freeze everything |

## Takeaways
- Name the coordination first (exclusion, waiting, limiting, phases, hand-off), then pick the primitive from the table. [rule-candidate]
- Prefer a bounded queue to shared state with locks; on 3.13+ end thread and `asyncio` consumers with `shutdown()`, and process consumers with sentinel values. [rule-candidate]
- Hold one lock across every step of a read-modify-write or check-then-act; take several locks in one global order. [rule-candidate]
- Never use `asyncio` primitives across threads; enter the loop from a thread with `call_soon_threadsafe` or `run_coroutine_threadsafe`, and leave it for blocking work with `asyncio.to_thread()`. [rule-candidate]
- Test threaded code on the free-threaded build.

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: CPython 3.15.2, `python3.15 -I` and `python3.15t -I`, macOS 26.1 arm64 (Apple M2), 2026-12-01; the pipeline script and both outputs above, and the scripts and outputs of `python/concurrency/synchronization-deep-dive.md` §4. Re-runs on 2026-12-02 on the same Mac and with `python3 -I` in the `python:3.15.2-slim` container (CPython 3.15.2, Linux aarch64, default build): the pipeline above, and the probes of the deep dive's §4.5 (1,000,000 updates per thread kept 1,181,449 to 2,824,497 of 4,000,000 on the default build in 15 of 15 trials; an update with no call between its read and its write kept every update there; an extra release of `multiprocessing.BoundedSemaphore(2)` raised nothing on macOS, while `BoundedSemaphore(1)` there still raised `ValueError`; on the default build `loop.run_in_executor()` did not carry a `ContextVar` into its thread, while `asyncio.to_thread()` did); counts and timings vary between runs. Rank 1 (primary measurement). Backs: Summary, Problem, Mental model, How it works, Worked example, Edge cases, Trade-offs. [^lab]
- [queue — A synchronized queue class](https://docs.python.org/3/library/queue.html) — Python Software Foundation, living. Rank 1. Backs: How it works, Edge cases, Trade-offs. [^queue]
- [threading — Thread-based parallelism](https://docs.python.org/3/library/threading.html) — Python Software Foundation, living. Rank 1. Backs: How it works, Edge cases. [^threading]
- [Library and Extension FAQ](https://docs.python.org/3/faq/library.html) — Python Software Foundation, living. Rank 1. Backs: How it works, Worked example (read-modify-write under the GIL). [^faq-library]
- [Thread Safety Guarantees](https://docs.python.org/3/library/threadsafety.html) — Python Software Foundation, living. Rank 1. Backs: How it works, Worked example (free-threaded build). [^threadsafety]
- [multiprocessing — Process-based parallelism](https://docs.python.org/3/library/multiprocessing.html) — Python Software Foundation, living. Rank 1. Backs: Mental model (`BoundedSemaphore` on macOS), How it works, Edge cases, Trade-offs (`Manager`). [^multiprocessing]
- [multiprocessing.shared_memory — Shared memory for direct access across processes](https://docs.python.org/3/library/multiprocessing.shared_memory.html) — Python Software Foundation, living. Rank 1. Backs: Trade-offs. [^shared-memory]
- [Queues](https://docs.python.org/3/library/asyncio-queue.html) — Python Software Foundation, living. Rank 1. Backs: How it works. [^asyncio-queue]
- [Event loop](https://docs.python.org/3/library/asyncio-eventloop.html) — Python Software Foundation, living. Rank 1. Backs: Summary (`call_soon_threadsafe`, `run_in_executor`), Edge cases. [^asyncio-eventloop]
- [Coroutines and tasks](https://docs.python.org/3/library/asyncio-task.html) — Python Software Foundation, living. Rank 1. Backs: Summary (`run_coroutine_threadsafe`, `to_thread`), Edge cases. [^asyncio-task]
- [Developing with asyncio](https://docs.python.org/3/library/asyncio-dev.html) — Python Software Foundation, living. Rank 1. Backs: Trade-offs (no other task runs in the loop's thread until the current one awaits). [^asyncio-dev]
- [Python support for free threading](https://docs.python.org/3/howto/free-threading-python.html) — Python Software Foundation, living. Rank 1. Backs: Edge cases. [^free-threading]
- [CPython source: Python/bytecodes.c at v3.15.2](https://github.com/python/cpython/blob/v3.15.2/Python/bytecodes.c) — CPython core developers, 2026. Rank 1. Backs: Edge cases (the `RESUME`, `JUMP_BACKWARD` and generic `CALL` macros include the periodic check where a thread switch can happen; some specialized calls, such as `CALL_LIST_APPEND`, do not). [^bytecodes]
- `python/concurrency/synchronization-deep-dive.md` — the lab notebook this doc is synthesized from.

## Related
- `python/concurrency/synchronization-deep-dive.md` — the primitives demonstrated, with scripts and outputs (threads on both builds; processes and `asyncio` on the default build).
- `python/best-practices/concurrency-and-synchronization.md` — the practices, one row each.
- `python/concurrency/threads-processes-and-the-gil.md` — threads, processes, executors and the free-threaded build.
- `python/concurrency/asyncio-coroutines-and-tasks.md` — tasks, cancellation and timeouts.
- `concurrency/structured-concurrency.md` — owning concurrent work across languages.
