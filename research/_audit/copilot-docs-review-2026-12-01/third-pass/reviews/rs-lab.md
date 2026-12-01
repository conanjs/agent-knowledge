# Review: rs-lab — `knowledge/rust/best-practices/best-practices-lab-deep-dive.md`

Worktree `<workspace>/agent-knowledge-rust-bp` @ 4ee4c65 (read-only; `git status` clean after review).
Lab re-run from the doc's own code blocks (extracted to `/tmp/kb-review/work-rs-lab/lab/`) in `rustlab-bp:1` (rustc/cargo 1.100.0, clippy 0.1.100, rustfmt 1.11.0, nightly 1.102.0 2026-11-23, Linux 7.2.12 aarch64, `vm.overcommit_memory = 1`), `--network none`, crates from a copy of the `rustlab-cargo` volume with `CARGO_NET_OFFLINE=true`. Outputs: `/tmp/kb-review/work-rs-lab/out-*.txt`. All `kbrev3-rs-lab-*` containers removed.
File paths below are relative to `knowledge/rust/best-practices/`. Doc = `best-practices-lab-deep-dive.md`.

### Findings (most severe first)

**RSL-1** · Doc:1965 (also 1958, 2304, 2321) · error · confidence high
- **Claim:** "The rustdoc book documents `compile_fail` but not the error-code suffix ✅[^doctests]; T3 is therefore measured behaviour only."
- **What is true:** The rustdoc book documents the suffix, as nightly-only, in its Unstable features chapter. That chapter also says stable rustdoc treats such a block as plain text. The lab and my re-run show something else: stable 1.100.0 still runs the block as `compile_fail` and ignores the code.
- **Evidence:**
  - https://doc.rust-lang.org/rustdoc/unstable-features.html#error-numbers-for-compile-fail-doctests: "on nightly, you can optionally add an error number to state that a doctest should emit a specific error number … unlikely to be stabilized"; "Attempting to use these error numbers on stable will result in the code sample being interpreted as plain text."
  - Re-run `cargo test -q --doc -- Conn`: stable `4 passed; 0 failed`, so all four blocks ran, including `compile_fail,E0308`. Nightly: `Some expected error codes were not found: ["E0308"]`, `3 passed; 1 failed`.
- **Suggested fix:** "The rustdoc book documents the error-code suffix only as a nightly feature ("Error numbers for compile-fail doctests" in its Unstable features chapter) and says stable treats such a block as plain text ✅[^rustdoc-unstable]; on stable 1.100.0 the blocks still ran as `compile_fail` and the code was ignored ✅[^lab]." Add the reference `[^rustdoc-unstable]`. The same sentence is repeated in `tests-and-documentation.md:65` ("says nothing about the `E0xxx` suffix").

**RSL-2** · Doc:1850–1860 with 1884–1886 and 1906 · error · confidence high
- **Claim:** `deps/feat/Cargo.toml` is shown with `[features] fast-format = ["dep:itoa"]`, and its output line is `"features":{"itoa":["dep:itoa"]}`.
- **What is true:** The manifest shown is the state after the script ran. `run_deps.sh` appends a second `[features]` table, so running the files as shown fails, and the quoted first D3 line cannot come from that manifest.
- **Evidence:** Re-run as written: `"features":{"fast-format":["dep:itoa"]}`, then `error: duplicate key --> Cargo.toml:12:2 | [features]` on every later step (exit 101). Starting from the manifest without `[features]` reproduces the quoted D3 output exactly.
- **Suggested fix:** Show `deps/feat/Cargo.toml` without the `[features]` table and add the sentence "`run_deps.sh` appends `[features] fast-format = [\"dep:itoa\"]` itself before the second half of D3."

