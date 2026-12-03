---
schema: knowledge-doc/v1
type: concept
topic: dotnet/concurrency
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64", "C# 14", ".NET 11.0.0 (SDK 11.0.100) in the official linux/arm64 SDK container, for the named-primitive checks", "Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H), PowerShell 7.6.9 on .NET 10.0.14, for the named-primitive checks", ".NET 10 (runtime 10.0.12) on an Intel Core i7-10750H x64, in the mcr.microsoft.com/dotnet/sdk:10.0.401 linux/amd64 container on Windows 11 (Docker Desktop WSL2 VM), for the round-trip timings", "Windows 11 x64 native (Smart App Control off), .NET 10.0.12, same CPU, for the round-trip timings (2026-12-03)"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [dotnet, csharp, synchronization, signaling, condition-variable, monitor-wait, monitor-pulse, autoresetevent, manualreseteventslim, semaphoreslim, spinwait, countdownevent, barrier, taskcompletionsource]
ranked-sources: true
---

# Signaling and coordination between threads and tasks

## Summary
**TL;DR:** A lock answers "one at a time"; a signal answers "wait until something has happened". `Monitor.Wait` and `Monitor.Pulse` form a condition variable: `Wait` gives the lock up and parks the thread, a pulse is not remembered, and a woken thread must test its condition again in a `while` loop (in the lab, the `if` version dequeued from an empty queue). Events remember signals in different ways: `ManualResetEventSlim` stays set and lets everyone through, `AutoResetEvent` lets one waiter through and merges two quick `Set` calls into one, and `SemaphoreSlim` counts every `Release` up to its maximum count. In a two-thread ping-pong on .NET 10, the types that spin before blocking took 0.43–1.02 µs (microseconds) per round trip, and `AutoResetEvent` and `Monitor.Wait` 6.81–8.91 µs ✅[^lab]. On an x64 Intel i7-10750H, in a Linux container on Windows, the spinning types took 0.27–0.47 µs and the other two 54.8–57.2 µs ✅[^x64]; natively on Windows, on the same CPU, 0.21–0.48 µs and 6.9–10.7 µs ✅[^winnative-timed]. Tasks get the same signals without blocking a thread from `SemaphoreSlim.WaitAsync` and `TaskCompletionSource`.
**Use this when:** one thread or task must wait until another has produced data, finished a phase or set a flag; you are choosing between `Monitor.Wait`/`Pulse`, an event, a semaphore, a countdown and a barrier; or a waiter hangs, wakes with nothing to do, or misses a signal.
**Not this doc:** mutual exclusion (`lock`, `Interlocked`, `SemaphoreSlim` as a lock, `ReaderWriterLockSlim`, named `Mutex`), and the first introduction of `ManualResetEventSlim`, `CountdownEvent` and `Barrier` → `dotnet/concurrency/locks-and-interlocked.md`; visibility, `volatile` and `Lazy<T>` → `dotnet/concurrency/memory-model.md`; queues between producers and consumers (`BlockingCollection<T>`, `Channel<T>`) → `dotnet/concurrency/concurrent-collections-and-channels.md`; `TaskCompletionSource` options → `dotnet/async/tasks-and-async-await.md`; the practices that follow from this doc → `dotnet/best-practices/threads-and-synchronization.md`.

## Problem
- A consumer polls a queue with `Thread.Sleep` in a loop: it burns processor time when the sleep is short and adds latency when it is long.
- A thread calls `Monitor.Pulse` before the other thread reached `Monitor.Wait`; the waiter then sleeps until its timeout, or forever.
- Two consumers wait for one item, both wake up, and the second one throws `InvalidOperationException` on an empty queue.
- A producer calls `Set` twice on an `AutoResetEvent` for two work items, and only one item is ever processed.
- Code that worked on Windows throws `PlatformNotSupportedException` on Linux or macOS, because it uses a named event to signal another process.
- A `Barrier` whose end-of-phase action throws makes every participant fail at once.

