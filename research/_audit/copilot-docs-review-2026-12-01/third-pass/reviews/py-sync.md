# Review: py-sync (Python synchronization docs, PR #46)

Worktree: <workspace>/agent-knowledge-python-bp (read-only). Abbreviations: DD = knowledge/python/concurrency/synchronization-deep-dive.md, SP = knowledge/python/concurrency/synchronization-primitives.md, BP = knowledge/python/best-practices/concurrency-and-synchronization.md.

Re-runs: scripts copied out of the docs into /tmp/kb-review/work-py-sync/ (outputs in out_container_run1.txt, out_host_threads.txt, out_host_proc_async.txt, plus probe_*.py). Container: python:3.15.2-slim (3.15.2, GCC 14.2.0, Linux, default build only, start method forkserver), `--network none`, containers kbrev3-py-sync-*, all removed. The image has no free-threaded build, so the free-threaded claims were re-run with the lab's own Homebrew interpreters on this Mac (`/opt/homebrew/bin/python3.15` and `python3.15t`, 3.15.2 built Oct 25 2026, the same banner as the docs), from the work directory with `-I`.

## Findings (most severe first)

### F1 · BP:40 (PY-K6 row), BP:79-81 (PY-K6 note), SP:34 (Processes column) · error · confidence high
**Claim:** "`BoundedSemaphore(n)` (threads, processes and `asyncio`)" … "It raises `ValueError` on an extra release". SP's table gives `BoundedSemaphore(n)` for processes with no caveat.
**What is true:** on macOS, the platform the lab ran on, `multiprocessing.BoundedSemaphore` behaves like a plain `Semaphore` and does not catch an extra release.
**Evidence:** https://docs.python.org/3/library/multiprocessing.html (3.15.2), under BoundedSemaphore: "On macOS, this is indistinguishable from Semaphore because sem_getvalue() is not implemented on that platform." `probe_mp_bsem.py`: on host macOS python3.15 `mp.BoundedSemaphore(2).release()` raised no error (and `get_value()` raised `NotImplementedError`); in the Linux container it raised `ValueError: semaphore or lock released too many times`.
**Suggested fix:** BP PY-K6 Practice: "`BoundedSemaphore(n)` for threads and `asyncio`; `multiprocessing.BoundedSemaphore(n)` for processes, except on macOS, where it cannot detect an extra release". Add to the Evidence column: "on macOS `multiprocessing.BoundedSemaphore` is indistinguishable from `Semaphore` because `sem_getvalue()` is missing ✅[^multiprocessing]". SP table cell: "`BoundedSemaphore(n)` (on macOS it does not catch an extra release)".

### F2 · DD:18, DD:73, DD:922; SP:115; BP:17, BP:36, BP:48, BP:61, BP:122 · error · confidence high
**Claim:** the default build lost nothing "in five trials" and only lost updates "once threads were switched every microsecond". BP PY-K14 sets 68.5% to 72.2% lost on the free-threaded build "against nothing in five default-build trials". SP's edge case pairs the same contrast with "Without the GIL, threads really run Python at the same time".
**What is true:** the clean default-build result comes from the test's size, not from the GIL. One thread's 100,000 updates take about one 5 ms switch interval, so the threads barely interleaved. With longer loops the default build loses updates at the default interval in every trial. Even the doc's own script sometimes loses updates at 5 ms.
**Evidence:**
- One thread's 100,000-update loop took 4.51 to 5.53 ms on host python3.15, about one 5 ms interval.
- `probe_longer.py`, 4 threads × 1,000,000 updates at the default `sys.getswitchinterval()` of 0.005, five trials. Host python3.15 kept 2,793,193 / 2,324,801 / 2,657,376 / 2,367,904 / 1,604,770 of 4,000,000. The container kept 1,981,957 to 2,158,822 (and 1,505,406).
- The unchanged `sync_threads.py` on host python3.15, TH1b, kept "305843 of 400000" (trial 2) and "379531 of 400000" (trial 4). Later runs of the same script lost nothing in 40 of 40 trials.
**Suggested fix:**
- DD §3.1 item 3, replace "The clean default-build trials were luck of scheduling, not a guarantee." with: "The clean default-build trials came from the test's size, not from the GIL. One thread's 100,000 updates took about 5 ms, about one switch interval, so the threads barely overlapped. In a re-run with 1,000,000 updates per thread at the default 5 ms interval, the default build kept only 1,604,770 to 2,793,193 of 4,000,000 in every one of five trials."
- SP edge-case row "Code tested only on the default build", What happens: "With 100,000 updates per thread, five default-build trials lost nothing and every free-threaded trial lost 68.5% to 72.2%. With 1,000,000 updates per thread, the default build lost updates in every trial too." Why: "Each default-build thread finished its loop within about one switch interval, so the threads hardly interleaved. Without the GIL they run at the same time ✅[^free-threading]."
- BP PY-K14 Evidence: replace "against nothing in five default-build trials" with "and the default build lost updates in every trial once each thread ran longer than one switch interval".
- Apply the same change to the Summary lines DD:18 and BP:17.