**RSL-3** · Doc:2314 and 187 · error · confidence high
- **Claim:** "Clippy's `inefficient_to_string` catches `&&str`" → "It did not fire in Clippy 0.1.100". The row sits in a table of advice the lab "overturned".
- **What is true:** The lint is deliberately gated on the crate's minimum supported Rust version (MSRV). It still fires on `&&str` when `rust-version` is below 1.82, because Clippy says the bypass only exists in compilers before 1.82.0.
- **Evidence:**
  - Clippy at tag rust-1.100.0, `clippy_lints/src/methods/mod.rs`: "In versions of the compiler before Rust 1.82.0, this bypasses the specialized implementation of `ToString`".
  - `inefficient_to_string.rs` gates the lint on `!msrv.meets(cx, msrvs::SPECIALIZED_TO_STRING_FOR_REFS)`.
  - Re-run, the same code under `cargo clippy` with `#![warn(clippy::inefficient_to_string)]`: with `rust-version = "1.81"`, two warnings "calling `to_string` on `&&str`"; with `rust-version = "1.82"`, none.
- **Suggested fix:** "Since Clippy follows the crate's MSRV, it fires only when `rust-version` is below 1.82; with 1.82 or later (or no `rust-version`) it stays silent because std specializes `&&str` there ✅[^lab] ✅[^clippy-lints]."

**RSL-4** · Doc:2320 and 155 · gap · confidence high
- **Claim:** "`cargo install` ignores `Cargo.lock` unless `--locked`" → "Outdated: the Cargo Book now says the package's `Cargo.lock` is used by default, and `--locked` does not change resolution".
- **What is true:** This changed in Cargo 1.100.0. On Cargo 1.99 and earlier the "common advice" is still correct, and dropping `--locked` there gives an unlocked install.
- **Evidence:** Rust RELEASES.md, Version 1.100.0 (2026-11-12), Cargo: "cargo-install: now uses the existing lockfile in the `.crate` tarball by default. `--locked` in cargo install becomes a no-op. [#17388]". The cargo-install page wording ("By default, Cargo uses the `Cargo.lock` …") matches, but the page gives no version.
- **Suggested fix:** "Outdated since Cargo 1.100.0, which uses the package's `Cargo.lock` by default and makes `--locked` a no-op for `cargo install` ✅[^rel-1100] ✅[^cargo-install]; on Cargo 1.99 and earlier, keep `--locked`." The same version gap is in `dependencies-and-releases.md:39`, whose "when" column says "always", and in `dependencies-and-releases.md:65`.

**RSL-5** · Doc:989 and 2324 · gap · confidence high
- **Claim:** "each round took 1.3× to 3.3× as long with them (six rounds over two runs)". In S7: 5.0–15.6 ms without overflow checks against 16.6–20.2 ms with them.
- **What is true:**
  - The checked loop's time is stable at about 16 ms. The unchecked loop's time is not: under load it varied from 5 to 23 ms.
  - On a quieter host the slowdown is a steady 3.9× to 4.9×. The 1.3× lower bound comes from first-round, loaded-host noise.
- **Evidence:**
  - Re-run of `run_sec_final.sh`: off 4.01 / 3.91 / 4.12 ms against on 90.3 / 19.0 / 17.0 ms.
  - Three extra passes: off 24.1 (first round of pass 1), then 3.73–4.06 ms; on 15.99–18.61 ms.
  - The ratio per round, excluding two first-round outliers (on 90.3 ms, off 24.1 ms), is 3.9–4.9×.
- **Suggested fix:** "On a loop that only sums 50,000,000 numbers, overflow checks cost about 4× in a quiet re-run (16 ms against 4 ms); the lab's loaded runs gave 1.3× to 3.3× because the unchecked loop's times varied from 5 to 23 ms; no other code was timed." The same number is in `untrusted-input-and-secrets.md:42`.

