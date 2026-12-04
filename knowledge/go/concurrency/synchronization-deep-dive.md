---
schema: deep-dive/v1
topic: go/concurrency
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), linux/arm64 in the golang:1.27.4 image on an Apple M2 (8 cores), GOMAXPROCS 8", "golang.org/x/sync v0.25.0, golang.org/x/time v0.16.0", "timings: one shared, busy machine; ratios hold for this setup only", "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H (6 cores), shared host; directions only", "native re-run 2026-12-03: Windows 11 x64 native (Smart App Control off), Go 1.27.4 windows/amd64, Intel i7-10750H, quiet machine; §4.1, §4.2, §4.3, §4.7 queue, §4.8, §4.9, §4.12 and the §6.1 defer row"]
last-updated: 2026-12-03
last-verified: 2026-12-03
synthesized-into:
  - { path: go/best-practices/concurrency-and-synchronization.md, on: 2026-12-03 }
tags: [go, golang, synchronization, mutex, rwmutex, starvation, semaphore, channels, hchan, select, sync-map, sync-pool, atomic, read-copy-update, sharding, false-sharing, deadlock, cond, rate-limiting, worker-pool]
ranked-sources: true
---

# Go synchronization deep dive: inside the primitives, what they cost, and a recipe per problem

## Summary
**TL;DR:** Go's `sync` primitives are built from the same few mechanisms: an atomic instruction for the fast path, a short spin (in `Mutex`), and parking the goroutine when it must wait, through a runtime semaphore keyed by address for `Mutex`, `RWMutex` and `WaitGroup` ✅[^mutex-src] ✅[^sema-src]; a channel send or receive is always a runtime call, and a blocking one takes the channel's own lock (which also spins briefly) and, when it must wait, parks on the wait queues inside the channel ✅[^chan-src] ✅[^spinbit-src]. What a primitive costs depends far more on how many goroutines touch the same memory than on the primitive: in the lab one shared atomic counter took 4.4 ns per increment on 1 CPU and 19 ns on 8, while per-goroutine counters merged at the end stayed near 1 ns, and a channel-owned counter took 128 to 164 ns ✅[^lab]. A quiet native Windows run on an Intel CPU kept those directions but changed the order of designs in several examples (read-write locks, `sync.Map`, CAS loops, batching), so the order, too, belongs to the machine ✅[^native]. The cheapest correct design shares nothing on the hot path (sharding, read-copy-update with `atomic.Pointer`, batching), and the right primitive is chosen by problem, not by habit.
**Use this when:** you choose between a mutex, a read-write lock, an atomic, a channel, `sync.Map`, sharding or a worker pool; a profile shows lock contention; you debug a deadlock, a lost wake-up or tail latency on a lock; you want to know what `sync.Mutex` does under contention.
**Depth:** the layers from user code to the scheduler; `Mutex` normal and starvation modes with the constants of the Go 1.27.4 source; `RWMutex`, `WaitGroup`, `Once`, `Cond`, channels and `select`, `sync.Map`, `sync.Pool`, atomics down to arm64 instructions; twelve measured examples (counters, read-mostly maps, a read-write crossover, lock wait under contention, locks across I/O, lock-order deadlocks, broadcast and condition loops, tiny tasks, channel buffers, rate limiting, contention profiles, configuration swaps); a reference table per primitive; popular beliefs checked against the measurements.

## 1. Mental model

### 1.1 Words first

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Critical section | Code that only one goroutine at a time may run, because it reads and writes shared data | The one changing room in a small shop |
| Contention | Several goroutines want the same lock or memory word at the same moment | Five people reaching for one door handle |
| Spinning | Retrying a lock in a short busy loop instead of sleeping, hoping it frees in a few nanoseconds | Waiting at the door with your hand on the handle instead of sitting down |
| Parking | The runtime takes a blocked goroutine off the CPU and runs another until something wakes it | Taking a numbered ticket and sitting in the waiting room |
| Handoff | The goroutine that releases a lock gives it directly to a chosen waiter | A cashier calling the next ticket number, so nobody can cut in |
| Barging | A newly arriving goroutine takes a free lock ahead of a goroutine that was already waiting | Someone walking in and grabbing the room while the ticket holder stands up |
| Starvation | A waiter loses to bargers again and again and waits far longer than everyone else | The ticket holder who never gets called |
| Runtime semaphore | The runtime's sleep-and-wake-up service, keyed by a memory address, that `Mutex`, `RWMutex` and `WaitGroup` park on | A pager system: you sleep until the restaurant buzzes your pager |
| Compare-and-swap (CAS) | One instruction that writes a new value only if the memory still holds the expected old value | "Change the price to 12 only if it still says 10" |
| Read-copy-update (RCU) | Readers use the current version through one pointer; a writer builds a new copy and swaps the pointer | Printing a new menu and swapping it on the stand; diners keep reading their old copy |
| Sharding | Splitting one hot value or map into many pieces that different goroutines use | Several checkout lanes instead of one |
| False sharing | Two independent values in the same CPU cache line, so writes to one slow down the other | Two people writing on one shared sheet of paper and passing it back and forth |
| Broadcast | Waking every goroutine waiting for one event | A fire alarm, not a tap on one shoulder |

### 1.2 Which problem, which primitive

| Coordination problem | First choice | Why |
|---|---|---|
| Keep several fields consistent with each other | `sync.Mutex` | One lock guards an invariant over many fields; an atomic guards one word |
| Count events or flip a flag | `atomic.Int64`, `atomic.Bool` | One instruction, no lock, no parking (measured in §4.1) |
| A counter many goroutines bump in a hot loop | Per-goroutine counts merged once, or padded shards | Nothing shared on the hot path (§4.1) |
| Data read constantly and replaced rarely (configuration) | `atomic.Pointer[T]` with copy-on-write | Readers never write shared memory (§4.12) |
| A map read and written by many goroutines | A sharded map, or `sync.Map` for its two documented cases | Measured crossover in §4.2 |
| Hand work or ownership to another goroutine | A channel | The value moves with the message; see `go/concurrency/goroutines-and-channels.md` |
| Tell every waiter "it happened" once | `close(ch)` | A closed channel wakes all receivers, now and later (§4.7) |
| Wait for a condition that becomes true and false again | `sync.Cond` with `Wait` in a `for` loop, or a channel per state change | §4.7 |
| Cap the number of goroutines working at once | A fixed worker pool, `errgroup.SetLimit` | §4.8; patterns in `go/concurrency/patterns-and-goroutine-leaks.md` |
| Cap the rate of events per second | `golang.org/x/time/rate` | Token bucket with a burst; a `time.Ticker` drops ticks (§4.10) |

## 2. Concept architecture

The layers a blocking call goes through, top to bottom:

```
user code            mu.Lock()     ch <- v     wg.Wait()     cond.Wait()     once.Do(f)
                         │            │            │              │              │
sync types           fast path: one atomic instruction (CAS, add, load) — no runtime call
                     (Cond.Wait has no fast path: it always takes a ticket and waits in the runtime)
channels             always a runtime call (chansend1, chanrecv1) that takes the channel's own lock,
                     a runtime lock that spins briefly before it sleeps
                         │ contended   │ no partner / buffer full
                         ▼            ▼
spin (Mutex only)    up to 4 short spins, only on multicore, with at least one other P running and an empty local run queue
                         ▼
runtime semaphore    semacquire / semrelease, sudog queued per address (runtime/sema.go)
channel wait queues  sendq / recvq of the channel (runtime/chan.go)
                         ▼
scheduler            gopark: goroutine off the CPU, state shown in tracebacks ("[sync.Mutex.Lock]")
                     goready: put back on a run queue when woken
```

