---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 container on an Apple M2 (8 cores), GOMAXPROCS 8", "golang.org/x/sync v0.25.0, golang.org/x/time v0.16.0", "WaitGroup.Go: Go ≥ 1.25; atomic.Pointer[T]: Go ≥ 1.19; sync.Map on a hash-trie: Go ≥ 1.24", "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H (6 cores), shared host; directions only", "native re-run 2026-12-03: Windows 11 x64 native (Smart App Control off), Go 1.27.4 windows/amd64, Intel i7-10750H, quiet machine"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [go, golang, best-practices, concurrency, synchronization, mutex, rwmutex, atomic, sync-map, sharding, false-sharing, read-copy-update, deadlock, cond, worker-pool, rate-limiting, profiling]
derived-from: [go/concurrency/synchronization-deep-dive.md]
ranked-sources: true
---

# Go best practices: concurrency and synchronization

## Summary
**TL;DR:** Sixteen practices for choosing and using Go's synchronization primitives, each measured in Go 1.27.4. The cost of shared state grows with the number of CPUs that write it: one shared atomic counter went from 4.4 ns per increment on 1 CPU to 19 ns on 8, while per-goroutine counts merged once stayed near 1 ns ✅[^lab]. A lock held across a 2 ms call cut throughput 7 to 9 times ✅[^lab], and one goroutine per tiny task cost about 40 times the task itself ✅[^lab].
**Use this when:** you write or review code that shares memory between goroutines, picks between a mutex, a read-write lock, an atomic, a channel or `sync.Map`, starts goroutines per item, broadcasts an event, limits a rate, or must explain lock contention or a hang.
**Not this doc:** the API of the `sync` types → `go/concurrency/sync-and-atomics.md`; channel rules → `go/concurrency/goroutines-and-channels.md`; the memory model and the race detector → `go/concurrency/memory-model-and-data-races.md`; pipelines, leaks and `errgroup` → `go/concurrency/patterns-and-goroutine-leaks.md` and `go/concurrency/errgroup-semaphore-and-singleflight.md`; how the primitives work inside and every measurement in full → `go/concurrency/synchronization-deep-dive.md`.