**RSL-6** · Doc:22, 994, 2301, 2318 (also 984) · gap · confidence medium
- **Claim:** "`try_reserve` did not stop an out-of-memory kill under memory overcommit". Also: "Under overcommit it returned `Ok` for 1 GiB in a 256 MiB container". §5 says the result would change under "Overcommit mode `0` or `2`".
- **What is true:** Only the 1 TiB results depend on mode 1. The 256 MiB container result comes from the control group (cgroup) memory limit, which is enforced when pages are charged, not when address space is reserved. Overcommit is a system-wide check against RAM plus swap; this host has 8 GiB of RAM and 8 GiB of swap.
  - Mode 0 refuses only "obvious overcommits", and 1 GiB on this host is not one.
  - Mode 2 allows swap plus 50% of RAM, about 12 GiB.
  - So `try_reserve(1 GiB)` followed by a kill while filling would very likely happen in every mode.
- **Evidence:**
  - Overcommit modes: https://docs.kernel.org/mm/overcommit-accounting.html ("Obvious overcommits of address space are refused"; mode 2 limit = "swap + a configurable amount (default is 50%) of physical RAM"; no mention of cgroups).
  - cgroup limit: https://docs.kernel.org/admin-guide/cgroup-v2.html memory.max: "If a cgroup's memory usage reaches this limit and can't be reduced, the OOM killer is invoked in the cgroup."
  - Re-run reproduced `try_reserve(1 GiB) -> Ok(())`, exit 137, `Killed`.
  - `free -g` in the container: Mem 7, Swap 8.
  - Modes 0 and 2 were not run, because `vm.overcommit_memory` is a host-wide setting shared with other containers.
- **Suggested fix:** "The 1 TiB results depend on `vm.overcommit_memory = 1`; the 256 MiB container result does not, because a cgroup memory limit is enforced when pages are touched, so `try_reserve` cannot see it under any overcommit mode."

**RSL-7** · Doc:1502 (output 1704–1708) · gap · confidence high
- **Claim:** "`--config 'build.warnings="deny"'` failed the build ('warnings are denied by `build.warnings` configuration') without recompiling", set against `RUSTFLAGS="-D warnings"`.
- **What is true:** In L6 the only warning in `lib_b` was Cargo's own `missing_lints_inheritance` manifest lint. `RUSTFLAGS="-D warnings"` does not touch that lint, and that build succeeded. So the two settings were not compared on the same warning. The conclusion does hold for rustc warnings too, per my extra test.
- **Evidence:**
  - Re-run: `RUSTFLAGS="-D warnings" cargo build -p lib_b` → exit 0 with "warning: missing `[lints]` to inherit `[workspace.lints]`".
  - A crate with `let x = 1;` built once, then built with `--config 'build.warnings="deny"'` → exit 101, 0 `Compiling` lines, "warning: unused variable: `x`" then "error: warnings are denied by `build.warnings` configuration".
- **Suggested fix:** "`--config 'build.warnings=\"deny\"'` failed the build on Cargo's `missing_lints_inheritance` warning, which `RUSTFLAGS=\"-D warnings\"` does not affect (that build succeeded); on a crate with an unused variable it also failed without recompiling."

**RSL-8** · Doc:2313, 22, 128 · gap · confidence high
- **Claim:** "Use `to_owned()` instead of `to_string()` on `&str`" → "No longer true: std specializes `ToString` for `str` and for `&str` up to twelve references".
- **What is true:** The change has three dates:
  - `str` has been specialized since Rust 1.9.0 (2016), so for `&str` the advice has been obsolete for a decade.
  - `String` and `Cow<str>` since 1.17.0.
  - The nested `&&str` forms since 1.82, per Clippy's lint text.
- **Evidence:**
  - RELEASES.md: Version 1.9.0 "`ToString` is specialized for `str`, giving it the same performance as `to_owned`"; Version 1.17.0 "Add `ToString` trait specialization for `Cow<'a, str>` and `String`".
  - Clippy rust-1.100.0: "In versions of the compiler before Rust 1.82.0, this bypasses the specialized implementation".
  - The twelve-level list itself is confirmed in `alloc/src/string.rs` at tag 1.100.0 (`&&&&&&&&&&&&str` down to `str`).
- **Suggested fix:** "No longer true: `to_string` on `&str` has been specialized since Rust 1.9 and on `&&str` (up to twelve references) since 1.82; `to_string` compiled to the same function as `to_owned`."