### F3 · DD:100 (also SP:17) · error · confidence high
**Claim:** "A `ContextVar` therefore follows a request through tasks and threads ✅[^contextvars]".
**What is true:**
- `asyncio.to_thread()` copies the context; `loop.run_in_executor()` and a plain `threading.Thread` do not, on the default build.
- On the free-threaded build a new thread copies the context of the code that creates it (`thread_inherit_context` is on by default). A reused pool worker therefore keeps the first request's value.
- The cited page says the opposite of the claim.
**Evidence:**
- https://docs.python.org/3/library/contextvars.html: "Since each thread has its own context stack, ContextVar objects behave in a similar fashion to threading.local() when values are assigned in different threads". The page has no statement that context follows work into threads or executors.
- https://docs.python.org/3/howto/free-threading-python.html: thread_inherit_context "defaults to true … In the GIL-enabled build it defaults to false."
- `probe_ctx_threads.py` on python3.15: `{'asyncio.to_thread': 'req1', 'loop.run_in_executor': '-', 'threading.Thread': '-'}`. On python3.15t all three gave 'req1'.
- `probe_ctx_pool.py` on python3.15t, with one reused worker: req2's `run_in_executor` saw 'req1'.
**Suggested fix:**
- DD: "A `ContextVar` therefore follows a request through its tasks and into `asyncio.to_thread()` calls. `loop.run_in_executor()` and a plain `threading.Thread` start from the thread's own context: on the default build they saw the default value. On the free-threaded build a new thread copies its creator's context, so a reused pool worker kept the first request's value ✅[^free-threading]."
- SP Summary: "send blocking work from the loop to a thread with `asyncio.to_thread()`, which also carries context variables, or `loop.run_in_executor()`".

### F4 · DD:517, BP:39 (PY-K5 Evidence), BP:76 · gap · confidence high
**Claim:** "acquire(timeout=0.5) gave up in both threads on the default build, and in T1 on the free-threaded build, which let T2 finish". The docs present this as a difference between builds.
**What is true:** which thread times out is decided by timing on both builds. The single-run split is not a build property.
**Evidence:** `probe_repeat.py`, 20 opposite-order runs each:
- host python3.15: {T1 ok/T2 timed out: 9, both timed out: 5, T1 timed out/T2 ok: 6}
- host python3.15t: {both: 10, T1 timed out/T2 ok: 9, T1 ok/T2 timed out: 1}
- container default build: {9, 9, both: 2}
The container's full `sync_threads.py` gave "opposite order: ['T1 timed out', 'T2 ok']" on the default build.
**Suggested fix:** DD TH6 bullet: "**TH6** With opposite lock orders, at least one `acquire(timeout=0.5)` gave up in every run, which let the other thread finish or time out too. In 20 re-runs per build, both threads, only T1, or only T2 timed out on either build, so the split comes from timing, not from the build. With the same order both threads completed." BP PY-K5 Evidence: "With opposite orders, at least one 0.5 s acquire timeout fired in every run on both builds (in one thread or both, varying between runs); with one order both finished; …".

