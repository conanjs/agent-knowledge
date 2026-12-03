---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024 on Linux aarch64 (lab of 2026-12-01)", "Linux x86-64, 8 CPUs of an Intel Core i7-10750H (RB-A4 quiet pass of 2026-12-02)", "Windows 11 x64 native, the same laptop (RB-A4 quiet pass of 2026-12-03)", "tokio 1.54.1, tokio-util 0.7.20, futures 0.3.34, tracing 0.1.44"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [rust, best-practices, async, tokio, semaphore, buffer_unordered, joinset, notify, condvar, graceful-shutdown, cancellation-token, task-tracker, ctrl-c, actor, mutex, rwlock, interval, missed-tick-behavior, block_in_place, tracing, instrument, backpressure]
derived-from: [rust/best-practices/synchronization-patterns-deep-dive.md]
ranked-sources: true
---

# Rust best practices: async tasks and coordination

## Summary
**TL;DR:** Nine practices for coordinating Tokio tasks: limiting concurrency, waking tasks, shutting down, sharing state, timers and tracing. A semaphore, `buffer_unordered` or a capped `JoinSet` each held 100 requests to 10 in flight ✅[^lab]. Tokio's `Notify` kept a wake-up sent before anyone waited, where a `Condvar` lost it ✅[^lab]. `CancellationToken` plus `TaskTracker` stopped three workers within 159 ms of `SIGINT`, of which 150 ms was their own simulated clean-up ✅[^lab]. For plain in-memory state a std `Mutex` was fastest (median 4.1 ms), ahead of tokio's `Mutex` (14.9 ms) and an actor task (22.4 ms), in all nine rounds ✅[^lab]; on an x86-64 machine it was again fastest in all nine, while tokio's `Mutex` and the actor were noise against each other ✅[^x64]. Two defaults surprise: `interval` bursts to catch up after a stall, and spawned tasks do not inherit the tracing span ✅[^lab].
**Use this when:** you write async services with Tokio that call other services, run background workers, shut down on a signal, share state between tasks, use periodic timers, or trace requests.
**Not this doc:** runtimes, `spawn`, `JoinSet`, `select!` and cancel safety, `spawn_blocking`, channel kinds → `rust/async/tokio-runtime-tasks-and-cancellation.md`; futures and `Pin` → `rust/async/`; blocking inside async runtimes across languages → `concurrency/blocking-in-async-runtimes.md`; the same shapes with OS threads → [threads-and-locks.md](threads-and-locks.md); the lab → [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.3 and §4.4.

## Scope
Nine practices, `RB-A1` to `RB-A9`, run with tokio 1.54.1 on Rust 1.100.0 ✅[^lab]. `RB-A4` rests on nine timing rounds, with each order holding in all nine; in lightly loaded re-runs std's `Mutex` stayed fastest in every round, while the order of the actor and tokio's `Mutex` was noise (the actor slower in 2 of 3 rounds of one re-run and 0 of 3 of another); a quiet pass of the nine rounds on an x86-64 machine (8 CPUs, nothing else running) gave the same picture ✅[^x64]; a native Windows quiet pass on the same laptop put the actor behind tokio's `Mutex` in 9 of 9 rounds again, as in the lab ✅[^win]. `RB-A2`, `RB-A6`, `RB-A7` and `RB-A8` rest on outputs that do not depend on load; `RB-A1` on in-flight counts (its times follow from the 50 ms requests); `RB-A3` and `RB-A5` on one run each (`RB-A3` re-run once), whose order comes from sleeps of 50 ms and more ✅[^lab].

How to read **Applies**: `always` (default), `service` (long-running programs), `hot path` (code that runs per request or per message).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Permit | A token that allows one more operation to run | A numbered ticket at a deli counter |
| Actor | A task that alone owns some state; others send it messages | A clerk who alone keeps the ledger and answers requests |
| Span | A named, timed scope in a trace, such as one request | A folder that collects every note about one case |
| `SIGINT` | The signal a terminal sends when the user presses Ctrl-C | A tap on the shoulder: "please stop" |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-A1` | `tokio::spawn` or `join_all` over every item of a list that calls a remote service | Cap concurrency: `Semaphore` with `acquire_owned`, `buffer_unordered(n)`, or a `JoinSet` refilled up to `n` | service | 100 requests of 50 ms: 100 in flight without a cap, 10 with each method ✅[^lab]; the semaphore is fair ✅[^semaphore] |
| `RB-A2` | A `Condvar` or flag polled to wake a task, where the signal may come first | `tokio::sync::Notify::notify_one` | always | `Notify` kept one permit and the waiter woke at once; `Condvar` timed out ✅[^lab] ✅[^notify] |
| `RB-A3` | Tasks that are aborted or simply left running when the process exits | `ctrl_c` → `CancellationToken::cancel` → `TaskTracker::wait` with a timeout | service | Three workers cleaned up and exited 61 to 159 ms after `SIGINT`, 5 to 11 ms more than their own clean-up (2 to 9 ms in a re-run), timer and scheduling delay ✅[^lab] ✅[^tokio-shutdown] |
| `RB-A4` | Shared in-memory state behind `tokio::sync::Mutex` or an actor by default | std `Mutex`, guard dropped before any `.await`; tokio `Mutex` only across `.await`; an actor for a resource with its own I/O | hot path | Medians: std 4.1, tokio 14.9, actor 22.4 ms for 100,000 updates, the same order in 9 of 9 lab rounds; under light load the order of the actor and tokio's `Mutex` was noise (the actor slower in 2 of 3 rounds of one re-run, 0 of 3 of another) ✅[^lab]; x86-64 quiet pass: std 14.0, tokio 47.1, actor 45.3 ms, std fastest in 9 of 9, the actor slower than tokio's `Mutex` in 3 of 9 ✅[^x64]; Windows native: std 13.4, tokio 30.3, actor 74.4 ms, each order 9 of 9 ✅[^win]; tokio recommends the std mutex where it works ✅[^tokio-mutex] |
| `RB-A5` | A read lock taken inside a task that may already hold a read lock, or readers expected to overtake a waiting writer | Assume writers block new readers; never hold a read guard while acquiring another | always | Reader B waited behind queued writer W ✅[^lab]; tokio's `RwLock` is write-preferring ✅[^tokio-rwlock] |
| `RB-A6` | `tokio::time::interval` in a loop whose body can run long | Set `MissedTickBehavior::Delay` or `Skip` unless catching up is wanted | always | After a 350 ms stall, `Burst` fired 3 ticks at 350 ms ✅[^lab] ✅[^missed-tick] |
| `RB-A7` | `block_in_place` for blocking calls | `spawn_blocking`; `block_in_place` only on a multi-thread runtime | always | `current_thread`: panic ✅[^lab] ✅[^block-in-place] |
| `RB-A8` | `span.enter()` in async code, or `tokio::spawn` expecting the current span | `.instrument(span)` on the future; pass `Span::current()` to spawned tasks | service | A spawned task logged with no span until instrumented ✅[^lab] ✅[^tracing-span] |
| `RB-A9` | `mpsc::unbounded_channel()` between tasks | `mpsc::channel(n)` | always | Unbounded channels are bounded only by memory, and running out aborts the process ✅[^unbounded]; the std version of the same effect: `RB-C1` ✅[^lab] |

## Lookup notes
### `RB-A1` Limit how many requests are in flight
**Prefer:**
```rust
let limit = Arc::new(Semaphore::new(10));
for item in items {
    let permit = limit.clone().acquire_owned().await?; // waits when 10 are running
    set.spawn(async move { let r = call(item).await; drop(permit); r });
}
// or, without spawning: stream::iter(items).map(call).buffer_unordered(10)
```
**Why:** Tokio's semaphore hands out permits in request order, and `acquire_owned` lets a permit move into a spawned task ✅[^semaphore]; `buffer_unordered(n)` buffers at most `n` futures ✅[^buffer-unordered]. **Evidence:** 100 requests of 50 ms: no cap, 100 in flight and 54 ms; `Semaphore(10)` 570 ms, `buffer_unordered(10)` 557 ms, a `JoinSet` refilled to 10 537 ms, each with exactly 10 in flight ✅[^lab]. The total time grew about tenfold (100 requests ÷ 10 at a time × 50 ms ≈ 500 ms): that is the point, the remote service sees 10 calls at once, not 100. **Exceptions:** work that is purely local and short.

### `RB-A2` Signals that may arrive before the wait
**Why:** `Notify::notify_one` with no waiting task stores a permit, and the next `notified().await` completes at once; at most one permit is stored; `notify_waiters` stores none ✅[^notify]. A `Condvar` notification reaches only threads already waiting; a stored flag plus `wait_while` is its equivalent ✅[^lab]. **Evidence:** `Condvar::notify_one` then `wait_timeout(300 ms)`: timed out; with a flag and `wait_timeout_while`: woke at once; `Notify`: woke at once; two `notify_one`, two waits: the second timed out; `notify_waiters` first: timed out ✅[^lab]. **Exceptions:** "the latest value" (configuration, state) fits a `watch` channel better: `rust/async/tokio-runtime-tasks-and-cancellation.md`.

### `RB-A3` Shut down in three steps
**Prefer:**
```rust
let token = CancellationToken::new();
let tracker = TaskTracker::new();
for _ in 0..workers { let t = token.child_token(); tracker.spawn(async move {
    loop { tokio::select! { _ = t.cancelled() => break, job = next_job() => run(job).await } }
    flush_and_close().await;
}); }
tracker.close();
tokio::signal::ctrl_c().await?;
token.cancel();
let _ = tokio::time::timeout(Duration::from_secs(10), tracker.wait()).await;
```
**Why:** Tokio's guide splits graceful shutdown into deciding when, telling every part, and waiting for every part ✅[^tokio-shutdown]. `cancel` wakes all waiters of the token and its children ✅[^cancel]; `TaskTracker::wait` completes once the tracker is closed and empty, and unlike a `JoinSet` it does not keep finished tasks' results ✅[^tracker]. The first `ctrl_c()` replaces the default `SIGINT` action for the rest of the process ✅[^ctrl-c]. **Evidence:** one run: `SIGINT` at 1,003 ms; workers finished their 50, 100 and 150 ms clean-ups at 1,064, 1,108 and 1,162 ms, so each stopped 11, 5 and 9 ms later than its clean-up alone explains; that excess is timer and scheduling delay that differs per worker, not a cost of the token or the tracker: all three were woken by the same `cancel()`, and `wait()` returned at 1,162 ms, in the same millisecond as the last worker; exit code 0; a re-run gave 3, 9 and 2 ms ✅[^lab]. **Exceptions:** after the first `ctrl_c()`, a second Ctrl-C no longer kills the process ✅[^ctrl-c]; handle it if users expect that.

### `RB-A4` Choose the cheapest owner of shared state
**Why:** Tokio's docs say the std `Mutex` is fine and often preferred in async code, and the async mutex is for guards held across `.await` ✅[^tokio-mutex]. The actor pattern, a task that owns a resource and answers `mpsc` messages through `oneshot` replies, is the tutorial's answer for a client that needs its own async I/O ✅[^tokio-channels]. **Evidence:** 100 tasks × 1,000 increments over 10 keys, nine rounds: std `Mutex` 1.1 to 14.4 ms (median 4.1), tokio `Mutex` 11.2 to 28.2 (14.9), actor 12.6 to 134.2 (22.4) ✅[^lab]; in lightly loaded re-runs std's `Mutex` was fastest in every round, while the actor was slower than tokio's `Mutex` in 2 of 3 rounds of one re-run and 0 of 3 of another, so under light load their order is noise ✅[^lab]. A quiet pass on an x86-64 machine (8 CPUs of an Intel Core i7-10750H, nine rounds): std `Mutex` 12.1 to 16.1 ms (median 14.0), tokio `Mutex` 41.9 to 52.3 (47.1), actor 44.3 to 46.7 (45.3); std's `Mutex` fastest in 9 of 9 rounds, the actor slower than tokio's `Mutex` in 3 of 9 (noise) ✅[^x64]. The same nine rounds natively on Windows, on the same laptop: std `Mutex` 12.7 to 14.4 ms (median 13.4), tokio `Mutex` 28.3 to 31.2 (30.3), actor 70.4 to 77.0 (74.4); std fastest and the actor slowest in 9 of 9 rounds ✅[^win]. **Exceptions:** keep the guard of a std mutex out of any `.await`: the `Send` errors and fixes are in `rust/async/tokio-runtime-tasks-and-cancellation.md`.

### `RB-A5` Writers go first
**Why:** Tokio's `RwLock` is fair and write-preferring, with a first-in first-out queue, so readers cannot starve writers ✅[^tokio-rwlock]. std's `RwLock` promises no policy ✅[^rwlock]. **Evidence:** reader A held the lock for 300 ms, writer W queued at 50 ms, reader B asked at 100 ms: tokio served A, then W at 308 ms, then B at 415 ms, and B's `try_read` failed while W waited; std on Linux showed the same order in this run (W at 307, B at 408 ms) ✅[^lab]. Tokio's docs warn that a task holding a read lock, followed by another task's write attempt, then a second read attempt by the first task, may deadlock ✅[^tokio-rwlock]; the std form of the same trap is in `rust/concurrency/threads-channels-and-locks.md`.

### `RB-A6` Decide what an interval does after a stall
**Prefer:** `let mut iv = interval(period); iv.set_missed_tick_behavior(MissedTickBehavior::Delay);`
**Why:** the default, `Burst`, ticks as fast as possible until it has caught up; `Delay` counts the period from the late tick; `Skip` drops missed ticks and stays on the original grid ✅[^missed-tick]. **Evidence:** 100 ms period, 350 ms stall, paused clock: `Burst` 350, 350, 350, 400, 500 ms; `Delay` 350, 450, 550, 650, 750; `Skip` 350, 400, 500, 600, 700 ✅[^lab]. **Exceptions:** counting or sampling loops that must produce one result per period keep `Burst`.

### `RB-A7` `spawn_blocking` over `block_in_place`
**Why:** `block_in_place` panics on a `current_thread` runtime, and even on a multi-thread runtime it suspends other code in the same task; the docs recommend `spawn_blocking` ✅[^block-in-place]. **Evidence:** multi-thread: returned 7; `current_thread`: "can call blocking only when running on the multi-threaded runtime" ✅[^lab]. `#[tokio::test]` uses `current_thread` by default, so the panic appears first in tests ✅[^tokio-pause].

### `RB-A8` Spans follow futures only when attached
**Prefer:** `tokio::spawn(work().instrument(tracing::info_span!("db_query", table = "orders")));`
**Why:** a guard from `Span::enter` held across `.await` produces wrong traces; `.instrument(span)` enters the span on every poll and leaves it when the future yields ✅[^tracing-span]. **Evidence:** inside a handler span `request{id=7}`, a task spawned without `.instrument` logged with no span; `.instrument(Span::current())` logged under `request{id=7}`; a child span under `request{id=7}:db_query{table="orders"}` ✅[^lab].

### `RB-A9` Bound every channel between tasks
**Why:** `mpsc::channel(n)` is the bounded channel with backpressure ✅[^tokio-channel]; with `unbounded_channel` only available memory bounds the queue, and running out aborts the process ✅[^unbounded]. The lab measured the same effect with std channels: 195,010 queued messages against 66 ✅[^lab].

## Takeaways
- Put a cap on concurrent calls to any external service ✅[^lab]. [rule-candidate]
- Shut services down with a cancellation token, a task tracker and a timeout ✅[^lab]. [rule-candidate]
- Use std's `Mutex` for in-memory state in async code; keep its guard away from `.await` ✅[^tokio-mutex]. [rule-candidate]
- Set `MissedTickBehavior` on every `interval` whose body can be slow ✅[^missed-tick]. [rule-candidate]
- Attach spans with `.instrument`, never `enter()` across `.await` ✅[^tracing-span]. [rule-candidate]

## Verification status
- Verified: 67 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: programs `y01`, `y15` to `y22` in [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.1, §4.3 and §4.4, run on 2026-12-01 in `rustlab-bp:1` (Rust 1.100.0, tokio 1.54.1, Linux 7.2.12 aarch64, 8 CPUs); code and raw output there, with the re-runs of 2026-12-02 recorded in its references. [^lab]
- x86-64 quiet pass: on 2026-12-02 on Windows 11 Pro (Intel Core i7-10750H) in `rustlab-bp:1` rebuilt for linux/amd64 under Docker Desktop 29.9.2, `y18_actor` in the three timing passes of the lab's scripts (tokio 1.54.1, the same crate versions), with `--cpuset-cpus=0-7` (8 CPUs) and `--network none`, each script started below a VM load average of 3.0 and a Windows CPU use of 15%; raw output and win counts in [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.2 and §4.3. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Windows 11 x64 native quiet pass (Smart App Control off): on 2026-12-03 (UTC+7), 00:24 to 00:28, on the same laptop, `y18_actor` built for `x86_64-pc-windows-msvc` with rustc 1.100.0 and the same crate versions, in the three timing passes run as Windows processes (no CPU limit), each script started below a Windows CPU use of 15%, nothing else running; raw output and win counts in [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.2 and §4.3. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [tokio::sync::Semaphore](https://docs.rs/tokio/1.54.1/tokio/sync/struct.Semaphore.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A1`, Lookup notes. [^semaphore]
- [StreamExt::buffer_unordered](https://docs.rs/futures/0.3.34/futures/stream/trait.StreamExt.html#method.buffer_unordered) — futures 0.3.34 docs, 2026. Rank 1. Backs: Lookup notes `RB-A1`. [^buffer-unordered]
- [tokio::sync::Notify](https://docs.rs/tokio/1.54.1/tokio/sync/struct.Notify.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A2`, Lookup notes. [^notify]
- [CancellationToken](https://docs.rs/tokio-util/0.7.20/tokio_util/sync/struct.CancellationToken.html) — tokio-util 0.7.20 docs, 2026. Rank 1. Backs: Lookup notes `RB-A3`. [^cancel]
- [TaskTracker](https://docs.rs/tokio-util/0.7.20/tokio_util/task/task_tracker/struct.TaskTracker.html) — tokio-util 0.7.20 docs, 2026. Rank 1. Backs: Lookup notes `RB-A3`. [^tracker]
- [tokio::signal::ctrl_c](https://docs.rs/tokio/1.54.1/tokio/signal/fn.ctrl_c.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Lookup notes `RB-A3`. [^ctrl-c]
- [tokio::sync::Mutex](https://docs.rs/tokio/1.54.1/tokio/sync/struct.Mutex.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A4`, Lookup notes, Takeaways. [^tokio-mutex]
- [tokio::sync::RwLock](https://docs.rs/tokio/1.54.1/tokio/sync/struct.RwLock.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A5`, Lookup notes. [^tokio-rwlock]
- [RwLock](https://doc.rust-lang.org/std/sync/struct.RwLock.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-A5`. [^rwlock]
- [MissedTickBehavior](https://docs.rs/tokio/1.54.1/tokio/time/enum.MissedTickBehavior.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A6`, Lookup notes, Takeaways. [^missed-tick]
- [block_in_place](https://docs.rs/tokio/1.54.1/tokio/task/fn.block_in_place.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A7`, Lookup notes. [^block-in-place]
- [tokio::time::pause](https://docs.rs/tokio/1.54.1/tokio/time/fn.pause.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Lookup notes `RB-A7`, `#[tokio::test]` uses `current_thread`. [^tokio-pause]
- [Span: in asynchronous code](https://docs.rs/tracing/0.1.44/tracing/struct.Span.html#in-asynchronous-code) — tracing 0.1.44 docs, 2025. Rank 1. Backs: Catalog `RB-A8`, Lookup notes, Takeaways. [^tracing-span]
- [tokio::sync::mpsc::channel](https://docs.rs/tokio/1.54.1/tokio/sync/mpsc/fn.channel.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Lookup notes `RB-A9`. [^tokio-channel]
- [tokio::sync::mpsc::unbounded_channel](https://docs.rs/tokio/1.54.1/tokio/sync/mpsc/fn.unbounded_channel.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: Catalog `RB-A9`, Lookup notes. [^unbounded]
- [Channels](https://tokio.rs/tokio/tutorial/channels) — Tokio project, living. Rank 1. Backs: Lookup notes `RB-A4`, the actor pattern. [^tokio-channels]
- [Graceful shutdown](https://tokio.rs/tokio/topics/shutdown) — Tokio project, living. Rank 1. Backs: Catalog `RB-A3`, Lookup notes. [^tokio-shutdown]

## Related
- [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) — the programs, outputs and the shutdown timeline.
- [threads-and-locks.md](threads-and-locks.md) — the same shapes with OS threads.
- `rust/async/tokio-runtime-tasks-and-cancellation.md` — runtimes, tasks, `select!`, cancel safety and channel kinds.
- `concurrency/structured-concurrency.md` — owning and cancelling child work across languages.
- [tests-and-documentation.md](tests-and-documentation.md) — `RB-T7`, testing timers with a paused clock.