**RSL-9** · Doc:2298, 679, 132 · gap · confidence high
- **Claim:** "Stdout line buffering on pipes and files (I1) | Measured only; the docs speak of terminals".
- **What is true:** The std 1.100.0 source defines `Stdout` as a `LineWriter` on every target. A FIXME says it should depend on whether stdout is a terminal, so the finding is backed by the source, and the source also signals it may change.
- **Evidence:** https://raw.githubusercontent.com/rust-lang/rust/1.100.0/library/std/src/io/stdio.rs: `pub struct Stdout { // FIXME: this should be LineWriter or BufWriter depending on the state of stdout (tty or not). … inner: &'static ReentrantLock<RefCell<LineWriter<StdoutRaw>>> }`.
- **Suggested fix:** "Stdout is a `LineWriter` for every target in the 1.100.0 source, where a FIXME says it should depend on whether stdout is a terminal ✅[^stdio-src]; the docs speak only of terminals ✅[^stdout]."

**RSL-10** · Doc:1508–1647, 1875–1888, 1917, 58, 885–889 · gap · confidence high
- **Claim:** "every script, command and raw output" (Depth line, Doc:24).
- **What is true:** Files that the outputs depend on are missing:
  - `lint/ws/lib_b/src/lib.rs`. The output cites `lib_b/src/lib.rs:4:10`, `10:32` and `10:54`; I had to infer it is a copy of `lib_a/src/lib.rs`, after which L1 and L5 reproduced exactly.
  - `lint/docs/Cargo.toml` (package `docslab`), `lint/prio/src/lib.rs`, `lint/blanket/Cargo.toml`, `lint/fmt/Cargo.toml`, and `deps/{locked,newmsrv,vuln}/src`.
  - `io/count_alloc.rs`: `i4_read_whole.rs` includes it, but it lives in `mem/`.
- **More gaps:**
  - The D4 command and any `deny.toml` are not shown, and `rustlab-bp:1` has no `cargo-deny` binary (`ls /usr/local/cargo/bin`: cargo, clippy, rustfmt, miri … no cargo-deny), so where it ran is unstated.
  - No `docker run` line is given for the lint, dependency and test runs.
  - The doc never says crates came from the `rustlab-cargo` volume or the network.
- **Suggested fix:** Add the missing files, plus this sentence: "`lint/ws/lib_b/src/lib.rs` is a copy of `lib_a/src/lib.rs`; the Cargo projects ran as `docker run --rm -v rustlab-cargo:/usr/local/cargo/registry -v \"$PWD:/lab\" -w /lab rustlab-bp:1 sh <script>`; cargo-deny 0.22.2 was installed with `cargo install --locked cargo-deny` in <where> and run as `cargo deny check advisories` in `vuln/`." Fill in "<where>" from the original run.

**RSL-11** · Doc:105, 464, 474–486 · nit · confidence high
- **Claim:** The memory output is the output of `run_mem_final.sh` as shown.
- **What is true:** `run_mem_final.sh` keeps compiler lines matching `^(warning|error)`. With `count_alloc.rs` as shown, rustc prints "warning: unused macro definition: `measure`" and "warning: 1 warning emitted" for m1, m2, m3, m4 and m6, so the quoted output cannot come from these exact files.
- **Evidence:** Re-run `out-mem.txt`: those two lines appear after `=== m1_clone_from`, `m2`, `m3`, `m4` and `m6`; every count line is otherwise identical.
- **Suggested fix:** Change the macro line to `#[allow(unused_macros)] macro_rules! measure { … }`, or add "Two `unused macro` warnings per program are omitted."

