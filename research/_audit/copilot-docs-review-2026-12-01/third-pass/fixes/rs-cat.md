# rs-cat fixes, round 3 (worktree agent-knowledge-rust-bp, branch kb/rust-best-practices)

I edited only the files I own, made no commits and ran no git commands that change state. The catalogs now match the final deep dives (rs-lab-fixes3.md and rs-sync-fixes3.md).

## Applied

**F1 (`deny(warnings)` and downstream users): `lints-formatting-and-ci.md`**
- Changed lines:
  - :17: the TL;DR opening and the TL;DR's last sentence.
  - :40: the `RB-L6` evidence cell.
  - :79: the `RB-L6` Why note.
  - :97: the Takeaway.
- What it says now: `#![deny(warnings)]` breaks the crate's own builds: its CI, its contributors, and path or workspace dependents. It does not break dependents that use the crate from crates.io or git, because Cargo compiles those with `--cap-lints allow`.
- New references:
  - Rank 1 `[^cap-lints]`: the rustc book, "Capping lints".
  - Local `[^rerun]`: a git dependent built with `--cap-lints allow`; a path dependent and the crate's own build failed.

**F5 (`build.warnings` covers Clippy and rustdoc): `lints-formatting-and-ci.md`**
- Changed lines:
  - :40: the `RB-L6` practice cell.
  - The CI code block: one added line, `CARGO_BUILD_WARNINGS=deny cargo clippy`; the old line is kept for Cargo older than 1.97.
  - :43: the `RB-L9` row.
  - The `RB-L9` note.
- Evidence (re-run): `CARGO_BUILD_WARNINGS=deny` made `cargo clippy` and `cargo doc` exit 101.
- Synced with RSL-7: the `RB-L6` evidence now says that the warning `build.warnings` denied in the lab was Cargo's `missing_lints_inheritance`, and that `RUSTFLAGS="-D warnings"` did not make it an error.

**F2: `memory-and-allocation.md:63`**
- `let kept` became `let mut kept`, so the snippet compiles.

**RSL-13 (sort buffer): `memory-and-allocation.md:85`**
- Added the 20-element insertion-sort path and the 48-element floor (`SMALL_SORT_GENERAL_SCRATCH_LEN` = 32 + 16).
- New Rank 1 reference `[^smallsort-src]`.

**Sync with RSL-3: `memory-and-allocation.md`, `RB-M9`**
- `inefficient_to_string` follows `rust-version` and warns below 1.82.
- The `[^clippy-lints]` "Backs:" line now cites "before Rust 1.82.0", which I checked with `cargo clippy --explain`.

**F3 and RSL-5 (overflow-check cost): `untrusted-input-and-secrets.md:42` and `:88`**
- Now cites the deep dive's figures: 1.3× to 3.3× under load, and 3.9× to 4.9× in the quieter re-run (16.0–19.0 ms against 3.7–4.1 ms).
- My own re-run is added as `[^rerun]` (3.6× to 4.7×).
- Also added: the times vary with load, and no other code was timed.

**RSL-6 (the 256 MiB kill is not caused by overcommit): `untrusted-input-and-secrets.md`**
- Changed lines:
  - applies-to: now "for the 1 TiB allocation results".
  - :22, Scope.
  - :36, the `RB-S2` row.
  - :55, the `RB-S1`/`RB-S2` note.
- What it says now: only the 1 TiB results depend on mode 1. The container limit acts on memory in use, so `try_reserve` cannot see it in any overcommit mode.
- New Rank 1 references: `[^overcommit]` and `[^cgroup-v2]` (docs.kernel.org).

**F9 (serde_json): `untrusted-input-and-secrets.md:61`**
- Removed "for trusted input". Added the `unbounded_depth` feature and `serde_stacker`.

**F7 (one temporary name per writer): `io-files-and-processes.md`, `RB-I7`**
- The catalog row and the code (`format!(".config.toml.{}.tmp", std::process::id())`) now use one temporary name per writer.
- Added an Exceptions sentence.
- Evidence (new re-run): two writer threads sharing one fixed temporary name gave 59–508 torn reads per run; with one name per writer, 0. Recorded as `[^rerun]`.

**F4 (`cargo deny init` and licenses)**
- `dependencies-and-releases.md`:
  - The `RB-D4` row and note now say: run `cargo deny init` first and list the accepted licenses.
  - The note adds that the lab ran only `advisories`.
  - New reference `[^deny-licenses]`.
- `learning-path.md`:
  - Stage 10 now says `cargo deny init` and `cargo deny check advisories`, and that a full check needs the licenses listed.
  - `last-updated` is 2026-12-02.

**RSL-4 and F8 (`cargo install` and the lock file): `dependencies-and-releases.md`**
- Changed lines:
  - The Summary.
  - The Scope: `RB-D5` is now re-run.
  - The Applies legend: new value `Cargo 1.100+`.
  - The `RB-D5` row: no longer "always". On 1.100+, `--locked` is a no-op; on 1.99 and earlier, keep `--locked`.
  - The `RB-D5` note: adds the release notes, the stale `publish-lockfile` sentence in the Cargo Book, and my offline re-run (a pinned `smallvec 1.6.0` was built without `--locked`).