- The fast path of `Mutex.Lock` is one compare-and-swap of the state word from 0 to locked; only when it fails does the slow path run ✅[^mutex-src].
- The runtime semaphore is described in its own source as a way to "implement sleep and wakeup" in the contended case of other primitives, with one `sudog` per waited-on address in a balanced tree, the other waiters on that address in a list behind it, spread over 251 roots ✅[^sema-src].
- Channels do not use that semaphore: each channel has its own lock, a circular buffer and two wait queues, `recvq` and `sendq` ✅[^chan-src].
- A blocking channel send or receive has no lock-free fast path: it is a call into the runtime (`go tool objdump` of `ch <- v` showed `CALL runtime.chansend1(SB)` ✅[^rerun]), and a blocking `chansend` or `chanrecv` takes the channel's lock before it looks at the buffer or the queues; only a non-blocking attempt (a `select` with `default`) that finds the channel full (send) or empty (receive) returns without it ✅[^chan-src]. That runtime lock spins on a multiprocessor before it sleeps ✅[^spinbit-src]. `Cond.Wait` has no fast path either: it always suspends the goroutine until `Signal` or `Broadcast` ✅[^sync-pkg].
- On arm64, `atomic.Int64.Add` compiled in the default `GOARM64=v8.0` mode to a run-time check of a CPU feature flag, then either the single instruction at bytes `f8e10040` (the LSE, Large System Extensions, atomic add, which `go tool objdump` printed as `?`) or a load-exclusive/store-exclusive retry loop (`LDAXR`, `ADD`, `STLXR`, `CBNZ`); with `GOARM64=v8.1` only the single instruction was left; `Load` was `LDAR` and `Store` was `STLR` in both modes ✅[^lab]. The Go runtime's own atomics check the same feature flag (`ARM64HasATOMICS`) before choosing between the two forms ✅[^atomic-asm-src], and `go help environment` documents that LSE is on by default from `GOARM64=v8.1` ✅[^lab].

## 3. How it works

### 3.1 `sync.Mutex`: normal mode, spinning and starvation mode

Since Go 1.24 the implementation lives in `internal/sync/mutex.go`; `sync.Mutex` wraps it ✅[^mutex-src]. The state is one `int32`:

| Bits | Meaning |
|---|---|
| bit 0 `mutexLocked` | held |
| bit 1 `mutexWoken` | a waiter has been woken, so `Unlock` need not wake another |
| bit 2 `mutexStarving` | starvation mode is on |
| bits 3 and up (`mutexWaiterShift = 3`) | number of waiting goroutines |

These constants are in the Go 1.27.4 source ✅[^mutex-src]. The flow of a contended `Lock`:

1. **Fast path.** CAS the state from 0 to `mutexLocked`; success means the lock is taken without any runtime call ✅[^mutex-src].
2. **Spin.** While the mutex is locked and not starving, the goroutine may spin. The runtime allows it only on a machine with more than one CPU, when GOMAXPROCS is greater than the number of idle Ps plus spinning threads (Ms) plus one, that is, when at least one other P is running, when the current P's local run queue is empty, and for at most `active_spin = 4` rounds of `active_spin_cnt = 30` processor-yield instructions ✅[^proc-src] ✅[^spinbit-src].
3. **Queue.** It adds itself to the waiter count and parks on the runtime semaphore keyed by the mutex address ✅[^mutex-src] ✅[^sema-src].
4. **Normal mode.** Waiters are queued first-in, first-out, but a woken waiter does not own the mutex: it competes with goroutines that just arrived and are already on a CPU, and it often loses; a loser goes back to the front of the queue ✅[^mutex-src].
5. **Starvation mode.** A waiter that fails to get the mutex for more than 1 ms (`starvationThresholdNs = 1e6`) switches the mutex to starvation mode. Then `Unlock` hands ownership directly to the waiter at the front, and new arrivals neither spin nor take the lock: they queue at the tail ✅[^mutex-src].
6. **Back to normal.** The waiter that receives ownership switches back to normal mode if it is the last waiter or it waited less than 1 ms ✅[^mutex-src].

The source states the trade-off: normal mode is "considerably better" for throughput, because a goroutine can take the mutex several times in a row even with blocked waiters, while starvation mode prevents pathological tail latency ✅[^mutex-src]. §4.4 measures both sides.

### 3.2 `sync.RWMutex`

- It holds a `Mutex` `w` for writers, a writer semaphore, a reader semaphore, a reader count and a count of readers still leaving ✅[^rw-src].
- `Lock` first takes `w`, then subtracts `rwmutexMaxReaders = 1 << 30` from the reader count, so every later `RLock` sees a negative count and parks; the writer then waits for the readers that were already inside ✅[^rw-src].
- So once a writer waits, new readers block until it has finished, which rules out recursive read locking ✅[^rw-src]. In the lab, a reader that arrived while a writer was waiting behind another reader waited 84 to 86 ms; without the pending writer it waited 0 to 1 µs ✅[^lab].
- Every `RLock` and `RUnlock` is an atomic add on the one shared reader count. That is a write to a shared cache line, which is why read locks stop scaling when the critical section is very short (§4.2, §4.3).

### 3.3 `WaitGroup` and `Once`

- `WaitGroup` packs its task counter (the high 32 bits), a flag for `testing/synctest` bubbles (bit 31) and the number of waiters (bits 0 to 30) into one 64-bit atomic word; `Wait` parks on the runtime semaphore until the counter is zero ✅[^wg-src].
- `Once.Do` checks an atomic `done` flag first. Its source explains why a single CAS is not enough: `Do` must not return before `f` has finished, so a second caller must wait, and the slow path therefore takes a mutex ✅[^once-src].

### 3.4 `sync.Cond`

- `Wait` unlocks `c.L`, parks, and locks `c.L` again before it returns; it returns only after `Broadcast` or `Signal` ✅[^sync-pkg]. `Cond` parks on its own ticket list (`notifyList`, also in `runtime/sema.go`), not on the address-keyed semaphore ✅[^sema-src].
- Because `c.L` is not held while the goroutine waits, the condition may be false again when `Wait` returns, so the documentation tells callers to wait in a `for !condition() { c.Wait() }` loop ✅[^sync-pkg].
- A `Broadcast` that happens before a goroutine calls `Wait` is not remembered: the waiter blocks until the next one (§4.7).
- The package documentation says that for many simple cases channels are better: `Broadcast` corresponds to closing a channel and `Signal` to a send ✅[^sync-pkg].

### 3.5 Channels and `select`

- A channel is an `hchan`: a count and capacity, a pointer to a circular buffer with send and receive indexes, the `closed` flag, the queues of blocked receivers (`recvq`) and senders (`sendq`), and one lock that protects all of it ✅[^chan-src].
- When a receiver is already waiting, a send copies the value directly to that receiver, bypassing the buffer even if the channel has one ✅[^chan-src].
- Otherwise a send goes into the buffer if there is room, or the sender queues on `sendq` and parks. An unbuffered channel therefore always pairs a sender with a receiver, which is why each message costs two goroutine switches in a producer/consumer pair (§4.9).
- `select` builds a random poll order of its cases (`cheaprandn`) and locks the channels it involves in one fixed order, sorted by their addresses ✅[^select-src]. A fixed lock order is the same rule that prevents the deadlock of §4.6, applied inside the runtime.
- What each channel operation does on a nil, open or closed channel is in `go/concurrency/goroutines-and-channels.md`; the happens-before edges are in `go/concurrency/memory-model-and-data-races.md`.

