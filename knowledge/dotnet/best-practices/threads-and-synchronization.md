---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64", "C# 14", "System.Threading.RateLimiting 10.0 from the ASP.NET Core shared framework", "re-run 2026-12-02: SDK 10.0.404 (runtime 10.0.15) on macOS 26.1 arm64 and SDK 11.0.100 (runtime 11.0.0) on linux-arm64"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, best-practices, thread-safety, synchronization, spinlock, threadstatic, threadlocal, random, parallel, semaphoreslim, rate-limiting, immutable-collections, interlocked]
ranked-sources: true
---

# C# best practices: threads and synchronization

## Summary
**TL;DR:** Thirteen practices, `CS-T1` to `CS-T13`, for code that shares state between threads or tasks. The lab numbers that decide them: readers of an immutable snapshot made 151.9 million lookups in 500 ms against 12.9 million behind a `lock` and 10.8 million behind a `ReaderWriterLockSlim` ✅[^lab]; a `Parallel.For` that summed into per-task locals took 20 ms against 483–636 ms with a lock or `Interlocked` call per item ✅[^lab]; a `SpinLock` kept in a `readonly` field kept only 290,968 of 800,000 increments ✅[^lab]; and an async gate released in a `finally` after a canceled wait let a second caller in while the first was still inside ✅[^lab]. Almost none of these mistakes has an analyzer that reports it in a default build.
**Use this when:** you write or review code where more than one thread or task touches the same object, choose a synchronization type, or see counts that are "sometimes wrong", random numbers that repeat, or a gate that lets two callers in.
**Not this doc:** how locks, `Interlocked` and the other primitives work → `dotnet/concurrency/locks-and-interlocked.md`; how signals behave → `dotnet/concurrency/signaling-and-coordination.md`; visibility and `Lazy<T>` → `dotnet/concurrency/memory-model.md`; the thread pool → `dotnet/concurrency/threads-and-the-thread-pool.md`; concurrent collections and channels → `dotnet/concurrency/concurrent-collections-and-channels.md`; async practices → `dotnet/best-practices/async-and-tasks.md`.

## Scope
Thirteen practices, `CS-T1` to `CS-T13`. Every behaviour ran on 2026-12-01 in the lab of `dotnet/lab-setup.md`: .NET SDK (software development kit) 10.0.401, runtime 10.0.12, C# 14, macOS 26.1 on an 8-core Apple M2, file-based apps ✅[^lab]; the one exception is the Linux check in `CS-T6`, which ran in the .NET 11 SDK container ✅[^lab11]. Timings come from Release builds (`dotnet run -c Release`), after a warm-up round that is left out of the result, on a machine shared with other jobs: the one-minute load average was 3.6–6.3 during the snapshot and `Parallel` runs ✅[^lab]. Quote the ratios, not the absolute values. Counts and exceptions do not depend on load. `CS-T4` to `CS-T6` rest on the probes of `dotnet/concurrency/signaling-and-coordination.md`.

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `hot path` (only in code that runs per request, per element of a large collection or in a loop a profile points at), `no gain` (the lab measured no useful difference or a loss: there is no reason to rewrite code for it). Correct code comes first: most `always` practices here prevent a wrong result, not only a slow one; `CS-T6` is also about speed and portability. In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Contention | Several threads wanting the same lock at the same moment | A queue at the only open checkout |
| Snapshot | An object that is never changed after it is shared; an update builds a new one and swaps the reference | Printing a new timetable instead of correcting the posted one with a pen |
| Spin lock | A lock that busy-loops while it waits instead of putting the thread to sleep | Pacing at the door instead of sitting down |
| Thread-static field | A static field with one separate value per thread (`[ThreadStatic]`) | A locker per worker instead of one shared shelf |
| Permit, lease | What a rate or concurrency limiter hands out; holding it means "you may proceed" | A numbered ticket at the counter |
| Token bucket | A limiter that refills a fixed number of permits per period | A ticket roll refilled every minute |

