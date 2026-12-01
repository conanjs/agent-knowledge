# Pre-commit check: Rust best-practices corrections (worktree agent-knowledge-rust-bp, branch kb/rust-best-practices, PR #45), 2026-12-02

**What was checked:** the uncommitted diff, 11 files, 178 lines added and 146 removed.

**Verdict:** no errors. 6 gaps and 8 nits. Every number the two deep dives and the catalogs share matches, except the y01 wording in G4.

**Mechanical checks:**
- **Validator:** PASS, 5 warnings, none under `knowledge/rust/`.
- **Verification status counts** equal the real ✅ counts: lints 70, memory 60, untrusted 74, io 60, dependencies 50, tests 54, threads 81, async 60, learning-path 10.
- **Footnotes:** every new footnote has a References entry, and every new entry is cited.
- **Forbidden content:** no `/tmp` review paths, no `~/.copilot` paths and no personal names in added lines. The only `/tmp` is the lab's own `/tmp/covtarget`, which was already there. No new front-matter keys.
- **How the probes ran:** in `rustlab-bp:1` with `--network none`, on a scratch copy of the `rustlab-cargo` volume. The original volume was mounted read-only. The scratch volume, containers and files are removed.

## Findings

### G1 (gap): `dependencies-and-releases.md:65`
- **Text:** "on Cargo 1.99 and earlier the older advice holds, and installing without `--locked` resolves dependencies afresh."
- **Problem:** a changed factual claim with no ✅ and no source.
- **Evidence:** the Cargo Book for 1.99.0, `cargo install`, "Dealing with the Lockfile" (HTTP 200, the anchor exists) says: "By default, the Cargo.lock file that is included with the package will be ignored. This means that Cargo will recompute which versions of dependencies to use".
- **Replacement:** "…on Cargo 1.99 and earlier the older advice holds: without `--locked`, `cargo install` ignores the packaged `Cargo.lock` and resolves dependencies afresh ✅[^cargo-install-199]."
  - Add this Rank 1 entry: `- [cargo install (Cargo 1.99.0): dealing with the lockfile](https://doc.rust-lang.org/1.99.0/cargo/commands/cargo-install.html#dealing-with-the-lockfile) — The Cargo Book for Rust 1.99.0, 2026. Rank 1. Backs: Lookup notes `RB-D5`, the lock file is ignored without `--locked` before 1.100. [^cargo-install-199]`
  - Change Verification status from 50 to 51.

### G2 (gap): `untrusted-input-and-secrets.md:22`
- **Text:** "…not on reserved address space ✅[^cgroup-v2], so it does not depend on the overcommit mode."
- **Problem:** this is unconditional and has no marker of its own.
  - Under mode 2, a reservation fails with `Err` once it exceeds the system-wide commit limit (swap plus 50% of RAM), before the container limit matters.
  - The deep dive (S2 text, line 998) keeps that condition: the limit was 12.7 GiB on the lab machine. The catalog drops it.
- **Evidence:**
  - The kernel's overcommit-accounting page, mode 2: "The total address space commit for the system is not permitted to exceed swap + a configurable amount (default is 50%) of physical RAM."
  - The deep dive's `[^rerun]` gives `CommitLimit` 13,342,992 kB, which is 9,244,852 + 8,196,284 / 2 kB.
- **Replacement:** "…not on reserved address space ✅[^cgroup-v2], so it does not depend on the overcommit mode as long as the request fits under mode `2`'s system-wide limit (swap plus 50% of RAM, 12.7 GiB on the lab machine) ✅[^overcommit] ✅[^lab]."
  - Change Verification status from 74 to 76.

### G3 (gap): `tests-and-documentation.md:65` and `best-practices-lab-deep-dive.md:1970` (also §5 :2309 and §6 :2326)
- **Text (tests):** "…on stable such a block is "interpreted as plain text" ✅[^rustdoc-unstable]; on stable 1.100.0 the blocks still ran as `compile_fail` and the code was ignored ✅[^lab]"
- **Text (deep dive):** "On stable 1.100.0 the blocks still ran as `compile_fail` and the code was ignored: …"
- **Problem:**
  - The book's statement and the measurement look contradictory, and the doc does not say what reconciles them (check j). The answer is the order of the attributes.
  - "the code was ignored" reads as "the code block was ignored", which is the opposite of what is meant.