### 3.6 `sync.Map`

- In Go 1.27.4, `sync.Map` is a thin wrapper around `internal/sync.HashTrieMap[any, any]` ✅[^map-src]. The Go 1.24 release notes announced the new implementation: modifications of disjoint key sets are much less likely to contend on larger maps, and loads need no ramp-up time ✅[^go124].
- There is no switch back: building with `GOEXPERIMENT=nosynchashtriemap` failed in Go 1.27.4 with `go: unknown GOEXPERIMENT synchashtriemap` ✅[^lab].
- Keys and values are `any`. Every `Store` to an existing key allocates a new trie entry ✅[^hashtrie-src] (48 bytes on linux/amd64 even when key and value are already interfaces ✅[^rerun]), and an `int` value outside 0 to 255 is boxed in another 8 bytes ✅[^iface-src] ✅[^rerun]: the 50%-write benchmark allocated 31 bytes and 1 object per operation on average ✅[^lab].
- The documentation still names two cases where it beats a map with a lock: keys written once and read many times, and goroutines working on disjoint key sets ✅[^sync-pkg].

### 3.7 `sync.Pool`

- Each P has a `poolLocal` with one `private` item that only that P uses and a `shared` chain that other Ps may steal from ✅[^pool-src].
- At each garbage collection the primary cache becomes the victim cache and the old victim cache is dropped; `Get` tries the victim cache after the local and stolen items ✅[^pool-src]. An unused item therefore survives one collection, in the victim cache, and is dropped by the second ✅[^pool-src] ✅[^rerun].
- What to pool and the measured gain are in `go/best-practices/performance-and-memory.md`.

### 3.8 Atomics

`sync/atomic` operations are sequentially consistent ✅[^mem]. On arm64 they are single instructions or a short retry loop (§2). They make one word safe; they cannot keep two words consistent with each other, and a compare-and-swap loop retries more as contention grows (§4.1).

## 4. Worked examples

Every example ran on 2026-12-01 in the `golang:1.27.4` image (linux/arm64, GOMAXPROCS 8, `go 1.27.4` in `go.mod`) on an Apple M2 laptop with 8 cores that was running other jobs; the one-minute load average was 4.7 to 15.7 during the runs ✅[^lab]. Benchmarks ran with `-count 10` and were compared with benchstat (`golang.org/x/perf` `v0.0.0-20261117185222-4febdb082b2c`), whose `±` is the spread of the 10 runs ✅[^lab]. The lab programs and raw outputs are not published; each example below gives the core lines of its program and the measured results. Read the ratios, not the absolute nanoseconds: on another machine the numbers move, and even the order of two designs can change with the machine: on an x86-64 re-run `RWMutex` beat `Mutex` for one-integer reads on 8 CPUs, and `sync.Map` beat a single `Mutex` at 50% reads ✅[^rerun]. With `b.RunParallel`, ns/op is wall time divided by all operations of all goroutines, so with 8 goroutines a perfect design gets 8 times cheaper.

**Native Windows re-run on a quiet machine.** On 2026-12-03 the timed examples §4.1, §4.2, §4.3, §4.7 (queue throughput), §4.8, §4.9 and §4.12, and the `defer` row of §6.1, ran again on Windows 11 x64 native (Smart App Control off), Go 1.27.4 `windows/amd64`, Intel i7-10750H (6 cores, 12 threads), with nothing else running: processor time was 9 to 13% and the processor queue 0 to 0.2 before each group (Windows has no load average) ✅[^native]. The programs were rebuilt from this section's descriptions, so a design the section does not fully describe (the queue of §4.7, the writer of §4.12) may differ from the original. Each subsection below gives those medians of 10 runs after the Apple M2 ones and lists where the order of the designs changed.

### 4.1 One shared counter, seven designs

Each design counts `b.N` increments made by GOMAXPROCS goroutines, and the benchmark fails if an update is lost ✅[^lab].

```go
mu.Lock(); n++; mu.Unlock()                       // mutex
n.Add(1)                                          // atomic.Int64
for { old := n.Load(); if n.CompareAndSwap(old, old+1) { break } } // CAS loop
inc <- struct{}{}                                 // channel to one owner goroutine
shards[id].Add(1)                                 // 64 atomics, 8 bytes apart
padded[id].n.Add(1)                               // 64 atomics, 128 bytes apart
local++ /* then one n.Add(local) at the end */    // local count, merged once
```

| Design | 1 CPU | 2 CPUs | 4 CPUs | 8 CPUs |
|---|---|---|---|---|
| `Mutex` | 8.8 ns | 30.8 ns | 40.3 ns | 43.2 ns |
| `atomic.Int64.Add` | 4.4 ns | 11.5 ns | 16.8 ns | 19.2 ns |
| CAS loop | 13.2 ns | 19.7 ns | 33.0 ns | 54.1 ns |
| Channel to an owner goroutine | 157 ns | 164 ns | 128 ns | 141 ns |
| Shards 8 bytes apart | 4.9 ns | 11.5 ns | 18.1 ns | 22.5 ns |
| Shards 128 bytes apart | 5.5 ns | 2.5 ns | 1.7 ns | 3.2 ns |
| Local count, merged once | 0.9 ns | 0.5 ns | 0.6 ns | 1.3 ns |

Medians of 10 runs ✅[^lab]. What it shows:
- Every design that writes one shared word got slower as CPUs were added; the atomic stayed about 2 to 2.7 times cheaper than the mutex at every CPU count ✅[^lab].
- The CAS loop retried 0.14 times per increment on 2 CPUs and 0.78 on 8 ✅[^lab]: hand-written CAS loops are slower than the built-in `Add` and get worse with contention.
- Shards 8 bytes apart were no better than one atomic: neighbours share cache lines, so the writes still collide (false sharing, explained in `performance/hardware/false-sharing.md`). The same shards 128 bytes apart were 4.6 to 9.9 times cheaper than one atomic on 2 to 8 CPUs (11.5 ÷ 2.5, 16.8 ÷ 1.7, 19.2 ÷ 3.2) ✅[^lab].
- The channel-owned counter was the slowest at every CPU count, with a spread of up to ±137% ✅[^lab]: each increment is a full handoff between goroutines.
- No design allocated ✅[^lab].

Windows 11 x64 native, quiet machine, medians of 10 runs ✅[^native]:

| Design | 1 CPU | 2 CPUs | 4 CPUs | 8 CPUs |
|---|---|---|---|---|
| `Mutex` | 12.3 ns | 15.8 ns | 26.9 ns | 40.8 ns |
| `atomic.Int64.Add` | 6.07 ns | 13.8 ns | 17.0 ns | 18.8 ns |
| CAS loop | 7.96 ns | 33.5 ns | 62.6 ns | 92.7 ns |
| Channel to an owner goroutine | 210 ns | 289 ns | 327 ns | 403 ns |
| Shards 8 bytes apart | 6.32 ns | 15.2 ns | 17.7 ns | 18.7 ns |
| Shards 128 bytes apart | 6.31 ns | 3.46 ns | 1.88 ns | 1.24 ns |
| Local count, merged once | 1.47 ns | 0.77 ns | 0.41 ns | 0.24 ns |

Same on Windows: every design that writes one shared word got slower with each CPU added, the atomic stayed cheaper than the mutex (1.1 to 2.2 times), shards 8 bytes apart were no better than one atomic, and the channel was the slowest at every CPU count, 10 to 18 times the mutex ✅[^native]. Different on Windows: the CAS loop was cheaper than the mutex only on 1 CPU and retried far more (0.80, 1.56 and 2.69 times per increment on 2, 4 and 8 CPUs, against 0.14, 0.31 and 0.78); padded shards gained more, 4.0 to 15.2 times cheaper than one atomic on 2 to 8 CPUs; and local counts kept getting cheaper up to 8 CPUs ✅[^native].

