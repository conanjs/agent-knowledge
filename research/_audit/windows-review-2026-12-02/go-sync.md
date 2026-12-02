# Review: go-sync (PR #51) — Go synchronization deep dive, its catalog, and the concurrency index

Worktree read: `D:\Company\ak-wt\pr51-go` (branch `kb/go-best-practices`, head `0e73a7a`), read only.
Files: `knowledge/go/best-practices/concurrency-and-synchronization.md` (catalog, "C" below),
`knowledge/go/concurrency/synchronization-deep-dive.md` (deep dive, "D" below), `knowledge/go/concurrency/index.md`.

Lab copy: `D:\Company\labs-windows\review\work-go-sync\lab\` (programs written for this review from the doc's
descriptions, because the original lab programs are not in the repository; see G4). Outputs: `out-*.txt` there.
Image: `golang:1.27.4`, `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64
(Go 1.27.4). Modules through the proxy: `golang.org/x/time v0.16.0`, `golang.org/x/sync v0.25.0`. Host: Windows 11
x64, Docker linux/amd64, Intel i7-10750H (6 cores / 12 threads), shared with other reviewers (load average 4.7 to 7.3).
All behaviour runs used `--network none`; containers `kbrevw-go-sync-*`, all removed.
Timing re-runs: not compared: shared machine, x86-64. Only directions are reported.

## Findings (most severe first)

### E1 · C:51, C:72, C:73 · error
- **Claim:** "The designs of `GB-C2` to `GB-C13` differed by up to 40× on the same problem"; "differ by up to 40× for the same job"; Evidence: "differed by up to 40×: … and 0.16 ns against 52.8 ns per configuration read (`GB-C5`)".
- **What is true:** the doc's own numbers give much larger ratios. 52.8 ÷ 0.16 = 330 (`GB-C5`, 8 CPUs). The channel counter against local counts on 1 CPU is 157 ÷ 0.9 = 174 (`GB-C3`, §4.1). Only `GB-C11` is about 40× (249.6 ÷ 6.3 = 40).
- **Evidence:** catalog lines 55, 89, 105, 132; deep dive §4.1 table (lines 168–174) and §4.12 table (lines 327–330).
- **Suggested fix:** C:51 Evidence: "The designs of `GB-C2` to `GB-C13` differed by up to about 330× on the same problem (0.16 against 52.8 ns per configuration read) ✅[^lab]". C:72: "Neither is a universal default; the measured costs in this catalog differ by up to about 330× for the same job ✅[^lab]." C:73: "on the same problem the measured designs differed by about 40× for tiny tasks (250 to 279 ns per task with one goroutine each against 6.5 ns in batches, `GB-C11`) and by about 330× for configuration reads (0.16 ns against 52.8 ns, `GB-C5`) ✅[^lab]."
- **Confidence:** high.

### E2 · D:113 (§3.3) · error
- **Claim:** "`WaitGroup` packs its task counter (bits 0 to 31), a flag for `testing/synctest` bubbles (bit 32) and the number of waiters (bits 33 to 63) into one 64-bit atomic word".
- **What is true:** the source comment numbers the bits "high to low". In the usual numbering (bit 0 = least significant) the counter is in bits 32–63, the bubble flag is bit 31 (`0x8000_0000`) and the waiter count is in bits 0–30. The doc dropped the "high to low" and so inverts the layout.
- **Evidence:** `src/sync/waitgroup.go` at go1.27.4, lines 51–60, 104, 109–110: comment `// Bits (high to low): bits[0:32] counter, bits[32] flag: synctest bubble membership, bits[33:64] wait count`; code `const waitGroupBubbleFlag = 0x8000_0000`, `wg.state.Add(uint64(delta) << 32)`, `v := int32(state >> 32)`, `w := uint32(state & 0x7fffffff)`.
- **Suggested fix:** "`WaitGroup` packs its task counter (the high 32 bits), a flag for `testing/synctest` bubbles (bit 31) and the number of waiters (bits 0 to 30) into one 64-bit atomic word; `Wait` parks on the runtime semaphore until the counter is zero ✅[^wg-src]."
- **Confidence:** high.

### E3 · D:66 (§2 diagram), with D:96 (§3.1 step 2) · error
- **Claim:** D:66 "spin (Mutex only) up to 4 short spins, only on multicore with idle Ps and an empty local run queue". D:96 "when GOMAXPROCS is greater than the number of idle plus spinning Ps plus one".
- **What is true:** spinning needs at least one *other running* P. The runtime refuses to spin when every other P is idle or spinning, so "with idle Ps" reverses the condition. D:96 states the inequality correctly, but `sched.nmspinning` counts spinning Ms (threads), not Ps.
- **Evidence:** `src/runtime/proc.go` at go1.27.4, lines 7988–8002: "Spin only few times and only if running on a multicore machine and GOMAXPROCS>1 and there is at least one other running P and local runq is empty"; `if i >= active_spin || numCPUStartup <= 1 || gomaxprocs <= sched.npidle.Load()+sched.nmspinning.Load()+1 { return false }`.
- **Suggested fix:** D:66 `spin (Mutex only)    up to 4 short spins, only on multicore, with at least one other P running and an empty local run queue`. D:96: "…when GOMAXPROCS is greater than the number of idle Ps plus spinning threads (Ms) plus one, that is, when at least one other P is running, when the current P's local run queue is empty, …".
- **Confidence:** high.

