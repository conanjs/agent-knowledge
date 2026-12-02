# Review: rs-sync — `knowledge/rust/best-practices/synchronization-patterns-deep-dive.md`

Worktree: `<workspace>/agent-knowledge-rust-bp` (branch `kb/rust-best-practices`), read-only.
Re-run copy: `/tmp/kb-review/work-rs-sync/` (`orig/` = code and outputs extracted from the doc, `lab/` = std-only project that was re-run, `out_*.txt` = re-run outputs).
Image: `rustlab-bp:1` (rustc 1.100.0), `--network none`, same host as the doc's lab (OrbStack, kernel 7.2.12, 8 CPUs, 8 GiB).

## Findings (most severe first)

**RS1** · `synchronization-patterns-deep-dive.md:172` (repeated in `threads-and-locks.md:55`) · error
- **Claim:** "`sync_channel(64)`: at most 66, +292 KiB, and the run took 1.95 s instead of 1.01 s because the producer waited".
- **What is true:** that figure is one run, made under host load 12.7–15.7. Re-run, the bounded channel cost 0.98–1.20× the unbounded time, not about 2×. The consumer's 2 µs per message (≥ 0.4 s in total) bounds both modes. The doc's own 9-round rule was never applied to y01. The queue depth and memory figures do reproduce.
- **Evidence:** `y01_queue_growth` as written, 6 runs per mode (`out_det.txt`, `out_y01_repeat.txt`):

  | Run | Unbounded (ms) | Bounded (ms) |
  |---|---|---|
  | 1 | 529.9 | 614.2 |
  | 2 | 786.8 | 769.7 |
  | 3 | 566.7 | 673.5 |
  | 4 | 529.2 | 611.1 |
  | 5 | 524.2 | 605.7 |
  | 6 | 510.2 | 612.0 |

  Max queued was 192,118–195,243 unbounded and 66 bounded every time. Resident memory grew by 198,288–201,504 KiB unbounded and 292 KiB bounded.
- **Suggested fix:** "`sync_channel(64)`: at most 66, +292 KiB; total time is set by the consumer in both modes (1.01 s against 1.95 s in the loaded first run, 0.98 to 1.20 times the unbounded time in six re-runs on an idle machine)". Apply the same change to `threads-and-locks.md:55`.
- **Confidence:** high.

**RS2** · `:265` (§4.4 step 5) · error
- **Claim:** "the token, the wake-ups and the tracker added 11, 5 and 9 ms beyond each worker's clean-up (61 − 50, 105 − 100 and 159 − 150 ms)".
- **What is true:**
  - 11, 5 and 9 ms are the extra time of worker 0, worker 1 and worker 2. They are not the shares of three mechanisms.
  - All three workers were woken by the same `cancel()`, so a per-worker difference cannot come from "the token".
  - `tracker.wait()` returned in the same millisecond as worker 2 stopped. The tracker therefore added under 1 ms.
- **Evidence:** the doc's own output, lines 1057–1061: "1003 ms SIGINT received", workers stopped at 1064, 1108 and 1162 ms, and "1162 ms all 3 tasks finished".
- **Suggested fix:** "Most of that is the program's own simulated clean-up: each worker stopped 11, 5 and 9 ms later than its clean-up alone explains (61 − 50, 105 − 100 and 159 − 150 ms; timer and scheduling delay in one run under host load), and `wait()` returned in the same millisecond as the last worker."
- **Confidence:** high.

**RS3** · `:1457` (§5) · gap
- **Claim:** "`ArcSwap` when reads dominate and writer latency matters less".
- **What is true:** neither half of the condition is backed by the lab or by the source.
  - Reads: `ArcSwap` against the `Arc`-cloned `RwLock` is noise (7 of 9 rounds).
  - Writer latency: no penalty was measured. The `Arc`-cloned slowest writer wait was lower than `ArcSwap`'s in only 5 of 9 rounds, a coin flip.
  - The arc-swap 1.9.5 docs say nothing about stores being slower. They only claim better performance than `RwLock`.