### 4.2 A read-mostly map at 50, 90, 99 and 100% reads

1,024 integer keys; writes overwrite existing keys. Designs: one `Mutex` around a map, one `RWMutex` around a map, `sync.Map`, and 64 shards of mutex plus map, each shard padded to 128 bytes ✅[^lab].

| Reads | `Mutex` | `RWMutex` | `sync.Map` | 64 shards |
|---|---|---|---|---|
| 50% | 73.7 ns | 62.7 ns | 116.3 ns | 16.3 ns |
| 90% | 66.4 ns | 23.2 ns | 26.1 ns | 12.1 ns |
| 99% | 57.4 ns | 12.2 ns | 6.1 ns | 10.9 ns |
| 100% | 57.9 ns | 69.7 ns | 4.4 ns | 10.9 ns |

8 CPUs, medians of 10 runs ✅[^lab]. On 1 CPU the plain `Mutex` map was among the fastest at every mix (10.0 to 22.3 ns) and `sync.Map` the slowest (17.3 to 122 ns) ✅[^lab]. What it shows:
- With writes in the mix (50%), the sharded map was 4.5 times cheaper than one mutex, and on the Apple M2 lab `sync.Map` was the slowest design ✅[^lab]. On an x86-64 re-run (shared machine, so directions only) the 64 shards were again the fastest at 50% reads on 8 CPUs, but `sync.Map` was about 2.5 times faster than one `Mutex`; on 1 CPU it was the slowest there too ✅[^rerun].
- `sync.Map` won only when writes were rare or absent (99% and 100% reads) — its documented "written once, read many times" case ✅[^lab] ✅[^sync-pkg].
- On the Apple M2 lab, `RWMutex` with 100% reads (69.7 ns) was slower than with 99% reads (12.2 ns) and slower than a plain `Mutex` ✅[^lab]. Each `RLock`/`RUnlock` writes the shared reader count (§3.2), so with a one-line critical section the readers fight over that one cache line; this one result is noisy and is a reason to measure, not a rule.

Windows 11 x64 native, quiet machine, 8 CPUs, medians of 10 runs ✅[^native]:

| Reads | `Mutex` | `RWMutex` | `sync.Map` | 64 shards |
|---|---|---|---|---|
| 50% | 71.4 ns | 72.9 ns | 32.3 ns | 19.2 ns |
| 90% | 64.3 ns | 113.5 ns | 12.8 ns | 16.0 ns |
| 99% | 59.1 ns | 96.3 ns | 8.1 ns | 15.2 ns |
| 100% | 58.1 ns | 50.8 ns | 6.8 ns | 14.1 ns |

On 1 CPU the plain `Mutex` map was again among the fastest (22.8 to 24.5 ns) and `sync.Map` the slowest (30.6 to 88.7 ns) ✅[^native]. The order changed in three places on Windows ✅[^native]:
- At 50% reads `sync.Map` was the second fastest, 2.2 times cheaper than one `Mutex`, as in the x86-64 container re-run; the shards stayed the fastest, 3.7 times cheaper than one mutex.
- `sync.Map` already won at 90% reads, not only at 99 and 100%.
- `RWMutex` was the slowest design at 90% and 99% reads (113.5 and 96.3 ns), slower than at 100% (50.8 ns), where it beat the plain `Mutex`. On the M2 it was the opposite: fast at 90 and 99%, slow at 100%. Which mix hurts `RWMutex` depends on the machine.

### 4.3 Where `RWMutex` starts to beat `Mutex`

100% reads; the read critical section sums `cs` integers ✅[^lab].

| Critical section | `Mutex`, 8 CPUs | `RWMutex`, 8 CPUs | Ratio |
|---|---|---|---|
| 1 integer | 43.1 ns | 63.6 ns | `RWMutex` 1.5× slower |
| 16 integers | 46.4 ns | 64.4 ns | `RWMutex` 1.4× slower |
| 256 integers | 154 ns | 83.7 ns | `RWMutex` 1.8× faster |
| 4,096 integers | 1,499 ns | 314 ns | `RWMutex` 4.8× faster |

On 1 CPU the two were equal within 4% ✅[^lab]. On the Apple M2 lab, `RWMutex` paid for itself only when readers really overlapped: several CPUs and a read section long enough (here between 16 and 256 integer additions) that holding it outweighed the shared reader-count write. On an x86-64 re-run (Intel i7-10750H, shared machine, so directions only) `RWMutex` was faster than `Mutex` on 8 CPUs at 1, 16 and 256 integers, about 2.6 times for one integer ✅[^rerun]: the crossover depends on the CPU, so measure it on the hardware that runs the code.

The quiet native Windows run on the same Intel CPU confirmed the x86-64 direction ✅[^native]:

| Critical section | `Mutex`, 8 CPUs | `RWMutex`, 8 CPUs | Ratio |
|---|---|---|---|
| 1 integer | 46.3 ns | 39.0 ns | `RWMutex` 1.2× faster |
| 16 integers | 54.7 ns | 39.0 ns | `RWMutex` 1.4× faster |
| 256 integers | 150 ns | 41.9 ns | `RWMutex` 3.6× faster |
| 4,096 integers | 1,694 ns | 312 ns | `RWMutex` 5.4× faster |

On 1 CPU the two were within 2% up to 16 integers, and `RWMutex` was 7 to 9% slower at 256 and 4,096 ✅[^native]. So on 8 CPUs `RWMutex` already won at one integer on this Intel CPU, while on the Apple M2 the crossover was between 16 and 256.

### 4.4 Lock wait under contention: starvation mode bounds the tail

A "hog" goroutine re-locks in a tight loop (50 increments per hold); a second goroutine takes the lock 2,000 times, 100 µs apart, and records how long each `Lock` waited and how many times the hog took the lock meanwhile ✅[^lab]. Three locks: `sync.Mutex`, a channel of capacity 1 used as a lock (first-in, first-out), and a CAS spin lock with no queue.

| Lock | Wait p50 | Wait p99 | Wait max | Waits over 2 ms | Hog throughput |
|---|---|---|---|---|---|
| `sync.Mutex` | 1 µs | 3.0 to 3.4 ms | 4.1 to 4.5 ms | 71 to 155 of 2,000 | 37.9 to 44.1 M locks/s |
| channel as lock | 1 µs | 16 to 309 µs | 3.0 to 4.4 ms | 2 to 4 of 2,000 | 24.2 to 25.9 M locks/s |
| CAS spin lock | 1 to 5 µs | 32 to 103 µs | 6.1 to 7.0 ms | 3 to 7 of 2,000 | 45.5 to 45.8 M locks/s |

Three rounds ✅[^lab]. What it shows:
- `sync.Mutex` let the hog barge: at p99 the hog took the lock 64,029 to 75,820 times while the other goroutine waited ✅[^lab]. That is normal mode working as designed (§3.1).
- Its worst wait stayed between 4.1 and 4.5 ms in every round, below the spin lock's 6.1 to 7.0 ms ✅[^lab]: once a waiter has waited 1 ms, starvation mode hands it the lock. The bound is a few milliseconds, not 1 ms, because the waiter must first wake up, see that it waited too long, and queue again.
- The first-in, first-out channel lock had the best p99 but 40% less throughput than the mutex ✅[^lab]. Fairness costs throughput; `sync.Mutex` picks throughput and caps the worst case.