### E4 · D:17 (TL;DR) and D:61–66 (§2 diagram) · error
- **Claim:** TL;DR: primitives are built from "an atomic instruction for the fast path, a short spin (in `Mutex` only), and parking". The diagram puts `ch <- v` (and `cond.Wait()`) under "sync / channels — fast path: one atomic instruction (CAS, add, load) — no runtime call", and spinning under "spin (Mutex only)".
- **What is true:** a channel send or receive is always a call into the runtime (`runtime.chansend1`, `runtime.chanrecv1`). That call takes the channel's runtime-internal lock (`lock(&c.lock)`), and that lock itself spins before it sleeps. `Cond.Wait` has no fast path: it always takes a ticket and parks. Only the `sync` types `Mutex`, `RWMutex`, `WaitGroup` and `Once` have the one-atomic fast path.
- **Evidence:**
  - `src/runtime/chan.go` at go1.27.4, line 222: `lock(&c.lock)` in `chansend` before any queue or buffer check.
  - `src/runtime/lock_spinbit.go`, lines 184–229: "On multiprocessors, spin for mutexActiveSpinCount attempts", then `procyield`, then `osyield`.
  - Re-run: `go tool objdump -s main.send` of `func send(v int) { ch <- v }` printed `CALL runtime.chansend1(SB)`.
  - The mutex profile re-run (§4.11 programs) also showed `runtime.unlock (inline)`, 6.26% of the delay: contention on the channel's runtime lock.
- **Suggested fix:**
  - TL;DR: "Go's `sync` primitives are built from the same few mechanisms: an atomic instruction for the fast path, a short spin (in `Mutex`), and parking the goroutine when it must wait, through a runtime semaphore keyed by address for `Mutex`, `RWMutex` and `WaitGroup`; a channel operation is always a runtime call that takes the channel's own lock (which also spins briefly) and parks on the wait queues inside the channel."
  - Diagram line 63: `sync types       fast path: one atomic instruction (CAS, add, load) — no runtime call; channels: always a runtime call that takes the channel's lock; Cond.Wait: no fast path`.
- **Confidence:** high.

### E5 · D:141 (§3.7) · error
- **Claim:** "An unused item therefore survives about two collections."
- **What is true:** an unused item survives one collection (it moves to the victim cache) and is dropped by the second. This follows from the mechanism described in the line just before it.
- **Evidence:**
  - `src/sync/pool.go` at go1.27.4, `poolCleanup` lines 265–274: drop the victim caches, then move the primary cache to the victim cache.
  - Re-run `bin/pool` (`Put`, then n × `runtime.GC()`, then `Get`, GOMAXPROCS 1, 100 trials each): "after 0 collections: 100 of 100", "after 1 collections: 100 of 100", "after 2 collections: 0 of 100", "after 3 collections: 0 of 100".
- **Suggested fix:** "An unused item therefore survives one collection, in the victim cache, and is dropped by the second."
- **Confidence:** high.

### E6 · C:155 (`GB-C7` Why) and D:135 (§3.6) · error
- **Claim:** C:155 "Its keys and values are `any`, so storing an `int` allocates ✅[^lab]". D:135 "Storing an `int` boxed it: the 50%-write benchmark allocated 31 bytes and 1 object per operation on average".
- **What is true:**
  - The 31 B and 1 allocation per operation reproduce exactly.
  - Most of the cost is not boxing. Every `Store` to an existing key allocates a new trie entry node, even when the key and value are already interfaces.
  - Boxing an `int` adds 8 bytes only for values outside 0–255, which use a static table.
- **Evidence:**
  - `src/internal/sync/hashtriemap.go` at go1.27.4, `entry.swap`, lines 603–616: `e := newEntryNode(key, new)` on every overwrite.
  - `src/runtime/iface.go`, `convT64`, line 419: `if val < uint64(len(staticuint64s))` returns a static pointer.
  - Re-run `BenchmarkSyncMapStore` (`out-bench.txt` lines 143–160): pre-boxed key and value 48 B/op, 1 allocs/op; `int` value 56 B/op, 2 allocs/op; `map[int]int` under a `Mutex` 0 B/op, 0 allocs/op.
  - `BenchmarkMapMix/reads=50/SyncMap`: 30–31 B/op, 1 allocs/op, the doc's number.
