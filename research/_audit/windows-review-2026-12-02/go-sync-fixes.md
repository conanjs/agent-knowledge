# Fixes: go-sync (PR #51), 2026-12-02

Worktree: `D:\Company\ak-wt\pr51-go`. Files edited: the catalog `knowledge/go/best-practices/concurrency-and-synchronization.md` (C), the deep dive `knowledge/go/concurrency/synchronization-deep-dive.md` (D), and `knowledge/go/concurrency/index.md`. Nothing committed; no git command that changes state.

Evidence checked by the fixer before applying:
- Review outputs read: `out-bench.txt` (`SyncMapStore` lines), `out-bench2.txt`, `out-plain.txt`, `out-plain-cgo.txt`, `out-ticker.txt`, `out-http.txt`, `out-leak.txt`, `out-leakglobal.txt`, `out-race.txt`, and the programs `deadlock`, `leak` and `pool`.
- Fixer's own checks, all in `golang:1.27.4` (`golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`), `--network none`, containers `kbrevw-go-sync-fix*`, removed:
  - Source lines in `/usr/local/go/src`: `sync/waitgroup.go` bit layout and `0x8000_0000`; `proc.go` spin condition (line 7992) and `checkdead` (lines 6418–6519); `chan.go` `lock(&c.lock)` and the non-blocking fast path; the `sema.go` "distinct addresses" comment; `pool.go` `poolCleanup`; `hashtriemap.go` `entry.swap`; `iface.go` `convT64`; `cond.go` `Wait`; `lock_spinbit.go` spin.
  - `GOEXPERIMENT=nospinbitmutex go env GOEXPERIMENT` printed `go: unknown GOEXPERIMENT spinbitmutex`.
  - `go tool objdump -s main.send` printed `CALL runtime.chansend1(SB)`.
  - `bin/pool`: 100, 100, 0 and 0 of 100 trials after 0, 1, 2 and 3 collections.
  - The fixed `GB-C7` shard block passed `go vet`, ran, and gave `unsafe.Sizeof(shard{}) = 128`.
- New URLs returned HTTP 200: `hashtriemap.go` and `iface.go` at go1.27.4, and `go.dev/doc/go1.27`, whose goroutineleak text names "channels, sync.Mutex, sync.Cond".

## Applied

### E1: catalog overstated the gap between designs as 40×
- **C:51, `GB-C1` row Evidence:** "up to 40×" → "up to about 330× on the same problem (0.16 against 52.8 ns per configuration read, `GB-C5`)".
- **C:72, Why:** "up to 40×" → "up to about 330×".
- **C:73, Evidence:** now says about 40× for tiny tasks (`GB-C11`) and about 330× for configuration reads (`GB-C5`).

### E2: `WaitGroup` bit layout was inverted
- **D:117:** the counter is in the high 32 bits, the synctest flag is bit 31 and the waiters are in bits 0 to 30. The ✅[^wg-src] mark stays.

### E3: spin condition reversed
- **D:69, diagram:** "with idle Ps" → "with at least one other P running".
- **D:100, §3.1 step 2:** now reads "idle Ps plus spinning threads (Ms) plus one, that is, when at least one other P is running".

### E4: TL;DR and diagram gave channels a lock-free fast path
- **D:17, TL;DR:** the one-atomic fast path is now limited to `sync` types. A channel operation is described as always a runtime call that takes the channel's own lock, which spins briefly. Added ✅[^spinbit-src].
- **D:63–66, diagram:** split into a `sync types` line (Cond.Wait has no fast path) and a `channels` line (runtime call `chansend1`/`chanrecv1`, channel lock).
- **D:81, new bullet:** carries the sources for the new diagram lines:
  - objdump `CALL runtime.chansend1(SB)` ✅[^rerun];
  - a blocking `chansend` takes the lock first, and only a non-blocking `select` on a full channel skips it ✅[^chan-src];
  - the runtime lock spins ✅[^spinbit-src];
  - `Cond.Wait` always suspends ✅[^sync-pkg].