**RSL-12** · Doc:164, 1963, 2305 · nit · confidence high
- **Claim:** "Cargo 1.100, whose new build-directory layout is stable since 1.100.0".
- **What is true:** The layout became the default in 1.100.0. The release notes say it "is not a stable interface and is subject to change" and point tools to Cargo's JSON messages.
- **Evidence:** RELEASES.md 1.100.0 Cargo: "Cargo now uses a new directory layout for intermediate build artifacts. Tools that inspect the build directory may need to use Cargo's JSON messages … The layout is not a stable interface and is subject to change." Re-run: test binary at `/tmp/covtarget/debug/build/testlab/3156b88c88870ab1/out/testlab-3156b88c88870ab1`, same hash as the doc.
- **Suggested fix:** "Cargo 1.100.0 made a new build-directory layout the default (its release notes say the layout is not a stable interface) and put it in `<target>/debug/build/testlab/<hash>/out/`."

**RSL-13** · Doc:127, 2322 · nit · confidence high
- **Claim:** The buffer length is "`max(len - len / 2, min(len, 8_000_000 / size_of::<T>()))`".
- **What is true:** The 1.100.0 source adds a floor of `SMALL_SORT_GENERAL_SCRATCH_LEN` (32 + 16 = 48 elements). Slices of 20 or fewer elements take an insertion-sort path with no buffer. For element types larger than 85 bytes and 21 ≤ len < 48, the 48-element buffer exceeds 4 KiB and is allocated on the heap.
- **Evidence:** https://raw.githubusercontent.com/rust-lang/rust/1.100.0/library/core/src/slice/sort/stable/mod.rs: `let alloc_len = cmp::max(cmp::max(len - len / 2, cmp::min(len, max_full_alloc)), SMALL_SORT_GENERAL_SCRATCH_LEN);` and `const MAX_LEN_ALWAYS_INSERTION_SORT: usize = 20;`.
- **Suggested fix:** "in the 1.100.0 source, slices of up to 20 elements use insertion sort with no buffer, and longer ones get `max(len - len / 2, min(len, 8_000_000 / size_of::<T>()), 48)` elements, served from a 4 KiB stack buffer when it fits." The same formula is in `memory-and-allocation.md:85`.

**RSL-14** · Doc:183 · nit · confidence high
- **Claim:** "M9 | `to_string`, `to_owned`, `String::from`, `format!` on `&str` | One allocation each".
- **What is true:** `m9b_to_string.rs` never calls `String::from`, and `via_display_u32` is defined but never called.
- **Suggested fix:** "M9 | `to_string` (on `&str`, `&&str`, `&&&str`), `to_owned` and `format!` | One allocation each".

**RSL-15** · Doc:142 · nit · confidence high
- **Claim:** "`disable_recursion_limit` removes it and leaves stack overflow to the caller".
- **What is true:** The method exists only with serde_json's `unbounded_depth` feature.
- **Evidence:** `serde_json-1.0.154/src/de.rs:181–215`: "This method is only available if serde_json is built with the `"unbounded_depth"` feature", `#[cfg(feature = "unbounded_depth")] pub fn disable_recursion_limit`.
- **Suggested fix:** "`disable_recursion_limit` (behind the `unbounded_depth` feature) removes it and leaves stack overflow to the caller."

**RSL-16** · Doc:159 · nit · confidence high
- **Claim:** "adding `#[non_exhaustive]` to an existing item is major too".
- **What is true:** The SemVer guide limits this to "an existing enum, variant, or struct with no private fields".
- **Evidence:** https://doc.rust-lang.org/cargo/reference/semver.html: "Major: adding `non_exhaustive` to an existing enum, variant, or struct with no private fields".
- **Suggested fix:** "adding `#[non_exhaustive]` to an existing enum, variant, or struct with no private fields is major too."

**RSL-17** · Doc:1611, 1634, 1771 · nit · confidence high
- **Claim:** The L10 heading reads "unused_crate_dependencies", and `lint/unused/src/lib.rs` sets `#![warn(unused_crate_dependencies)]`.
- **What is true:** Under Cargo 1.100 the attribute has no visible effect. Cargo passes `--json=…,unused-externs-silent --force-warn=unused_crate_dependencies` and reports the finding as `cargo::unused_dependencies`. With that Cargo lint set to `allow`, nothing is printed at all, even though the source attribute is still there.
- **Evidence:** Re-run `cargo build -v` in `unused/` shows that rustc command line; the L10 "allow" run prints no warning.
- **Suggested fix:** "The warning comes from Cargo, which runs rustc's `unused_crate_dependencies` silently; with `unused_dependencies = \"allow\"`, the `#![warn(unused_crate_dependencies)]` attribute in the source prints nothing either."