- **Suggested fix:**
  - D:135: "Every `Store` to an existing key allocates a new trie entry (48 bytes on linux/amd64 even when key and value are already interfaces), and an `int` value outside 0 to 255 is boxed in another 8 bytes: the 50%-write benchmark allocated 31 bytes and 1 object per operation on average ✅[^lab] ✅[^map-src]."
  - C:155, second sentence: "Every write allocates: a `Store` to an existing key builds a new trie entry, and an `int` value above 255 is also boxed ✅[^lab]."
- **Confidence:** high.

### E7 · D:364 (§5.3) · error
- **Claim:** "the spin lock of §4.4 had the highest throughput and the worst tail".
- **What is true:** in the doc's own §4.4 table, the spin lock had the *best* p99 of the two non-FIFO locks and the fewest long waits. Only its single worst wait was higher:
  - p99: 32–103 µs against 3.0–3.4 ms for `sync.Mutex`.
  - Waits over 2 ms: 3–7 against 71–155.
  - Maximum wait: 6.1–7.0 ms against 4.1–4.5 ms.

  The lab measured no CPU use, so "a spinning one [costs CPU]" has no measurement behind it.
- **Evidence:** deep dive lines 218–220.
- **Suggested fix:** "A spin lock trades CPU for wake-up time: the spin lock of §4.4 had the highest throughput and the lowest p99 of the two unfair locks, but the worst single wait (6.1 to 7.0 ms against 4.1 to 4.5 ms for `sync.Mutex`) ✅[^lab]."
- **Confidence:** high.

### G1 · C:56 (`GB-C6` row), C:137–142, C:57 and C:156 (`GB-C7`), D:150 (§4 intro), D:194–197 (§4.2), D:203–210 (§4.3), D:374, D:376 (§6.1) · gap
- **Claim:**
  - `GB-C6`: "`Mutex` for short read sections … 8 CPUs: `RWMutex` 1.4× to 1.5× slower for 1 to 16 integer reads".
  - `GB-C7` and §6.1: at 50% reads "`sync.Map` 116.3 ns", the "slowest design".
  - §4 intro: "on another machine the numbers move, and the order of the designs is the result".
- **What is true:** on x86-64 two orders reversed, with ranges that did not overlap in 5 of 5 runs:
  - `RWMutex` was 2.6× *faster* than `Mutex` for one-integer and 16-integer read sections on 8 CPUs.
  - `sync.Map` at 50% reads was about 2.5× faster than a single `Mutex` on 8 CPUs.

  These orders depend on the CPU, so the M2 lab alone cannot ground the rules "`Mutex` for short read sections" and "`sync.Map` slowest with writes".

  These held in both labs:
  - Long read sections favour `RWMutex`.
  - 64 padded shards were the fastest map at 50% reads.
  - On 1 CPU, `sync.Map` was the slowest map.
- **Evidence:** `bin/bench.test -test.bench "ReadSection/cs=(1|16|256)/|MapMix/reads=50/" -test.cpu 1,2,4,8 -test.count 5 -test.benchtime 200ms` (`out-bench2.txt`), medians of 5 (not compared: shared machine, x86-64):

  | Benchmark, 8 CPUs | `Mutex` | `RWMutex` | `sync.Map` | 64 shards |
  |---|---|---|---|---|
  | read section, 1 integer | 120.7 ns (117–123) | 46.2 ns (46.1–47.6) | — | — |
  | read section, 16 integers | 129.4 ns | 47.7 ns | — | — |
  | read section, 256 integers | 233.7 ns | 50.7 ns | — | — |
  | map, 50% reads | 155.1 ns (141–187) | 54.5 ns | 61.7 ns (49–78) | 28.7 ns |

  On 1 CPU, `sync.Map` at 50% reads took 126.8 ns against 49.8 ns for `Mutex` (slowest, as in the doc). The first run (`out-bench.txt`, count 3) agreed.
- **Suggested fix:**
  - `GB-C6` Practice: "Measure `Mutex` against `RWMutex` with `-cpu 1,N` on the target hardware; `RWMutex` wins for long read sections on several CPUs." Applies: `hot path`.
  - Add to its Evidence: "on an x86-64 re-run (shared machine) `RWMutex` was instead 2.6× faster for 1-integer reads on 8 CPUs."
  - D:150: "Read the ratios, not the absolute nanoseconds; even the order of two designs can change with the CPU: on an x86-64 re-run `RWMutex` beat `Mutex` for one-integer reads on 8 CPUs, and `sync.Map` beat a single `Mutex` at 50% reads."
  - Apply the same condition ("on the Apple M2 lab") to D:197, D:210, D:374 and D:376.
- **Confidence:** medium. The re-run program was written from the doc's description, because the original is not available, and the host was shared. The direction gap was large and held in every run.