- **Evidence:** `paired_wins.py` output line 1442 ("reads arcswap better than reads arc: 7 of 9"). Pairing the saved waits:
  - `Arc` cloned: [3.0, 26.8, 1.5, 2.3, 1.0, 21.3, 0.9, 26.8, 3.5] ms.
  - `ArcSwap`: [126.3, 2.4, 18.4, 19.9, 8.9, 2.6, 19.8, 0.2, 0.4] ms.
  - Result: `Arc` lower in 5 of 9.
  - https://docs.rs/arc-swap/1.9.5/arc_swap/ calls it "optimized for read-mostly scenarios" and says nothing about write cost.
- **Suggested fix:** "`ArcSwap` when profiling shows contention on the lock or the reference count (its documented purpose); in this lab its read rate and writer wait did not differ from `RwLock<Arc<T>>` beyond noise".
- **Confidence:** high.

**RS4** · `:1474` (§6), with `:141` · gap
- **Claim:** belief "parking_lot locks are fair, or eventually fair" is contradicted: "parking_lot 0.13 unlocks unfairly by default; fairness needs `unlock_fair`".
- **What is true:** correct for 0.13.0, but the "belief" was documented behaviour up to 0.12.x. 0.12.3 says "This mutex uses eventual fairness… forcing a fair unlock on average every 0.5ms". The 0.13.0 CHANGELOG says "Removed automatic eventual fairness". Readers still on 0.12 (very common) would draw the wrong conclusion.
- **Evidence:**
  - https://docs.rs/parking_lot/0.12.3/parking_lot/type.Mutex.html (eventual fairness, 0.5 ms, critical sections longer than 1 ms always unlock fairly).
  - https://docs.rs/crate/parking_lot/0.13.0/source/CHANGELOG.md: "Removed automatic eventual fairness. Fair unlocking remains available through the explicit fair-unlock APIs."
- **Suggested fix:** "parking_lot 0.13.0 removed automatic eventual fairness (0.12.x forced a fair unlock on average every 0.5 ms); from 0.13 it unlocks unfairly unless `unlock_fair` is called". The same wording also applies to `threads-and-locks.md:46` and `:95`.
- **Confidence:** high.

**RS5** · `:219` · gap
- **Claim:** crossbeam "spread jobs more evenly (each worker took 43,089 to 289,598…; the shared receiver 12,815 to 381,410)", listed under "Real in 8 of 9".
- **What is true:** the claim compares only the extreme values across all rounds. Round by round, crossbeam's per-worker job counts were more even (lower coefficient of variation) in only 6 of 9 rounds. By the doc's own rule that is noise.
- **Evidence:** saved outputs; script `tools/extra.py`.
  - Coefficient of variation (standard deviation ÷ mean) per round, shared receiver: [0.71, 0.31, 0.80, 0.28, 0.32, 0.51, 0.46, 0.40, 0.27].
  - Crossbeam: [0.39, 0.55, 0.20, 0.26, 0.38, 0.31, 0.38, 0.33, 0.33].
  - Crossbeam lower in 6 of 9.
- **Suggested fix:** drop "and spread jobs more evenly (…)" from the 8-of-9 bullet. Add to the noise bullet: "how evenly the jobs were spread (crossbeam more even in 6 of 9 rounds)".
- **Confidence:** high.

**RS6** · `:219` and `:213–214` (also `threads-and-locks.md:42`, `:75`) · gap
- **Claim:** cloning the `Arc` out "gave a lower slowest writer wait than holding the read guard (medians 3.0 against 21.0 ms) and about twice the updates".
- **What is true:** both magnitudes depend on CPU oversubscription. The direction of the wait holds; the size does not.
  - Idle machine: updates were equal and both waits were under 2 ms.
  - Under a 2-CPU quota: the update ratio returned, but the waits were equal (CFS throttling dominates).
- **Evidence:** `s05_config_reload_std` = y05 without `ArcSwap`, plus a control that builds the table before locking.

  | Setting | Variant | Updates per round | Slowest writer wait (ms) |
  |---|---|---|---|
  | Idle | Guard held | 642 / 675 / 694 | 0.18 / 0.94 / 1.51 |
  | Idle | `Arc` cloned | 677 / 677 / 682 | 0.15 / 0.06 / 0.32 |
  | `--cpus=2` | Guard held | 286 / 344 / 287 | 73.3 / 70.9 / 74.0 |
  | `--cpus=2` | `Arc` cloned | 438 / 593 / 612 | 70.5 / 66.2 / 65.9 |

  Outputs: `out_time.txt`, `out_y05_cpus2.txt`.