## Scope
The catalog covers sixteen practices, `GB-C1` to `GB-C16`. Every measurement ran on 2026-12-01 in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, GOMAXPROCS 8, `go 1.27.4` in `go.mod`) on an Apple M2 laptop with 8 cores that ran other jobs at the same time (one-minute load average 4.7 to 15.7) ✅[^lab]. Benchmarks ran 10 times each and were compared with benchstat ✅[^lab]. The conclusions are the order of the designs and the ratios between them on that machine; absolute nanoseconds change with the machine and its load, and even the order can change with the machine: an x86-64 re-run reversed two orders (`GB-C6`, `GB-C7`) ✅[^rerun]. A quiet native Windows run on 2026-12-03 (Windows 11 x64, Intel i7-10750H, Go 1.27.4) confirmed those two and changed the order in `GB-C4` (CAS against mutex), `GB-C5` (`RWMutex` against `Mutex`), `GB-C10` (`Cond` against channel queue) and `GB-C11` (batches against sequential on 8 CPUs); no practice changed ✅[^native].

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `hot path` (only in code that runs per request, per element of a large collection, or that a profile points at), `large data` (only above the size the note gives), `service` (only in long-running programs), `check version` (the answer depends on the Go version), `no gain` (measured: no useful difference, so no reason to rewrite code for it). Correct and clear code comes first; a practice here picks between correct designs.

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Contention | Several goroutines want the same lock or memory word at the same moment | Five people reaching for one door handle |
| Critical section | The code between `Lock` and `Unlock` | The one changing room in a shop |
| Shard | One of many independent pieces a hot value or map is split into | One of several checkout lanes |
| False sharing | Independent values in one CPU cache line slow each other down when written | Two people writing on one sheet of paper passed back and forth |
| Read-copy-update (RCU) | Readers load one pointer; a writer builds a new copy and swaps the pointer | Printing a new menu and swapping it on the stand |
| Barging | A goroutine that just arrived takes a free lock ahead of one that was waiting | Someone cutting into the changing room while the ticket holder stands up |
| Token bucket | A rate limiter that holds up to b tokens, refilled at r per second; each event spends one | A tram pass that refills a few rides each hour and holds at most ten |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Start counted goroutines with `wg.Go(f)`; with older Go, `Add` before `go` | `go/concurrency/sync-and-atomics.md` |
| Pointer receivers on types that contain a `sync` value; `go vet` for copied locks | `go/concurrency/sync-and-atomics.md` |
| Every goroutine has a guaranteed exit; only the sender closes a channel | `go/concurrency/goroutines-and-channels.md`, `go/concurrency/patterns-and-goroutine-leaks.md` |
| Bound concurrency before creating goroutines | `go/concurrency/patterns-and-goroutine-leaks.md` (`GB-C11` adds the measured cost per task) |
| A named synchronization edge for every shared value; `go test -race` in CI (continuous integration) | `go/concurrency/memory-model-and-data-races.md` |
| `context` as the first parameter, `defer cancel()`, wait on `ctx.Done()` | `go/concurrency/context-and-cancellation.md` |
| `errgroup.WithContext`, recovering panics in tasks, `singleflight` with `DoChan` | `go/concurrency/errgroup-semaphore-and-singleflight.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-C1` | A new piece of shared state, or a design that reaches for one primitive by habit | Pick the primitive by the problem: mutex for an invariant over several fields, atomic for one word, channel for handing over ownership, `close` for a one-shot event, `atomic.Pointer` for data replaced rarely | always | The designs of `GB-C2` to `GB-C13` differed by up to about 330× on the same problem (0.16 against 52.8 ns per configuration read, `GB-C5`) ✅[^lab] |
| `GB-C2` | `mu.Lock(); n++; mu.Unlock()` or a channel to an owner goroutine, only to count | `atomic.Int64` (`Add`, `Load`) | hot path | Atomic 2.0× to 2.7× cheaper than a mutex on 1 to 8 CPUs; the channel design 3× to 18× slower than the mutex ✅[^lab]; natively on Windows (quiet machine) 1.1× to 2.2× and 10× to 18× ✅[^native] |
| `GB-C3` | One counter or statistic bumped by every goroutine in a hot loop | Count in a local variable and add once at the end, or one shard per goroutine padded to 128 bytes | hot path | 8 CPUs: one atomic 19.2 ns, padded shards 3.2 ns, local counts 1.3 ns; shards 8 bytes apart 22.5 ns ✅[^lab]; natively on Windows: 18.8, 1.24, 0.24 and 18.7 ns ✅[^native] |
| `GB-C4` | `for { old := v.Load(); if v.CompareAndSwap(old, old+1) { break } }` for arithmetic | `Add` (and `And`/`Or`); keep CAS loops for updates that have no single atomic operation | always | CAS loop 54.1 ns and 0.78 retries per increment on 8 CPUs, `Add` 19.2 ns ✅[^lab]; natively on Windows 92.7 ns and 2.69 retries against 18.8 ns, and cheaper than a mutex only on 1 CPU ✅[^native] |
| `GB-C5` | Configuration or routing tables read on every request, replaced every few seconds, under an `RWMutex` | `atomic.Pointer[T]`: readers `Load`; one writer copies, edits and `Store`s | hot path | Reads 0.16 to 0.65 ns against 8.4 to 52.8 ns with `RWMutex`; writes 34 to 75 ns and 64 B against 17 ns in place ✅[^lab]; natively on Windows reads 0.28 to 1.53 ns against 12.6 to 36.9 ns, writes 28.3 ns against 23.1 ns ✅[^native] |
| `GB-C6` | `RWMutex` chosen "because reads dominate" around a map lookup or a few field reads | Measure `Mutex` against `RWMutex` with `-cpu 1,N` on the target hardware; `RWMutex` wins for long read sections on several CPUs | hot path | Apple M2, 8 CPUs: `RWMutex` 1.4× to 1.5× slower for 1 to 16 integer reads, 1.8× to 4.8× faster for 256 to 4,096 ✅[^lab]; on an x86-64 re-run (shared machine) `RWMutex` was instead about 2.6× faster for 1-integer reads on 8 CPUs ✅[^rerun]; natively on Windows (quiet machine, same CPU) `RWMutex` 1.2× faster at 1 integer and 5.4× at 4,096 ✅[^native] |
| `GB-C7` | A map shared by many goroutines with a real share of writes | 64 padded shards of mutex plus map; `sync.Map` only for keys written once and read many times, or disjoint key sets | hot path | Apple M2, 50% reads, 8 CPUs: shards 16.3 ns, `Mutex` 73.7 ns, `sync.Map` 116.3 ns; 100% reads: `sync.Map` 4.4 ns ✅[^lab]; on an x86-64 re-run (shared machine) the shards were again fastest at 50% reads, but `sync.Map` beat the single `Mutex` ✅[^rerun]; natively on Windows at 50% reads shards 19.2 ns, `sync.Map` 32.3 ns, `Mutex` 71.4 ns, and `sync.Map` the fastest from 90% reads ✅[^native] |
| `GB-C8` | A lock held while calling the network, the disk, a callback, or sending on a channel | Copy what you need, unlock, then call | always | 2 ms calls, 8 goroutines: 7.2× to 8.6× more throughput with the lock released ✅[^lab] |
| `GB-C9` | Two locks taken in different orders in different functions | One documented global lock order; treat a hang as a deadlock even without a runtime error | always | ABBA deadlock reported by the runtime only with no pending timer, network wait or cgo; with a ticker or HTTP listener alive, or in a binary linked with cgo, it hung silently ✅[^lab] ✅[^rerun] |
| `GB-C10` | `sync.Cond` for a one-shot "ready" event, or `if !cond { c.Wait() }` | `close(ch)` for one-shot events; `Cond` only for conditions that turn true and false again, always `for !cond { c.Wait() }` | always | `close` woke 1,000 of 1,000 and a late waiter; a bare `Wait` after the broadcast still blocked after 200 ms; `if` consumers woke to an empty queue 3 to 31 times in 20,000 items, `for` 0 ✅[^lab] |
| `GB-C11` | `go f(item)`, `wg.Go` or `errgroup` with `SetLimit` per element, where each element takes nanoseconds | A fixed pool of GOMAXPROCS workers taking batches; plain sequential code when the work is this small | hot path | 10,000 tasks of 16 additions: 250 to 279 ns per task with a goroutine each, 6.5 to 6.8 ns in batches of 256, 6.3 to 6.4 ns sequential ✅[^lab]; natively on Windows 289 to 593 ns, 5.3 to 8.7 ns and 7.6 to 8.1 ns ✅[^native] |
| `GB-C12` | A producer/consumer pair passing many small values through an unbuffered channel | Unbuffered or capacity 1 by default; a measured buffer (tens of items) where throughput between two goroutines matters | hot path | Per message: 90 to 105 ns unbuffered, 31 ns at capacity 64, 29 ns at 1,024 ✅[^lab]; natively on Windows 211 to 273 ns, 54 to 89 ns and 50 to 66 ns ✅[^native] |
| `GB-C13` | `time.Ticker` or `time.Sleep` used to cap calls per second | `golang.org/x/time/rate` `Limiter` with an explicit burst and `Wait(ctx)` | service | Ticker dropped to 20 ticks in 500 ms for a slow receiver; the limiter served a burst of 10 at once and failed fast past a deadline ✅[^lab] |
| `GB-C14` | A redesign started because "the lock is slow", without data | Collect the mutex and block profiles first | always | The profiles named `sync.(*Mutex).Unlock` (99% of mutex delay) and the channel receives (39% of blocking) in the counter benchmark ✅[^lab] |
| `GB-C15` | `mu.Unlock()` written by hand on every return path "because `defer` is slow" | `defer mu.Unlock()` | no gain | 12.1 ns against 7.8 ns per lock/unlock pair, about 4 ns ✅[^lab]; natively on Windows 13.9 against 12.8 ns, about 1 ns ✅[^native] |
| `GB-C16` | A pointer sent on a channel and then written again by the sender | After a send, the sender no longer touches the value; send a copy if both need it | always | The race detector reported `WARNING: DATA RACE` on the write after an unbuffered send ✅[^lab] |