### G2 · C:59 (`GB-C9` row), C:178–179, D:243 (§4.6 first row), D:248, D:365 (§5.3) · gap
- **Claim:**
  - "ABBA deadlock reported by the runtime only when nothing else ran".
  - "The runtime reports a deadlock only when every goroutine is blocked; any live goroutine — a ticker, a server, a signal handler — hides it".
  - Plain variant: "`fatal error: all goroutines are asleep - deadlock!`, exit status 2".
- **What is true:**
  - In the ticker and HTTP variants, every user goroutine *was* blocked (`[chan receive]`, `[IO wait]`). What hides the deadlock is the runtime state, not a live goroutine: a pending timer, a thread waiting in the network poller, or a binary linked with cgo.
  - A cgo-linked binary hung on the plain ABBA deadlock with nothing else running. Importing `net` with `CGO_ENABLED=1`, the default in the `golang:1.27.4` image, links cgo. So the first row of §4.6 holds only for a binary without cgo.
- **Evidence:**
  - `src/runtime/proc.go` `checkdead` at go1.27.4, lines 6447–6450 and 6508–6512: it returns early when `mcount() - nmidle - nmidlelocked - nmsys > run0`, and when `len(pp.timers.heap) > 0` for any P.
  - Re-runs of `deadlock/main.go`, one binary with modes `plain`, `ticker`, `http`, `ordered`:
    - `CGO_ENABLED=0`, plain, 4 runs: `exit=2 fatal error: all goroutines are asleep - deadlock!`, goroutines `[sync.WaitGroup.Wait]`, `[sync.Mutex.Lock]` ×2.
    - Default build (`go version -m`: `build CGO_ENABLED=1`), plain, 3 runs under `timeout -s QUIT 3`: `exit=124`, dump shows the same three states, no fatal error.
    - Ticker and HTTP: `exit=124` with and without cgo. Dumps show the ticker goroutine in `[chan receive]` and the listener in `[IO wait]`.
    - Ordered: `done: 200000 a-then-b acquisitions, no deadlock`, exit 0.
- **Suggested fix:**
  - D:248: "The runtime reports a deadlock only when no thread is running and no timer is pending: a ticker (a pending timer), a listener (a thread waiting in the network poller) or a binary linked with cgo hides it, even when every goroutine is blocked, which is the normal state of a service."
  - D:243, first cell: "Only those goroutines and `main` waiting in `wg.Wait()`, built with `CGO_ENABLED=0`".
  - Add a row: "| The same, linked with cgo (imports `net`, `CGO_ENABLED=1`) | No error; hung until `timeout` sent `SIGQUIT` (exit status 124) |".
  - C:178: "the runtime's `fatal error: all goroutines are asleep - deadlock!` needs every goroutine blocked, no pending timer, no network wait and no cgo ✅[^lab]; a service always has one of these."
  - D:365: "The runtime's deadlock error needs every goroutine blocked, no pending timer, no network wait and a binary without cgo (§4.6) ✅[^lab]."
- **Confidence:** high.

### G3 · C:181 (`GB-C9` Check it) and D:393 (§6.2) · gap
- **Claim:** C:181 "the `goroutineleak` profile of Go 1.27 reports goroutines blocked on primitives no runnable goroutine can reach ✅[^go127]", given as the check for a lock-order deadlock. D:393: the profile finds "A goroutine blocked forever on an unreachable mutex or channel".
- **What is true:** the Go 1.27 and 1.26 release notes do name `sync.Mutex` among the covered primitives. In a re-run on Go 1.27.4, the profile reported a leaked channel receiver. It reported none of the goroutines blocked on unreachable mutexes, so it is not a working check for the deadlock `GB-C9` is about.
- **Evidence:** `leak/main.go` (`out-leak.txt`, `out-leakglobal.txt`), `pprof.Lookup("goroutineleak").WriteTo(os.Stdout, 1)` after 0.5–1 s:
  - Channel receiver on an unreachable channel: `goroutineleak profile: total 1`, at `main.chanLeak.func1`.
  - Goroutine blocked on a locked `Mutex` that nothing else references: `total 0`.
  - ABBA deadlock with locally allocated mutexes, 3 runs: `total 0` each. The plain `goroutine` profile showed both goroutines in `internal/sync.runtime_SemacquireMutex`.
  - The same ABBA deadlock inside the `deadlock` program, with a ticker alive, with local mutexes and with package-level mutexes: `total 0`.

  Go 1.27 notes: "A leaked goroutine is a goroutine blocked on some concurrency primitive (channels, sync.Mutex, sync.Cond, etc) that cannot possibly become unblocked."