- **Suggested fix:** "cloning the `Arc` out of the lock gave a lower slowest writer wait than holding the read guard (medians 3.0 against 21.0 ms) and about twice the updates under the lab's load; on an idle machine both waits stayed under 2 ms and the update counts were equal, so the gain appears when threads outnumber free CPUs".
- **Confidence:** medium (3 rounds per setting).

**RS7** · `:1461` (§5) · gap
- **Claim:** "Default lock: std `Mutex` | `RwLock` only for long read sections".
- **What is true:** the rule rests on y07, a read-only workload with no writers, 8 threads, one machine. Mixed read and write workloads were never measured, so "only" is broader than the evidence. The direction is confirmed: in an idle re-run, std `RwLock` was slower than `Mutex` for one-key lookups in 3 of 3 rounds (660–744 ms against 282–505 ms) and faster for long sums in 3 of 3 (9.7–26.9 ms against 36.0–89.9 ms).
- **Suggested fix:** "`RwLock` when read sections are long enough to overlap (in this read-only benchmark, summing 1,024 values, not one lookup)".
- **Confidence:** medium.

**RS8** · `:168` (heading of §4.1) · nit
- **Claim:** "Threads: results that print no time".
- **What is true:** y01 prints total time and y11 prints CPU time and wake-up delays. Their times are single runs, outside the 9-round rule (see RS1).
- **Suggested fix:** "Threads: results that are counts, sizes or single runs".
- **Confidence:** high.

**RS9** · `:20` (Summary) · nit
- **Claim:** "eight timing programs … run in nine rounds each".
- **What is true:** y11 ran 3 times, once per pass. `aggregate.py` prints `n=3` for it, and §2 line 76 says so.
- **Suggested fix:** "eight timing programs (nine workloads, counting the two of `y07`), seven of them run in nine rounds and `y11` in three".
- **Confidence:** high.

**RS10** · `:64` (§2 decision map) · nit
- **Claim:** "waits longer than a moment? block … — never spin".
- **What is true:** this contradicts §5 `:1464`, "Bounded spinning before blocking, inside a lock implementation", and the `spin_loop` docs, which recommend bounded spinning followed by a blocking syscall.
- **Suggested fix:** "waits longer than a moment? block (channel, Condvar, park); spin only briefly, before blocking".
- **Confidence:** high.

**RS11** · `:174` · nit
- **Claim:** "producers waited 22,811 times".
- **What is true:** the count depends on scheduling. The re-run gave 14,459; the other y04 results reproduced (100,000 received, sum ok, max length 4).
- **Suggested fix:** "producers waited thousands of times (22,811 in this run, 14,459 in a re-run)".
- **Confidence:** high.

**RS12** · `:1485` and `:1477` (§6) · nit
- **Claim:**
  - Condvar row: "A `Condvar` remembers a notification | It does not", cited to the lab and tokio's `Notify` only.
  - RwLock row: "on Linux std (measured, not promised)".
- **What is true:**
  - Condvar: std's own docs say it: "Calls to `notify_one` are not buffered in any way."
  - RwLock: the 1.100.0 futex source makes writers win by design. `is_read_lockable` returns false while writers wait. The docs still promise nothing.
- **Evidence:**
  - https://doc.rust-lang.org/std/sync/struct.Condvar.html
  - https://raw.githubusercontent.com/rust-lang/rust/1.100.0/library/std/src/sys/sync/rwlock/futex.rs: `state & MASK < MAX_READERS && !has_readers_waiting(state) && !has_writers_waiting(state)`.
- **Suggested fix:**
  - Condvar row: add ✅[^condvar].
  - RwLock row: "on Linux std (measured, and the futex implementation in 1.100.0 refuses new readers while a writer waits; the docs promise no policy)".
- **Confidence:** high.