### F5 · DD:73 (§3.1 item 3), BP:61 · gap · confidence high
**Claim:** "Python switches threads only between bytecode instructions, and `sys.setswitchinterval()` sets how often it offers to switch". The 1-microsecond result is then generalized to "the same update" and to read-modify-write in general.
**What is true:** in 3.15 the default build checks for a pending switch only at some instructions: function entry (`RESUME`), loop back-edges (`JUMP_BACKWARD`) and the end of calls (`CALL*`).
- `d[k] = d.get(k, 0) + 1` has a call between its read and its write, so it lost updates.
- `d[k] += 1` and the FAQ's own `D[x] = D[x] + 1` have no check point between the read and the write, and lost nothing even at 1 µs.
This matches the sister doc threads-processes-and-the-gil.md:51, where `box["n"] += 1` lost nothing at 1e-6. Cutting the switch interval is therefore not a reliable way to expose races on the default build; the free-threaded build is.
**Evidence:**
- https://raw.githubusercontent.com/python/cpython/v3.15.2/Python/bytecodes.c: "macro(JUMP_BACKWARD) = … + _CHECK_PERIODIC + …", "macro(CALL) = … + _DO_CALL + _CHECK_PERIODIC_AT_END;", "macro(RESUME) = … + _CHECK_PERIODIC_IF_NOT_YIELD_FROM;". `STORE_SUBSCR` and `BINARY_OP_SUBSCR_DICT` have no such check.
- `probe_switch.py` at `setswitchinterval(1e-6)`, 4 × 100,000. On host python3.15: `d[k] += 1` kept [400000, 400000, 400000], `d[k] = d[k] + 1` kept [400000, 400000, 400000], `d[k] = d.get(k, 0) + 1` kept [162899, 164710, 187501]. The container gave the same pattern ([197224, 193686, 170258] for the `get` form).
**Suggested fix:** add to DD §3.1 item 3: "In 3.15 the default build checks for a pending switch only at some instructions (function entry, loop back-edges and the end of a call). So `d[k] = d.get(k, 0) + 1`, with a call between its read and its write, lost updates at 1 microsecond. In a re-run `d[k] += 1` and `D[x] = D[x] + 1` kept all 400,000. Both are still documented as not atomic, so lock them, and use the free-threaded build, not a short switch interval, to expose races." Shorten the same point into BP PY-K2's Why.

### F6 · BP:45 (PY-K11, Applies column) · gap · confidence high
**Claim:** Applies `hot path` for "`with v.get_lock(): v.value += 1`; batch work per process …".
**What is true:** the lock is a correctness rule: unlocked `+=` lost about two thirds of the updates. The `hot path` value means "Only in code that runs per element, per request or per frame" (python-best-practices-lab-deep-dive.md §2.3), so it tells readers they may skip the lock elsewhere. Only the "no proxies in tight loops" half is a hot-path rule.
**Evidence:** python-best-practices-lab-deep-dive.md:82 defines `hot path`. The multiprocessing docs say `counter.value += 1` "is insufficient" for an atomic increment.
**Suggested fix:** set Applies to "always (the lock); hot path (no proxy per item)". §2.3 allows two values "when both are needed".

### F7 · BP:50 (PY-K16), BP:130-132, DD:103 · gap · confidence high
**Claim:** PY-K16 has Applies `always` and recommends "in `asyncio`, `loop.add_signal_handler()`". DD §3.8 says "`asyncio` adds `loop.add_signal_handler()`" without naming a platform.
**What is true:** `add_signal_handler()` is Unix-only. No Windows event loop supports it.
**Evidence:** https://docs.python.org/3/library/asyncio-platforms.html: "All event loops on Windows do not support the following methods: … loop.add_signal_handler() and loop.remove_signal_handler() are not supported." asyncio-eventloop.html lists it under "Unix signals".
**Suggested fix:** PY-K16 Practice: "Install handlers on the main thread; in `asyncio` on Unix, `loop.add_signal_handler()` (no Windows event loop supports it); keep handlers short". DD §3.8: "On Unix, `asyncio` adds `loop.add_signal_handler()` to run a callback on the loop when a signal arrives; Windows event loops do not support it." Add a reference to https://docs.python.org/3/library/asyncio-platforms.html.

### F8 · DD:307-347 (TH11 code), DD:521 · gap · confidence high
**Claim:** the "readers–writer lock built from Condition" "let 4 readers in at once and never let a writer overlap them". The doc gives no further condition.
**What is true:** the lock prefers readers. While readers keep overlapping, `readers` never reaches 0 and a writer waits forever (here, until its timeout). A reader who copies the class inherits writer starvation.
**Evidence:** `probe_rwlock_starve.py`, the same class with 4 readers re-entering every 20 ms at staggered offsets. python3.15: "writer: TimeoutError after 2.01 s while readers completed 320 reads". python3.15t: "… 321 reads".
**Suggested fix:** add to the TH11 bullet: "This lock prefers readers: while readers keep overlapping, a writer never gets in. A re-run with 4 readers re-entering every 20 ms kept the writer waiting until its 2 s timeout on both builds. A writer-preferring version counts waiting writers and makes new readers wait while that count is above zero."