- **Evidence (probe, stable 1.100.0 and nightly 1.102.0):** one file with two doctests, both on code that fails with `E0599`. Running `cargo test --doc` gave:
  - Stable, block tagged `compile_fail,E0308`: ran and passed.
  - Stable, block tagged `E0308,compile_fail`: not run at all ("running 1 test" for the two blocks). This is the book's "plain text".
  - Nightly: ran both and failed both, with "Some expected error codes were not found: [\"E0308\"]".
  - The lab's blocks are tagged `compile_fail,E0599` and `compile_fail,E0308` (deep dive lines 2040 and 2045).
- **Replacement (tests:65):** "…; on stable 1.100.0 blocks tagged `compile_fail,E0xxx` still ran as `compile_fail` and their error code was ignored ✅[^lab], while a block tagged `E0308,compile_fail` (code first) was not run at all, the "plain text" case ✅[^lab]."
- **Replacement (deep dive 1970):** "On stable 1.100.0 the blocks, all tagged `compile_fail,E0xxx`, still ran as `compile_fail` and their error code was ignored: … ✅[^lab] ✅[^rerun]. With the code first (`E0308,compile_fail`), stable did not run the block at all, which is the book's "plain text" ✅[^rerun]."
  - Record that probe in the deep dive's `[^rerun]` entry.

### G4 (gap): y01 timing, `synchronization-patterns-deep-dive.md:172` and `threads-and-locks.md:55`
- **Text (deep dive):** "The consumer sets the total time in both modes: 1.95 s against 1.01 s in this run, made under host load 12.7 to 15.7; in seven re-runs … 0.98 to 1.20 times as long …"
- **Text (threads):** "The consumer sets the total time in both modes: 1.0 against 1.95 s in the lab's one loaded run ✅[^lab], but …"
- **Problems:**
  - **(a) The load figure is not recorded for this run.** The deep dive gives host load 12.7 to 15.7 only for the first timing pass: line 76, and `uptime` at 1:30 and 1:31 at lines 1069 and 1131. `y01` ran in `run_sync_det.sh`, whose output has no load reading. So "made under host load 12.7 to 15.7" and "loaded run" are unsupported.
  - **(b) "The consumer sets the total time in both modes" overstates.** I extracted `synclab` from the deep dive, built it offline and ran `y01` three times per mode (load inside the virtual machine 0.03 to 1.4). Unbounded took 495 to 503 ms and bounded 620 to 622 ms. The bounded run was 1.24 to 1.25 times as long in 3 of 3 runs, outside the stated 0.98 to 1.20. The hand-off costs about a quarter more under light load.
  - **(c) Mode labels are missing.** threads:55 "1.0 against 1.95 s" no longer says which mode is which.
- **Replacement (deep dive :172, the text after "+292 KiB."):** "Total time: bounded 1.95 s against unbounded 1.01 s in this run, whose load was not recorded (the timing passes that day ran under host load 12.7 to 15.7); in seven re-runs on a lightly loaded machine the bounded run took 0.98 to 1.20 times as long as the unbounded one (times vary) ✅[^rerun]"
  - Widen the range to 1.25 if the owner records a run like mine.
- **Replacement (threads :55, from "The consumer sets …" to "… with load."):** "Total time: unbounded 1.0 s against bounded 1.95 s in the lab's run, whose load was not recorded ✅[^lab]; the bounded run took 0.98 to 1.20 times as long as the unbounded one in seven re-runs on a lightly loaded machine ✅[^lab], and 0.60 to 0.63 s against 0.54 to 0.59 s in four more ✅[^rerun]; times vary with load."