**RS13** · `:1482` (§6) · nit
- **Claim:** "It followed the container's quota: `--cpus=1.5` gave 1".
- **What is true:** a fractional quota is rounded down. The docs do not document this.
- **Evidence:** `s12_parallelism_std`: `--cpus=2.9` gave 2 (`cpu.max = 290000 100000`) and `--cpus=0.5` gave 1 (`out_y12.txt`).
- **Suggested fix:** "It followed the container's quota, rounded down: `--cpus=1.5` gave 1, `--cpus=2.9` gave 2".
- **Confidence:** high.

**RS14** · `:5` and `:78–97` · nit
- **Claim:** applies-to lists crate versions; `Cargo.toml` uses ranges (`"1"`, `"0.13"`, …).
- **What is true:** no `Cargo.lock` is shown, so a rebuild resolves other versions. `tracing-subscriber`, used by y22, is missing from applies-to.
- **Suggested fix:** add `tracing-subscriber 0.3.x` (the resolved version) to applies-to, and pin with `=x.y.z` in the shown `Cargo.toml` or say a `Cargo.lock` is needed.
- **Confidence:** medium.

## Checked and correct

About 95 claims were checked.

### Lab re-runs

All in `rustlab-bp:1`, `--network none`, containers `kbrev3-rs-sync-*`, all removed afterwards.

- **Unchanged std-only programs** (`y01`, `y03`, `y04`, `y11`, `y13`, `static_init_ok`, `static_init_bad`) all compiled.
  - y03: matches. Same leaders (3, 2, 1) and 0 violations.
  - y04: matches, except the wait count (RS11).
  - y13: matches. `WouldBlock`, no progress after 2 s, snapshot finished.
  - Static init: matches. Identical E0015 text and `LazyLock` suggestion; `static_init_ok` printed the same line.
  - y11: matches in direction. CPU was 990–1020 ms spinning and 0 ms blocking; wake-up was 0.6–1.7 µs spinning and 30–64 µs blocking.
  - y01: queue depth and memory match; time does not (RS1).
- **y09, std part:** matches. Sizes 8 / 16 / 12 / 4; `Mutex::new` worked in a `static`; poisoned `Err` with `[1, 2, 3, 4]` through `into_inner`. Extra probe: a panicking `RwLock` reader does not poison, a panicking writer does, matching the std docs.
- **y19, std part:** matches. `try_read` while W waited = false; A 0 ms, W 300 ms, B 409 ms.
- **y12, std part:** matches. 8, 2, 2 and 1 for no limit, `--cpus=2`, `--cpuset-cpus=0,1` and `--cpus=1.5`.
- **Timing programs, std parts, one pass of 3 rounds:** every direction the doc calls "real" held in 3 of 3 rounds.
  - y06, with `#[repr(align(128))]` in place of `CachePadded`: local 7.7–10.8 ms, shared atomic 488–600 ms, `Mutex` 1,192–1,416 ms, adjacent 291–394 ms, padded 22–32 ms.
  - y07: long sections, `RwLock` faster.
  - y08: 64 shards faster than one lock.
  - y10: `thread::scope` faster than sequential, about 2.6–2.9×.
  - y02: shared receiver 62–89 ms, within the doc's range.