### 4.5 A lock held across a slow call

Eight goroutines × 25 operations; each operation reads a shared value and makes a 2 ms call (a sleep standing for disk or network I/O). One version holds the mutex during the call; the other copies the value, unlocks, then calls ✅[^lab].

| Run | Lock held across the call | Copy, unlock, then call | Ratio |
|---|---|---|---|
| 1 to 5 | 623 to 665 ms (301 to 321 ops/s) | 76 to 87 ms (2,300 to 2,626 ops/s) | 7.2× to 8.6× |

✅[^lab]. With the lock held, 200 calls of 2 ms run one after another (about 400 ms of pure waiting plus scheduling); unlocked, eight run at once. The ratio approaches the number of goroutines.

### 4.6 Lock-order deadlock: detected only with no timer, network wait or cgo

Two goroutines take locks `a` then `b` and `b` then `a` in loops ✅[^lab].

| Variant | Result |
|---|---|
| Only those goroutines and `main` waiting in `wg.Wait()`, in a binary not linked with cgo (re-run: `CGO_ENABLED=0`) | `fatal error: all goroutines are asleep - deadlock!`, exit status 2, two goroutines shown as `[sync.Mutex.Lock]` |
| The same plus a goroutine reading a `time.Ticker` | No error; the process hung until `timeout` sent `SIGQUIT` after 3 s (exit status 124); the dump showed both goroutines in `[sync.Mutex.Lock]` |
| The same plus an HTTP listener | No error; hung the same way, the listener in `[IO wait]` |
| The first variant, linked with cgo (the program imports `net`; the image builds with `CGO_ENABLED=1`) | No error; hung until `timeout` sent `SIGQUIT` (exit status 124); the dump showed `main` in `[sync.WaitGroup.Wait]` and both goroutines in `[sync.Mutex.Lock]` ✅[^rerun] |
| Both goroutines take `a` before `b` | `done: 200000 a-then-b acquisitions, no deadlock`, exit status 0 |

✅[^lab]. The runtime reports a deadlock only when no thread is running and no timer is pending ✅[^proc-src]: a ticker (a pending timer), a listener (a thread waiting in the network poller), a signal handler (`signal.Notify`, whose goroutine waits in a system call) or a binary linked with cgo hides it, even when every goroutine is blocked, which is the normal state of a service ✅[^rerun]. The fix is one documented lock order, and the tool to find a hang is a goroutine dump (`SIGQUIT` or `/debug/pprof/goroutine?debug=2`), whose state names are listed in §5.1.

### 4.7 Broadcast: `close(ch)` against `sync.Cond`

**One-shot event, 1,000 waiters** ✅[^lab]:

| Mechanism | Woken | A waiter that arrives after the event |
|---|---|---|
| `close(ch)` | 1,000 of 1,000 | returns at once |
| `cond.Broadcast()`, waiter with the `for !done { Wait() }` loop | 1,000 of 1,000 | returns at once (it checks `done` first) |
| `cond.Broadcast()`, waiter with a bare `Wait()` | — | still blocked after 200 ms: the broadcast is not remembered |
| one send on a channel | 1 of 10 | — |

**A bounded queue with `Cond`, consumers using `if` instead of `for`.** `Put` calls `Broadcast`, so several consumers wake for one item. Over five trials of 20,000 items, consumers written `if empty { Wait() }` woke up to an empty queue 25, 4, 3, 31 and 9 times; with `for empty { Wait() }` the count was 0 in every trial ✅[^lab]. In real code the next line, `items[0]`, would panic with an index out of range.

**Throughput of the same bounded queue (capacity 64), `Cond` against a buffered channel, 8 CPUs:** with 1 producer and 1 consumer `Cond` took 21.3 ns per item and the channel 30.8 ns; with 4 pairs `Cond` took 110.6 ns and the channel 35.4 ns ✅[^lab]. The channel scaled better as goroutines were added. On Windows 11 x64 native (quiet machine, 8 CPUs), a rebuilt queue whose `Put` and `Get` both call `Broadcast` on one `Cond` was faster than the channel in both cases: 69.7 against 85.1 ns per item with 1 pair, 152.4 against 168.0 ns with 4 pairs ✅[^native]. The 4-pair order is reversed from the M2 run; since the original queue is not published, this may come from the queue's design as much as from the machine, so measure your own queue.

### 4.8 10,000 tiny tasks

Each task sums 16 integers ✅[^lab].

| Design | Per task, 1 CPU | Per task, 8 CPUs | Allocations per 10,000 tasks |
|---|---|---|---|
| Sequential loop | 6.4 ns | 6.3 ns | 0 |
| One goroutine per task (`wg.Go`) | 278.6 ns | 249.6 ns | 20,001 (469 KiB) |
| `errgroup` with `SetLimit(GOMAXPROCS)` | 250.6 ns | 270.6 ns | 20,002 (469 KiB) |
| GOMAXPROCS workers reading indexes from a channel | 32.8 ns | 37.0 ns | 19 |
| Workers taking batches of 256 indexes | 6.8 ns | 6.5 ns | 19 |

✅[^lab]. For work this small, starting a goroutine cost about 40 times the work itself, and `SetLimit` did not help because it still starts one goroutine per task. Batching brought the cost back to the sequential level; with this little work per task, 8 CPUs could not beat one CPU.

Windows 11 x64 native, quiet machine, medians of 10 runs ✅[^native]:

| Design | Per task, 1 CPU | Per task, 8 CPUs | Allocations per 10,000 tasks |
|---|---|---|---|
| Sequential loop | 8.05 ns | 7.62 ns | 0 |
| One goroutine per task (`wg.Go`) | 593.4 ns | 289.4 ns | 20,001 (391 KiB) |
| `errgroup` with `SetLimit(GOMAXPROCS)` | 529.5 ns | 564.8 ns | 20,002 (391 KiB) |
| GOMAXPROCS workers reading indexes from a channel | 171.0 ns | 250.6 ns | 4 on 1 CPU, 18 on 8 |
| Workers taking batches of 256 indexes | 8.70 ns | 5.28 ns | 4 on 1 CPU, 18 on 8 |

On 1 CPU the order is the M2's ✅[^native]. Different on Windows: a goroutine per task cost 74 times the task on 1 CPU and 38 times on 8; workers fed one index at a time were close to a goroutine per task on 8 CPUs (250.6 against 289.4 ns), not 7 times cheaper; and batches on 8 CPUs beat the sequential loop, 5.28 against 7.62 ns, so here 8 CPUs did help once the work was batched ✅[^native].

### 4.9 Channel buffer size for a producer/consumer pair

One producer sends integers to one consumer ✅[^lab].

| Capacity | 1 CPU | 8 CPUs |
|---|---|---|
| 0 (unbuffered) | 105.2 ns | 90.3 ns |
| 1 | 79.2 ns | 68.2 ns |
| 64 | 30.9 ns | 30.6 ns |
| 1,024 | 29.0 ns | 29.4 ns |

✅[^lab]. A buffer lets the pair work in bursts instead of switching on every value: capacity 64 was about 3 times cheaper per message than unbuffered, and 1,024 added almost nothing over 64.

Windows 11 x64 native, quiet machine, medians of 10 runs ✅[^native]: unbuffered 210.9 ns (1 CPU) and 273.3 ns (8 CPUs), capacity 1 159.9 and 214.2 ns, 64 54.3 and 89.1 ns, 1,024 49.8 and 65.8 ns. The order is the same, and 64 was 3.9 and 3.1 times cheaper than unbuffered ✅[^native]. Different on Windows: every size was slower on 8 CPUs than on 1, and on 8 CPUs 1,024 still saved 26% over 64 ✅[^native].