**RSL-18** · Doc:59, 183, 651 · nit · confidence high
- **Claim:** "between 01:00 and 07:11 … load average … 6.3 to 11.7", and "21 against 10 to 14 ns per call on the quieter run".
- **What is true:** The second M5/M9 run ended at 0:58 with load 5.94 (line 651), and its `&&&str` round 3 took 9.7 ns.
- **Suggested fix:** "between 00:58 and 07:11 … was 5.9 to 11.7" and "21 against 10 to 14 ns per call (one round 9.7 ns) on the quieter run".

**RSL-19** · Doc:1932 · nit (KB-2) · confidence high
- **Claim:** The quoted cargo-deny advisory body includes "Thank you to Yechan Bae ([@Qwaz](https://github.com/Qwaz)) …".
- **What is true:** That is a personal name and GitHub handle, which KB-2 keeps out of docs.
- **Suggested fix:** Cut the quoted advisory body after the `Advisory:` line and replace it with `  ├ … (advisory text omitted)`.

### Checked and correct

`best-practices-lab-deep-dive.md`: about 130 claims checked. This covers all 52 result-table rows, every §3 mechanism row, every §5 and §6 row, the TL;DR numbers, and the 61 reference URLs (all return 2xx, and all 19 `#fragment` anchors exist).