- **`std::sync::mpmc` on stable 1.100.0:** `error[E0658]: use of unstable library feature mpmc_channel` (issue #126840). Confirms nightly-only.
- **Saved outputs:** `aggregate.py` and `paired_wins.py`, run on the timing block split back into `out_sync_time.txt` and `out_sync_repeat.txt`, reproduce both printed result blocks byte for byte. So every minimum, median and maximum in §4.2, §4.3 (y18) and the y05 table, and every win count, matches the saved output.

### Other arithmetic checked

- 20/512 ≈ 4% for the sign test.
- 338.3 / 10.4 = 32×.
- 220.5 / 54.5 ≈ 4× and 220.5 / 96.8 ≈ 2.3×.
- 2,000 / 450 and 2,000 / 931 give 4.4 and 2.1 ms per update.
- Load ranges are 2.56–7.49 in the VM and 12.7–15.7 on the host.
- "Up to two above the bound" = 66.

### Sources checked against the cited pages

All 33 URLs return HTTP 200. The following claims match the text of the cited page:

- **Rust 1.67:** `mpsc` based on crossbeam-channel.
- **`std::sync::mpmc`:** nightly-only experimental API.
- **`Barrier`:** a single arbitrary leader.
- **`Condvar`:** `wait_while` re-checks the condition; `new` is const since 1.63.
- **`RwLock`:** priority policy depends on the OS; `new` is const since 1.63.
- **`Mutex::new`:** const since 1.63; a second `lock()` on the same thread "will not return".
- **`LazyLock`:** stable since 1.80.
- **`available_parallelism`:** "simplified approximation"; affinity masks and cgroup quotas.
- **`spin_loop`:** bounded spinning, then a blocking syscall.
- **crossbeam-channel 0.5.17:** MPMC; bounded, unbounded and zero-capacity channels; `select!`.
- **`CachePadded` 0.8.23:** 128 bytes on x86-64 and aarch64.
- **parking_lot 0.13.0:** no poisoning, 1 byte of lock state, unfair by default.
- **arc-swap 1.9.5:** quotes about `RwLock<Arc<T>>` contention and updates blocked by readers.
- **dashmap 6.2.1:** "May deadlock if called when holding any sort of reference into the map".
- **rayon 1.12.0:** fixed pool, work stealing, `RAYON_NUM_THREADS` or the logical CPU count.
- **Tokio 1.54.1:**
  - `Semaphore`: fair, in request order; `acquire_owned` to cross tasks.
  - `Notify`: at most one stored permit; `notify_waiters` stores none.
  - `RwLock`: fair, write-preferring, FIFO.
  - `Mutex`: FIFO; std `Mutex` "ok and often preferred".
  - `unbounded_channel`: memory is the bound; the process aborts.
  - `ctrl_c`: the handler replaces the default for the whole process.
  - `MissedTickBehavior`: default `Burst`; `Delay` and `Skip` semantics.
  - `block_in_place`: panics on `current_thread`; the panic text "can call blocking only when running on the multi-threaded runtime" is in `src/runtime/scheduler/multi_thread/worker.rs`.
- **tokio-util 0.7.20:**
  - `CancellationToken`: cancel wakes all waiters and children; a child does not cancel its parent.
  - `TaskTracker`: `wait` needs closed and empty; finished tasks are removed at once, unlike `JoinSet`.
- **tracing 0.1.44:** a `Span::enter` guard across `.await` gives incorrect traces; `.instrument` enters on each poll.
- **Tokio tutorial:** manager task with `oneshot` replies; bounded queues.
- **Tokio shutdown topic:** the three parts.
- **Mara Bos, chapter 9:** spinning avoids a syscall and pays off only for very short waits.
- **y20 tick timelines:** consistent with the `MissedTickBehavior` semantics.

### Scope notes

- Of the brief's focus list, this doc makes no claims about atomics orderings or fences (it only uses `Relaxed` counters and a correct `Release` store / `Acquire` load flag in y11), `OnceLock` or `thread::scope` stabilisation versions, `Send`/`Sync` rules (deferred to `rust/concurrency/threads-channels-and-locks.md`), or `watch`/`broadcast` lagging.
- No company names, internal hosts or chat leftovers (KB-2, KB-7).
- All five related-doc paths exist.
- Contradictions with other docs: `threads-and-locks.md` repeats RS1 (`:55`), RS4 (`:46`, `:95`) and RS6 (`:42`, `:75`). Nothing else conflicts with `rust/concurrency/threads-channels-and-locks.md` or `async-tasks-and-coordination.md`.

## Not checked

- **Programs that need crates absent from the image.** `rustlab-bp:1`, `rustlab:1` and `rust:1.100.0-slim` have no cargo registry cache, there is no `~/.cargo` on the host, and no docker volume holds one. These were verified only from the saved outputs and the docs:
  - y15–y18 and y20–y22: tokio, tokio-util, futures, tracing and tracing-subscriber.
  - y02 crossbeam variant, y05 `ArcSwap`, y06 `CachePadded` (replaced by `repr(align(128))`), y07 parking_lot, y08 `DashMap`, y09 parking_lot, y10 and y12 rayon.
- **Whether rayon's default pool follows `available_parallelism`**: not re-run, needs the rayon download.
- **Platforms other than Linux aarch64:** std `RwLock` behaviour and all timings elsewhere (macOS, Windows, x86-64) not measured.