Already covered elsewhere, not repeated here: atomic read-modify-write with `Interlocked` or `lock`, what to lock on, lock ordering, `SemaphoreSlim.WaitAsync` for regions with `await`, short lock bodies → `dotnet/concurrency/locks-and-interlocked.md`; `Volatile.Read` for flags, `Lazy<T>` instead of double-checked locking and its exception caching → `dotnet/concurrency/memory-model.md`; never blocking pool threads, `PeriodicTimer` → `dotnet/concurrency/threads-and-the-thread-pool.md`; `GetOrAdd` factories, bounded channels → `dotnet/concurrency/concurrent-collections-and-channels.md`; `AsyncLocal<T>` instead of thread-static state across `await` → `dotnet/async/synchronization-context-and-configureawait.md`; raising and unsubscribing events → `dotnet/delegates-and-events/events.md`.

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-T1` | A synchronization type picked by habit (`lock` for everything, `AutoResetEvent` for a queue) | Pick the type by the job: exclusion, a single variable, waiting for a condition, a one-time event, counted signals, a hand-off queue, phases, read-mostly data, cross-process | always | — | The primitives differ in what they guarantee ✅[^sync-overview]; lab cases in `CS-T2` to `CS-T13` |
| `CS-T2` | Read-mostly shared data (configuration, routing tables) behind a `lock` on every read | Publish an immutable snapshot and swap the reference on update | hot path | — | 4 readers, 1 writer per ms, 500 ms: 151.9 M reads with `ImmutableDictionary` snapshots, 12.9 M with a `lock` ✅[^lab] |
| `CS-T3` | `ReaderWriterLockSlim` chosen "because reads dominate" for very short reads | Start with a plain `lock`; switch only if a measurement shows a gain | no gain | — | Same test: 10.8 M reads with `ReaderWriterLockSlim`, 12.9 M with `lock` ✅[^lab]; re-runs gave 13.3–18.1 M against 12.4–13.3 M on macOS and 10.9 M against 12.4 M on Linux, so neither wins consistently ✅[^rerun] |
| `CS-T4` | `if (!ready) Monitor.Wait(gate)` | Test the condition in a `while` loop; change state and pulse inside the same lock | always | — | With `if`, the second woken consumer hit an empty queue ✅[^lab]; a pulse is not remembered ✅[^mon-pulse] |
| `CS-T5` | One `AutoResetEvent.Set()` per work item | Count work items with `SemaphoreSlim` (or use a `Channel<T>`) | always | — | Two `Set` calls released one waiter ✅[^lab]; quick `Set` calls merge ✅[^are] |
| `CS-T6` | `AutoResetEvent`, `ManualResetEvent` or a named event inside one process | `ManualResetEventSlim` or `SemaphoreSlim`; a named `Mutex` when another process must be excluded | always | — | Round trip 0.43–1.02 µs for the slim types against 6.81 µs for `AutoResetEvent`; named events threw `PlatformNotSupportedException` on macOS ✅[^lab] and Linux ✅[^lab11] |
| `CS-T7` | `SpinLock` in a `readonly` field, passed by value, or entered twice | Choose `SpinLock` over `lock` only when a measurement on a hot path favours it; any `SpinLock` stays in a mutable field, is never copied and is never entered twice | always | — | `readonly` field: 290,968 of 800,000 increments kept ✅[^lab]; do not store it in `readonly` fields ✅[^spinlock] |
| `CS-T8` | `[ThreadStatic] static int x = 5;` | No initializer on thread-static fields; use `ThreadLocal<T>` with a factory, and dispose it | always | `CA2019`, an IDE (integrated development environment) suggestion by default | The initializer ran on one thread; another thread read 0 ✅[^lab]; it affects only one thread ✅[^threadstatic] |
| `CS-T9` | A `List<T>`, `Dictionary` or `Random` shared by threads without a lock | Lock around every access, use a concurrent or immutable type, or `Random.Shared` | always | — | On macOS, `List.Add` lost 55–67% of 800,000 items; `Dictionary` writes threw and corrupted `Count`; a shared `Random` returned 0 63 times in 16 M calls ✅[^lab]; the outcome varies by platform and run ✅[^rerun] |
| `CS-T10` | `Parallel.For` with `lock` or `Interlocked` on a shared total per item | Use the `localInit`/`localFinally` overload: one shared update per task | hot path | — | 20 M items: 20 ms with locals, 483–636 ms with per-item synchronization ✅[^lab] |
| `CS-T11` | `try { await gate.WaitAsync(ct); … } finally { gate.Release(); }` | Acquire before the `try` (with a token, and a timeout where the caller has a deadline); release only what was acquired | always | — | A canceled wait still released: a second caller entered; the holder's own `Release` then threw `SemaphoreFullException` ✅[^lab] |
| `CS-T12` | `SemaphoreSlim` used to keep calls under a rate such as "10 per second" | Limit rate with `TokenBucketRateLimiter` (or a window limiter); limit concurrency with `SemaphoreSlim` or `ConcurrencyLimiter` | always | — | Token bucket of 5 per 100 ms: 5 of 20 immediate calls admitted; queued callers ran 5 per window ✅[^lab] |
| `CS-T13` | `if (!_disposed) { _disposed = true; Cleanup(); }` reachable from two threads | Claim once-only work with `Interlocked.Exchange(ref _flag, 1) == 0` | always | — | Two concurrent `Dispose` calls ran the cleanup twice with a `bool`, once with `Interlocked.Exchange` ✅[^lab] |

## Lookup notes
### `CS-T1` The synchronization type follows from the job
**Seen in code as:** the same primitive everywhere, or a primitive that does more (or less) than the job needs.
**Prefer:**

| Job | Threads that may block | Tasks that must not block | More in |
|---|---|---|---|
| One caller at a time in a short region | `lock` on a private `Lock` | `SemaphoreSlim(1, 1)` with `WaitAsync` (`CS-T11`) | `dotnet/concurrency/locks-and-interlocked.md` |
| Update one variable | `Interlocked` | `Interlocked` | the same doc |
| Wait until a condition holds | `Monitor.Wait` in a `while` loop (`CS-T4`) | `TaskCompletionSource`, `SemaphoreSlim.WaitAsync` | `dotnet/concurrency/signaling-and-coordination.md` |
| One-time event, start gate | `ManualResetEventSlim` | `TaskCompletionSource` | the same doc |
| Counted signals | `SemaphoreSlim` (`CS-T5`) | `SemaphoreSlim.WaitAsync` | the same doc |
| Hand items from producers to consumers | `BlockingCollection<T>` | `Channel<T>` | `dotnet/concurrency/concurrent-collections-and-channels.md` |
| Wait for a known number of workers or phases | `CountdownEvent`, `Barrier` | `Task.WhenAll` | `dotnet/async/tasks-and-async-await.md` |
| Read-mostly shared data | Immutable snapshot (`CS-T2`) | Immutable snapshot | `dotnet/concurrency/memory-model.md` (publication) |
| One-time initialization | `Lazy<T>` | `Lazy<Task<T>>` only when a failure is permanent, because it keeps a faulted task: a `Lazy<T>` always returns the value it was initialized with ✅[^lazy-init]; otherwise a cache that replaces a faulted task (`dotnet/best-practices/async-and-tasks.md`, `CS-A4`) | `dotnet/concurrency/memory-model.md` |
| Exclusion across processes | Named `Mutex` (the only named primitive that could be created on macOS and Linux in the lab; on Unix it is scoped to the current user by default from .NET 10.0.13 and .NET 11 ✅[^mutex-scope], see `CS-T6`) | — | `dotnet/concurrency/locks-and-interlocked.md` |
| Limit concurrency or rate | `SemaphoreSlim`, `ConcurrencyLimiter`, `TokenBucketRateLimiter` (`CS-T12`) | `SemaphoreSlim.WaitAsync`; the rate and concurrency limiters' `AcquireAsync` | this doc |

**Why:** .NET offers locks, signaling types, interlocked operations and concurrent collections because they solve different problems; the `WaitHandle` types even wrap operating-system handles while the lightweight ones do not ✅[^sync-overview].
**Exceptions:** none; when two rows fit, take the simpler type.
**Check it:** for each shared object, name the job it does; a job not in the table usually means a queue or a snapshot is missing.

### `CS-T2` Read-mostly state is published as an immutable snapshot
**Seen in code as:** a dictionary of settings, feature flags or routes read on every request under a `lock`, and replaced rarely.
**Prefer:**
```csharp
private ImmutableDictionary<string, Route> _routes = ImmutableDictionary<string, Route>.Empty;
public Route? Find(string key) => Volatile.Read(ref _routes).GetValueOrDefault(key);  // no lock
public void Upsert(string key, Route r) => ImmutableInterlocked.AddOrUpdate(ref _routes, key, r, (_, _) => r);
```
**Avoid:**
```csharp
public Route? Find(string key) { lock (_gate) return _routes.GetValueOrDefault(key); }
```
**Why:** a reader of an object that never changes needs no lock, only a correctly published reference (`dotnet/concurrency/memory-model.md`). `ImmutableInterlocked` swaps a new immutable collection in with an optimistic retry loop instead of a lock ✅[^immutable-interlocked].
**Evidence:** 4 reader threads looked up one of 100 keys for 500 ms while a writer replaced an entry every millisecond; median of rounds 2–4: `lock` 12.9 M reads, `ImmutableDictionary` snapshot 151.9 M (11.8×), a `FrozenDictionary` rebuilt on every write 139.4 M ✅[^lab].
**Exceptions:** write-heavy data: every update allocates a new collection, and a `FrozenDictionary` is costly to build; several values that must change together need one snapshot object holding all of them, not one field each.
**Check it:** count reads and writes per second; if reads win by orders of magnitude, a snapshot fits.

### `CS-T3` `ReaderWriterLockSlim` is not a free upgrade from `lock`
**Seen in code as:** `ReaderWriterLockSlim` around a dictionary lookup or a field read, chosen because "most accesses are reads".
**Prefer:** a `lock` first; a snapshot (`CS-T2`) when reads dominate; `ReaderWriterLockSlim` only when readers hold the lock for long enough to matter and a measurement shows it helps.
**Why:** `ReaderWriterLockSlim` lets readers share the lock but does more bookkeeping per entry, and its recursion policy needs care (`dotnet/concurrency/locks-and-interlocked.md`).
**Evidence:** in the `CS-T2` test, `ReaderWriterLockSlim` gave 10.8 M reads in 500 ms, fewer than the 12.9 M of a plain `lock` ✅[^lab]. The order is not stable: three re-runs of the same probe on the same machine (.NET 10.0.15) put `ReaderWriterLockSlim` ahead, with medians of 13.3–18.1 M against 12.4–13.3 M, and a run on Linux (.NET 11.0.0) put it behind, 10.9 M against 12.4 M; the rounds within each run overlapped ✅[^rerun]. Neither type gave a consistent gain for this read body.
**Exceptions:** long reads (seconds of work, I/O (input/output) under the read lock) with rare writes, where letting readers overlap is the point.
**Check it:** run the `CS-T2` probe shape with your real read body before switching.

### `CS-T4` A condition wait sits in a `while` loop
**Seen in code as:** `if (queue.Count == 0) Monitor.Wait(gate);` followed by `queue.Dequeue()`; a `Pulse` outside the lock that changed the state.
**Prefer:**
```csharp
lock (_gate)
{
    while (_queue.Count == 0) Monitor.Wait(_gate);
    return _queue.Dequeue();
}
```
**Avoid:**
```csharp
lock (_gate) { if (_queue.Count == 0) Monitor.Wait(_gate); return _queue.Dequeue(); }
```
**Why:** a woken thread competes for the lock with every other ready thread, so the state can change again before it runs, and a pulse sent while nobody waits is lost ✅[^mon-pulse]. The mechanism is in `dotnet/concurrency/signaling-and-coordination.md`, How it works 1–5.
**Evidence:** two consumers, one item, `PulseAll`: with `if`, one consumer got the item and the other threw `InvalidOperationException`; with `while`, the other went back to waiting ✅[^lab].
**Exceptions:** none for `Monitor.Wait`; better still, use `Channel<T>` or `BlockingCollection<T>`, which contain this loop.
**Check it:** search for `Monitor.Wait(` and read the line above it.

### `CS-T5` Work items are counted, not merged
**Seen in code as:** a producer calls `autoResetEvent.Set()` once per queued item and a worker waits on it.
**Prefer:** `SemaphoreSlim` (one `Release` per item, one `Wait` per item), or a `Channel<T>` that carries the items themselves.
**Avoid:** `AutoResetEvent` as a work counter.
**Why:** if two `Set` calls come before a waiting thread is released, only one thread is released ✅[^are].
**Evidence:** two `Set` calls followed by two `WaitOne(100)` returned `True`, `False`; `SemaphoreSlim(0)` after two `Release` calls passed two waits and blocked the third ✅[^lab].
**Exceptions:** a "something changed, re-scan everything" signal, where merging is harmless.
**Check it:** in a test, signal twice before the worker starts and count how many items it handles.

### `CS-T6` Inside one process, slim types; across processes, a named `Mutex`
**Seen in code as:** `new AutoResetEvent(false)` or `new ManualResetEvent(false)` that never leaves the process; `new EventWaitHandle(…, "Global\\name")` in cross-platform code.
**Prefer:** `ManualResetEventSlim`, `SemaphoreSlim`, `TaskCompletionSource`; a named `Mutex` for exclusion between processes.
**Why:** the `WaitHandle` types wrap an operating-system handle; the lightweight types avoid it inside one process ✅[^sync-overview].
**Evidence:** two threads signaling each other 100,000 times (Release, load average 10.5–10.9): `ManualResetEventSlim` 0.43 µs per round trip, `SemaphoreSlim` 1.02 µs, `AutoResetEvent` 6.81 µs, `Monitor.Wait`/`Pulse` 8.91 µs. A named `EventWaitHandle` and a named `Semaphore` threw `PlatformNotSupportedException` on macOS (.NET 10.0.12) and Linux (.NET 11.0.0); a named `Mutex` was created on both ✅[^lab] ✅[^lab11].
**Exceptions:** `WaitHandle.WaitAny`/`WaitAll` over several handles, and Windows-only code that already uses named events. On Unix, named mutexes are scoped to the current user by default from .NET 10.0.13, 9.0.21, 8.0.32 and .NET 11 ✅[^mutex-scope]. Processes run by different users share one only when it is created with a `NamedWaitHandleOptions` whose `CurrentUserOnly` is `false` (.NET 10 and later), or when the `System.Threading.Mutex.UnsafeDefaultMutexScopeGlobal` runtime option is `true` ✅[^mutex-src]. Microsoft's breaking-change page says to pass `NamedWaitHandleOptions.None` for this ✅[^mutex-scope], but that member does not exist: reflection found only `CurrentUserOnly` and `CurrentSessionOnly` on .NET 10.0.15 and 11.0.0, and `NamedWaitHandleOptions.None` failed to compile with CS0117 on SDK 10.0.404 and 11.0.100 ✅[^rerun]. The lab created the named `Mutex` but did not test exclusion between two processes.
**Check it:** search for `new AutoResetEvent`, `new ManualResetEvent` and named `EventWaitHandle`/`Semaphore` constructors.

### `CS-T7` `SpinLock` stays in a mutable field, is never copied, and is earned by a measurement
**Seen in code as:** `private readonly SpinLock _lock = new();`, a `SpinLock` parameter or local copy, or a method that enters it again while holding it.
**Prefer:** `lock` on a `Lock`. If a benchmark favours `SpinLock` for a tiny region: `private SpinLock _lock = new(enableThreadOwnerTracking: false);` (no `readonly`), entered and exited through the field.
**Avoid:**
```csharp
private readonly SpinLock _lock = new(false);   // every Enter runs on a copy: no exclusion
```
**Why:** `SpinLock` is a value type, so a copy is a separate lock; the docs say not to store it in `readonly` fields, to use it only after showing it improves performance, and that it is not reentrant ✅[^spinlock].
**Evidence:** 4 threads × 200,000 increments under a `SpinLock` in a `readonly` field kept 290,968 of 800,000; the same code with a mutable field kept 800,000. With owner tracking on, entering a second time threw `LockRecursionException` ✅[^lab].
**Exceptions:** none known for the `readonly` and copy rules.
**Check it:** search for `SpinLock` and check every field declaration and parameter.

### `CS-T8` Thread-static fields have no initializer
**Seen in code as:** `[ThreadStatic] private static StringBuilder? t_sb = new();` or `= 5`.
**Prefer:**
```csharp
[ThreadStatic] private static StringBuilder? t_sb;
private static StringBuilder Sb => t_sb ??= new StringBuilder();   // per thread, on first use
// or
private static readonly ThreadLocal<int> s_seed = new(() => Environment.CurrentManagedThreadId);
```
**Why:** an initial value on a `[ThreadStatic]` field is set once, when the class constructor runs, so it reaches only one thread ✅[^threadstatic]. `ThreadLocal<T>` runs its factory once per thread. Code that `await`s needs `AsyncLocal<T>` instead (`dotnet/async/synchronization-context-and-configureawait.md`).
**Evidence:** `[ThreadStatic] static int Tls = 5` read 5 on the main thread and 0 on another thread; `ThreadLocal<int>(() => 5)` with three threads adding 0, 1 and 2 held the values 5, 6 and 7 ✅[^lab].
**Exceptions:** none.
**Check it:** `CA2019` reports inline initialization of thread-static fields; it is enabled by default only as a suggestion (IDE only) in .NET 10 and 11 ✅[^ca2019], and a default `dotnet build` of the lab probe reported nothing ✅[^lab]. Set `dotnet_diagnostic.CA2019.severity = warning` to make the build report it.

### `CS-T9` Plain collections and `Random` are not shared without synchronization
**Seen in code as:** a static `List<T>` or `Dictionary` filled from `Parallel.ForEach` or several requests; a `static readonly Random` used by many threads.
**Prefer:** a `lock` around every access, `ConcurrentDictionary`/`ConcurrentQueue`, an immutable snapshot (`CS-T2`), and `Random.Shared` for random numbers on many threads.
**Avoid:** "it is only `Add`" or "it is only a random number".
**Why:** `List<T>` and `Dictionary` instance members are not guaranteed to be thread safe, and a `Dictionary` supports concurrent readers only while nobody modifies it ✅[^list] ✅[^dict]. `Random` objects are not thread safe; the docs ask for a synchronization object around them ✅[^random]. `Random.Shared` is a thread-safe instance for use from any thread ✅[^random-shared].
**Evidence:** 4 threads × 200,000 `List<int>.Add` calls ended with `Count` 264,995, 359,910 and 317,154 in three runs, with no exception; 4 threads writing 200,000 distinct keys into a `Dictionary` threw `ArgumentException` or `InvalidOperationException` and left `Count` at 4, 6,539 and 3,987; 8 threads calling `Next()` 2,000,000 times each on one `new Random(1)` got 0 back 63 times, where chance predicts about 0.007, while `Random.Shared` under the same load never returned 0 ✅[^lab]. The outcome depends on platform and timing: a re-run on macOS (.NET 10.0.15) again lost `List` items (`Count` 275,132–350,721) and once threw `IndexOutOfRangeException` from the `Dictionary`; on Linux (.NET 11.0.0) two of three `List` runs lost nothing, two of three `Dictionary` runs threw nothing (`Count` 161,973 and 200,000), and the shared `Random` returned 0 for 15,005,794 of 16 M calls and went on returning 0 afterwards ✅[^rerun]. A run without errors proves nothing.
**Exceptions:** a collection filled before the threads start and only read afterwards.
**Check it:** search for `static` collections and `Random` fields, and for collections captured by `Parallel` or `Task.Run` lambdas.

### `CS-T10` Parallel loops accumulate locally
**Seen in code as:** `Parallel.For(0, n, i => { lock (g) total += f(i); })` or `Interlocked.Add(ref total, f(i))` per item.
**Prefer:**
```csharp
Parallel.For(0, n, () => 0L,                                   // localInit: per task
    (i, _, local) => local + f(i),                              // body: no sharing
    local => Interlocked.Add(ref total, local));                 // localFinally: once per task
```
**Why:** thread-local state avoids synchronizing a large number of accesses to shared state ✅[^parallel-local].
**Evidence:** 20,000,000 items of `i & 7`, three rounds: `lock` per item 483–621 ms, `Interlocked` per item 521–636 ms, `localInit`/`localFinally` 20 ms each round; a plain sequential `for` took 12–21 ms, so a body this small does not need parallelism at all. All four totals matched ✅[^lab].
**Exceptions:** bodies so expensive that one synchronized update per item is noise.
**Check it:** search `Parallel.For`/`ForEach` lambdas for `lock` and `Interlocked`.

### `CS-T11` An async gate is acquired before the `try`
**Seen in code as:** `try { await _gate.WaitAsync(ct); … } finally { _gate.Release(); }`.
**Prefer:**
```csharp
if (!await _gate.WaitAsync(TimeSpan.FromSeconds(5), ct))
    throw new TimeoutException("Gate busy.");
try { await DoWorkAsync(ct); }
finally { _gate.Release(); }
```
**Why:** `SemaphoreSlim` does not track who entered; pairing `Wait` and `Release` is the caller's job ✅[^semslim]. A `Release` above the maximum count throws `SemaphoreFullException` ✅[^semslim-release].
**Evidence:** holder A inside a `SemaphoreSlim(1, 1)`; caller B's `WaitAsync` was canceled after 50 ms and its `finally` released anyway: the count became 1 while A was still inside, so a third caller could enter, and A's own `Release` later threw `SemaphoreFullException`. With `new SemaphoreSlim(1)` (no maximum) the count silently became 2. The pattern above left the count at 0 after the canceled wait ✅[^lab].
**Exceptions:** the timeout is a policy choice: without a deadline, `await _gate.WaitAsync(ct);` before the `try` is enough.
**Check it:** search for `WaitAsync(` inside a `try` whose `finally` calls `Release()`.

### `CS-T12` Rate is limited with a rate limiter, concurrency with a semaphore
**Seen in code as:** `SemaphoreSlim(10)` meant as "10 calls per second"; `Task.Delay` sprinkled in loops to slow callers down.
**Prefer:**
```csharp
var limiter = new TokenBucketRateLimiter(new TokenBucketRateLimiterOptions
{ TokenLimit = 5, TokensPerPeriod = 5, ReplenishmentPeriod = TimeSpan.FromMilliseconds(100), QueueLimit = 100 });
using RateLimitLease lease = await limiter.AcquireAsync(1, ct);
if (!lease.IsAcquired) return;   // rejected: queue full
```
**Why:** a semaphore limits how many run at the same time, not how many start per period; `TokenBucketRateLimiter` refills permits periodically, while `ConcurrencyLimiter` manages concurrent access ✅[^token-bucket] ✅[^concurrency-limiter].
**Evidence:** token bucket of 5 per 100 ms without a queue: 20 immediate attempts gave 5 leases and 15 rejections; with a queue of 100, 20 callers got their leases 5 per 100 ms window and all by 301 ms. A `ConcurrencyLimiter` with 2 permits refused a third `AttemptAcquire` while two leases were held. With `#:sdk Microsoft.NET.Sdk.Web` the types came from `System.Threading.RateLimiting` 10.0 with no download ✅[^lab].
**Exceptions:** ASP.NET Core endpoints: the `Microsoft.AspNetCore.RateLimiting` middleware attaches fixed window, sliding window, token bucket and concurrency policies to endpoints, so use it there instead of hand-written limiters ✅[^aspnet-ratelimit].
**Check it:** for each throttle, ask "per time" or "at the same time", and match the type.

### `CS-T13` Once-only work is claimed atomically
**Seen in code as:** `if (_disposed) return; _disposed = true; Release();` in a type whose `Dispose`, `Stop` or `Close` can run on two threads.
**Prefer:**
```csharp
private int _disposed;
public void Dispose()
{
    if (Interlocked.Exchange(ref _disposed, 1) != 0) return;   // only the first caller continues
    ReleaseResources();
}
```
**Why:** `Interlocked.Exchange` sets the variable and returns its original value as one atomic operation ✅[^interlocked-exchange], so exactly one caller sees 0.
**Evidence:** two threads lined up on a `Barrier` called `Dispose` together: with the `bool` check the cleanup ran twice, with `Interlocked.Exchange` once ✅[^lab].
**Exceptions:** types documented as single-threaded.
**Check it:** search for `_disposed = true` and similar flags written after a plain `if`.

## Takeaways
- Name the job before picking the primitive; the job table in `CS-T1` maps it to a type for threads and for tasks. [rule-candidate]
- Share read-mostly data as immutable snapshots; measure before choosing `ReaderWriterLockSlim`, which gave no consistent gain over a plain `lock` for short reads: it lost two runs and won three ✅[^lab] ✅[^rerun].
- Never put a `SpinLock` in a `readonly` field or copy it, and never give a `[ThreadStatic]` field an initializer. [rule-candidate]
- Acquire an async gate before the `try` and release only what was acquired. [rule-candidate]
- Treat a `List<T>` or `Dictionary` that one thread writes while another uses it, and a `Random` instance shared by threads, as a bug until a lock, a concurrent or immutable type, or `Random.Shared` covers it; collections filled once and only read afterwards are the exception (`CS-T9`). [rule-candidate]

## Verification status
- Verified: 70 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2, 8 cores) where every behaviour marked with this note ran on 2026-12-01; probes `safety.cs`, `readmostly.cs`, `parallel.cs`, `ratelimit.cs`, `semfix.cs` and the signaling probes, with the outputs quoted in each note. [^lab]
- `dotnet/lab-setup.md` Step 13 — the `mcr.microsoft.com/dotnet/sdk:11.0` container (SDK 11.0.100, runtime 11.0.0, linux arm64) where the named-primitive probe ran on 2026-12-01. [^lab11]
- `dotnet/lab-setup.md` — review re-run on 2026-12-02 of the same probes (`safety.cs`, `semfix.cs`, `named.cs`, the signaling probe, `ratelimit.cs`, `parallel.cs`, the round-trip probe and `readmostly.cs`) with `dotnet run -c Release <probe>.cs`, on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, Apple M2, outbound network blocked, load average 4.4–9.3) and in the `mcr.microsoft.com/dotnet/sdk:11.0` container (SDK 11.0.100, runtime 11.0.0, linux-arm64, `--network none`). Results: `readmostly.cs` medians, three runs on macOS: `lock` 12.4, 13.3 and 12.7 M reads, `ReaderWriterLockSlim` 13.3, 17.4 and 18.1 M; one run on Linux: `lock` 12.4 M, `ReaderWriterLockSlim` 10.9 M, `ImmutableDictionary` snapshot 154.2 M. `safety.cs` on macOS: `List` `Count` 275,132, 350,721 and 288,282; `Dictionary` `Count` 96 with `IndexOutOfRangeException`, 15,017 and 12,164 with `InvalidOperationException`; shared `Random` 22 zeros. On Linux: `List` `Count` 597,620, 800,000 and 800,000; `Dictionary` `Count` 127,532 with `InvalidOperationException`, 161,973 and 200,000 with no exception; shared `Random` 15,005,794 zeros, then 1,000 of 1,000 later calls returned 0; `Random.Shared` 0 zeros on both. The `SpinLock`, `[ThreadStatic]`, `ThreadLocal`, `SemaphoreSlim`, `Interlocked.Exchange`, named-primitive and rate-limiter results reproduced on both, and the signaling results on macOS; timings, measured on macOS only, varied but kept their order for `parallel.cs` (locals 16–33 ms against 425–594 ms per item) and the round-trip probe (slim types 0.33–0.35 µs against 10.8–11.6 µs). Also on 2026-12-02, on the same two setups: a file-based app listed the public members of `NamedWaitHandleOptions` by reflection and found only `CurrentUserOnly` and `CurrentSessionOnly` (runtime 10.0.15 and 11.0.0), and a file-based app with the single statement `var o = NamedWaitHandleOptions.None;` failed with `error CS0117: 'NamedWaitHandleOptions' does not contain a definition for 'None'` (SDK 10.0.404 and 11.0.100). [^rerun]
- [Overview of synchronization primitives](https://learn.microsoft.com/en-us/dotnet/standard/threading/overview-of-synchronization-primitives) — Microsoft, living. Rank 1. Backs: Catalog `CS-T1`; Lookup notes `CS-T1`, `CS-T6`. [^sync-overview]
- [Breaking change: Named mutexes default to user scope on Unix](https://learn.microsoft.com/en-us/dotnet/core/compatibility/core-libraries/11/named-mutexes-unix-default-scope) — Microsoft, 2026. Rank 1. Backs: Lookup notes `CS-T6` (user scope by default on Unix from .NET 11, 10.0.13, 9.0.21 and 8.0.32; `UnsafeDefaultMutexScopeGlobal` for cross-user access; the page's advice to pass `NamedWaitHandleOptions.None`). [^mutex-scope]
- [Mutex.Unix.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/Threading/Mutex.Unix.cs) — .NET runtime team, 2026. Rank 1. Backs: Lookup notes `CS-T6` (a named mutex is user-scoped by `options.CurrentUserOnly` when `NamedWaitHandleOptions` are passed, and otherwise by `!UnsafeDefaultMutexScopeGlobal`, read from the `System.Threading.Mutex.UnsafeDefaultMutexScopeGlobal` switch). [^mutex-src]
- [Lazy Initialization](https://learn.microsoft.com/en-us/dotnet/framework/performance/lazy-initialization) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T1` (a `Lazy<T>` always returns the object or value it was initialized with). [^lazy-init]
- [Monitor.Pulse(Object) Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.monitor.pulse) — Microsoft, living. Rank 1. Backs: Catalog and Lookup notes `CS-T4`. [^mon-pulse]
- [AutoResetEvent Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.autoresetevent) — Microsoft, living. Rank 1. Backs: Catalog and Lookup notes `CS-T5`. [^are]
- [SpinLock Struct](https://learn.microsoft.com/en-us/dotnet/api/system.threading.spinlock) — Microsoft, living. Rank 1. Backs: Catalog and Lookup notes `CS-T7` (value type, no `readonly` fields, not reentrant, use only after measuring). [^spinlock]
- [ThreadStaticAttribute Class](https://learn.microsoft.com/en-us/dotnet/api/system.threadstaticattribute) — Microsoft, living. Rank 1. Backs: Catalog and Lookup notes `CS-T8`. [^threadstatic]
- [CA2019: ThreadStatic fields should not use inline initialization](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2019) — Microsoft, 2026. Rank 1. Backs: Lookup notes `CS-T8` (suggestion by default in .NET 10 and 11). [^ca2019]
- [List&lt;T&gt; Class](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.list-1) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T9` (instance members not guaranteed thread safe). [^list]
- [Dictionary&lt;TKey,TValue&gt; Class](https://learn.microsoft.com/en-us/dotnet/api/system.collections.generic.dictionary-2) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T9` (concurrent readers only while unmodified). [^dict]
- [Random Class](https://learn.microsoft.com/en-us/dotnet/api/system.random) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T9` (not thread safe; use a synchronization object). [^random]
- [Random.Shared Property](https://learn.microsoft.com/en-us/dotnet/api/system.random.shared) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T9`. [^random-shared]
- [How to: Write a Parallel.For Loop with Thread-Local Variables](https://learn.microsoft.com/en-us/dotnet/standard/parallel-programming/how-to-write-a-parallel-for-loop-with-thread-local-variables) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T10`. [^parallel-local]
- [SemaphoreSlim Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.semaphoreslim) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T11` (no thread or task identity; pairing is the caller's job). [^semslim]
- [SemaphoreSlim.Release Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.semaphoreslim.release) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T11`. [^semslim-release]
- [TokenBucketRateLimiter Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.ratelimiting.tokenbucketratelimiter) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T12`. [^token-bucket]
- [ConcurrencyLimiter Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.ratelimiting.concurrencylimiter) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T12`. [^concurrency-limiter]
- [Rate limiting middleware in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/performance/rate-limit) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T12` (the middleware and its limiter kinds). [^aspnet-ratelimit]
- [ImmutableInterlocked Class](https://learn.microsoft.com/en-us/dotnet/api/system.collections.immutable.immutableinterlocked) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T2` (interlocked exchange for immutable collections; optimistic retries). [^immutable-interlocked]
- [Interlocked.Exchange Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.interlocked.exchange) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-T13`. [^interlocked-exchange]

## Related
- `dotnet/concurrency/signaling-and-coordination.md` — the signal semantics behind `CS-T4` to `CS-T6`.
- `dotnet/concurrency/locks-and-interlocked.md` — the primitives these practices choose between.
- `dotnet/concurrency/memory-model.md` — publication, `volatile` and `Lazy<T>`.
- `dotnet/best-practices/async-and-tasks.md` — practices for `async` code.
- `concurrency/shared-state-and-data-races.md` — the same problems across languages.