## Lookup notes

### `GB-C1` Pick the primitive by the problem
**Prefer:** the table in `go/concurrency/synchronization-deep-dive.md` §1.2: an invariant over several fields → `Mutex`; one counter or flag → atomic; ownership transfer and cancellation → channel and `select`; "it happened" once → `close(ch)`; rare replacement of read-mostly data → `atomic.Pointer`; capped parallelism → worker pool; capped rate → `rate.Limiter`.
**Why:** the package documentation says most `sync` types are for low-level code and higher-level synchronization is better done with channels ✅[^sync-pkg], while Effective Go adds that a reference count may be best done with a mutex around an integer ✅[^effective-go]. Neither is a universal default; the measured costs in this catalog differ by up to about 330× for the same job ✅[^lab].
**Evidence:** on the same problem the measured designs differed by about 40× for tiny tasks (250 to 279 ns per task with one goroutine each against 6.5 ns in batches, `GB-C11`) and by about 330× for configuration reads (0.16 ns against 52.8 ns, `GB-C5`) ✅[^lab].
**Exceptions:** code that is not hot: choose the primitive that makes the invariant easiest to read.
**Check it:** for each shared variable, name the primitive that guards it in a comment next to it.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §2–§3.

### `GB-C2` Count with an atomic, not a mutex or a channel
**Prefer:**
```go
var requests atomic.Int64
requests.Add(1)
```
**Avoid:**
```go
mu.Lock(); requests++; mu.Unlock() // or: inc <- struct{}{} to a counting goroutine
```
**Why:** an atomic add is one instruction on arm64 (the LSE `LDADDAL`, or a load-exclusive/store-exclusive loop on CPUs without it) ✅[^lab]; a contended mutex adds spinning and parking ✅[^mutex-src]; a channel costs a handoff between two goroutines per increment ✅[^chan-src].
**Evidence:** `b.RunParallel` increments, medians of 10 runs: mutex 8.8 / 30.8 / 40.3 / 43.2 ns, atomic 4.4 / 11.5 / 16.8 / 19.2 ns, channel 157 / 164 / 128 / 141 ns on 1 / 2 / 4 / 8 CPUs ✅[^lab]. Natively on Windows (quiet machine, Intel i7-10750H): mutex 12.3 / 15.8 / 26.9 / 40.8 ns, atomic 6.07 / 13.8 / 17.0 / 18.8 ns, channel 210 / 289 / 327 / 403 ns; the atomic was cheaper by 2.0×, 1.1×, 1.6× and 2.2×, and the channel stayed the slowest ✅[^native].
**Exceptions:** two or more values that must change together (count and sum): a mutex.
**Check it:** search for a mutex whose critical section is a single `++` or `+=`.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.1.