- **Suggested fix:**
  - C:181: "a goroutine dump (`SIGQUIT`, or `/debug/pprof/goroutine?debug=2`) shows two goroutines in `[sync.Mutex.Lock]`, each stack stopped at the second `Lock` ✅[^lab]. The `goroutineleak` profile of Go 1.27 is documented to cover mutexes ✅[^go127], but in a Go 1.27.4 re-run it reported a leaked channel receiver and not this deadlock (`total 0`) ✅[^lab]."
  - D:393, Fix cell: "For channels, the `goroutineleak` profile (generally available in Go 1.27) reports goroutines blocked on primitives that nothing runnable can reach ✅[^go127]; in a Go 1.27.4 re-run it did not report goroutines blocked on unreachable `sync.Mutex` values (`total 0`) ✅[^lab], so use a goroutine dump for those; see `go/concurrency/patterns-and-goroutine-leaks.md`."
- **Confidence:** medium. Seen in 5 runs on linux/amd64; the cause in the runtime was not identified, and arm64 was not tried.

### G4 · C:286 and D:408 (`[^lab]` entries) · gap
- **Claim:** "`go/lab-setup.md` — the Go 1.27.4 lab … where every behaviour marked with this note ran on 2026-12-01 …; programs, raw benchmark files and outputs are kept with the lab notes" (D:408); "the programs and outputs are described in … §4" (C:286).
- **What is true:**
  - `go/lab-setup.md` describes the 2026-11-24 container lab. It holds none of these programs or outputs.
  - No "lab notes" with them exist in the PR or on main. Searches for the deep dive's output strings `a-then-b`, `counter.test` and `hog` found only the deep dive itself.
  - §4 shows only one-line excerpts of the programs.

  The 65 ✅[^lab] marks in the deep dive and the 46 in the catalog therefore rest on an artifact a reader cannot open, and the numbers cannot be checked against a saved output.
- **Evidence:** `Grep "a-then-b|hog took|kept with the lab notes|nosynchashtriemap"` over the PR worktree: only `synchronization-deep-dive.md`. `Grep "a-then-b|counter\.test|kept with the lab notes"` over `D:\Company\agent-knowledge`: no files. `git diff --stat origin/main...HEAD` lists only `knowledge/` files.
- **Suggested fix:** commit the programs and raw outputs under `research/go/synchronization-lab/`, and cite them: "- `research/go/synchronization-lab/` — the programs, `go.mod`, the raw `-count 10` benchmark files and the outputs of every run marked with this note (Go 1.27.4, `golang:1.27.4`, linux/arm64, 2026-12-01). [^lab]". Until then, change "are kept with the lab notes" to "are not published", and say so in §4.
- **Confidence:** high.

### N1 · C:56 (`GB-C6` Applies) · nit
- **Claim:** Applies `check version`, defined at C:24 as "the answer depends on the Go version".
- **What is true:** nothing in `GB-C6` depends on the Go version. It depends on the CPU and on the length of the read section (G1).
- **Suggested fix:** Applies: `hot path`.
- **Confidence:** high.

### N2 · C:276 (Takeaway), with C:161 (heading) · nit
- **Claim:** "Never hold a lock across I/O, a channel operation or a callback. [rule-candidate]"
- **What is true:** `GB-C8` Exceptions (C:172) allows it when "the call must be atomic with the state change … then serialize on purpose and document it". A "never" rule contradicts its own exception (checklist i).
- **Suggested fix:** "Do not hold a lock across I/O, a channel operation or a callback unless the call must be atomic with the state change; then document it. [rule-candidate]"
- **Confidence:** high.

### N3 · C:124–128 (`GB-C5` code) · nit
- **Claim:** `next := *cfg.Load() // copy` then `f(&next) // change the copy`.
- **What is true:** the copy is shallow. If `Config` holds a map, a slice or a pointer and `f` changes what it points to, `f` mutates the published value that readers are using.
- **Evidence:** `snippets/snip_test.go` runs the block verbatim with `type Config struct{ Routes map[string]string }`, and an `update` that sets `c.Routes["a"]` while a reader loops. `go test -race ./snippets` printed `WARNING: DATA RACE` and `--- FAIL: TestUpdateShallowCopyRace`.
- **Suggested fix:** append to Exceptions: "The copy is shallow: clone maps, slices and pointed-to values before `f` changes them."
- **Confidence:** high.

### N4 · C:146–153 (`GB-C7` code) · nit
- **Claim:** the shard code block.
- **What is true:**
  - `seed` is not declared.
  - The maps are never created, so the first write panics on a nil map.
  - The 128-byte size is right: `unsafe.Sizeof(shard{}) = 128` on linux/amd64.
- **Suggested fix:** add `var seed = maphash.MakeSeed()` and a constructor line: `func NewSharded() *Sharded { s := &Sharded{}; for i := range s.shards { s.shards[i].m = map[string]int{} }; return s }`.
- **Confidence:** high.

### N5 · C:181 (`GB-C9` Check it) · nit
- **Claim:** a goroutine dump "shows two goroutines in `[sync.Mutex.Lock]` each holding the other's lock".
- **What is true:** a dump shows the wait state and the stack (the line of the blocked `Lock`). It does not show which locks a goroutine holds; that is inferred from the code. The replacement sentence is in G3.
- **Confidence:** high.