### 4.10 Rate limiting: `time.Ticker` against `x/time/rate`

`golang.org/x/time` v0.16.0 ✅[^lab].

| Scenario | `time.Ticker` (10 ms) | `rate.NewLimiter(100, 10)` |
|---|---|---|
| 50 requests, start times of the first three | 10, 21, 31 ms | 0, 0, 0 ms (the 11th at 12 ms) |
| 50 requests, all done | 510 ms | 400 ms |
| 1,000 `Allow` calls at once | — | 10 allowed |
| `Wait` with a 50 ms deadline when 100 ms is needed | — | fails at once: `rate: Wait(n=1) would exceed context deadline` |
| 25 ms of work per 10 ms tick, for 500 ms | 20 ticks received (100 per second would be 50) | — |
| After 100 ms idle, 20 immediate tries | 1 passed | 10 passed (the burst) |

✅[^lab]. The limiter is a token bucket of size b, initially full and refilled at r tokens per second ✅[^rate-pkg]; `WaitN` returns an error without waiting when the wait would pass the context deadline ✅[^rate-pkg]. A ticker drops ticks for a slow receiver ✅[^time-pkg], so it cannot express a burst and silently lowers the rate.

### 4.11 Finding contention with profiles

The counter benchmark of §4.1 (mutex and channel designs, 8 CPUs) ran with `-mutexprofile` and `-blockprofile` ✅[^lab]:

```console
$ go tool pprof -top -nodecount=8 counter.test mutex.out
     3.87s 99.32% 99.32%      3.88s 99.56%  sync.(*Mutex).Unlock (inline)
$ go tool pprof -top -nodecount=8 counter.test block.out
 5524.96ms 38.53% 38.53%  5524.96ms 38.53%  runtime.chanrecv1
 4301.88ms 30.00% 68.53%  4301.88ms 30.00%  sync.(*Mutex).Lock (inline)
```

✅[^lab]. The mutex profile put the delay on `Unlock`, because its stack traces correspond to the end of the critical section that caused the contention ✅[^pprof]; the block profile put it where goroutines waited (`Lock`, channel receives, `WaitGroup.Wait`) ✅[^lab]. Both profiles are off by default and are enabled by `runtime.SetMutexProfileFraction` and `runtime.SetBlockProfileRate` ✅[^diag]. The full how-to is `go/runtime/profiling-and-diagnostics.md`.

### 4.12 Hot configuration: `atomic.Pointer` against locks

Readers load a configuration struct on every operation while one background goroutine replaces it; the writer copies the current value, changes the copy and stores a pointer to it (read-copy-update) ✅[^lab].

| Readers' CPUs | `atomic.Pointer.Load` | `RWMutex` | `Mutex` |
|---|---|---|---|
| 1 | 0.65 ns | 8.4 ns | 11.4 ns |
| 2 | 0.34 ns | 26.3 ns | 30.4 ns |
| 4 | 0.19 ns | 37.5 ns | 39.6 ns |
| 8 | 0.16 ns | 52.8 ns | 48.9 ns |

Write side, one goroutine: a copy-on-write `Store` took 34 to 75 ns and allocated 64 B per write, an in-place write under `RWMutex` 17 ns with no allocation ✅[^lab]. Readers that only load a pointer never write shared memory, so they scaled with CPUs, while both locks got slower; the price moves to the writer.

Windows 11 x64 native, quiet machine, medians of 10 runs ✅[^native]:

| Readers' CPUs | `atomic.Pointer.Load` | `RWMutex` | `Mutex` |
|---|---|---|---|
| 1 | 1.53 ns | 12.6 ns | 15.4 ns |
| 2 | 1.23 ns | 26.0 ns | 34.1 ns |
| 4 | 0.45 ns | 31.4 ns | 44.5 ns |
| 8 | 0.28 ns | 36.9 ns | 69.4 ns |

Same on Windows: the pointer load scaled with CPUs and both locks got slower ✅[^native]. Different: `RWMutex` beat `Mutex` at every CPU count, also on 8 CPUs where the M2 had them the other way, and the write side was closer, a copy-on-write `Store` 28.3 ns (64 B, 1 allocation) against 23.1 ns in place under `RWMutex` ✅[^native].

## 5. Reference & invariants

### 5.1 Primitives at a glance

| Primitive | Zero value usable | Copy after use | Reentrant | Order of waiters | State in a goroutine dump |
|---|---|---|---|---|---|
| `Mutex` | yes | no | no | first-in, first-out queue, but bargers win in normal mode; handoff in starvation mode ✅[^mutex-src] | `[sync.Mutex.Lock]` ✅[^lab] |
| `RWMutex` | yes | no | no; a pending writer blocks new readers ✅[^rw-src] | writers before new readers | `[sync.RWMutex.RLock]`, `[sync.RWMutex.Lock]` ✅[^lab] |
| `WaitGroup` | yes | no | — | all waiters released together | `[sync.WaitGroup.Wait]` ✅[^lab] |
| `Cond` | needs `L` set | no | — | `Signal` wakes one, `Broadcast` all; not remembered | `[sync.Cond.Wait]` ✅[^lab] |
| Channel | no (`nil` blocks forever) | the handle may be copied | — | queued senders and receivers; `select` picks a ready case at random ✅[^select-src] | `[chan send]`, `[chan receive]`, `[select]`, `[chan receive (nil chan)]`, `[select (no cases)]` ✅[^lab] |
| `sync.Map` | yes | no | — | — | — |
| `sync.Pool` | yes | no | — | items may vanish at each collection ✅[^pool-src] | — |
| `atomic.*` types | yes | no | — | sequentially consistent ✅[^mem] | — |

The copying rules and the `go vet` checks for them are in `go/concurrency/sync-and-atomics.md`.

### 5.2 Constants in the Go 1.27.4 source

| Constant | Value | File |
|---|---|---|
| `starvationThresholdNs` | `1e6` (1 ms) | `src/internal/sync/mutex.go` ✅[^mutex-src] |
| `mutexWaiterShift` | 3 | `src/internal/sync/mutex.go` ✅[^mutex-src] |
| `active_spin`, `active_spin_cnt` | 4, 30 | `src/runtime/lock_spinbit.go` ✅[^spinbit-src] |
| `rwmutexMaxReaders` | `1 << 30` | `src/sync/rwmutex.go` ✅[^rw-src] |
| `semTabSize` | 251 | `src/runtime/sema.go` ✅[^sema-src] |

### 5.3 Invariants that held in every run

- A design that writes one shared word gets slower per operation as CPUs are added (§4.1, §4.2) ✅[^lab].
- The spin lock of §4.4 had the highest throughput and the lowest p99 of the two unfair locks, but the worst single wait: 6.1 to 7.0 ms against 4.1 to 4.5 ms for `sync.Mutex` ✅[^lab]. A spinning goroutine keeps its CPU busy while a parked one is off the CPU (§1.1); the lab did not measure that CPU cost.
- The runtime's deadlock error needs every goroutine blocked, no pending timer, no network wait and a binary without cgo (§4.6) ✅[^lab] ✅[^rerun].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Beliefs checked against the measurements