### F9 · DD:877 (AS6), contradicts BP:101 · gap · confidence high
**Claim:** the task "woke its task 1.951 s later, when an unrelated timer happened to wake the loop".
**What is true:** the wake-up came from the `wait_for` call's own 2 s timeout timer, as BP PY-K10 correctly explains. With no timer or I/O pending, the task would not have woken.
**Evidence:** `probe_as6.py` on python3.15 with `wait_for` timeouts of 1, 2 and 3 s: "woke 0.942 / 1.946 / 2.941 s after the thread resolved the future", that is, the timeout minus the thread's 0.05 s sleep.
**Suggested fix:** "**AS6** A future resolved directly from another thread woke its task 1.951 s later, only when the loop woke for the `wait_for` call's own 2 s timeout (a re-run with 1, 2 and 3 s timeouts woke 0.942, 1.946 and 2.941 s late). With no timer pending it would not have woken at all. Resolved through `call_soon_threadsafe`, it woke at once."

### F10 · DD:99, BP:44 (PY-K10 Evidence), BP:101 · gap (source) · confidence high
**Claim:** "`asyncio` primitives and futures are not thread-safe ✅[^asyncio-sync]" and "`asyncio` objects are not thread-safe ✅[^asyncio-sync]".
**What is true:** the statement is right, but asyncio-sync.html covers only the synchronization primitives and never mentions futures or "objects".
**Evidence:**
- asyncio-sync.html: "asyncio primitives are not thread-safe". The page does not mention futures.
- https://docs.python.org/3/library/asyncio-future.html: "A Future represents an eventual result of an asynchronous operation. Not thread-safe."
- https://docs.python.org/3/library/asyncio-dev.html: "Almost all asyncio objects are not thread safe".
**Suggested fix:** DD: "`asyncio` primitives ✅[^asyncio-sync] and futures ✅[^asyncio-future] are not thread-safe", adding https://docs.python.org/3/library/asyncio-future.html. BP: cite `[^asyncio-dev]` (already in its references) for "`asyncio` objects are not thread-safe".

### F11 · SP:128, BP:136 (Takeaways, rule-candidates) · nit · confidence high
**Claim:** "Prefer a bounded queue with `shutdown()` over shared state with locks."
**What is true:** `shutdown()` exists only on 3.13+ and only on `queue.Queue` and `asyncio.Queue`. `multiprocessing.Queue` and `JoinableQueue` have none (docs: Queue "implements all the methods of queue.Queue except for task_done(), join(), and shutdown()"; probe: `hasattr(mp.JoinableQueue(), "shutdown")` is False on 3.15.2).
**Suggested fix:** "Prefer a bounded queue to shared state with locks; on 3.13+ end thread and `asyncio` consumers with `shutdown()`, and process consumers with sentinel values. [rule-candidate]"

### F12 · knowledge/python/index.md:33 · nit · confidence high
**Claim:** the twelve catalogs are "each backed by the CPython 3.15.2 lab on both builds, an official source, or both".
**What is true:** only 3 of the 12 catalogs (concurrency-and-synchronization, memory, performance) name `python3.15t` in `applies-to`. The others, for example idioms-and-style.md:6 ("CPython 3.15.2 (python3.15)"), ran on the default build only. In the concurrency catalog itself, the process and `asyncio` rows ran on the default build only.
**Suggested fix:** "… each backed by the CPython 3.15.2 lab (on both builds where threads, memory or speed are involved), an official source, or both".

### F13 · knowledge/python/index.md:36 · nit · confidence medium
**Claim:** "[Python 3.15.2 documentation](https://docs.python.org/3/) — … living".
**What is true:** `/3/` is the living URL. It will serve 3.16 after the next release (learning-path.md says so itself), so pinning the label to 3.15.2 mislabels it.
**Suggested fix:** "[Python 3 documentation](https://docs.python.org/3/) (3.15.2 when these docs were written) — Python Software Foundation, living."