### G5 (gap): `synchronization-patterns-deep-dive.md:7`
- **Text:** `last-verified: 2026-12-01`
- **Problem:** the diff adds ✅ claims checked against sources fetched on 2026-12-02 (`[^pl-changelog]`, `[^pl-mutex-012]`, `[^rwlock-futex]`) and against the re-run of 2026-12-02. `_system.md` §3 defines ✅ as "Verified against the cited source on `last-verified`". The lab deep dive was moved to 2026-12-02; this one was not.
- **Replacement:** `last-verified: 2026-12-02`

### G6 (gap): `learning-path.md:37`
- **Text:** "a full `cargo deny check` also needs the accepted licenses listed in `deny.toml`"
- **Problem:** a changed claim with no ✅, in a doc marked `status: verified`. The same row also keeps "installed with `cargo install --locked cargo-deny`", which `RB-D5` now calls a no-op on Cargo 1.100. That part is harmless, and still right for 1.99 and earlier.
- **Replacement:** "…; a full `cargo deny check` also needs the accepted licenses listed in `deny.toml` (`best-practices/dependencies-and-releases.md` `RB-D4`)". Or add ✅ with the cargo-deny licenses reference and change Verification status from 10 to 11.

### N1 (nit): `lints-formatting-and-ci.md:78`
- **Text:** `cargo clippy --all-targets -- -D warnings              # the same, for older Cargo`
- **Problem:** it is not the same. `-D warnings` denies rustc and Clippy lints, not Cargo's own lints (`missing_lints_inheritance`, `unused_dependencies`).
- **Evidence:**
  - The doc's own evidence on line 80.
  - My probe: a workspace member without `[lints]`, built with `RUSTFLAGS="-D warnings" cargo build -p lib_b`, gave exit 0 and printed the warning; `--config 'build.warnings="deny"'` gave "warnings are denied by `build.warnings` configuration".
- **Replacement:** `cargo clippy --all-targets -- -D warnings              # older Cargo: rustc and Clippy lints only`

### N2 (nit): `lints-formatting-and-ci.md:80` and `:105`
- **Text:** "made `cargo clippy` (an unfulfilled `expect`) … exit 101"
- **Problem:** the cause of the exit is not isolated.
  - `cargo clippy -p lib_b` also prints Cargo's `missing_lints_inheritance` (deep dive output line 1685), and that warning alone fails under `build.warnings`.
  - `unfulfilled_lint_expectations` is a rustc lint, not a Clippy lint. So the re-run does not show a Clippy lint being denied.
- **Evidence that the claim itself holds (my probe):**
  - A crate whose only warning was `clippy::needless_return`: `cargo clippy` exit 0; `CARGO_BUILD_WARNINGS=deny cargo clippy` exit 101, "warnings are denied by `build.warnings` configuration".
  - A broken intra-doc link: `cargo doc` exit 0, and exit 101 with the variable set.
- **Replacement:** "made `cargo clippy -p lib_b` (Cargo's `missing_lints_inheritance` and an unfulfilled `expect`) and `cargo doc` (a broken link) exit 101". Or re-run on a crate with a Clippy-only warning and record it.

### N3 (nit): `untrusted-input-and-secrets.md:88`, `best-practices-lab-deep-dive.md:993` and `:2329`
- **Text:** "These times vary with load, mostly in the unchecked loop" (the deep dive: "the unchecked loop's most").
- **Problem:** this holds only for the loaded runs, where the loop took 5.0 to 15.6 ms unchecked and 16.6 to 20.2 ms checked. It does not hold for:
  - the quiet re-run, whose slow first rounds were 24.1 ms unchecked and 90.3 ms checked;
  - my probe at load 0.8: 3.86 to 4.41 ms unchecked, 15.6 to 21.1 ms checked, 3.5× to 5.2× per round.
- **Replacement (untrusted:88):** "Under load the unchecked loop slowed most (5.0 to 15.6 ms against 16.6 to 20.2 ms), so the loaded ratios understate the cost; no other code was timed ✅[^lab]."
- **Replacement (deep dive :993 end):** "These times vary with load; under load the unchecked loop varied most."
- **Replacement (deep dive :2329):** "…the times vary with load, and under load the unchecked loop slowed most, so the loaded ratios understate the cost; …"