## Mental model
**Analogy:** a doctor's practice. The consulting room is the lock: one patient inside at a time. A patient who must wait for test results (`Monitor.Wait`) leaves the room and sits in the waiting area, so the next patient can go in. The nurse's call "results are in" (`Pulse`) reaches only people already sitting in the waiting area: a call made to an empty waiting area is forgotten. A called patient queues for the room again and, once inside, must check that the results are really theirs, because someone called at the same time may have taken them. The events are entrance devices: `ManualResetEventSlim` is a door that stays open until someone shuts it; `AutoResetEvent` is a turnstile that lets one person through per coin and holds at most one coin; `SemaphoreSlim` is a ticket counter where every ticket sold admits one person and tickets add up.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]): what each type remembers when the signal comes first and the waits come after.
```csharp
object gate = new();                       // a plain object: Monitor does not work with System.Threading.Lock
lock (gate) Monitor.Pulse(gate);           // nobody waiting yet
lock (gate) Monitor.Wait(gate, 300);       // → False after 300 ms (milliseconds): the pulse was not kept
are.Set(); are.Set();                      // AutoResetEvent
are.WaitOne(100); are.WaitOne(100);        // → True, False: the second Set was merged
mres.Set();                                // ManualResetEventSlim
mres.Wait(100); mres.Wait(100);            // → True, True: stays set until Reset
sem.Release(); sem.Release();              // SemaphoreSlim(0)
sem.Wait(100); sem.Wait(100); sem.Wait(100); // → True, True, False: counts each Release
```

## How it works
### `Monitor.Wait` and `Pulse`: a condition variable on any object except a `Lock`
Four actors take part:
- **The owner** — the thread that holds the object's lock; its job: change the shared state and announce the change.
- **The waiting queue** — threads that called `Wait`; their job: sleep until announced.
- **The ready queue** — threads that want the lock; their job: take it, one at a time.
- **The runtime's `Monitor`** — its job: move threads between the queues and hand the lock over.

1. **Wait:** the owner calls `Monitor.Wait(obj)`; it releases the lock and enters the waiting queue, and the next thread in the ready queue may take the lock ✅[^mon-wait]. `Wait` called by a thread that does not hold the lock throws `SynchronizationLockException` ✅[^mon-wait]; so does `Pulse` ✅[^lab]. A `System.Threading.Lock` is the exception: `lock` on that type compiles to `EnterScope()` instead of `Monitor.Enter` ✅[^lock-stmt], so the thread never holds the object's monitor; in the lab, `Monitor.Wait(gate, 10)` inside `lock (gate)` on a `Lock` threw `SynchronizationLockException`, after the compiler had warned CS9216 about the conversion to `object` ✅[^lab].
2. **Pulse:** a thread that holds the lock calls `Pulse(obj)`; the next waiting thread moves to the ready queue ✅[^mon-pulse]. `PulseAll` moves every waiting thread there ✅[^mon-pulseall]. Nobody takes the lock from the pulsing thread: the ready queue moves on only when that thread releases it ✅[^mon-pulse].
3. **Re-acquire:** when the lock is released, the next thread in the ready queue takes it, and that is not necessarily the thread that was pulsed ✅[^mon-pulse]. A woken thread returns from `Wait` only once it holds the lock again ✅[^mon-wait].
4. **No memory:** the `Monitor` keeps no state saying that `Pulse` was called, so a pulse with nobody waiting is lost, and the next `Wait` blocks as if it never happened ✅[^mon-pulse]. In the lab, `Wait(gate, 300)` after an unanswered pulse returned `false` after the timeout ✅[^lab].
5. **Why the condition is tested in a loop:** between the pulse and the moment a woken thread gets the lock back, other threads in the ready queue may run and change the state (step 3). In the lab, two consumers waited, one item arrived and `PulseAll` woke both: with `if (q.Count == 0) Monitor.Wait(q)` one consumer got the item and the other threw `InvalidOperationException` on the empty queue; with `while (q.Count == 0)` the second consumer went back to waiting and timed out cleanly ✅[^lab].