### F14 · DD:113, DD:530, DD:633, DD:698 (script docstrings) · nit (KB-7 stands alone) · confidence high
**Claim:** "Run: run.sh python3.15 sync_threads.py …". `run.sh` is not defined anywhere in the doc.
**Suggested fix:** "Run: python3.15 -I sync_threads.py, then python3.15t -I sync_threads.py (the lab's wrapper also logged the load average before and after, §4.4)", and the same for the other scripts.

### F15 · SP:53, SP:110, SP:124 · nit (absolute wording) · confidence medium
- SP:53 says "Two locks taken in opposite orders deadlock". This happens only if each thread gets its first lock before the other asks. Fix: "Two locks taken in opposite orders can deadlock".
- SP:110 says the re-acquiring holder "blocks forever". DD §2.1 and the threading docs say a `Lock` "can be called from any thread" for `release()`. Fix: "It blocks until another thread releases the lock, which usually means forever".
- SP:124 says "No locks needed between `await` points". Fix: "No lock needed for code that runs between two `await`s; an update that spans an `await` still needs `asyncio.Lock`".

### F16 · BP:35 (PY-K1) · nit · confidence high
**Claim:** "`InterpreterPoolExecutor` … for CPU-bound Python" under Applies `always`.
**What is true:** it arrived in 3.14 (faq/library.html: "Python interfaces were added in Python 3.14 through the concurrent.interpreters module and the InterpreterPoolExecutor class").
**Suggested fix:** "`InterpreterPoolExecutor` (3.14+)".

## Checked and correct

**DD (synchronization-deep-dive.md), about 75 claims checked.**

Labs re-run:
- `sync_threads.py`:
  - Container default build matches except TH1c (kept 160,405 / 277,701 / 266,960, lab 159,740–164,684) and TH6 (see F4).
  - Host python3.15 matches except TH1b trials 2 and 4 (see F2). TH1c kept 161,922–203,209.
  - Host python3.15t: TH1b kept 116,465–134,536 (lab 111,031–125,981) and TH1c 117,786–125,460. All other sections match: TH1 8 and 1, TH2 False after 0.50 s, TH3 value 4 and the `ValueError` text, TH5, TH7 message, TH9, TH10, TH11 4/0, TH12 8/8, TH13.
- `sync_processes.py`: container under forkserver and under a spawn copy, and host under spawn.
  - PR1 locked: 80,000 in every case. PR1 unlocked: host 25,514–26,833 (lab 22,737–25,970). The container kept 32,428–44,922; it is a different machine.
  - PR3, PR4 (child alive after `join(2)`, exit 0 after `get`) and PR6 match. PR5: host (0.09, 0.4, 0.7) → 0.71, lab (0.08, 0.38, 0.68) → 0.7.
- `bench_manager.py` ×3: host medians 28.30 / 37.83 / 36.19 µs against 0.88–0.90 µs, ratios 32 / 43 / 40 (lab 29–52, match). The Linux container gave 91–128×, so the ratio depends on the machine; the docs scope it to "the lab".
- `sync_asyncio.py`: container and host match line for line, AS6 1.948 / 1.942 s against 1.951 s. The AS4 order, AS3's "BoundedSemaphore released too many times" and the AS9 `ValueError` text match.

Arithmetic checked: 68.5% / 72.2%, 58.8% / 60.1%, 27.8% / 31.5%, 15 + 6 + 9 = 30 examples, load range 3.63–10.10 from §4.4. The timeout inventory in §2.2 matches the scripts.

Sources confirmed (3.15.2 pages):
- FAQ: `L.append` atomic, `i = i+1` and `D[x] = D[x] + 1` not, "When in doubt, use a mutex!", switch interval.
- threadsafety.html: single operations safe on the free-threaded build; "Operations that involve multiple accesses … are never atomic".
- Free-threading HOWTO: `threading.Lock` recommended over internal locks; shared iterators may give "duplicate or missing elements".
- threading:
  - `Lock.release` callable from any thread; `RLock` must be released by its owner.
  - Condition `wait()` raises `RuntimeError` without the lock; `wait_for` returns the last predicate value; the `while not predicate()` form.
  - `BoundedSemaphore` `ValueError`; `Event.set` wakes all.
  - Barrier action, timeout and `abort()` break it; `excepthook` prints.
  - The page gives no fairness guarantee, and the docs claim none.
