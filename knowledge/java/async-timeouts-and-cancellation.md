---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Java SE 21 java.util.concurrent", "Lab: Eclipse Temurin 21.0.13+9, Linux arm64", "JDK 22 ForkJoinPool.submit change noted separately"]
last-updated: 2026-12-01
last-verified: 2026-12-01
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-01 }
tags: [completablefuture, executor, timeout, cancellation, interruption, shutdown]
---

# Async Java: a timeout stops the waiting, not the work

## Summary
**TL;DR:** `orTimeout` and `Future.get(timeout)` only end waiting (`orTimeout` also fails the future for every waiter). Neither interrupts the worker, so the task keeps running until it ends or something it checks tells it to stop: an interrupt (from `cancel(true)` on a future that interrupts, or from `shutdownNow()`), or a cancellation flag of its own. `CompletableFuture.cancel(true)` never interrupts the running task, and on JDK 21 neither does `cancel(true)` on a `ForkJoinPool.submit` task; `cancel(true)` on a `FutureTask`, which `ThreadPoolExecutor.submit` returns, does. When a JDK blocking method such as `sleep` throws `InterruptedException`, it has already cleared the thread's interrupt flag. ✅[^cf][^future][^fjt][^thread][^lab][^review]

**Use this when:** adding a timeout to a downstream call, cancelling work after the client disconnects, shutting down an executor, or catching `InterruptedException`.

**Depth:** three actors (caller, future, worker), an asserted timeline for `orTimeout`, the two kinds of `cancel(true)`, interrupt-flag rules, `ExecutorService.close()` on Java 19+, and what a timed-out write means for data.

## 1. Who does what

A future is like a restaurant ticket: the customer (caller) can stop waiting and leave, but the cook (worker thread) keeps cooking unless someone walks into the kitchen and the cook checks for that. Three actors:

1. The **caller** submits work and waits on a future with `join`, `get` or a timeout.
2. The **future** holds the outcome. Whoever completes it first (the worker with a value, a timer with `TimeoutException`, or a `cancel` call) wins; later completions are ignored. ✅[^cf]
3. The **worker** thread runs the task. It stops early only if something signals it **and** the task checks that signal: an interrupt (`cancel(true)` on a future that interrupts, `shutdownNow()`, `Thread.interrupt()`) seen through `isInterrupted()` or a blocking call that responds to it, or a cancellation flag the task polls (§3). `get(timeout)` and `orTimeout` interrupt nothing: in a review run, a task that checked `isInterrupted()` was still running 200 ms after its `get(50 ms)` had timed out. ✅[^thread][^future][^exec][^review] `invokeAll(tasks, timeout)` is different: the tasks still unfinished at the timeout are cancelled, and on JDK 21 that is `cancel(true)`. ✅[^exec][^review]

## 2. Asserted order: `orTimeout` on a task that keeps running

One-thread pool; the task signals "started", then waits on a latch for up to 5 s. The lab asserts the order of these events, not their times: 50 ms is the configured timeout, and one review run measured `join()` failing after 52 ms. ✅[^lab][^review]

| Time | Caller | Future | Worker |
|---|---|---|---|
| 0 ms | `supplyAsync(task, pool).orTimeout(50 ms)` | pending | starts, waits on latch |
| ~50 ms | `join()` throws `CompletionException` whose cause is `TimeoutException` | completed exceptionally by the timer | **still waiting**, `finished == false` |
| after release | releases the latch | unchanged (already completed) | sets `finished = true`, returns normally |
| end of `try` | `ExecutorService.close()` returns | | pool terminated after the task ended |

Assertions on Java 21: at timeout, `finished` was false; after `close()`, `finished` was true and the worker was never interrupted. `orTimeout` completes the future exceptionally; it does not stop the computation that would have completed it. ✅[^cf][^lab]

`ExecutorService.close()` (added in Java 19) starts an orderly shutdown and **waits** until submitted tasks finish, so a `try (var pool = …)` block can block on a stuck task. If that is unacceptable, use `shutdown()` with `awaitTermination(timeout)` and then `shutdownNow()`, which only *attempts* to stop running tasks. ✅[^exec][^lab]

## 3. Two `cancel(true)` calls, two different results

| Future type | `cancel(true)` on a running task | Run on Java 21 |
|---|---|---|
| `CompletableFuture` from `runAsync` | Marks the future cancelled; the API says the `mayInterruptIfRunning` argument has no effect because interrupts are not used to control processing | Worker **not** interrupted; it ran until its latch was released |
| `FutureTask` from `ThreadPoolExecutor.submit` (here `Executors.newFixedThreadPool`) | Marks it cancelled and interrupts the running thread | Worker's `await` threw `InterruptedException` |

✅[^cf][^future][^lab]

The result depends on the future's class: the `Future` interface interrupts the running thread only "when known by the implementation". In a review run on the same JDK, the futures from `newVirtualThreadPerTaskExecutor().submit` and `ScheduledThreadPoolExecutor.submit` (both `FutureTask` subclasses) interrupted the worker. `ForkJoinPool.submit`, including on the common pool, returns a `ForkJoinTask`, whose `mayInterruptIfRunning` has no effect by default; its worker was not interrupted. ✅[^future][^fjt][^review] This is JDK 21 behaviour. In the OpenJDK source, `submit(Callable)` wraps the task in `ForkJoinTask.AdaptedCallable` at tag `jdk-21+35`; at `jdk-22+36` and `jdk-25+36`, a call from a thread outside the pool gets `AdaptedInterruptibleCallable` instead, and in the `jdk-22+36` source its `cancel(true)` interrupts the running worker. ✅[^fjp21][^fjp22][^fjp25][^fjt22]