**Re-runs** (image `rustlab-bp:1`; the doc's own scripts; `--network none`):

| Run | Result |
|---|---|
| Memory, `run_mem_final.sh` | Match. All allocation, realloc and byte counts are identical (100,100/1,001, 1,000/0, 0/0/1+14, 400,000, 1+11, 1+2, 1,001/1, 1,028/16, sort bytes 8,000 … 40,000,000 and 16,000,000, 1,000,001). The assembly matches including `.s` lines 735/828/830 `via_to_string = via_to_owned`. Clippy messages and groups are identical, and `inefficient_to_string` was silent. Timings fall inside the doc's ranges (to_string/to_owned/&&str 10.1–11.7 ns, format 21–24 ns; `vec![0u8;n]` 23–75 µs, `vec![1u8;n]` 93–192 ms, push loop 0.82–1.02 s). |
| I/O, `run_io.sh` with `SYS_PTRACE` | Match on every count: 100,000/100,000/193 writes, 1,048,581/133 reads, 6/6/6/6/21 reads with 1/1/1/2/1+16 allocations, 601 writes, 200 `fdatasync`/`fsync`, 2 `copy_file_range` + 4 reads + 1 write against 8,197 reads + 8,193 writes, the `/dev/full` results, `unix_wait_status(256)`, `NotFound`, `code() == Some(3)`, zombie `Z`. Races have the same shape: in-place writes torn 7,173 of 8,943 against rename 0 of 26,272; double creation 4,351 of 5,000 against 0. `sync_data` was again slower than `sync_all` (252 against 170 ms). |
| Untrusted input, `run_sec_final.sh` and `run_sec3.sh` with `--memory=256m --memory-swap=256m` | Match on all messages and exit codes: 101 capacity overflow, 134 abort for 2^62, 1 TiB `Ok`, `try_reserve` `Err(AllocError)`, serde_json 127 Ok / 128 error at column 128, stack overflow 134, `Err("nesting deeper than 256")`, `Path::join`, `Command`, `Debug`, overflow panic at `s6_overflow.rs:14:13`, `E0453`, `E0658` with issue 130703, the `take` limit, and 1 GiB `Ok` then exit 137, 67,108,865 bytes. The §6 constant-folding pitfall also reproduced (`got capacity 4611686018427387904` / `reserved`). Timings mismatch: see RSL-5. |
| Lints, `run_lint.sh` and `run_lint2.sh` | Match, line for line, once `lib_b/src/lib.rs` is a copy of `lib_a`. |
| Dependencies, `run_deps.sh` | D1, D2 and D3 match once the starting `feat/Cargo.toml` has no `[features]` table. D1 used the cached `memchr` instead of the uncached `ryu`; the error and help lines are identical. |
| Tests, `run_test.sh`, `run_test2.sh` and `run_cov.sh` | Match: panics at 95:9 and 91:45, `E0080`, `E0277`, 5 passed / 2 failed on stable, the nightly `E0308` failure, the four `# Errors`/`# Panics` warnings, a paused 3,600 s timeout after 11 µs, the failing `debug/deps` guess, the binary path hash, and 12.66% region coverage. |

**Sources confirmed:**
- std, from docs pages or the std source: `clone_from`, the `Vec` collect note ("exempt from stability guarantees"), the sort docs (none / `len` / `len/2`, `sort_unstable` in place, `sort_by_cached_key`).
- `ToString` specialization: the twelve-level list at tag 1.100.0.
- I/O: `File` flush "no-op on Unix and Windows", `sync_all`/`sync_data`, `create_new` atomic (time-of-check to time-of-use race), `Command::arg` passes arguments literally, `status`/`output` return `Ok` on a failed child.
- Processes, allocation, paths and formatting: the `Child` zombie note, `handle_alloc_error` prints and aborts, `vec!` "use `clone`", `fs::read` makes no pre-allocation promise, `Path::join`, `Debug`.
- Other Rust documentation: the Reference (`expect`, `reason` shown with the lint, which a re-run confirmed as `= note: kept after a refactor`), the Clippy groups table and the "emphatically" note, Cargo lints levels (`missing_lints_inheritance` suspicious/warn, `unused_dependencies` style/warn), the unstable page ([lints.cargo] stabilized in 1.100, `build.warnings` in 1.97, build-dir layout in 1.100.0), config `build.warnings` "Respected as of 1.97", resolver "3" with `fallback`, rustfmt `--check` exit 1 and `cargo fmt` taking the style edition from `edition`.
- Crates and tools: tokio `pause` auto-advance and `start_paused` needing `test-util`, nextest "Doctests are currently not supported", the Performance Book's lock-and-buffer advice, Rust 1.100.1 fixing only `Iterator` inference (2026-11-27), RUSTSEC-2021-0003 (smallvec, patched ≥0.6.14 <1.0.0 and ≥1.6.1), serde_json `remaining_depth: 128`.

**Contradictions with the sibling catalogs:** no numeric contradictions; every number in the six catalogs appears in the lab doc. The catalogs do repeat four of the doc's problems: RSL-1 (`tests-and-documentation.md:65`), RSL-4 (`dependencies-and-releases.md:39,65`, "always"), RSL-5 (`untrusted-input-and-secrets.md:42`) and RSL-13 (`memory-and-allocation.md:85`). RSL-6 also applies to `untrusted-input-and-secrets.md:36`. No contradiction found with other `knowledge/rust` docs (overflow-checks defaults agree with `fundamentals/variables-types-and-control-flow.md`).

### Not checked
- **D4 (cargo-deny):** not re-run. It needs the RustSec advisory database cloned with git from the network, and `rustlab-bp:1` has no cargo-deny binary. The advisory content was verified on rustsec.org instead.
- **Overcommit modes 0 and 2:** not run (RSL-6), because `vm.overcommit_memory` is a host-wide sysctl shared with other containers.
- **D1 with `ryu`:** not run, because `ryu` is not in the cache. `memchr` was used instead.
- **First-run outputs** (the first S7 run, the label-counting pitfall from `m8_sort_allocs`): their scripts are not shown, so they were checked only for consistency.
- **Windows behaviour:** not checked; the doc does not claim it.