- queue: `shutdown`/`ShutDown` 3.13 semantics.
- asyncio-queue: `shutdown`/`QueueShutDown` 3.13.
- asyncio-sync: primitives not thread-safe; `Condition.wait_for(predicate)` takes no timeout; `Barrier` added in 3.11.
- asyncio-eventloop: `call_soon_threadsafe` "must be used, since call_soon() is not thread-safe".
- asyncio-task: Task copies the context; `to_thread` propagates it; `run_coroutine_threadsafe` returns a `concurrent.futures.Future`.
- multiprocessing:
  - `Value` lock recursive by default; `+=` not atomic.
  - Managers "slower than using shared memory".
  - Feeder-thread join deadlock; a manager queue "does not have this issue"; `cancel_join_thread` wording.
  - spawn default on macOS since 3.8; forkserver the POSIX default since 3.14.
- shared_memory: `close`/`unlink` once per block; Windows `unlink` no effect; `track` (3.13).
- signal: handlers run in the main thread of the main interpreter; `ValueError` from other threads.
- functools: `lru_cache` may call the function more than once; `cached_property` lock removed in 3.12.

**SP (synchronization-primitives.md), about 35 claims checked.**
- `sync_pipeline.py`: container "sum 210 … 4 items | 0.09 s … alive: 0"; host python3.15 0.09 s, python3.15t 0.08 s. Match.
- Confirmed:
  - `multiprocessing.Queue` lacks `task_done`/`join`/`shutdown` and `JoinableQueue` adds the first two (docs and probe).
  - `multiprocessing.Condition.wait_for` exists (probe).
  - Queue actors and steps; Value per-access locking.
  - Edge cases for notify-before-wait, the extra `release`, the barrier timeout, the PR4 join and `threading.local`.
- The `asyncio.timeout()` + `Condition.wait_for` pattern that BP PY-K4 recommends raised `TimeoutError`, left the lock unlocked, and left `cancelling()` at 0 (probe_async_cond_timeout.py).

**BP (concurrency-and-synchronization.md), about 70 claims checked, all 16 rows.**
- Numbers match DD's outputs: 24.70 / 43.93 / 34.99 µs; 29–52×; 0.000 / 0.002 s; 1.951 s; and 2 s − 0.05 s ≈ 1.95 s, confirmed by probe_as6.py.
- Other confirmed claims:
  - asyncio-dev blocking-code text.
  - Executor `with` waits as `shutdown(wait=True)`; `result()` re-raises; `as_completed` yields futures as they complete.
  - The PY-K13 exceptions text.
  - The PY-K12 resource-tracker and Windows text.
  - The PY-K15 functools wording.

**Index diffs:**
- concurrency/index.md rows match the docs (30 examples).
- learning-path.md: "42 docs in 13 subtopics" is correct (counted 42 non-index docs besides learning-path.md and python-lab-setup.md, and 13 subtopic directories). The stage-10 self-check claims match performance.md PY-P7 (alias 1.16–1.22× slower) and classes PY-C2. The 4.10/PEP 8 map row matches idioms-and-style.md.
- python/index.md: "twelve catalogs" is correct; the "both builds" claim is F12.

**Cross-doc:** threads-processes-and-the-gil.md agrees on start methods (forkserver the POSIX default since 3.14, spawn on macOS and Windows), the `TypeError` for pickling a `threading.Lock`, and `cached_property`/`lru_cache` (decorators-and-functools.md:77, :81). DD's §3.1 framing differs from that doc's `box["n"] += 1` result (see F5).

**Company neutrality and stand-alone:** no company names, hosts or personal names found. `/tmp/pylab` is a neutral lab path.

## Not checked
- Windows behaviour (start method, signals, shared memory): no Windows machine. Checked from docs only (F7).
- The free-threaded build in the container: python:3.15.2-slim has no `python3.15t`. Used the host Homebrew `python3.15t` instead, the same build as the lab.
- The lab's load-average logging (`run.sh`, §4.4): the wrapper is not in the doc. The container runs logged `/proc/loadavg` instead (about 2.1).
- The ✅ counts in "Verification status": the validator already passes; not recounted.
- No claims in this group concern PEP 703/779 status, `TaskGroup`, `uncancel()` or `shutdown(cancel_futures=)`, so there was nothing to verify. The FAQ says free threading is "officially supported as of Python 3.14 (see PEP 779)", and the sister GIL doc already states this.
- Re-run results were not written into the knowledge docs, because this review is read-only on the repo. They are in /tmp/kb-review/work-py-sync/ for the fix round.