- The References "Backs" text of `chan-src`, `spinbit-src` and `sync-pkg` was extended to match.

### E5: `sync.Pool` item lifetime
- **D:145:** "survives about two collections" → "survives one collection, in the victim cache, and is dropped by the second ✅[^pool-src] ✅[^rerun]".

### E6: `sync.Map` allocation cause
- **D:139:**
  - Every `Store` to an existing key allocates a new trie entry ✅[^hashtrie-src]: 48 B on linux/amd64 even when already boxed ✅[^rerun].
  - An `int` value outside 0 to 255 is boxed in 8 more bytes ✅[^iface-src] ✅[^rerun].
  - The 31 B and 1 allocation stay ✅[^lab].
- **New References (Rank 1, D:425–426):** `internal/sync/hashtriemap.go` [^hashtrie-src] and `runtime/iface.go` [^iface-src] at go1.27.4.
- **C:163, `GB-C7` Why:** "storing an `int` allocates ✅[^lab]" → "a `Store` allocates even for an existing key: it builds a new trie entry, and an `int` value above 255 is also boxed ✅[^rerun]".

### E7: spin-lock invariant
- **D:369, §5.3:** "highest throughput and the worst tail" → "highest throughput and the lowest p99 of the two unfair locks, but the worst single wait: 6.1 to 7.0 ms against 4.1 to 4.5 ms for `sync.Mutex` ✅[^lab]".
- "A blocked goroutine costs no CPU; a spinning one does" stated a measurement that this list of invariants "held in every run" does not have. It is kept as a mechanism statement pointing to §1.1, plus "the lab did not measure that CPU cost".

### G1: orders that depend on the CPU, scoped to the M2 lab
- **C:22, Scope:** adds that even the order of designs can change with the CPU, since an x86-64 re-run reversed two orders (`GB-C6`, `GB-C7`) ✅[^rerun].
- **C:56, `GB-C6` row:**
  - Practice: "Measure `Mutex` against `RWMutex` with `-cpu 1,N` on the target hardware; `RWMutex` wins for long read sections on several CPUs".
  - Applies: `hot path` (N1).
  - Evidence: prefixed "Apple M2", plus "on an x86-64 re-run (shared machine) `RWMutex` was instead about 2.6× faster for 1-integer reads on 8 CPUs ✅[^rerun]".
- **C:57, `GB-C7` row:** Evidence prefixed "Apple M2", plus "on an x86-64 re-run (shared machine) the shards were again fastest at 50% reads, but `sync.Map` beat the single `Mutex` ✅[^rerun]".
- **C:137–140, `GB-C6` Lookup note:**
  - Heading: "`RWMutex` only for long reads on several CPUs" → "Measure `Mutex` against `RWMutex` on the target CPU", so that it does not contradict the new Practice.
  - Why: "readers contend as much as with a `Mutex`" → "still contend on that one word, and whether that costs more than a `Mutex` depended on the CPU".
  - Evidence: "on the Apple M2 lab" prefix, plus the x86-64 direction (2.6× to 2.7× for 1 and 16 integers, shared machine) ✅[^rerun].
  - Exceptions: long scans favoured `RWMutex` on both CPUs; measure short sections on the target hardware.
- **C:164, `GB-C7` Evidence:** "on the Apple M2 lab" prefix, plus the x86-64 direction ✅[^rerun].
- **D:154, §4 intro:** "the order of the designs is the result" → "even the order of two designs can change with the CPU …" ✅[^rerun].
- **D:199, §4.2:** "on the Apple M2 lab `sync.Map` was the slowest design", plus the x86-64 direction ✅[^rerun].
- **D:201, §4.2:** "On the Apple M2 lab," prefix.
- **D:214, §4.3:** the crossover is now scoped to the M2, plus the x86-64 direction and "measure it on the hardware that runs the code" ✅[^rerun].
- **D:379 and D:381, §6.1 rows:** M2 condition plus the x86-64 direction; Conditions cell "it depends on the CPU".
- **Front matter (C:6, D:5):** `applies-to` gains "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H (6 cores), shared host; directions only".
- **Numbers:** no M2 number was changed. The x86-64 values are given as directions or ratios only, and say that the machine was shared.