Practical consequence: when the caller must stop the work itself (stop a long loop, release a connection), pass a cancellation signal the task checks, or run it as an interruptible `Future` and make the task respond. Give downstream calls their own timeouts (HTTP client, JDBC query timeout, lock wait) instead of relying on the future.

## 4. Interrupts: the flag is cleared when the exception is thrown

Run: the thread interrupts itself, then calls `Thread.sleep(1)`. `sleep` throws `InterruptedException`, and inside the `catch` `isInterrupted()` is **false**: the throw cleared the flag. Calling `Thread.currentThread().interrupt()` sets it again; `Thread.interrupted()` returns true and clears it. ✅[^thread][^lab]

| Code in `catch (InterruptedException e)` | Effect |
|---|---|
| Empty, or log only | The request to stop is lost; code higher up keeps running as if nothing happened |
| `Thread.currentThread().interrupt(); return/throw` | Restores the flag so code higher up the same call stack can see it; a `ThreadPoolExecutor` worker clears it before running its next task ✅[^review] |
| Rethrow, or wrap with the original as cause | The caller decides; the cause stays attached |

## 5. A timed-out write is an unknown outcome

If the timeout fires while the worker is sending an `UPDATE` or an HTTP payment call, the caller knows only that it stopped waiting. ✅[^future] The write may never have started, may still be running, or may have committed. Design for this: an idempotency key the server records with the effect, and a reconciliation read before retrying. See [JDBC transactions](jdbc-transactions-and-paging.md) for the database side.

## References
- [CompletableFuture](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html) — Oracle, Java SE 21. Backs: one completion wins, `orTimeout`, `cancel` does not interrupt. [^cf]
- [Future](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Future.html) — Oracle, Java SE 21. Backs: `get` with timeout, `cancel(mayInterruptIfRunning)`. [^future]
- [ExecutorService](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ExecutorService.html) — Oracle, Java SE 21. Backs: `close()` since 19, `shutdown`, `shutdownNow`. [^exec]
- [Thread](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Thread.html) — Oracle, Java SE 21. Backs: `sleep` clears the interrupt status, `interrupted()`. [^thread]
- [ForkJoinTask](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinTask.html) — Oracle, Java SE 21. Backs: `cancel`'s `mayInterruptIfRunning` has no effect in the default implementation. [^fjt]
- [ForkJoinPool.java at jdk-21+35](https://raw.githubusercontent.com/openjdk/jdk/jdk-21%2B35/src/java.base/share/classes/java/util/concurrent/ForkJoinPool.java) — OpenJDK, JDK 21 GA source, 2023. Backs: `submit(Callable)` wraps the task in `ForkJoinTask.AdaptedCallable`. [^fjp21]
- [ForkJoinPool.java at jdk-22+36](https://raw.githubusercontent.com/openjdk/jdk/jdk-22%2B36/src/java.base/share/classes/java/util/concurrent/ForkJoinPool.java) — OpenJDK, JDK 22 GA source, 2024. Backs: `submit(Callable)` from a thread that is not a `ForkJoinWorkerThread` wraps the task in `AdaptedInterruptibleCallable`. [^fjp22]
- [ForkJoinPool.java at jdk-25+36](https://raw.githubusercontent.com/openjdk/jdk/jdk-25%2B36/src/java.base/share/classes/java/util/concurrent/ForkJoinPool.java) — OpenJDK, JDK 25 GA source, 2025. Backs: the same `AdaptedInterruptibleCallable` choice in `submit(Callable)`. [^fjp25]
- [ForkJoinTask.java at jdk-22+36](https://raw.githubusercontent.com/openjdk/jdk/jdk-22%2B36/src/java.base/share/classes/java/util/concurrent/ForkJoinTask.java) — OpenJDK, JDK 22 GA source, 2024. Backs: `InterruptibleTask.cancel(true)` interrupts the thread running the task. [^fjt22]
- [AsyncLab.java](../../research/java/service-practices/AsyncLab.java) — timeout timeline (order only, no times), both `cancel(true)` cases, interrupt flag. [^lab]
- Review re-run, 2026-12-01 (scripts not saved in the repo) — `eclipse-temurin:21-jdk` 21.0.13+9, `--network none`. (1) A pool task loops while `!Thread.currentThread().isInterrupted()` for up to 400 ms; `get(50 ms)` throws `TimeoutException`, and 200 ms after start the task is still running (`isDone() == false`). (2) `cancel(true)` 50 ms into a task blocked in `Thread.sleep(3000)`: worker interrupted for `ThreadPoolExecutor` (`FutureTask`), `newVirtualThreadPerTaskExecutor` (`ThreadPerTaskExecutor$ThreadBoundFuture`) and `ScheduledThreadPoolExecutor` (`ScheduledFutureTask`), all `FutureTask` subclasses per `javap`; not interrupted for `new ForkJoinPool(1)` and `ForkJoinPool.commonPool()` (`ForkJoinTask$AdaptedCallable`) or `ForkJoinPool.submit(Runnable)`. (3) `orTimeout(50 ms)` on a latch-blocked task: `join()` failed after 52 ms in one run. (4) One-thread pool: a task restores its interrupt flag; the next task on the same worker sees `isInterrupted() == false`, and the pool is not shut down. (5) `javap -c -p java.util.concurrent.AbstractExecutorService`: `cancelAll(ArrayList, int)`, which the timed `invokeAll` calls for unfinished tasks (also in the `jdk-21+35` source), pushes `true` (`iconst_1`) and calls `Future.cancel`. Backs: `get(timeout)` and `orTimeout` interrupt nothing, `cancel(true)` per executor, the measured timeout, flag handling in a pool, `invokeAll` cancelling with `cancel(true)`. [^review]

## Related
- [Synchronization and virtual threads](synchronization-and-virtual-threads.md)
- [Decision map](decision-map.md)