### Events: signals with memory
6. **The `WaitHandle` family** (`EventWaitHandle`, `AutoResetEvent`, `ManualResetEvent`, `Semaphore`, `Mutex`) wraps an operating-system synchronization handle ✅[^sync-overview]. `WaitHandle.WaitAny` waits on an array of these ✅[^waitany]; a `ManualResetEventSlim` exposes one through its `WaitHandle` property when needed ✅[^mres-waithandle], which in the lab was a `ManualResetEvent` that `WaitAny` saw as signaled after `Set` ✅[^lab].
7. **Auto reset:** `AutoResetEvent.Set` releases one waiting thread and the event resets itself; if two `Set` calls come before a thread is released, only one thread is released, and a `Set` on an event that is already signaled has no effect ✅[^are]. Lab: two `Set` calls then two `WaitOne(100)` gave `True`, `False`; one `Set` with three waiting threads let exactly 1 through ✅[^lab].
8. **Manual reset, slim:** `ManualResetEventSlim` (introduced in `dotnet/concurrency/locks-and-interlocked.md`, How it works 10) remembers a `Set` for everyone: after one `Set`, every later `Wait` passed until `Reset` ✅[^lab]. Its spin-then-block wait, documented as a short busy spin before a kernel-based wait ✅[^mres], is why it won the ping-pong in Trade-offs.
9. **Counting:** `SemaphoreSlim` keeps a count that each `Wait` or `WaitAsync` takes from and each `Release` adds to ✅[^semslim], so two `Release` calls let exactly two waits through ✅[^lab]. Its `Wait` spins first before it blocks ✅[^semslim-src]. With a maximum count, a `Release` past the maximum throws `SemaphoreFullException` ✅[^semslim-release]: `new SemaphoreSlim(0, 1)` is a signal that holds at most one pending release ✅[^lab].
10. **Named events across processes:** on macOS (.NET 10.0.12) and in the Linux container (.NET 11.0.0), creating a named `EventWaitHandle` or a named `Semaphore` threw `PlatformNotSupportedException` ("The named version of this synchronization primitive is not supported on this platform"), while a named `Mutex` was created ✅[^lab] ✅[^lab11].
    - **Windows prefixes:** a name may start with `Global\`, which shares the object with every process on the machine, or `Local\`, which shares it within one login session and is also what a name without a prefix gets ✅[^ewh-ctor]. Windows keeps one global namespace and one namespace per session for named events, semaphores, mutexes and a few other kernel objects, and the prefixes are case-sensitive ✅[^kernel-ns].
    - **Two processes on Windows:** with `Local\`, `Global\` and no prefix alike, a parent `pwsh` process created a named `EventWaitHandle` (`AutoReset`), a `Semaphore(0, 2)` and an initially owned `Mutex`, and started a child `pwsh` process that opened them by name. In the child, a second `new EventWaitHandle` with the same name reported `createdNew=False`, `Release(2)` returned the previous count 0, a third `Release` threw `SemaphoreFullException`, and `Mutex.WaitOne(200)` returned `False` while the parent held the mutex. Back in the parent, the child's single `Set` let one `WaitOne(0)` through (`True`, then `False`), and three `WaitOne(0)` calls on the semaphore gave `True`, `True`, `False` ✅[^winlab].
    - **Names on Windows:** an object created without a prefix opened as `Local\<name>` but not as `Global\<name>`, and not with the name in upper case (`WaitHandleCannotBeOpenedException`). The names `global\…` (lower case) and `Foo\…` threw `DirectoryNotFoundException`, the docs' "unknown namespace" ✅[^ewh-ctor], and `Session\…`, a prefix reserved for the system ✅[^kernel-ns], threw `UnauthorizedAccessException` ✅[^winlab].
    - **Rights and types on Windows:** a process without administrator rights created `Global\` events, semaphores and mutexes ✅[^winlab]; the privilege `SeCreateGlobalPrivilege` is checked only when a file-mapping or symbolic-link object is created in the global namespace ✅[^kernel-ns]. A `Semaphore` created with the name of an existing event threw `WaitHandleCannotBeOpenedException`, the documented result when an object of another type holds the name ✅[^ewh-ctor] ✅[^winlab]. After both processes had disposed their handles, `OpenExisting` on the event's name threw `WaitHandleCannotBeOpenedException` ✅[^winlab].

### Spinning, counting down and phases
11. **`SpinWait`** mixes busy spinning with real yielding, and on a single-processor machine always yields ✅[^spinwait]. On the 8-core lab machine, `NextSpinWillYield` turned `true` after 10 `SpinOnce` calls; `SpinWait.SpinUntil(() => false, 50)` returned `false` after 50 ms ✅[^lab].
12. **`CountdownEvent`** misuse throws: `AddCount` on an event that has already reached zero throws `InvalidOperationException` ✅[^countdown-add] ("The event is already signaled and cannot be incremented." in the lab), `Signal(2)` with a count of 1 throws the same type, and `TryAddCount` returns `false` instead ✅[^lab].
13. **`Barrier`** phase actions: if the action run after all participants arrive throws, the exception is wrapped in `BarrierPostPhaseException` and thrown on every participant ✅[^barrier-saw]; in the lab both threads got `BarrierPostPhaseException` with the `InvalidOperationException` inside ✅[^lab]. `SignalAndWait(timeout)` returns `false` when not all participants arrive in time ✅[^barrier-saw]: a 3-party barrier reached by 2 tasks returned `false` on both after 300 ms ✅[^lab].

### Signals for tasks
14. **One-shot:** a `TaskCompletionSource` completes once; `TrySetResult` returns `false` when the task is already in a final state ✅[^tcs-tryset] (lab: `True`, then `False`) ✅[^lab]. It is the async form of "the door opened and stays open". Its continuation options are covered in `dotnet/async/tasks-and-async-await.md`.
15. **Counting, async:** `await semaphore.WaitAsync()` waits for a `Release` without holding a thread ✅[^semslim]. In the async ping-pong (two tasks, 100,000 round trips) a round trip took 0.59–1.31 µs, close to the thread version ✅[^lab]. On the x64 machine it took 1.57–1.60 µs, about three times the thread version's 0.47 µs ✅[^x64]; natively on Windows, 0.90–0.92 µs, about twice the thread version's 0.42–0.48 µs ✅[^winnative-timed].

## Worked example
A bounded buffer with capacity 2, built on `Monitor.Wait`/`PulseAll`: one producer puts items 1–4, one consumer starts 100 ms later and takes one item every 50 ms. Both methods hold the lock while they test `Count` in a `while` loop and pulse after every change (lab trace, Debug build, load average 6.3 ✅[^lab]):

| ms | Producer | Consumer | Items after the step |
|---|---|---|---|
| 2 | puts 1, `PulseAll` | sleeping | 1 |
| 7 | puts 2, `PulseAll`; sees the buffer full, `Wait` releases the lock | sleeping | 2 |
| 101 | — | takes 1, `PulseAll` | 1 |
| 101 | wakes with the lock, tests `Count` again (1 < 2), puts 3, `PulseAll`; full again, `Wait` | — | 2 |
| 152 | — | takes 2, `PulseAll` | 1 |
| 153 | wakes, tests again, puts 4; done | — | 2 |
| 203, 255 | — | takes 3, then 4 | 1, then 0 |

The producer blocked twice and never spun; every item arrived once and in order. The same structure without the `while` re-test is the `if` failure in How it works 5. `BlockingCollection<T>` and `Channel<T>` package this pattern for production code (`dotnet/concurrency/concurrent-collections-and-channels.md`).

## Edge cases
| Case | What happens | Why |
|---|---|---|
| `Pulse` before anyone waits | The pulse is lost; the later `Wait(300)` returned `false` ✅[^lab] | The `Monitor` keeps no pulse state ✅[^mon-pulse] |
| `Wait` or `Pulse` outside `lock` | `SynchronizationLockException` ✅[^lab] | Both require the caller to own the lock ✅[^mon-wait] |
| `if` instead of `while` around `Wait`, two consumers, `PulseAll` | The second consumer dequeued from an empty queue: `InvalidOperationException` ✅[^lab] | Another ready thread ran first (How it works 3, 5) |
| Two quick `Set` calls on `AutoResetEvent` | One waiter released; the second `WaitOne(100)` returned `false` ✅[^lab] | Sets that come before a release merge ✅[^are] |
| `SemaphoreSlim(0, 1)` released twice | `SemaphoreFullException` ✅[^lab] | The count may not pass the maximum ✅[^semslim-release] |
| Named `EventWaitHandle` or `Semaphore` on macOS or Linux | `PlatformNotSupportedException` on .NET 10.0.12 (macOS) and 11.0.0 (Linux); named `Mutex` works ✅[^lab] ✅[^lab11] | The named versions of these two are not supported on those platforms (exception text) |
| Named `EventWaitHandle` or `Semaphore` on Windows | Two processes shared them with `Local\`, `Global\` or no prefix, on .NET 10.0.14; `Global\` needed no administrator rights ✅[^winlab] | Windows has a global and a per-session namespace for named events and semaphores; only file-mapping and symbolic-link objects need a privilege there ✅[^kernel-ns] |
| `global\name` or `Foo\name` on Windows | `DirectoryNotFoundException` ✅[^winlab] | The prefixes are case-sensitive, and an unknown namespace fails ✅[^ewh-ctor] |
| A named `Semaphore` created with the name of an existing named event | `WaitHandleCannotBeOpenedException` on Windows ✅[^winlab] | Another type already holds the name ✅[^ewh-ctor] |
| `CountdownEvent.AddCount` after the count reached zero | `InvalidOperationException`; `TryAddCount` returns `false` ✅[^lab] | A set countdown cannot be re-armed by adding ✅[^countdown-add] |
| `Barrier` post-phase action throws | Every participant gets `BarrierPostPhaseException` ✅[^lab] | The exception is wrapped and thrown on all ✅[^barrier-saw] |
| A `Barrier` participant never arrives | With the parameterless `SignalAndWait`, no cancellation token and no change in the participant count, the others wait forever; `SignalAndWait(300)` returned `false` ✅[^lab] | The phase ends only when every participant signals ✅[^barrier-saw] |

## Trade-offs
Round-trip times: two threads (or tasks) signal each other 100,000 times, Release build, median of rounds 2–4, load average 10.5–10.9 on the shared 8-core machine; compare the ratios, not the absolute values ✅[^lab]. The x64 values (an Intel i7-10750H, Linux container on Windows 11, Docker Desktop WSL2 VM) come from two runs of a probe rebuilt with the same method, each started only when the Windows host's mean processor time was below 10% and its processor queue length below 2; Smart App Control on that host blocked locally built .NET code (a probe's apphost `.exe`, and its `.dll` with `UseAppHost=false`), so no native Windows timings were taken ✅[^x64]. There the gap between the thread versions of the spinning types and the other two was far wider: 117–212 times, against 7–21 times on the M2 ✅[^lab] ✅[^x64]. The same probe, built and run natively on that Windows host on 2026-12-03 after Smart App Control was turned off, alone on the machine and behind the same quiet check, gave a gap of 15–50 times ✅[^winnative-timed]. The spinning types cost about the same natively as in the container; what changed was the two types that block a thread: `AutoResetEvent` took 6.9–7.2 µs natively against 54.8–55.9 µs, and `Monitor.Wait` 10.5–10.7 µs against 56.3–57.2 µs. So on one CPU, the blocking wake-up cost five to eight times more in the Linux container than natively on Windows; this lab did not measure where that time goes ✅[^x64] ✅[^winnative-timed].

| Option | Gains | Costs |
|---|---|---|
| `Monitor.Wait`/`Pulse` (or `PulseAll`) | Waits on any condition over state the lock already protects; no extra object | Easy to misuse (no pulse memory, needs the `while` loop); 8.91 µs per round trip, measured with `Pulse` and a turn flag ✅[^lab]; 56.3–57.2 µs on x64 in a Linux container ✅[^x64], 10.5–10.7 µs natively on Windows ✅[^winnative-timed] |
| `ManualResetEventSlim` | Stays set; releases all waiters; 0.43 µs per round trip including `Reset` ✅[^lab]; 0.27–0.33 µs on x64 in a Linux container ✅[^x64], 0.21–0.23 µs natively on Windows ✅[^winnative-timed] | One process only; a "door", not a counter |
| `AutoResetEvent` | One waiter per `Set`; usable with `WaitAny`/`WaitAll` | Merges quick signals; 6.81 µs per round trip ✅[^lab], 54.8–55.9 µs on x64 in a Linux container ✅[^x64], 6.9–7.2 µs natively on Windows ✅[^winnative-timed]; a named `EventWaitHandle` with `EventResetMode.AutoReset` threw `PlatformNotSupportedException` on macOS and Linux ✅[^lab] ✅[^lab11], and worked across two processes on Windows ✅[^winlab] |
| `SemaphoreSlim` | Counts signals; `WaitAsync` for tasks; 1.02 µs (threads) and 0.76 µs (tasks) per round trip ✅[^lab]; 0.47 µs (threads) and 1.57–1.60 µs (tasks) on x64 in a Linux container ✅[^x64], 0.42–0.48 µs and 0.90–0.92 µs natively on Windows ✅[^winnative-timed] | No owner; a mismatched `Release` goes unnoticed until the count passes the maximum, when `Release` throws `SemaphoreFullException` ✅[^semslim-release] (see the locks doc) |
| `TaskCompletionSource` | One-shot signal for any number of awaiting tasks | Cannot be reset; create a new one per event |

## Takeaways
- Change the shared state and pulse inside the same `lock`, and wait in a `while` loop that tests the condition again after every wake-up. [rule-candidate]
- When every signal must be handled, count signals with `SemaphoreSlim`; `AutoResetEvent` merges them. [rule-candidate]
- Inside one process, signal with `ManualResetEventSlim` or `SemaphoreSlim`; keep the `WaitHandle` types for `WaitAny`/`WaitAll`, and do not rely on named events or semaphores in code that runs on macOS or Linux, where the lab got `PlatformNotSupportedException`. On Windows, give each name an explicit `Local\` or `Global\` prefix, spelled in that case. [rule-candidate]
- In async code, signal with `TaskCompletionSource` (once) or `SemaphoreSlim.WaitAsync` (counted) instead of blocking a thread; a dedicated thread that wraps a synchronous-only API (application programming interface) is the exception.
- Give every wait in code that might never be signaled a timeout or a cancellation token, and handle each outcome its API documents: a timed `Wait` returns `false`, a canceled wait throws `OperationCanceledException`.

## Verification status
- Verified: 104 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK (software development kit) 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2, 8 cores) where every behaviour marked with this note ran on 2026-12-01 (the `Lock` check in the probe `lockwait.cs`); the round-trip timings come from Release builds on a machine shared with other jobs, with load averages noted where quoted. [^lab]
- `dotnet/lab-setup.md` Step 13 — the `mcr.microsoft.com/dotnet/sdk:11.0` container (SDK 11.0.100, runtime 11.0.0, linux arm64) where the named-primitive probe ran on 2026-12-01. [^lab11]
- `dotnet/lab-setup.md` Windows section — Windows lab, 2026-12-02: ASUS ROG Strix G512LI laptop, Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), Smart App Control on. Smart App Control blocked locally built C# probes, so the named-primitive checks called the same .NET APIs from PowerShell 7.6.9 (runtime .NET 10.0.14): an `owner.ps1` script in one `pwsh` process created the objects and started `client.ps1` in a child `pwsh` process, once each with `Local\`, `Global\` and no prefix, from a shell without administrator rights; a third script tried the namespace and case variants. Programs: [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md) (`src/`); the outputs were lost: they were written to a lab folder under `%TEMP%` and not kept. [^winlab]
- `dotnet/lab-setup.md` Step 13 method — x64 re-run of the round-trip timings on 2026-12-02 on an Intel Core i7-10750H laptop (6 cores and 12 threads) on AC power, Windows 11 Pro build 26300, power plan "Performance". Smart App Control blocked the locally built probe natively there, both its apphost `.exe` and, with `UseAppHost=false`, its `.dll` (`FileLoadException`, 0x800711C7), so native Windows timings were not taken. The macOS probe was not kept, so `pingpong.cs` was rebuilt from this doc: 100,000 round trips per type, two threads (or two tasks for `SemaphoreSlim.WaitAsync`), `ManualResetEventSlim` with `Reset`, `Monitor` with `Pulse` and a turn flag, 4 rounds, median of rounds 2–4. It ran as a Release build in the `mcr.microsoft.com/dotnet/sdk:10.0.401` linux/amd64 container (.NET 10.0.12, Ubuntu 24.04.5) in Docker Desktop 29.9.2's WSL2 VM (12 virtual CPUs), with `--network none`, twice; each run started only when the host's mean `\Processor(_Total)\% Processor Time` was below 10% and its mean `\System\Processor Queue Length` below 2 over 10 one-second `Get-Counter` samples (6.9% and 7.6%, queue 0), and the container's 1-minute load average was 0.14–0.33. Per-run medians: `ManualResetEventSlim` 0.27 and 0.33 µs, `AutoResetEvent` 54.83 and 55.89 µs, `SemaphoreSlim` threads 0.47 and 0.47 µs, tasks 1.57 and 1.60 µs, `Monitor` 56.34 and 57.24 µs. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-20261202-182817/` in its `out.tar.gz`). [^x64]
- `dotnet/lab-setup.md` Windows section (Steps 20–22), native timing pass on 2026-12-03, 02:20–02:50 UTC+7, run alone on the machine: the same laptop on AC power, Windows 11 Pro build 26300, power plan "Performance", Smart App Control off, labelled "Windows 11 x64 native (Smart App Control off)"; SDK 10.0.401, runtime 10.0.12. The same `pingpong.cs`, built natively with `dotnet build -c Release`, ran as `dotnet pingpong.dll` twice, each after the same quiet check (6.7% and 8.1%, queue 0), with no `DOTNET_*` variable set. Per-run medians: `ManualResetEventSlim` 0.21 and 0.23 µs, `AutoResetEvent` 6.92 and 7.21 µs, `SemaphoreSlim` threads 0.42 and 0.48 µs, tasks 0.90 and 0.92 µs, `Monitor` 10.46 and 10.71 µs. Superseded: a first native pass at 00:45–01:23 the same night, whose runs inherited empty `DOTNET_*` variables from a driver bug, gave `ManualResetEventSlim` 0.26–0.27 µs, `AutoResetEvent` 8.67–9.61 µs, `SemaphoreSlim` 0.32–0.54 µs (threads) and 1.11–1.27 µs (tasks), and `Monitor` 10.57–11.11 µs; the blocking-against-container conclusion is the same in both passes. Programs and outputs: [`research/dotnet/windows-lab-2026-12-02/dotnet-timing/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-timing/README.md) (`results/phase2-native-20261203-022036/` in its `out.tar.gz`; the console log is `out/wave-b-rerun.txt` in [`research/dotnet/windows-lab-2026-12-02/dotnet-native/`](../../../research/dotnet/windows-lab-2026-12-02/dotnet-native/README.md)). [^winnative-timed]
- [The lock statement - synchronize access to shared resources](https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/lock) — Microsoft, living. Rank 1. Backs: `lock` on a `System.Threading.Lock` is `using (x.EnterScope())`, on other types `Monitor.Enter`/`Exit`. [^lock-stmt]
- [Monitor.Wait Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.monitor.wait) — Microsoft, living. Rank 1. Backs: Wait releases the lock and enters the waiting queue; returns after re-acquiring; `SynchronizationLockException` outside a synchronized block. [^mon-wait]
- [Monitor.Pulse(Object) Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.monitor.pulse) — Microsoft, living. Rank 1. Backs: the pulsed thread moves to the ready queue; the next lock holder is not necessarily the pulsed thread; no pulse state is kept. [^mon-pulse]
- [Monitor.PulseAll(Object) Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.monitor.pulseall) — Microsoft, living. Rank 1. Backs: all waiting threads move to the ready queue. [^mon-pulseall]
- [Overview of synchronization primitives](https://learn.microsoft.com/en-us/dotnet/standard/threading/overview-of-synchronization-primitives) — Microsoft, living. Rank 1. Backs: the `WaitHandle` classes wrap an operating-system synchronization handle. [^sync-overview]
- [EventWaitHandle Constructor](https://learn.microsoft.com/en-us/dotnet/api/system.threading.eventwaithandle.-ctor) — Microsoft, living. Rank 1. Backs: the `Global\` and `Local\` prefixes and what each shares; case-sensitive prefixes; `DirectoryNotFoundException` for an unknown namespace on Windows; `WaitHandleCannotBeOpenedException` when an object of another type holds the name. [^ewh-ctor]
- [Kernel object namespaces](https://learn.microsoft.com/en-us/windows/win32/termserv/kernel-object-namespaces) — Microsoft, living. Rank 1. Backs: a global namespace and one namespace per session for named events, semaphores, mutexes and other kernel objects; the prefixes are case-sensitive; `Session\` is reserved; `SeCreateGlobalPrivilege` only for creating file-mapping and symbolic-link objects in the global namespace. [^kernel-ns]
- [WaitHandle.WaitAny Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.waithandle.waitany) — Microsoft, living. Rank 1. Backs: waits for any element of a `WaitHandle` array. [^waitany]
- [ManualResetEventSlim.WaitHandle Property](https://learn.microsoft.com/en-us/dotnet/api/system.threading.manualreseteventslim.waithandle) — Microsoft, living. Rank 1. Backs: the underlying `WaitHandle`. [^mres-waithandle]
- [AutoResetEvent Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.autoresetevent) — Microsoft, living. Rank 1. Backs: one waiter per `Set`, automatic reset, merged `Set` calls, `Set` on a signaled event has no effect. [^are]
- [ManualResetEventSlim Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.manualreseteventslim) — Microsoft, living. Rank 1. Backs: short busy spinning, then a kernel-based wait; for short waits within one process. [^mres]
- [SemaphoreSlim Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.semaphoreslim) — Microsoft, living. Rank 1. Backs: the count taken by `Wait`/`WaitAsync` and given back by `Release`. [^semslim]
- [SemaphoreSlim.Release Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.semaphoreslim.release) — Microsoft, living. Rank 1. Backs: `SemaphoreFullException` past the maximum. [^semslim-release]
- [SemaphoreSlim.cs, release/10.0](https://github.com/dotnet/runtime/blob/release/10.0/src/libraries/System.Private.CoreLib/src/System/Threading/SemaphoreSlim.cs) — .NET runtime team, 2025. Rank 1. Backs: `Wait` spins with `SpinWait` before it blocks. [^semslim-src]
- [SpinWait Struct](https://learn.microsoft.com/en-us/dotnet/api/system.threading.spinwait) — Microsoft, living. Rank 1. Backs: a mixture of spinning and yielding; always yields on a single processor. [^spinwait]
- [CountdownEvent.AddCount Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.countdownevent.addcount) — Microsoft, living. Rank 1. Backs: `InvalidOperationException` when the instance is already set. [^countdown-add]
- [Barrier.SignalAndWait Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.barrier.signalandwait) — Microsoft, living. Rank 1. Backs: `BarrierPostPhaseException` on all participants; `false` when participants do not arrive in time. [^barrier-saw]
- [TaskCompletionSource.TrySetResult Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.taskcompletionsource.trysetresult) — Microsoft, living. Rank 1. Backs: `false` when the task is already in a final state. [^tcs-tryset]

## Related
- `dotnet/concurrency/locks-and-interlocked.md` — mutual exclusion, and the first introduction of the event, countdown and barrier types.
- `dotnet/concurrency/concurrent-collections-and-channels.md` — producer–consumer queues that package Wait/Pulse for you.
- `dotnet/concurrency/memory-model.md` — what a lock or a signal guarantees about the data other threads see.
- `dotnet/async/tasks-and-async-await.md` — `TaskCompletionSource` and continuation options.
- `dotnet/best-practices/threads-and-synchronization.md` — the practices for choosing and using these types.
- `concurrency/shared-state-and-data-races.md` — data races across languages.