### `GB-C3` Keep a hot counter local, or padded per goroutine
**Prefer:**
```go
b.RunParallel(func(pb *testing.PB) {
	var local int64
	for pb.Next() { local++ }
	total.Add(local) // one shared write per goroutine
})
```
**Avoid:** `[64]atomic.Int64` indexed by worker id with no padding.
**Why:** writes from many CPUs to one cache line force the line to move between cores; shards 8 bytes apart still share lines (false sharing, `performance/hardware/false-sharing.md`).
**Evidence:** 8 CPUs: one atomic 19.2 ns, shards 8 bytes apart 22.5 ns, shards 128 bytes apart 3.2 ns, local counts 1.3 ns per increment ✅[^lab]. Natively on Windows, 8 CPUs: one atomic 18.8 ns, shards 8 bytes apart 18.7 ns, 128 bytes apart 1.24 ns, local counts 0.24 ns ✅[^native].
**Exceptions:** the value must be read exactly while it changes (a rate limiter's state): one atomic or a lock. A sharded counter's read sums all shards and is not a snapshot.
**Check it:** an array or struct of per-worker counters: is each element at least 128 bytes from the next?
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.1.

### `GB-C4` Use `Add`, not a hand-written compare-and-swap loop
**Why:** a CAS loop reads, computes, then fails and retries whenever another CPU wrote in between; the retries grow with contention.
**Evidence:** retries per increment 0.14 / 0.31 / 0.78 on 2 / 4 / 8 CPUs; 54.1 ns per increment on 8 CPUs against 19.2 ns for `Add` ✅[^lab]. Natively on Windows the loop retried 0.80 / 1.56 / 2.69 times per increment and took 92.7 ns on 8 CPUs against 18.8 ns for `Add`; it beat the mutex only on 1 CPU (7.96 against 12.3 ns), where the M2 had it slower ✅[^native].
**Exceptions:** an update with no matching atomic operation (a maximum, a state machine, a pointer swap that depends on the old value): CAS is the right tool there.
**Check it:** `CompareAndSwap` inside a `for` whose new value is `old + k`, `old | k` or `old & k`: replace with `Add`, `Or`, `And` (the `And` and `Or` methods exist since Go 1.23 ✅[^atomic-pkg]).
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §3.8, §4.1.

### `GB-C5` Publish read-mostly data through `atomic.Pointer`
**Prefer:**
```go
var cfg atomic.Pointer[Config]

func current() *Config { return cfg.Load() }        // readers: never write shared memory

func update(f func(*Config)) {                       // one writer goroutine
	next := *cfg.Load()                              // copy
	f(&next)                                         // change the copy
	cfg.Store(&next)                                 // publish
}
```
**Avoid:** an `RWMutex` taken by every request to read fields that change once a minute.
**Why:** `Load` is a plain acquire load (`LDAR` on arm64) ✅[^lab]; `RLock` writes a shared reader count ✅[^rw-src].
**Evidence:** reads 0.65 / 0.34 / 0.19 / 0.16 ns with `atomic.Pointer` against 8.4 / 26.3 / 37.5 / 52.8 ns with `RWMutex` on 1 / 2 / 4 / 8 CPUs; each write allocated 64 B and took 34 to 75 ns against 17 ns for an in-place write under `RWMutex` ✅[^lab]. Natively on Windows: reads 1.53 / 1.23 / 0.45 / 0.28 ns against 12.6 / 26.0 / 31.4 / 36.9 ns with `RWMutex` and 15.4 / 34.1 / 44.5 / 69.4 ns with `Mutex`; writes 28.3 ns (64 B) against 23.1 ns in place ✅[^native]. There `RWMutex` beat `Mutex` on 8 CPUs, the reverse of the M2.
**Exceptions:** frequent writes (the copy dominates); several writers (two may copy the same old version: use one writer, a mutex around `update`, or a `CompareAndSwap` retry); readers that must see two pointers change together. Never mutate a published value. The copy is shallow: clone maps, slices and pointed-to values before `f` changes them; with a `Config` holding a map that `f` wrote to while a reader looped, `go test -race` reported `WARNING: DATA RACE` ✅[^rerun].
**Check it:** `go test -race` on a test that runs `update` while readers loop.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.12 and §6.2.

### `GB-C6` Measure `Mutex` against `RWMutex` on the target CPU
**Why:** every `RLock` and `RUnlock` is an atomic add on one shared reader count ✅[^rw-src], so with a short read section the readers still contend on that one word, and whether that costs more than a `Mutex` depended on the CPU (Evidence); once a writer waits, new readers block ✅[^rw-src].
**Evidence:** on the Apple M2 lab, 100% reads, 8 CPUs, read section summing 1 / 16 / 256 / 4,096 integers: `Mutex` 43.1 / 46.4 / 154 / 1,499 ns, `RWMutex` 63.6 / 64.4 / 83.7 / 314 ns; equal within 4% on 1 CPU ✅[^lab]. On an x86-64 re-run (Intel i7-10750H, shared machine, so directions only), `RWMutex` was faster than `Mutex` on 8 CPUs at every section length tried, about 2.6× to 2.7× for 1 and 16 integers ✅[^rerun]. A reader arriving behind a waiting writer waited 84 to 86 ms instead of under 1 µs ✅[^lab]. A quiet native Windows run on the same Intel CPU confirmed it: `Mutex` 46.3 / 54.7 / 150 / 1,694 ns, `RWMutex` 39.0 / 39.0 / 41.9 / 312 ns, so `RWMutex` was 1.2× to 5.4× faster at every size on 8 CPUs; on 1 CPU within 2% up to 16 integers and 7 to 9% slower above ✅[^native].
**Exceptions:** long scans under the lock on a multicore machine favoured `RWMutex` on both CPUs ✅[^lab] ✅[^rerun]; for short sections, measure the crossover for your section on the hardware that runs it.
**Check it:** a benchmark with `b.RunParallel` and `-cpu 1,8` on the real critical section.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §3.2, §4.3.

### `GB-C7` Shard write-heavy maps; keep `sync.Map` for its two cases
**Prefer:**
```go
type shard struct {
	mu sync.Mutex
	m  map[string]int
	_  [112]byte // keep each shard on its own 128 bytes
}
type Sharded struct{ shards [64]shard }

var seed = maphash.MakeSeed()

func NewSharded() *Sharded {
	s := &Sharded{}
	for i := range s.shards { s.shards[i].m = map[string]int{} }
	return s
}
func (s *Sharded) at(k string) *shard { return &s.shards[maphash.String(seed, k)&63] }
```
**Why:** the documentation names two cases where `sync.Map` beats a map with a lock: keys written once and read many times, and goroutines working on disjoint keys ✅[^sync-pkg]. Its keys and values are `any`, and a `Store` allocates even for an existing key: it builds a new trie entry ✅[^hashtrie-src], and an `int` value outside 0 to 255 is also boxed ✅[^iface-src] ✅[^rerun].
**Evidence:** on the Apple M2 lab, 1,024 keys, 8 CPUs: at 50% reads shards 16.3 ns, `Mutex` 73.7 ns, `RWMutex` 62.7 ns, `sync.Map` 116.3 ns (31 B and 1 allocation per operation); at 99% reads `sync.Map` 6.1 ns and shards 10.9 ns; at 100% `sync.Map` 4.4 ns ✅[^lab]. On an x86-64 re-run (shared machine, so directions only) at 50% reads on 8 CPUs the shards were again fastest, but `sync.Map` was about 2.5× faster than the single `Mutex`; on 1 CPU `sync.Map` was the slowest, as on the M2 ✅[^rerun]. Natively on Windows (quiet machine), 8 CPUs: at 50% reads shards 19.2 ns, `sync.Map` 32.3 ns, `Mutex` 71.4 ns, `RWMutex` 72.9 ns; `sync.Map` was the fastest from 90% reads (12.8 ns against 16.0 for the shards), and `RWMutex` the slowest at 90 and 99% (113.5 and 96.3 ns) ✅[^native].
**Exceptions:** one CPU or low traffic: a plain `Mutex` map was among the fastest (10 to 22 ns) ✅[^lab]. Whole-map operations (length, iteration) must visit every shard.
**Check it:** count writes and reads in production metrics before choosing; benchmark with the real mix.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §3.6, §4.2.

### `GB-C8` Do not hold a lock across a slow or foreign call
**Prefer:**
```go
mu.Lock()
v := cache[key] // copy what the call needs
mu.Unlock()
resp, err := client.Do(req(v))
```
**Avoid:** `mu.Lock(); defer mu.Unlock(); resp, err := client.Do(...)`, a channel send under a lock, or calling a user-supplied callback under a lock.
**Why:** every other goroutine that needs the lock waits for the whole call. A locked `Mutex` is not associated with a particular goroutine ✅[^sync-pkg], so a callback that takes the same lock waits for itself forever.
**Evidence:** 8 goroutines × 25 operations with a 2 ms call: 623 to 665 ms with the lock held against 76 to 87 ms with the lock released, 7.2× to 8.6× ✅[^lab].
**Exceptions:** the call must be atomic with the state change (write-through of a single file): then serialize on purpose and document it.
**Check it:** in review, look for network, disk, channel and callback calls between `Lock` and `Unlock`; the block profile shows long `Lock` waits ✅[^diag].
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.5.

### `GB-C9` One documented lock order; do not count on deadlock detection
**Prefer:** a comment next to the locks stating the order (`// Lock order: accounts.mu before ledger.mu`), and helper functions that take both in that order.
**Why:** the runtime's `fatal error: all goroutines are asleep - deadlock!` needs every goroutine blocked, no pending timer, no network wait and no cgo ✅[^lab] ✅[^rerun]; a service normally has at least one of these.
**Evidence:** an ABBA deadlock crashed with that error when it was the only work; with a goroutine reading a ticker, or an HTTP listener, it hung until `timeout` killed it after 3 s; taking both locks in one order ran 200,000 acquisitions without a hang ✅[^lab]. In a linux/amd64 re-run the deadlock with nothing else running crashed only when built with `CGO_ENABLED=0`; the same program linked with cgo (it imports `net`, and the image builds with `CGO_ENABLED=1`) hung too ✅[^rerun].
**Exceptions:** none for nested locks; a design with one lock at a time needs no order.
**Check it:** a goroutine dump (`SIGQUIT`, or `/debug/pprof/goroutine?debug=2`) shows two goroutines in `[sync.Mutex.Lock]`, each stack stopped at its second `Lock` ✅[^lab] ✅[^rerun]; which lock each one holds follows from the code. The `goroutineleak` profile of Go 1.27 is documented to report goroutines blocked on primitives (channels, `sync.Mutex`, `sync.Cond`) that no runnable goroutine can reach ✅[^go127], but in a Go 1.27.4 re-run it reported a leaked channel receiver and not this deadlock (`total 0`) ✅[^rerun].
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.6.

### `GB-C10` `close(ch)` for one-shot events; `Cond` only in a `for` loop
**Prefer:**
```go
ready := make(chan struct{})
go func() { load(); close(ready) }()
<-ready // every waiter, now or later, returns

c.L.Lock()
for len(q.items) == 0 { c.Wait() }  // a condition that turns false again
item := q.items[0]
```
**Avoid:** `if len(q.items) == 0 { c.Wait() }`, or a `Cond.Broadcast` for an event that late waiters must also see.
**Why:** `Wait` returns with the lock re-taken but the condition may be false again, so the documentation says to wait in a loop ✅[^sync-pkg]; a broadcast is not remembered, while a closed channel stays closed ✅[^go-spec].
**Evidence:** 1,000 waiters: `close` and `Broadcast` both woke 1,000; a waiter arriving after the event returned at once with `close`, and with a bare `Wait` it was still blocked after 200 ms. A bounded queue whose `Put` broadcasts: `if` consumers found an empty queue on 25, 4, 3, 31 and 9 wake-ups in five trials of 20,000 items, `for` consumers on 0 ✅[^lab].
**Exceptions:** a channel-based queue was also faster with 4 producer/consumer pairs (35 ns against 111 ns per item) but slower with one pair (31 against 21 ns) ✅[^lab]. A quiet native Windows run with a rebuilt queue (`Put` and `Get` both broadcast on one `Cond`) had `Cond` faster in both cases: 69.7 against 85.1 ns with 1 pair, 152.4 against 168.0 ns with 4 ✅[^native]; measure your own queue.
**Check it:** search for `.Wait()` on a `sync.Cond` whose enclosing statement is an `if`.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §3.4, §4.7.

### `GB-C11` Batch tiny tasks; do not start a goroutine per item
**Prefer:**
```go
const batch = 256
jobs := make(chan [2]int, runtime.GOMAXPROCS(0))
for range runtime.GOMAXPROCS(0) {
	wg.Go(func() {
		for r := range jobs {
			for i := r[0]; i < r[1]; i++ { results[i] = work(i) }
		}
	})
}
for lo := 0; lo < n; lo += batch { jobs <- [2]int{lo, min(lo+batch, n)} }
close(jobs); wg.Wait()
```
**Why:** each goroutine allocates and is scheduled; `errgroup.SetLimit` limits how many run at once but still starts one goroutine per task ✅[^errgroup-pkg].
**Evidence:** 10,000 tasks that each sum 16 integers: goroutine per task 278.6 ns (1 CPU) and 249.6 ns (8 CPUs) per task with 20,001 allocations; `SetLimit` 250.6 and 270.6 ns with 20,002; a worker pool fed one index at a time 32.8 and 37.0 ns; batches of 256 6.8 and 6.5 ns; sequential 6.4 and 6.3 ns ✅[^lab]. Natively on Windows (quiet machine): goroutine per task 593.4 and 289.4 ns; `SetLimit` 529.5 and 564.8 ns; one index at a time 171.0 and 250.6 ns; batches 8.70 and 5.28 ns; sequential 8.05 and 7.62 ns. There batches on 8 CPUs beat the sequential loop by 1.4× ✅[^native].
**Exceptions:** tasks that block on I/O or take milliseconds: a goroutine each (bounded) is simple and its cost is noise.
**Check it:** benchmark per-task cost; if it is near the cost of `go` itself, batch or run sequentially.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.8; patterns in `go/concurrency/patterns-and-goroutine-leaks.md`.

### `GB-C12` Buffer sizes are a measured decision
**Why:** an unbuffered channel pairs every send with a receive, so a producer and a consumer switch on every value; a buffer lets them work in bursts ✅[^chan-src].
**Evidence:** one producer, one consumer, 8 CPUs: 90.3 ns per message unbuffered, 68.2 ns at capacity 1, 30.6 ns at 64, 29.4 ns at 1,024 ✅[^lab]. Natively on Windows, 8 CPUs: 273.3, 214.2, 89.1 and 65.8 ns; the same order, but 1,024 still saved 26% over 64 ✅[^native].
**Exceptions:** the Uber Go style guide asks that channels be unbuffered or of size one by default, and that any other size be justified by what keeps the channel from filling under load ✅[^uber]. A large buffer hides back-pressure and keeps memory alive; use one where a benchmark shows the gain and the producer is bounded.
**Check it:** a benchmark of the real pipeline with capacities 0, 1 and a few tens.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §3.5, §4.9.

### `GB-C13` Limit rates with `x/time/rate`
**Prefer:**
```go
lim := rate.NewLimiter(100, 10)         // 100 events/s, burst 10
if err := lim.Wait(ctx); err != nil {   // returns at once if the deadline cannot be met
	return err
}
```
**Avoid:** `for range time.Tick(10 * time.Millisecond) { call() }` as a rate limit.
**Why:** the limiter is a token bucket of size b, initially full, refilled at r per second, and `WaitN` returns an error when the wait would pass the context deadline ✅[^rate-pkg]; a ticker drops ticks for slow receivers ✅[^time-pkg].
**Evidence:** `golang.org/x/time` v0.16.0: 50 requests finished in 400 ms with the limiter and 510 ms with the ticker; after 100 ms idle the limiter let 10 requests through at once and the ticker 1; with 25 ms of work per 10 ms tick the ticker delivered 20 ticks in 500 ms instead of 50 ✅[^lab].
**Exceptions:** a fixed-period job (a heartbeat): a ticker is the right tool.
**Check it:** search for `time.Tick` or `time.NewTicker` in front of outbound calls.
**Mechanism:** `go/concurrency/synchronization-deep-dive.md` §4.10.

### `GB-C14` Profile contention before redesigning
**Prefer:** `go test -bench . -mutexprofile mutex.out -blockprofile block.out`, then `go tool pprof -top`; in a service, `runtime.SetMutexProfileFraction` and `runtime.SetBlockProfileRate` with `net/http/pprof`.
**Why:** both profiles are off by default ✅[^diag]; mutex-profile stacks are the end of the critical section that caused the contention ✅[^pprof], so they point at the holder, and the block profile points at the waiters.
**Evidence:** on the counter benchmark the mutex profile put 99.3% of 3.9 s of delay on `sync.(*Mutex).Unlock`, and the block profile put 38.5% on channel receives and 30.0% on `sync.(*Mutex).Lock` ✅[^lab].
**Exceptions:** none.
**Check it:** the profile names the lock; if it does not show up, the lock is not the problem.
**Mechanism:** `go/runtime/profiling-and-diagnostics.md`.

### `GB-C15` `defer mu.Unlock()` costs a few nanoseconds; keep it
**Why:** a deferred unlock runs on every return path and during a panic; manual unlocks miss paths as code changes.
**Evidence:** one lock/unlock pair took 12.1 ns with `defer` and 7.8 ns with a direct call, 1 CPU, 10 runs ✅[^lab]. Natively on Windows, one goroutine with GOMAXPROCS 8: 13.9 ns with `defer`, 12.8 ns direct, about 1 ns ✅[^native].
**Exceptions:** a profiled loop where a ~4 ns difference matters per iteration; then move the loop body into a function or unlock directly in a short, single-exit section.
**Check it:** no rewrite needed unless a profile shows `deferreturn` in a hot loop.
**Mechanism:** `go/fundamentals/control-flow-and-functions.md` (`defer`).

### `GB-C16` After sending a pointer, stop touching what it points to
**Prefer:** send and forget, or send a copy (`ch <- *o`) when the sender still needs the value.
**Avoid:**
```go
ch <- o
o.Total += 1 // the receiver may be writing o.Total now
```
**Why:** a send orders only what happened before it ✅[^mem]; writes after the send race with the receiver.
**Evidence:** with an unbuffered channel, `go run -race` printed `WARNING: DATA RACE` for the write after the send and exited with status 66; removing that write gave a clean run ✅[^lab].
**Exceptions:** the receiver hands the value back (a second channel operation orders the later writes).
**Check it:** `go test -race` on the code path; in review, any use of a sent pointer after the send.
**Mechanism:** `go/concurrency/memory-model-and-data-races.md`.

## Takeaways
- Choose the primitive by the problem, and expect shared writes to get slower as CPUs are added. [rule-candidate]
- Count with atomics; keep hot counters local or padded per goroutine. [rule-candidate]
- Do not hold a lock across I/O, a channel operation or a callback unless the call must be atomic with the state change; then document it. [rule-candidate]
- Document one lock order; a live service hides deadlocks from the runtime. [rule-candidate]
- Broadcast one-shot events with `close`; call `Cond.Wait` only inside a `for` loop. [rule-candidate]
- Batch tiny tasks; use `rate.Limiter`, not a ticker, to cap a rate.
- Look at the mutex and block profiles before redesigning around a lock.

## Verification status
- Verified: 103 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01, with `golang.org/x/sync` v0.25.0, `golang.org/x/time` v0.16.0 and benchstat `v0.0.0-20261117185222-4febdb082b2c`; the programs and raw outputs are not published, and `go/concurrency/synchronization-deep-dive.md` §4 describes them with one-line excerpts. Programs, scripts and outputs: `research/go/lab-2026-11/sync-deep-dive/` (folders mapped in that lab's README.md). [^lab]
- `go/lab-setup.md` — review re-run on 2026-12-02 on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H (6 cores, 12 threads), shared with other jobs (load average 4.7 to 7.3), in `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, Go 1.27.4, linux/amd64, `--network none`), with `golang.org/x/time` v0.16.0 and `golang.org/x/sync` v0.25.0; the programs were written for the review from the deep dive's descriptions, because the original ones are not published. Timings are directions only (shared machine, x86-64). Results: (1) `-bench "ReadSection/cs=(1|16|256)/|MapMix/reads=50/" -cpu 1,2,4,8 -count 5`, medians on 8 CPUs: `RWMutex` faster than `Mutex` for 1, 16 and 256 integers (about 2.6×, 2.7× and 4.6×); at 50% reads the 64 shards fastest and `sync.Map` about 2.5× faster than one `Mutex`; on 1 CPU `sync.Map` the slowest map. A second program written for the verification pass, on the same machine and image, reproduced these directions in three batches of `-count 2`; in one earlier batch, run while the load average rose to 15, `sync.Map` was instead slower than one `Mutex` at 50% reads on 8 CPUs, so that order also moved with the load. (2) `sync.Map.Store` to an existing key: 48 B and 1 allocation per operation with a key and value already boxed, 56 B and 2 allocations with an `int` value above 255, 48 B and 1 allocation with an `int` value below 256, 0 for a map under a `Mutex`; the 50%-read mix 30 to 31 B and 1 allocation. (3) ABBA deadlock with nothing else running: built with `CGO_ENABLED=0`, `fatal error: all goroutines are asleep - deadlock!` (exit status 2), goroutines in `[sync.WaitGroup.Wait]` and twice `[sync.Mutex.Lock]`, each stopped at its second `Lock`; with the default `CGO_ENABLED=1` (the program imports `net`), no error, hung until `timeout -s QUIT 3` (exit status 124); with a ticker or an HTTP listener, hung with and without cgo. (4) `pprof.Lookup("goroutineleak")` after 0.5 to 1 s: `total 1` for a receiver on an unreachable channel; `total 0` for a goroutine blocked on an unreachable locked `Mutex` and for the ABBA deadlock in every variant tried (5 runs). (5) The `GB-C5` `update` code with a `Config` holding a map, an `f` that writes to it and a reader looping: `go test -race` printed `WARNING: DATA RACE` and failed. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- `research/go/sync-lab-windows/` — quiet-machine native run on 2026-12-03 (2026-12-02 18:47 to 19:14 UTC), Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), power plan "Performance", Intel Core i7-10750H (6 cores, 12 threads), official Go 1.27.4 `windows/amd64`, `golang.org/x/sync` v0.25.0, nothing else running (processor time 9 to 13%, processor queue 0 to 0.2 before each group). Benchmarks rebuilt from the deep dive's §4 descriptions, because the original programs are not published; `-count 10 -benchtime 1s` with the deep dive's CPU counts (the single-goroutine `defer` benchmark with GOMAXPROCS 8). Medians from `out/benchstat.txt`, raw outputs `out/quiet-*.txt`. [^native]
- `go/concurrency/synchronization-deep-dive.md` — the deep dive this catalog was distilled from (local artifact, not a source of facts).
- [internal/sync/mutex.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/sync/mutex.go) — Go team, 2026. Rank 1. Backs: `GB-C2` (spinning and parking). [^mutex-src]
- [sync/rwmutex.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/sync/rwmutex.go) — Go team, 2026. Rank 1. Backs: `GB-C5`, `GB-C6` (shared reader count, writer preference). [^rw-src]
- [runtime/chan.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/chan.go) — Go team, 2026. Rank 1. Backs: `GB-C2`, `GB-C12` (handoff, buffer). [^chan-src]
- [internal/sync/hashtriemap.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/internal/sync/hashtriemap.go) — Go team, 2026. Rank 1. Backs: `GB-C7` (`entry.swap` builds a new entry node on every overwrite). [^hashtrie-src]
- [runtime/iface.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/iface.go) — Go team, 2026. Rank 1. Backs: `GB-C7` (`convT64` returns a static pointer for values below 256 and allocates 8 bytes otherwise). [^iface-src]
- [Package sync](https://pkg.go.dev/sync) — Go team, Go 1.27. Rank 1. Backs: `GB-C1`, `GB-C7`, `GB-C8`, `GB-C10`. [^sync-pkg]
- [Package sync/atomic](https://pkg.go.dev/sync/atomic) — Go team, Go 1.27. Rank 1. Backs: `GB-C4` (`And`, `Or` since Go 1.23). [^atomic-pkg]
- [Package runtime/pprof](https://pkg.go.dev/runtime/pprof) — Go team, Go 1.27. Rank 1. Backs: `GB-C14`. [^pprof]
- [Package time](https://pkg.go.dev/time) — Go team, Go 1.27. Rank 1. Backs: `GB-C13` (tickers drop ticks). [^time-pkg]
- [Package errgroup](https://pkg.go.dev/golang.org/x/sync/errgroup) — Go team, v0.25.0. Rank 1. Backs: `GB-C11` (`SetLimit` limits active goroutines). [^errgroup-pkg]
- [Package rate](https://pkg.go.dev/golang.org/x/time/rate) — Go team, v0.16.0. Rank 1. Backs: `GB-C13`. [^rate-pkg]
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, Go 1.27. Rank 1. Backs: `GB-C10` (a receive from a closed channel proceeds at once). [^go-spec]
- [The Go Memory Model](https://go.dev/ref/mem) — Go team, 2022. Rank 1. Backs: `GB-C16`. [^mem]
- [Effective Go](https://go.dev/doc/effective_go) — Go team, living. Rank 1. Backs: `GB-C1`. [^effective-go]
- [Diagnostics](https://go.dev/doc/diagnostics) — Go team, living. Rank 1. Backs: `GB-C8`, `GB-C14` (block and mutex profiles off by default). [^diag]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `GB-C9` (`goroutineleak` profile). [^go127]
- [Uber Go Style Guide](https://github.com/uber-go/guide/blob/master/style.md) — Uber, living. Rank 4. Backs: `GB-C12` Exceptions (channel size one or none). [^uber]

## Related
- `go/concurrency/synchronization-deep-dive.md` — the mechanisms and every measurement.
- `go/concurrency/sync-and-atomics.md` — the API of the `sync` types.
- `go/best-practices/performance-and-memory.md` — `sync.Pool` and allocation costs.
- `go/runtime/profiling-and-diagnostics.md` — how to collect the profiles of `GB-C14`.
- `concurrency/shared-state-and-data-races.md` — the cross-language view.