### N4 (nit): `untrusted-input-and-secrets.md:55`
- **Text:** "Under overcommit mode 1, large requests do not fail at all:"
- **Problem:** the same paragraph shows `with_capacity(2^62)` aborting and `try_reserve(2^62)` returning `Err`.
- **Replacement:** "Under overcommit mode 1, requests that fit the address space do not fail:"

### N5 (nit): `memory-and-allocation.md:88`
- **Text:** "the lint follows `rust-version` and warns when it is below 1.82"
- **Problem:** `inefficient_to_string` is `pedantic` and allowed by default, according to Clippy's 1.100.0 lint page. It fires only once enabled; the lab enabled it with `#![warn]`.
- **Evidence (my probe):** with the lint enabled, no `rust-version` gave no warning, `1.81` gave "calling `to_string` on `&&str`", and `1.82` gave no warning.
- **Replacement:** "…; once enabled (it is in `pedantic`), the lint follows `rust-version` and fires only below 1.82, …"

### N6 (nit): `async-tasks-and-coordination.md:22`, `:39` and `:79`; `synchronization-patterns-deep-dive.md:1484`
- **Text:** "…the actor was slower than tokio's `Mutex` in (only) 2 of 3 rounds"
- **Problem:** this is one 3-round re-run, which reads as a direction. My run of the deep dive's `y18` (load inside the virtual machine about 1.7) gave:
  - actor 8.4 to 9.6 ms, tokio `Mutex` 8.6 to 11.5 ms, so the actor was faster in 3 of 3 rounds;
  - std `Mutex` 4.5 to 4.8 ms, fastest in every round.
  Under light load, the order of actor and tokio `Mutex` is noise. No practice rests on it.
- **Replacement (async:39):** "…the same order in 9 of 9 lab rounds; in lightly loaded re-runs the actor and tokio's `Mutex` swapped places between rounds, and std's `Mutex` stayed fastest ✅[^lab]"

### N7 (nit): `threads-and-locks.md:42` and `:75`; `synchronization-patterns-deep-dive.md:219`
- **Text:** "update ratio 0.88 to 2.75"
- **Problem:** the direction is not stated. My `y05` run gave 2.70, 0.99 and 2.60 (cloning ÷ guard), inside the range.
- **Replacement:** "update ratio (cloning ÷ holding the guard) 0.88 to 2.75"

### N8 (nit): `dependencies-and-releases.md:24`, `:39` and `:96`; `tests-and-documentation.md:119`
- **(a) Applies value:** the legend defines `Cargo 1.100+` as "only with Cargo 1.100.0 or later", but row `RB-D5` also advises Cargo 1.99 and earlier. Replacement: Applies `always`, and drop the legend entry.
- **(b) Moving URL:** the `[^rel-notes]` title names 1.100.0, but the URL is `https://github.com/rust-lang/rust/blob/main/RELEASES.md`, which moves. The deep dive pins `https://github.com/rust-lang/rust/blob/1.100.0/RELEASES.md` (HTTP 200); use that.
- **(c) Applies-to date:** the dependencies applies-to says "The Cargo Book as read on 2026-12-01", but the pages added in this diff were read on 2026-12-02.

## Verified

### Rust and Cargo behaviour
- **`--cap-lints allow`:**
  - The rustc book's "Capping lints" says so.
  - Probe with a crate `depw` (`#![deny(warnings)]` and an unused variable): its own build exit 101; a path dependent 101; a git dependent exit 0, with `--cap-lints allow` for `depw` in `cargo build -v`.
  - Under `-vv`, Cargo passes `--cap-lints warn` and the git dependent still builds, with the warning shown. So the "not affected" claim holds there too.