### N6 · D:76 (§2) · nit
- **Claim:** "goroutines that wait on the same address kept in a balanced tree of `sudog` records spread over 251 roots".
- **What is true:** the tree has one node per distinct address. Goroutines waiting on the same address hang off that node in a list.
- **Evidence:** `src/runtime/sema.go` lines 37–42: "A semaRoot holds a balanced tree of sudog with distinct addresses (s.elem). Each of those sudog may in turn point (through s.waitlink) to a list of other sudogs waiting on the same address."
- **Suggested fix:** "…with one `sudog` per waited-on address in a balanced tree, the other waiters on that address in a list behind it, spread over 251 roots ✅[^sema-src]."
- **Confidence:** high.

### N7 · D:179 (§4.1) · nit
- **Claim:** "4.7 to 9.8 times cheaper … (11.5 ÷ 2.5, 16.8 ÷ 1.7, 19.2 ÷ 3.2)".
- **What is true:** the printed divisions give 4.6, 9.9 and 6.0.
- **Suggested fix:** "4.6 to 9.9 times cheaper than one atomic on 2 to 8 CPUs (11.5 ÷ 2.5, 16.8 ÷ 1.7, 19.2 ÷ 3.2)".
- **Confidence:** high.

### N8 · D:375 (§6.1) · nit
- **Claim:** "`Add` was 2 to 2.7 times cheaper than a mutex, but a CAS retry loop was not".
- **What is true:** in the doc's §4.1 table, the CAS loop was cheaper than the mutex on 2 and 4 CPUs (19.7 against 30.8 ns, 33.0 against 40.3 ns), and dearer on 1 and 8 CPUs (13.2 against 8.8 ns, 54.1 against 43.2 ns).
- **Suggested fix:** "`Add` was 2 to 2.7 times cheaper than a mutex; a CAS retry loop was cheaper than the mutex on 2 and 4 CPUs but dearer on 1 and 8, and both lose to sharding (§4.1) ✅[^lab]".
- **Confidence:** high.

### N9 · D:392 (§6.2) · nit
- **Claim:** "a new 'runtime-internal mutex implementation' (disabled with `GOEXPERIMENT=nospinbitmutex`) ✅[^go124]".
- **What is true:** this was true in Go 1.24. In Go 1.27.4 the experiment no longer exists.
- **Evidence:** `GOEXPERIMENT=nospinbitmutex go build .` in `golang:1.27.4` printed `go: unknown GOEXPERIMENT spinbitmutex`.
- **Suggested fix:** "(which Go 1.24 let you disable with `GOEXPERIMENT=nospinbitmutex`; Go 1.27.4 rejects that setting with `go: unknown GOEXPERIMENT spinbitmutex`) ✅[^go124] ✅[^lab]".
- **Confidence:** high.

### N10 · `knowledge/go/concurrency/index.md:21` · nit
- **Claim:** "twelve measured examples (counters, read-mostly maps, lock wait, locks across I/O, lock-order deadlocks, broadcast, tiny tasks, buffers, rate limits, profiles, configuration swaps)".
- **What is true:** the list names 11. The read-write crossover (§4.3) is missing; the deep dive's Depth line (D:19) lists all 12.
- **Suggested fix:** "twelve measured examples (counters, read-mostly maps, a read-write crossover, lock wait, locks across I/O, lock-order deadlocks, broadcast, tiny tasks, buffers, rate limits, profiles, configuration swaps)".
- **Confidence:** high.

## Cross-items

- **Owner: none; existing doc on main, not in PR #51.** `knowledge/go/runtime/profiling-and-diagnostics.md:71` says the `goroutineleak` profile "lists goroutines blocked on a channel, mutex or other primitive that nothing reachable can ever unblock". In the G3 re-run (Go 1.27.4, linux/amd64), goroutines blocked on unreachable `sync.Mutex` values gave `goroutineleak profile: total 0` (3 ABBA runs and 1 single-mutex run), while a channel leak gave `total 1`. Suggested follow-up: add "in a Go 1.27.4 re-run it did not report goroutines blocked on an unreachable `sync.Mutex`" to its Troubleshooting row at line 168. Confidence medium.

## Checked and correct