- New references:
  - `[^rel-notes]`: RELEASES.md, 1.100.0.
  - `[^unstable-lockfile]`.
  - `[^rerun]`.

**F11 (`#[non_exhaustive]`): `dependencies-and-releases.md:71`**
- Now says the change is major only for "an enum, a variant or a struct with no private fields".

**RSL-1 (rustdoc documents the error-code suffix): `tests-and-documentation.md:65`**
- The rustdoc book documents the suffix as nightly-only ("interpreted as plain text" on stable). On stable 1.100.0, the blocks still ran as `compile_fail`.
- New reference `[^rustdoc-unstable]`.

**Sync with RSL-12: `tests-and-documentation.md`, `RB-T8`**
- The build-dir layout "became the default in 1.100.0", and the release notes call it "not a stable interface".
- New reference `[^rel-notes]`.

**RS1 / F6 (y01 timing): `threads-and-locks.md:55`**
- What it says now: the consumer sets the total time. The loaded run took 1.0 s against 1.95 s. In seven re-runs the bounded run took 0.98–1.20× the unbounded time (deep dive). My four re-runs gave 0.60–0.63 s against 0.54–0.59 s.

**RS11 (y04 wait count): `threads-and-locks.md:41`**
- Added "(14,459 and 5,657 in re-runs: the count depends on scheduling)".

**RS6, owner's corrected version (y05): `threads-and-locks.md:42` and `:75`**
- Kept the lab figures: 3.0 against 21.0 ms, and 931 against 450 updates (more in 9 of 9 rounds).
- Added from the deep dive: lightly loaded, wait medians 0.14 against 0.99 ms, update ratio 0.88–2.75.
- Added my own re-run: idle waits below 1 ms. Under `--cpus=2`, the waits were equal (65–77 ms) while the updates were 514–530 against 281–329.

**RS4 (parking_lot fairness): `threads-and-locks.md:46` and `:95`**
- What it says now: 0.13 is unfair by default; 0.12.x forced a fair unlock about every 0.5 ms and for critical sections over 1 ms.
- New Rank 1 reference `[^pl-mutex-012]`.

**RS15 (RB-C9 "no gain"): `threads-and-locks.md:17`, `:46`, `:94` and the `RB-C9` note**
- Applies is now `contention`.
- The practice now adds "or a measurement under your own load shows a gain".
- Evidence now: noise under the lab's load; 1.6–1.9× faster in 3 of 3 lightly loaded re-run rounds.
- The note title is now "its speed depends on load", and a Speed sentence is added.

**RS13 (quota rounding): `threads-and-locks.md:48`**
- Added "the quota rounded down; `--cpus=2.9` gave 2 in a re-run".

**F10 (rayon pool size): `threads-and-locks.md:99`**
- rayon's docs name `available_parallelism` as the way to reproduce its default pool size.

**RS2 (y17 excess times): `async-tasks-and-coordination.md:38`, `:22` and `:76`**
- What it says now: the 11, 5 and 9 ms are per-worker timer and scheduling delay, not a cost of the token or the tracker. A re-run gave 3, 9 and 2 ms. Scope notes that `RB-A3` was re-run once.

**RS16 (actor against tokio `Mutex`): `async-tasks-and-coordination.md:22`, `:39` and `:79`**
- 9 of 9 lab rounds. In the lightly loaded re-run, the actor was slower than tokio's `Mutex` in 2 of 3 rounds, and std's `Mutex` stayed fastest.

**Lab reference entries**
- The `[^lab]` entries of the threads, async, untrusted and lints catalogs now say that the re-runs of 2026-12-02 are recorded in the deep dive's references.

**Front matter and KD-9**
- All eight catalogs I edited now have `last-verified` and `last-updated` set to 2026-12-02.
- Each "Verification status" count equals its ✅ marks:
  - lints: 70
  - memory: 60
  - untrusted: 74
  - io: 60
  - dependencies: 50
  - tests: 54
  - threads: 81
  - async: 60
- Each Verification status "Last verified" date equals the front-matter `last-verified`.

**URL checks**
- Every new URL returned HTTP 200: RELEASES.md, cargo-deny licenses config, the two kernel docs, rustc "Lint levels", `smallsort.rs` at 1.100.0, rustdoc unstable features, and parking_lot 0.12.3.
- The `#publish-lockfile`, `#capping-lints` and `#error-numbers-for-compile-fail-doctests` anchors exist.

## Not applied
- **No changes to `index.md`, `rust/index.md` or the `knowledge/index.md` rust row.** Their counts and summaries are still correct.
- **`Applies` legend in `threads-and-locks.md`:** `no gain` stays defined in the legend, although no row uses it now. The definition is not wrong.

## Validator
- `node frameworks/knowledge/tools/validate-knowledge/validate-knowledge.mjs`: **PASS (13 warning(s))**. None of the warnings is in my files.
- 8 of the warnings are DD-4 on the two deep dives (the `synthesized-into … on: 2026-12-01` dates). The catalogs are now synced with the final deep dives, so the deep-dive owners can set those dates to 2026-12-02.