### G2: what hides a deadlock
- **D:241, §4.6 heading:** "detected only when nothing else runs" → "detected only with no timer, network wait or cgo". The cgo variant hangs with nothing else running, so the old heading was wrong.
- **D:247, §4.6 table:** the first row is now scoped to "a binary not linked with cgo (re-run: `CGO_ENABLED=0`)".
- **D:250, new row:** "The first variant, linked with cgo …: No error; hung until `timeout` sent `SIGQUIT` (exit status 124)" ✅[^rerun].
- **D:253:** "only when every goroutine is blocked; any live goroutine — a ticker, a server, a signal handler — hides it" → "only when no thread is running and no timer is pending ✅[^proc-src]: a ticker (a pending timer), a listener (a thread waiting in the network poller) or a binary linked with cgo hides it, even when every goroutine is blocked … ✅[^rerun]". The `proc-src` Backs text adds §4.6 (`checkdead`).
- **D:370, §5.3:** the deadlock error needs every goroutine blocked, no pending timer, no network wait and a binary without cgo ✅[^lab] ✅[^rerun].
- **D:385, §6.1 row:** adds "and so does linking with cgo ✅[^rerun]".
- **C:59, `GB-C9` row:** "only when nothing else ran" → "only with no pending timer, network wait or cgo; with a ticker or HTTP listener alive, or in a binary linked with cgo, it hung silently ✅[^lab] ✅[^rerun]".
- **C:186, Why:** the error needs every goroutine blocked, no pending timer, no network wait and no cgo. "A service always has a live goroutine" → "a service normally has at least one of these".
- **C:187, Evidence:** adds the linux/amd64 cgo result ✅[^rerun].

### G3 and N5: `goroutineleak` and goroutine dumps for mutex deadlocks
- **C:189, `GB-C9` Check it:**
  - The dump shows two goroutines in `[sync.Mutex.Lock]`, "each stack stopped at its second `Lock`". Which lock each one holds "follows from the code" (N5).
  - `goroutineleak` "is documented to cover mutexes ✅[^go127], but in a Go 1.27.4 re-run it reported a leaked channel receiver and not this deadlock (`total 0`) ✅[^rerun]".
- **D:398, §6.2 Fix cell:** the profile is documented to cover channels, `sync.Mutex` and `sync.Cond` ✅[^go127], but the re-run reported `total 0` for unreachable mutexes ✅[^rerun], "so use a goroutine dump for those".

### G4: lab programs not published
- **D:413, `[^lab]`:** "programs, raw benchmark files and outputs are kept with the lab notes" → "are not published, and §4 shows one-line excerpts of the programs".
- **D:154, §4 intro:** adds "The lab programs and raw outputs are not published; each example below gives the core lines of its program and the measured results."
- **C:294, `[^lab]`:** "the programs and raw outputs are not published, and … §4 describes them with one-line excerpts".

### N1: wrong Applies tag
- **C:56:** `check version` → `hot path`, because nothing in `GB-C6` depends on the Go version.

### N2: "never" contradicted its own exception
- **C:169, heading:** "Never hold a lock …" → "Do not hold a lock across a slow or foreign call".
- **C:284, Takeaway:** "Do not hold a lock across I/O, a channel operation or a callback unless the call must be atomic with the state change; then document it. [rule-candidate]"

