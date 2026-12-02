# rs-sync fixes (round 3)

File: `knowledge/rust/best-practices/synchronization-patterns-deep-dive.md` (worktree `agent-knowledge-rust-bp`).

## Re-runs added this round

I copied the crate cache from the `rustlab-cargo` volume (the volume was mounted read-only). The full `synclab` project then built offline in 12 s in `rustlab-bp:1` with `--network none`. Its `Cargo.lock` resolved every crate version in the front-matter, plus tracing-subscriber 0.3.23.

What ran, and what matched:
- **Ran once, all matched §4 except timings:** `run_sync_det.sh`, `run_y17.sh`, and `y12` (with rayon) under the 4 limits. This covers y09 (parking_lot part), y16, y19 (tokio part), y20, y21, y22, y15 and the y12 rayon pool.
- **Timing passes:** one pass of y02, y07, y08, y10 and y18; two passes of y05.

New facts from those runs, used in the edits below:
- **y05, idle, unmodified program:** in one pass the `Arc`-cloned variant made 1,251 to 1,348 updates against 686 to 711 for the guard. RS6's earlier "updates equal when idle" came from my modified copy and does not hold.
  - Across 12 idle rounds the update ratio (`Arc` ÷ guard) was 0.88 to 2.75.
  - The `Arc`-cloned writer wait was lower in 9 of 12 rounds (medians 0.14 against 0.99 ms).
  - `ArcSwap` read 1.25 to 1.63 times faster than both `RwLock` variants in 6 of 6 rounds.
  - `ArcSwap` against `Arc`-cloned writer wait: lower in 3 of 6 rounds.
- **y07, idle:** parking_lot's `Mutex` was 1.6 to 1.9 times faster than std's for one-key lookups, in 3 of 3 rounds (new finding RS15).
- **y18, idle:** the actor was slower than tokio's `Mutex` in only 2 of 3 rounds (new finding RS16).
- **y17:** each worker's excess over its clean-up was 3, 9 and 2 ms. `wait()` again returned in the same millisecond as the last worker.
- **y01:** seventh run, ratio 1.06. Across all seven runs the bounded/unbounded time ratio is 0.98 to 1.20.

All re-runs are recorded in References as the local artifact `[^rerun]`, dated 2026-12-02, with no /tmp paths.

## Applied

