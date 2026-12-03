---
schema: deep-dive/v1
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024", "Linux 7.2 aarch64 in an OrbStack virtual machine on an Apple M2: 8 CPUs, 8 GiB", "x86-64 quiet pass of the timing programs (2026-12-02): Linux 6.18 in the WSL 2 VM of Docker Desktop 29.9.2 on an Intel Core i7-10750H, container limited to 8 CPUs", "Windows 11 x64 native quiet pass of the timing programs (2026-12-03), Smart App Control off: x86_64-pc-windows-msvc, rustc 1.100.0, the same laptop, 12 logical CPUs, no CPU limit", "tokio 1.54.1, tokio-util 0.7.20, futures 0.3.34, rayon 1.12.0, crossbeam-channel 0.5.17, crossbeam-utils 0.8.23, parking_lot 0.13.0, arc-swap 1.9.5, dashmap 6.2.1, tracing 0.1.44, tracing-subscriber 0.3.23"]
last-updated: 2026-12-03
last-verified: 2026-12-02
synthesized-into:
  - { path: rust/best-practices/threads-and-locks.md, on: 2026-12-03 }
  - { path: rust/best-practices/async-tasks-and-coordination.md, on: 2026-12-03 }
ranked-sources: true
tags: [rust, synchronization, concurrency, channels, backpressure, mpmc, crossbeam, barrier, condvar, rwlock, arc-swap, false-sharing, cachepadded, dashmap, sharding, parking_lot, rayon, available-parallelism, spin-loop, deadlock, tokio, semaphore, notify, cancellation-token, task-tracker, graceful-shutdown, actor, interval, block_in_place, tracing, windows]
---

# Rust synchronization patterns: a measured cookbook

## Summary
**TL;DR:** Twenty-one programs, one per coordination problem, each run in the same Rust 1.100.0 lab: bounded hand-off between threads, worker queues, phases, read-mostly configuration, counters, maps under contention, data parallelism, waiting, and, for async code, concurrency limits, wake-ups, shutdown, state ownership, lock order, timers and tracing. Each pattern comes with the code that ran, its output and the official statement of the semantics it relies on. The strongest effects were structural, not micro-optimizations: an unbounded channel queued 195,010 messages (201,000 KiB more resident memory) where a bounded one held 66; per-thread counters merged at the end took a median 10.4 ms against 338 ms for one shared atomic; a spinning waiter burned a full CPU-second per second where a blocking one used at most 10 ms (the resolution of the CPU clock). A native Windows quiet pass on an x86-64 laptop kept every structural order, but reversed two one-key lookup orders: parking_lot's `RwLock` beat its `Mutex`, and std's `Mutex` beat parking_lot's ✅[^win].
**Use this when:** you must pick a synchronization tool for a concrete shape of problem, want a working pattern to copy, or need the evidence behind a practice in `threads-and-locks.md` or `async-tasks-and-coordination.md`.
**Depth:** the six coordination shapes and a decision map; the documented semantics of each tool (std, tokio, tokio-util, futures, rayon, crossbeam, parking_lot, arc-swap, dashmap, tracing); 21 runnable programs with raw outputs; eight timing programs (nine workloads, counting the two of `y07`), seven of them run in nine rounds and `y11` in three, with minimum, median, maximum and the number of rounds each variant won, on arm64, on x86-64 Linux and natively on Windows; a step-by-step graceful-shutdown timeline; the misconceptions the runs contradicted.

## 1. Mental model

Every synchronization problem in these programs is one of six shapes. An office is a fair picture of them:

| Shape | Office picture | The question it answers | Tools measured here |
|---|---|---|---|
| **Hand-off** | An in-tray between two desks | Who owns this piece of work now? | `mpsc`, `sync_channel`, crossbeam channels, tokio `mpsc` |
| **Shared, read-mostly** | A notice board many read and one person updates | How do readers see a consistent version while it changes? | `RwLock<T>`, `RwLock<Arc<T>>`, `ArcSwap<T>` |
| **Shared, write-heavy** | A tally sheet everyone marks | How do many writers avoid queueing for one pen? | `Mutex`, atomics, per-thread tallies, sharded maps, `DashMap` |
| **Phases** | A meeting that starts when everyone has arrived | How does nobody start step 2 before all finish step 1? | `Barrier`, `Condvar` |
| **Limits** | A ticket machine at a counter | How many may be served at once? | Bounded channels, tokio `Semaphore`, `buffer_unordered`, `JoinSet` |
| **Lifecycle** | Closing time: a bell, then everyone finishes their task and leaves | How do all tasks learn to stop, and how do we know they did? | `CancellationToken`, `TaskTracker`, `tokio::signal` |

The ownership rules that make these tools safe (`Send`, `Sync`, guards, poisoning) are in `rust/concurrency/threads-channels-and-locks.md`; this doc assumes them and asks which tool fits which shape, and what each costs.

**Artifact:** the smallest example of the strongest effect, a bounded queue between a fast producer and a slow consumer ✅[^lab]:

```rust
let (tx, rx) = std::sync::mpsc::sync_channel::<Box<[u8; 1024]>>(64); // at most 64 waiting
// producer: tx.send(...) blocks while 64 messages wait; consumer: rx.recv()
```
```text
unbounded: 200000 messages of 1 KiB, max queued = 195010, peak RSS grew by  201000 KiB, time 1005.1 ms
bounded  : 200000 messages of 1 KiB, max queued =     66, peak RSS grew by     292 KiB, time 1951.9 ms
```

(The counter is updated before each `send` and after each `recv`, so "max queued" can read up to two above the bound.)

## 2. Concept architecture

A decision map from the shape to a first choice; §5 gives the full table with conditions.

```text
                         what crosses the thread/task boundary?
            ┌────────────────────────┴─────────────────────────┐
     ownership of a value                                shared access to one value
            │                                                   │
   ┌────────┴─────────┐                         ┌───────────────┼──────────────────┐
 one consumer     many consumers           mostly reads    mostly writes       counters only
 sync_channel(n)  crossbeam bounded(n)     RwLock<Arc<T>>  shard by key /      per-thread, then
 tokio mpsc(n)    (std mpmc: nightly)      or ArcSwap      DashMap             merge; else atomic
            │                                                   │
            └──────────── waits longer than a moment? block (channel, Condvar, park); spin only briefly, before blocking
```

**Actors** that appear in the programs:

- **OS threads** — their job: run blocking code in parallel, via `thread::spawn` and `thread::scope`.
- **Tokio tasks** — their job: run many I/O-bound futures on a few threads, via `tokio::spawn`, `JoinSet` and `TaskTracker`.
- **Locks** — their job: give one writer or several readers access to one value, via `Mutex`, `RwLock` (std, parking_lot, tokio).
- **Channels** — their job: move ownership of values between threads or tasks, via std, crossbeam and tokio channels.
- **Signals and tokens** — their job: carry "stop" and "something changed" to many waiters, via `CancellationToken`, `Notify`, `Condvar`, `Barrier`.
- **The kernel scheduler** — its job: decide which thread runs and wake blocked ones, via futex waits (a Linux system call that puts a thread to sleep until a memory word changes) behind the std locks, `sched_getaffinity` and cgroup files behind `available_parallelism`.

**The lab.** The `rustlab-bp:1` image and machine of `best-practices-lab-deep-dive.md` §2 (Rust 1.100.0, 8 CPUs) ✅[^lab]. The Cargo project `synclab` builds one binary per program with `cargo build --release`. The eight timing programs (`y02`, `y05`, `y06`, `y07`, `y08`, `y10`, `y18`, and `y11`, which runs once per pass) ran three passes on 2026-12-01 (UTC+7), each pass with three rounds per program except `y11`; the load average inside the virtual machine was 2.56 to 7.49 during them, and the host's 12.7 to 15.7 during the first pass ✅[^lab]. Timings are given as minimum, median and maximum of the nine rounds. Because the load moved whole rounds up and down, each comparison is also counted in pairs: in how many of the nine rounds variant A was faster than variant B in the same round. A difference is called **real** when one side won 8 or 9 of the 9 rounds; with no real difference that happens by chance about 4% of the time (20 of the 512 equally likely win/lose sequences, 10 for each side: a two-sided sign test). 6 or 7 of 9 is called **noise**.

`sync/Cargo.toml`:
```toml
[package]
name = "synclab"
version = "0.1.0"
edition = "2024"

[dependencies]
tokio = { version = "1", features = ["full", "test-util"] }
tokio-util = { version = "0.7", features = ["rt"] }
futures = "0.3"
rayon = "1"
crossbeam-channel = "0.5"
crossbeam-utils = "0.8"
parking_lot = "0.13"
arc-swap = "1"
dashmap = "6"
tracing = "0.1"
tracing-subscriber = { version = "0.3", features = ["fmt"] }
```
`sync/src/lib.rs`:
```rust
//! Helpers shared by the synchronization lab binaries.
use std::time::Duration;

/// CPU time (user + system) used so far by this process, from /proc/self/stat (10 ms ticks).
pub fn cpu_time() -> Duration {
    let s = std::fs::read_to_string("/proc/self/stat").unwrap();
    let f: Vec<&str> = s.rsplit(')').next().unwrap().split_whitespace().collect();
    let ticks: u64 = f[11].parse::<u64>().unwrap() + f[12].parse::<u64>().unwrap();
    Duration::from_millis(ticks * 10)
}

/// Peak resident memory of this process (VmHWM) in KiB.
pub fn peak_rss_kib() -> u64 {
    let s = std::fs::read_to_string("/proc/self/status").unwrap();
    s.lines().find(|l| l.starts_with("VmHWM:")).unwrap().split_whitespace().nth(1).unwrap().parse().unwrap()
}

/// The three load averages, as printed by /proc/loadavg.
pub fn load_avg() -> String {
    let s = std::fs::read_to_string("/proc/loadavg").unwrap();
    s.split_whitespace().take(3).collect::<Vec<_>>().join(" ")
}

/// Formats a duration in milliseconds with one decimal.
pub fn ms(d: Duration) -> String { format!("{:.1} ms", d.as_secs_f64() * 1000.0) }
```

## 3. How it works

The documented semantics each pattern relies on:

| Tool | Semantics relied on | Source |
|---|---|---|
| `std::sync::mpsc` | Since Rust 1.67 its implementation is based on crossbeam-channel; still one consumer per channel | ✅[^rel-167] |
| `std::sync::mpmc` | Nightly-only in 1.100 ("nightly-only experimental API") | ✅[^mpmc] |
| crossbeam-channel | Multi-producer multi-consumer; bounded, unbounded and zero-capacity channels; `select!` | ✅[^crossbeam] |
| `Barrier::wait` | Blocks until all threads have arrived; exactly one receives `is_leader() == true` | ✅[^barrier] |
| `Condvar::wait_while` | Waits while the condition holds, re-checking after each wakeup | ✅[^condvar] |
| std `RwLock` | The priority policy depends on the operating system; a waiting writer may or may not block new readers. The Linux (futex) implementation in 1.100.0 refuses new readers while a writer waits | ✅[^rwlock] ✅[^rwlock-futex] |
| std `Mutex::new`, `RwLock::new`, `Condvar::new` | `const` since 1.63, so usable in a `static` | ✅[^mutex] ✅[^rwlock] ✅[^condvar] |
| `LazyLock` | Stable since 1.80; runs its initializer on first access | ✅[^lazylock] |
| parking_lot `Mutex` | No poisoning; 1 byte of lock state; unfair unlocking by default, `unlock_fair` on request; 0.13.0 removed the automatic eventual fairness of 0.12.x | ✅[^pl-mutex] ✅[^pl-changelog] |
| arc-swap | Optimized for read-mostly data; `RwLock<Arc<T>>` suffers contention on the lock and on the count, and, depending on the implementation, a steady inflow of readers can block an update | ✅[^arcswap] |
| dashmap | A concurrent map; most methods "may deadlock if called when holding any sort of reference into the map" | ✅[^dashmap] |
| `CachePadded` | Pads to 128 bytes on x86-64 and aarch64 | ✅[^cachepadded] |
| rayon | A fixed pool with work stealing (idle threads take queued work from busy ones); threads from `RAYON_NUM_THREADS` or, in the docs' words, the number of logical CPUs. In the lab the default followed `available_parallelism`, cgroup quota included (`y12`) | ✅[^rayon-join] ✅[^rayon-pool] ✅[^lab] |
| `available_parallelism` | A "simplified approximation"; on Linux it reads affinity masks and cgroup quotas | ✅[^avail] |
| `hint::spin_loop` | For bounded spinning; after a finite number of iterations a blocking syscall is recommended | ✅[^spin] |
| Spinning versus blocking | Spinning avoids a syscall and pays off only for very short waits | ✅[^atomics-ch9] |
| tokio `Semaphore` | Fair: permits are given in request order; `acquire_owned` moves a permit into a spawned task | ✅[^semaphore] |
| `StreamExt::buffer_unordered(n)` | No more than `n` futures buffered at once | ✅[^buffer-unordered] |
| tokio `Notify` | `notify_one` stores one permit when nobody waits; `notify_waiters` stores none | ✅[^notify] |
| tokio `RwLock` | Fair, write-preferring, first-in first-out queue | ✅[^tokio-rwlock] |
| tokio `Mutex` | First-in first-out; the std `Mutex` is fine and often preferred in async code unless the guard is held across `.await` | ✅[^tokio-mutex] |
| tokio mpsc | `channel(n)` gives backpressure; an unbounded channel is bounded only by memory, and running out aborts the process | ✅[^tokio-channel] ✅[^unbounded] |
| Actor pattern | A dedicated task owns a resource; others send it messages and get replies through `oneshot` | ✅[^tokio-channels] |
| Graceful shutdown | Three parts: decide when, tell every part, wait for every part | ✅[^tokio-shutdown] |
| `CancellationToken` | `cancel` wakes all waiters of the token and its children; cancelling a child does not cancel the parent | ✅[^cancel] |
| `TaskTracker` | `wait` completes when the tracker is closed and empty; unlike `JoinSet`, it frees each finished task at once | ✅[^tracker] |
| `tokio::signal::ctrl_c` | On Unix, the first registration installs a handler for `SIGINT` that replaces the default for the whole process | ✅[^ctrl-c] |
| `MissedTickBehavior` | `Burst` (the default) ticks as fast as possible to catch up; `Delay` restarts the period; `Skip` drops missed ticks | ✅[^missed-tick] |
| `block_in_place` | Panics on a `current_thread` runtime; `spawn_blocking` is the recommended alternative | ✅[^block-in-place] |
| tracing | A guard from `Span::enter` held across `.await` gives wrong traces; `.instrument(span)` enters the span on each poll | ✅[^tracing-span] ✅[^tracing-instrument] |

## 4. Worked examples

Program numbers follow the file names in `src/bin/`; there is no `y14`.

### 4.1 Threads: counts, sizes and single runs

| Program | Pattern | Result ✅[^lab] |
|---|---|---|
| `y01` | Bounded versus unbounded `std::sync::mpsc` between a fast producer and a consumer that spends 2 µs per 1 KiB message | Unbounded: up to 195,010 messages queued, peak resident memory +201,000 KiB; `sync_channel(64)`: at most 66, +292 KiB. Total time: bounded 1.95 s against unbounded 1.01 s in this run, whose load was not recorded; in ten re-runs on a lightly loaded machine the bounded run took 0.98 to 1.25 times as long as the unbounded one (times vary) ✅[^rerun] |
| `y03` | `Barrier` across 4 threads and 3 phases of uneven work | No thread started a phase before the last one had finished the previous phase (0 violations); one leader per phase |
| `y04` | A bounded blocking queue: one `Mutex<VecDeque>`, two `Condvar`s, `wait_while` | 2 producers × 50,000 items, 2 consumers: all 100,000 received, sum correct, the length never exceeded 4, producers waited 22,811 times (14,459 in a re-run: the count depends on scheduling ✅[^rerun]) |
| `y09` | Lock sizes, statics and poisoning | std `Mutex<()>` 8 bytes, `RwLock<()>` 12, `Condvar` 4; parking_lot `Mutex<()>` 1, `RwLock<()>` 8, `Condvar` 8; both `Mutex::new` worked in a `static`; after a panic inside the lock, std's `lock()` returned `Err` (data `[1, 2, 3, 4]` through `into_inner`), parking_lot's returned the data |
| `static_init_*` | Locks and maps in statics | `static … Mutex<Vec<String>> = Mutex::new(Vec::new())` compiled; `Mutex::new(HashMap::new())` in a static failed with `E0015` and rustc suggested `LazyLock::new(|| …)` |
| `y11` | Waiting 1 s for a flag, three runs | `spin_loop` and `yield_now` loops used 1,000 to 1,010 ms of CPU; a blocking `recv` used 0 to 10 ms. Wake-up delays: run 1, `spin_loop` 273 µs, `yield_now` 3.2 ms, blocking 183 µs; runs 2 and 3, spinning 0.5 to 1.4 µs, blocking 145 to 222 µs |
| `y12` | `available_parallelism` under container limits | No limit: 8; `--cpus=2`: 2; `--cpus=1.5`: 1; `--cpuset-cpus=0,1`: 2; rayon's pool followed it each time |
| `y13` | A callback run while a lock is held | The callback's `try_lock` said `WouldBlock`; its `lock()` never returned (no progress after 2 s); the same callback over a snapshot taken under the lock finished |

### 4.2 Threads: timing experiments, nine rounds each

Minimum / median / maximum in milliseconds, 8 threads unless stated ✅[^lab]; the next three columns are the x86-64 quiet pass described below the table ✅[^x64], and the last three the Windows 11 x64 native quiet pass described after it ✅[^win]; natively `y10` used 12 threads (12 chunks), not 8:

| Program | Workload | Variant | Min | Median | Max | x86-64 min | x86-64 median | x86-64 max | Windows min | Windows median | Windows max |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `y06` | 8 × 5,000,000 increments | `Mutex<u64>` | 592.7 | 878.9 | 980.4 | 2,207.9 | 2,384.7 | 2,527.7 | 3,217.9 | 3,400.5 | 3,857.1 |
| | | one shared `AtomicU64`, `Relaxed` | 203.9 | 338.3 | 526.6 | 709.5 | 787.5 | 895.8 | 677.0 | 737.2 | 911.6 |
| | | per-thread `u64`, one `fetch_add` at the end | 6.3 | 10.4 | 53.6 | 9.6 | 10.2 | 14.6 | 8.6 | 8.8 | 10.3 |
| | | per-thread `AtomicU64` slots side by side (8 bytes apart) | 216.6 | 266.7 | 301.5 | 538.5 | 556.7 | 590.0 | 466.5 | 551.0 | 707.5 |
| | | per-thread slots in `CachePadded` (128 bytes apart) | 25.7 | 47.8 | 171.2 | 42.8 | 45.2 | 50.1 | 46.2 | 49.5 | 58.3 |
| `y07` | 8 × 1,000,000 one-key lookups in a 1,024-key map | std `Mutex` | 197.4 | 269.7 | 373.4 | 800.7 | 838.4 | 948.2 | 938.0 | 993.3 | 1,082.1 |
| | | std `RwLock` (read) | 218.4 | 363.5 | 489.4 | 805.6 | 811.3 | 964.6 | 786.1 | 949.7 | 974.3 |
| | | parking_lot `Mutex` | 173.6 | 227.6 | 275.9 | 542.8 | 565.0 | 661.9 | 1,299.8 | 1,335.0 | 1,361.4 |
| | | parking_lot `RwLock` (read) | 309.7 | 372.9 | 533.9 | 892.8 | 912.1 | 965.0 | 195.0 | 243.6 | 350.7 |
| `y07` | 8 × 5,000 sums over all 1,024 values | std `Mutex` | 40.9 | 72.2 | 167.5 | 104.3 | 107.6 | 128.3 | 48.3 | 52.3 | 63.5 |
| | | std `RwLock` (read) | 10.3 | 15.6 | 203.2 | 9.7 | 11.1 | 13.8 | 8.6 | 10.1 | 11.0 |
| | | parking_lot `Mutex` | 53.8 | 71.3 | 112.8 | 99.0 | 104.6 | 115.4 | 98.5 | 105.9 | 110.8 |
| | | parking_lot `RwLock` (read) | 9.1 | 21.6 | 93.5 | 8.3 | 9.7 | 10.1 | 8.9 | 10.0 | 10.5 |
| `y08` | 8 × 500,000 increments over 100,000 keys | one `Mutex<HashMap>` | 267.8 | 374.2 | 646.7 | 1,016.5 | 1,074.5 | 1,248.2 | 788.4 | 850.4 | 909.9 |
| | | 64 × `Mutex<HashMap>`, shard = hash % 64 | 102.0 | 293.8 | 426.6 | 104.7 | 110.5 | 160.4 | 84.5 | 88.1 | 89.9 |
| | | `DashMap` (default shards) | 61.3 | 143.2 | 452.7 | 84.5 | 87.3 | 109.5 | 59.9 | 63.1 | 68.4 |
| `y02` | 1,000,000 jobs, 8 workers | `Arc<Mutex<mpsc::Receiver>>` | 45.2 | 63.8 | 87.0 | 134.2 | 148.8 | 163.0 | 165.0 | 169.5 | 181.2 |
| | | crossbeam `unbounded`, receiver cloned per worker | 33.7 | 40.6 | 81.4 | 95.6 | 105.1 | 110.3 | 33.3 | 36.1 | 38.3 |
| `y10` | 20,000,000 hash computations | sequential | 161.6 | 220.5 | 438.1 | 198.2 | 203.4 | 213.1 | 207.0 | 213.8 | 226.5 |
| | | rayon `into_par_iter()` | 38.5 | 54.5 | 211.3 | 35.8 | 38.5 | 39.5 | 29.2 | 30.9 | 32.5 |
| | | `thread::scope`, 8 equal chunks (12 natively on Windows) | 55.6 | 96.8 | 253.5 | 43.4 | 55.3 | 59.9 | 37.7 | 43.5 | 50.6 |

`y05`, read-mostly configuration (a 4,096-entry table checked for consistency by 6 readers for 2 s while a writer replaces it, sleeping 1 ms between replacements; 450 to 931 updates in 2 s means 2.1 to 4.4 ms per update in practice). Variant A builds the new table while it holds the write lock; B and C build it before taking the lock, which favours them slightly ✅[^lab]:

| Variant | Reads per second, median (min–max) | Updates in 2 s, median | Slowest writer wait per round: median (max) | Inconsistent reads |
|---|---|---|---|---|
| `RwLock<Config>`, read guard held during the check | 1,628,932 (878,952–2,155,098) | 450 | 21.0 ms (103.1 ms) | 0 |
| `RwLock<Arc<Config>>`, `Arc` cloned out, lock released before the check | 1,543,990 (1,071,086–1,985,956) | 931 | 3.0 ms (26.8 ms) | 0 |
| `ArcSwap<Config>`, `load()` | 2,043,106 (981,318–2,783,882) | 775 | 8.9 ms (126.3 ms) | 0 |