### N3: the copy is shallow
- **C:133, `GB-C5` Exceptions:** appended "The copy is shallow: clone maps, slices and pointed-to values before `f` changes them; with a `Config` holding a map that `f` wrote to while a reader looped, `go test -race` reported `WARNING: DATA RACE` ✅[^rerun]".

### N4: the shard code did not run
- **C:154–160:** added `var seed = maphash.MakeSeed()` and `NewSharded()`, which creates the 64 maps. The block now vets and runs, and the shard size is 128 B.

### N6: semaphore tree
- **D:79:** "one `sudog` per waited-on address in a balanced tree, the other waiters on that address in a list behind it, spread over 251 roots ✅[^sema-src]".

### N7: wrong arithmetic
- **D:183:** "4.7 to 9.8 times" → "4.6 to 9.9 times".

### N8: CAS loop against the mutex
- **D:380:** "a CAS retry loop was not" → "a CAS retry loop was cheaper than the mutex on 2 and 4 CPUs but dearer on 1 and 8".

### N9: `GOEXPERIMENT=nospinbitmutex` is gone
- **D:397:** "(which Go 1.24 let you disable with `GOEXPERIMENT=nospinbitmutex`) ✅[^go124]; Go 1.27.4 rejects that setting with `go: unknown GOEXPERIMENT spinbitmutex` ✅[^rerun]".

### N10: index list had 11 items for "twelve"
- **`index.md:21`:** added "a read-write crossover".

### Re-run record, front matter and counts
- **New `[^rerun]` local-artifact entries, C:295 and D:414:**
  - Machine: Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared with other jobs (load average 4.7 to 7.3).
  - Image: `golang:1.27.4` with digest `sha256:6c84d962…bd5` in full, Go 1.27.4, `--network none`. Date: 2026-12-02.
  - The programs were rewritten from the doc's descriptions. Timings are directions only.
  - Each result is listed: benchmarks, `Store` allocations, pool (D only), deadlock variants, `goroutineleak`, objdump (D only), `GOEXPERIMENT` (D only), and the shallow-copy race (C only).
  - No temporary or machine path is cited.
- **Front matter:**
  - C: `last-verified` and `last-updated` → 2026-12-02.
  - D: `last-updated` and `last-verified` → 2026-12-02. Its `synthesized-into` `on:` → 2026-12-02, because the catalog was re-synthesized in the same pass (this avoids a DD-4 warning).
  - `index.md`: `last-updated` → 2026-12-02.
  - No new keys.
- **Verification status, C:291:** 68 → 81 ✅ (counted in the body), 0 ⚠️, last verified 2026-12-02. The deep dive has no Verification status section (deep-dive schema).

## Not applied
- **G4, committing the programs and raw outputs under `research/go/synchronization-lab/`.** This brief does not allow editing `research/`, and the original programs and outputs are not available. The fallback wording ("not published") was applied instead.
- **D:113 (§3.2), "read locks stop scaling when the critical section is very short":** not changed. On both CPUs, `RWMutex` with a 1-integer section got slower from 1 to 8 CPUs, so the scaling claim holds. Only the comparison with `Mutex` depends on the CPU, and that is now scoped.
- **Cross-items:** none listed for these files. The review's own cross-item (`go/runtime/profiling-and-diagnostics.md:71` and its Troubleshooting row at line 168) is in a file this group does not own. It was not edited.
- **Removed units (KB-13):**
  - "a signal handler" in the D:253 list. Its framing ("any live goroutine hides it") is wrong per `checkdead`, and the signal-handler case was not re-run, so it is unverifiable.
  - The old `GB-C6` heading and Practice wording. They are wrong on x86-64 (G1) and were replaced, not dropped.
  - Everything else was replaced in place.

## Validator
`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` (from the worktree root): `PASS (6 warning(s))`. None of the 6 warnings are in this group's files: KD-6 graph-engineering-study-guide, four DD-4 in documentation/ and software-design/, and KD-9 in `go/best-practices/services-and-operations.md`, another group's file being edited at the same time.