| Belief | Verdict in this lab | Conditions |
|---|---|---|
| "Channels are always the Go way" | False for shared counters and queues of tiny items: the channel counter was 3 to 18 times slower than a mutex (§4.1) ✅[^lab], 10 to 18 times in the native Windows run ✅[^native] | Channels fit handing over ownership; Effective Go itself suggests a mutex around an integer for a reference count ✅[^effective-go] |
| "`RWMutex` is faster for reads" | On the Apple M2 lab, only with long read sections on several CPUs; 1.4 to 1.5 times slower than `Mutex` for short ones (§4.3) ✅[^lab]. On an x86-64 re-run it was faster even for one-integer reads on 8 CPUs ✅[^rerun], and the quiet native Windows run confirmed it: 1.2 times faster at one integer, 5.4 times at 4,096 ✅[^native] | Crossover between 16 and 256 integer additions on the M2; it depends on the CPU |
| "Atomics are always faster" | `Add` was 2 to 2.7 times cheaper than a mutex; a CAS retry loop was cheaper than the mutex on 2 and 4 CPUs but dearer on 1 and 8, and on 2 to 8 CPUs both lost to padded shards (§4.1) ✅[^lab]. Natively on Windows `Add` was 1.1 to 2.2 times cheaper, and the CAS loop was cheaper than the mutex only on 1 CPU ✅[^native] | One word only |
| "`sync.Map` is a general concurrent map" | On the Apple M2 lab, slowest design at 50% reads, fastest at 99 to 100% (§4.2) ✅[^lab]; on an x86-64 re-run it beat one `Mutex` at 50% reads but lost to 64 shards ✅[^rerun]; natively on Windows the same at 50%, and fastest from 90% reads ✅[^native] | Its documented cases ✅[^sync-pkg] |
| "Go's `Mutex` is fair" | Not in normal mode: a hog took the lock tens of thousands of times past a waiter; starvation mode caps the wait at a few ms (§4.4) ✅[^lab] | Go 1.27.4 |
| "`defer mu.Unlock()` is slow" | 12.1 ns against 7.8 ns per lock/unlock pair, about 4 ns ✅[^lab]; natively on Windows 13.9 ns against 12.8 ns, about 1 ns ✅[^native] | Matters only in loops of tiny critical sections; `defer` keeps the unlock on every return and panic path |
| "Sending a pointer on an unbuffered channel makes the data race-free" | False: the sender kept writing through the pointer after the send, and `-race` reported `WARNING: DATA RACE`, exit status 66; stopping writes after the send fixed it ✅[^lab] | The send orders only what happened before it ✅[^mem] |
| "A deadlock always crashes with a clear error" | Not in a service: a ticker or listener hides it (§4.6) ✅[^lab], and so does linking with cgo ✅[^rerun] | — |
| "Shards remove contention" | Not when they share cache lines: 8-byte shards were as slow as one atomic (§4.1) ✅[^lab] | Pad each shard or keep per-goroutine state |

### 6.2 Pitfalls

| Pitfall | What happens | Fix |
|---|---|---|
| Copy-on-write with several writers | Two writers load the same old version, and one update is lost | One writer goroutine, a writer mutex, or a `CompareAndSwap` retry on the pointer |
| Read-copy-update when writes are frequent | Each write allocates a copy: 64 B and 1 allocation per write, 34 to 75 ns against 17 ns for an in-place write under `RWMutex` ✅[^lab]; natively on Windows 28.3 ns against 23.1 ns ✅[^native] | Keep RCU for data replaced rarely |
| `Cond.Wait` with `if` | Wake-ups to a false condition (§4.7) ✅[^lab] | `for !cond { c.Wait() }` ✅[^sync-pkg] |
| Recursive `RLock` | Deadlock as soon as a writer queues between the two calls (§3.2) | Pass "already locked" down, or split locked and unlocked helpers |
| A lock held during I/O, a channel send or a callback | Throughput collapses to one call at a time (§4.5); a callback that takes the same lock deadlocks | Copy what you need, unlock, then call |
| Confusing the runtime's internal lock with `sync.Mutex` | The Go 1.24 notes mention a new "runtime-internal mutex implementation" (which Go 1.24 let you disable with `GOEXPERIMENT=nospinbitmutex`) ✅[^go124]; Go 1.27.4 rejects that setting with `go: unknown GOEXPERIMENT spinbitmutex` ✅[^rerun] | That lock is used inside the runtime; `sync.Mutex` keeps the algorithm of §3.1 ✅[^mutex-src] |
| Goroutine leaks behind a lock | A goroutine blocked forever on an unreachable mutex or channel | The `goroutineleak` profile, generally available in Go 1.27, is documented to report goroutines blocked on primitives (channels, `sync.Mutex`, `sync.Cond`) that nothing runnable can reach ✅[^go127]; in a Go 1.27.4 re-run it reported a leaked channel receiver but not goroutines blocked on unreachable `sync.Mutex` values (`total 0`) ✅[^rerun], so use a goroutine dump for those; see `go/concurrency/patterns-and-goroutine-leaks.md` |

### 6.3 Trade-offs