| Finding | Where | What changed |
|---|---|---|
| RS1 | :172 | "the run took 1.95 s instead of 1.01 s because the producer waited" replaced. It now says the consumer sets the total time; 1.95 s against 1.01 s was one run under host load 12.7 to 15.7; seven re-runs gave 0.98 to 1.20× (times vary). |
| RS2 | :265 | "the token, the wake-ups and the tracker added 11, 5 and 9 ms" replaced by per-worker excess. Added: the excess is timer and scheduling delay, all workers were woken by the same `cancel()`, `wait()` returned in the same millisecond, and a re-run gave 3, 9 and 2 ms. |
| RS3 | :1457 | "`ArcSwap` when reads dominate and writer latency matters less" replaced. New text: it read 1.25 to 1.63× faster on a lightly loaded machine (noise under the lab's load), and no writer-wait difference beyond noise was measured. |
| RS4 | :141 | §3 parking_lot row: added "0.13.0 removed the automatic eventual fairness of 0.12.x", citing `[^pl-changelog]`. |
| RS4 | :1474 | §6 row now opens "True up to 0.12.x, which forced a fair unlock on average every 0.5 ms; 0.13.0 removed…". Cites `[^pl-mutex-012]` and `[^pl-changelog]`. |
| RS5 | :219, :220 | "spread jobs more evenly" moved from the 8-of-9 bullet to the noise bullet, with the extremes kept and "more even … in only 6 of 9 rounds". |
| RS6 (revised) | :219 | Kept "about twice the updates" and added the lab count (931 against 450, 9 of 9 rounds). Added: when lightly loaded, the writer wait was lower in 9 of 12 rounds but both were small (0.14 against 0.99 ms), and the update ratio varied from 0.88 to 2.75. |
| RS7 | :1461 | "`RwLock` only for long read sections" replaced by "when read sections are long enough to overlap (here: summing 1,024 values, not one lookup; measured with readers only)". |
| RS8 | :168, :222, details summary | §4.1 and §4.3 headings and the details summary no longer say "print no time" (y01, y11 and y15 print times). |
| RS9 | :20 | "seven of them run in nine rounds and `y11` in three". |
| RS10 | :64 | "— never spin" replaced by "; spin only briefly, before blocking". |
| RS11 | :174 | Added "(14,459 in a re-run: the count depends on scheduling)". |
| RS12 | :138, :1477 | Added the futex source `[^rwlock-futex]`: in 1.100.0, `is_read_lockable` refuses new readers while a writer waits. |
| RS12 | :1485 | Condvar row now also cites `[^condvar]`. |
| RS13 | :1482 | Added "rounded down … in a re-run `--cpus=2.9` gave 2". |
| RS14 (part) | :5 | tracing-subscriber 0.3.23 added to applies-to; evidence is the re-run `Cargo.lock`. |
| RS15 (new) | :1475 | "parking_lot is much faster than std": "noise" is now scoped to the lab's load. Added that the re-run was 1.6 to 1.9× faster in 3 of 3 rounds, so the gain depends on load. |
| RS16 (new) | :1484 | Actor row: "slowest variant" replaced by "slower than a std `Mutex` in every round, … slower than tokio's `Mutex` in 9 of 9 lab rounds but 2 of 3 re-run rounds". |
| References | :1493, :1506–1508 | Added `[^rerun]` (local artifact) and three Rank 1 entries placed before the Rank 3 entry: `[^pl-changelog]`, `[^pl-mutex-012]` and `[^rwlock-futex]`. All return HTTP 200. |
| Front-matter | :6 | `last-updated` set to 2026-12-02. |

## Not applied

- **RS14 (rest), pin `=x.y.z` or show a `Cargo.lock`:** scope addition. The text is not wrong.
- **§4.2 noise bullet "parking_lot's `Mutex` against std's":** left as is, because it states the 9-round result correctly. The load caveat sits in §6 (RS15).

## Cross-items for the catalogs' owner

Their files are not mine, so I did not edit them.

`threads-and-locks.md`:
- :55 repeats RS1.
- :41 repeats RS11 (22,811).
- :42 and :75 repeat RS6 (931 against 450; only the size of the gap depends on load).
- :46 and :95 repeat RS4 ("unfair by default" with no 0.12.x contrast).
- :46 has RB-C9 "no gain", which conflicts with RS15 (1.6 to 1.9× on a lightly loaded machine, 3 of 3 rounds).
- :48 needs the RS13 rounding.

`async-tasks-and-coordination.md`:
- :76 repeats RS2 ("so the mechanism itself took 11, 5 and 9 ms").
- :39 and :79 say "the same order in 9 of 9 rounds" for the actor. That is true for the lab, but the re-run put the actor ahead of tokio's `Mutex` in 1 of 3 rounds (RS16).

## Validator

`node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs` prints `FAIL (6)`. All six are KD-9 failures in other owners' catalogs (`dependencies-and-releases`, `io-files-and-processes`, `lints-formatting-and-ci`, `memory-and-allocation`, `tests-and-documentation`, `untrusted-input-and-secrets`), none in this file.

This file has two new warnings, both DD-4 ("updated 2026-12-02 after synthesis into threads-and-locks.md / async-tasks-and-coordination.md (2026-12-01); re-synthesize"). They correctly flag that the catalogs still carry the old numbers. They clear once the catalogs' owner applies the cross-items above and both `synthesized-into … on:` dates in this file are set to 2026-12-02. I can make that one-line change when told the catalogs are done. Otherwise, setting `last-updated` back to 2026-12-01 silences the warnings.

All `kbrev3-rs-sync-*` containers are removed. Nothing was committed and no git command that changes state was run.