- **`build.warnings`:**
  - Stabilized in 1.97.0: RELEASES.md 1.97.0 says "Stabilize `build.warnings` config.", and the Cargo Book says "MSRV: Respected as of 1.97."
  - On 1.100 it denies Clippy lints and rustdoc warnings (probe).
  - `RUSTFLAGS="-D warnings"` leaves Cargo's `missing_lints_inheritance` a warning, with exit 0 (probe).
- **Unused dependency (L10):** Cargo passes rustc `--force-warn=unused_crate_dependencies` and `unused-externs-silent`; `[lints.cargo] unused_dependencies = "allow"` silences it (probe).
- **`cargo install` in 1.100.0:**
  - RELEASES.md 1.100.0 (2026-11-12) says: "now uses the existing lockfile in the `.crate` tarball by default. `--locked` in cargo install becomes a no-op".
  - The current `cargo install` page says the same, including that `--locked` warns when no lock file exists.
  - The unstable-features page still has the stale `publish-lockfile` sentence.
  - Probe: with the lock file pinned to `smallvec` 1.6.0, `cargo install --offline --path .` compiled 1.6.0. Without a lock file it compiled 1.16.6. `--locked` without a lock file printed "warning: no Cargo.lock file published".
- **Build-directory layout:** the release notes say it "is not a stable interface and is subject to change"; the Cargo Book says "The new build-dir filesystem layout was stabilized in the 1.100.0 release."
- **`compile_fail` error codes:** the rustdoc book's unstable-features page has the quoted "plain text" sentence. Stable and nightly behaviour as in G3 (probe).
- **`inefficient_to_string`:** Clippy 1.100.0 says "before Rust 1.82.0", and `msrv` defaults to `rust-version`. The 1.81 and 1.82 probe matches the docs.
- **`ToString` specialization:**
  - RELEASES.md: 1.9.0 "ToString is specialized for str"; 1.17.0 "Add ToString trait specialization for Cow<'a, str> and String".
  - `string.rs` at 1.100.0 lists `&str` with up to twelve `&`.
  - M9 figures: 20 to 21 against 9.7 to 14 ns, which I re-read from the doc's raw output.
- **Sort buffer:**
  - `stable/mod.rs` at 1.100.0: `MAX_LEN_ALWAYS_INSERTION_SORT = 20`; the buffer length is `max(max(len - len/2, min(len, 8_000_000/size)), SMALL_SORT_GENERAL_SCRATCH_LEN)`; a 4096-byte stack buffer.
  - `smallsort.rs`: 32 + 16 = 48.
  - Probe: `u64` slices of 20, 21 and 40 elements allocated 0 heap bytes, and 1,000 elements 8,000 bytes. 100-byte elements: 20 gave 0 bytes; 21 and 41 gave 4,800 bytes, which is the 48-element floor × 100.
- **256 MiB container:**
  - The cgroup v2 `memory.max` text and the three overcommit modes as quoted.
  - Probe: `memory.max` 268435456 and overcommit mode 1. `try_reserve(1 GiB)` and `try_reserve(1 TiB)` both returned `Ok`; filling the 1 GiB was killed with exit 137.
  - `CommitLimit` arithmetic: 9,244,852 + 8,196,284 / 2 = 13,342,994 kB, against the 13,342,992 kB recorded.
- **Overflow-check cost:** the ranges agree between the deep dive and the catalog. My probe gave 3.5× to 5.2×.
- **parking_lot fairness:**
  - 0.12.3 docs: a fair unlock "on average every 0.5ms", and always for critical sections over 1 ms.
  - 0.13.0 CHANGELOG (2026-10-21): "Removed automatic eventual fairness."
  - 0.13.0 `Mutex` docs: "unfair unlocking by default".
- **`available_parallelism`:**
  - Source: "rounded down", integer `limit / period`, then `.max(1)`.
  - Probe: `--cpus=2.9` gave 2, `2` gave 2, `1.5` gave 1, `0.5` gave 1.
  - rayon 1.12.0 docs name `std::thread::available_parallelism` to reproduce its default pool size.