### `synchronization-deep-dive.md` (about 110 claims checked)
- **Source claims checked in `/usr/local/go/src` of the image (go1.27.4), which match the cited GitHub files:**
  - `internal/sync/mutex.go`:
    - state bits `mutexLocked`, `mutexWoken`, `mutexStarving`, `mutexWaiterShift = iota` (3);
    - `starvationThresholdNs = 1e6`;
    - fast path `CompareAndSwapInt32(&m.state, 0, mutexLocked)`;
    - the normal and starvation-mode comment, including "queued at front of the wait queue", the handoff and the switch back, and "considerably better performance".
  - `sync.Mutex` wraps `isync.Mutex` from Go 1.24: go1.23.0 `sync/mutex.go` holds the full implementation, go1.24.0 holds `mu isync.Mutex`.
  - `active_spin = 4`, `active_spin_cnt = 30` in `runtime/lock_spinbit.go`; `procyield(active_spin_cnt)`.
  - `runtime/sema.go`: "sleep and wakeup", `semTabSize = 251`, `notifyList` for `Cond`.
  - `sync/rwmutex.go`: fields, `rwmutexMaxReaders = 1 << 30`, a pending writer blocks new readers, no recursive read locking.
  - `sync/once.go`: the comment on the incorrect CAS implementation; the slow path takes a mutex.
  - `runtime/chan.go`: `hchan` fields; direct send "bypassing the channel buffer (if any)".
  - `runtime/select.go`: `cheaprandn` poll order; lock order sorted by `sortkey()`.
  - `sync/map.go`: `isync.HashTrieMap[any, any]`.
  - `sync/pool.go`: `private`/`shared` per P; victim cache.
  - `internal/runtime/atomic/atomic_arm64.s`: `Xadd64` checks `ARM64HasATOMICS` before `LDADDALD`, otherwise an `LDAXR`/`STLXR` loop.
  - Wait-reason strings `sync.Mutex.Lock`, `sync.RWMutex.RLock`, `sync.WaitGroup.Wait`, `sync.Cond.Wait`, `chan receive (nil chan)`, `select (no cases)`, `IO wait` in `runtime2.go`.
- **arm64 code generation:** cross-compiled with `GOARCH=arm64` and disassembled with `go tool objdump`. Exact match with §2:
  - `GOARM64=v8.0`: a feature-flag `TBZ`, then `f8e10040 ?` (LDADDAL) or `LDAXR`/`ADD`/`STLXR`/`CBNZ`.
  - `GOARM64=v8.1`: only `f8e10040`.
  - `Load`: `LDAR`; `Store`: `STLR`.
  - `go help environment`: "lse is enabled by default starting from v8.1".
