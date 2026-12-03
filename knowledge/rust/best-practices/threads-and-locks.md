---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024, std on Linux aarch64, 8 CPUs (lab of 2026-12-01)", "Linux x86-64, 8 CPUs of an Intel Core i7-10750H (quiet pass of 2026-12-02)", "Windows 11 x64 native, the same laptop, x86_64-pc-windows-msvc (quiet pass of 2026-12-03)", "crossbeam-channel 0.5.17, crossbeam-utils 0.8.23, parking_lot 0.13.0, arc-swap 1.9.5, dashmap 6.2.1, rayon 1.12.0"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [rust, best-practices, threads, synchronization, channels, backpressure, mpmc, barrier, condvar, rwlock, arc-swap, counters, false-sharing, sharding, dashmap, parking_lot, rayon, available-parallelism, spinning, deadlock]
derived-from: [rust/best-practices/synchronization-patterns-deep-dive.md]
ranked-sources: true
---

# Rust best practices: threads and locks

## Summary
**TL;DR:** Thirteen practices for choosing and using synchronization between OS threads, each from a run in the lab. The largest effects came from the shape of the design, not from the lock brand: a bounded channel kept 66 messages where an unbounded one piled up 195,010 ✅[^lab]; counting per thread and merging once took a median 10.4 ms against 338 ms for one shared atomic and 879 ms for a `Mutex` ✅[^lab]; per-thread slots on separate cache lines ran in 47.8 ms against 266.7 ms side by side ✅[^lab]. Several familiar choices measured as no better: for one-key lookups an `RwLock` gained nothing over a `Mutex`, and under the lab's load parking_lot's `Mutex` was within the noise of std's, although a lightly loaded re-run found it 1.6 to 1.9 times faster ✅[^lab], and a quiet pass on an x86-64 machine 1.5 times faster in 9 of 9 rounds ✅[^x64].
**Use this when:** you design code where threads hand work to each other, share configuration or counters, split CPU-bound work, or wait for each other.
**Not this doc:** `Send`, `Sync`, `Mutex` guards, poisoning, `Condvar` basics, `OnceLock`/`LazyLock` and a thread pool → `rust/concurrency/threads-channels-and-locks.md`; atomics and memory ordering → `rust/concurrency/atomics-and-memory-ordering.md`; async tasks → [async-tasks-and-coordination.md](async-tasks-and-coordination.md); data races across languages → `concurrency/shared-state-and-data-races.md`; the lab → [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.1 and §4.2.

## Scope
Thirteen practices, `RB-C1` to `RB-C13`, measured with Rust 1.100.0 on 8 CPUs ✅[^lab]. Timings are minimum, median and maximum of nine rounds on a machine with a load average of 2.6 to 7.5. Each comparison is also counted in pairs, round by round: a difference is called real when one side won 8 or 9 of the 9 rounds (by chance about 4% of the time, counting either side), noise at 6 or 7 of 9, and a practice rests only on real differences ✅[^lab]. A quiet pass on an x86-64 machine (8 CPUs, each script started below a load average of 3.0 and 15% Windows CPU, nothing else running) repeated the nine rounds: every real difference held, all in 9 of 9 rounds, and parking_lot's `Mutex` against std's became real ✅[^x64]. A native Windows quiet pass on the same laptop (Windows programs, 8 threads, 12 for rayon) kept every structural order but reversed two one-key lookup orders: parking_lot's `RwLock` beat its `Mutex`, and std's `Mutex` beat parking_lot's, each in 9 of 9 ✅[^win]. Sizes differ between the machines, so the catalog compares orders, not milliseconds.

How to read **Applies**: `always` (default choice), `contention` (several threads hit the same data often), `large data` (CPU-bound work over many items), `no gain` (measured to make no clear difference).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Backpressure | A full queue slowing its producer down | A conveyor belt that stops the loader when the end is full |
| False sharing | Two threads writing different variables that sit on the same cache line, so the cores keep stealing the line from each other | Two clerks writing on different lines of the same sheet of paper, passing it back and forth |
| Shard | One of several independent parts of a data structure, each with its own lock | Separate checkout lanes instead of one |
| MPMC channel | Multi-producer, multi-consumer: many threads send, many threads receive from one queue | One in-tray that several clerks take work from |
| Work stealing | Idle threads of a pool take queued work from busy ones | A cashier with no queue calling the next customer from a long one |
| cgroup | The Linux control group that limits a container's CPU and memory | A tenant's share of the building's heating |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-C1` | `mpsc::channel()` between a producer that can outrun its consumer | `sync_channel(n)` (or crossbeam `bounded(n)`) | always | Unbounded: up to 195,010 queued, +201,000 KiB; bounded 64: at most 66, +292 KiB ✅[^lab] |
| `RB-C2` | A worker pool sharing one `Arc<Mutex<mpsc::Receiver>>` | A multi-producer multi-consumer (MPMC) channel: crossbeam-channel (std `mpmc` is nightly-only) | contention | 1,000,000 jobs, 8 workers: median 40.6 against 63.8 ms ✅[^lab]; x86-64: 105.1 against 148.8 ms, 9 of 9 ✅[^x64]; crossbeam is MPMC ✅[^crossbeam]; std `mpmc` nightly ✅[^mpmc] |
| `RB-C3` | Phases where no thread may start step k+1 before all finish step k | `Barrier` | always | 0 violations over 3 phases; one leader per phase ✅[^lab] ✅[^barrier] |
| `RB-C4` | A hand-built blocking queue | Prefer `sync_channel`; if you need more (peek, priority), one `Mutex` with two `Condvar`s and `wait_while` | always | 100,000 items, bound 4 never exceeded, 22,811 producer waits (14,459 and 5,657 in re-runs: the count depends on scheduling) ✅[^lab] ✅[^rerun] ✅[^condvar] |
| `RB-C5` | Configuration read by many threads and replaced now and then, behind `RwLock<Config>` | `RwLock<Arc<Config>>` cloned out (or `ArcSwap<Config>`); never hold the read guard during work | contention | Under the lab's load: median slowest writer wait 3.0 against 21.0 ms (lower in 8 of 9 rounds), updates 931 against 450 (more in 9 of 9) ✅[^lab]; lightly loaded: wait medians 0.14 against 0.99 ms, update ratio (cloning ÷ holding the guard) 0.88 to 2.75 ✅[^lab]; under a 2-CPU quota: equal waits, 514 to 530 against 281 to 329 updates ✅[^rerun]; x86-64 quiet pass: waits 0.075 against 0.162 ms (lower in 9 of 9), updates 1,813 to 1,822 against 1,574 to 1,609 ✅[^x64]; Windows native: waits 0.012 against 0.283 ms (lower in 9 of 9), updates more in 9 of 9 but close (1,270 to 1,288 against 1,267 to 1,276) ✅[^win]; arc-swap's own motivation ✅[^arcswap] |
| `RB-C6` | A shared counter incremented in a hot loop by many threads | Count in a local variable and merge once; pad per-thread slots with `CachePadded` | contention | Medians: local 10.4, shared atomic 338.3, `Mutex` 878.9 ms; slots padded 47.8 against adjacent 266.7 ms ✅[^lab] ✅[^cachepadded]; x86-64: local 10.2, atomic 787.5, `Mutex` 2,384.7, padded 45.2 against adjacent 556.7 ms, all 9 of 9 ✅[^x64]; Windows native: local 8.8, atomic 737.2, `Mutex` 3,400.5, padded 49.5 against adjacent 551.0 ms, all 9 of 9 ✅[^win] |
| `RB-C7` | `RwLock` chosen "because it is read-mostly" for short lookups | Default to `Mutex`; use `RwLock` when each read holds the lock for real work | always | One lookup: no gain (std: noise; parking_lot's `Mutex` beat its `RwLock` in 9 of 9 rounds); a 1,024-value sum: `RwLock` 15.6 against 72.2 ms median, 8 of 9 ✅[^lab]; x86-64: one lookup again no gain (std `Mutex` faster in 4 of 9), the sum 11.1 against 107.6 ms, 9 of 9 ✅[^x64]; Windows native: std one lookup noise (the `Mutex` faster in 2 of 9), but parking_lot's `RwLock` beat its `Mutex` in 9 of 9 (243.6 against 1,335.0 ms); the sum 10.1 against 52.3 ms, 9 of 9 ✅[^win] |
| `RB-C8` | One `Mutex<HashMap>` written by many threads | Shard by key hash, or `DashMap`; never hold a `DashMap` reference while calling another method on it | contention | Medians: one lock 374.2, 64 shards 293.8, `DashMap` 143.2 ms; each beat the next in 8 of 9 rounds ✅[^lab]; x86-64: 1,074.5, 110.5 and 87.3 ms, each 9 of 9 ✅[^x64]; Windows native: 850.4, 88.1 and 63.1 ms, each 9 of 9 ✅[^win]; the deadlock warning ✅[^dashmap] |
| `RB-C9` | parking_lot added "for speed" or for statics | Keep std unless you need parking_lot's features, or a measurement under your own load shows a gain; std `Mutex::new` is `const` | contention | Under the lab's load: medians 227.6 against 269.7 ms, parking_lot faster in only 6 of 9 rounds (noise); lightly loaded re-run: 1.6 to 1.9 times faster in 3 of 3 rounds ✅[^lab]; x86-64 quiet pass: 565.0 against 838.4 ms, faster in 9 of 9 ✅[^x64]; Windows native on the same laptop: slower in 9 of 9 (1,335.0 against 993.3 ms) ✅[^win]; std `Mutex::new` const since 1.63 ✅[^mutex]; parking_lot 0.13 is unfair by default (0.12.x forced a fair unlock about every 0.5 ms) and never poisons ✅[^pl-mutex] ✅[^pl-mutex-012] |
| `RB-C10` | CPU-bound work over a large collection split by hand | rayon's `par_iter` | large data | Medians: sequential 220.5, rayon 54.5, `thread::scope` with 8 chunks 96.8 ms ✅[^lab]; x86-64: 203.4, 38.5 and 55.3 ms, each order 9 of 9 ✅[^x64]; Windows native, 12 threads: 213.8, 30.9 and 43.5 ms, each order 9 of 9 ✅[^win]; rayon steals work ✅[^rayon-join] |
| `RB-C11` | A thread count from a constant or from the number of cores | `thread::available_parallelism()` | always | `--cpus=2` gave 2, `--cpus=1.5` gave 1 (the quota rounded down; `--cpus=2.9` gave 2 in a re-run), `--cpuset-cpus=0,1` gave 2 ✅[^lab] ✅[^avail] |
| `RB-C12` | A loop that spins (`while !flag.load(..) {}`, with or without `yield_now`) | Block on a channel, `Condvar` or `park`; spin only a bounded number of times first | always | Waiting 1 s: spinning 1,000 to 1,010 ms of CPU, blocking at most 10 ms ✅[^lab]; x86-64: 990 to 1,010 ms against 0 ms ✅[^x64]; Windows native: 984.4 to 1,015.6 ms (in 15.6 ms clock-tick steps) against 0 ms ✅[^win]; std advises bounding spins ✅[^spin] |
| `RB-C13` | A callback, closure or trait method called while a lock is held | Copy what you need, release the lock, then call | always | The callback's `lock()` never returned; on a snapshot it finished ✅[^lab] |

## Lookup notes
### `RB-C1` Bound every queue between threads
**Prefer:** `let (tx, rx) = std::sync::mpsc::sync_channel::<Job>(64);`
**Why:** an unbounded channel stores everything a faster producer sends; a bounded one makes `send` wait, which pushes the slowdown back to the producer ✅[^lab]. The blocking behaviour of `sync_channel` and the channel trade-offs are in `rust/concurrency/threads-channels-and-locks.md`; this practice adds the memory cost. **Evidence:** 200,000 messages of 1 KiB, consumer at 2 µs per message: unbounded peaked at 195,010 queued and 201,000 KiB more resident memory; `sync_channel(64)` at 66 and 292 KiB ✅[^lab]. Total time: unbounded 1.0 s against bounded 1.95 s in the lab's run, whose load was not recorded ✅[^lab]; the bounded run took 0.98 to 1.25 times as long as the unbounded one in ten re-runs on a lightly loaded machine ✅[^lab], and bounded 0.60 to 0.63 s against unbounded 0.54 to 0.59 s in four more ✅[^rerun]; times vary with load. **Exceptions:** a producer that is slower by construction (user input, a timer).

### `RB-C2` Many consumers, one channel
**Prefer:**
```rust
let (tx, rx) = crossbeam_channel::bounded::<Job>(1024);
for _ in 0..workers { let rx = rx.clone(); std::thread::spawn(move || for job in rx { job.run() }); }
```
**Why:** `std::sync::mpsc` allows one consumer, so the Rust Book's pool shares it behind a `Mutex`; crossbeam-channel is multi-producer multi-consumer ✅[^crossbeam]. std's own `mpsc` has been built on crossbeam-channel since 1.67, so the reason to switch is the second consumer, not speed ✅[^rel-167]. **Evidence:** medians 40.6 against 63.8 ms for 1,000,000 jobs, crossbeam faster in 8 of 9 rounds; per-worker counts ranged 43,089 to 289,598 with crossbeam and 12,815 to 381,410 with the shared receiver ✅[^lab]. The Rust Book's pool, which needs no crate, is explained in `rust/concurrency/threads-channels-and-locks.md`.

### `RB-C3` and `RB-C4` Phases and custom queues
**Why:** `Barrier::wait` blocks until every thread has arrived and makes exactly one the leader ✅[^barrier]; `Condvar::wait_while` re-checks its condition after every wake-up ✅[^condvar]. **Evidence:** 4 threads, 3 phases of uneven work: the earliest start of each phase came after the latest end of the previous one; a two-`Condvar` queue with bound 4 never held more than 4 and delivered all 100,000 items ✅[^lab]. Write the queue only when a channel cannot express the operations you need; `Condvar` itself and its loop rule are in `rust/concurrency/threads-channels-and-locks.md`.

### `RB-C5` Clone the configuration out of the lock
**Prefer:**
```rust
let cfg: Arc<Config> = shared.read().unwrap().clone(); // lock held for one Arc clone
use_config(&cfg);                                       // work without the lock
*shared.write().unwrap() = Arc::new(new_config);        // writer swaps the pointer
```
**Why:** a read guard held during work keeps the writer waiting for every reader in progress ✅[^lab]. arc-swap is built for read-mostly data and names the contention of `RwLock<Arc<T>>` as its motivation ✅[^arcswap]. **Evidence:** 6 readers for 2 s, a writer sleeping 1 ms between updates, nine rounds: holding the guard gave a median slowest writer wait of 21.0 ms and 450 updates; cloning the `Arc` 3.0 ms (lower in 8 of 9 rounds) and 931 updates at about the same read rate; `ArcSwap`'s read rate and writer wait against the others were noise (6 or 7 of 9); no variant ever showed a half-updated configuration ✅[^lab]. The size of both gaps depends on load: in re-runs on a lightly loaded machine the clone kept the lower wait in 9 of 12 rounds, but both waits were small (medians 0.14 against 0.99 ms), and the update ratio (cloning ÷ holding the guard) varied from 0.88 to 2.75 between rounds ✅[^lab]; in another re-run without a CPU limit every slowest wait stayed below 1 ms (updates 648 to 672 holding the guard, 803 to 1,359 cloning), and under a 2-CPU quota the waits were equal (65 to 77 ms) while cloning still gave more updates (514 to 530 against 281 to 329) ✅[^rerun]; these timings vary with load.

### `RB-C6` Do not share a counter you can merge
**Prefer:**
```rust
let total = AtomicU64::new(0);
thread::scope(|s| for chunk in data.chunks(n) { s.spawn(|| {
    let local = chunk.iter().filter(|x| hit(x)).count() as u64;
    total.fetch_add(local, Relaxed); // once per thread
}); });
```
**Why:** updating an atomic value invalidates the whole cache line it sits on, which slows the next access by other cores, so slots of different threads on one line slow each other down (false sharing); `CachePadded` aligns each slot to 128 bytes on x86-64 and aarch64 ✅[^cachepadded]. **Evidence:** 8 × 5,000,000 increments, medians: `Mutex<u64>` 878.9 ms, shared `AtomicU64` 338.3 ms, adjacent per-thread atomics 266.7 ms, padded per-thread atomics 47.8 ms, local counts merged once 10.4 ms; the padded slots won in all nine rounds ✅[^lab]. How cache lines cause it: `performance/hardware/false-sharing.md`; the review class across languages: `performance/code-review/problem-classes-language-runtimes.md`, `false-sharing`.

### `RB-C7` `Mutex` first, `RwLock` for long reads
**Why:** in the lab a read lock gained nothing when each read was one lookup, and won when each read summed 1,024 values, so it paid only when readers held it long enough to overlap ✅[^lab]. std's `RwLock` gives no fairness guarantee, its policy is the operating system's ✅[^rwlock]. **Evidence:** 8 threads, medians: one-key lookups, std `Mutex` 269.7 ms and std `RwLock` 363.5 ms (the `Mutex` faster in 6 of 9 rounds: noise), parking_lot `Mutex` 227.6 ms against parking_lot `RwLock` 372.9 ms (9 of 9); summing 1,024 values per read, std `Mutex` 72.2 against `RwLock` 15.6 ms (8 of 9) ✅[^lab]. **Exceptions:** natively on Windows parking_lot's `RwLock` beat its `Mutex` for one-key lookups in 9 of 9 rounds (medians 243.6 against 1,335.0 ms), the reverse of both Linux runs, while std's pair stayed noise ✅[^win]; with parking_lot, measure short reads on the target platform.

### `RB-C8` Spread writes over shards
**Why:** with one lock, every writer waits for every other; with shards, only writers of the same shard do ✅[^lab]. DashMap is such a sharded map, and its methods "may deadlock if called when holding any sort of reference into the map" ✅[^dashmap]. **Evidence:** 8 threads × 500,000 increments over 100,000 keys, medians: one `Mutex<HashMap>` 374.2 ms, 64 shards 293.8 ms, `DashMap` 143.2 ms; each beat the one before it in 8 of 9 rounds ✅[^lab]. **Avoid:** `if let Some(v) = map.get(&k) { map.insert(k2, f(&v)); }` on a `DashMap`.

### `RB-C9` parking_lot is a feature choice; its speed depends on load
**Why:** std's `Mutex::new` has been `const` since 1.63, so `static M: Mutex<Vec<T>> = Mutex::new(Vec::new());` needs no crate ✅[^mutex]; a `static` that needs a non-`const` initializer (a `HashMap`) uses `LazyLock` ✅[^lazylock]. parking_lot's `Mutex` takes 1 byte of state, does not poison, and from 0.13.0 unlocks unfairly unless `unlock_fair` is called ✅[^pl-mutex]; 0.12.x used eventual fairness, forcing a fair unlock on average every 0.5 ms and for critical sections longer than 1 ms ✅[^pl-mutex-012]. **Evidence:** sizes `Mutex<()>` 8 bytes std, 1 byte parking_lot; after a panic inside the lock std returned `Err` (poisoned) and parking_lot the data; `static` with `Mutex::new(HashMap::new())` failed with `E0015` and rustc suggested `LazyLock` ✅[^lab]. **Speed:** under the lab's load one-key lookups were noise (parking_lot faster in 6 of 9 rounds); in a lightly loaded re-run parking_lot's `Mutex` was 1.6 to 1.9 times faster in 3 of 3 rounds, and in a quiet pass on an x86-64 machine 1.5 times faster in 9 of 9 rounds (medians 565.0 against 838.4 ms) ✅[^x64]; natively on Windows on the same laptop it was slower in 9 of 9 (1,335.0 against 993.3 ms) ✅[^win], so measure under your own load, hardware and operating system before switching for speed ✅[^lab].

### `RB-C10` and `RB-C11` Parallel loops and thread counts
**Prefer:** `let total: u64 = items.par_iter().map(cost).sum();` and, where you size a pool yourself, `thread::available_parallelism()?.get()`.
**Why:** rayon runs on a fixed pool with work stealing ✅[^rayon-join], sized from `RAYON_NUM_THREADS` or the logical CPU count ✅[^rayon-pool]; `available_parallelism` reads affinity masks and cgroup quotas on Linux and is a "simplified approximation" ✅[^avail]. **Evidence:** 20,000,000 items, medians: sequential 220.5 ms, rayon 54.5 ms, 8 fixed chunks 96.8 ms (rayon and `thread::scope` each beat sequential, and rayon beat `thread::scope`, each in 8 of 9 rounds); in containers limited to 2 or 1.5 CPUs both `available_parallelism` and rayon's pool followed the quota (2, then 1) ✅[^lab]: rayon's docs speak of the number of logical CPUs but name `available_parallelism` as the way to reproduce its default ✅[^rayon-pool].

### `RB-C12` Block, do not spin
**Why:** a spinning thread keeps its CPU busy for the whole wait; `spin_loop` is meant for bounded spinning followed by a blocking call ✅[^spin], and spinning pays only for very short waits ✅[^atomics-ch9]. **Evidence:** waiting 1 s for a flag, three runs: `spin_loop` and `yield_now` loops used 1,000 to 1,010 ms of CPU, a blocking `recv` at most 10 ms (the clock's resolution); in runs 2 and 3 spinning woke faster (0.5 to 1.4 µs against 145 to 222 µs), in run 1 `spin_loop` woke slower (273 against 183 µs) ✅[^lab].

### `RB-C13` Never call out while holding a lock
**Avoid:**
```rust
for name in self.names.lock().unwrap().iter() { callback(name); } // callback may lock self.names
```
**Why:** std's `Mutex` is not re-entrant: locking it again on the thread that holds it "will not return" (it may panic or deadlock) ✅[^mutex-lock]. Code you call (a callback, an observer, a trait object) can reach the same lock without you seeing it. **Evidence:** the callback's `try_lock` reported `WouldBlock`, its `lock()` made no progress for 2 s; over a snapshot (`let snap = self.names.lock().unwrap().clone();`) it finished ✅[^lab]. The one-statement form of the same deadlock is in `rust/concurrency/threads-channels-and-locks.md`.

## Takeaways
- Every channel between threads has a bound ✅[^lab]. [rule-candidate]
- Hot counters are per thread, merged once; per-thread slots in one array are cache-padded ✅[^lab]. [rule-candidate]
- Read-mostly shared values are `Arc`s swapped under a lock (or `ArcSwap`), never read under a guard held during work ✅[^lab]. [rule-candidate]
- `Mutex` is the default; `RwLock` needs a long read section to pay off ✅[^lab].
- No callbacks under a lock ✅[^lab]. [rule-candidate]
- No unbounded spinning; size pools from `available_parallelism` ✅[^avail]. [rule-candidate]

## Verification status
- Verified: 102 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: programs `y01` to `y13` and `static_init_*` in [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.1 and §4.2, run on 2026-12-01 in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64, 8 CPUs), timing programs in nine rounds; code and raw output there, with the re-runs of 2026-12-02 recorded in its references. [^lab]
- Re-run: on 2026-12-02 in `rustlab-bp:1` (Rust 1.100.0, the lab's `synclab` built offline), `y01_queue_growth` four times per mode, three of them at load average 0.4: unbounded 193,257 to 195,942 queued, +199,440 to +202,192 KiB, 0.54 to 0.59 s; bounded 66 queued, +292 to +304 KiB, 0.60 to 0.63 s; `y04_condvar_queue` once: 100,000 items, length at most 4, 5,657 producer waits; `y05_config_reload`, three rounds without a CPU limit: slowest writer wait 0.08 to 0.71 ms holding the guard and 0.06 to 0.78 ms cloning the `Arc`, updates 648 to 672 and 803 to 1,359; three rounds with `--cpus=2`: waits 65.3 to 75.2 and 68.0 to 76.7 ms, updates 281 to 329 and 514 to 530. [^rerun]
- x86-64 quiet pass: on 2026-12-02 on Windows 11 Pro (Intel Core i7-10750H) in `rustlab-bp:1` rebuilt for linux/amd64 under Docker Desktop 29.9.2, the lab's `synclab` with the same crate versions, run with `--cpuset-cpus=0-7` (8 CPUs) and `--network none`; each script started below a VM load average of 3.0 and a Windows CPU use of 15%; three passes of three rounds, aggregated by the lab's parsers; setup, raw output and win counts in [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.2. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Windows 11 x64 native quiet pass (Smart App Control off): on 2026-12-03 (UTC+7), 00:24 to 00:28, on the same laptop, the lab's `synclab` (same crate versions, `Cargo.lock`) built for `x86_64-pc-windows-msvc` with rustc 1.100.0 and run as Windows processes with no CPU limit (12 logical CPUs: rayon and `y10` used 12 threads, the other programs 8), the timing programs of the lab's scripts, each script started below a Windows CPU use of 15%, nothing else running; three passes of three rounds, aggregated by the lab's parsers (with a UTF-8 and a chunk-count fix); CPU times from `GetProcessTimes` move in 15.6 ms steps; setup, raw output and win counts in [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) §4.2. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [Announcing Rust 1.67.0](https://blog.rust-lang.org/2023/01/26/Rust-1.67.0/) — The Rust Release Team, 2023. Rank 1. Backs: Lookup notes `RB-C2`. [^rel-167]
- [std::sync::mpmc](https://doc.rust-lang.org/std/sync/mpmc/index.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-C2`. [^mpmc]
- [Barrier](https://doc.rust-lang.org/std/sync/struct.Barrier.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-C3`, Lookup notes. [^barrier]
- [Condvar](https://doc.rust-lang.org/std/sync/struct.Condvar.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-C4`, Lookup notes. [^condvar]
- [RwLock](https://doc.rust-lang.org/std/sync/struct.RwLock.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-C7`. [^rwlock]
- [Mutex::new](https://doc.rust-lang.org/std/sync/struct.Mutex.html#method.new) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-C9`, Lookup notes. [^mutex]
- [Mutex::lock](https://doc.rust-lang.org/std/sync/struct.Mutex.html#method.lock) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-C13`. [^mutex-lock]
- [LazyLock](https://doc.rust-lang.org/std/sync/struct.LazyLock.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-C9`. [^lazylock]
- [available_parallelism](https://doc.rust-lang.org/std/thread/fn.available_parallelism.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-C11`, Lookup notes, Takeaways. [^avail]
- [spin_loop](https://doc.rust-lang.org/std/hint/fn.spin_loop.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-C12`, Lookup notes. [^spin]
- [crossbeam_channel](https://docs.rs/crossbeam-channel/0.5.17/crossbeam_channel/) — crossbeam-channel 0.5.17 docs, 2026. Rank 1. Backs: Catalog `RB-C2`, Lookup notes. [^crossbeam]
- [CachePadded](https://docs.rs/crossbeam-utils/0.8.23/crossbeam_utils/struct.CachePadded.html) — crossbeam-utils 0.8.23 docs, 2026. Rank 1. Backs: Catalog `RB-C6`, Lookup notes. [^cachepadded]
- [parking_lot::Mutex](https://docs.rs/parking_lot/0.13.0/parking_lot/type.Mutex.html) — parking_lot 0.13.0 docs, 2026. Rank 1. Backs: Catalog `RB-C9`, Lookup notes. [^pl-mutex]
- [parking_lot::Mutex, 0.12.3: fairness](https://docs.rs/parking_lot/0.12.3/parking_lot/type.Mutex.html) — parking_lot 0.12.3 docs, 2024. Rank 1. Backs: Catalog `RB-C9`, Lookup notes, eventual fairness before 0.13. [^pl-mutex-012]
- [arc_swap](https://docs.rs/arc-swap/1.9.5/arc_swap/) — arc-swap 1.9.5 docs, 2026. Rank 1. Backs: Catalog `RB-C5`, Lookup notes. [^arcswap]
- [DashMap](https://docs.rs/dashmap/6.2.1/dashmap/struct.DashMap.html) — dashmap 6.2.1 docs, 2026. Rank 1. Backs: Catalog `RB-C8`, Lookup notes. [^dashmap]
- [rayon::join](https://docs.rs/rayon/1.12.0/rayon/fn.join.html) — rayon 1.12.0 docs, 2026. Rank 1. Backs: Catalog `RB-C10`, Lookup notes. [^rayon-join]
- [ThreadPoolBuilder::num_threads](https://docs.rs/rayon/1.12.0/rayon/struct.ThreadPoolBuilder.html#method.num_threads) — rayon 1.12.0 docs, 2026. Rank 1. Backs: Lookup notes `RB-C11`. [^rayon-pool]
- [Chapter 9. Building our own locks](https://mara.nl/atomics/building-locks.html) — Mara Bos, Rust Atomics and Locks, 2023. Rank 3. Backs: Lookup notes `RB-C12`. [^atomics-ch9]

## Related
- [synchronization-patterns-deep-dive.md](synchronization-patterns-deep-dive.md) — the programs, outputs and decision map.
- [async-tasks-and-coordination.md](async-tasks-and-coordination.md) — the same shapes with Tokio.
- `rust/concurrency/threads-channels-and-locks.md` — the std primitives and their ownership rules.
- `rust/concurrency/building-a-spinlock-channel-and-arc.md` — how a lock and a channel are built.
- `concurrency/shared-state-and-data-races.md` — the cross-language view.
