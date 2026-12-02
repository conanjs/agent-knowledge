# Review: rs-cat (knowledge/rust/best-practices catalogs + index edits), worktree agent-knowledge-rust-bp @ 4ee4c65

## Findings (most severe first)

**F1** · `lints-formatting-and-ci.md:79` (also :17, :40, :97) · error · high
- **Claim:** "`#![deny(warnings)]` turns every warning a future compiler adds into a build failure for everyone who depends on the crate ✅[^deny-warnings]"; Summary: "...without breaking builds for downstream users ... not through `#![deny(warnings)]` in the source of a crate others build".
- **What is true:** Cargo compiles registry and git dependencies with `--cap-lints allow`, so a dependency's `#![deny(warnings)]` cannot fail a downstream build. It fails the crate's own builds: its CI, its contributors, and path or workspace dependents. The cited page does not claim downstream breakage either; it talks about the author's own build.
- **Evidence:**
  - rustc book, Lint levels, "Capping lints" (https://doc.rust-lang.org/rustc/lints/levels.html): Cargo "will pass `--cap-lints allow` when compiling your dependencies".
  - Rust Design Patterns page (the cited [^deny-warnings]): its concern is that the author "opts out of Rust's famed stability". It says nothing about crates that depend on this one.
  - Re-run in rustlab-bp:1 with `--network none`. The crate `depw` has `#![deny(warnings)]` and an unused variable:
    - Its own `cargo build`: `error: unused variable` and "could not compile `depw`".
    - Downstream crate with `depw = { git = "file:///tmp/depw" }`: `cargo build -v` shows `--cap-lints allow` for depw, then `Finished`.
    - Downstream crate with `depw = { path = ... }`: fails.
- **Suggested fix (line 79):** "`#![deny(warnings)]` turns every warning that a new compiler or Clippy release adds into a build failure for the crate's own builds (its CI, its contributors and path or workspace dependents); crates that depend on it from crates.io or git are not affected, because Cargo compiles such dependencies with `--cap-lints allow`."
- **Suggested fix (Summary, :17):** "Warnings become errors in CI through `build.warnings` or `-D warnings` flags, not through `#![deny(warnings)]` in the source, which breaks the crate's own build each time a new toolchain adds a warning."

**F2** · `memory-and-allocation.md:63-64` · error · high
- **Claim:** the code block `let kept: Vec<_> = v.into_iter().filter(keep).collect();` followed by `kept.shrink_to_fit();`.
- **What is true:** this does not compile, because `shrink_to_fit` takes `&mut self` and `kept` is not declared `mut`.
- **Evidence:** the snippet with a `keep(&u64) -> bool` stub, `rustc --edition 2024` (1.100.0): `error[E0596]: cannot borrow 'kept' as mutable, as it is not declared as mutable`.
- **Suggested fix:** "`let mut kept: Vec<_> = v.into_iter().filter(keep).collect();  // reuses v's buffer here`"

**F3** · `untrusted-input-and-secrets.md:42` and `:88` · gap · medium
- **Claim:** "1.3× to 3.3× on a summing loop". The lookup note says the loop "took 1.3× to 3.3× as long per round with checks (six rounds over two runs)".
- **What is true:** those figures are from loaded runs (host load 9.5). On an idle VM (load 0.4) the same `s6_overflow.rs` was much slower with checks:
  - Without checks: 4.0 to 4.5 ms per round (8.2 ms once, in a first round).
  - With checks: 16.0 to 19.6 ms.
  - Ratio: 3.6× to 4.7× per round, and 2.0× only in that cold first round.
  - The doc's upper bound therefore understates the cost.
- **Evidence:** `rustc --edition 2024 -O` with and without `-C overflow-checks=on`, rustlab-bp:1, three runs:
  - Off: `4.35/4.06/4.01 ms`, `8.23/4.50/4.20 ms`, `4.15/4.05/4.03 ms`.
  - On: `16.77/16.41/16.46 ms`, `16.26/16.16/16.02 ms`, `18.03/19.56/18.79 ms`.
  - The lab's own rounds (off 5.0–15.6 against on 16.6–20.2 ms) give the 1.3× only in round 1, where the unchecked loop took 15.6 ms.
- **Suggested fix (:88):** "a 50,000,000-element summing loop took 1.3× to 3.3× as long per round with checks on a loaded machine (six rounds over two runs) and 3.6× to 4.7× on an idle one, so expect several times the cost on tight arithmetic loops; no other code was timed." Apply the same change in the catalog cell (:42): "1.3× to 4.7× on a summing loop".

**F4** · `dependencies-and-releases.md:61` (also :38) and `learning-path.md:37` (stage 10) · gap · medium
- **Claim:** "**Prefer (CI):** `cargo deny check advisories bans licenses sources`". Stage 10 of the learning path says "run `cargo deny check` (installed with `cargo install --locked cargo-deny`)".
- **What is true:** without a `deny.toml` that lists accepted licenses, the `licenses` check rejects every crate's license. cargo-deny's quickstart runs `cargo deny init` before `cargo deny check`. The lab ran only `cargo deny check advisories`, so it never exercised this.
- **Evidence:**
  - https://embarkstudios.github.io/cargo-deny/checks/licenses/cfg.html: under `allow`, "Licenses not in this list are denied by default"; the version notes say "all licenses are denied unless explicitly allowed".
  - https://github.com/EmbarkStudios/cargo-deny Quickstart: `cargo install --locked cargo-deny && cargo deny init && cargo deny check`.
  - Not re-run: needs the cargo-deny binary and the RustSec database (both downloads).
- **Suggested fix (:61):** "**Prefer (CI):** run `cargo deny init` once and list the licenses you accept under `[licenses] allow` in `deny.toml`, then run `cargo deny check` (all four checks) in CI, or `cargo audit` for advisories only; the lab ran only `cargo deny check advisories`."
- **Suggested fix (stage 10):** "...run `cargo deny init` and `cargo deny check advisories`..."

**F5** · `lints-formatting-and-ci.md:40`, `:74-78`, `:88` (RB-L6, RB-L9) · nit · high
- **Claim:** "`CARGO_BUILD_WARNINGS=deny` ... for builds, `-D warnings` after `--` for Clippy". RB-L9 uses `RUSTDOCFLAGS="-D warnings"`.
- **What is true:** in Cargo 1.100, `build.warnings = "deny"` also fails `cargo clippy` and `cargo doc`, so the one variable covers every CI step. The per-tool flags are needed only on Cargo older than 1.97.
- **Evidence:** re-run in rustlab-bp:1:
  - `CARGO_BUILD_WARNINGS=deny cargo clippy -q -p lib_b` exited 101 with "warnings are denied by `build.warnings` configuration". Plain `cargo clippy` exited 0.
  - `CARGO_BUILD_WARNINGS=deny cargo doc -q --no-deps` on the `[`Missing`]` crate exited 101 with the same message.
  - Cargo Book config (https://doc.rust-lang.org/cargo/reference/config.html#buildwarnings): "Adjust the effective level of lint warnings for local packages ... MSRV: Respected as of 1.97".
- **Suggested fix (:40, Practice cell):** "`CARGO_BUILD_WARNINGS=deny` for the CI job (it also failed `cargo clippy` and `cargo doc` in Cargo 1.100); `-D warnings` after `--` for Clippy and `RUSTDOCFLAGS=\"-D warnings\"` only where Cargo is older than 1.97".

**F6** · `threads-and-locks.md:55` (RB-C1) · nit · medium
- **Claim:** "unbounded peaked at 195,010 queued and 201,000 KiB ... in 1.0 s; `sync_channel(64)` at 66 and 292 KiB in 1.95 s". This reads as if bounding doubles the run time.
- **What is true:** the queue and memory figures reproduce. The time gap does not: it was a single run under load.
- **Evidence:** `y01_queue_growth` re-run three times at load 0.4:
  - Unbounded: 193,257 to 195,942 queued, +199,440 to +202,192 KiB, 0.54 to 0.59 s.
  - Bounded: always 66 queued, +292 to +304 KiB, 0.60 to 0.63 s.
- **Suggested fix:** "...unbounded peaked at 195,010 queued and 201,000 KiB more resident memory; `sync_channel(64)` at 66 and 292 KiB; total time is set by the consumer either way (0.54 to 0.63 s in an idle re-run; the original loaded run took 1.0 s against 1.95 s)".

**F7** · `io-files-and-processes.md:74-80` (RB-I7 recipe) · nit · medium (reasoning, not run)
- **Claim:** the recipe writes to a fixed temporary name, `dir.join(".config.toml.tmp")`, and calls it "readers see old or new".
- **What is true:** the lab tested one writer. With two writers (two processes, or two instances of a service), both truncate and write the same temporary file, so one can `rename` the other's half-written file into place. Also, `File::open(&tmp)?.sync_all()` reopens the file read-only. That works on Linux, but syncing the handle you wrote through is simpler.
- **Suggested fix:**
  - Add this sentence under Exceptions: "The temporary name must be unique per writer (for example include `std::process::id()`, or use `tempfile::NamedTempFile::new_in(dir)` and `persist`); a shared fixed name lets one writer rename another's partial file into place."
  - Replace lines 76-77 with `let mut f = File::create(&tmp)?; f.write_all(bytes)?; f.sync_all()?;`.

**F8** · `dependencies-and-releases.md:65` (RB-D5) · nit · high (claim confirmed, wording incomplete)
- **Claim:** "Older advice says the opposite. Not run in the lab."
- **What is true:**
  - The claim holds in Cargo 1.100.0. I ran it (evidence below), so "Not run in the lab" can now be replaced with the run.
  - The Cargo Book still contains the older sentence. In unstable.html, under "publish-lockfile", it says: "`cargo install` requires the `--locked` flag to use the `Cargo.lock` file".
  - The generic `--locked` text on the cargo-install page says it errors when the lock file is missing, while that page's "Dealing with the Lockfile" section says it only warns.
- **Evidence:** offline re-run in rustlab-bp:1, with the lab's registry cache holding smallvec 1.6.0 and 1.16.6:
  - Setup: a package with `smallvec = "1"` and a `Cargo.lock` pinned to 1.6.0.
  - `cargo install --offline --path .` with no `--locked` compiled `smallvec v1.6.0`.
  - The same result for the unpacked `cargo package` output.
  - Live cargo-install page: "By default, Cargo uses the `Cargo.lock` file included with the package if it is available ... The `--locked` flag does not currently change dependency resolution for `cargo install`."
- **Suggested fix:** "Re-run with Cargo 1.100.0: `cargo install --path .` without `--locked` built the `smallvec 1.6.0` pinned in `Cargo.lock` although 1.16.6 was available. Older advice, and the Cargo Book's own `publish-lockfile` entry in the unstable-features page, still say the opposite."

**F9** · `untrusted-input-and-secrets.md:61` · nit · high
- **Claim:** "`serde_json`'s `disable_recursion_limit` exists for trusted input and leaves stack overflow to the caller ✅[^serde-json]".
- **What is true:** the docs do not mention trusted input. The method exists only with the `unbounded_depth` feature, and the docs tell the caller to protect the stack some other way, for example with `serde_stacker`.
- **Evidence:** serde_json 1.0.154 `src/de.rs`: "Parse arbitrarily deep JSON structures without any consideration for overflowing the stack. You will want to provide some other way to protect against stack overflows, such as ... serde_stacker"; "*This method is only available if serde_json is built with the `"unbounded_depth"` feature.*"
- **Suggested fix:** "**Exceptions:** `serde_json`'s `disable_recursion_limit` (only with the `unbounded_depth` feature) removes the limit and leaves stack-overflow protection to the caller, for example through `serde_stacker` ✅[^serde-json]."

**F10** · `threads-and-locks.md:99` (RB-C10/C11) · nit · high
- **Claim:** "both `available_parallelism` and rayon's pool followed the quota (2, then 1), although rayon's docs speak of the number of logical CPUs".
- **What is true:** the same rayon doc paragraph says "To reproduce the current default behavior, you may wish to use `std::thread::available_parallelism`". rayon-core 1.13.0 sizes its default pool with `thread::available_parallelism()`, so following the quota is expected, not a surprise.
- **Evidence:** rayon-core 1.13.0 `src/lib.rs`: the `num_threads` docs, and `get_num_threads()`, which calls `thread::available_parallelism()`.
- **Suggested fix:** "...both `available_parallelism` and rayon's pool followed the quota (2, then 1): rayon sizes its default pool with `available_parallelism`, which its docs name as the way to reproduce the default ✅[^rayon-pool]."

**F11** · `dependencies-and-releases.md:71` (RB-D7) · nit · high
- **Claim:** "adding `#[non_exhaustive]` to an existing item is itself a major change ✅[^semver]".
- **What is true:** the SemVer guide's rule is "Major: adding `non_exhaustive` to an existing enum, variant, or struct with no private fields". Adding it to a struct that already has private fields is not breaking.
- **Evidence:** https://doc.rust-lang.org/cargo/reference/semver.html.
- **Suggested fix:** "...adding `#[non_exhaustive]` later to an enum, a variant or a struct with no private fields is itself a major change ✅[^semver]."

## Checked and correct

**memory-and-allocation.md** (about 40 claims)
- Re-ran `run_mem_final.sh` in rustlab-bp:1. Every allocation count matches, row for row:
  - M1: 100,100 against 1,001.
  - M2: 1,000 against 0.
  - M3: 0 / 0 / 1+14, capacity 100,000 for 33,334 items, 800,000 bytes, then one realloc.
  - M4: 1+11, chars 1+2.
  - M6: 1,001 against 1, sizes 24/16.
  - M7: 1,028 / 16, and 1,028,000 / 16,000 bytes.
  - M8: 0 at 20 and 21; 8,000 / 8,000,000 / 8,000,000 / 40,000,000 bytes; `sort_unstable` 0; `sort_by_cached_key` 1,000,001.
  - M9: `via_to_string = via_to_owned`, and `format!` about 2× slower.
- M5 timings in my run (56–99 µs; push loop 0.59–0.77 s) fall inside or near the quoted ranges.
- Clippy 0.1.100 groups, from `clippy-driver -W help` and `--explain`:
  - `assigning_clones`, `format_push_string` and `inefficient_to_string`: pedantic.
  - `large_enum_variant`: perf, warn, `enum-variant-size-threshold` default 200.
  - `useless_format`: complexity.
  - `str_to_string`: restriction.
- Sources confirmed:
  - `to_string_str!` at tag 1.100.0 lists `str`, `String`, `Cow<str>` and `&str` up to 12 `&`.
  - The sort buffer formula, `MAX_FULL_ALLOC_BYTES = 8_000_000` and the 4096-byte stack buffer are in `stable/mod.rs` at 1.100.0.
  - The slice::sort docs: "Short slices are handled without allocation, medium sized slices allocate `self.len()` and beyond that it clamps at `self.len() / 2`".

**io-files-and-processes.md** (about 45 claims)
- Re-ran `run_io.sh` with strace, `--cap-add=SYS_PTRACE`. Counts match:
  - 100,000 against 193 writes, for both a file and a pipe.
  - `/dev/full`: `Ok`, silent drop, `StorageFull`, and the `into_inner` error.
  - 1,048,581 against 133 reads.
  - `fs::read`: 1 exact allocation, 6 reads; the hidden-size reader: 16 reallocs and 21 reads.
  - 601 writes; 200 `fdatasync` and 200 `fsync`.
  - 2 `copy_file_range` against 8,197 reads and 8,193 writes.
  - `unix_wait_status(256)`, `NotFound`, zombie `Z`.
- Race counts differ by run, as expected: 13,369 of 15,106 torn and 0 with `rename`; 4,207 of 5,000 double winners and 0 with `create_new`.
- Docs checked:
  - `File`: "`File` does not buffer"; `flush` is "currently a no-op on Unix and Windows".
  - `fs::read` promises no pre-allocation, so "measured, not documented" is correct.
  - `Command::status` and `output`: "does **not** return an error if the child runs and then exits unsuccessfully".
  - `arg` is "not passed through a shell".
  - `Stdout`: line-buffered only when connected to a terminal; the page is silent on other targets.
- The `tar` `args([...])` snippet compiles.

**untrusted-input-and-secrets.md** (about 50 claims)
- Re-ran `run_sec_final.sh`, plus `run_sec3.sh` with `--memory=256m --memory-swap=256m`. All outputs match:
  - Exit codes 101, 134 (twice) and 137.
  - "memory allocation of 4611686018427387904 bytes failed".
  - `try_reserve`: 2^40 `Ok`, 2^62 `Err`.
  - serde_json: 127 `Ok`, 128 fails "at line 1 column 128"; the naive parser hits a stack overflow (134).
  - Path join and `safe_join` rejections; `sh -c` injection; `[REDACTED]`.
  - `E0453`, `E0658`, `take` `InvalidData`, and 67,108,865 bytes read.
- Sources confirmed:
  - `handle_alloc_error` default: "print a message to standard error and abort the process" (std 1.100.1).
  - `remaining_depth: 128` in serde_json 1.0.154.
  - rustc-hash 2.1.3 `FxHasher`: "not really worried about DOS attempts".
  - rustc `forbid` text.
  - The CVE-2024-24576 scope matches the `Command::arg` Windows note.

**lints-formatting-and-ci.md** (about 45 claims)
- Re-ran `run_lint.sh` and `run_lint2.sh` offline, supplying the manifests the deep dive does not show. Every line matches:
  - `missing_lints_inheritance`.
  - `-F unsafe-code` reaches only lib_a.
  - `lint_groups_priority`: deny, correctness group.
  - The `blanket_clippy_restriction_lints` / `implicit_return` / `missing_inline_in_public_items` set.
  - The unfulfilled expectation.
  - `--all-targets` reports `len_zero` and `useless_vec`, exit 101.
  - Recompile counts 0/1/0, and the build.warnings message.
  - MSRV 1.70 / 1.80 / 1.87 and the edition-2024 manifest error.
  - The fmt diff, and the `x1, x2, x10` against `x1, x10, x2` order.
  - Doc exit codes 0 and 101; `unused dependency 'itoa'`.
- Cargo Book unstable.html confirms:
  - `[lints.cargo]` stabilized in 1.100.
  - `build.warnings` in 1.97.
  - The new build-dir layout in 1.100.0.
  - `[lints]` in 1.74.
- The Cargo lints page lists `missing_lints_inheritance` and `unused_dependencies` as warn, and gives the empty-`[lints]` opt-out.
- rustfmt Configurations.md: `style_edition` defaults to 2015 for direct `rustfmt`, `cargo fmt` infers it, and setting it in `rustfmt.toml` is recommended.
- The Clippy `msrv` config "Defaults to the `rust-version` field in `Cargo.toml`".
- All six restriction examples are in the restriction group.

**dependencies-and-releases.md** (about 30 claims)
- Docs confirmed:
  - `--locked` text.
  - rust-version: "Cargo will report that as an error", plus `--ignore-rust-version`.
  - `direct-minimal-versions`: "Indirect dependencies are resolved as normal".
  - SemVer rules (see F11).
  - cargo-deny "now fetches with git cli unconditionally", which supports the "failed to spawn git" explanation.
- RB-D5 re-run: see F8.
- D1–D3 outputs are as quoted in the deep dive; I did not re-run D1–D3.

**tests-and-documentation.md** (about 40 claims)
- Re-ran `run_test.sh`, using the nightly toolchain that is in the image, and `run_cov.sh`. All match:
  - Line 95:9 against 91:45.
  - `E0080`; `E0277` "required by this field".
  - Stable doctests: 5 passed, 2 failed.
  - Nightly: "Some expected error codes were not found: [\"E0308\"]".
  - Both doc lints fire.
  - Paused timeout after 13.7 µs; real sleep 2.0046 s.
  - Test binary at `/tmp/covtarget/debug/build/testlab/3156b88c88870ab1/out/…`, 12.66% of regions.
- The RB-T8 shell snippet ran as written: merge, then report.
- Sources confirmed:
  - rustdoc book: `compile_fail` text with no error-code mention; the `Ok::<(), io::Error>(())` idiom.
  - nexte.st: "Doctests are currently not supported ... run doctests in a separate step with `cargo test --doc`".
  - tokio 1.54.1 `time::pause` source: "Pausing time requires the `current_thread` Tokio runtime. This is the default runtime used by `#[tokio::test]`", plus auto-advance.

**threads-and-locks.md** (about 55 claims)
- Re-ran the deterministic programs (y01, y03, y04, y09, y11, y12 under four `docker run` CPU settings, y13, and `static_init_*`). All match:
  - Sizes 8/12/4 and 1/8/8; poisoning behaviour; `E0015` with the `LazyLock` hint.
  - Barrier: 0 violations.
  - Queue bound 4 held. Producer waits differ by run: 5,657 against 22,811.
  - CPU 1,000 against 0 ms.
  - `available_parallelism` 8/2/1/2, with rayon equal to it each time.
  - `WouldBlock` and stuck `lock()`.
- All medians and win counts quoted match `paired_wins.py` output in the deep dive (6/9, 8/9 and 9/9 as stated). The nine-round timing programs were not re-run.
- Sources confirmed:
  - parking_lot 0.13.0 source: "uses unfair unlocking by default", "No poisoning", "Only requires 1 byte of lock state". The doc is right for 0.13; 0.12 used eventual fairness.
  - The arc-swap motivation names `RwLock<Arc<T>>`.
  - The dashmap "May deadlock if called when holding any sort of reference into the map".
  - The CachePadded "N = 128" sentence.
  - `std::sync::mpmc` is nightly (`mpmc_channel`, #126840).
  - The 1.67 post: mpsc is "based on crossbeam-channel".

**async-tasks-and-coordination.md** (about 50 claims)
- Re-ran y15, y16, y17 (`SIGINT` at 1,010 ms; workers at 1,068, 1,114 and 1,160 ms; exit 0), y19, y20, y21 and y22. Outputs match within run-to-run noise.
- tokio 1.54.1 source sentences confirmed:
  - Semaphore "is fair".
  - Notify: "only a **single** permit is stored"; `notify_waiters` stores no permit.
  - RwLock: write-preferring, FIFO, and the read–write–read deadlock note.
  - Mutex: "often preferred to use the ordinary Mutex".
  - unbounded: "the process will be aborted".
  - `block_in_place` panics on `current_thread`, and suspends other code in the same task.
  - `Burst` is the default.
- tokio-util 0.7.20 TaskTracker: "Waits until this `TaskTracker` is both closed and empty", and the JoinSet comparison.
- tracing 0.1.44: `enter` "may produce incorrect traces".
- futures 0.3.34: `buffer_unordered` "No more than `n` futures".
- y18 win counts (9/9) match the deep dive.

**index.md, rust/index.md, knowledge/index.md, learning-path.md edits**
- Counts are consistent: 9+11+10+10+7+8+13+9 = 77 practices; 52 experiments; 21 programs (y01–y22 without y14); 17 subtopic folders; 53 docs plus learning-path.md.
- Every backticked KB path in the eight catalogs exists.
- No company names, internal hosts or chat leftovers.
- Stage 10's `strace` with only `--cap-add=SYS_PTRACE` works.
- The one problem is the `cargo deny check` step: see F4.

## Not checked
- cargo-deny runs (RB-D4) and RB-D6 (`-Z direct-minimal-versions`): not re-run, because they need the cargo-deny binary, the RustSec database and full registry versions (downloads). Verified from the sources only.
- Nine-round timing programs (y02, y05, y06, y07, y08, y10, y18): not re-run. Their quoted medians and win counts were checked against the deep dive's raw output only.
- Overcommit modes 0 and 2: not run, because `vm.overcommit_memory` is a global sysctl shared with other reviewers' containers.
- The crash durability of the RB-I7 recipe: not run (needs power-cut testing).
- Clippy's online lint index (626 KB) and the `sort_unstable` doc paragraph: not read in full. Lint groups and levels were checked offline with Clippy 0.1.100 itself instead.
- Windows-specific claims (`rename` semantics, the CVE scope): docs only.
- Scratch files: all lab copies and outputs are in `/tmp/kb-review/work-rs-cat/` (`out-*.txt`, `d5/`, `l6cap/`, `snip/`). No containers are left.