- **Shutdown timeline attribution:** probe of `y17` with timestamps, three runs. All workers woke 0.2 to 0.4 ms after `cancel()`. Each clean-up `sleep` overshot by 1.2 to 9.1 ms. `wait()` returned 0.05 to 0.3 ms after the last worker. That supports "timer and scheduling delay, not the token or the tracker".
- **Atomic replace:** one shared temporary name gave 701 of 10,155, 1,326 of 7,587 and 883 of 5,909 torn reads; one name per writer gave 0 in 3 of 3 runs.
- **Other sources:**
  - `#[non_exhaustive]`: Cargo SemVer, "Major: adding non_exhaustive to an existing enum, variant, or struct with no private fields".
  - serde_json 1.0.154: `disable_recursion_limit` is "Available on crate feature unbounded_depth only", and the docs name `serde_stacker`.
  - cargo-deny: "Licenses not in this list are denied by default".
  - futex `is_read_lockable` returns false while writers wait (1.100.0).
  - `Stdout` FIXME with `LineWriter` (1.100.0).

### Lab data re-derived from the docs and my own runs
- `y02`: crossbeam's spread was more even by coefficient of variation in 6 of 9 rounds, recomputed from the raw output; the extremes match.
- `y05`: "more in 9 of 9" holds, because the clone's minimum (647) is above the guard's maximum (622).
- `y07`, my light-load run: parking_lot's `Mutex` was 1.56 to 1.87× faster than std's in 3 of 3 rounds.
- `y05`, my run: `ArcSwap` read 1.19 to 1.40× faster than both `RwLock` variants.
- Lab load and times: 00:58 to 07:11, load 5.9 to 11.7; S7 final run at load 9.5.
- `run_deps.sh` appends `[features]` itself.
- `synclab`'s lock file resolves every applies-to version and tracing-subscriber 0.3.23. parking_lot 0.12.5 also appears, as a transitive dependency.

### Numbers the catalogs share with the deep dives
All equal: overflow ratios; `y04` waits 22,811 and 14,459; `y05` figures 3.0/21.0, 931/450, 9 of 9, 0.14/0.99, 0.88–2.75, 9 of 12; parking_lot 227.6/269.7, 6 of 9, 1.6–1.9; y17 11/5/9 and 3/9/2 ms; y18 9 of 9 and 2 of 3; `available_parallelism` 2.9 → 2; the sort formula with 20 and 48; 1.82; the `cargo install` change.

### Removed lines (KB-13)
Each removed line has a reason:
- now known wrong: "downstream users", "says nothing about the suffix", "mechanism itself took 11, 5 and 9 ms", "slowest variant", "never spin", y02 spread listed as "real";
- unsourced: "for trusted input";
- replaced by a re-run: "Not run in the lab";
- not measured: `String::from` in the M9 question;
- KB-2: the credit line with a personal name.

## Not checked
- **Cargo 1.99 and older:** no older toolchain in the image, and no downloads. Not run: `cargo install` without `--locked` on 1.99, and `build.warnings` on 1.97 to 1.99 covering Clippy and `cargo doc` (the doc's "1.97 and later" for those two is inferred from the Cargo Book).
- **Registry dependents:** a crates.io dependent was not built; only a git dependent was. The rustc book covers the rule.
- **cargo-deny:** not in the image, not downloaded.
- **Re-run figures I could not reproduce:** those recorded only in `[^rerun]` (the 12-round y05 statistics, the seven y01 runs, the y04 count 5,657, the `cargo package` install path). I compared them only with my own runs.
- **Repository scripts:** `pnpm run verify-before-commit` scenarios and `validate-docs-urls` were not run. I ran the validator and fetched each new URL by hand (github.com `blob` pages through their raw equivalents).
- **Unchanged text:** the deep dives outside the changed regions were not read.
- **Out of scope, unchanged text:** under light load, std `RwLock` was 3.4× slower than std `Mutex` for one-key lookups (834 to 903 against 242 to 260 ms). `RB-C7`, unchanged, calls this case noise under the lab's load. The practice holds either way.
