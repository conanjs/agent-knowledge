# verify-rs fixes, round 3

Worktree `agent-knowledge-rust-bp`; all paths are under `knowledge/rust/`. Nothing was committed, and no git command that changes state was run.

## Applied

**G1: dependencies `best-practices/dependencies-and-releases.md`**
- :65: "older advice holds: without `--locked`, `cargo install` ignores the packaged `Cargo.lock` and resolves dependencies afresh ✅[^cargo-install-199]".
- :94: new Rank 1 reference, the Cargo Book for 1.99.0, `cargo install`, "Dealing with the Lockfile".
- Verification status 50 → 51.

**G2: untrusted `best-practices/untrusted-input-and-secrets.md`**
- :22: the "does not depend on the overcommit mode" sentence is now scoped: "as long as the reservation keeps the system's total commit under mode `2`'s limit (swap plus 50% of RAM, 12.7 GiB on the lab machine) ✅[^overcommit] ✅[^lab]".
- :125: the `[^overcommit]` Backs line now names mode 2's limit.
- Verification status 74 → 76.

**G3: `compile_fail` error codes and attribute order**
- `best-practices/tests-and-documentation.md`:
  - :65: blocks tagged `compile_fail,E0xxx` ran and their error code was ignored; a block tagged `E0308,compile_fail` was not run at all, the "plain text" case (✅[^lab]).
  - :108: the `[^lab]` entry now says the re-runs are recorded in the deep dive.
  - Verification status 54 → 55.
- `best-practices/best-practices-lab-deep-dive.md`:
  - :1970: the same split, with the error codes named; "the code was ignored" became "the error codes were ignored".
  - :2309 (§5) and :2326 (§6): the code-first case added, ✅[^rerun].
  - :2358: the order probe recorded in `[^rerun]`: on stable, one block ran and passed and the code-first block was not run; nightly failed both.

**G4: y01 bounded against unbounded total time**
- `best-practices/synchronization-patterns-deep-dive.md`:
  - :172: "The consumer sets the total time" removed, because it overstates: in my runs the bounded mode was consistently 1.24 to 1.25 times as long.
  - :172: now reads "Total time: bounded 1.95 s against unbounded 1.01 s in this run, whose load was not recorded; in ten re-runs … 0.98 to 1.25 times as long".
  - :1493: my three runs per mode recorded in `[^rerun]`: unbounded 495 to 503 ms, bounded 620 to 622 ms.
- `best-practices/threads-and-locks.md`:
  - :55: the same change, with explicit mode labels.
  - "loaded run" dropped.
  - Range 0.98 to 1.25 over ten re-runs.
  - The four own re-runs are labelled bounded and unbounded.

**G5: sync deep dive front matter**
- `best-practices/synchronization-patterns-deep-dive.md`:7: `last-verified` 2026-12-01 → 2026-12-02.

**G6: learning path**
- `learning-path.md`:37: the licenses clause now points to `best-practices/dependencies-and-releases.md` `RB-D4`, which holds the sourced claim.
- No ✅ added, because the learning path's catalog rows carry none; its count stays 10.

**N1: lints `best-practices/lints-formatting-and-ci.md`:78**
- The code comment is now "# older Cargo: rustc and Clippy lints only".

**N2: lints `best-practices/lints-formatting-and-ci.md`**
- :80, new sentence: "with `cargo clippy -- -D warnings` it also stayed a warning while the rustc and Clippy lints became errors ✅[^lab]". This is the deep dive's L5 output and backs N1.
- :80, the re-run sentence now names the warnings `cargo clippy -p lib_b` printed. It adds a Clippy-only case (`needless_return`).
- :105: that probe recorded in `[^rerun]`.
- Verification status 70 → 71.

**N3: "mostly in the unchecked loop" scoped to load**
- `best-practices/untrusted-input-and-secrets.md`:88: "under load the unchecked loop slowed most (5.0 to 15.6 ms against 16.6 to 20.2 ms with checks in the final run), so the loaded ratios understate the cost".
- `best-practices/best-practices-lab-deep-dive.md`:993 and :2329: the same.

**N4: untrusted `best-practices/untrusted-input-and-secrets.md`:55**
- "large requests do not fail at all" → "requests that fit the address space do not fail".

**N5: memory `best-practices/memory-and-allocation.md`**
- :88: "once enabled (it is in `pedantic`, allowed by default), the lint follows `rust-version` and warns only when it is below 1.82".
- :109: the `[^clippy-lints]` Backs line updated.

**N6: actor against tokio `Mutex` is noise under light load**
- `best-practices/async-tasks-and-coordination.md`:22, :39 and :79: the order of the actor and tokio's `Mutex` is now called noise under light load (the actor slower in 2 of 3 rounds of one re-run and 0 of 3 of another). std's `Mutex` stays fastest.
- `best-practices/synchronization-patterns-deep-dive.md`:1484: the same.
- `best-practices/synchronization-patterns-deep-dive.md`:1493: my `y18` run recorded in `[^rerun]`: actor 8.4 to 9.6 ms, tokio `Mutex` 8.6 to 11.5 ms, std `Mutex` 4.5 to 4.8 ms.

**N7: direction of the y05 update ratio**
- `best-practices/threads-and-locks.md`:42 and :75, and `best-practices/synchronization-patterns-deep-dive.md`:219: "update ratio (cloning ÷ holding the guard)".
- `best-practices/synchronization-patterns-deep-dive.md`:1493: my `y05` run recorded in `[^rerun]` (ratios 2.70, 0.99 and 2.60).

**N8: dependencies and tests catalogs**
- `best-practices/dependencies-and-releases.md`:24 and :39: Applies `Cargo 1.100+` → `always`, and the unused legend entry removed.
- `best-practices/dependencies-and-releases.md`:97 and `best-practices/tests-and-documentation.md`:119: the `[^rel-notes]` URL `blob/main` → `blob/1.100.0`.
- `best-practices/dependencies-and-releases.md`:6: applies-to now reads "The Cargo Book as read on 2026-12-01 and 2026-12-02".

## Checks
- **Verification status counts** equal the real ✅ counts: dependencies 51, untrusted 76, tests 55, lints 71. The other catalogs are unchanged at memory 60, io 60, threads 81, async 60, learning-path 10.
- **Forbidden content:** no `/tmp` review paths, `~/.copilot` paths or personal names added.
- **Front matter:** no new keys.

## Not applied
- None.

## Validator
`PASS (5 warning(s))`. None of the warnings is under `knowledge/rust/`.