How to read the timing rows (win counts from `paired_wins.py`, nine rounds):
- **Real in all nine rounds:** per-thread counting beat the shared atomic, which beat one `Mutex<u64>`; padded slots beat adjacent ones (medians 47.8 against 266.7 ms), the false-sharing effect; for one-key lookups parking_lot's `Mutex` beat parking_lot's `RwLock`.
- **Real in 8 of 9:** for long read sections the `RwLock` beat the `Mutex` (std and parking_lot); crossbeam's multi-consumer channel beat the shared receiver (40.6 against 63.8 ms); rayon and `thread::scope` beat sequential code (about 4× and 2.3× in medians) and rayon beat `thread::scope`; 64 shards and `DashMap` each beat one lock, and `DashMap` beat the 64 shards; cloning the `Arc` out of the lock gave a lower slowest writer wait than holding the read guard (medians 3.0 against 21.0 ms) and about twice the updates (931 against 450; more in 9 of 9 rounds). In re-runs on a lightly loaded machine the wait kept its direction (lower in 9 of 12 rounds) but both were small (medians 0.14 against 0.99 ms), and the update ratio (cloning ÷ holding the guard) varied from 0.88 to 2.75 between rounds, so the size of both gaps depends on load ✅[^rerun].
- **Noise (6 or 7 of 9):** std `Mutex` against std `RwLock` for one-key lookups; parking_lot's `Mutex` against std's; how evenly the jobs were spread (each worker took 43,089 to 289,598 of 1,000,000 jobs with crossbeam, 12,815 to 381,410 with the shared receiver, but crossbeam's spread was more even, by coefficient of variation, in only 6 of 9 rounds ✅[^lab]); `ArcSwap`'s read rate against the two `RwLock` variants (in two re-runs on a lightly loaded machine `ArcSwap` read 1.25 to 1.63 times faster than both in all 6 rounds ✅[^rerun]); `ArcSwap`'s slowest writer wait against the read guard's (7 of 9); `ArcSwap`'s maximum, 126.3 ms, is one round of the first pass, under host load 12.7 to 15.7.

**x86-64 quiet pass (2026-12-02).** The same timing scripts ran once more on a second machine, an x86-64 one, while nothing else ran on it ✅[^x64]:

| Part | Value |
|---|---|
| Machine | ASUS ROG Strix G512LI laptop on AC power, Windows 11 Pro 10.0.26300 (power plan "Performance"), Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB of RAM ✅[^x64] |
| Linux | The WSL 2 VM of Docker Desktop 29.9.2 (kernel 6.18.58.1, x86_64, 12 CPUs, 15.5 GiB); the container was limited to 8 CPUs with `--cpuset-cpus=0-7`, so `available_parallelism` and rayon's pool were 8, as on the M2, and `y10` printed "8 chunks", which the parsers expect ✅[^x64] |
| Build | `synclab` from the listings above, with the crate versions of the front-matter pinned by `cargo update --precise`, built in `rustlab-bp:1` rebuilt for linux/amd64 (Rust 1.100.0); run with `--network none` ✅[^x64] |
| Quiet criterion | Each script started only when the VM's one-minute load average was below 3.0 and the Windows side's CPU use, averaged over 10 s, was below 15%, because the VM's load average does not see Windows processes. `run_sync_time.sh` (pass 1) started at 0.02 and 11.2%, `run_sync_repeat.sh` (passes 2 and 3) at 1.81 and 7.8%; pass 3 follows pass 2 inside that script, and started at a VM load average of 4.23 that the 8-thread programs of pass 2 had raised. Inside the VM the load average ranged from 0.16 to 5.69 during the programs ✅[^x64] |
| Duration | Pass 1: 51 s; passes 2 and 3: 99 s; 217 s in all, waits for the criterion included ✅[^x64] |

`y05` on x86-64, same workload ✅[^x64]:

| Variant | Reads per second, median (min–max) | Updates in 2 s, median (min–max) | Slowest writer wait per round: median (max) | Inconsistent reads |
|---|---|---|---|---|
| `RwLock<Config>`, read guard held during the check | 1,472,347 (1,324,291–1,522,330) | 1,597 (1,574–1,609) | 0.162 ms (0.235 ms) | 0 |
| `RwLock<Arc<Config>>`, `Arc` cloned out, lock released before the check | 1,394,087 (1,326,824–1,459,474) | 1,816 (1,813–1,822) | 0.075 ms (0.098 ms) | 0 |
| `ArcSwap<Config>`, `load()` | 1,438,100 (1,313,261–1,480,962) | 1,815 (1,807–1,817) | 0.042 ms (0.090 ms) | 0 |

How the x86-64 win counts compare with arm64 (`paired_wins.py`, nine rounds) ✅[^x64]:
- **Real on both machines, 9 of 9 on x86-64:** per-thread counting beat the shared atomic, which beat the `Mutex`; padded slots beat adjacent ones (medians 45.2 against 556.7 ms); for one-key lookups parking_lot's `Mutex` beat parking_lot's `RwLock`; for long read sections the `RwLock` beat the `Mutex` (std 11.1 against 107.6 ms); 64 shards beat one lock (110.5 against 1,074.5 ms) and `DashMap` beat both; crossbeam beat the shared receiver (105.1 against 148.8 ms); rayon and `thread::scope` beat sequential code and rayon beat `thread::scope`; cloning the `Arc` gave a lower slowest writer wait than holding the guard, though both stayed below 0.25 ms, and more updates in every round (1,813 to 1,822 against 1,574 to 1,609); std's `Mutex` beat tokio's `Mutex` and the actor (`y18`, §4.3).
- **Changed:** parking_lot's `Mutex` against std's for one-key lookups went from noise (6 of 9) to real: 9 of 9, medians 565.0 against 838.4 ms, about 1.5 times faster, like the 1.6 to 1.9 times of the lightly loaded arm64 re-run. `ArcSwap`'s slowest writer wait against the read guard's went from 7 of 9 to 9 of 9 (medians 0.042 against 0.162 ms). tokio's `Mutex` against the actor went from real (9 of 9) to noise: tokio's `Mutex` was faster in only 3 of 9 rounds (medians 47.1 against 45.3 ms), as in the lightly loaded arm64 re-runs.
- **Noise on both:** std `Mutex` against std `RwLock` for one-key lookups (4 of 9); `ArcSwap`'s read rate against the read guard (3 of 9) and against the cloned `Arc` (5 of 9). Unlike the lightly loaded arm64 re-runs (1.25 to 1.63 times), `ArcSwap` read no faster here.
- **Not compared across machines:** the sizes. A contended `Mutex<u64>` took 2.7 times as long on x86-64 (median 2,384.7 against 878.9 ms) while the per-thread count took the same time (10.2 against 10.4 ms), so only the orders carry over.
- `y11`: spinning used 990 to 1,010 ms of CPU per 1 s wait and blocking 0 ms; wake-up delays 0.9 to 1.9 µs spinning, 1.3 to 1.7 µs with `yield_now`, 65 to 73 µs blocking. `y02`'s spread of jobs per worker reversed: 114,494 to 141,098 with the shared receiver, 35,540 to 294,595 with crossbeam.

**Windows 11 x64 native quiet pass (2026-12-03).** The same timing programs then ran on the same laptop as Windows programs, labelled "Windows 11 x64 native (Smart App Control off)", with nothing else running ✅[^win]:

| Part | Value |
|---|---|
| Build | `synclab` from the listings above with the same `Cargo.lock`, built with `cargo +1.100.0 build --release --locked` for `x86_64-pc-windows-msvc` (rustc 1.100.0, the linker of Visual Studio Build Tools 2026). `lib.rs` gained Windows versions of its three `/proc` helpers, and the Linux versions are unchanged: `cpu_time` from `GetProcessTimes`, `peak_rss_kib` from `K32GetProcessMemoryInfo`, and no load average (Windows has none) ✅[^win] |
| CPUs | No CPU limit. The programs that fix their thread count used 8 threads, as before. rayon and `y10`'s `thread::scope` follow `available_parallelism`, which was 12 here: `y10` printed "rayon::current_num_threads() = 12" and "12 chunks". An affinity mask would not have brought it to 8, because on Windows `available_parallelism` may overcount when a process-wide affinity mask or a job object limits the process ✅[^avail] ✅[^win] |
| CPU time | `y11`'s CPU times move in steps of 15.6 ms (15.625 ms, one Windows clock tick): every value was 0.0, 984.4, 1,000.0 or 1,015.6 ms, where Linux counts in 10 ms ticks ✅[^win] |
| Parsers | `aggregate.py` and `paired_wins.py` as listed, with two fixes: they open the outputs as UTF-8 (`y18` prints µs, and the explicit encoding keeps the parse independent of the system's locale), and `y10`'s pattern accepts any chunk count (`thread::scope \d+ chunks`) ✅[^win] |
| Quiet criterion | Each script started only when the Windows CPU use, averaged over 10 s, was below 15%: pass 1 at 11.8%, passes 2 and 3 at 14.2% (after one wait at 16.4%) ✅[^win] |
| Duration | Pass 1: 65 s; passes 2 and 3: 114 s; 247 s in all, waits included, from 2026-12-03 00:24 to 00:28 (UTC+7) ✅[^win] |

`y05` natively on Windows, same workload ✅[^win]:

| Variant | Reads per second, median (min–max) | Updates in 2 s, median (min–max) | Slowest writer wait per round: median (max) | Inconsistent reads |
|---|---|---|---|---|
| `RwLock<Config>`, read guard held during the check | 1,476,136 (1,359,573–1,693,362) | 1,273 (1,267–1,276) | 0.283 ms (0.539 ms) | 0 |
| `RwLock<Arc<Config>>`, `Arc` cloned out, lock released before the check | 1,332,556 (1,295,147–1,465,003) | 1,281 (1,270–1,288) | 0.012 ms (0.060 ms) | 0 |
| `ArcSwap<Config>`, `load()` | 1,356,600 (1,301,128–1,429,884) | 1,279 (1,261–1,284) | 0.025 ms (0.059 ms) | 0 |

How the native win counts compare with Linux x86-64 and arm64 (`paired_wins.py`, nine rounds) ✅[^win]:
- **Held, 9 of 9 natively:**
  - per-thread counting beat the shared atomic, which beat the `Mutex`;
  - padded slots beat adjacent ones (49.5 against 551.0 ms);
  - for long read sections the `RwLock` beat the `Mutex` (std 10.1 against 52.3 ms);
  - 64 shards and `DashMap` each beat one lock, and `DashMap` beat the shards;
  - crossbeam beat the shared receiver (36.1 against 169.5 ms);
  - rayon and `thread::scope` beat sequential code, and rayon beat `thread::scope`, with 12 threads each;
  - cloning the `Arc` or using `ArcSwap` gave a lower slowest writer wait than holding the guard, and cloning gave more updates in 9 of 9 rounds, though only 1,281 against 1,273 in medians;
  - std's `Mutex` beat tokio's `Mutex` and the actor (`y18`, §4.3).
- **Changed against both Linux runs:**
  - For one-key lookups parking_lot's `RwLock` beat parking_lot's `Mutex` in 9 of 9 rounds (medians 243.6 against 1,335.0 ms), the reverse of arm64 and Linux x86-64, where the `Mutex` won 9 of 9.
  - std's `Mutex` beat parking_lot's `Mutex` in 9 of 9 rounds (993.3 against 1,335.0 ms), the reverse of Linux x86-64, where parking_lot was 1.5 times faster in 9 of 9.
  - The read guard out-read `ArcSwap` in 9 of 9 rounds (1,476,136 against 1,356,600 reads per second), where both Linux runs were noise.
- **Changed against Linux x86-64 only:** tokio's `Mutex` beat the actor in 9 of 9 rounds again (30.3 against 74.4 ms), as in the arm64 lab, where Linux x86-64 had noise (3 of 9).
- **Noise natively:** std `Mutex` against std `RwLock` for one-key lookups (the `Mutex` won 2 of 9); `ArcSwap`'s read rate against the cloned `Arc` (5 of 9).
- **These reversals come with Windows, not with x86-64:** the Linux x86-64 run used the same CPU. The lock code is largely the same: std 1.100.0 uses the same futex-based `Mutex` and `RwLock` on Windows (other than the win7 target) as on Linux ✅[^std-mutex-src], sleeping with `WaitOnAddress` instead of the Linux futex call ✅[^std-futex-win], and parking_lot_core 0.10.0 parks threads with `WaitOnAddress` too, or keyed events where it is missing ✅[^plcore-win]. Why the one-lookup orders flipped was not measured.
- `y11`: spinning and `yield_now` used 984.4 to 1,015.6 ms of CPU per 1 s wait and blocking 0 ms, in 15.6 ms steps; wake-up delays 0.7 to 0.9 µs spinning, 0.6 to 0.7 µs with `yield_now`, 17.1 to 45.7 µs blocking. `y02`'s spread of jobs per worker matched Linux x86-64: 112,249 to 138,595 with the shared receiver, 13,207 to 363,700 with crossbeam.

### 4.3 Async: counts, orders and single runs

| Program | Pattern | Result ✅[^lab] |
|---|---|---|
| `y15` | 100 requests of 50 ms | No limit: 100 in flight, 54 ms; `Semaphore::new(10)` with `acquire_owned`: 10 in flight, 570 ms; `buffer_unordered(10)`: 10, 557 ms; a `JoinSet` refilled up to 10: 10, 537 ms |
| `y16` | A wake-up sent before anyone waits | std `Condvar::notify_one` then `wait_timeout(300 ms)`: timed out; the same with a flag and `wait_timeout_while`: woke at once; tokio `Notify::notify_one` then `notified().await`: woke at once; two `notify_one` then two waits: first woke, second timed out (one stored permit); `notify_waiters` first: timed out |
| `y19` | Reader A holds the lock, writer W asks at 50 ms, reader B at 100 ms | tokio `RwLock`: B's `try_read` failed while W waited; order A (0 ms), W (308 ms), B (415 ms). std `RwLock` on Linux behaved the same in this run (W at 307 ms, B at 408 ms), but its docs promise no policy |
| `y20` | `interval(100 ms)` after a 350 ms stall, paused clock | `Burst`: ticks at 350, 350, 350, 400, 500 ms; `Delay`: 350, 450, 550, 650, 750; `Skip`: 350, 400, 500, 600, 700 |
| `y21` | `block_in_place` | `multi_thread` runtime: returned 7; `current_thread` runtime: panicked with "can call blocking only when running on the multi-threaded runtime" |
| `y22` | Tracing spans and `tokio::spawn` | A task spawned without `.instrument` logged with no span; with `.instrument(Span::current())` it logged inside `request{id=7}`; with its own child span inside `request{id=7}:db_query{table="orders"}` |

`y18`, state owned by an actor task against shared locks, 100 tasks × 1,000 increments over 10 keys, nine rounds ✅[^lab]; the x86-64 columns come from the quiet pass of §4.2 ✅[^x64], the Windows columns from its native quiet pass ✅[^win]:

| Variant | Min | Median | Max (ms) | x86-64 min | x86-64 median | x86-64 max | Windows min | Windows median | Windows max |
|---|---|---|---|---|---|---|---|---|---|
| `Arc<std::sync::Mutex<HashMap>>`, guard never held across `.await` | 1.1 | 4.1 | 14.4 | 12.1 | 14.0 | 16.1 | 12.7 | 13.4 | 14.4 |
| `Arc<tokio::sync::Mutex<HashMap>>` | 11.2 | 14.9 | 28.2 | 41.9 | 47.1 | 52.3 | 28.3 | 30.3 | 31.2 |
| Actor: one task owns the map; `mpsc` commands, `oneshot` replies | 12.6 | 22.4 | 134.2 | 44.3 | 45.3 | 46.7 | 70.4 | 74.4 | 77.0 |

### 4.4 Graceful shutdown, step by step

`y17` runs three workers that tick every 100 ms, waits for `SIGINT`, then cancels and waits with a 5 s timeout. The shell sent `SIGINT` after one second ✅[^lab].

**4 actors:**
- **The shell** — its job: send the stop request, via `kill -INT <pid>`.
- **`main`** — its job: turn the signal into a cancellation and wait for the workers, via `tokio::signal::ctrl_c`, `CancellationToken::cancel` and `TaskTracker::wait`.
- **Workers 0, 1, 2** — their job: work until cancelled, then clean up, via `select!` on `token.cancelled()` and their timer.
- **`TaskTracker`** — its job: report when every tracked task has ended, via `close()` then `wait()`.

```text
  0 ms  main: spawn 3 workers on child tokens, tracker.close(), await ctrl_c()
  …     workers tick every 100 ms (9 ticks each)
1003 ms shell → main: SIGINT; ctrl_c() returns; main: token.cancel()
1064 ms worker 0: cancelled() won the select!, 50 ms of clean-up, task ends
1108 ms worker 1: same, 100 ms of clean-up
1162 ms worker 2: same, 150 ms of clean-up; tracker is closed and empty
1162 ms main: tracker.wait() returns; process exits with code 0
```

1. **`main` (local):** `tracker.close()` right after spawning, so `wait()` can complete once the tasks end; without `close()` it would wait forever ✅[^tracker].
2. **Shell → kernel → tokio:** `SIGINT` reaches tokio's handler, which replaced the default "terminate" action when `ctrl_c()` was first called ✅[^ctrl-c].
3. **`main`:** `token.cancel()` wakes every `cancelled()` future of the token and its child tokens ✅[^cancel].
4. **Workers:** each leaves its loop at its next poll and runs its clean-up; a worker in the middle of a timer wait is woken at once, because `select!` waits on both ✅[^lab].
5. **`main`:** `wait()` returns 159 ms after the signal. Most of that is the program's own simulated clean-up: each worker stopped 11, 5 and 9 ms later than its clean-up alone explains (61 − 50, 105 − 100 and 159 − 150 ms), in one run. That excess is timer and scheduling delay that differs per worker, not a cost of the token or the tracker: all three were woken by the same `cancel()`, `wait()` returned in the same millisecond as the last worker, and a re-run gave 3, 9 and 2 ms ✅[^rerun]. The timeout keeps a stuck worker from holding the process forever.

<details><summary>Synchronization programs</summary>

`sync/src/bin/y01_queue_growth.rs`:
```rust
// Unbounded vs bounded std channels: queue depth and peak memory when the producer is faster.
use std::sync::atomic::{AtomicI64, Ordering::Relaxed};
use std::sync::{mpsc, Arc};
use std::thread;
use std::time::{Duration, Instant};
use synclab::{ms, peak_rss_kib};
fn spin(d: Duration) { let t = Instant::now(); while t.elapsed() < d { std::hint::spin_loop(); } }
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let n = 200_000;
    let depth = Arc::new(AtomicI64::new(0));
    let max_depth = Arc::new(AtomicI64::new(0));
    let rss0 = peak_rss_kib();
    let t = Instant::now();
    let consume = |rx_recv: &mut dyn FnMut() -> Option<Box<[u8; 1024]>>, depth: &AtomicI64| { let mut got = 0; while let Some(m) = rx_recv() { depth.fetch_sub(1, Relaxed); spin(Duration::from_micros(2)); got += m[0] as usize; } got };
    let total = match mode.as_str() {
        "unbounded" => {
            let (tx, rx) = mpsc::channel::<Box<[u8; 1024]>>();
            let (d, m) = (depth.clone(), max_depth.clone());
            let p = thread::spawn(move || for _ in 0..n { let v = d.fetch_add(1, Relaxed) + 1; m.fetch_max(v, Relaxed); tx.send(Box::new([1u8; 1024])).unwrap(); });
            let mut r = || rx.recv().ok(); let got = consume(&mut r, &depth); p.join().unwrap(); got
        }
        "bounded" => {
            let (tx, rx) = mpsc::sync_channel::<Box<[u8; 1024]>>(64);
            let (d, m) = (depth.clone(), max_depth.clone());
            let p = thread::spawn(move || for _ in 0..n { let v = d.fetch_add(1, Relaxed) + 1; m.fetch_max(v, Relaxed); tx.send(Box::new([1u8; 1024])).unwrap(); });
            let mut r = || rx.recv().ok(); let got = consume(&mut r, &depth); p.join().unwrap(); got
        }
        _ => unreachable!(),
    };
    println!("{mode:<9}: {total} messages of 1 KiB, max queued = {:>6}, peak RSS grew by {:>7} KiB, time {}", max_depth.load(Relaxed), peak_rss_kib() - rss0, ms(t.elapsed()));
}
```
`sync/src/bin/y02_worker_pool.rs`:
```rust
// One shared Receiver behind a Mutex (the Rust Book pool) vs a multi-consumer channel.
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const JOBS: u64 = 1_000_000;
const WORKERS: usize = 8;
fn main() {
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        // A: Arc<Mutex<mpsc::Receiver>>
        let (tx, rx) = mpsc::channel::<u64>();
        let rx = Arc::new(Mutex::new(rx));
        let t = Instant::now();
        let hs: Vec<_> = (0..WORKERS).map(|_| { let rx = rx.clone(); thread::spawn(move || { let mut n = 0u64; let mut s = 0u64; loop { let job = rx.lock().unwrap().recv(); match job { Ok(j) => { s = s.wrapping_add(j); n += 1; } Err(_) => return (n, s) } } }) }).collect();
        for j in 0..JOBS { tx.send(j).unwrap(); }
        drop(tx);
        let res: Vec<(u64, u64)> = hs.into_iter().map(|h| h.join().unwrap()).collect();
        let el = t.elapsed();
        println!("round {round} Arc<Mutex<Receiver>>  : {}  jobs per worker {:?}", ms(el), res.iter().map(|r| r.0).collect::<Vec<_>>());
        // B: crossbeam-channel (multi-producer, multi-consumer)
        let (tx, rx) = crossbeam_channel::unbounded::<u64>();
        let t = Instant::now();
        let hs: Vec<_> = (0..WORKERS).map(|_| { let rx = rx.clone(); thread::spawn(move || { let mut n = 0u64; let mut s = 0u64; for j in rx { s = s.wrapping_add(j); n += 1; } (n, s) }) }).collect();
        for j in 0..JOBS { tx.send(j).unwrap(); }
        drop(tx);
        let res2: Vec<(u64, u64)> = hs.into_iter().map(|h| h.join().unwrap()).collect();
        let el = t.elapsed();
        println!("round {round} crossbeam unbounded    : {}  jobs per worker {:?}", ms(el), res2.iter().map(|r| r.0).collect::<Vec<_>>());
        assert_eq!(res.iter().map(|r| r.0).sum::<u64>(), JOBS);
        assert_eq!(res2.iter().map(|r| r.0).sum::<u64>(), JOBS);
    }
    println!("load average at end: {}", load_avg());
}
```
`sync/src/bin/y03_barrier.rs`:
```rust
// Barrier: no thread starts phase k+1 before every thread has finished phase k.
use std::sync::{Arc, Barrier, Mutex};
use std::thread;
use std::time::{Duration, Instant};
fn main() {
    let n = 4;
    let phases = 3;
    let barrier = Arc::new(Barrier::new(n));
    let log = Arc::new(Mutex::new(Vec::<(usize, usize, &'static str, Duration)>::new())); // (phase, thread, event, time)
    let t0 = Instant::now();
    let hs: Vec<_> = (0..n).map(|id| { let (b, log) = (barrier.clone(), log.clone()); thread::spawn(move || {
        for p in 0..phases {
            log.lock().unwrap().push((p, id, "start", t0.elapsed()));
            thread::sleep(Duration::from_millis(10 + 15 * ((id + p) % n) as u64)); // uneven work
            log.lock().unwrap().push((p, id, "end", t0.elapsed()));
            if b.wait().is_leader() { println!("phase {p}: leader is thread {id}, at {:?}", t0.elapsed()); }
        }
    }) }).collect();
    for h in hs { h.join().unwrap(); }
    let log = log.lock().unwrap();
    let mut violations = 0;
    for p in 1..phases {
        let last_end_prev = log.iter().filter(|e| e.0 == p - 1 && e.2 == "end").map(|e| e.3).max().unwrap();
        let first_start = log.iter().filter(|e| e.0 == p && e.2 == "start").map(|e| e.3).min().unwrap();
        if first_start < last_end_prev { violations += 1; }
        println!("phase {}: last end {:?} <= first start of phase {} {:?}", p - 1, last_end_prev, p, first_start);
    }
    println!("violations = {violations}");
}
```
`sync/src/bin/y04_condvar_queue.rs`:
```rust
// A bounded blocking queue from one Mutex and two Condvars.
use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
use std::sync::{Arc, Condvar, Mutex};
use std::thread;
struct Bounded<T> { q: Mutex<VecDeque<T>>, not_empty: Condvar, not_full: Condvar, cap: usize, max_seen: AtomicUsize, producer_waits: AtomicUsize }
impl<T> Bounded<T> {
    fn new(cap: usize) -> Self { Bounded { q: Mutex::new(VecDeque::with_capacity(cap)), not_empty: Condvar::new(), not_full: Condvar::new(), cap, max_seen: AtomicUsize::new(0), producer_waits: AtomicUsize::new(0) } }
    fn push(&self, v: T) {
        let mut q = self.q.lock().unwrap();
        if q.len() == self.cap { self.producer_waits.fetch_add(1, Relaxed); }
        q = self.not_full.wait_while(q, |q| q.len() == self.cap).unwrap();
        q.push_back(v);
        self.max_seen.fetch_max(q.len(), Relaxed);
        drop(q);
        self.not_empty.notify_one();
    }
    fn pop(&self) -> T {
        let mut q = self.not_empty.wait_while(self.q.lock().unwrap(), |q| q.is_empty()).unwrap();
        let v = q.pop_front().unwrap();
        drop(q);
        self.not_full.notify_one();
        v
    }
}
fn main() {
    let q = Arc::new(Bounded::<Option<u64>>::new(4));
    let producers: Vec<_> = (0..2).map(|p| { let q = q.clone(); thread::spawn(move || for i in 0..50_000u64 { q.push(Some(p * 1_000_000 + i)); }) }).collect();
    let consumers: Vec<_> = (0..2).map(|_| { let q = q.clone(); thread::spawn(move || { let (mut n, mut s) = (0u64, 0u64); while let Some(v) = q.pop() { n += 1; s += v; } (n, s) }) }).collect();
    for p in producers { p.join().unwrap(); }
    for _ in 0..2 { q.push(None); } // one stop marker per consumer
    let res: Vec<(u64, u64)> = consumers.into_iter().map(|c| c.join().unwrap()).collect();
    let expected: u64 = (0..50_000u64).sum::<u64>() * 2 + 1_000_000 * 50_000;
    println!("received {} items, sum ok = {}, max length seen = {}, producer waits = {}", res.iter().map(|r| r.0).sum::<u64>(), res.iter().map(|r| r.1).sum::<u64>() == expected, q.max_seen.load(Relaxed), q.producer_waits.load(Relaxed));
}
```
`sync/src/bin/y05_config_reload.rs`:
```rust
// Read-mostly configuration: RwLock<Config> held during work, RwLock<Arc<Config>> cloned out, ArcSwap.
use arc_swap::ArcSwap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::{Arc, RwLock};
use std::thread;
use std::time::{Duration, Instant};
use synclab::load_avg;
struct Config { version: u64, table: Vec<u64> }
impl Config { fn new(v: u64) -> Self { Config { version: v, table: vec![v; 4096] } } }
fn work(c: &Config) -> bool { // consistency check plus about a few µs of reading
    c.table.iter().all(|&x| x == c.version)
}
fn run(name: &str, read: Arc<dyn Fn() -> bool + Send + Sync>, write: Arc<dyn Fn(u64) -> Duration + Send + Sync>) {
    let stop = Arc::new(AtomicBool::new(false));
    let (reads, bad) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
    let readers: Vec<_> = (0..6).map(|_| { let (stop, reads, bad, read) = (stop.clone(), reads.clone(), bad.clone(), read.clone()); thread::spawn(move || while !stop.load(Relaxed) { if !read() { bad.fetch_add(1, Relaxed); } reads.fetch_add(1, Relaxed); }) }).collect();
    let t = Instant::now();
    let (mut updates, mut max_wait) = (0u64, Duration::ZERO);
    while t.elapsed() < Duration::from_secs(2) { updates += 1; max_wait = max_wait.max(write(updates)); thread::sleep(Duration::from_millis(1)); }
    stop.store(true, Relaxed);
    for r in readers { r.join().unwrap(); }
    println!("{name:<34} reads/s = {:>9.0}  updates = {:>4}  slowest writer wait = {:>8.3} ms  inconsistent reads = {}", reads.load(Relaxed) as f64 / 2.0, updates, max_wait.as_secs_f64() * 1e3, bad.load(Relaxed));
}
fn main() {
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        println!("round {round}");
        let a = Arc::new(RwLock::new(Config::new(0)));
        let (ra, wa) = (a.clone(), a.clone());
        run("RwLock<Config>, read guard held", Arc::new(move || work(&ra.read().unwrap())), Arc::new(move |v| { let t = Instant::now(); let mut g = wa.write().unwrap(); let w = t.elapsed(); *g = Config::new(v); w }));
        let b = Arc::new(RwLock::new(Arc::new(Config::new(0))));
        let (rb, wb) = (b.clone(), b.clone());
        run("RwLock<Arc<Config>>, Arc cloned", Arc::new(move || { let c = rb.read().unwrap().clone(); work(&c) }), Arc::new(move |v| { let new = Arc::new(Config::new(v)); let t = Instant::now(); let mut g = wb.write().unwrap(); let w = t.elapsed(); *g = new; w }));
        let c = Arc::new(ArcSwap::from_pointee(Config::new(0)));
        let (rc, wc) = (c.clone(), c.clone());
        run("ArcSwap<Config>, load()", Arc::new(move || work(&rc.load())), Arc::new(move |v| { let new = Arc::new(Config::new(v)); let t = Instant::now(); wc.store(new); t.elapsed() }));
    }
    println!("load average at end: {}", load_avg());
}
```
`sync/src/bin/y06_counters.rs`:
```rust
// 8 threads x 5,000,000 increments: Mutex, atomic, per-thread then merge; adjacent vs padded per-thread atomics.
use crossbeam_utils::CachePadded;
use std::sync::atomic::{AtomicU64, Ordering::Relaxed};
use std::sync::Mutex;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const T: usize = 8;
const N: u64 = 5_000_000;
fn main() {
    println!("load average at start: {}", load_avg());
    println!("size_of AtomicU64 = {}, CachePadded<AtomicU64> = {}", std::mem::size_of::<AtomicU64>(), std::mem::size_of::<CachePadded<AtomicU64>>());
    for round in 1..=3 {
        let m = Mutex::new(0u64); let t = Instant::now();
        thread::scope(|s| for _ in 0..T { s.spawn(|| for _ in 0..N { *m.lock().unwrap() += 1; }); });
        let a_mutex = t.elapsed(); assert_eq!(*m.lock().unwrap(), T as u64 * N);
        let a = AtomicU64::new(0); let t = Instant::now();
        thread::scope(|s| for _ in 0..T { s.spawn(|| for _ in 0..N { a.fetch_add(1, Relaxed); }); });
        let a_atomic = t.elapsed(); assert_eq!(a.load(Relaxed), T as u64 * N);
        let total = AtomicU64::new(0); let t = Instant::now();
        thread::scope(|s| for _ in 0..T { s.spawn(|| { let mut local = 0u64; for _ in 0..N { local = std::hint::black_box(local + 1); } total.fetch_add(local, Relaxed); }); });
        let a_local = t.elapsed(); assert_eq!(total.load(Relaxed), T as u64 * N);
        let slots: [AtomicU64; T] = std::array::from_fn(|_| AtomicU64::new(0)); let t = Instant::now();
        thread::scope(|s| for i in 0..T { let slot = &slots[i]; s.spawn(move || for _ in 0..N { slot.fetch_add(1, Relaxed); }); });
        let a_adjacent = t.elapsed();
        let padded: [CachePadded<AtomicU64>; T] = std::array::from_fn(|_| CachePadded::new(AtomicU64::new(0))); let t = Instant::now();
        thread::scope(|s| for i in 0..T { let slot = &padded[i]; s.spawn(move || for _ in 0..N { slot.fetch_add(1, Relaxed); }); });
        let a_padded = t.elapsed();
        println!("round {round}: Mutex<u64> {} | AtomicU64 shared {} | local + 1 merge {} | per-thread atomics adjacent {} | per-thread atomics CachePadded {}", ms(a_mutex), ms(a_atomic), ms(a_local), ms(a_adjacent), ms(a_padded));
    }
    println!("load average at end: {}", load_avg());
}
```
`sync/src/bin/y07_lock_kinds.rs`:
```rust
// Read-only access from 8 threads: std Mutex vs std RwLock vs parking_lot, short and long critical sections.
use std::collections::HashMap;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const T: usize = 8;
fn main() {
    println!("load average at start: {}", load_avg());
    let map: HashMap<u64, u64> = (0..1024).map(|i| (i, i * 2)).collect();
    let short_ops = 1_000_000u64; let long_ops = 5_000u64;
    for round in 1..=3 {
        let sm = std::sync::Mutex::new(map.clone()); let sr = std::sync::RwLock::new(map.clone());
        let pm = parking_lot::Mutex::new(map.clone()); let pr = parking_lot::RwLock::new(map.clone());
        macro_rules! bench { ($ops:expr, $body:expr) => {{ let body = $body; let t = Instant::now(); thread::scope(|s| for k in 0..T { s.spawn(move || { let mut acc = 0u64; for i in 0..$ops { acc = acc.wrapping_add(body(i + k as u64)); } std::hint::black_box(acc); }); }); t.elapsed() }}; }
        let short = [
            ("std Mutex", bench!(short_ops, |i: u64| *sm.lock().unwrap().get(&(i % 1024)).unwrap())),
            ("std RwLock", bench!(short_ops, |i: u64| *sr.read().unwrap().get(&(i % 1024)).unwrap())),
            ("parking_lot Mutex", bench!(short_ops, |i: u64| *pm.lock().get(&(i % 1024)).unwrap())),
            ("parking_lot RwLock", bench!(short_ops, |i: u64| *pr.read().get(&(i % 1024)).unwrap())),
        ];
        let long = [
            ("std Mutex", bench!(long_ops, |_i: u64| sm.lock().unwrap().values().sum::<u64>())),
            ("std RwLock", bench!(long_ops, |_i: u64| sr.read().unwrap().values().sum::<u64>())),
            ("parking_lot Mutex", bench!(long_ops, |_i: u64| pm.lock().values().sum::<u64>())),
            ("parking_lot RwLock", bench!(long_ops, |_i: u64| pr.read().values().sum::<u64>())),
        ];
        println!("round {round} short (1 lookup, 8 x {short_ops}): {}", short.iter().map(|(n, d)| format!("{n} {}", ms(*d))).collect::<Vec<_>>().join(" | "));
        println!("round {round} long (sum of 1024 values, 8 x {long_ops}): {}", long.iter().map(|(n, d)| format!("{n} {}", ms(*d))).collect::<Vec<_>>().join(" | "));
    }
    println!("load average at end: {}", load_avg());
}
```
`sync/src/bin/y08_sharded_map.rs`:
```rust
// 8 threads x 500,000 increments over 100,000 keys: one Mutex<HashMap>, 64 shards, DashMap.
use dashmap::DashMap;
use std::collections::HashMap;
use std::hash::{BuildHasher, RandomState};
use std::sync::Mutex;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
const T: u64 = 8; const OPS: u64 = 500_000; const KEYS: u64 = 100_000; const SHARDS: usize = 64;
fn key(t: u64, i: u64) -> u64 { (t * 7_919 + i * 104_729) % KEYS }
fn main() {
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        let one = Mutex::new(HashMap::<u64, u64>::new()); let t = Instant::now();
        thread::scope(|s| for th in 0..T { let one = &one; s.spawn(move || for i in 0..OPS { *one.lock().unwrap().entry(key(th, i)).or_insert(0) += 1; }); });
        let d_one = t.elapsed(); let sum_one: u64 = one.lock().unwrap().values().sum();
        let hasher = RandomState::new();
        let shards: Vec<Mutex<HashMap<u64, u64>>> = (0..SHARDS).map(|_| Mutex::new(HashMap::new())).collect(); let t = Instant::now();
        thread::scope(|s| for th in 0..T { let (shards, hasher) = (&shards, &hasher); s.spawn(move || for i in 0..OPS { let k = key(th, i); let idx = (hasher.hash_one(k) as usize) % SHARDS; *shards[idx].lock().unwrap().entry(k).or_insert(0) += 1; }); });
        let d_sharded = t.elapsed(); let sum_sh: u64 = shards.iter().map(|m| m.lock().unwrap().values().sum::<u64>()).sum();
        let dm: DashMap<u64, u64> = DashMap::new(); let t = Instant::now();
        thread::scope(|s| for th in 0..T { let dm = &dm; s.spawn(move || for i in 0..OPS { *dm.entry(key(th, i)).or_insert(0) += 1; }); });
        let d_dash = t.elapsed(); let sum_dm: u64 = dm.iter().map(|e| *e.value()).sum();
        assert!(sum_one == T * OPS && sum_sh == T * OPS && sum_dm == T * OPS);
        println!("round {round}: one Mutex<HashMap> {} | 64 x Mutex<HashMap> {} | DashMap (default shards) {}", ms(d_one), ms(d_sharded), ms(d_dash));
    }
    println!("load average at end: {}", load_avg());
}
```
`sync/src/bin/y09_lock_props.rs`:
```rust
// Sizes, poisoning and static construction of std and parking_lot locks.
use std::mem::size_of;
use std::sync::{Arc, Mutex};
use std::thread;
static STD_LOG: Mutex<Vec<String>> = Mutex::new(Vec::new());
static PL_LOG: parking_lot::Mutex<Vec<String>> = parking_lot::Mutex::new(Vec::new());
fn main() {
    println!("size_of: std Mutex<()> = {}, std Mutex<u64> = {}, std RwLock<()> = {}, std Condvar = {}", size_of::<std::sync::Mutex<()>>(), size_of::<std::sync::Mutex<u64>>(), size_of::<std::sync::RwLock<()>>(), size_of::<std::sync::Condvar>());
    println!("size_of: parking_lot Mutex<()> = {}, Mutex<u64> = {}, RwLock<()> = {}, Condvar = {}", size_of::<parking_lot::Mutex<()>>(), size_of::<parking_lot::Mutex<u64>>(), size_of::<parking_lot::RwLock<()>>(), size_of::<parking_lot::Condvar>());
    STD_LOG.lock().unwrap().push("static std Mutex::new is const".into());
    PL_LOG.lock().push("static parking_lot Mutex::new is const".into());
    println!("{:?} {:?}", STD_LOG.lock().unwrap(), PL_LOG.lock());
    let s = Arc::new(Mutex::new(vec![1, 2, 3]));
    let s2 = s.clone();
    let _ = thread::spawn(move || { let mut g = s2.lock().unwrap(); g.push(4); panic!("worker failed mid-update"); }).join();
    let poisoned = s.lock().is_err(); // the temporary guard is dropped at the end of this statement
    let data = s.lock().unwrap_or_else(|e| e.into_inner()).clone();
    println!("std Mutex after a panic while locked: lock() is_err = {poisoned}, data via into_inner = {data:?}");
    let p = Arc::new(parking_lot::Mutex::new(vec![1, 2, 3]));
    let p2 = p.clone();
    let _ = thread::spawn(move || { let mut g = p2.lock(); g.push(4); panic!("worker failed mid-update"); }).join();
    println!("parking_lot Mutex after a panic while locked: lock() returns the data = {:?}", *p.lock());
}
```
`sync/src/bin/y10_rayon.rs`:
```rust
// CPU-bound map-reduce over 20,000,000 items: sequential, rayon par_iter, manual thread::scope chunks.
use rayon::prelude::*;
use std::thread;
use std::time::Instant;
use synclab::{load_avg, ms};
fn f(x: u64) -> u64 { let mut h = x.wrapping_mul(0x9E3779B97F4A7C15); for _ in 0..16 { h ^= h >> 29; h = h.wrapping_mul(0xBF58476D1CE4E5B9); } h % 1000 }
fn main() {
    let n = 20_000_000u64;
    println!("rayon::current_num_threads() = {}, available_parallelism = {}", rayon::current_num_threads(), thread::available_parallelism().unwrap());
    println!("load average at start: {}", load_avg());
    for round in 1..=3 {
        let t = Instant::now(); let a: u64 = (0..n).map(f).sum(); let d_seq = t.elapsed();
        let t = Instant::now(); let b: u64 = (0..n).into_par_iter().map(f).sum(); let d_par = t.elapsed();
        let t = Instant::now();
        let k = thread::available_parallelism().unwrap().get() as u64; let chunk = n / k;
        let c: u64 = thread::scope(|s| { let hs: Vec<_> = (0..k).map(|i| s.spawn(move || { let end = if i == k - 1 { n } else { (i + 1) * chunk }; (i * chunk..end).map(f).sum::<u64>() })).collect(); hs.into_iter().map(|h| h.join().unwrap()).sum() });
        let d_scope = t.elapsed();
        assert!(a == b && b == c);
        println!("round {round}: sequential {} | rayon par_iter {} | thread::scope {} chunks {}", ms(d_seq), ms(d_par), k, ms(d_scope));
    }
    println!("load average at end: {}", load_avg());
}
```
`sync/src/bin/y11_spin_vs_block.rs`:
```rust
// A waiter that waits 1 s for a flag: busy spin, spin + yield, blocking recv. CPU time and wake-up delay.
use std::sync::atomic::{AtomicBool, Ordering::{Acquire, Release}};
use std::sync::{mpsc, Arc};
use std::thread;
use std::time::{Duration, Instant};
use synclab::{cpu_time, ms};
fn main() {
    for mode in ["spin_loop", "yield_now", "blocking recv"] {
        let flag = Arc::new(AtomicBool::new(false));
        let (tx, rx) = mpsc::channel::<Instant>();
        let c0 = cpu_time();
        let f2 = flag.clone();
        let m = mode.to_string();
        let waiter = thread::spawn(move || {
            let woke = match m.as_str() {
                "spin_loop" => { while !f2.load(Acquire) { std::hint::spin_loop(); } Instant::now() }
                "yield_now" => { while !f2.load(Acquire) { thread::yield_now(); } Instant::now() }
                _ => { rx.recv().unwrap(); Instant::now() }
            };
            woke
        });
        thread::sleep(Duration::from_secs(1));
        let set = Instant::now();
        flag.store(true, Release);
        let _ = tx.send(set); // spinning waiters never read the channel
        let woke = waiter.join().unwrap();
        let cpu = cpu_time() - c0;
        println!("{mode:<14}: CPU time used while waiting 1 s = {:>8}, wake-up delay = {:?}", ms(cpu), woke.saturating_duration_since(set));
    }
}
```
`sync/src/bin/y12_parallelism.rs`:
```rust
fn main() {
    println!("available_parallelism = {}, rayon threads = {}", std::thread::available_parallelism().unwrap(), rayon::current_num_threads());
    let q = std::fs::read_to_string("/sys/fs/cgroup/cpu.max").unwrap_or_else(|_| "n/a".into());
    let s = std::fs::read_to_string("/sys/fs/cgroup/cpuset.cpus.effective").unwrap_or_else(|_| "n/a".into());
    println!("cgroup cpu.max = {} | cpuset.cpus.effective = {}", q.trim(), s.trim());
}
```
`sync/src/bin/y13_callback_deadlock.rs`:
```rust
// Calling user code while holding a lock: a callback that locks the same Mutex never returns.
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Duration;
struct Registry { names: Mutex<Vec<String>> }
impl Registry {
    fn add(&self, n: &str) { self.names.lock().unwrap().push(n.to_string()); }
    fn for_each_locked(&self, mut f: impl FnMut(&str)) { for n in self.names.lock().unwrap().iter() { f(n); } }
    fn for_each_snapshot(&self, mut f: impl FnMut(&str)) { let snap = self.names.lock().unwrap().clone(); for n in &snap { f(n); } }
    fn try_lock_state(&self) -> &'static str { match self.names.try_lock() { Ok(_) => "free", Err(std::sync::TryLockError::WouldBlock) => "WouldBlock (held by this same call chain)", Err(_) => "poisoned" } }
}
fn run(name: &str, snapshot: bool) {
    let r = Arc::new(Registry { names: Mutex::new(vec!["a".into(), "b".into()]) });
    let (tx, rx) = mpsc::channel();
    let r2 = r.clone();
    thread::spawn(move || {
        let cb = |n: &str| { if n == "a" { eprintln!("  inside the callback, try_lock says: {}", r2.try_lock_state()); r2.add("a-copy"); } };
        if snapshot { r2.for_each_snapshot(cb) } else { r2.for_each_locked(cb) }
        tx.send(()).unwrap();
    });
    match rx.recv_timeout(Duration::from_secs(2)) {
        Ok(()) => println!("{name}: finished, names = {:?}", r.names.lock().unwrap()),
        Err(_) => println!("{name}: no progress after 2 s (the thread is stuck in lock())"),
    }
}
fn main() { run("callback under the lock", false); run("callback on a snapshot", true); }
```
`sync/src/bin/y15_semaphore.rs`:
```rust
// 100 "requests" of 50 ms: no limit, Semaphore(10), buffer_unordered(10), JoinSet with a cap of 10.
use futures::stream::{self, StreamExt};
use std::sync::atomic::{AtomicUsize, Ordering::SeqCst};
use std::sync::Arc;
use std::time::{Duration, Instant};
use tokio::sync::Semaphore;
use tokio::task::JoinSet;
struct Gauge { now: AtomicUsize, max: AtomicUsize }
impl Gauge { fn new() -> Arc<Self> { Arc::new(Gauge { now: AtomicUsize::new(0), max: AtomicUsize::new(0) }) } }
async fn request(g: Arc<Gauge>) { let n = g.now.fetch_add(1, SeqCst) + 1; g.max.fetch_max(n, SeqCst); tokio::time::sleep(Duration::from_millis(50)).await; g.now.fetch_sub(1, SeqCst); }
#[tokio::main]
async fn main() {
    let g = Gauge::new(); let t = Instant::now();
    let hs: Vec<_> = (0..100).map(|_| tokio::spawn(request(g.clone()))).collect();
    for h in hs { h.await.unwrap(); }
    println!("no limit            : max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
    let g = Gauge::new(); let sem = Arc::new(Semaphore::new(10)); let t = Instant::now();
    let mut hs = Vec::new();
    for _ in 0..100 { let permit = sem.clone().acquire_owned().await.unwrap(); let g = g.clone(); hs.push(tokio::spawn(async move { request(g).await; drop(permit); })); }
    for h in hs { h.await.unwrap(); }
    println!("Semaphore(10)       : max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
    let g = Gauge::new(); let t = Instant::now();
    stream::iter(0..100).map(|_| request(g.clone())).buffer_unordered(10).collect::<Vec<()>>().await;
    println!("buffer_unordered(10): max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
    let g = Gauge::new(); let t = Instant::now(); let mut set = JoinSet::new();
    for _ in 0..100 { while set.len() >= 10 { set.join_next().await.unwrap().unwrap(); } set.spawn(request(g.clone())); }
    while let Some(r) = set.join_next().await { r.unwrap(); }
    println!("JoinSet, cap of 10  : max in flight = {:>3}, total = {:?}", g.max.load(SeqCst), t.elapsed());
}
```
`sync/src/bin/y16_notify.rs`:
```rust
// A wake-up sent before anyone waits: std Condvar loses it, tokio Notify::notify_one keeps one permit.
use std::sync::{Arc, Condvar, Mutex};
use std::time::Duration;
use tokio::sync::Notify;
use tokio::time::timeout;
#[tokio::main(flavor = "current_thread")]
async fn main() {
    let pair = (Mutex::new(false), Condvar::new());
    pair.1.notify_one(); // nobody waits yet
    let (_g, r) = pair.1.wait_timeout(pair.0.lock().unwrap(), Duration::from_millis(300)).unwrap();
    println!("std Condvar: notify_one before wait, then wait_timeout(300 ms) -> timed_out = {}", r.timed_out());
    let state = Arc::new((Mutex::new(false), Condvar::new()));
    *state.0.lock().unwrap() = true; state.1.notify_one();
    let (_g, r) = state.1.wait_timeout_while(state.0.lock().unwrap(), Duration::from_millis(300), |ready| !*ready).unwrap();
    println!("std Condvar with a flag: wait_timeout_while(!ready) -> timed_out = {}", r.timed_out());
    let n = Notify::new();
    n.notify_one();
    println!("tokio Notify: notify_one before notified().await -> {:?}", timeout(Duration::from_millis(300), n.notified()).await.map(|_| "woke at once"));
    let n = Notify::new();
    n.notify_one(); n.notify_one();
    let first = timeout(Duration::from_millis(300), n.notified()).await.is_ok();
    let second = timeout(Duration::from_millis(300), n.notified()).await.is_ok();
    println!("tokio Notify: two notify_one, then two waits -> first woke = {first}, second woke = {second}");
    let n = Notify::new();
    n.notify_waiters();
    println!("tokio Notify: notify_waiters before notified().await -> {:?}", timeout(Duration::from_millis(300), n.notified()).await.map(|_| "woke").map_err(|_| "timed out"));
}
```
`sync/src/bin/y17_shutdown.rs`:
```rust
// Graceful shutdown: Ctrl-C (SIGINT) -> CancellationToken -> workers clean up -> TaskTracker waits.
use std::time::{Duration, Instant};
use tokio_util::sync::CancellationToken;
use tokio_util::task::TaskTracker;
#[tokio::main]
async fn main() {
    let t0 = Instant::now();
    let at = move || format!("{:>5} ms", t0.elapsed().as_millis());
    let token = CancellationToken::new();
    let tracker = TaskTracker::new();
    for id in 0..3 {
        let token = token.child_token();
        tracker.spawn(async move {
            let mut ticks = 0u32;
            loop {
                tokio::select! {
                    _ = token.cancelled() => break,
                    _ = tokio::time::sleep(Duration::from_millis(100)) => ticks += 1,
                }
            }
            tokio::time::sleep(Duration::from_millis(50 * (id + 1))).await; // flush buffers, close connections
            println!("{} worker {id} stopped after {ticks} ticks", at());
        });
    }
    tracker.close();
    println!("{} running; waiting for SIGINT", at());
    tokio::signal::ctrl_c().await.unwrap();
    println!("{} SIGINT received: cancelling", at());
    token.cancel();
    match tokio::time::timeout(Duration::from_secs(5), tracker.wait()).await {
        Ok(()) => println!("{} all {} tasks finished; exiting", at(), 3),
        Err(_) => println!("{} timed out waiting for tasks", at()),
    }
}
```
`sync/src/bin/y18_actor.rs`:
```rust
// One task owns the state (actor) vs Arc<std Mutex> vs Arc<tokio Mutex>: 100 tasks x 1,000 increments.
use std::collections::HashMap;
use std::sync::Arc;
use std::time::Instant;
use tokio::sync::{mpsc, oneshot};
enum Cmd { Incr(u32), Get(u32, oneshot::Sender<u64>) }
async fn actor(mut rx: mpsc::Receiver<Cmd>) { let mut counts: HashMap<u32, u64> = HashMap::new(); while let Some(cmd) = rx.recv().await { match cmd { Cmd::Incr(k) => *counts.entry(k).or_insert(0) += 1, Cmd::Get(k, reply) => { let _ = reply.send(*counts.get(&k).unwrap_or(&0)); } } } }
#[tokio::main]
async fn main() {
    for round in 1..=3 {
        let (tx, rx) = mpsc::channel::<Cmd>(1024);
        let owner = tokio::spawn(actor(rx));
        let t = Instant::now();
        let hs: Vec<_> = (0..100).map(|i| { let tx = tx.clone(); tokio::spawn(async move { for j in 0..1000u32 { tx.send(Cmd::Incr((i * 1000 + j) % 10)).await.unwrap(); } }) }).collect();
        for h in hs { h.await.unwrap(); }
        let mut total = 0;
        for k in 0..10 { let (rtx, rrx) = oneshot::channel(); tx.send(Cmd::Get(k, rtx)).await.unwrap(); total += rrx.await.unwrap(); }
        let d_actor = t.elapsed(); drop(tx); owner.await.unwrap();
        let m = Arc::new(std::sync::Mutex::new(HashMap::<u32, u64>::new())); let t = Instant::now();
        let hs: Vec<_> = (0..100).map(|i| { let m = m.clone(); tokio::spawn(async move { for j in 0..1000u32 { *m.lock().unwrap().entry((i * 1000 + j) % 10).or_insert(0) += 1; } }) }).collect();
        for h in hs { h.await.unwrap(); }
        let total_std: u64 = m.lock().unwrap().values().sum(); let d_std = t.elapsed();
        let m = Arc::new(tokio::sync::Mutex::new(HashMap::<u32, u64>::new())); let t = Instant::now();
        let hs: Vec<_> = (0..100).map(|i| { let m = m.clone(); tokio::spawn(async move { for j in 0..1000u32 { *m.lock().await.entry((i * 1000 + j) % 10).or_insert(0) += 1; } }) }).collect();
        for h in hs { h.await.unwrap(); }
        let total_tokio: u64 = m.lock().await.values().sum(); let d_tokio = t.elapsed();
        println!("round {round}: actor {:?} (total {total}) | std Mutex {:?} (total {total_std}) | tokio Mutex {:?} (total {total_tokio})", d_actor, d_std, d_tokio);
    }
}
```
`sync/src/bin/y19_rwlock_order.rs`:
```rust
// Reader A holds the lock, writer W queues at 50 ms, reader B asks at 100 ms: who goes first?
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
fn main() {
    // std::sync::RwLock with OS threads
    let lock = Arc::new(std::sync::RwLock::new(0u32));
    let log = Arc::new(Mutex::new(Vec::<String>::new()));
    let t0 = Instant::now();
    let a = { let (l, log) = (lock.clone(), log.clone()); std::thread::spawn(move || { let _g = l.read().unwrap(); log.lock().unwrap().push(format!("{:>4} ms A got read", t0.elapsed().as_millis())); std::thread::sleep(Duration::from_millis(300)); log.lock().unwrap().push(format!("{:>4} ms A releases", t0.elapsed().as_millis())); }) };
    std::thread::sleep(Duration::from_millis(50));
    let w = { let (l, log) = (lock.clone(), log.clone()); std::thread::spawn(move || { let mut g = l.write().unwrap(); log.lock().unwrap().push(format!("{:>4} ms W got write", t0.elapsed().as_millis())); *g += 1; std::thread::sleep(Duration::from_millis(100)); }) };
    std::thread::sleep(Duration::from_millis(50));
    let try_b = lock.try_read().is_ok();
    let b = { let (l, log) = (lock.clone(), log.clone()); std::thread::spawn(move || { let _g = l.read().unwrap(); log.lock().unwrap().push(format!("{:>4} ms B got read", t0.elapsed().as_millis())); }) };
    for h in [a, w, b] { h.join().unwrap(); }
    println!("std::sync::RwLock (Linux futex): try_read while W waits = {try_b}"); for l in log.lock().unwrap().iter() { println!("  {l}"); }
    // tokio::sync::RwLock with tasks
    let rt = tokio::runtime::Builder::new_multi_thread().enable_all().build().unwrap();
    rt.block_on(async {
        let lock = Arc::new(tokio::sync::RwLock::new(0u32));
        let log = Arc::new(Mutex::new(Vec::<String>::new()));
        let t0 = Instant::now();
        let a = { let (l, log) = (lock.clone(), log.clone()); tokio::spawn(async move { let _g = l.read().await; log.lock().unwrap().push(format!("{:>4} ms A got read", t0.elapsed().as_millis())); tokio::time::sleep(Duration::from_millis(300)).await; log.lock().unwrap().push(format!("{:>4} ms A releases", t0.elapsed().as_millis())); }) };
        tokio::time::sleep(Duration::from_millis(50)).await;
        let w = { let (l, log) = (lock.clone(), log.clone()); tokio::spawn(async move { let mut g = l.write().await; log.lock().unwrap().push(format!("{:>4} ms W got write", t0.elapsed().as_millis())); *g += 1; tokio::time::sleep(Duration::from_millis(100)).await; }) };
        tokio::time::sleep(Duration::from_millis(50)).await;
        let try_b = lock.try_read().is_ok();
        let b = { let (l, log) = (lock.clone(), log.clone()); tokio::spawn(async move { let _g = l.read().await; log.lock().unwrap().push(format!("{:>4} ms B got read", t0.elapsed().as_millis())); }) };
        for h in [a, w, b] { h.await.unwrap(); }
        println!("tokio::sync::RwLock: try_read while W waits = {try_b}"); for l in log.lock().unwrap().iter() { println!("  {l}"); }
    });
}
```
`sync/src/bin/y20_interval.rs`:
```rust
// interval(100 ms) after a 350 ms stall, with each MissedTickBehavior; paused clock, so times are exact.
use std::time::Duration;
use tokio::time::{self, Instant, MissedTickBehavior};
#[tokio::main(flavor = "current_thread", start_paused = true)]
async fn main() {
    for b in [MissedTickBehavior::Burst, MissedTickBehavior::Delay, MissedTickBehavior::Skip] {
        let start = Instant::now();
        let mut iv = time::interval(Duration::from_millis(100));
        iv.set_missed_tick_behavior(b);
        iv.tick().await; // the first tick completes at once
        time::sleep(Duration::from_millis(350)).await; // the task is busy elsewhere
        let mut at = Vec::new();
        for _ in 0..5 { iv.tick().await; at.push(start.elapsed().as_millis()); }
        println!("{b:?}: ticks after a 350 ms stall at {at:?} ms");
    }
}
```
`sync/src/bin/y21_block_in_place.rs`:
```rust
fn main() {
    let rt = tokio::runtime::Builder::new_multi_thread().worker_threads(2).enable_all().build().unwrap();
    rt.block_on(async { let v = tokio::task::block_in_place(|| { std::thread::sleep(std::time::Duration::from_millis(10)); 7 }); println!("multi_thread runtime: block_in_place returned {v}"); });
    let rt = tokio::runtime::Builder::new_current_thread().enable_all().build().unwrap();
    let r = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| rt.block_on(async { tokio::task::block_in_place(|| 7) })));
    println!("current_thread runtime: block_in_place panicked = {}", r.is_err());
}
```
`sync/src/bin/y22_instrument.rs`:
```rust
// Spans do not follow tokio::spawn by themselves; .instrument(span) attaches one.
use tracing::{info, info_span, Instrument};
#[tokio::main]
async fn main() {
    tracing_subscriber::fmt().with_target(false).without_time().with_ansi(false).init();
    let span = info_span!("request", id = 7);
    let _entered = span.enter();
    info!("handler started");
    tokio::spawn(async { info!("spawned without instrument") }).await.unwrap();
    tokio::spawn(async { info!("spawned with .instrument(Span::current())") }.instrument(tracing::Span::current())).await.unwrap();
    tokio::spawn(async { info!("spawned with its own child span") }.instrument(info_span!("db_query", table = "orders"))).await.unwrap();
}
```
`sync/static_init_ok.rs`:
```rust
use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, OnceLock, RwLock};
static LOG: Mutex<Vec<String>> = Mutex::new(Vec::new());
static FLAG: RwLock<Option<String>> = RwLock::new(None);
static TABLE: LazyLock<HashMap<&'static str, u32>> = LazyLock::new(|| HashMap::from([("a", 1), ("b", 2)]));
static CONFIG: OnceLock<String> = OnceLock::new();
fn main() {
    LOG.lock().unwrap().push("ok".into());
    *FLAG.write().unwrap() = Some("on".into());
    CONFIG.get_or_init(|| "from env".into());
    println!("{:?} {:?} {:?} {:?}", LOG.lock().unwrap(), FLAG.read().unwrap(), TABLE.get("b"), CONFIG.get());
}
```
`sync/static_init_bad.rs`:
```rust
use std::collections::HashMap;
use std::sync::Mutex;
static TABLE: Mutex<HashMap<String, u32>> = Mutex::new(HashMap::new());
fn main() { TABLE.lock().unwrap().insert("a".into(), 1); }
```
`sync/run_sync_det.sh`:
```sh
set -u
cd /lab
for b in y09_lock_props y13_callback_deadlock y16_notify y19_rwlock_order y20_interval y21_block_in_place y22_instrument y15_semaphore; do echo "=== $b"; ./target/release/$b 2>&1 | grep -v "^note: run with"; echo "exit=$?"; done
echo "=== y01_queue_growth"; for m in unbounded bounded; do ./target/release/y01_queue_growth $m; done
echo "=== y11_spin_vs_block"; ./target/release/y11_spin_vs_block
echo "=== static init"; rustc --edition 2024 -o /tmp/si static_init_ok.rs 2>&1 | grep -E "^error" -A3; /tmp/si; rustc --edition 2024 -o /tmp/sb static_init_bad.rs 2>&1 | grep -E "^error|-->|= note|help" | head -8
```
`sync/run_y17.sh`:
```sh
set -u
cd /lab
./target/release/y17_shutdown &
pid=$!
sleep 1
kill -INT "$pid"
wait "$pid"
echo "exit=$?"
```
`sync/run_sync_time.sh`:
```sh
set -u
cd /lab
cargo build --release -q --bin y11_spin_vs_block 2>&1 | grep -E "^error" -A5
echo "=== y11_spin_vs_block"; ./target/release/y11_spin_vs_block
for b in y06_counters y07_lock_kinds y08_sharded_map y02_worker_pool y10_rayon y05_config_reload y18_actor; do echo "=== $b"; ./target/release/$b; done
```
`sync/run_sync_repeat.sh`:
```sh
set -u
cd /lab
for pass in 2 3; do
  for b in y06_counters y07_lock_kinds y08_sharded_map y02_worker_pool y10_rayon y05_config_reload y18_actor y11_spin_vs_block; do echo "=== pass $pass $b"; ./target/release/$b; done
done
```
The x86-64 quiet pass (§4.2) added two files: `build_sync.sh`, run once in `rustlab-bp:1` with the crates.io cache volume mounted, and `run_quiet_pass.ps1`, run in PowerShell on the Windows host.
`sync/build_sync.sh`:
```sh
set -u
cd /lab
# Pin the crate versions of the 2026-12-01 lab (front-matter of synchronization-patterns-deep-dive.md), then build every binary.
[ -f Cargo.lock ] || cargo generate-lockfile -q
for p in tokio@1.54.1 tokio-util@0.7.20 futures@0.3.34 rayon@1.12.0 crossbeam-channel@0.5.17 crossbeam-utils@0.8.23 parking_lot@0.13@0.13.0 arc-swap@1.9.5 dashmap@6.2.1 tracing@0.1.44 tracing-subscriber@0.3.23; do
  cargo update -q -p ${p%@*} --precise ${p##*@} 2>&1 | grep -E "^error" -A3
done
cargo tree -q --depth 1 | sed 1d
cargo build --release 2>&1 | grep -E "^(error|warning: unused)|Finished" | head -20
ls target/release | grep -E '^y[0-9]+_[a-z_]+$' | tr '\n' ' '; echo
```
`sync/run_quiet_pass.ps1`:
```powershell
# T-79 quiet pass: the three timing passes of synchronization-patterns-deep-dive.md §4.2 on this Windows machine,
# in rustlab-bp:1 (linux/amd64, Docker Desktop's WSL 2 VM), then aggregate.py and paired_wins.py.
# Each pass starts only when the VM's one-minute load average is below -MaxLoad AND the Windows-side CPU use,
# averaged over 10 s, is below -MaxHostCpu (the VM's load average does not see Windows processes).
# --cpuset-cpus=0-7 gives the container 8 CPUs, as on the 8-CPU macOS lab, so y10 and rayon use 8 threads
# and the parsers' "thread::scope 8 chunks" pattern matches; the other programs use 8 threads by design.
# -Smoke runs the same steps on ..\sync-smoke (tiny counts) with no gate, to check that everything runs.
param([double]$MaxLoad = 3.0, [double]$MaxHostCpu = 15, [switch]$Smoke)
$dir = if ($Smoke) { Join-Path (Split-Path $PSScriptRoot) 'sync-smoke' } else { $PSScriptRoot }
$py = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
function Get-VmLoad { (docker run --rm --network none debian:trixie-slim cat /proc/loadavg).Trim() }
function Get-HostCpu {
  $s = 1..5 | ForEach-Object { (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime; Start-Sleep 2 }
  [math]::Round(($s | Measure-Object -Average).Average, 1)
}
function Wait-Quiet {
  while ($true) {
    $load = Get-VmLoad; $cpu = Get-HostCpu; $one = [double]($load.Split(' ')[0])
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') VM load averages: $(($load.Split(' ')[0..2]) -join ' '); Windows CPU (10 s average): $cpu%"
    if ($Smoke -or ($one -lt $MaxLoad -and $cpu -lt $MaxHostCpu)) { return $line }
    Write-Host "waiting for a quiet machine: $line"; Start-Sleep 30
  }
}
function Invoke-Pass([string]$script, [string]$out) {
  $head = Wait-Quiet
  $t = Get-Date
  $body = docker run --rm --network none -e CARGO_NET_OFFLINE=true --cpuset-cpus=0-7 -v rustlab-cargo:/usr/local/cargo/registry -v "${dir}:/lab" -w /lab rustlab-bp:1 sh $script 2>&1
  $tail = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') VM load averages: $((Get-VmLoad).Split(' ')[0..2] -join ' ') (pass took $([int]((Get-Date) - $t).TotalSeconds) s)"
  @($head) + $body + @($tail) | Set-Content -Encoding utf8NoBOM (Join-Path $dir $out)
}
$start = Get-Date
Invoke-Pass 'run_sync_time.sh' 'out_sync_time.txt'
Invoke-Pass 'run_sync_repeat.sh' 'out_sync_repeat.txt'
Push-Location $dir
try {
  & $py -I aggregate.py | Set-Content -Encoding utf8NoBOM out_aggregate.txt
  & $py -I paired_wins.py | Set-Content -Encoding utf8NoBOM out_paired_wins.txt
} finally { Pop-Location }
"quiet pass finished in $([int]((Get-Date) - $start).TotalSeconds) s; outputs in $dir (out_sync_time.txt, out_sync_repeat.txt, out_aggregate.txt, out_paired_wins.txt)"
```
</details>

<details><summary>Output of the programs not timed in rounds (`run_sync_det.sh`; `y03` and `y04` from its first pass; `y12` with the `docker run` limits shown; `y17` through `run_y17.sh`)</summary>

How this output was put together:
- The first pass of `run_sync_det.sh` began with `y03`, `y04` and `y09`. Its `y09` hung (two `lock()` calls in one statement), so the container was stopped after `=== y09_lock_props`; `y09` was fixed (the version shown above) and the script edited to start at `y09`, which is why that heading appears twice.
- In the second pass, `y11` panicked with `SendError`, because for the spinning modes nobody reads the channel; `let _ = tx.send(set)` fixed it (the version shown), and its results come from `run_sync_time.sh`, in the timing block below.
- `y12` ran once per limit: `docker run --rm -v "$PWD:/lab" -w /lab rustlab-bp:1 ./target/release/y12_parallelism`, then the same with `--cpus=2`, `--cpuset-cpus=0,1` and `--cpus=1.5`.
- An `exit=` line printed after a `grep` pipe is the status of `grep`, not of the program.

```text
=== y03_barrier
phase 0: leader is thread 3, at 56.446013ms
phase 1: leader is thread 2, at 112.397605ms
phase 2: leader is thread 1, at 167.642692ms
phase 0: last end 56.283303ms <= first start of phase 1 56.684932ms
phase 1: last end 112.366897ms <= first start of phase 2 112.561648ms
violations = 0
exit=0
=== y04_condvar_queue
received 100000 items, sum ok = true, max length seen = 4, producer waits = 22811
exit=0
=== y09_lock_props
=== y09_lock_props
size_of: std Mutex<()> = 8, std Mutex<u64> = 16, std RwLock<()> = 12, std Condvar = 4
size_of: parking_lot Mutex<()> = 1, Mutex<u64> = 16, RwLock<()> = 8, Condvar = 8
["static std Mutex::new is const"] ["static parking_lot Mutex::new is const"]

thread '<unnamed>' (33) panicked at src/bin/y09_lock_props.rs:15:80:
worker failed mid-update
std Mutex after a panic while locked: lock() is_err = true, data via into_inner = [1, 2, 3, 4]

thread '<unnamed>' (35) panicked at src/bin/y09_lock_props.rs:21:71:
worker failed mid-update
parking_lot Mutex after a panic while locked: lock() returns the data = [1, 2, 3, 4]
exit=0
=== y13_callback_deadlock
  inside the callback, try_lock says: WouldBlock (held by this same call chain)
callback under the lock: no progress after 2 s (the thread is stuck in lock())
  inside the callback, try_lock says: free
callback on a snapshot: finished, names = ["a", "b", "a-copy"]
exit=0
=== y16_notify
std Condvar: notify_one before wait, then wait_timeout(300 ms) -> timed_out = true
std Condvar with a flag: wait_timeout_while(!ready) -> timed_out = false
tokio Notify: notify_one before notified().await -> Ok("woke at once")
tokio Notify: two notify_one, then two waits -> first woke = true, second woke = false
tokio Notify: notify_waiters before notified().await -> Err("timed out")
exit=0
=== y19_rwlock_order
std::sync::RwLock (Linux futex): try_read while W waits = false
     0 ms A got read
   306 ms A releases
   307 ms W got write
   408 ms B got read
tokio::sync::RwLock: try_read while W waits = false
     0 ms A got read
   308 ms A releases
   308 ms W got write
   415 ms B got read
exit=0
=== y20_interval
Burst: ticks after a 350 ms stall at [350, 350, 350, 400, 500] ms
Delay: ticks after a 350 ms stall at [350, 450, 550, 650, 750] ms
Skip: ticks after a 350 ms stall at [350, 400, 500, 600, 700] ms
exit=0
=== y21_block_in_place
multi_thread runtime: block_in_place returned 7

thread 'main' (57) panicked at src/bin/y21_block_in_place.rs:5:90:
can call blocking only when running on the multi-threaded runtime
current_thread runtime: block_in_place panicked = true
exit=0
=== y22_instrument
 INFO request{id=7}: handler started
 INFO spawned without instrument
 INFO request{id=7}: spawned with .instrument(Span::current())
 INFO request{id=7}:db_query{table="orders"}: spawned with its own child span
exit=0
=== y15_semaphore
no limit            : max in flight = 100, total = 53.936322ms
Semaphore(10)       : max in flight =  10, total = 569.659588ms
buffer_unordered(10): max in flight =  10, total = 556.936378ms
JoinSet, cap of 10  : max in flight =  10, total = 537.32587ms
exit=0
=== y01_queue_growth
unbounded: 200000 messages of 1 KiB, max queued = 195010, peak RSS grew by  201000 KiB, time 1005.1 ms
bounded  : 200000 messages of 1 KiB, max queued =     66, peak RSS grew by     292 KiB, time 1951.9 ms
=== y11_spin_vs_block

thread 'main' (85) panicked at src/bin/y11_spin_vs_block.rs:25:22:
called `Result::unwrap()` on an `Err` value: SendError { .. }
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
=== static init
["ok"] Some("on") Some(2) Some("from env")
error[E0015]: cannot call non-const associated function `HashMap::<String, u32>::new` in statics
 --> static_init_bad.rs:3:56
  = note: calls in statics are limited to constant functions, tuple structs and tuple variants
  = note: consider wrapping this expression in `std::sync::LazyLock::new(|| ...)`
error: aborting due to 1 previous error
=== y12 default
available_parallelism = 8, rayon threads = 8
cgroup cpu.max = max 100000 | cpuset.cpus.effective = 0-7
=== y12 --cpus=2
available_parallelism = 2, rayon threads = 2
cgroup cpu.max = 200000 100000 | cpuset.cpus.effective = 0-7
=== y12 --cpuset-cpus=0,1
available_parallelism = 2, rayon threads = 2
cgroup cpu.max = max 100000 | cpuset.cpus.effective = 0-1
=== y12 --cpus=1.5
available_parallelism = 1, rayon threads = 1
cgroup cpu.max = 150000 100000 | cpuset.cpus.effective = 0-7
=== y17 SIGINT after 1 s
    0 ms running; waiting for SIGINT
 1003 ms SIGINT received: cancelling
 1064 ms worker 0 stopped after 9 ticks
 1108 ms worker 1 stopped after 9 ticks
 1162 ms worker 2 stopped after 9 ticks
 1162 ms all 3 tasks finished; exiting
exit=0
```
</details>

<details><summary>Output of the timing programs, three passes</summary>

```text
 1:30  up 2 days, 16:26, 1 user, load averages: 12.72 14.04 13.95
=== y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 272.847µs
yield_now     : CPU time used while waiting 1 s = 1010.0 ms, wake-up delay = 3.222409ms
blocking recv : CPU time used while waiting 1 s =  10.0 ms, wake-up delay = 183.134µs
=== y06_counters
load average at start: 2.56 3.45 3.23
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 810.7 ms | AtomicU64 shared 355.8 ms | local + 1 merge 53.6 ms | per-thread atomics adjacent 283.7 ms | per-thread atomics CachePadded 171.2 ms
round 2: Mutex<u64> 980.4 ms | AtomicU64 shared 203.9 ms | local + 1 merge 16.9 ms | per-thread atomics adjacent 238.9 ms | per-thread atomics CachePadded 47.8 ms
round 3: Mutex<u64> 878.9 ms | AtomicU64 shared 343.8 ms | local + 1 merge 15.6 ms | per-thread atomics adjacent 299.7 ms | per-thread atomics CachePadded 63.2 ms
load average at end: 2.76 3.47 3.24
=== y07_lock_kinds
load average at start: 2.76 3.47 3.24
round 1 short (1 lookup, 8 x 1000000): std Mutex 350.8 ms | std RwLock 301.8 ms | parking_lot Mutex 275.9 ms | parking_lot RwLock 533.9 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 167.5 ms | std RwLock 34.7 ms | parking_lot Mutex 88.0 ms | parking_lot RwLock 22.2 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 197.4 ms | std RwLock 302.3 ms | parking_lot Mutex 227.6 ms | parking_lot RwLock 340.2 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 113.4 ms | std RwLock 203.2 ms | parking_lot Mutex 90.0 ms | parking_lot RwLock 93.5 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 273.7 ms | std RwLock 218.4 ms | parking_lot Mutex 274.9 ms | parking_lot RwLock 326.2 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 79.0 ms | std RwLock 30.0 ms | parking_lot Mutex 68.7 ms | parking_lot RwLock 50.3 ms
load average at end: 2.78 3.46 3.24
=== y08_sharded_map
load average at start: 2.78 3.46 3.24
round 1: one Mutex<HashMap> 520.4 ms | 64 x Mutex<HashMap> 293.8 ms | DashMap (default shards) 201.2 ms
round 2: one Mutex<HashMap> 646.7 ms | 64 x Mutex<HashMap> 426.6 ms | DashMap (default shards) 226.3 ms
round 3: one Mutex<HashMap> 267.8 ms | 64 x Mutex<HashMap> 376.3 ms | DashMap (default shards) 452.7 ms
load average at end: 3.28 3.56 3.27
=== y02_worker_pool
load average at start: 3.28 3.56 3.27
round 1 Arc<Mutex<Receiver>>  : 59.6 ms  jobs per worker [12815, 121525, 128812, 33223, 235252, 40590, 156007, 271776]
round 1 crossbeam unbounded    : 81.4 ms  jobs per worker [89666, 140841, 204110, 113301, 180587, 82779, 140319, 48397]
round 2 Arc<Mutex<Receiver>>  : 87.0 ms  jobs per worker [151755, 97663, 145136, 185749, 145519, 87428, 126636, 60114]
round 2 crossbeam unbounded    : 47.5 ms  jobs per worker [125057, 92698, 152056, 110215, 105453, 43089, 81834, 289598]
round 3 Arc<Mutex<Receiver>>  : 63.8 ms  jobs per worker [381410, 114545, 47648, 138758, 74810, 69423, 94319, 79087]
round 3 crossbeam unbounded    : 43.2 ms  jobs per worker [144461, 107659, 163422, 101141, 149839, 92165, 105085, 136228]
load average at end: 3.28 3.56 3.27
=== y10_rayon
rayon::current_num_threads() = 8, available_parallelism = 8
load average at start: 3.28 3.56 3.27
round 1: sequential 326.0 ms | rayon par_iter 73.4 ms | thread::scope 8 chunks 119.6 ms
round 2: sequential 220.5 ms | rayon par_iter 208.6 ms | thread::scope 8 chunks 253.5 ms
round 3: sequential 438.1 ms | rayon par_iter 81.1 ms | thread::scope 8 chunks 96.8 ms
load average at end: 3.28 3.56 3.27
=== y05_config_reload
load average at start: 3.28 3.56 3.27
round 1
RwLock<Config>, read guard held    reads/s =   1164910  updates =  426  slowest writer wait =   51.018 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1706444  updates =  858  slowest writer wait =    3.023 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1074684  updates =  725  slowest writer wait =  126.336 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1450818  updates =  401  slowest writer wait =   63.039 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1543990  updates =  966  slowest writer wait =   26.801 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =    981318  updates =  708  slowest writer wait =    2.373 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =    878952  updates =  198  slowest writer wait =   70.078 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1071086  updates =  931  slowest writer wait =    1.476 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1228164  updates =  726  slowest writer wait =   18.400 ms  inconsistent reads = 0
load average at end: 4.70 3.86 3.38
=== y18_actor
round 1: actor 22.397477ms (total 100000) | std Mutex 1.767253ms (total 100000) | tokio Mutex 20.20987ms (total 100000)
round 2: actor 119.305749ms (total 100000) | std Mutex 3.773019ms (total 100000) | tokio Mutex 13.053643ms (total 100000)
round 3: actor 104.347679ms (total 100000) | std Mutex 4.655312ms (total 100000) | tokio Mutex 28.17297ms (total 100000)
 1:31  up 2 days, 16:27, 1 user, load averages: 15.73 14.63 14.17
######## passes 2 and 3 (run_sync_repeat.sh)
=== pass 2 y06_counters
load average at start: 5.73 4.19 3.52
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 711.4 ms | AtomicU64 shared 302.1 ms | local + 1 merge 13.6 ms | per-thread atomics adjacent 262.7 ms | per-thread atomics CachePadded 74.5 ms
round 2: Mutex<u64> 592.7 ms | AtomicU64 shared 338.3 ms | local + 1 merge 8.1 ms | per-thread atomics adjacent 266.7 ms | per-thread atomics CachePadded 61.2 ms
round 3: Mutex<u64> 821.6 ms | AtomicU64 shared 428.7 ms | local + 1 merge 7.2 ms | per-thread atomics adjacent 235.0 ms | per-thread atomics CachePadded 38.5 ms
load average at end: 5.92 4.25 3.54
=== pass 2 y07_lock_kinds
load average at start: 5.92 4.25 3.54
round 1 short (1 lookup, 8 x 1000000): std Mutex 241.7 ms | std RwLock 429.1 ms | parking_lot Mutex 252.1 ms | parking_lot RwLock 423.2 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 59.5 ms | std RwLock 15.6 ms | parking_lot Mutex 67.8 ms | parking_lot RwLock 9.1 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 258.4 ms | std RwLock 387.4 ms | parking_lot Mutex 195.2 ms | parking_lot RwLock 372.9 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 51.8 ms | std RwLock 22.7 ms | parking_lot Mutex 71.3 ms | parking_lot RwLock 13.6 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 239.8 ms | std RwLock 489.4 ms | parking_lot Mutex 173.6 ms | parking_lot RwLock 491.0 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 40.9 ms | std RwLock 10.3 ms | parking_lot Mutex 53.8 ms | parking_lot RwLock 10.7 ms
load average at end: 5.60 4.22 3.53
=== pass 2 y08_sharded_map
load average at start: 5.60 4.22 3.53
round 1: one Mutex<HashMap> 414.5 ms | 64 x Mutex<HashMap> 130.7 ms | DashMap (default shards) 77.0 ms
round 2: one Mutex<HashMap> 353.1 ms | 64 x Mutex<HashMap> 268.8 ms | DashMap (default shards) 120.7 ms
round 3: one Mutex<HashMap> 412.0 ms | 64 x Mutex<HashMap> 113.6 ms | DashMap (default shards) 77.9 ms
load average at end: 5.60 4.22 3.53
=== pass 2 y02_worker_pool
load average at start: 5.60 4.22 3.53
round 1 Arc<Mutex<Receiver>>  : 85.5 ms  jobs per worker [94992, 95208, 156136, 81107, 152049, 182413, 144505, 93590]
round 1 crossbeam unbounded    : 34.9 ms  jobs per worker [165747, 118117, 140747, 157914, 98747, 59771, 145714, 113243]
round 2 Arc<Mutex<Receiver>>  : 45.2 ms  jobs per worker [93554, 142057, 80979, 178981, 170278, 82553, 165115, 86483]
round 2 crossbeam unbounded    : 33.7 ms  jobs per worker [92295, 229724, 125092, 134869, 58433, 96213, 118457, 144917]
round 3 Arc<Mutex<Receiver>>  : 45.3 ms  jobs per worker [82262, 99965, 262546, 79777, 108150, 133027, 183750, 50523]
round 3 crossbeam unbounded    : 43.8 ms  jobs per worker [215185, 105706, 112260, 139002, 139330, 91707, 107757, 89053]
load average at end: 5.60 4.22 3.53
=== pass 2 y10_rayon
rayon::current_num_threads() = 8, available_parallelism = 8
load average at start: 5.60 4.22 3.53
round 1: sequential 206.2 ms | rayon par_iter 50.2 ms | thread::scope 8 chunks 68.5 ms
round 2: sequential 245.7 ms | rayon par_iter 38.5 ms | thread::scope 8 chunks 55.6 ms
round 3: sequential 257.8 ms | rayon par_iter 54.5 ms | thread::scope 8 chunks 128.9 ms
load average at end: 5.87 4.30 3.56
=== pass 2 y05_config_reload
load average at start: 5.87 4.30 3.56
round 1
RwLock<Config>, read guard held    reads/s =   1813090  updates =  514  slowest writer wait =   18.425 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1985956  updates = 1079  slowest writer wait =    2.265 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   2268184  updates = 1142  slowest writer wait =   19.892 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   2121056  updates =  582  slowest writer wait =   13.599 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1979064  updates =  948  slowest writer wait =    1.030 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   2783882  updates =  857  slowest writer wait =    8.936 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   2155098  updates =  622  slowest writer wait =   18.244 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1694466  updates = 1001  slowest writer wait =   21.306 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1988120  updates = 1007  slowest writer wait =    2.587 ms  inconsistent reads = 0
load average at end: 7.49 4.74 3.72
=== pass 2 y18_actor
round 1: actor 22.694041ms (total 100000) | std Mutex 1.094641ms (total 100000) | tokio Mutex 12.160137ms (total 100000)
round 2: actor 12.572102ms (total 100000) | std Mutex 4.881239ms (total 100000) | tokio Mutex 11.198456ms (total 100000)
round 3: actor 134.222385ms (total 100000) | std Mutex 14.399711ms (total 100000) | tokio Mutex 18.7549ms (total 100000)
=== pass 2 y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 1.375µs
yield_now     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 583ns
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 221.92µs
=== pass 3 y06_counters
load average at start: 6.97 4.68 3.70
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 892.0 ms | AtomicU64 shared 526.6 ms | local + 1 merge 9.2 ms | per-thread atomics adjacent 301.5 ms | per-thread atomics CachePadded 45.5 ms
round 2: Mutex<u64> 971.0 ms | AtomicU64 shared 307.0 ms | local + 1 merge 6.3 ms | per-thread atomics adjacent 272.9 ms | per-thread atomics CachePadded 37.7 ms
round 3: Mutex<u64> 949.9 ms | AtomicU64 shared 306.9 ms | local + 1 merge 10.4 ms | per-thread atomics adjacent 216.6 ms | per-thread atomics CachePadded 25.7 ms
load average at end: 6.89 4.70 3.72
=== pass 3 y07_lock_kinds
load average at start: 6.89 4.70 3.72
round 1 short (1 lookup, 8 x 1000000): std Mutex 279.2 ms | std RwLock 450.6 ms | parking_lot Mutex 265.5 ms | parking_lot RwLock 412.4 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 52.8 ms | std RwLock 13.1 ms | parking_lot Mutex 60.5 ms | parking_lot RwLock 15.5 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 269.7 ms | std RwLock 325.1 ms | parking_lot Mutex 191.1 ms | parking_lot RwLock 339.4 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 72.2 ms | std RwLock 14.8 ms | parking_lot Mutex 108.5 ms | parking_lot RwLock 29.5 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 373.4 ms | std RwLock 363.5 ms | parking_lot Mutex 187.2 ms | parking_lot RwLock 309.7 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 80.0 ms | std RwLock 12.8 ms | parking_lot Mutex 112.8 ms | parking_lot RwLock 21.6 ms
load average at end: 6.90 4.74 3.73
=== pass 3 y08_sharded_map
load average at start: 6.90 4.74 3.73
round 1: one Mutex<HashMap> 374.2 ms | 64 x Mutex<HashMap> 301.9 ms | DashMap (default shards) 150.9 ms
round 2: one Mutex<HashMap> 313.0 ms | 64 x Mutex<HashMap> 299.4 ms | DashMap (default shards) 143.2 ms
round 3: one Mutex<HashMap> 279.2 ms | 64 x Mutex<HashMap> 102.0 ms | DashMap (default shards) 61.3 ms
load average at end: 6.90 4.74 3.73
=== pass 3 y02_worker_pool
load average at start: 6.90 4.74 3.73
round 1 Arc<Mutex<Receiver>>  : 73.9 ms  jobs per worker [141140, 91369, 260751, 120762, 123405, 97998, 113312, 51263]
round 1 crossbeam unbounded    : 40.0 ms  jobs per worker [175761, 103463, 53432, 99948, 112359, 163003, 87786, 204248]
round 2 Arc<Mutex<Receiver>>  : 53.9 ms  jobs per worker [80335, 228202, 90868, 156550, 86581, 146075, 142438, 68951]
round 2 crossbeam unbounded    : 34.8 ms  jobs per worker [155847, 81878, 207782, 109343, 76819, 150034, 125226, 93071]
round 3 Arc<Mutex<Receiver>>  : 71.7 ms  jobs per worker [88091, 155046, 180248, 150548, 82463, 102043, 137267, 104294]
round 3 crossbeam unbounded    : 40.6 ms  jobs per worker [121072, 200422, 103748, 77713, 101539, 98229, 184448, 112829]
load average at end: 6.90 4.74 3.73
=== pass 3 y10_rayon
rayon::current_num_threads() = 8, available_parallelism = 8
load average at start: 6.90 4.74 3.73
round 1: sequential 163.2 ms | rayon par_iter 44.7 ms | thread::scope 8 chunks 62.1 ms
round 2: sequential 161.6 ms | rayon par_iter 211.3 ms | thread::scope 8 chunks 97.1 ms
round 3: sequential 205.2 ms | rayon par_iter 51.7 ms | thread::scope 8 chunks 75.3 ms
load average at end: 7.23 4.84 3.77
=== pass 3 y05_config_reload
load average at start: 7.23 4.84 3.77
round 1
RwLock<Config>, read guard held    reads/s =   1622094  updates =  432  slowest writer wait =   21.013 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1376032  updates =  660  slowest writer wait =    0.871 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   2363932  updates =  988  slowest writer wait =   19.839 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1789821  updates =  450  slowest writer wait =  103.068 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1157335  updates =  647  slowest writer wait =   26.760 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   2043106  updates =  775  slowest writer wait =    0.173 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1628932  updates =  450  slowest writer wait =   18.953 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1328110  updates =  714  slowest writer wait =    3.489 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   2191757  updates =  614  slowest writer wait =    0.356 ms  inconsistent reads = 0
load average at end: 6.43 4.78 3.77
=== pass 3 y18_actor
round 1: actor 21.292729ms (total 100000) | std Mutex 1.660274ms (total 100000) | tokio Mutex 14.934802ms (total 100000)
round 2: actor 17.916721ms (total 100000) | std Mutex 4.223103ms (total 100000) | tokio Mutex 11.750839ms (total 100000)
round 3: actor 16.147154ms (total 100000) | std Mutex 4.140644ms (total 100000) | tokio Mutex 15.485894ms (total 100000)
=== pass 3 y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 500ns
yield_now     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 583ns
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 144.961µs
```

Aggregated over the nine rounds (three per pass) by `aggregate.py`, and compared round by round by `paired_wins.py`:

Both parsers read the `y18` times with their unit since 2026-12-02: Rust prints a `Duration` below 1 ms in µs (`155.132µs`), and the first version of the `y18` pattern, which expected `ms`, dropped such rounds without a message; a tiny-count test run on x86-64 kept 1 of 9. No arm64 `y18` time was below 1 ms (the smallest was 1.09 ms), so the arm64 results below are unchanged ✅[^lab] ✅[^x64].

`sync/aggregate.py`:
```text
# Minimum, median and maximum of every timing over all rounds of the three passes.
import re
import statistics as st

txt = open("out_sync_time.txt").read() + "\n" + open("out_sync_repeat.txt").read()


def stats(vals):
    v = sorted(vals)
    return f"n={len(v)} min={v[0]:.1f} median={st.median(v):.1f} max={v[-1]:.1f}"


agg = {}


def add(k, x):
    agg.setdefault(k, []).append(x)


for line in txt.splitlines():
    m = re.match(r"round \d: Mutex<u64> ([\d.]+) ms \| AtomicU64 shared ([\d.]+) ms \| local \+ 1 merge ([\d.]+) ms \| per-thread atomics adjacent ([\d.]+) ms \| per-thread atomics CachePadded ([\d.]+) ms", line)
    if m:
        for k, v in zip(["y06 Mutex<u64>", "y06 AtomicU64 shared", "y06 local+merge", "y06 adjacent", "y06 CachePadded"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (short|long) .*?: (.*)", line)
    if m:
        for part in m.group(2).split(" | "):
            n, v = part.rsplit(" ", 2)[0], part.rsplit(" ", 2)[1]
            add(f"y07 {m.group(1)} {n}", float(v))
    m = re.match(r"round \d: one Mutex<HashMap> ([\d.]+) ms \| 64 x Mutex<HashMap> ([\d.]+) ms \| DashMap \(default shards\) ([\d.]+) ms", line)
    if m:
        for k, v in zip(["y08 one Mutex", "y08 64 shards", "y08 DashMap"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (Arc<Mutex<Receiver>>|crossbeam unbounded)\s*: ([\d.]+) ms", line)
    if m:
        add("y02 " + m.group(1), float(m.group(2)))
    m = re.match(r"round \d: sequential ([\d.]+) ms \| rayon par_iter ([\d.]+) ms \| thread::scope 8 chunks ([\d.]+) ms", line)
    if m:
        for k, v in zip(["y10 sequential", "y10 rayon", "y10 scope"], m.groups()):
            add(k, float(v))
    m = re.match(r"(RwLock<Config>, read guard held|RwLock<Arc<Config>>, Arc cloned|ArcSwap<Config>, load\(\))\s+reads/s =\s+(\d+)\s+updates =\s+(\d+)\s+slowest writer wait =\s+([\d.]+) ms\s+inconsistent reads = (\d+)", line)
    if m:
        add("y05 reads/s " + m.group(1), float(m.group(2)))
        add("y05 updates " + m.group(1), float(m.group(3)))
        add("y05 maxwait " + m.group(1), float(m.group(4)))
        add("y05 bad " + m.group(1), float(m.group(5)))
    m = re.match(r"round \d: actor ([\d.]+)(ns|µs|ms|s) .*?std Mutex ([\d.]+)(ns|µs|ms|s) .*?tokio Mutex ([\d.]+)(ns|µs|ms|s) ", line)  # Duration Debug: µs below 1 ms
    if m:
        g = m.groups()
        for k, v, u in zip(["y18 actor", "y18 std Mutex", "y18 tokio Mutex"], g[0::2], g[1::2]):
            add(k, float(v) * {"ns": 1e-6, "µs": 1e-3, "ms": 1.0, "s": 1e3}[u])
    m = re.match(r"(spin_loop|yield_now|blocking recv)\s*: CPU time used while waiting 1 s =\s+([\d.]+) ms, wake-up delay = (.*)", line)
    if m:
        add("y11 cpu " + m.group(1), float(m.group(2)))
        add("y11 delay " + m.group(1) + " " + m.group(3), 0)
for k in agg:
    if k.startswith("y11 delay"):
        continue
    print(f"{k:<48} {stats(agg[k])}")
print("y11 delays:", [k[10:] for k in agg if k.startswith("y11 delay")])
```
`sync/paired_wins.py`:
```text
# Paired comparison: in how many of the nine rounds (3 passes x 3 rounds) was variant A faster than variant B?
import re

txt = open("out_sync_time.txt").read() + "\n" + open("out_sync_repeat.txt").read()
rounds = {}


def add(k, v):
    rounds.setdefault(k, []).append(v)


for line in txt.splitlines():
    m = re.match(r"round \d: Mutex<u64> ([\d.]+) ms \| AtomicU64 shared ([\d.]+) ms \| local \+ 1 merge ([\d.]+) ms \| per-thread atomics adjacent ([\d.]+) ms \| per-thread atomics CachePadded ([\d.]+) ms", line)
    if m:
        for k, v in zip(["mutex", "atomic", "local", "adjacent", "padded"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (short|long) .*?: (.*)", line)
    if m:
        for part in m.group(2).split(" | "):
            name, val = part.rsplit(" ", 2)[0], part.rsplit(" ", 2)[1]
            add(f"{m.group(1)} {name}", float(val))
    m = re.match(r"round \d: one Mutex<HashMap> ([\d.]+) ms \| 64 x Mutex<HashMap> ([\d.]+) ms \| DashMap \(default shards\) ([\d.]+) ms", line)
    if m:
        for k, v in zip(["one lock", "64 shards", "dashmap"], m.groups()):
            add(k, float(v))
    m = re.match(r"round \d (Arc<Mutex<Receiver>>|crossbeam unbounded)\s*: ([\d.]+) ms", line)
    if m:
        add(m.group(1), float(m.group(2)))
    m = re.match(r"round \d: sequential ([\d.]+) ms \| rayon par_iter ([\d.]+) ms \| thread::scope 8 chunks ([\d.]+) ms", line)
    if m:
        for k, v in zip(["sequential", "rayon", "scope"], m.groups()):
            add(k, float(v))
    m = re.match(r"(RwLock<Config>, read guard held|RwLock<Arc<Config>>, Arc cloned|ArcSwap<Config>, load\(\))\s+reads/s =\s+(\d+)\s+updates =\s+(\d+)\s+slowest writer wait =\s+([\d.]+) ms", line)
    if m:
        short = {"RwLock<Config>, read guard held": "guard", "RwLock<Arc<Config>>, Arc cloned": "arc", "ArcSwap<Config>, load()": "arcswap"}[m.group(1)]
        add("reads " + short, -float(m.group(2)))  # negated, so "smaller" means "more reads per second"
        add("wait " + short, float(m.group(4)))
    m = re.match(r"round \d: actor ([\d.]+)(ns|µs|ms|s) .*?std Mutex ([\d.]+)(ns|µs|ms|s) .*?tokio Mutex ([\d.]+)(ns|µs|ms|s) ", line)  # Duration Debug: µs below 1 ms
    if m:
        g = m.groups()
        for k, v, u in zip(["actor", "std mutex", "tokio mutex"], g[0::2], g[1::2]):
            add(k, float(v) * {"ns": 1e-6, "µs": 1e-3, "ms": 1.0, "s": 1e3}[u])

PAIRS = [
    ("local", "atomic"), ("padded", "adjacent"), ("atomic", "mutex"),
    ("short std Mutex", "short std RwLock"), ("short parking_lot Mutex", "short std Mutex"),
    ("short parking_lot Mutex", "short parking_lot RwLock"), ("long std RwLock", "long std Mutex"),
    ("long parking_lot RwLock", "long parking_lot Mutex"), ("64 shards", "one lock"), ("dashmap", "one lock"),
    ("dashmap", "64 shards"), ("crossbeam unbounded", "Arc<Mutex<Receiver>>"), ("rayon", "sequential"),
    ("scope", "sequential"), ("rayon", "scope"), ("wait arc", "wait guard"), ("wait arcswap", "wait guard"),
    ("reads arcswap", "reads guard"), ("reads arcswap", "reads arc"), ("std mutex", "tokio mutex"),
    ("tokio mutex", "actor"), ("std mutex", "actor"),
]
for a, b in PAIRS:
    n = sum(x < y for x, y in zip(rounds[a], rounds[b]))
    print(f"{a} better than {b}: {n} of {len(rounds[a])} rounds")
```

```text
y11 cpu spin_loop                                n=3 min=1000.0 median=1000.0 max=1000.0
y11 cpu yield_now                                n=3 min=1000.0 median=1000.0 max=1010.0
y11 cpu blocking recv                            n=3 min=0.0 median=0.0 max=10.0
y06 Mutex<u64>                                   n=9 min=592.7 median=878.9 max=980.4
y06 AtomicU64 shared                             n=9 min=203.9 median=338.3 max=526.6
y06 local+merge                                  n=9 min=6.3 median=10.4 max=53.6
y06 adjacent                                     n=9 min=216.6 median=266.7 max=301.5
y06 CachePadded                                  n=9 min=25.7 median=47.8 max=171.2
y07 short std Mutex                              n=9 min=197.4 median=269.7 max=373.4
y07 short std RwLock                             n=9 min=218.4 median=363.5 max=489.4
y07 short parking_lot Mutex                      n=9 min=173.6 median=227.6 max=275.9
y07 short parking_lot RwLock                     n=9 min=309.7 median=372.9 max=533.9
y07 long std Mutex                               n=9 min=40.9 median=72.2 max=167.5
y07 long std RwLock                              n=9 min=10.3 median=15.6 max=203.2
y07 long parking_lot Mutex                       n=9 min=53.8 median=71.3 max=112.8
y07 long parking_lot RwLock                      n=9 min=9.1 median=21.6 max=93.5
y08 one Mutex                                    n=9 min=267.8 median=374.2 max=646.7
y08 64 shards                                    n=9 min=102.0 median=293.8 max=426.6
y08 DashMap                                      n=9 min=61.3 median=143.2 max=452.7
y02 Arc<Mutex<Receiver>>                         n=9 min=45.2 median=63.8 max=87.0
y02 crossbeam unbounded                          n=9 min=33.7 median=40.6 max=81.4
y10 sequential                                   n=9 min=161.6 median=220.5 max=438.1
y10 rayon                                        n=9 min=38.5 median=54.5 max=211.3
y10 scope                                        n=9 min=55.6 median=96.8 max=253.5
y05 reads/s RwLock<Config>, read guard held      n=9 min=878952.0 median=1628932.0 max=2155098.0
y05 updates RwLock<Config>, read guard held      n=9 min=198.0 median=450.0 max=622.0
y05 maxwait RwLock<Config>, read guard held      n=9 min=13.6 median=21.0 max=103.1
y05 bad RwLock<Config>, read guard held          n=9 min=0.0 median=0.0 max=0.0
y05 reads/s RwLock<Arc<Config>>, Arc cloned      n=9 min=1071086.0 median=1543990.0 max=1985956.0
y05 updates RwLock<Arc<Config>>, Arc cloned      n=9 min=647.0 median=931.0 max=1079.0
y05 maxwait RwLock<Arc<Config>>, Arc cloned      n=9 min=0.9 median=3.0 max=26.8
y05 bad RwLock<Arc<Config>>, Arc cloned          n=9 min=0.0 median=0.0 max=0.0
y05 reads/s ArcSwap<Config>, load()              n=9 min=981318.0 median=2043106.0 max=2783882.0
y05 updates ArcSwap<Config>, load()              n=9 min=614.0 median=775.0 max=1142.0
y05 maxwait ArcSwap<Config>, load()              n=9 min=0.2 median=8.9 max=126.3
y05 bad ArcSwap<Config>, load()                  n=9 min=0.0 median=0.0 max=0.0
y18 actor                                        n=9 min=12.6 median=22.4 max=134.2
y18 std Mutex                                    n=9 min=1.1 median=4.1 max=14.4
y18 tokio Mutex                                  n=9 min=11.2 median=14.9 max=28.2
y11 delays: ['spin_loop 272.847µs', 'yield_now 3.222409ms', 'blocking recv 183.134µs', 'spin_loop 1.375µs', 'yield_now 583ns', 'blocking recv 221.92µs', 'spin_loop 500ns', 'blocking recv 144.961µs']
```

```text
local better than atomic: 9 of 9 rounds
padded better than adjacent: 9 of 9 rounds
atomic better than mutex: 9 of 9 rounds
short std Mutex better than short std RwLock: 6 of 9 rounds
short parking_lot Mutex better than short std Mutex: 6 of 9 rounds
short parking_lot Mutex better than short parking_lot RwLock: 9 of 9 rounds
long std RwLock better than long std Mutex: 8 of 9 rounds
long parking_lot RwLock better than long parking_lot Mutex: 8 of 9 rounds
64 shards better than one lock: 8 of 9 rounds
dashmap better than one lock: 8 of 9 rounds
dashmap better than 64 shards: 8 of 9 rounds
crossbeam unbounded better than Arc<Mutex<Receiver>>: 8 of 9 rounds
rayon better than sequential: 8 of 9 rounds
scope better than sequential: 8 of 9 rounds
rayon better than scope: 8 of 9 rounds
wait arc better than wait guard: 8 of 9 rounds
wait arcswap better than wait guard: 7 of 9 rounds
reads arcswap better than reads guard: 6 of 9 rounds
reads arcswap better than reads arc: 7 of 9 rounds
std mutex better than tokio mutex: 9 of 9 rounds
tokio mutex better than actor: 9 of 9 rounds
std mutex better than actor: 9 of 9 rounds
```
</details>

<details><summary>Output of the timing programs, x86-64 quiet pass (`run_quiet_pass.ps1`; the first and last line of each file are the script's own load lines)</summary>

```text
######## out_sync_time.txt (pass 1)
2026-12-02 17:07:32 +07:00 VM load averages: 0.02 0.79 2.80; Windows CPU (10 s average): 11.2%
=== y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 990.0 ms, wake-up delay = 1.2µs
yield_now     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 1.3µs
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 65.204µs
=== y06_counters
load average at start: 0.16 0.77 2.75
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 2207.9 ms | AtomicU64 shared 709.5 ms | local + 1 merge 10.0 ms | per-thread atomics adjacent 582.2 ms | per-thread atomics CachePadded 43.0 ms
round 2: Mutex<u64> 2303.5 ms | AtomicU64 shared 741.6 ms | local + 1 merge 9.6 ms | per-thread atomics adjacent 549.4 ms | per-thread atomics CachePadded 42.8 ms
round 3: Mutex<u64> 2347.2 ms | AtomicU64 shared 720.2 ms | local + 1 merge 10.2 ms | per-thread atomics adjacent 538.5 ms | per-thread atomics CachePadded 47.5 ms
load average at end: 1.37 1.01 2.81
=== y07_lock_kinds
load average at start: 1.37 1.01 2.81
round 1 short (1 lookup, 8 x 1000000): std Mutex 800.7 ms | std RwLock 809.9 ms | parking_lot Mutex 603.5 ms | parking_lot RwLock 905.8 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 104.3 ms | std RwLock 11.1 ms | parking_lot Mutex 102.8 ms | parking_lot RwLock 9.7 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 822.9 ms | std RwLock 805.6 ms | parking_lot Mutex 557.7 ms | parking_lot RwLock 912.1 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 108.2 ms | std RwLock 10.3 ms | parking_lot Mutex 99.0 ms | parking_lot RwLock 9.4 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 826.5 ms | std RwLock 809.0 ms | parking_lot Mutex 565.0 ms | parking_lot RwLock 933.5 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 106.3 ms | std RwLock 11.5 ms | parking_lot Mutex 100.5 ms | parking_lot RwLock 9.7 ms
load average at end: 2.39 1.24 2.86
=== y08_sharded_map
load average at start: 2.39 1.24 2.86
round 1: one Mutex<HashMap> 1016.5 ms | 64 x Mutex<HashMap> 105.2 ms | DashMap (default shards) 90.7 ms
round 2: one Mutex<HashMap> 1059.0 ms | 64 x Mutex<HashMap> 117.2 ms | DashMap (default shards) 84.5 ms
round 3: one Mutex<HashMap> 1039.6 ms | 64 x Mutex<HashMap> 104.7 ms | DashMap (default shards) 86.8 ms
load average at end: 2.84 1.35 2.89
=== y02_worker_pool
load average at start: 2.84 1.35 2.89
round 1 Arc<Mutex<Receiver>>  : 158.3 ms  jobs per worker [129111, 119574, 127045, 126686, 123910, 125830, 119092, 128752]
round 1 crossbeam unbounded    : 98.4 ms  jobs per worker [53497, 68023, 294595, 215992, 60794, 139562, 69487, 98050]
round 2 Arc<Mutex<Receiver>>  : 134.2 ms  jobs per worker [127657, 117616, 127889, 141098, 124682, 125371, 119463, 116224]
round 2 crossbeam unbounded    : 96.1 ms  jobs per worker [191391, 209334, 81427, 107513, 96703, 110238, 117311, 86083]
round 3 Arc<Mutex<Receiver>>  : 142.9 ms  jobs per worker [122285, 116622, 127924, 118871, 134207, 125355, 124682, 130054]
round 3 crossbeam unbounded    : 95.6 ms  jobs per worker [80335, 79918, 88856, 202531, 64123, 155353, 173621, 155263]
load average at end: 2.84 1.35 2.89
=== y10_rayon
rayon::current_num_threads() = 8, available_parallelism = 8
load average at start: 2.84 1.35 2.89
round 1: sequential 201.3 ms | rayon par_iter 37.9 ms | thread::scope 8 chunks 51.4 ms
round 2: sequential 203.4 ms | rayon par_iter 35.8 ms | thread::scope 8 chunks 58.1 ms
round 3: sequential 198.2 ms | rayon par_iter 38.5 ms | thread::scope 8 chunks 43.4 ms
load average at end: 2.84 1.35 2.89
=== y05_config_reload
load average at start: 2.84 1.35 2.89
round 1
RwLock<Config>, read guard held    reads/s =   1502708  updates = 1601  slowest writer wait =    0.162 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1427885  updates = 1822  slowest writer wait =    0.042 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1464655  updates = 1817  slowest writer wait =    0.065 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1429890  updates = 1597  slowest writer wait =    0.149 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1426866  updates = 1820  slowest writer wait =    0.075 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1480962  updates = 1815  slowest writer wait =    0.006 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1522330  updates = 1609  slowest writer wait =    0.145 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1394087  updates = 1817  slowest writer wait =    0.055 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1455588  updates = 1815  slowest writer wait =    0.090 ms  inconsistent reads = 0
load average at end: 3.44 1.59 2.94
=== y18_actor
round 1: actor 46.184863ms (total 100000) | std Mutex 14.95126ms (total 100000) | tokio Mutex 41.910389ms (total 100000)
round 2: actor 44.302943ms (total 100000) | std Mutex 13.989397ms (total 100000) | tokio Mutex 42.635136ms (total 100000)
round 3: actor 46.415678ms (total 100000) | std Mutex 16.125935ms (total 100000) | tokio Mutex 52.327457ms (total 100000)
2026-12-02 17:08:22 +07:00 VM load averages: 3.44 1.59 2.94 (pass took 51 s)
######## out_sync_repeat.txt (passes 2 and 3)
2026-12-02 17:09:16 +07:00 VM load averages: 1.81 1.40 2.81; Windows CPU (10 s average): 7.8%
=== pass 2 y06_counters
load average at start: 1.41 1.33 2.77
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 2302.9 ms | AtomicU64 shared 787.5 ms | local + 1 merge 14.6 ms | per-thread atomics adjacent 572.8 ms | per-thread atomics CachePadded 42.8 ms
round 2: Mutex<u64> 2386.3 ms | AtomicU64 shared 781.3 ms | local + 1 merge 10.1 ms | per-thread atomics adjacent 583.8 ms | per-thread atomics CachePadded 45.2 ms
round 3: Mutex<u64> 2384.7 ms | AtomicU64 shared 795.9 ms | local + 1 merge 10.7 ms | per-thread atomics adjacent 590.0 ms | per-thread atomics CachePadded 45.0 ms
load average at end: 2.34 1.53 2.82
=== pass 2 y07_lock_kinds
load average at start: 2.34 1.53 2.82
round 1 short (1 lookup, 8 x 1000000): std Mutex 838.4 ms | std RwLock 953.6 ms | parking_lot Mutex 545.6 ms | parking_lot RwLock 892.8 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 104.8 ms | std RwLock 10.9 ms | parking_lot Mutex 100.0 ms | parking_lot RwLock 8.3 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 837.1 ms | std RwLock 947.7 ms | parking_lot Mutex 542.8 ms | parking_lot RwLock 899.7 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 108.3 ms | std RwLock 11.4 ms | parking_lot Mutex 104.9 ms | parking_lot RwLock 8.9 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 849.9 ms | std RwLock 964.6 ms | parking_lot Mutex 543.1 ms | parking_lot RwLock 909.4 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 106.2 ms | std RwLock 9.7 ms | parking_lot Mutex 104.6 ms | parking_lot RwLock 9.5 ms
load average at end: 3.14 1.73 2.87
=== pass 2 y08_sharded_map
load average at start: 3.14 1.73 2.87
round 1: one Mutex<HashMap> 1074.5 ms | 64 x Mutex<HashMap> 110.5 ms | DashMap (default shards) 85.6 ms
round 2: one Mutex<HashMap> 1053.2 ms | 64 x Mutex<HashMap> 108.0 ms | DashMap (default shards) 87.3 ms
round 3: one Mutex<HashMap> 1151.3 ms | 64 x Mutex<HashMap> 117.7 ms | DashMap (default shards) 85.6 ms
load average at end: 3.53 1.84 2.90
=== pass 2 y02_worker_pool
load average at start: 3.53 1.84 2.90
round 1 Arc<Mutex<Receiver>>  : 163.0 ms  jobs per worker [126439, 114494, 128402, 118348, 115518, 127799, 133167, 135833]
round 1 crossbeam unbounded    : 105.1 ms  jobs per worker [124576, 131048, 193415, 115211, 69740, 121715, 87932, 156363]
round 2 Arc<Mutex<Receiver>>  : 150.8 ms  jobs per worker [127112, 116822, 124428, 121578, 124421, 127524, 128107, 130008]
round 2 crossbeam unbounded    : 98.2 ms  jobs per worker [182204, 114948, 107345, 170733, 68595, 154966, 48683, 152526]
round 3 Arc<Mutex<Receiver>>  : 148.8 ms  jobs per worker [131639, 125594, 123973, 125300, 122464, 121094, 117859, 132077]
round 3 crossbeam unbounded    : 106.9 ms  jobs per worker [150657, 159348, 114439, 120053, 89909, 64460, 123661, 177473]
load average at end: 3.53 1.84 2.90
=== pass 2 y10_rayon
rayon::current_num_threads() = 8, available_parallelism = 8
load average at start: 3.53 1.84 2.90
round 1: sequential 209.9 ms | rayon par_iter 39.4 ms | thread::scope 8 chunks 55.6 ms
round 2: sequential 210.4 ms | rayon par_iter 39.5 ms | thread::scope 8 chunks 59.9 ms
round 3: sequential 202.2 ms | rayon par_iter 37.4 ms | thread::scope 8 chunks 55.0 ms
load average at end: 3.53 1.84 2.90
=== pass 2 y05_config_reload
load average at start: 3.53 1.84 2.90
round 1
RwLock<Config>, read guard held    reads/s =   1519654  updates = 1604  slowest writer wait =    0.179 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1415072  updates = 1816  slowest writer wait =    0.097 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1389190  updates = 1816  slowest writer wait =    0.042 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1509481  updates = 1600  slowest writer wait =    0.134 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1459474  updates = 1817  slowest writer wait =    0.053 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1447354  updates = 1814  slowest writer wait =    0.017 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1327302  updates = 1580  slowest writer wait =    0.235 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1388290  updates = 1815  slowest writer wait =    0.054 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1438100  updates = 1816  slowest writer wait =    0.040 ms  inconsistent reads = 0
load average at end: 4.23 2.11 2.97
=== pass 2 y18_actor
round 1: actor 46.668869ms (total 100000) | std Mutex 12.134142ms (total 100000) | tokio Mutex 52.215562ms (total 100000)
round 2: actor 45.270195ms (total 100000) | std Mutex 13.873234ms (total 100000) | tokio Mutex 47.140094ms (total 100000)
round 3: actor 44.660062ms (total 100000) | std Mutex 12.639769ms (total 100000) | tokio Mutex 49.697029ms (total 100000)
=== pass 2 y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 990.0 ms, wake-up delay = 900ns
yield_now     : CPU time used while waiting 1 s = 1010.0 ms, wake-up delay = 1.7µs
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 73.104µs
=== pass 3 y06_counters
load average at start: 4.23 2.11 2.97
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 2436.4 ms | AtomicU64 shared 860.0 ms | local + 1 merge 10.2 ms | per-thread atomics adjacent 550.4 ms | per-thread atomics CachePadded 50.1 ms
round 2: Mutex<u64> 2527.7 ms | AtomicU64 shared 895.8 ms | local + 1 merge 10.4 ms | per-thread atomics adjacent 541.2 ms | per-thread atomics CachePadded 47.1 ms
round 3: Mutex<u64> 2499.6 ms | AtomicU64 shared 861.1 ms | local + 1 merge 10.3 ms | per-thread atomics adjacent 556.7 ms | per-thread atomics CachePadded 48.2 ms
load average at end: 5.07 2.40 3.05
=== pass 3 y07_lock_kinds
load average at start: 5.07 2.40 3.05
round 1 short (1 lookup, 8 x 1000000): std Mutex 903.0 ms | std RwLock 822.3 ms | parking_lot Mutex 571.2 ms | parking_lot RwLock 932.7 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 107.6 ms | std RwLock 11.1 ms | parking_lot Mutex 108.7 ms | parking_lot RwLock 10.1 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 860.5 ms | std RwLock 811.3 ms | parking_lot Mutex 632.2 ms | parking_lot RwLock 938.4 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 118.9 ms | std RwLock 11.4 ms | parking_lot Mutex 108.7 ms | parking_lot RwLock 9.8 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 948.2 ms | std RwLock 809.0 ms | parking_lot Mutex 661.9 ms | parking_lot RwLock 965.0 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 128.3 ms | std RwLock 13.8 ms | parking_lot Mutex 115.4 ms | parking_lot RwLock 10.0 ms
load average at end: 5.44 2.56 3.10
=== pass 3 y08_sharded_map
load average at start: 5.44 2.56 3.10
round 1: one Mutex<HashMap> 1244.1 ms | 64 x Mutex<HashMap> 160.4 ms | DashMap (default shards) 109.5 ms
round 2: one Mutex<HashMap> 1248.2 ms | 64 x Mutex<HashMap> 110.0 ms | DashMap (default shards) 90.4 ms
round 3: one Mutex<HashMap> 1162.0 ms | 64 x Mutex<HashMap> 124.5 ms | DashMap (default shards) 90.9 ms
load average at end: 5.56 2.64 3.12
=== pass 3 y02_worker_pool
load average at start: 5.56 2.64 3.12
round 1 Arc<Mutex<Receiver>>  : 148.3 ms  jobs per worker [121272, 120991, 124903, 122200, 120747, 123896, 132290, 133701]
round 1 crossbeam unbounded    : 105.6 ms  jobs per worker [198457, 163350, 136665, 121890, 104718, 112946, 126434, 35540]
round 2 Arc<Mutex<Receiver>>  : 152.1 ms  jobs per worker [128457, 125900, 123523, 130956, 132060, 116102, 120060, 122942]
round 2 crossbeam unbounded    : 106.4 ms  jobs per worker [239882, 135772, 49762, 61349, 49383, 231834, 134123, 97895]
round 3 Arc<Mutex<Receiver>>  : 147.2 ms  jobs per worker [123827, 136411, 126091, 120291, 124883, 123742, 120074, 124681]
round 3 crossbeam unbounded    : 110.3 ms  jobs per worker [100796, 109339, 240854, 71923, 116183, 128800, 143054, 89051]
load average at end: 5.56 2.64 3.12
=== pass 3 y10_rayon
rayon::current_num_threads() = 8, available_parallelism = 8
load average at start: 5.56 2.64 3.12
round 1: sequential 213.1 ms | rayon par_iter 38.7 ms | thread::scope 8 chunks 55.3 ms
round 2: sequential 203.2 ms | rayon par_iter 38.2 ms | thread::scope 8 chunks 52.2 ms
round 3: sequential 206.2 ms | rayon par_iter 38.5 ms | thread::scope 8 chunks 59.3 ms
load average at end: 5.56 2.64 3.12
=== pass 3 y05_config_reload
load average at start: 5.56 2.64 3.12
round 1
RwLock<Config>, read guard held    reads/s =   1472347  updates = 1593  slowest writer wait =    0.162 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1335786  updates = 1814  slowest writer wait =    0.092 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1314801  updates = 1812  slowest writer wait =    0.068 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1334589  updates = 1581  slowest writer wait =    0.172 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1326824  updates = 1813  slowest writer wait =    0.081 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1313261  updates = 1807  slowest writer wait =    0.042 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1324291  updates = 1574  slowest writer wait =    0.228 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1355449  updates = 1813  slowest writer wait =    0.098 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1383036  updates = 1812  slowest writer wait =    0.059 ms  inconsistent reads = 0
load average at end: 5.69 2.86 3.18
=== pass 3 y18_actor
round 1: actor 44.949182ms (total 100000) | std Mutex 14.011574ms (total 100000) | tokio Mutex 42.601453ms (total 100000)
round 2: actor 45.81913ms (total 100000) | std Mutex 14.719613ms (total 100000) | tokio Mutex 51.116423ms (total 100000)
round 3: actor 45.306002ms (total 100000) | std Mutex 14.922524ms (total 100000) | tokio Mutex 46.100945ms (total 100000)
=== pass 3 y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 990.0 ms, wake-up delay = 1.9µs
yield_now     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 1.7µs
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 66.404µs
2026-12-02 17:10:55 +07:00 VM load averages: 5.69 2.86 3.18 (pass took 99 s)
```

`aggregate.py` and `paired_wins.py` on these two files:

```text
y11 cpu spin_loop                                n=3 min=990.0 median=990.0 max=990.0
y11 cpu yield_now                                n=3 min=1000.0 median=1000.0 max=1010.0
y11 cpu blocking recv                            n=3 min=0.0 median=0.0 max=0.0
y06 Mutex<u64>                                   n=9 min=2207.9 median=2384.7 max=2527.7
y06 AtomicU64 shared                             n=9 min=709.5 median=787.5 max=895.8
y06 local+merge                                  n=9 min=9.6 median=10.2 max=14.6
y06 adjacent                                     n=9 min=538.5 median=556.7 max=590.0
y06 CachePadded                                  n=9 min=42.8 median=45.2 max=50.1
y07 short std Mutex                              n=9 min=800.7 median=838.4 max=948.2
y07 short std RwLock                             n=9 min=805.6 median=811.3 max=964.6
y07 short parking_lot Mutex                      n=9 min=542.8 median=565.0 max=661.9
y07 short parking_lot RwLock                     n=9 min=892.8 median=912.1 max=965.0
y07 long std Mutex                               n=9 min=104.3 median=107.6 max=128.3
y07 long std RwLock                              n=9 min=9.7 median=11.1 max=13.8
y07 long parking_lot Mutex                       n=9 min=99.0 median=104.6 max=115.4
y07 long parking_lot RwLock                      n=9 min=8.3 median=9.7 max=10.1
y08 one Mutex                                    n=9 min=1016.5 median=1074.5 max=1248.2
y08 64 shards                                    n=9 min=104.7 median=110.5 max=160.4
y08 DashMap                                      n=9 min=84.5 median=87.3 max=109.5
y02 Arc<Mutex<Receiver>>                         n=9 min=134.2 median=148.8 max=163.0
y02 crossbeam unbounded                          n=9 min=95.6 median=105.1 max=110.3
y10 sequential                                   n=9 min=198.2 median=203.4 max=213.1
y10 rayon                                        n=9 min=35.8 median=38.5 max=39.5
y10 scope                                        n=9 min=43.4 median=55.3 max=59.9
y05 reads/s RwLock<Config>, read guard held      n=9 min=1324291.0 median=1472347.0 max=1522330.0
y05 updates RwLock<Config>, read guard held      n=9 min=1574.0 median=1597.0 max=1609.0
y05 maxwait RwLock<Config>, read guard held      n=9 min=0.1 median=0.2 max=0.2
y05 bad RwLock<Config>, read guard held          n=9 min=0.0 median=0.0 max=0.0
y05 reads/s RwLock<Arc<Config>>, Arc cloned      n=9 min=1326824.0 median=1394087.0 max=1459474.0
y05 updates RwLock<Arc<Config>>, Arc cloned      n=9 min=1813.0 median=1816.0 max=1822.0
y05 maxwait RwLock<Arc<Config>>, Arc cloned      n=9 min=0.0 median=0.1 max=0.1
y05 bad RwLock<Arc<Config>>, Arc cloned          n=9 min=0.0 median=0.0 max=0.0
y05 reads/s ArcSwap<Config>, load()              n=9 min=1313261.0 median=1438100.0 max=1480962.0
y05 updates ArcSwap<Config>, load()              n=9 min=1807.0 median=1815.0 max=1817.0
y05 maxwait ArcSwap<Config>, load()              n=9 min=0.0 median=0.0 max=0.1
y05 bad ArcSwap<Config>, load()                  n=9 min=0.0 median=0.0 max=0.0
y18 actor                                        n=9 min=44.3 median=45.3 max=46.7
y18 std Mutex                                    n=9 min=12.1 median=14.0 max=16.1
y18 tokio Mutex                                  n=9 min=41.9 median=47.1 max=52.3
y11 delays: ['spin_loop 1.2µs', 'yield_now 1.3µs', 'blocking recv 65.204µs', 'spin_loop 900ns', 'yield_now 1.7µs', 'blocking recv 73.104µs', 'spin_loop 1.9µs', 'blocking recv 66.404µs']
```

```text
local better than atomic: 9 of 9 rounds
padded better than adjacent: 9 of 9 rounds
atomic better than mutex: 9 of 9 rounds
short std Mutex better than short std RwLock: 4 of 9 rounds
short parking_lot Mutex better than short std Mutex: 9 of 9 rounds
short parking_lot Mutex better than short parking_lot RwLock: 9 of 9 rounds
long std RwLock better than long std Mutex: 9 of 9 rounds
long parking_lot RwLock better than long parking_lot Mutex: 9 of 9 rounds
64 shards better than one lock: 9 of 9 rounds
dashmap better than one lock: 9 of 9 rounds
dashmap better than 64 shards: 9 of 9 rounds
crossbeam unbounded better than Arc<Mutex<Receiver>>: 9 of 9 rounds
rayon better than sequential: 9 of 9 rounds
scope better than sequential: 9 of 9 rounds
rayon better than scope: 9 of 9 rounds
wait arc better than wait guard: 9 of 9 rounds
wait arcswap better than wait guard: 9 of 9 rounds
reads arcswap better than reads guard: 3 of 9 rounds
reads arcswap better than reads arc: 5 of 9 rounds
std mutex better than tokio mutex: 9 of 9 rounds
tokio mutex better than actor: 3 of 9 rounds
std mutex better than actor: 9 of 9 rounds
```
</details>

<details><summary>Windows 11 x64 native quiet pass: changed files, script and output (`native/sync/run_wave_b_native.ps1`)</summary>

The native copy, `native/sync/`, holds the `synclab` sources above unchanged except `src/lib.rs`, and the two parsers with two changed lines each: `open("out_sync_time.txt", encoding="utf-8")` and `open("out_sync_repeat.txt", encoding="utf-8")` in place of the plain `open(...)`, and `thread::scope \d+ chunks` in place of `thread::scope 8 chunks` in the `y10` pattern. The pass ran as `pwsh -NoProfile -File run_wave_b_native.ps1`, with the binaries built beforehand by the script's own `cargo build --locked` (a smoke run on tiny counts).

`native/sync/src/lib.rs`:
```rust
//! Helpers shared by the synchronization lab binaries.
//! Native Windows copy: the Linux versions read /proc, which Windows does not have, so each helper also has a
//! Windows version (GetProcessTimes, K32GetProcessMemoryInfo; Windows has no load average). The Linux code is unchanged.
use std::time::Duration;

/// CPU time (user + system) used so far by this process, from /proc/self/stat (10 ms ticks).
#[cfg(not(windows))]
pub fn cpu_time() -> Duration {
    let s = std::fs::read_to_string("/proc/self/stat").unwrap();
    let f: Vec<&str> = s.rsplit(')').next().unwrap().split_whitespace().collect();
    let ticks: u64 = f[11].parse::<u64>().unwrap() + f[12].parse::<u64>().unwrap();
    Duration::from_millis(ticks * 10)
}

/// Peak resident memory of this process (VmHWM) in KiB.
#[cfg(not(windows))]
pub fn peak_rss_kib() -> u64 {
    let s = std::fs::read_to_string("/proc/self/status").unwrap();
    s.lines().find(|l| l.starts_with("VmHWM:")).unwrap().split_whitespace().nth(1).unwrap().parse().unwrap()
}

/// The three load averages, as printed by /proc/loadavg.
#[cfg(not(windows))]
pub fn load_avg() -> String {
    let s = std::fs::read_to_string("/proc/loadavg").unwrap();
    s.split_whitespace().take(3).collect::<Vec<_>>().join(" ")
}

#[cfg(windows)]
mod win {
    use std::ffi::c_void;
    #[repr(C)]
    #[derive(Default)]
    pub struct FileTime { pub low: u32, pub high: u32 }
    #[repr(C)]
    #[derive(Default)]
    pub struct MemCounters { pub cb: u32, pub page_fault_count: u32, pub peak_working_set: usize, pub working_set: usize, pub quota_peak_paged: usize, pub quota_paged: usize, pub quota_peak_nonpaged: usize, pub quota_nonpaged: usize, pub pagefile_usage: usize, pub peak_pagefile_usage: usize }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        pub fn GetCurrentProcess() -> *mut c_void;
        pub fn GetProcessTimes(p: *mut c_void, creation: *mut FileTime, exit: *mut FileTime, kernel: *mut FileTime, user: *mut FileTime) -> i32;
        pub fn K32GetProcessMemoryInfo(p: *mut c_void, counters: *mut MemCounters, cb: u32) -> i32;
    }
    pub fn ticks(t: &FileTime) -> u64 { ((t.high as u64) << 32) | t.low as u64 } // 100 ns units
}

/// CPU time (user + kernel) used so far by this process, from GetProcessTimes (100 ns units).
#[cfg(windows)]
pub fn cpu_time() -> Duration {
    let (mut c, mut e, mut k, mut u) = Default::default();
    let ok = unsafe { win::GetProcessTimes(win::GetCurrentProcess(), &mut c, &mut e, &mut k, &mut u) };
    assert!(ok != 0, "GetProcessTimes: {}", std::io::Error::last_os_error());
    Duration::from_nanos((win::ticks(&k) + win::ticks(&u)) * 100)
}

/// Peak working set of this process in KiB, from K32GetProcessMemoryInfo (the nearest counterpart of VmHWM).
#[cfg(windows)]
pub fn peak_rss_kib() -> u64 {
    let mut m = win::MemCounters { cb: std::mem::size_of::<win::MemCounters>() as u32, ..Default::default() };
    let ok = unsafe { win::K32GetProcessMemoryInfo(win::GetCurrentProcess(), &mut m, m.cb) };
    assert!(ok != 0, "K32GetProcessMemoryInfo: {}", std::io::Error::last_os_error());
    (m.peak_working_set / 1024) as u64
}

/// Windows has no load average; the wave-B script records the Windows CPU use before and after each pass instead.
#[cfg(windows)]
pub fn load_avg() -> String { "n/a (Windows has no load average)".to_string() }

/// Formats a duration in milliseconds with one decimal.
pub fn ms(d: Duration) -> String { format!("{:.1} ms", d.as_secs_f64() * 1000.0) }
```
`native/sync/run_wave_b_native.ps1`:
```powershell
# T-79 wave B, natively on Windows: the passes of run_sync_time.sh (pass 1) and run_sync_repeat.sh (passes 2 and 3)
# of synchronization-patterns-deep-dive.md §4.2, run as Windows MSVC binaries, then aggregate.py and paired_wins.py.
# Differences from the Docker run (sync/run_quiet_pass.ps1):
# - binaries built with cargo +1.100.0 for x86_64-pc-windows-msvc, from the same Cargo.lock (--locked);
# - lib.rs has Windows versions of its /proc helpers (GetProcessTimes for y11's CPU time; no load average);
# - no CPU limit: the programs that fix their thread count use 8 threads as before, but rayon and y10's
#   thread::scope use available_parallelism, 12 here (it ignores affinity masks on Windows, so a mask would not give 8);
# - the parsers accept any chunk count ("thread::scope \d+ chunks") and open the outputs as UTF-8 (y18 prints µs);
# - the gate is the Windows CPU use only (averaged over 10 s), since there is no VM.
# -Smoke runs the same steps on ..\sync-smoke (tiny counts) with no gate, to check that everything runs.
param([double]$MaxHostCpu = 15, [switch]$Smoke)
$ErrorActionPreference = 'Stop'
$dir = if ($Smoke) { Join-Path (Split-Path $PSScriptRoot) 'sync-smoke' } else { $PSScriptRoot }
$py = Join-Path $env:LOCALAPPDATA 'Programs\python-lab\3.15.2\python.exe'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)   # read the programs' UTF-8 output (µs) as UTF-8
function Get-HostCpu {
  $s = 1..5 | ForEach-Object { (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter "Name='_Total'").PercentProcessorTime; Start-Sleep 2 }
  [math]::Round(($s | Measure-Object -Average).Average, 1)
}
function Wait-Quiet {
  while ($true) {
    $cpu = Get-HostCpu
    $line = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') Windows CPU (10 s average): $cpu%"
    if ($Smoke -or $cpu -lt $MaxHostCpu) { return $line }
    Write-Host "waiting for a quiet machine: $line"; Start-Sleep 30
  }
}
function Invoke-Bin([string]$b) { & (Join-Path $dir "target\release\$b.exe") 2>&1 | ForEach-Object { "$_" } }
$time = 'y06_counters', 'y07_lock_kinds', 'y08_sharded_map', 'y02_worker_pool', 'y10_rayon', 'y05_config_reload', 'y18_actor'
function Invoke-Pass([scriptblock]$body, [string]$out) {
  $head = Wait-Quiet; $t = Get-Date
  $lines = & $body
  $tail = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz') Windows CPU (10 s average): $(Get-HostCpu)% (pass took $([int]((Get-Date) - $t).TotalSeconds) s)"
  @($head) + $lines + @($tail) | Set-Content -Encoding utf8NoBOM (Join-Path $dir $out)
}
$start = Get-Date
Push-Location $dir
try {
  $build = cargo +1.100.0 build --release --locked -q 2>&1 | ForEach-Object { "$_" }
  if ($LASTEXITCODE -ne 0) { $build; throw "cargo build failed" }
  "$(rustc +1.100.0 -V); $((Get-CimInstance Win32_Processor).Name.Trim()); $([Environment]::ProcessorCount) logical CPUs"
  Invoke-Pass { '=== y11_spin_vs_block'; Invoke-Bin y11_spin_vs_block; foreach ($b in $time) { "=== $b"; Invoke-Bin $b } } 'out_sync_time.txt'
  Invoke-Pass { foreach ($pass in 2, 3) { foreach ($b in $time + 'y11_spin_vs_block') { "=== pass $pass $b"; Invoke-Bin $b } } } 'out_sync_repeat.txt'
  & $py -I -X utf8 aggregate.py | Set-Content -Encoding utf8NoBOM out_aggregate.txt
  & $py -I -X utf8 paired_wins.py | Set-Content -Encoding utf8NoBOM out_paired_wins.txt
} finally { Pop-Location }
"wave B finished in $([int]((Get-Date) - $start).TotalSeconds) s; outputs in $dir (out_sync_time.txt, out_sync_repeat.txt, out_aggregate.txt, out_paired_wins.txt)"
```
Output (the first and last line of each file are the script's own CPU lines):
```text
######## out_sync_time.txt (pass 1)
2026-12-03 00:24:24 +07:00 Windows CPU (10 s average): 11.8%
=== y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 1015.6 ms, wake-up delay = 900ns
yield_now     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 600ns
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 20.7µs
=== y06_counters
load average at start: n/a (Windows has no load average)
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 3395.1 ms | AtomicU64 shared 911.6 ms | local + 1 merge 10.3 ms | per-thread atomics adjacent 685.5 ms | per-thread atomics CachePadded 52.0 ms
round 2: Mutex<u64> 3777.4 ms | AtomicU64 shared 907.5 ms | local + 1 merge 9.4 ms | per-thread atomics adjacent 707.5 ms | per-thread atomics CachePadded 55.2 ms
round 3: Mutex<u64> 3857.1 ms | AtomicU64 shared 898.5 ms | local + 1 merge 9.6 ms | per-thread atomics adjacent 673.9 ms | per-thread atomics CachePadded 58.3 ms
load average at end: n/a (Windows has no load average)
=== y07_lock_kinds
load average at start: n/a (Windows has no load average)
round 1 short (1 lookup, 8 x 1000000): std Mutex 1082.1 ms | std RwLock 974.3 ms | parking_lot Mutex 1324.8 ms | parking_lot RwLock 196.2 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 52.7 ms | std RwLock 10.3 ms | parking_lot Mutex 107.4 ms | parking_lot RwLock 8.9 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 1009.7 ms | std RwLock 953.5 ms | parking_lot Mutex 1299.8 ms | parking_lot RwLock 195.0 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 53.2 ms | std RwLock 10.2 ms | parking_lot Mutex 104.2 ms | parking_lot RwLock 10.5 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 974.7 ms | std RwLock 961.1 ms | parking_lot Mutex 1361.4 ms | parking_lot RwLock 205.2 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 51.5 ms | std RwLock 10.1 ms | parking_lot Mutex 105.9 ms | parking_lot RwLock 10.3 ms
load average at end: n/a (Windows has no load average)
=== y08_sharded_map
load average at start: n/a (Windows has no load average)
round 1: one Mutex<HashMap> 796.0 ms | 64 x Mutex<HashMap> 88.5 ms | DashMap (default shards) 63.1 ms
round 2: one Mutex<HashMap> 792.9 ms | 64 x Mutex<HashMap> 88.2 ms | DashMap (default shards) 61.7 ms
round 3: one Mutex<HashMap> 788.4 ms | 64 x Mutex<HashMap> 88.0 ms | DashMap (default shards) 66.7 ms
load average at end: n/a (Windows has no load average)
=== y02_worker_pool
load average at start: n/a (Windows has no load average)
round 1 Arc<Mutex<Receiver>>  : 165.8 ms  jobs per worker [126076, 122776, 127322, 126314, 130353, 117675, 133791, 115693]
round 1 crossbeam unbounded    : 36.6 ms  jobs per worker [89691, 100788, 118877, 40133, 159740, 91820, 54508, 344443]
round 2 Arc<Mutex<Receiver>>  : 169.0 ms  jobs per worker [127861, 126410, 138595, 119089, 118653, 116637, 118609, 134146]
round 2 crossbeam unbounded    : 34.8 ms  jobs per worker [77760, 261512, 78745, 87516, 39815, 78485, 85926, 290241]
round 3 Arc<Mutex<Receiver>>  : 169.6 ms  jobs per worker [125653, 123339, 119027, 120547, 135510, 122520, 126482, 126922]
round 3 crossbeam unbounded    : 33.3 ms  jobs per worker [126654, 120953, 13207, 60413, 234383, 119426, 47198, 277766]
load average at end: n/a (Windows has no load average)
=== y10_rayon
rayon::current_num_threads() = 12, available_parallelism = 12
load average at start: n/a (Windows has no load average)
round 1: sequential 218.3 ms | rayon par_iter 30.8 ms | thread::scope 12 chunks 37.7 ms
round 2: sequential 226.5 ms | rayon par_iter 31.3 ms | thread::scope 12 chunks 49.7 ms
round 3: sequential 210.5 ms | rayon par_iter 30.9 ms | thread::scope 12 chunks 41.4 ms
load average at end: n/a (Windows has no load average)
=== y05_config_reload
load average at start: n/a (Windows has no load average)
round 1
RwLock<Config>, read guard held    reads/s =   1456360  updates = 1267  slowest writer wait =    0.539 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1316218  updates = 1281  slowest writer wait =    0.017 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1332826  updates = 1280  slowest writer wait =    0.022 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1490420  updates = 1268  slowest writer wait =    0.218 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1332556  updates = 1270  slowest writer wait =    0.010 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1301128  updates = 1279  slowest writer wait =    0.020 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1475048  updates = 1268  slowest writer wait =    0.179 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1304079  updates = 1284  slowest writer wait =    0.012 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1429884  updates = 1279  slowest writer wait =    0.042 ms  inconsistent reads = 0
load average at end: n/a (Windows has no load average)
=== y18_actor
round 1: actor 70.9077ms (total 100000) | std Mutex 13.461ms (total 100000) | tokio Mutex 28.7772ms (total 100000)
round 2: actor 76.1449ms (total 100000) | std Mutex 13.4277ms (total 100000) | tokio Mutex 28.892ms (total 100000)
round 3: actor 76.8993ms (total 100000) | std Mutex 14.3678ms (total 100000) | tokio Mutex 30.5184ms (total 100000)
2026-12-03 00:25:17 +07:00 Windows CPU (10 s average): 6% (pass took 65 s)
######## out_sync_repeat.txt (passes 2 and 3)
2026-12-03 00:26:22 +07:00 Windows CPU (10 s average): 14.2%
=== pass 2 y06_counters
load average at start: n/a (Windows has no load average)
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 3443.8 ms | AtomicU64 shared 719.6 ms | local + 1 merge 8.6 ms | per-thread atomics adjacent 466.5 ms | per-thread atomics CachePadded 48.6 ms
round 2: Mutex<u64> 3217.9 ms | AtomicU64 shared 737.2 ms | local + 1 merge 8.6 ms | per-thread atomics adjacent 475.3 ms | per-thread atomics CachePadded 46.2 ms
round 3: Mutex<u64> 3339.5 ms | AtomicU64 shared 791.1 ms | local + 1 merge 8.8 ms | per-thread atomics adjacent 499.2 ms | per-thread atomics CachePadded 48.2 ms
load average at end: n/a (Windows has no load average)
=== pass 2 y07_lock_kinds
load average at start: n/a (Windows has no load average)
round 1 short (1 lookup, 8 x 1000000): std Mutex 974.5 ms | std RwLock 786.1 ms | parking_lot Mutex 1332.9 ms | parking_lot RwLock 245.7 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 52.3 ms | std RwLock 10.1 ms | parking_lot Mutex 108.1 ms | parking_lot RwLock 10.1 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 993.3 ms | std RwLock 813.7 ms | parking_lot Mutex 1335.0 ms | parking_lot RwLock 243.6 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 53.6 ms | std RwLock 10.2 ms | parking_lot Mutex 110.8 ms | parking_lot RwLock 10.0 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 997.2 ms | std RwLock 808.9 ms | parking_lot Mutex 1330.2 ms | parking_lot RwLock 222.1 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 48.3 ms | std RwLock 9.8 ms | parking_lot Mutex 98.5 ms | parking_lot RwLock 9.5 ms
load average at end: n/a (Windows has no load average)
=== pass 2 y08_sharded_map
load average at start: n/a (Windows has no load average)
round 1: one Mutex<HashMap> 850.4 ms | 64 x Mutex<HashMap> 84.5 ms | DashMap (default shards) 62.1 ms
round 2: one Mutex<HashMap> 852.5 ms | 64 x Mutex<HashMap> 86.0 ms | DashMap (default shards) 59.9 ms
round 3: one Mutex<HashMap> 848.1 ms | 64 x Mutex<HashMap> 85.6 ms | DashMap (default shards) 61.5 ms
load average at end: n/a (Windows has no load average)
=== pass 2 y02_worker_pool
load average at start: n/a (Windows has no load average)
round 1 Arc<Mutex<Receiver>>  : 170.6 ms  jobs per worker [119737, 124072, 136298, 125612, 122228, 127342, 120308, 124403]
round 1 crossbeam unbounded    : 34.5 ms  jobs per worker [78531, 142524, 137404, 134315, 88548, 186303, 161948, 70427]
round 2 Arc<Mutex<Receiver>>  : 165.0 ms  jobs per worker [115670, 129064, 112249, 132760, 133662, 124879, 122331, 129385]
round 2 crossbeam unbounded    : 36.1 ms  jobs per worker [151538, 24980, 57217, 49782, 363700, 56778, 211577, 84428]
round 3 Arc<Mutex<Receiver>>  : 167.2 ms  jobs per worker [118973, 132701, 128287, 121476, 120243, 129652, 125818, 122850]
round 3 crossbeam unbounded    : 35.1 ms  jobs per worker [187644, 105840, 155401, 145847, 132114, 75015, 22393, 175746]
load average at end: n/a (Windows has no load average)
=== pass 2 y10_rayon
rayon::current_num_threads() = 12, available_parallelism = 12
load average at start: n/a (Windows has no load average)
round 1: sequential 209.5 ms | rayon par_iter 30.4 ms | thread::scope 12 chunks 40.0 ms
round 2: sequential 212.6 ms | rayon par_iter 32.5 ms | thread::scope 12 chunks 47.0 ms
round 3: sequential 213.8 ms | rayon par_iter 29.2 ms | thread::scope 12 chunks 43.5 ms
load average at end: n/a (Windows has no load average)
=== pass 2 y05_config_reload
load average at start: n/a (Windows has no load average)
round 1
RwLock<Config>, read guard held    reads/s =   1464998  updates = 1273  slowest writer wait =    0.294 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1365800  updates = 1278  slowest writer wait =    0.011 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1356600  updates = 1272  slowest writer wait =    0.022 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1693362  updates = 1273  slowest writer wait =    0.139 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1465003  updates = 1281  slowest writer wait =    0.043 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1411295  updates = 1280  slowest writer wait =    0.037 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1648518  updates = 1276  slowest writer wait =    0.283 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1338332  updates = 1279  slowest writer wait =    0.002 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1409961  updates = 1282  slowest writer wait =    0.041 ms  inconsistent reads = 0
load average at end: n/a (Windows has no load average)
=== pass 2 y18_actor
round 1: actor 70.3937ms (total 100000) | std Mutex 12.9893ms (total 100000) | tokio Mutex 28.8512ms (total 100000)
round 2: actor 74.3893ms (total 100000) | std Mutex 13.7796ms (total 100000) | tokio Mutex 30.3355ms (total 100000)
round 3: actor 76.7124ms (total 100000) | std Mutex 13.3642ms (total 100000) | tokio Mutex 30.5013ms (total 100000)
=== pass 2 y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 900ns
yield_now     : CPU time used while waiting 1 s = 1015.6 ms, wake-up delay = 700ns
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 45.7µs
=== pass 3 y06_counters
load average at start: n/a (Windows has no load average)
size_of AtomicU64 = 8, CachePadded<AtomicU64> = 128
round 1: Mutex<u64> 3505.5 ms | AtomicU64 shared 677.0 ms | local + 1 merge 9.5 ms | per-thread atomics adjacent 543.8 ms | per-thread atomics CachePadded 48.2 ms
round 2: Mutex<u64> 3328.4 ms | AtomicU64 shared 695.9 ms | local + 1 merge 8.7 ms | per-thread atomics adjacent 551.0 ms | per-thread atomics CachePadded 49.5 ms
round 3: Mutex<u64> 3400.5 ms | AtomicU64 shared 692.8 ms | local + 1 merge 8.8 ms | per-thread atomics adjacent 576.0 ms | per-thread atomics CachePadded 51.4 ms
load average at end: n/a (Windows has no load average)
=== pass 3 y07_lock_kinds
load average at start: n/a (Windows has no load average)
round 1 short (1 lookup, 8 x 1000000): std Mutex 1053.1 ms | std RwLock 950.7 ms | parking_lot Mutex 1352.2 ms | parking_lot RwLock 349.6 ms
round 1 long (sum of 1024 values, 8 x 5000): std Mutex 49.1 ms | std RwLock 8.6 ms | parking_lot Mutex 101.6 ms | parking_lot RwLock 9.8 ms
round 2 short (1 lookup, 8 x 1000000): std Mutex 941.9 ms | std RwLock 949.7 ms | parking_lot Mutex 1349.6 ms | parking_lot RwLock 343.9 ms
round 2 long (sum of 1024 values, 8 x 5000): std Mutex 51.7 ms | std RwLock 8.9 ms | parking_lot Mutex 98.6 ms | parking_lot RwLock 9.9 ms
round 3 short (1 lookup, 8 x 1000000): std Mutex 938.0 ms | std RwLock 942.1 ms | parking_lot Mutex 1344.4 ms | parking_lot RwLock 350.7 ms
round 3 long (sum of 1024 values, 8 x 5000): std Mutex 63.5 ms | std RwLock 11.0 ms | parking_lot Mutex 108.5 ms | parking_lot RwLock 10.3 ms
load average at end: n/a (Windows has no load average)
=== pass 3 y08_sharded_map
load average at start: n/a (Windows has no load average)
round 1: one Mutex<HashMap> 909.9 ms | 64 x Mutex<HashMap> 89.2 ms | DashMap (default shards) 68.4 ms
round 2: one Mutex<HashMap> 901.5 ms | 64 x Mutex<HashMap> 88.1 ms | DashMap (default shards) 66.2 ms
round 3: one Mutex<HashMap> 898.6 ms | 64 x Mutex<HashMap> 89.9 ms | DashMap (default shards) 66.1 ms
load average at end: n/a (Windows has no load average)
=== pass 3 y02_worker_pool
load average at start: n/a (Windows has no load average)
round 1 Arc<Mutex<Receiver>>  : 175.0 ms  jobs per worker [125705, 124057, 130774, 121555, 123816, 123336, 128505, 122252]
round 1 crossbeam unbounded    : 36.9 ms  jobs per worker [137137, 177901, 73176, 77482, 35266, 230199, 153547, 115292]
round 2 Arc<Mutex<Receiver>>  : 181.2 ms  jobs per worker [124840, 129363, 122272, 126522, 128426, 125563, 122429, 120585]
round 2 crossbeam unbounded    : 38.1 ms  jobs per worker [86052, 165839, 92843, 96471, 146503, 73935, 152787, 185570]
round 3 Arc<Mutex<Receiver>>  : 169.5 ms  jobs per worker [123556, 120769, 122135, 123469, 130992, 126183, 122142, 130754]
round 3 crossbeam unbounded    : 38.3 ms  jobs per worker [120137, 175986, 131157, 94009, 134050, 95342, 117242, 132077]
load average at end: n/a (Windows has no load average)
=== pass 3 y10_rayon
rayon::current_num_threads() = 12, available_parallelism = 12
load average at start: n/a (Windows has no load average)
round 1: sequential 219.8 ms | rayon par_iter 31.7 ms | thread::scope 12 chunks 49.2 ms
round 2: sequential 207.0 ms | rayon par_iter 31.0 ms | thread::scope 12 chunks 50.6 ms
round 3: sequential 216.3 ms | rayon par_iter 30.5 ms | thread::scope 12 chunks 41.1 ms
load average at end: n/a (Windows has no load average)
=== pass 3 y05_config_reload
load average at start: n/a (Windows has no load average)
round 1
RwLock<Config>, read guard held    reads/s =   1359573  updates = 1273  slowest writer wait =    0.263 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1369175  updates = 1279  slowest writer wait =    0.011 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1346512  updates = 1261  slowest writer wait =    0.025 ms  inconsistent reads = 0
round 2
RwLock<Config>, read guard held    reads/s =   1549084  updates = 1272  slowest writer wait =    0.285 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1304740  updates = 1287  slowest writer wait =    0.035 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1306246  updates = 1284  slowest writer wait =    0.059 ms  inconsistent reads = 0
round 3
RwLock<Config>, read guard held    reads/s =   1476136  updates = 1275  slowest writer wait =    0.349 ms  inconsistent reads = 0
RwLock<Arc<Config>>, Arc cloned    reads/s =   1295147  updates = 1288  slowest writer wait =    0.060 ms  inconsistent reads = 0
ArcSwap<Config>, load()            reads/s =   1414931  updates = 1279  slowest writer wait =    0.004 ms  inconsistent reads = 0
load average at end: n/a (Windows has no load average)
=== pass 3 y18_actor
round 1: actor 71.821ms (total 100000) | std Mutex 12.6727ms (total 100000) | tokio Mutex 28.266ms (total 100000)
round 2: actor 72.8497ms (total 100000) | std Mutex 13.0869ms (total 100000) | tokio Mutex 31.2112ms (total 100000)
round 3: actor 76.9963ms (total 100000) | std Mutex 12.6743ms (total 100000) | tokio Mutex 30.2814ms (total 100000)
=== pass 3 y11_spin_vs_block
spin_loop     : CPU time used while waiting 1 s = 1000.0 ms, wake-up delay = 700ns
yield_now     : CPU time used while waiting 1 s = 984.4 ms, wake-up delay = 600ns
blocking recv : CPU time used while waiting 1 s =   0.0 ms, wake-up delay = 17.1µs
2026-12-03 00:28:04 +07:00 Windows CPU (10 s average): 16% (pass took 114 s)
######## out_aggregate.txt
y11 cpu spin_loop                                n=3 min=1000.0 median=1000.0 max=1015.6
y11 cpu yield_now                                n=3 min=984.4 median=1000.0 max=1015.6
y11 cpu blocking recv                            n=3 min=0.0 median=0.0 max=0.0
y06 Mutex<u64>                                   n=9 min=3217.9 median=3400.5 max=3857.1
y06 AtomicU64 shared                             n=9 min=677.0 median=737.2 max=911.6
y06 local+merge                                  n=9 min=8.6 median=8.8 max=10.3
y06 adjacent                                     n=9 min=466.5 median=551.0 max=707.5
y06 CachePadded                                  n=9 min=46.2 median=49.5 max=58.3
y07 short std Mutex                              n=9 min=938.0 median=993.3 max=1082.1
y07 short std RwLock                             n=9 min=786.1 median=949.7 max=974.3
y07 short parking_lot Mutex                      n=9 min=1299.8 median=1335.0 max=1361.4
y07 short parking_lot RwLock                     n=9 min=195.0 median=243.6 max=350.7
y07 long std Mutex                               n=9 min=48.3 median=52.3 max=63.5
y07 long std RwLock                              n=9 min=8.6 median=10.1 max=11.0
y07 long parking_lot Mutex                       n=9 min=98.5 median=105.9 max=110.8
y07 long parking_lot RwLock                      n=9 min=8.9 median=10.0 max=10.5
y08 one Mutex                                    n=9 min=788.4 median=850.4 max=909.9
y08 64 shards                                    n=9 min=84.5 median=88.1 max=89.9
y08 DashMap                                      n=9 min=59.9 median=63.1 max=68.4
y02 Arc<Mutex<Receiver>>                         n=9 min=165.0 median=169.5 max=181.2
y02 crossbeam unbounded                          n=9 min=33.3 median=36.1 max=38.3
y10 sequential                                   n=9 min=207.0 median=213.8 max=226.5
y10 rayon                                        n=9 min=29.2 median=30.9 max=32.5
y10 scope                                        n=9 min=37.7 median=43.5 max=50.6
y05 reads/s RwLock<Config>, read guard held      n=9 min=1359573.0 median=1476136.0 max=1693362.0
y05 updates RwLock<Config>, read guard held      n=9 min=1267.0 median=1273.0 max=1276.0
y05 maxwait RwLock<Config>, read guard held      n=9 min=0.1 median=0.3 max=0.5
y05 bad RwLock<Config>, read guard held          n=9 min=0.0 median=0.0 max=0.0
y05 reads/s RwLock<Arc<Config>>, Arc cloned      n=9 min=1295147.0 median=1332556.0 max=1465003.0
y05 updates RwLock<Arc<Config>>, Arc cloned      n=9 min=1270.0 median=1281.0 max=1288.0
y05 maxwait RwLock<Arc<Config>>, Arc cloned      n=9 min=0.0 median=0.0 max=0.1
y05 bad RwLock<Arc<Config>>, Arc cloned          n=9 min=0.0 median=0.0 max=0.0
y05 reads/s ArcSwap<Config>, load()              n=9 min=1301128.0 median=1356600.0 max=1429884.0
y05 updates ArcSwap<Config>, load()              n=9 min=1261.0 median=1279.0 max=1284.0
y05 maxwait ArcSwap<Config>, load()              n=9 min=0.0 median=0.0 max=0.1
y05 bad ArcSwap<Config>, load()                  n=9 min=0.0 median=0.0 max=0.0
y18 actor                                        n=9 min=70.4 median=74.4 max=77.0
y18 std Mutex                                    n=9 min=12.7 median=13.4 max=14.4
y18 tokio Mutex                                  n=9 min=28.3 median=30.3 max=31.2
y11 delays: ['spin_loop 900ns', 'yield_now 600ns', 'blocking recv 20.7µs', 'yield_now 700ns', 'blocking recv 45.7µs', 'spin_loop 700ns', 'blocking recv 17.1µs']
######## out_paired_wins.txt
local better than atomic: 9 of 9 rounds
padded better than adjacent: 9 of 9 rounds
atomic better than mutex: 9 of 9 rounds
short std Mutex better than short std RwLock: 2 of 9 rounds
short parking_lot Mutex better than short std Mutex: 0 of 9 rounds
short parking_lot Mutex better than short parking_lot RwLock: 0 of 9 rounds
long std RwLock better than long std Mutex: 9 of 9 rounds
long parking_lot RwLock better than long parking_lot Mutex: 9 of 9 rounds
64 shards better than one lock: 9 of 9 rounds
dashmap better than one lock: 9 of 9 rounds
dashmap better than 64 shards: 9 of 9 rounds
crossbeam unbounded better than Arc<Mutex<Receiver>>: 9 of 9 rounds
rayon better than sequential: 9 of 9 rounds
scope better than sequential: 9 of 9 rounds
rayon better than scope: 9 of 9 rounds
wait arc better than wait guard: 9 of 9 rounds
wait arcswap better than wait guard: 9 of 9 rounds
reads arcswap better than reads guard: 0 of 9 rounds
reads arcswap better than reads arc: 5 of 9 rounds
std mutex better than tokio mutex: 9 of 9 rounds
tokio mutex better than actor: 9 of 9 rounds
std mutex better than actor: 9 of 9 rounds
```
</details>

## 5. Reference & invariants

| Shape | First choice | When to move off it | Std only | Evidence |
|---|---|---|---|---|
| Hand-off, one consumer, producer may be faster | `sync_channel(n)` / tokio `mpsc::channel(n)` | Never to unbounded unless the producer is provably slower | yes | ✅[^lab] ✅[^tokio-channel] |
| Hand-off, many consumers | crossbeam `bounded(n)` | `std::sync::mpmc` once it is stable | no (std mpmc is nightly) | ✅[^mpmc] ✅[^crossbeam] |
| Phases | `Barrier` | — | yes | ✅[^barrier] |
| Custom blocking queue (peek, priority) | `Mutex` + two `Condvar`s + `wait_while` | A channel already fits | yes | ✅[^condvar] |
| Read-mostly value, replaced whole | `RwLock<Arc<T>>`, cloned out | `ArcSwap` when reads dominate: on a lightly loaded machine it read 1.25 to 1.63 times faster (noise under the lab's load), and no writer-wait difference beyond noise was measured; on the x86-64 quiet pass it read no faster (noise) and its slowest writer wait was lower than the read guard's in 9 of 9 rounds, all below 0.25 ms | yes / no | ✅[^lab] ✅[^rerun] ✅[^x64] ✅[^arcswap] |
| Counters | Per-thread value, merged once | A shared `AtomicU64` when a live total is needed | yes | ✅[^lab] |
| Per-thread slots in one array | `CachePadded` each slot | — | no (pad by hand with `#[repr(align(128))]`) | ✅[^cachepadded] |
| Map under write contention | Shard by key, or `DashMap` | One `Mutex<HashMap>` when contention is low | yes / no | ✅[^lab] ✅[^dashmap] |
| Default lock | std `Mutex` | `RwLock` when read sections are long enough to overlap (here: summing 1,024 values, not one lookup; measured with readers only) | yes | ✅[^lab] |
| CPU-bound data parallelism | rayon | `thread::scope` for a few fixed chunks without a dependency | no / yes | ✅[^lab] ✅[^rayon-join] |
| Thread count | `available_parallelism()` | An explicit setting from configuration | yes | ✅[^avail] |
| Waiting | A blocking primitive | Bounded spinning before blocking, inside a lock implementation | yes | ✅[^spin] |
| Async concurrency limit | `Semaphore` + `acquire_owned`, or `buffer_unordered(n)` | — | no | ✅[^semaphore] ✅[^buffer-unordered] |
| Async wake-up that may come first | `Notify::notify_one` | A `watch` channel for "latest value" | no | ✅[^notify] |
| Async shutdown | `CancellationToken` + `TaskTracker` + a timeout | — | no | ✅[^cancel] ✅[^tracker] |
| Async shared state | std `Mutex`, guard not held across `.await` | tokio `Mutex` across `.await`; an actor for a resource with its own I/O | no | ✅[^tokio-mutex] ✅[^tokio-channels] |

## 6. Trade-offs, pitfalls & misconceptions

| Belief | What the runs and sources show | Evidence |
|---|---|---|
| "parking_lot locks are fair, or eventually fair" | True up to 0.12.x, which forced a fair unlock on average every 0.5 ms; 0.13.0 removed that automatic eventual fairness, so parking_lot 0.13 unlocks unfairly by default and fairness needs `unlock_fair` | ✅[^pl-mutex-012] ✅[^pl-changelog] ✅[^pl-mutex] |
| "parking_lot is much faster than std" | Under the lab's load the one-lookup benchmark was noise: parking_lot won 6 of 9 rounds (medians 227.6 against 269.7 ms); in a re-run on a lightly loaded machine it was 1.6 to 1.9 times faster in 3 of 3 rounds, and on the x86-64 quiet pass 1.5 times faster in 9 of 9 (medians 565.0 against 838.4 ms), so the gain depends on load and machine; natively on Windows, on the same laptop, std's `Mutex` was faster in 9 of 9 (993.3 against 1,335.0 ms). Its other differences are size (1 byte against 8), no poisoning and the API | ✅[^lab] ✅[^rerun] ✅[^x64] ✅[^win] ✅[^pl-mutex] |
| "An `RwLock` is always better for reads" | For one-key lookups it gained nothing: std `RwLock` against std `Mutex` was noise (the `Mutex` won 6 of 9), and parking_lot's `Mutex` beat parking_lot's `RwLock` in 9 of 9; for long read sections the `RwLock` won 8 of 9. Natively on Windows the parking_lot order reversed: its `RwLock` beat its `Mutex` in 9 of 9 for one-key lookups (243.6 against 1,335.0 ms), so the short-read result depends on the platform | ✅[^lab] ✅[^win] |
| "Readers never wait for an `RwLock` while it is read-locked" | A queued writer blocked new readers in tokio (documented) and on Linux std (measured; the futex implementation in 1.100.0 refuses new readers while a writer waits, but the docs promise no policy) | ✅[^tokio-rwlock] ✅[^rwlock] ✅[^rwlock-futex] ✅[^lab] |
| "`DashMap` is lock-free" | It is a map of locked shards; holding a reference into it while calling another method may deadlock | ✅[^dashmap] |
| "One atomic counter is cheap enough" | 32× the per-thread time in medians (338.3 against 10.4 ms); 77× on the x86-64 quiet pass (787.5 against 10.2 ms) | ✅[^lab] ✅[^x64] |
| "Separate atomics per thread avoid contention" | Not when they share a cache line: 266.7 against 47.8 ms padded; 556.7 against 45.2 ms on x86-64 | ✅[^lab] ✅[^x64] ✅[^cachepadded] |
| "Spinning is free when the wait is short" | In runs 2 and 3 spinning woke faster (0.5 to 1.4 µs against 145 to 222 µs for a blocking `recv`), in run 1 slower (273 µs against 183 µs); in every run it used a full CPU for the whole 1 s wait; on the x86-64 quiet pass spinning woke in 0.9 to 1.9 µs against 65 to 73 µs blocking, and again used 990 to 1,010 ms of CPU; natively on Windows 0.7 to 0.9 µs against 17.1 to 45.7 µs, with 984.4 to 1,015.6 ms of CPU (in 15.6 ms steps). The std docs advise bounding the spin and then blocking | ✅[^lab] ✅[^x64] ✅[^win] ✅[^spin] |
| "`available_parallelism` returns the core count" | It followed the container's quota, rounded down: `--cpus=1.5` gave 1, and in a re-run `--cpus=2.9` gave 2 | ✅[^lab] ✅[^rerun] ✅[^avail] |
| "`std::sync::mpsc` is slow; use crossbeam for speed" | Since 1.67 it is crossbeam inside; the reason to switch is multiple consumers | ✅[^rel-167] |
| "An actor is the async way to share state" | For in-memory updates it was slower than a std `Mutex` in every round, lab and re-run (median 22.4 ms against 4.1 ms), and slower than tokio's `Mutex` in 9 of 9 lab rounds; under light load the order of the actor and tokio's `Mutex` was noise (the actor was slower in 2 of 3 rounds of one re-run and in 0 of 3 of another), and so it was on the x86-64 quiet pass (the actor slower in 3 of 9 rounds, medians 45.3 against 47.1 ms), where std's `Mutex` again won all nine (14.0 ms); natively on Windows the actor was slower than tokio's `Mutex` in 9 of 9 again (74.4 against 30.3 ms) and std's `Mutex` won all nine (13.4 ms); it fits a resource that needs its own I/O | ✅[^lab] ✅[^rerun] ✅[^x64] ✅[^win] ✅[^tokio-channels] |
| "A `Condvar` remembers a notification" | It does not; a stored flag checked by `wait_while` does, and tokio's `Notify` stores one permit | ✅[^lab] ✅[^condvar] ✅[^notify] |
| "An `interval` skips ticks it missed" | The default `Burst` fired three ticks at once after a stall | ✅[^lab] ✅[^missed-tick] |
| "Spawned tasks inherit the current tracing span" | They did not; the span was attached with `.instrument` | ✅[^lab] ✅[^tracing-span] |

Timing limits: each timing comes from one machine with 8 CPUs, under a load average of 2.6 to 7.5 inside the virtual machine; a comparison that one side won in fewer than 8 of the 9 paired rounds is reported as noise, and no practice in the catalogs rests on one ✅[^lab]. The x86-64 quiet pass (§4.2) repeated the nine rounds on a second machine, also with 8 CPUs for the container: every comparison that was real on arm64 was real again except tokio's `Mutex` against the actor, which became noise, and parking_lot's `Mutex` against std's became real ✅[^x64]. A native Windows quiet pass on the same laptop (§4.2; 8 threads, but 12 for rayon and `thread::scope` in `y10`) kept every other real order, made tokio's `Mutex` against the actor real again, and reversed two one-key lookup orders (parking_lot's `RwLock` beat its `Mutex`, std's `Mutex` beat parking_lot's), and the read guard out-read `ArcSwap` in 9 of 9 ✅[^win].

## References
- Lab: the `synclab` Cargo project, its run scripts and raw outputs in §2 and §4, run on 2026-12-01 (UTC+7) in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64 in OrbStack on an Apple M2, 8 CPUs, 8 GiB), crate versions as in the front-matter; load averages printed in the outputs. [^lab]
- Re-run: on 2026-12-02 the same `synclab` sources were rebuilt offline (`cargo build --release --offline`; its `Cargo.lock` resolved the front-matter's crate versions and tracing-subscriber 0.3.23) in `rustlab-bp:1` (Rust 1.100.0) with `--network none`, on the same machine under a load average of 0.6 to 4.0 inside the virtual machine. `run_sync_det.sh`, `run_y17.sh` and `y12` under the four limits of §4.1 ran once, and every output matched §4 except the timings and `y04`'s wait count (14,459). Also run: `y01` seven times per mode; `y12` with `--cpus=2.9` (2) and `--cpus=0.5` (1); one pass of `y02`, `y07`, `y08`, `y10` and `y18`; two passes of `y05`, plus two passes of a std-only copy of `y05` (without `ArcSwap`, one extra variant). A second offline build of the same sources on the same day (same crate versions; load average 0.03 to 1.7 inside the virtual machine during `y01` and `y18`) ran `y01` three times per mode: unbounded 495 to 503 ms, bounded 620 to 622 ms (1.24 to 1.25 times as long), at most 66 queued and +304 KiB bounded; `y18` once: actor 8.4 to 9.6 ms, tokio `Mutex` 8.6 to 11.5 ms, std `Mutex` 4.5 to 4.8 ms, the actor faster than tokio's `Mutex` in 3 of 3 rounds; and `y05` once: updates 674, 676 and 613 holding the guard against 1,821, 671 and 1,594 cloning the `Arc` (ratios 2.70, 0.99 and 2.60). Timings vary between runs; the ranges quoted are what was observed. [^rerun]
- x86-64 quiet pass: on 2026-12-02 (UTC+7) on Windows 11 Pro 10.0.26300 (Intel Core i7-10750H, AC power, power plan "Performance") in `rustlab-bp:1` rebuilt for linux/amd64 under Docker Desktop 29.9.2 (WSL 2 kernel 6.18.58.1, 12 CPUs, 15.5 GiB), `synclab` built from the listings with the front-matter's crate versions pinned (`build_sync.sh`), then `run_quiet_pass.ps1`: `run_sync_time.sh` and `run_sync_repeat.sh` with `--network none --cpuset-cpus=0-7`, each started below a VM load average of 3.0 and a Windows CPU use of 15%, then `aggregate.py` and `paired_wins.py` with the µs fix, under CPython 3.15.2 on Windows; nothing else ran on the machine. Scripts and raw output in §4. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Windows 11 x64 native quiet pass (Smart App Control off): on 2026-12-03 (UTC+7), 00:24 to 00:28, on the same laptop, `synclab` built for `x86_64-pc-windows-msvc` with rustc 1.100.0 from the same `Cargo.lock` (`lib.rs` with Windows versions of its `/proc` helpers), then `run_wave_b_native.ps1`: the programs of `run_sync_time.sh` and `run_sync_repeat.sh` as Windows processes with no CPU limit (12 logical CPUs; `available_parallelism` 12), each script started below a Windows CPU use of 15%, then `aggregate.py` and `paired_wins.py` with the UTF-8 and chunk-count fixes, under CPython 3.15.2; nothing else ran on the machine. Changed files, script and raw output in §4. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [Announcing Rust 1.67.0](https://blog.rust-lang.org/2023/01/26/Rust-1.67.0/) — The Rust Release Team, 2023. Rank 1. Backs: §3, §6, `mpsc` based on crossbeam-channel. [^rel-167]
- [std::sync::mpmc](https://doc.rust-lang.org/std/sync/mpmc/index.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §5, nightly-only. [^mpmc]
- [Barrier](https://doc.rust-lang.org/std/sync/struct.Barrier.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §5. [^barrier]
- [Condvar](https://doc.rust-lang.org/std/sync/struct.Condvar.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §5, `Condvar::new` const since 1.63. [^condvar]
- [RwLock](https://doc.rust-lang.org/std/sync/struct.RwLock.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §6, OS-dependent policy, `RwLock::new` const since 1.63. [^rwlock]
- [Mutex::new](https://doc.rust-lang.org/std/sync/struct.Mutex.html#method.new) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, const since 1.63. [^mutex]
- [LazyLock](https://doc.rust-lang.org/std/sync/struct.LazyLock.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^lazylock]
- [available_parallelism](https://doc.rust-lang.org/std/thread/fn.available_parallelism.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §4.2, §5, §6, on Windows it may overcount under a process-wide affinity mask or a job object. [^avail]
- [spin_loop](https://doc.rust-lang.org/std/hint/fn.spin_loop.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §5, §6. [^spin]
- [crossbeam_channel](https://docs.rs/crossbeam-channel/0.5.17/crossbeam_channel/) — crossbeam-channel 0.5.17 docs, 2026. Rank 1. Backs: §3, §5. [^crossbeam]
- [CachePadded](https://docs.rs/crossbeam-utils/0.8.23/crossbeam_utils/struct.CachePadded.html) — crossbeam-utils 0.8.23 docs, 2026. Rank 1. Backs: §3, §5, §6. [^cachepadded]
- [parking_lot::Mutex](https://docs.rs/parking_lot/0.13.0/parking_lot/type.Mutex.html) — parking_lot 0.13.0 docs, 2026. Rank 1. Backs: §3, §6. [^pl-mutex]
- [library/std/src/sys/sync/mutex/mod.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/sync/mutex/mod.rs) — Rust project, 2026. Rank 1. Backs: §4.2, Windows (other than win7) and Linux use the same futex-based `Mutex`; `rwlock/mod.rs` beside it does the same for `RwLock`. [^std-mutex-src]
- [library/std/src/sys/sync/futex/windows.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/sync/futex/windows.rs) — Rust project, 2026. Rank 1. Backs: §4.2, the futex wait on Windows is `WaitOnAddress`. [^std-futex-win]
- [parking_lot_core 0.10.0 source: src/thread_parker/windows/mod.rs](https://docs.rs/crate/parking_lot_core/0.10.0/source/src/thread_parker/windows/mod.rs) — parking_lot project, 2026. Rank 1. Backs: §4.2, the Windows parker uses `WaitOnAddress`, or keyed events where it is missing. [^plcore-win]
- [parking_lot CHANGELOG](https://docs.rs/crate/parking_lot/0.13.0/source/CHANGELOG.md) — parking_lot 0.13.0 docs, 2026. Rank 1. Backs: §3, §6, "Removed automatic eventual fairness" in 0.13.0. [^pl-changelog]
- [parking_lot::Mutex 0.12.3](https://docs.rs/parking_lot/0.12.3/parking_lot/type.Mutex.html) — parking_lot 0.12.3 docs, 2024. Rank 1. Backs: §6, eventual fairness in 0.12.x, a fair unlock on average every 0.5 ms. [^pl-mutex-012]
- [std RwLock, futex implementation](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/sync/rwlock/futex.rs) — Rust project, 1.100.0 source, 2026. Rank 1. Backs: §3, §6, `is_read_lockable` refuses readers while writers wait. [^rwlock-futex]
- [arc_swap](https://docs.rs/arc-swap/1.9.5/arc_swap/) — arc-swap 1.9.5 docs, 2026. Rank 1. Backs: §3, §5. [^arcswap]
- [DashMap](https://docs.rs/dashmap/6.2.1/dashmap/struct.DashMap.html) — dashmap 6.2.1 docs, 2026. Rank 1. Backs: §3, §5, §6, the deadlock warning. [^dashmap]
- [rayon::join](https://docs.rs/rayon/1.12.0/rayon/fn.join.html) — rayon 1.12.0 docs, 2026. Rank 1. Backs: §3, §5, work stealing. [^rayon-join]
- [ThreadPoolBuilder::num_threads](https://docs.rs/rayon/1.12.0/rayon/struct.ThreadPoolBuilder.html#method.num_threads) — rayon 1.12.0 docs, 2026. Rank 1. Backs: §3. [^rayon-pool]
- [tokio::sync::Semaphore](https://docs.rs/tokio/1.54.1/tokio/sync/struct.Semaphore.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §5. [^semaphore]
- [StreamExt::buffer_unordered](https://docs.rs/futures/0.3.34/futures/stream/trait.StreamExt.html#method.buffer_unordered) — futures 0.3.34 docs, 2026. Rank 1. Backs: §3, §5. [^buffer-unordered]
- [tokio::sync::Notify](https://docs.rs/tokio/1.54.1/tokio/sync/struct.Notify.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §5, §6. [^notify]
- [tokio::sync::RwLock](https://docs.rs/tokio/1.54.1/tokio/sync/struct.RwLock.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §6. [^tokio-rwlock]
- [tokio::sync::Mutex](https://docs.rs/tokio/1.54.1/tokio/sync/struct.Mutex.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §5. [^tokio-mutex]
- [tokio::sync::mpsc::channel](https://docs.rs/tokio/1.54.1/tokio/sync/mpsc/fn.channel.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §5, backpressure. [^tokio-channel]
- [tokio::sync::mpsc::unbounded_channel](https://docs.rs/tokio/1.54.1/tokio/sync/mpsc/fn.unbounded_channel.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, memory is the only bound. [^unbounded]
- [CancellationToken](https://docs.rs/tokio-util/0.7.20/tokio_util/sync/struct.CancellationToken.html) — tokio-util 0.7.20 docs, 2026. Rank 1. Backs: §3, §4.4, §5. [^cancel]
- [TaskTracker](https://docs.rs/tokio-util/0.7.20/tokio_util/task/task_tracker/struct.TaskTracker.html) — tokio-util 0.7.20 docs, 2026. Rank 1. Backs: §3, §4.4, §5. [^tracker]
- [tokio::signal::ctrl_c](https://docs.rs/tokio/1.54.1/tokio/signal/fn.ctrl_c.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §4.4. [^ctrl-c]
- [MissedTickBehavior](https://docs.rs/tokio/1.54.1/tokio/time/enum.MissedTickBehavior.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, §6. [^missed-tick]
- [block_in_place](https://docs.rs/tokio/1.54.1/tokio/task/fn.block_in_place.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3. [^block-in-place]
- [Span: in asynchronous code](https://docs.rs/tracing/0.1.44/tracing/struct.Span.html#in-asynchronous-code) — tracing 0.1.44 docs, 2025. Rank 1. Backs: §3, §6. [^tracing-span]
- [Instrument](https://docs.rs/tracing/0.1.44/tracing/trait.Instrument.html) — tracing 0.1.44 docs, 2025. Rank 1. Backs: §3. [^tracing-instrument]
- [Channels](https://tokio.rs/tokio/tutorial/channels) — Tokio project, living. Rank 1. Backs: §3, §5, §6, the manager-task (actor) pattern. [^tokio-channels]
- [Graceful shutdown](https://tokio.rs/tokio/topics/shutdown) — Tokio project, living. Rank 1. Backs: §3. [^tokio-shutdown]
- [Chapter 9. Building our own locks](https://mara.nl/atomics/building-locks.html) — Mara Bos, Rust Atomics and Locks, 2023. Rank 3. Backs: §3, spinning versus syscalls. [^atomics-ch9]

## Related
- `rust/best-practices/threads-and-locks.md` and `rust/best-practices/async-tasks-and-coordination.md` — the practices distilled from this lab.
- `rust/concurrency/threads-channels-and-locks.md` — `Send`, `Sync`, guards, poisoning, `Condvar` basics and a thread pool.
- `rust/concurrency/atomics-and-memory-ordering.md` — what the atomics in `y06` order.
- `rust/async/tokio-runtime-tasks-and-cancellation.md` — tasks, `select!`, cancel safety, `spawn_blocking`, channel kinds.
- `performance/code-review/problem-classes-language-runtimes.md` — false sharing as a review class across languages.
- `rust/best-practices/best-practices-lab-deep-dive.md` — the lab set-up shared with this doc.