- **`GOEXPERIMENT=nosynchashtriemap`:** `go: unknown GOEXPERIMENT synchashtriemap`, match.
- **Behaviour labs re-run, match:**
  - §3.2: a reader behind a pending writer waited 80.3–80.4 ms, against 1 µs without the writer. The doc's 84–86 ms comes from a different arrival time; direction matches.
  - §4.6 ticker, HTTP and ordered variants match; the plain variant matches only without cgo (G2).
  - §4.7:
    - `close` and `Broadcast` with a `for` loop woke 1000 of 1000, and the late waiter returned at once (400–500 ns).
    - A bare `Wait` after the broadcast was still blocked after 200 ms.
    - One send woke 1 of 10.
    - A queue whose consumers wait with `if` had empty wake-ups `[46 41 36 35 18]`, against `[0 0 0 0 0]` with `for` (4 producers and 4 consumers; the doc's counts differ with its configuration, same direction).
  - §4.10: ticker first ticks at 10, 20, 30 ms, done in 501 ms; limiter 0, 0, 0 ms, the 11th at 10 ms, done in 400 ms; 1000 `Allow` calls let 10 through; `err="rate: Wait(n=1) would exceed context deadline"` after 27 µs (the text is in `rate.go:276` at v0.16.0); 20 ticks for 25 ms of work per 10 ms tick; after 100 ms idle, ticker 1 and limiter 10.
  - §6.1 / `GB-C16`: `go run -race` printed `WARNING: DATA RACE`, exit 66; without the write, exit 0.
- **Timing labs re-run** (directions only; not compared: shared machine, x86-64; `out-bench.txt`, `out-bench2.txt`):
  - §4.1: every one-word design got slower from 1 to 8 CPUs.
  - §4.1: atomic below mutex; CAS loop above `Add` on 8 CPUs (2.5–2.8 retries per increment here, 0.78 in the doc); channel slowest; 8-byte shards about equal to one atomic; 128-byte shards and local counts far cheaper. No design allocated.
  - §4.8: allocations exactly 20,001 (goroutine per task) and 20,002 (`SetLimit`), 18–19 for the pools. Goroutine per task and `SetLimit` were far slower than batches. The ratio here was about 14×, not 40×; different machine.
  - §4.9: 64 and 1,024 far cheaper than unbuffered; 1,024 little better than 64.
  - §4.12: `atomic.Pointer` reads 0.34–0.36 ns against 44–46 ns for `RWMutex` on 8 CPUs; copy-on-write 64 B and 1 allocation per write, against 0 in place.
  - §4.11: mutex profile 93.70% on `sync.(*Mutex).Unlock`; block profile on `sync.(*Mutex).Lock`, `runtime.chansend1`, `runtime.chanrecv1`, `sync.(*WaitGroup).Wait`.
  - §4.5: lock held 449–455 ms against released 56–58 ms, ratio 7.9–8.0 (doc 7.2–8.6).
- **Web sources opened:**
  - pkg.go.dev `sync` text, read with `go doc` in the image:
    - "most are intended for use by low-level library routines. Higher-level synchronization is better done via channels and communication";
    - the two `sync.Map` cases;
    - the `Cond.Wait` loop;
    - "Broadcast corresponds to closing a channel, and Signal corresponds to sending on a channel";
    - "A locked Mutex is not associated with a particular goroutine".
  - `sync/atomic`: `And`/`Or` are in `api/go1.23.txt`; "sequentially consistent order".
  - `runtime/pprof`: "Stack traces correspond to the end of the critical section causing contention".
  - `time.NewTicker`: "drop ticks to make up for slow receivers".
  - x/time/rate v0.16.0: "token bucket of size b, initially full and refilled at rate r"; `WaitN` deadline error.
  - x/sync errgroup v0.25.0: "SetLimit limits the number of active goroutines"; "Go calls the given function in a new goroutine".
  - Memory model, "Version of June 6, 2022": sequentially consistent atomics; send-before-receive rules.
  - Spec, "Language version go1.27": a receive from a closed channel "can always proceed immediately".
  - Effective Go: "Reference counts may be best done by putting a mutex around an integer variable".
  - Diagnostics: block and mutex profiles "not enabled by default", with `SetBlockProfileRate` and `SetMutexProfileFraction`.
  - Go 1.24 notes: new `sync.Map`, `nosynchashtriemap`, runtime-internal mutex, `nospinbitmutex`.
  - Go 1.27 notes: `goroutineleak` "now generally available".
- **All 25 cited URLs** (both docs and the index) returned HTTP 200.

### `concurrency-and-synchronization.md` (68 ✅ claims; all checked against the deep dive, the sources and the re-runs)
- **Every catalog number** equals the matching deep-dive number: rows `GB-C2` to `GB-C16`; Lookup notes; ratios 2.0–2.7, 3–18, 7.2–8.6, 4.5, 1.4–1.5, 1.8–4.8; 321 and 301 ops/s.
- **Verification line** "68 claims" equals the 68 ✅ in the body.
- **API versions** (from `api/go1.*.txt`): `WaitGroup.Go` Go 1.25; `atomic.Pointer` Go 1.19; `atomic` `And`/`Or` Go 1.23; `maphash.String` Go 1.19.
- **Code blocks:**
  - The `GB-C5`, `GB-C7` and `GB-C11` blocks compile under `go vet` with the missing declarations added (N4).
  - `GB-C11` uses `range` over an int, `wg.Go` and `min`, all valid in Go 1.27.4.
- **Uber guide:** github.com returned 503 to WebFetch and 200 to curl; read through `raw.githubusercontent.com`: "Channels should usually have a size of one or be unbuffered … Any other size must be subject to a high level of scrutiny".
- **`GB-C15` direction re-run:** `defer` 18.6–21.4 ns against 20.4–22.9 ns direct, with both `noinline`. Here no measurable cost; the doc's verdict "no gain" holds (not compared: shared machine, x86-64).
- **KB-2, KB-7:** no company names, hosts or chat leftovers.
- **Related paths:** every path exists, including `performance/hardware/false-sharing.md`, whose 128-byte M2 line matches the padding used here.
- **Validator:** `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` printed `PASS (5 warning(s))`; none of the 5 warnings are in these files.

### `index.md`
- The new row's link, type `deep-dive`, status and synthesized-into link match the files. N10 is the only defect found.

## Not checked

- **The original lab programs and raw outputs** are not in the repository (G4). No number could be compared with a saved output. The re-runs use programs written for this review from the doc's descriptions.
- **§4.4 (hog and waiter, starvation tail)** was not re-run: timing only, needs the original program and an idle machine. E7 rests on the doc's own table.
- **Absolute timings and the doc's exact ratios:** not compared (shared machine, x86-64; the doc's lab was arm64).
- **§4.7 throughput of `Cond` against a channel queue,** and `GB-C10` Exceptions: not re-run.
- **arm64 hardware:**
  - The `GOARM64=v8.0` run-time choice was only disassembled, never executed on an arm64 CPU.
  - G1 and G3 were not tried on arm64.
- **G3 root cause:** why the leak detector misses goroutines blocked on unreachable mutexes, given `isSyncWait` covers `waitReasonSyncMutexLock`, was not traced.
- **Image digest:** the doc's `sha256:205c7636d74e…` (from `go/lab-setup.md`) differs from the local `golang:1.27.4` digest `sha256:6c84d962396d…`. The Go version is the same (go1.27.4); whether the tag was re-pushed or the Mac recorded a per-platform digest was not checked.