| Option | Gains | Costs |
|---|---|---|
| `Mutex` | Guards any invariant; good throughput in normal mode | Bargers; contention grows with CPUs |
| `RWMutex` | Parallel long reads | Shared reader count; writer preference; no upgrade |
| Atomics | No parking, one instruction | One word only; CAS loops degrade |
| Sharding | Near-linear scaling | Memory per shard and padding; whole-map operations visit every shard |
| `atomic.Pointer` copy-on-write | Readers write nothing shared | A copy per write; one writer or a CAS retry |
| Channels | Ownership transfer, `select`, cancellation | Two switches per unbuffered message; a lock per channel |
| Worker pool or batching | Fixed number of goroutines, low cost per task | More code than `go f()` |

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01, with `golang.org/x/sync` v0.25.0, `golang.org/x/time` v0.16.0 and benchstat `v0.0.0-20261117185222-4febdb082b2c`; the programs, raw benchmark files and outputs are not published, and §4 shows one-line excerpts of the programs. Programs, scripts and outputs: `research/go/lab-2026-11/sync-deep-dive/` (folders mapped in that lab's README.md). [^lab]
- `go/lab-setup.md` — review re-run on 2026-12-02 on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H (6 cores, 12 threads), shared with other jobs (load average 4.7 to 7.3), in `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, Go 1.27.4, linux/amd64, `--network none`), with `golang.org/x/time` v0.16.0 and `golang.org/x/sync` v0.25.0; the programs were written for the review from this doc's descriptions, because the original ones are not published. Timings are directions only (shared machine, x86-64). Results: (1) `-bench "ReadSection/cs=(1|16|256)/|MapMix/reads=50/" -cpu 1,2,4,8 -count 5`, medians on 8 CPUs: `RWMutex` faster than `Mutex` for 1, 16 and 256 integers (about 2.6×, 2.7× and 4.6×); at 50% reads the 64 shards fastest and `sync.Map` about 2.5× faster than one `Mutex`; on 1 CPU `sync.Map` the slowest map. A second program written for the verification pass, on the same machine and image, reproduced these directions in three batches of `-count 2`; in one earlier batch, run while the load average rose to 15, `sync.Map` was instead slower than one `Mutex` at 50% reads on 8 CPUs, so that order also moved with the load. (2) `sync.Map.Store` to an existing key: 48 B and 1 allocation per operation with a key and value already boxed, 56 B and 2 allocations with an `int` value above 255, 48 B and 1 allocation with an `int` value below 256, 0 for a map under a `Mutex`; the 50%-read mix 30 to 31 B and 1 allocation. (3) `sync.Pool`, one `Put`, then n × `runtime.GC()`, then `Get`, GOMAXPROCS 1, 100 trials each: the item came back after 0 and 1 collections in 100 of 100 trials, after 2 and 3 collections in 0 of 100. (4) ABBA deadlock, one program with plain, ticker, HTTP and ordered modes: plain built with `CGO_ENABLED=0` printed `fatal error: all goroutines are asleep - deadlock!` (exit status 2), goroutines in `[sync.WaitGroup.Wait]` and twice `[sync.Mutex.Lock]`; plain with the default `CGO_ENABLED=1` (the program imports `net`) gave no error and hung until `timeout -s QUIT 3` (exit status 124), with the same three states in the dump; ticker and HTTP hung with and without cgo, and so did plain plus a goroutine receiving from a `signal.Notify` channel (verification pass; the dump showed one goroutine in `[syscall]`); ordered printed `done: 200000 a-then-b acquisitions, no deadlock`. (5) `pprof.Lookup("goroutineleak")` after 0.5 to 1 s: `total 1` for a receiver on an unreachable channel; `total 0` for a goroutine blocked on an unreachable locked `Mutex` and for the ABBA deadlock in every variant tried (5 runs). (6) `go tool objdump -s main.send` of `func send(v int) { ch <- v }` showed `CALL runtime.chansend1(SB)`. (7) `GOEXPERIMENT=nospinbitmutex` with a `go` command printed `go: unknown GOEXPERIMENT spinbitmutex`. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- `research/go/sync-lab-windows/` — quiet-machine native run on 2026-12-03 (2026-12-02 18:47 to 19:14 UTC), Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), power plan "Performance", Intel Core i7-10750H (6 cores, 12 threads), official Go 1.27.4 `windows/amd64`, `golang.org/x/sync` v0.25.0, nothing else running (processor time 9 to 13% and processor queue 0 to 0.2, 5-second averages before each group; Windows has no load average). Benchmarks rebuilt from §4's descriptions on 2026-12-03, because the original programs are not published; `run-quiet.ps1` built the test binary once and ran each group with `-test.count 10 -test.benchtime 1s -test.benchmem` and the `-test.cpu` list of the matching table (1,2,4,8 for §4.1 and §4.12 reads; 1,8 for §4.2, §4.3, §4.8, §4.9; 8 for the §4.7 queue, the §4.12 writes and the single-goroutine `defer` benchmark, which ran with GOMAXPROCS 8 where the M2 row says 1 CPU). Raw outputs `out/quiet-*.txt`, benchstat medians and spreads `out/benchstat.txt` (benchstat `v0.0.0-20261117185222-4febdb082b2c`), load log `out/quiet-run.log`; 1,664 s in all. [^native]
- [internal/sync/mutex.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/sync/mutex.go) — Go team, 2026. Rank 1. Backs: §2, §3.1, §5.1, §5.2, §6.2 (state bits, fast path, normal and starvation modes, the 1 ms threshold). [^mutex-src]
- [runtime/proc.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/proc.go) — Go team, 2026. Rank 1. Backs: §3.1 (the conditions under which `sync.Mutex` may spin), §4.6 (`checkdead` returns while a thread runs or a timer is pending). [^proc-src]
- [runtime/lock_spinbit.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/lock_spinbit.go) — Go team, 2026. Rank 1. Backs: Summary, §2, §3.1, §5.2 (`active_spin`, `active_spin_cnt`; the runtime-internal lock spins on a multiprocessor before it sleeps). [^spinbit-src]
- [runtime/sema.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/sema.go) — Go team, 2026. Rank 1. Backs: Summary, §2, §3.1, §5.2 (sleep and wake-up service, `sudog` tree, `semTabSize`). [^sema-src]
- [sync/rwmutex.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/sync/rwmutex.go) — Go team, 2026. Rank 1. Backs: §3.2, §5.1, §5.2. [^rw-src]
- [sync/waitgroup.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/sync/waitgroup.go) — Go team, 2026. Rank 1. Backs: §3.3 (state word layout). [^wg-src]
- [sync/once.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/sync/once.go) — Go team, 2026. Rank 1. Backs: §3.3 (why `Do` falls back to a mutex). [^once-src]
- [runtime/chan.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/chan.go) — Go team, 2026. Rank 1. Backs: Summary, §2, §3.5 (`hchan` fields, the channel lock taken in `chansend` and `chanrecv`, direct handoff to a waiting receiver). [^chan-src]
- [runtime/select.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/select.go) — Go team, 2026. Rank 1. Backs: §3.5, §5.1 (random poll order, lock order by address). [^select-src]
- [sync/map.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/sync/map.go) — Go team, 2026. Rank 1. Backs: §3.6 (`HashTrieMap` underneath). [^map-src]
- [internal/sync/hashtriemap.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/sync/hashtriemap.go) — Go team, 2026. Rank 1. Backs: §3.6 (`entry.swap` builds a new entry node on every overwrite). [^hashtrie-src]
- [runtime/iface.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/iface.go) — Go team, 2026. Rank 1. Backs: §3.6 (`convT64` returns a static pointer for values below 256 and allocates 8 bytes otherwise). [^iface-src]
- [sync/pool.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/sync/pool.go) — Go team, 2026. Rank 1. Backs: §3.7, §5.1 (per-P private and shared items, victim cache). [^pool-src]
- [internal/runtime/atomic/atomic_arm64.s at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/runtime/atomic/atomic_arm64.s) — Go team, 2026. Rank 1. Backs: §2 (the `ARM64HasATOMICS` check before the exclusive-load loop). [^atomic-asm-src]
- [Package sync](https://pkg.go.dev/sync) — Go team, Go 1.27. Rank 1. Backs: §2, §3.4, §3.6, §4.2, §4.7, §6.1, §6.2 (`Cond.Wait` suspends until woken; `Cond.Wait` loop, channels as `Cond` replacements, `sync.Map` cases). [^sync-pkg]
- [Package runtime/pprof](https://pkg.go.dev/runtime/pprof) — Go team, Go 1.27. Rank 1. Backs: §4.11 (mutex-profile stacks are the end of the critical section). [^pprof]
- [Package time](https://pkg.go.dev/time) — Go team, Go 1.27. Rank 1. Backs: §4.10 (a ticker drops ticks for slow receivers). [^time-pkg]
- [Package rate](https://pkg.go.dev/golang.org/x/time/rate) — Go team, v0.16.0. Rank 1. Backs: §4.10 (token bucket, initially full; `WaitN` errors when the wait would exceed the deadline). [^rate-pkg]
- [The Go Memory Model](https://go.dev/ref/mem) — Go team, 2022. Rank 1. Backs: §3.8, §5.1, §6.1 (sequentially consistent atomics; what a send orders). [^mem]
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Rank 1. Backs: §6.1 (a mutex around an integer for a reference count). [^effective-go]
- [Diagnostics](https://go.dev/doc/diagnostics) — Go team, living. Rank 1. Backs: §4.11 (mutex and block profiles, off by default). [^diag]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: §3.6, §6.2 (new `sync.Map` implementation; the runtime-internal mutex). [^go124]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: §6.2 (`goroutineleak` profile generally available). [^go127]

## Related
- `go/best-practices/concurrency-and-synchronization.md` — the practices distilled from this deep dive.
- `go/concurrency/sync-and-atomics.md` — the API of the `sync` and `sync/atomic` types.
- `go/concurrency/goroutines-and-channels.md` — channel rules and `select`.
- `go/concurrency/memory-model-and-data-races.md` — happens-before and the race detector.
- `go/concurrency/patterns-and-goroutine-leaks.md` — pipelines, bounded parallelism and leaks.
- `go/runtime/scheduler-and-goroutine-stacks.md` — parking, Ps and run queues.
- `performance/hardware/false-sharing.md` — why adjacent shards collide.
