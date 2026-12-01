---
schema: knowledge-doc/v1
type: reference
topic: dotnet/best-practices
status: verified
applies-to: [".NET 10 (runtime 10.0.12, SDK 10.0.401), macOS 26.1 arm64", "C# 14", "code analysis rules as shipped in SDK 10.0.401 (AnalysisLevel 10.0)", "re-run 2026-12-02: SDK 10.0.404 (runtime 10.0.15) on macOS 26.1 arm64 and SDK 11.0.100 (runtime 11.0.0) on linux-arm64"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [dotnet, csharp, best-practices, async, await, task, continuewith, cancellation, lazy, progress, configureawait, analyzers]
ranked-sources: true
---

# C# best practices: async and tasks

## Summary
**TL;DR:** Nine practices, `CS-A1` to `CS-A9`, for `async` code that the existing async docs do not cover. The lab findings behind them: a `ContinueWith` continuation ran on a faulted task and reported success ✅[^lab]; returning a task from inside a `using` without awaiting it disposed the resource first (`ObjectDisposedException`) ✅[^lab]; 100,000 undisposed registrations on a long-lived token kept 15.3 MB alive, and 100,000 undisposed linked token sources 27.5 MB ✅[^lab]; `List<T>.ForEach(async …)` returned with 0 of 3 items done ✅[^lab]; and `Progress<T>` handled 0 of 2,000 reports by the time the reporting loop ended, then ran them on 8 threads with 381 out-of-order neighbours in that run ✅[^lab] (the counts vary with timing ✅[^rerun]). A default build reports only CS4014 among the rules that catch these; CA2016, CA2012, CA1849, CA2008 and CA2007 need to be switched on ✅[^lab].
**Use this when:** you write or review `async` methods, continuations, cancellation plumbing, async initialization, progress reporting or library code, or set up analyzers for a code base that uses tasks.
**Not this doc:** what `await` does, the state machine, `async void`, unobserved tasks, `WhenAll`, `TaskCompletionSource` and `StartNew` returning `Task<Task>` → `dotnet/async/tasks-and-async-await.md`; `ConfigureAwait`, contexts and blocking deadlocks → `dotnet/async/synchronization-context-and-configureawait.md`; tokens, timeouts with `WaitAsync`, `ValueTask` and async streams → `dotnet/async/cancellation-valuetask-and-async-streams.md`; locks and gates for async code → `dotnet/best-practices/threads-and-synchronization.md`.

## Scope
Nine practices, `CS-A1` to `CS-A9`, on the .NET 10 SDK (10.0.401, runtime 10.0.12, C# 14) on macOS 26.1 arm64, run on 2026-12-01 as file-based apps in Release builds, plus a `dotnet new classlib` project for the analyzer checks ✅[^lab]. Every result here is an outcome, a count or allocated bytes, so machine load does not change it, except the `CS-A6` counts, which depend on thread-pool timing: re-runs gave 369–562 out-of-order neighbours on the same machine, and on Linux (.NET 11.0.0) 625 of 2,000 reports had already been handled when the loop ended ✅[^rerun]. The retained megabytes of `CS-A3` depend on the runtime and platform ✅[^rerun]. Analyzer defaults were read on each rule's page and checked with a default build and a build with `-p:AnalysisMode=All` ✅[^lab].

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `library` (general-purpose library code that may run under any host or synchronization context), `no gain` (the lab measured no difference for the reason usually given; the practice is chosen for another reason, which the note states). In the **Check** column, `—` means that no analyzer or compiler rule finds the practice.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Antecedent, continuation | The task that runs first, and the task scheduled to run after it | A delivery, and the note "when it arrives, do this" |
| Task scheduler | The object that decides where queued task code runs | A dispatcher assigning jobs to crews |
| Eliding `await` | Returning a task directly instead of `async` + `await` | Forwarding a parcel unopened |
| Registration | A callback attached to a `CancellationToken`, removed by disposing it | A name on a call-back list |
| Linked token source | A token source canceled when any of its input tokens is | An alarm wired to several sensors |
| Synchronization context | The object that decides where posted callbacks run (a UI (user interface) thread, or none) | The receptionist who routes messages |
| Usage error | An error caused by calling an API (application programming interface) wrongly, such as a null argument | Posting a letter without an address |

Already covered elsewhere, not repeated here: `async void` only for event handlers, awaiting every task, `WhenAll` and its exceptions, `TaskCompletionSource` options, `Task.Run` for CPU-bound work, `StartNew` with an async lambda returning `Task<Task>`, and CS1998 not being reported by Roslyn 5.9.0 → `dotnet/async/tasks-and-async-await.md`; never blocking on tasks, `ConfigureAwait(false)` on every `await` in libraries, `AsyncLocal<T>` → `dotnet/async/synchronization-context-and-configureawait.md`; a token on every async API, `OperationCanceledException`, `WaitAsync` timing out only the wait, `ValueTask` rules, disposing the `CancellationTokenSource` you create → `dotnet/async/cancellation-valuetask-and-async-streams.md`.

## Catalog
| Id | Situation in the code | Practice | Applies | Check | Evidence |
|---|---|---|---|---|---|
| `CS-A1` | `task.ContinueWith(t => …)`; `Task.Factory.StartNew(…)` without a scheduler | `await` the task; if `ContinueWith`/`StartNew` are needed, pass options and `TaskScheduler.Default` | always | `CA2008`, off by default | A continuation ran after a fault and ended `RanToCompletion`; `StartNew` inside an exclusive-scheduler task inherited that scheduler and could not start ✅[^lab] |
| `CS-A2` | `Task<T> M() { using var r = …; return r.ReadAsync(); }` | Keep `async`/`await` when a `using`, `try`/`catch`/`finally` or other state must last until the task completes; eliding is fine for pass-through calls and for argument checks that should throw at the call | always | — | Elided inside `using`: `ObjectDisposedException`; awaited: the value 1 ✅[^lab] |
| `CS-A3` | `token.Register(…)` or `CreateLinkedTokenSource(token)` per operation on an app-lifetime token, never disposed | Dispose every registration and linked source when the operation ends (`using`) | always | — | 100,000 operations kept 15.3 MB (registrations) and 27.5 MB (linked sources) alive; disposed: 0.0 MB ✅[^lab] |
| `CS-A4` | An async constructor workaround, or `Lazy<Task<T>>` around a call that can fail | A static `CreateAsync` factory, or a cached task that is replaced when it faults | always | — | `Lazy<Task<int>>` returned the same faulted task on the second call, also with `PublicationOnly`; a replace-on-fault cache succeeded on the second call ✅[^lab] |
| `CS-A5` | `list.ForEach(async x => …)`, `Parallel.ForEach(items, async x => …)`, an async timer callback | Use `foreach` with `await`, `Task.WhenAll` or `Parallel.ForEachAsync`; for timers, a `PeriodicTimer` loop | always | — | `List.ForEach` and `Parallel.ForEach` returned with 0 of 3 items finished; `Parallel.ForEachAsync` returned with 3 of 3 ✅[^lab] |
| `CS-A6` | `Progress<T>` created without a `SynchronizationContext` (a service or console app), its reports consumed as if in order | Make the handler thread-safe and order-independent, or send updates through a `Channel<T>` | always | — | 2,000 reports: 0 handled when the loop ended, 381 out-of-order neighbours, 8 handler threads ✅[^lab]; the counts vary by run ✅[^rerun] |
| `CS-A7` | A synchronous implementation of a `Task`-returning member | Return `Task.FromResult`/`Task.CompletedTask` and put failures in `Task.FromException`, or keep `async`; do not switch for allocation | no gain | — | 72 bytes per call either way; a throwing `async` method returned a faulted task, a throwing plain method threw at the call ✅[^lab] |
| `CS-A8` | `await using var x = …;` or `await foreach` in library code | `await using (x.ConfigureAwait(false))`, `await foreach (… in xs.ConfigureAwait(false))` | library | `CA2007`, off by default | CA2007 flagged the `await using` line; the `ConfigureAwait` form built clean ✅[^lab] |
| `CS-A9` | A code base with `async` code and default analyzer settings | Turn on CA2016, CA2012, CA1849 and CA2008 (and CA2007 in libraries) | always | the rules themselves | Default build: only CS4014; with `AnalysisMode=All`: all five reported ✅[^lab] |

## Lookup notes
### `CS-A1` Continuations are written with `await`
**Seen in code as:** `LoadAsync().ContinueWith(t => Use(t.Result))`; `Task.Factory.StartNew(Work)` with no `TaskScheduler` argument.
**Prefer:**
```csharp
var data = await LoadAsync(ct);
Use(data);
```
**Avoid:**
```csharp
LoadAsync().ContinueWith(t => Use(t.Result));   // runs after a fault too; scheduler taken from the caller
```
**Why:** a continuation is scheduled once its antecedent completes in any way: success, fault or cancellation ✅[^continuewith]. `OnlyOnRanToCompletion` restricts it to successful antecedents ✅[^tco]. `StartNew` and `ContinueWith` without a scheduler use `TaskScheduler.Current`, whose behavior depends on the caller ✅[^ca2008].
**Evidence:** the continuation of a faulted task ran ("antecedent Faulted") and its own task ended `RanToCompletion`, so a caller awaiting it saw success; with `OnlyOnRanToCompletion` the continuation was canceled (`TaskCanceledException`). Inside a task running on the exclusive scheduler of a `ConcurrentExclusiveSchedulerPair`, `Task.Run` ran its work on the default scheduler, while `Task.Factory.StartNew` queued to the busy exclusive scheduler and had not started after 500 ms ✅[^lab].
**Exceptions:** low-level library code that builds continuations on purpose, with explicit options and `TaskScheduler.Default`.
**Check it:** `CA2008` reports `StartNew` and `ContinueWith` calls without a scheduler; it is off by default in .NET 10 ✅[^ca2008] (`dotnet_diagnostic.CA2008.severity = warning`).

### `CS-A2` `await` is elided only when nothing happens after the call
**Seen in code as:** a `Task`-returning method without `async` that returns another task from inside a `using`, a `try`/`catch`/`finally`, or after creating something the task still needs.
**Prefer:**
```csharp
public async Task<int> ReadAsync() { using var r = new Reader(); return await r.ReadAsync(); }
public Task<int> ReadAsync(int id) => _inner.ReadAsync(id);   // pure pass-through: fine to elide
```
**Avoid:**
```csharp
public Task<int> ReadAsync() { using var r = new Reader(); return r.ReadAsync(); }   // r is disposed now
```
**Why:** a `using` declaration disposes its resource when the method returns, which is before an un-awaited task finishes. Eliding also changes where exceptions appear: the Task-based Asynchronous Pattern (TAP) allows only usage errors, such as a null argument, to be thrown directly from the call, and wants every other error stored in the returned task ✅[^tap].
**Evidence:** the elided method's task failed with `ObjectDisposedException`, the awaited one returned 1. `ArgumentNullException.ThrowIfNull` in an elided method threw at the call; in an `async` method the call returned a `Faulted` task ✅[^lab].
**Exceptions:** overloads that forward to another overload and validate nothing that must reach the task.
**Check it:** search for `using`, `try` and `lock` blocks in methods that return `Task` without `async`.

### `CS-A3` Registrations on long-lived tokens are disposed
**Seen in code as:** `stoppingToken.Register(() => …)` inside a per-request or per-message method; `CancellationTokenSource.CreateLinkedTokenSource(appToken, requestToken)` without `using`.
**Prefer:**
```csharp
using var linked = CancellationTokenSource.CreateLinkedTokenSource(appStopping, requestAborted);
using CancellationTokenRegistration reg = linked.Token.Register(static s => ((Op)s!).Abort(), op);
await op.RunAsync(linked.Token);
```
**Why:** disposing a `CancellationTokenRegistration` unregisters its callback from the token ✅[^ctr]; until then the long-lived token keeps the callback, and what it captured, reachable. The docs ask to call `Dispose` before the last reference to a `CancellationTokenSource` is released ✅[^cts].
**Evidence:** one token that stayed alive for the whole run, 100,000 operations each: undisposed `Register` calls retained 15.3 MB, undisposed linked sources 27.5 MB; the disposed versions retained 0.0 MB (`GC.GetTotalMemory(true)` after full collections) ✅[^lab]. A re-run on .NET 10.0.15 (macOS) retained the same 15.3 MB and 27.5 MB; on .NET 11.0.0 (linux-arm64) the same probe retained 7.6 MB and 13.7 MB, so the size depends on the runtime and platform, while the disposed versions retained 0.0 MB on both ✅[^rerun].
**Exceptions:** tokens that die with the operation, such as a request's own token, release their registrations when collected.
**Check it:** in a memory dump or with `GC.GetTotalMemory(true)` before and after many operations (100,000 in the lab), look for growth that follows the operation count.

### `CS-A4` Async initialization does not keep a failure forever
**Seen in code as:** a constructor calling `.Result` on an async call; `new Lazy<Task<Client>>(ConnectAsync)` for a connection that can fail transiently.
**Prefer:**
```csharp
public static async Task<Client> CreateAsync(CancellationToken ct)
{
    var c = new Client();
    await c.ConnectAsync(ct);
    return c;
}
// or a cache that drops a failed attempt:
lock (_gate) { if (_task is null || _task.IsFaulted || _task.IsCanceled) _task = ConnectAsync(); return _task; }
```
**Why:** `Lazy<T>` keeps the value its factory returned. For `Lazy<Task<T>>` that value is the task, and a task that failed stays failed; even `PublicationOnly`, the mode that does not cache an exception thrown by the factory ✅[^lazy-init], cannot help, because an async factory returns a faulted task instead of throwing. Exception caching for plain `Lazy<T>` is covered in `dotnet/concurrency/memory-model.md`.
**Evidence:** a `Lazy<Task<int>>` whose first attempt failed threw `TimeoutException` on both calls with 1 factory run, in the default mode and with `PublicationOnly`; the replace-on-fault cache threw once and returned 7 on the second and third calls with 2 factory runs ✅[^lab].
**Exceptions:** failures that are permanent (bad configuration), where retrying is pointless.
**Check it:** search for `Lazy<Task<` and ask what happens on a transient failure.

### `CS-A5` Async lambdas are never passed as `Action`
**Seen in code as:** `items.ForEach(async x => await SaveAsync(x))`, `Parallel.ForEach(items, async x => …)`, `Array.ForEach`, `new Timer(async _ => …)`.
**Prefer:**
```csharp
foreach (var x in items) await SaveAsync(x, ct);                      // in order
await Task.WhenAll(items.Select(x => SaveAsync(x, ct)));              // all at once (small, bounded lists)
await Parallel.ForEachAsync(items, ct, async (x, t) => await SaveAsync(x, t));   // bounded parallelism

using var timer = new PeriodicTimer(TimeSpan.FromSeconds(30));                  // instead of new Timer(async _ => …)
while (await timer.WaitForNextTickAsync(ct)) await RefreshAsync(ct);             // the next wait starts after RefreshAsync ends
```
**Why:** a parameter whose delegate type returns `void` (`Action<T>`, `TimerCallback`) gives an async lambda no way to hand back its task, so the caller continued without waiting for it ✅[^lab]; such `async void` code cannot be awaited, and its exceptions do not reach the caller ✅[^async-void]. `PeriodicTimer` lets one consumer wait asynchronously for each tick, with only one `WaitForNextTickAsync` in flight at a time ✅[^periodictimer]. `Parallel.ForEachAsync` runs async bodies and returns a task that completes when they finish ✅[^foreachasync].
**Evidence:** `List<int>.ForEach(async …)` over 3 items with a 100 ms delay returned with 0 finished, and all 3 finished 300 ms later; `Parallel.ForEach(async …)` also returned with 0 finished; `Parallel.ForEachAsync` returned with 3 of 3 ✅[^lab].
**Exceptions:** event handlers, the one place `async void` is intended (see the tasks doc).
**Check it:** search for `ForEach(async` and `Timer(async`.

### `CS-A6` `Progress<T>` handlers expect late, concurrent, unordered calls
**Seen in code as:** `new Progress<int>(p => _percent = p)` in a service, worker or console app, with code that reads `_percent` right after the operation.
**Prefer:** a handler that is thread-safe and ignores stale values (for example keep the maximum with `Interlocked`), or a `Channel<T>` read in order by one consumer.
**Why:** `Progress<T>` invokes its handler through the `SynchronizationContext` captured when it was created, or on the thread pool when there is none ✅[^progress]; a console app or a worker service has none, so every report becomes a separate pool work item.
**Evidence:** a console probe reported 1 to 2,000 in a loop: 0 reports had been handled when the loop ended, all 2,000 after 300 ms, on 8 different threads, with 381 neighbouring pairs out of order ✅[^lab]. Those counts vary with timing: three re-runs on the same machine (.NET 10.0.15) had handled 0 when the loop ended, with 389, 562 and 369 out-of-order pairs on 8 threads, and a run on Linux (.NET 11.0.0) had handled 625, with 127 out of order on 7 threads; in every run the remaining reports arrived late and out of order ✅[^rerun].
**Exceptions:** UI apps that create the `Progress<T>` on the UI thread, where reports are posted to that thread.
**Check it:** report 1 to 1,000 quickly and assert the handler saw 1,000 values in order; expect the assertion to fail without a context.

### `CS-A7` Synchronous implementations put failures in the task
**Seen in code as:** `public Task<int> GetAsync() => Task.FromResult(Compute());` where `Compute` can throw; or `async` added "for speed" or removed "for speed".
**Prefer:**
```csharp
public Task<int> GetAsync()
{
    try { return Task.FromResult(Compute()); }
    catch (Exception ex) { return Task.FromException<int>(ex); }
}
```
**Why:** under TAP, every error other than a usage error belongs in the returned task, even when the method completes synchronously ✅[^tap]. A method marked `async` does that automatically; a plain `Task`-returning method throws at the call unless it catches.
**Evidence:** both forms allocated 72 bytes per call for a result that is not cached (10,000 calls, after warm-up); an `async` method that threw returned a `Faulted` task, while a plain `Task`-returning method that threw raised the exception at the call ✅[^lab].
**Exceptions:** argument validation, which TAP allows to throw directly ✅[^tap].
**Check it:** call the method without awaiting and check whether a failure throws or returns a faulted task.

### `CS-A8` `await using` and `await foreach` get `ConfigureAwait(false)` in libraries
**Seen in code as:** `await using var stream = …;` or `await foreach (var row in rows)` in a library that already writes `ConfigureAwait(false)` on its plain `await`s.
**Prefer:**
```csharp
var stream = new MemoryStream();
await using (stream.ConfigureAwait(false))
{
    await stream.FlushAsync(ct).ConfigureAwait(false);
}
```
**Why:** the disposal of `await using` and each step of `await foreach` are awaits too; the reason for `ConfigureAwait(false)` in libraries is in `dotnet/async/synchronization-context-and-configureawait.md`. `CA2007` exists to flag awaits without it ✅[^ca2007].
**Evidence:** with `AnalysisMode=All`, CA2007 reported the `await using var s = new MemoryStream();` line as well as the plain `await`s; the `await using (s.ConfigureAwait(false))` form reported nothing ✅[^lab].
**Exceptions:** application code (ASP.NET Core, console, workers), where there is no context to avoid.
**Check it:** `CA2007`, off by default ✅[^ca2007]; enable it for library projects only.

### `CS-A9` The async analyzers are switched on
**Seen in code as:** a project with default analyzer settings and many `async` methods.
**Prefer** (in `.editorconfig`):
```ini
# forward the CancellationToken
dotnet_diagnostic.CA2016.severity = warning
# use ValueTask correctly
dotnet_diagnostic.CA2012.severity = warning
# call async methods in async methods
dotnet_diagnostic.CA1849.severity = warning
# pass a TaskScheduler
dotnet_diagnostic.CA2008.severity = warning
```
**Why:** in .NET 10, CA2016 and CA2012 are enabled only as suggestions (shown in the IDE (integrated development environment)), and CA1849, CA2008 and CA2007 are not enabled ✅[^ca2016] ✅[^ca2012] ✅[^ca1849] ✅[^ca2008] ✅[^ca2007]. Microsoft's severity table says suggestions also appear as build messages ✅[^ca-severity], but a plain `dotnet build` printed neither rule at any verbosity up to `-v:diag`. With `-p:ErrorLog=<file>` set, both appeared as `note` entries in that file, and as `info CA2016` and `info CA2012` lines in the `-v:detailed` and `-v:diag` output, though still not at the default verbosity ✅[^rerun]. How severities, `AnalysisMode` and `.editorconfig` interact is in `dotnet/tooling/analyzers-and-code-quality.md`.
**Evidence:** one class with a token not forwarded, a blocking `File.ReadAllText` in an `async` method, a `ValueTask` awaited twice, `StartNew` plus `ContinueWith` without a scheduler, an `await using` and an un-awaited `Task.Delay`: the default build reported only CS4014; `-p:AnalysisMode=All` added CA2016, CA1849, CA2012, CA2008 and CA2007 ✅[^lab].
**Exceptions:** CA2007 in application code (see `CS-A8`).
**Check it:** build with `--no-incremental` after changing severities, as the analyzers doc explains.

## Takeaways
- Write continuations with `await`; a `ContinueWith` runs after a fault too and takes its scheduler from the caller ✅[^continuewith]. [rule-candidate]
- Do not return an un-awaited task from inside a `using` or `try` whose resource or handler must last until the task completes. [rule-candidate]
- Dispose every registration and linked token source tied to a token that outlives the operation. [rule-candidate]
- Never pass an async lambda to a parameter whose delegate type returns `void`; use `foreach`, `Task.WhenAll`, `Parallel.ForEachAsync`, or a `PeriodicTimer` loop for timers. [rule-candidate]
- Put failures of synchronous `Task`-returning implementations in the task; the allocation is the same either way ✅[^lab].
- Turn on CA2016, CA2012, CA1849 and CA2008; a default .NET 10 build reports none of them ✅[^lab].

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `dotnet/lab-setup.md` — the .NET SDK 10.0.401 lab (runtime 10.0.12, C# 14, macOS 26.1 arm64, Apple M2, 8 cores) where every behaviour marked with this note ran on 2026-12-01: probes `behaviours.cs`, `leak.cs` and `lazymode.cs` in Release builds, and a `dotnet new classlib` project built with default settings and with `-p:AnalysisMode=All`; outputs are quoted in each note. [^lab]
- `dotnet/lab-setup.md` — review re-run on 2026-12-02 of the same `behaviours.cs`, `leak.cs`, `lazymode.cs` and analyzer class library: `dotnet run -c Release <probe>.cs` and `dotnet build --no-incremental` (default, `-p:AnalysisMode=All`, `-v:diag`, and `-p:ErrorLog=default.sarif`), on .NET SDK 10.0.404 (runtime 10.0.15, macOS 26.1 arm64, Apple M2, outbound network blocked) and in the `mcr.microsoft.com/dotnet/sdk:11.0` container (SDK 11.0.100, runtime 11.0.0, linux-arm64, `--network none`). Every `CS-A1`, `CS-A2`, `CS-A4`, `CS-A5` and `CS-A7` result reproduced on both, including 72 bytes per call. `leak.cs`: 15.3 MB and 27.5 MB on .NET 10.0.15, 7.6 MB and 13.7 MB on .NET 11.0.0, 0.0 MB disposed on both. `Progress<T>`: handled at the loop's end 0, 0 and 0 on macOS (out-of-order pairs 389, 562, 369; 8 threads), 625 on Linux (127; 7 threads). Analyzers on SDK 10.0.404: the default build printed only CS4014; the SARIF log also held CA2016 and CA2012 at level `note`; no `info CA` line appeared at `-v:diag` without `ErrorLog`; `AnalysisMode=All` added CA2016, CA1849, CA2012, CA2008 and CA2007. A second check the same day on SDK 10.0.404, with a class library holding one token not forwarded and one `ValueTask` awaited twice, built with `--no-incremental` and default analyzer settings: without `ErrorLog`, 0 `info CA2016`/`info CA2012` lines at `-v:normal`, `-v:detailed` and `-v:diag`; with `-p:ErrorLog=<file>`, 0 at `-v:normal` and both lines at `-v:detailed` and `-v:diag`, and both at level `note` in the log file each time. [^rerun]
- [Task.ContinueWith Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.task.continuewith) — Microsoft, living. Rank 1. Backs: a continuation is scheduled after success, fault or cancellation. [^continuewith]
- [TaskContinuationOptions Enum](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.taskcontinuationoptions) — Microsoft, living. Rank 1. Backs: `OnlyOnRanToCompletion`. [^tco]
- [CA2008: Do not create tasks without passing a TaskScheduler](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2008) — Microsoft, living. Rank 1. Backs: `TaskScheduler.Current` depends on the caller; off by default in .NET 10. [^ca2008]
- [Task-based asynchronous pattern (TAP)](https://learn.microsoft.com/en-us/dotnet/standard/asynchronous-programming-patterns/task-based-asynchronous-pattern-tap) — Microsoft, living. Rank 1. Backs: only usage errors thrown directly; all other errors stored in the returned task, even when the method completes synchronously. [^tap]
- [CancellationTokenRegistration Struct](https://learn.microsoft.com/en-us/dotnet/api/system.threading.cancellationtokenregistration) — Microsoft, living. Rank 1. Backs: disposing unregisters the callback. [^ctr]
- [CancellationTokenSource Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.cancellationtokensource) — Microsoft, living. Rank 1. Backs: call `Dispose` before releasing the last reference. [^cts]
- [Lazy initialization](https://learn.microsoft.com/en-us/dotnet/framework/performance/lazy-initialization) — Microsoft, living. Rank 1. Backs: exception caching applies to the `ExecutionAndPublication` and `None` modes, not to `PublicationOnly`. [^lazy-init]
- [PeriodicTimer Class](https://learn.microsoft.com/en-us/dotnet/api/system.threading.periodictimer) — Microsoft, living. Rank 1. Backs: waiting asynchronously for ticks; one `WaitForNextTickAsync` in flight at a time. [^periodictimer]
- [Async return types (C#)](https://learn.microsoft.com/en-us/dotnet/csharp/asynchronous-programming/async-return-types) — Microsoft, living. Rank 1. Backs: an `async void` method cannot be awaited; its caller is independent of its exceptions. [^async-void]
- [Parallel.ForEachAsync Method](https://learn.microsoft.com/en-us/dotnet/api/system.threading.tasks.parallel.foreachasync) — Microsoft, living. Rank 1. Backs: async bodies and a returned task. [^foreachasync]
- [Progress&lt;T&gt; Class](https://learn.microsoft.com/en-us/dotnet/api/system.progress-1) — Microsoft, living. Rank 1. Backs: handlers run through the captured `SynchronizationContext`, or on the thread pool when there is none. [^progress]
- [CA2007: Do not directly await a Task](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2007) — Microsoft, living. Rank 1. Backs: the rule; off by default in .NET 10. [^ca2007]
- [Configure code analysis rules: Severity level](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/configuration-options#severity-level) — Microsoft, living. Rank 1. Backs: Lookup notes `CS-A9` (suggestion violations "appear as build messages"). [^ca-severity]
- [CA2016: Forward the CancellationToken parameter to methods that take one](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2016) — Microsoft, living. Rank 1. Backs: enabled as a suggestion in .NET 10. [^ca2016]
- [CA2012: Use ValueTasks correctly](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca2012) — Microsoft, living. Rank 1. Backs: enabled as a suggestion in .NET 10. [^ca2012]
- [CA1849: Call async methods when in an async method](https://learn.microsoft.com/en-us/dotnet/fundamentals/code-analysis/quality-rules/ca1849) — Microsoft, living. Rank 1. Backs: not enabled by default in .NET 10. [^ca1849]

## Related
- `dotnet/async/tasks-and-async-await.md` — the task model these practices build on.
- `dotnet/async/synchronization-context-and-configureawait.md` — contexts, `ConfigureAwait` and deadlocks.
- `dotnet/async/cancellation-valuetask-and-async-streams.md` — tokens, timeouts and `ValueTask`.
- `dotnet/best-practices/threads-and-synchronization.md` — async gates, rate limiters and shared state.
- `dotnet/tooling/analyzers-and-code-quality.md` — how to change analyzer severities.
