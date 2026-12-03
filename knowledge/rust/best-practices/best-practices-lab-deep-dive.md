---
schema: deep-dive/v1
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024 (stable 1.100.1 of 2026-11-27 changes only Iterator type inference)", "Linux 7.2 aarch64 in an OrbStack virtual machine on an Apple M2: 8 CPUs, 8 GiB, vm.overcommit_memory = 1", "serde_json 1.0.154, tokio 1.54.1, cargo-deny 0.22.2", "x86-64 runs of 2026-12-02 (I12, S1 and S2 under overcommit modes 0, 1 and 2, D4 to D7): Linux 6.18 in the WSL 2 VM of Docker Desktop 29.9.2 on Windows 11, Intel Core i7-10750H, 12 CPUs, 15.5 GiB; QEMU 8.2.2 with an Ubuntu 6.8 guest kernel; Cargo 1.99.0, cargo-semver-checks 0.52.0", "Windows 11 x64 native runs of 2026-12-02 and 2026-12-03 (I7, the recipe's Windows steps, S1, S2, D4 to D7), Smart App Control off: Windows 11 Pro 10.0.26300, NTFS, x86_64-pc-windows-msvc with rustc and cargo 1.100.0, 1.99.0 and nightly-2026-12-02, MSVC 14.52 (Build Tools 2026)"]
last-updated: 2026-12-03
last-verified: 2026-12-02
synthesized-into:
  - { path: rust/best-practices/memory-and-allocation.md, on: 2026-12-03 }
  - { path: rust/best-practices/io-files-and-processes.md, on: 2026-12-03 }
  - { path: rust/best-practices/untrusted-input-and-secrets.md, on: 2026-12-03 }
  - { path: rust/best-practices/lints-formatting-and-ci.md, on: 2026-12-03 }
  - { path: rust/best-practices/dependencies-and-releases.md, on: 2026-12-03 }
  - { path: rust/best-practices/tests-and-documentation.md, on: 2026-12-03 }
ranked-sources: true
tags: [rust, best-practices, lab, allocation, clone_from, collect, sort, bufwriter, fsync, rename, create_new, command, overcommit, try_reserve, serde_json, path-traversal, clippy, lints, rustfmt, rustdoc, cargo-deny, rust-version, doctests, coverage, crash-test, qemu, wsl, minimal-versions, cargo-semver-checks, x86-64, windows, ntfs, commit-limit, page-file, job-object]
---

# Rust best practices lab: memory, I/O, untrusted input, lints, dependencies and tests

## Summary
**TL;DR:** Fifty-six experiments run in one Rust 1.100.0 lab, most on arm64 and a few added on x86-64, each a small program whose output decides whether a common piece of Rust advice holds, and under which conditions. Most advice held and now carries numbers: `clone_from` cut 100,100 allocations to 1,001, a `BufWriter` cut 100,000 `write` calls to 193, and a temporary file plus `rename` stopped 18,930 torn reads. Some advice no longer holds: `to_string` on `&&str` has not been slower since Rust 1.82 ✅[^clippy-lints], and `try_reserve` did not stop an out-of-memory kill in a memory-limited container ✅[^lab]. Others hold on nightly only: `compile_fail` error codes in doctests are checked only there. A crash test that killed a whole virtual machine (x86-64) found the full atomic-replace recipe (temporary file, `sync_all`, `rename`, then `sync_all` on the folder) the only form that never came back torn, and it always kept the last version it had reported as saved ✅[^x64]. Natively on Windows (x86-64), where memory is charged against the commit limit when it is reserved, `try_reserve` refused 1 TiB and, under a 256 MiB Job Object limit, 1 GiB; the recipe's folder sync failed as written there, because `File::open` cannot open a folder on Windows ✅[^win].
**Use this when:** you want the evidence behind a practice in the `rust/best-practices/` catalogs, want to re-run one of its experiments, or meet advice that the lab found outdated (§6).
**Depth:** the lab set-up and its measuring tools; every script, command and raw output; memory and allocation (9 experiments), files, I/O and processes (12), untrusted input and secrets (10, with S1 and S2 also under overcommit modes 0 and 2, and natively on Windows), I7 and D4 to D7 also natively on Windows, lints, formatting and documentation builds (10), dependencies (7), tests and documentation (8); the official statement behind each mechanism; the advice the lab overturned or narrowed.

## 1. Mental model

A best practice is a claim of the form "in situation S, prefer form A over form B, because of cost or failure C". Like a recipe note ("rest the dough, or the bread comes out dense"), it is worth keeping only if someone baked both loaves. This lab bakes both loaves: for each claim it runs form A and form B in the same container and counts something that does not depend on the clock where it can (allocations, system calls, exit codes, compiler messages), and a time only where nothing else shows the effect.

Each finding therefore has one of three kinds of evidence, and the catalogs keep them apart:

| Kind | What it is | Example in this lab |
|---|---|---|
| Measured | A count, exit code or message printed by a program in the lab | `dst = src.clone()` 100 times: 100,100 heap allocations; `dst.clone_from(&src)`: 1,001 ✅[^lab] |
| Documented | A sentence of the official docs or the project's own source | `sort_unstable` is "in-place (i.e., does not allocate)" ✅[^slice] |
| Both | The docs state it and the lab shows it | `Command::status` returns `Ok` for a child that exits with code 1 ✅[^command] ✅[^lab] |

Terms used throughout:

| Term | Plain meaning | Everyday comparison | Concrete artifact |
|---|---|---|---|
| Heap allocation | A request to the memory allocator for a block that outlives the current function | Renting a storage unit: paperwork every time | `String::from("x")` calls `malloc` once |
| System call (syscall) | A request from the program to the operating-system kernel, such as `write` or `read` | Ringing the front desk instead of using what is in your room | 100,000 `println!` calls made 100,000 `write` calls ✅[^lab] |
| Overcommit | The Linux kernel granting more memory than exists, on the bet that it will not all be touched | An airline selling more seats than the plane has | `vm.overcommit_memory = 1` in the lab: a 1 TiB `Vec::with_capacity` succeeded on an 8 GiB machine ✅[^lab] |
| Lint | A compiler or Clippy check that reports suspicious code at a chosen level (`allow`, `warn`, `deny`, `forbid`) | A spell-checker whose strictness you set | `clippy::large_enum_variant` warned on a 1,028-byte enum ✅[^lab] |
| Doctest | A code block in a doc comment that `cargo test` compiles and runs | A recipe card that the kitchen actually cooks before printing | A README example asserting `2 + 2 == 5` failed `cargo test --doc` ✅[^lab] |

## 2. Concept architecture

**The lab.** One machine, one image, one run per program unless the text says otherwise.

| Part | Value |
|---|---|
| Host | Apple M2 laptop, macOS, OrbStack ✅[^lab] |
| Linux | 7.2.12, aarch64, 8 CPUs, 8 GiB, `vm.overcommit_memory = 1`, container root on an `overlay` file system ✅[^lab] |
| Image | `rustlab-bp:1`: the Rust 1.100.0 lab image `rustlab:1` (described in `linux/lab-setup.md`) plus `strace`, `procps`, `git` and `ca-certificates` ✅[^lab] |
| Toolchains | rustc and cargo 1.100.0, clippy 0.1.100, rustfmt 1.11.0, rustc 1.102.0-nightly (2026-11-23) ✅[^lab] |
| Crates | serde_json 1.0.154, tokio 1.54.1 with `test-util`, smallvec 1.6.0 (deliberately vulnerable), itoa 1, cargo-deny 0.22.2 built with `cargo install --locked` ✅[^lab]; cargo-deny is not part of the `rustlab-bp:1` image ✅[^rerun] |
| Dates and load | Run on 2026-12-01 (UTC+7) between 00:58 and 07:11; the host's one-minute load average, printed at the start and end of the memory, I/O and untrusted-input outputs, was 5.9 to 11.7, because other containers ran; timings are therefore quoted as ranges and none of the conclusions rests on a single timing ✅[^lab] |
| Current stable | 1.100.1 was released on 2026-11-27 to fix a regression in `Iterator` type inference; none of the experiments touch it ✅[^rel-1001] |

`image/Dockerfile`:
```dockerfile
# rustlab-bp:1 = rustlab:1 (Rust 1.100.0 lab) + strace and procps (syscall traces, process states)
# + git and ca-certificates (cargo-deny clones the RustSec advisory database with the git CLI)
FROM rustlab:1
RUN apt-get update \
 && apt-get install -y --no-install-recommends strace procps git ca-certificates \
 && rm -rf /var/lib/apt/lists/*
```

**The x86-64 runs.** Some experiments were added or repeated on 2026-12-02 on a second machine, an x86-64 one, because they need a kernel setting or a machine that can be killed (S1 and S2 under other overcommit modes, I12), or were open (D4 to D7). Everything above ran on arm64; these runs say "x86-64" wherever they are cited.

| Part | Value |
|---|---|
| Host | ASUS ROG Strix G512LI laptop on AC power, Windows 11 Pro 10.0.26300, Intel Core i7-10750H (6 cores, 12 threads; SSE4.2 and AVX2, no AVX-512), 31.8 GB of RAM ✅[^x64] |
| Linux | The WSL 2 virtual machine: kernel 6.18.58.1-microsoft-standard-WSL2, x86_64, 12 CPUs, `MemTotal` 16,268,040 kB, `SwapTotal` 4,194,304 kB, `vm.overcommit_memory = 1` by default ✅[^x64]. WSL 2 runs its Linux distributions as containers inside one managed VM ✅[^wsl-arch], and Docker Desktop 29.9.2's engine (linux/amd64) runs in the same VM: a Docker container and the `Ubuntu-24.04` distribution reported the same kernel boot ID ✅[^x64] |
| Image | `rustlab-bp:1` rebuilt for linux/amd64 from the two Dockerfiles (`rustlab:1` as `linux/lab-setup.md` lists it, then the one above): rustc and cargo 1.100.0, clippy 0.1.100, rustfmt 1.11.0 as on arm64, but rustc 1.102.0-nightly (852931e6d 2026-12-01), because the Dockerfile installs whatever nightly is current; strace 6.13, git 2.47.3, Debian 13.8 ✅[^x64] |
| Load | Other agents ran builds on the same machine; the VM's one-minute load average was 4.9 to 36 during these runs, so none of them is timed ✅[^x64] |

**The native Windows runs.** Later on 2026-12-02 and just after midnight (UTC+7) the same machine ran I7 and the recipe's Windows-specific steps (§4.2), S1 and S2 (§4.3) and D4 to D7 (§4.5) again, as Windows programs. They are labelled "Windows 11 x64 native (Smart App Control off)" wherever they are cited ✅[^win].

| Part | Value |
|---|---|
| Windows | Windows 11 Pro 10.0.26300 (build 26300), x64; Smart App Control off (earlier that day it was on and blocked locally built programs); PowerShell 7.6.9, unelevated ✅[^win] |
| Toolchains | rustup 1.29.3 installed for the user with the `stable-x86_64-pc-windows-msvc` host (`rustup-init.exe`'s SHA-256 matched the one published next to it; the file carries no Authenticode signature); rustc and cargo 1.100.0 (0ef1bc386, 3acc79c0c), 1.99.0 (b940084d7), and `nightly-2026-12-02`: rustc 1.102.0-nightly (852931e6d 2026-12-01) with cargo 39eba940b of 2026-11-27, the same nightly as the x86-64 Linux image; linker from Visual Studio Build Tools 2026 18.12 (MSVC 14.52) ✅[^win] |
| Tools | cargo-deny 0.22.2 and cargo-semver-checks 0.52.0, built natively with `cargo +1.100.0 install --locked`; Git Bash 5.3 from Git for Windows 2.56.0 for the D scripts, which need `sed`, `grep`, `tar` and `diff` ✅[^win] |
| Storage and memory | Lab files on an NTFS volume (D:); 31.79 GiB of RAM; a system-managed page file on the 475.75 GiB C: volume ✅[^win] |
| Load | Other agents built on the machine at the same time (Windows CPU use up to 100%), so none of these runs is timed ✅[^win] |

**The measuring tools,** each a channel the programs read:

- **Counting allocator** — its job: count `alloc`, `alloc_zeroed` and `realloc` calls and the bytes requested, via a `#[global_allocator]` that wraps `System` (`count_alloc.rs`). The counts are read after the measured block ends and before any label is formatted, so the report's own allocations are never counted.
- **`/proc/self/io`** — its job: give the number of `read` and `write` system calls the process has made, via the kernel's `syscr` and `syscw` counters (`procio.rs`). Each count includes the same few reads of `/proc/self/io` itself.
- **`strace -c`** — its job: count and time chosen system calls (`fsync`, `copy_file_range`, …), via `ptrace`; the container runs with `--cap-add=SYS_PTRACE`.
- **Assembly** — its job: show whether two forms compile to the same code, via `rustc -O --emit=asm`.
- **Compiler, Clippy, rustdoc and Cargo messages** — their job: show what each tool reports, via their exit codes and first lines.

`mem/count_alloc.rs`:
```rust
// Shared by the memory experiments: a global allocator that counts calls, then forwards to System.
use std::alloc::{GlobalAlloc, Layout, System};
use std::sync::atomic::{AtomicUsize, Ordering::Relaxed};
struct Counting;
static ALLOC: AtomicUsize = AtomicUsize::new(0);
static ZEROED: AtomicUsize = AtomicUsize::new(0);
static REALLOC: AtomicUsize = AtomicUsize::new(0);
static BYTES: AtomicUsize = AtomicUsize::new(0);
unsafe impl GlobalAlloc for Counting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 { ALLOC.fetch_add(1, Relaxed); BYTES.fetch_add(l.size(), Relaxed); unsafe { System.alloc(l) } }
    unsafe fn alloc_zeroed(&self, l: Layout) -> *mut u8 { ZEROED.fetch_add(1, Relaxed); BYTES.fetch_add(l.size(), Relaxed); unsafe { System.alloc_zeroed(l) } }
    unsafe fn realloc(&self, p: *mut u8, l: Layout, n: usize) -> *mut u8 { REALLOC.fetch_add(1, Relaxed); unsafe { System.realloc(p, l, n) } }
    unsafe fn dealloc(&self, p: *mut u8, l: Layout) { unsafe { System.dealloc(p, l) } }
}
#[global_allocator]
static GLOBAL: Counting = Counting;
#[derive(Clone, Copy)]
struct Counts { alloc: usize, realloc: usize, zeroed: usize, bytes: usize }
fn counts() -> Counts { Counts { alloc: ALLOC.load(Relaxed), realloc: REALLOC.load(Relaxed), zeroed: ZEROED.load(Relaxed), bytes: BYTES.load(Relaxed) } }
// The caller takes `after` before building any label, so label formatting is never counted.
fn report_at(label: &str, before: Counts, a: Counts) {
    println!("{label:<58} alloc={:<7} realloc={:<5} alloc_zeroed={:<3} bytes={}", a.alloc - before.alloc, a.realloc - before.realloc, a.zeroed - before.zeroed, a.bytes - before.bytes);
}
macro_rules! measure { ($label:expr, $body:block) => {{ let b = counts(); let r = $body; let a = counts(); report_at(&$label, b, a); r }}; }
#[allow(dead_code)]
fn report(label: &str, before: Counts) { let a = counts(); report_at(label, before, a) }
```
`io/procio.rs`:
```rust
// Reads this process's read/write system-call counters from /proc/self/io (Linux).
fn procio() -> (u64, u64) {
    let s = std::fs::read_to_string("/proc/self/io").unwrap();
    let get = |k: &str| s.lines().find(|l| l.starts_with(k)).unwrap().split_whitespace().nth(1).unwrap().parse::<u64>().unwrap();
    (get("syscr:"), get("syscw:"))
}
```

## 3. How it works

The mechanisms behind the findings, as their official sources state them; §4 shows each one running.

| Area | Mechanism | Source |
|---|---|---|
| Memory | `a.clone_from(&b)` behaves like `a = b.clone()` but "can be overridden to reuse the resources of `a`" | ✅[^clone] |
| Memory | `Vec`'s `FromIterator` may run "in-place on the original allocation backing the iterator"; the section says it covers implementation details exempt from stability guarantees | ✅[^vec-collect] |
| Memory | Stable `sort` allocates nothing for short slices, `self.len()` elements for medium ones and clamps at `self.len() / 2`; in the 1.100.0 source slices of up to 20 elements use insertion sort with no buffer, and longer ones get `max(len - len / 2, min(len, 8_000_000 / size_of::<T>()), 48)` elements (48 is `SMALL_SORT_GENERAL_SCRATCH_LEN`), served from a 4 KiB stack buffer when it fits; `sort_unstable` does not allocate | ✅[^slice] ✅[^sort-src] ✅[^smallsort-src] |
| Memory | `ToString` is specialized for `str`, `String`, `Cow<str>` and `&str` up to twelve `&` levels: each builds the `String` from the `&str` directly; `str` has been specialized since Rust 1.9, `String` and `Cow<str>` since 1.17 | ✅[^string-src] ✅[^rel-notes] |
| Memory | `Arc<str>` comes from `String`; cloning an `Arc` points at the same allocation and only increases a count | ✅[^arc] |
| I/O | `BufWriter` turns many small writes into few system calls; errors while it flushes on drop are ignored, so flush it first | ✅[^bufwriter] |
| I/O | `BufReader` helps programs that make small, repeated reads | ✅[^bufreader] |
| I/O | Stdout is a shared buffer behind a mutex, line-buffered when connected to a terminal; the page says nothing about other targets; the 1.100.0 source wraps stdout in a `LineWriter` for every target, with a FIXME saying it should depend on whether stdout is a terminal | ✅[^stdout] ✅[^stdio-src] |
| I/O | `File` has no buffer, so `flush` is a no-op on Unix and Windows; `sync_all` and `sync_data` reach the disk | ✅[^file] |
| I/O | `rename` replaces the target if it exists; on Linux the replacement is atomic, and making a new directory entry durable needs an `fsync` of the directory | ✅[^rename] ✅[^man-rename] ✅[^man-fsync] |
| I/O | `create_new` is atomic, closing the gap between "check that it does not exist" and "create" | ✅[^create-new] |
| I/O | ext4 commits its journal at least every 5 s by default; in `data=ordered` mode a file's data blocks are written before the metadata that refers to them; `auto_da_alloc` (on by default) detects replace-via-rename and replace-via-truncate and forces the new data out before the rename commits | ✅[^ext4] |
| I/O | On Linux `io::copy` uses `copy_file_range`, `sendfile` or `splice` when it can | ✅[^io-copy] |
| Processes | `Command` passes each argument to the program literally, not through a shell; `status` and `output` return `Ok` when the child runs and fails | ✅[^command] |
| Processes | `Child` has no `Drop`; a child that ended but was not waited for stays a zombie | ✅[^child] |
| Untrusted input | `with_capacity` panics above `isize::MAX` bytes; `try_reserve` returns an error for an overflow or an allocator failure; `handle_alloc_error`'s default prints a message and aborts, which is the message the lab's allocation failures printed | ✅[^vec] ✅[^alloc-err] |
| Untrusted input | Overcommit mode `0` refuses a single request larger than RAM plus swap; mode `2` refuses once the system's commit would pass swap plus 50% of RAM; mode `1` never refuses | ✅[^util-c] ✅[^overcommit] |
| Untrusted input | `Path::join` with an absolute path replaces the base | ✅[^path] |
| Untrusted input | `Read::take(n)` reads at most `n` bytes | ✅[^take] |
| Untrusted input | serde_json starts each parse with `remaining_depth: 128`; `disable_recursion_limit` (behind the `unbounded_depth` feature) removes it and leaves stack overflow to the caller | ✅[^serde-json-src] ✅[^serde-json] |
| Untrusted input | Derived `Debug` prints every field's name and value | ✅[^debug] |
| Untrusted input | `overflow-checks` is `true` in the `dev` profile and `false` in `release` | ✅[^profiles] |
| Untrusted input | `forbid` cannot be lowered by a later attribute; `unsafe_code` flags `unsafe` blocks and similar | ✅[^levels] ✅[^unsafe-code] |
| Lints | `[lints]` sets levels per tool; lower `priority` is applied first; members inherit `[workspace.lints]` only with `lints.workspace = true` | ✅[^manifest-lints] ✅[^ws-lints] |
| Lints | Cargo's own lints and the `[lints.cargo]` table were stabilized in Rust 1.100; `missing_lints_inheritance` and `unused_dependencies` warn by default | ✅[^cargo-lints] ✅[^stabilized] |
| Lints | `#[expect(lint)]` emits `unfulfilled_lint_expectations` when the lint no longer fires; `reason` is shown with the lint; stable since 1.81 | ✅[^expect] ✅[^rel-181] |
| Lints | Clippy's `restriction` group should not be enabled as a whole; `correctness` is deny, `style`, `complexity`, `perf` and `suspicious` warn, the rest allow | ✅[^clippy] |
| Lints | `build.warnings` (`CARGO_BUILD_WARNINGS`) sets the level of warnings for local packages; respected as of Cargo 1.97 | ✅[^build-warnings] |
| Lints | `#![deny(warnings)]` in source makes a crate break when a new compiler adds a warning; `RUSTFLAGS="-D warnings"` in CI avoids it | ✅[^deny-warnings] |
| Lints | Clippy's MSRV-aware lints default their `msrv` to `rust-version` in `Cargo.toml` | ✅[^clippy-lints] |
| Formatting | `rustfmt --check` exits 1 when it would change something; `cargo fmt` takes the style edition from the `edition` key | ✅[^rustfmt] ✅[^rustfmt-config] |
| Docs | `rustdoc::broken_intra_doc_links` warns by default | ✅[^rustdoc-lints] |
| Dependencies | `--locked` fails when the lock file is missing or would change; since Cargo 1.100.0 `cargo install` uses the package's `Cargo.lock` by default and `--locked` is a no-op for it | ✅[^cargo-build] ✅[^cargo-install] ✅[^rel-notes] |
| Dependencies | A toolchain older than `rust-version` is an error unless `--ignore-rust-version`; resolver `"3"` (the edition 2024 default) changes `incompatible-rust-versions` to `fallback` | ✅[^rust-version] ✅[^resolver] |
| Dependencies | An optional dependency defines an implicit feature of the same name unless `dep:` names it in `[features]` | ✅[^features] |
| Dependencies | cargo-deny checks advisories, bans, licenses and sources; RustSec is the advisory database; the exit code of `cargo deny check` is a bitset of the failed checks (advisories 1, bans 2, licenses 4, sources 8) | ✅[^cargo-deny] ✅[^rustsec] ✅[^deny-check] |
| Dependencies | cargo-semver-checks compares a crate with a baseline (its previous crates.io version by default, or `--baseline-root`, `--baseline-rev`, `--baseline-version`) and exits with 100 when it finds a violation | ✅[^semver-checks] |
| Dependencies | Adding a public field to an all-public struct, or a variant to an exhaustive enum, is a major change; adding `#[non_exhaustive]` to an existing enum, variant, or struct with no private fields is major too | ✅[^semver] |
| Tests | `#[track_caller]` lets code inside a function see the location of the topmost tracked call | ✅[^track-caller] |
| Tests | Doctests can use `?` when they end with `Ok::<(), E>(())`; `compile_fail` blocks pass when compilation fails; an error code after `compile_fail` is a nightly-only feature | ✅[^doctests] ✅[^rustdoc-unstable] |
| Tests | `#[doc = include_str!(…)]` includes an external file as documentation | ✅[^doc-attr] |
| Tests | With paused time, the runtime advances the clock to the next timer when it has no work; `start_paused` needs `test-util` | ✅[^tokio-pause] ✅[^tokio-test] |
| Tests | `-C instrument-coverage`, `LLVM_PROFILE_FILE`, `llvm-profdata merge`, `llvm-cov report`; Cargo's new build-directory layout was stabilized in 1.100.0, and its release notes say the layout is not a stable interface | ✅[^coverage] ✅[^stabilized] ✅[^rel-notes] |

## 4. Worked examples

Every program was compiled with `rustc --edition 2024 -O` (single files) or `cargo build --release` (projects) unless its run script says otherwise. Each subsection gives the result first; the scripts and the raw output follow in collapsed blocks.

### 4.1 Memory and allocation

| # | Question | Result ✅[^lab] |
|---|---|---|
| M1 | Reassigning a clone in a loop versus `clone_from` | `Vec<String>` of 1,000 strings, 100 times: `dst = src.clone()` 100,100 allocations, `dst.clone_from(&src)` 1,001 (the first copy only); a 4 KiB `String`: 100 versus 1; `clone_into` into a large-enough `String`: 0 |
| M2 | `push_str(&format!(…))` versus `write!` into a pre-sized `String` | 1,000 versus 0 allocations for 1,000 numbers |
| M3 | Filtering a `Vec` | `retain`: 0 allocations; `into_iter().filter().collect()`: 0, the result reuses the source buffer (capacity 100,000 for 33,334 items); `iter().filter().copied().collect()`: 1 allocation and 14 reallocations; keeping 0.1% left 800,000 bytes reserved for 800 bytes of data until `shrink_to_fit` |
| M3 | Changing the element type while collecting | `Vec<u64>` → `map(as u32)` → `Vec<u32>`: a new 400,000-byte allocation, not in place |
| M4 | `collect` when the iterator hides its length | `(0..10_000).map()`: 1 allocation (exact `size_hint`); `.filter()`: 1 allocation plus 11 reallocations (`size_hint` lower bound 0); `with_capacity(n)` plus `extend`: 1; `.chars().map().collect::<String>()` over 5,000 ASCII bytes: 1 plus 2 reallocations (hint lower bound 1,250 = bytes / 4) |
| M5 | Zeroed buffers | `vec![0u8; 256 MiB]`: one `alloc_zeroed`, 22 to 156 µs; `vec![1u8; 256 MiB]`: 36 ms to 1.1 s; the first full read of the zeroed vector took 33 to 191 ms; a `push` loop into `with_capacity`: 0.64 to 1.96 s (six rounds over two runs) |
| M6 | Shared and frozen strings | `String` 24 bytes; `Box<str>`, `Arc<str>`, `Rc<str>`, `Option<Arc<str>>` 16; 1,000 clones of a `String`: 1,001 allocations; of an `Arc<str>`: 1 (the `Vec`) and a strong count of 1,001; `into_boxed_str` on a `String` of length 3 and capacity 100: one `realloc` |
| M7 | An enum with one large variant | `enum Msg { Ping, Ack(u32), Frame([u8; 1024]) }`: 1,028 bytes; with `Frame(Box<[u8; 1024]>)`: 16; 1,000 `Ack` messages: 1,028,000 versus 16,000 bytes; Clippy's `large_enum_variant` warned by default |
| M8 | Stable versus unstable sort of `u64` | `sort`: 0 heap allocations at 20 and 21 elements, `n × 8` bytes at 1,000, 100,000 and 1,000,000 elements, 8,000,000 bytes at 2,000,000 and 40,000,000 (= `n / 2 × 8`) at 10,000,000, as the source's formula gives (up to 512 `u64` fit the 4 KiB stack buffer; sizes between 21 and 1,000 were not run); `sort_unstable`: 0 at every size; `sort_by_cached_key` with a `to_string` key: 1,000,001 allocations |
| M9 | `to_string` (on `&str`, `&&str` and `&&&str`), `to_owned` and `format!` on `&str` | One allocation each; the assembly defines `via_to_string = via_to_owned` (one function under two names); on `&&str` and `&&&str` the code calls `malloc` and `memcpy` directly, with no formatting machinery; `format!("{s}")` calls `alloc::fmt::format::format_inner` and took about twice as long (20 to 21 against 9.7 to 14 ns per call on the quieter run) |

M5's spread is load, not method: in the second run (host load 5.9 at its end, the last line of its output below) `vec![1u8; n]` took 36 to 54 ms, and in the final run (load 6 to 12) 270 ms to 1.1 s; `vec![0u8; n]` stayed below 160 µs in both, because a zeroed request is served with fresh pages that the kernel fills on first touch, which is why the first read paid 33 to 191 ms. The Rust docs do not document the zeroed fast path (the `vec!` page only says it clones the element ✅[^vec-macro]), so it is a measured property of this build.

Clippy (`clippy-driver` with `pedantic` and `restriction` enabled on purpose) named the forms of M1, M2, M7 and M9: `assigning_clones` and `format_push_string` (both `pedantic`), `large_enum_variant` and `useless_format` (on by default), `str_to_string` (`restriction`) ✅[^lab]. `#![warn(clippy::inefficient_to_string)]` did not fire on `.to_string()` of a `&&str` ✅[^lab], consistent with the specialization in the source ✅[^string-src]. The lint follows the crate's minimum supported Rust version: Clippy says the slow path exists "before Rust 1.82.0" and that its `msrv` defaults to `rust-version` ✅[^clippy-lints], and in the re-run the same code warned "calling `to_string` on `&&str`" with `rust-version = "1.81"` and stayed silent with `"1.82"` ✅[^rerun].

<details><summary>Memory programs</summary>

`mem/m1_clone_from.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
fn main() {
    let src: Vec<String> = (0..1000).map(|i| format!("line number {i:04}")).collect();
    let mut dst: Vec<String> = Vec::new();
    let b = counts();
    for _ in 0..100 { dst = src.clone(); black_box(&dst); }
    report("Vec<String>: dst = src.clone(), 100 times", b);
    let mut dst2: Vec<String> = Vec::new();
    let b = counts();
    for _ in 0..100 { dst2.clone_from(&src); black_box(&dst2); }
    report("Vec<String>: dst.clone_from(&src), 100 times", b);
    let s = "x".repeat(4096);
    let mut t = String::new();
    let b = counts();
    for _ in 0..100 { t = s.clone(); black_box(&t); }
    report("String 4 KiB: t = s.clone(), 100 times", b);
    let mut t2 = String::new();
    let b = counts();
    for _ in 0..100 { t2.clone_from(&s); black_box(&t2); }
    report("String 4 KiB: t.clone_from(&s), 100 times", b);
    let b = counts();
    for _ in 0..100 { s.as_str().clone_into(&mut t2); black_box(&t2); }
    report("&str 4 KiB: s.clone_into(&mut t), 100 times", b);
    black_box((dst, dst2, t, t2));
}
```
`mem/m2_format_push.rs`:
```rust
include!("count_alloc.rs");
use std::fmt::Write;
use std::hint::black_box;
fn main() {
    let mut out = String::with_capacity(16_000);
    let b = counts();
    for i in 0..1000u32 { out.push_str(&format!("{i},")); }
    report("push_str(&format!(..)) x1000 into a pre-sized String", b);
    black_box(&out);
    let mut out2 = String::with_capacity(16_000);
    let b = counts();
    for i in 0..1000u32 { write!(out2, "{i},").unwrap(); }
    report("write!(out, ..) x1000 into a pre-sized String", b);
    assert_eq!(out, out2);
    let b = counts();
    let mut parts = Vec::with_capacity(1000);
    for i in 0..1000u32 { parts.push(i.to_string()); }
    let joined = parts.join(",");
    report("1000 x to_string() + join(\",\")", b);
    black_box((out2, joined));
}
```
`mem/m3_retain_collect.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
fn main() {
    let mk = || -> Vec<u64> { (0..100_000u64).collect() };
    let mut v = mk();
    let b = counts();
    v.retain(|x| x % 3 == 0);
    report("v.retain(|x| x % 3 == 0)", b);
    println!("  len={} capacity={}", v.len(), v.capacity());
    let v = mk();
    let b = counts();
    let w: Vec<u64> = v.into_iter().filter(|x| x % 3 == 0).collect();
    report("v.into_iter().filter(..).collect::<Vec<u64>>()", b);
    println!("  len={} capacity={}", w.len(), w.capacity());
    black_box(&w);
    let v = mk();
    let b = counts();
    let w2: Vec<u64> = v.iter().filter(|x| *x % 3 == 0).copied().collect();
    report("v.iter().filter(..).copied().collect::<Vec<u64>>()", b);
    println!("  len={} capacity={}", w2.len(), w2.capacity());
    let v = mk();
    let b = counts();
    let w3: Vec<u32> = v.into_iter().map(|x| x as u32).collect();
    report("Vec<u64> into_iter().map(as u32).collect::<Vec<u32>>()", b);
    println!("  len={} capacity={}", w3.len(), w3.capacity());
    let v = mk();
    let b = counts();
    let mut w4: Vec<u64> = v.into_iter().filter(|x| x % 1000 == 0).collect();
    report("into_iter().filter(keeps 0.1%).collect()", b);
    println!("  len={} capacity={} (bytes held: {})", w4.len(), w4.capacity(), w4.capacity() * 8);
    let b = counts();
    w4.shrink_to_fit();
    report("  then shrink_to_fit()", b);
    println!("  len={} capacity={}", w4.len(), w4.capacity());
    black_box((v_dummy(), w2, w3, w4));
}
fn v_dummy() -> u8 { 0 }
```
`mem/m4_collect_hint.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
fn main() {
    let n = 10_000u32;
    let b = counts();
    let a: Vec<u32> = (0..n).map(|x| x * 2).collect();
    report("(0..n).map(..).collect()           exact size_hint", b);
    let b = counts();
    let f: Vec<u32> = (0..n).filter(|x| x % 2 == 0).collect();
    report("(0..n).filter(..).collect()        lower bound 0", b);
    let b = counts();
    let mut g: Vec<u32> = Vec::with_capacity(n as usize);
    g.extend((0..n).filter(|x| x % 2 == 0));
    report("with_capacity(n) + extend(filter)", b);
    let b = counts();
    let h: Vec<u32> = (0..n).flat_map(|x| [x, x]).collect();
    report("(0..n).flat_map(|x| [x, x]).collect()", b);
    println!("size_hints: map={:?} filter={:?} flat_map={:?}", (0..n).map(|x| x).size_hint(), (0..n).filter(|_| true).size_hint(), (0..n).flat_map(|x| [x, x]).size_hint());
    black_box((a, f, g, h));
}
```
`mem/m4b_chars.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
fn main() {
    let src = "a".repeat(5000);
    let s: String = measure!("5000 ASCII chars .chars().map(..).collect::<String>()", { src.chars().map(|c| c.to_ascii_uppercase()).collect() });
    println!("chars size_hint for 5000 bytes: {:?}", src.chars().size_hint());
    let t: String = measure!("src.to_ascii_uppercase()", { src.to_ascii_uppercase() });
    black_box((s, t));
}
```
`mem/m5b_zeroed.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
use std::time::Instant;
fn main() {
    let n = 1usize << 28; // 256 MiB of u8
    for round in 1..=3 {
        let t = Instant::now(); let z = measure!(format!("round {round}: vec![0u8; n]"), { vec![0u8; n] }); let dz = t.elapsed(); black_box(&z);
        let t = Instant::now(); let o = measure!(format!("round {round}: vec![1u8; n]"), { vec![1u8; n] }); let d1 = t.elapsed(); black_box(&o);
        let t = Instant::now(); let p = measure!(format!("round {round}: with_capacity(n) + push(0) loop"), { let mut v = Vec::with_capacity(n); for _ in 0..n { v.push(black_box(0u8)); } v }); let dp = t.elapsed(); black_box(&p);
        let t = Instant::now(); let s: u64 = z.iter().map(|&x| x as u64).sum(); let dt = t.elapsed(); black_box(s);
        println!("  times: vec![0;n] {:?} | vec![1;n] {:?} | push loop {:?} | first full read of vec![0;n] {:?}", dz, d1, dp, dt);
        drop((z, o, p));
    }
}
```
`mem/m6_shared_str.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
use std::mem::size_of;
use std::rc::Rc;
use std::sync::Arc;
fn main() {
    println!("size_of: String={} Box<str>={} Arc<str>={} Rc<str>={} Option<Arc<str>>={} &str={} Vec<u8>={} Box<[u8]>={} Arc<String>={}",
        size_of::<String>(), size_of::<Box<str>>(), size_of::<Arc<str>>(), size_of::<Rc<str>>(), size_of::<Option<Arc<str>>>(), size_of::<&str>(), size_of::<Vec<u8>>(), size_of::<Box<[u8]>>(), size_of::<Arc<String>>());
    let name = String::from("customer-region-eu-west-1");
    let b = counts();
    let v: Vec<String> = (0..1000).map(|_| name.clone()).collect();
    report("1000 clones of a String into a Vec<String>", b);
    let shared: Arc<str> = Arc::from(name.as_str());
    let b = counts();
    let w: Vec<Arc<str>> = (0..1000).map(|_| Arc::clone(&shared)).collect();
    report("1000 clones of an Arc<str> into a Vec<Arc<str>>", b);
    println!("  Arc::strong_count = {}", Arc::strong_count(&shared));
    let b = counts();
    let boxed: Box<str> = name.clone().into_boxed_str();
    report("String::clone().into_boxed_str()", b);
    let mut s = String::with_capacity(100); s.push_str("abc");
    let b = counts();
    let bs: Box<str> = s.into_boxed_str();
    report("into_boxed_str() of len 3, capacity 100 (shrinks)", b);
    black_box((v, w, boxed, bs));
}
```
`mem/m7_large_variant.rs`:
```rust
use std::mem::size_of;
#[allow(dead_code)]
enum Msg { Ping, Ack(u32), Frame([u8; 1024]) }
#[allow(dead_code)]
enum MsgBoxed { Ping, Ack(u32), Frame(Box<[u8; 1024]>) }
fn main() {
    println!("size_of::<Msg>() = {}", size_of::<Msg>());
    println!("size_of::<MsgBoxed>() = {}", size_of::<MsgBoxed>());
    let v: Vec<Msg> = (0..1000).map(|i| Msg::Ack(i)).collect();
    let w: Vec<MsgBoxed> = (0..1000).map(|i| MsgBoxed::Ack(i)).collect();
    println!("1000 Ack messages: Vec<Msg> buffer = {} bytes, Vec<MsgBoxed> buffer = {} bytes", v.capacity() * size_of::<Msg>(), w.capacity() * size_of::<MsgBoxed>());
}
```
`mem/m8b_sort_allocs.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
fn data(n: usize) -> Vec<u64> { let mut x = 0x9E3779B97F4A7C15u64; (0..n).map(|_| { x ^= x << 13; x ^= x >> 7; x ^= x << 17; x }).collect() }
fn main() {
    for &n in &[20usize, 21, 1_000, 100_000, 1_000_000, 2_000_000, 10_000_000] {
        let mut v = data(n); measure!(format!("u64  sort()          n={n}"), { v.sort() }); black_box(&v);
        let mut v = data(n); measure!(format!("u64  sort_unstable() n={n}"), { v.sort_unstable() }); black_box(&v);
    }
    let mut v: Vec<[u64; 4]> = data(1_000_000).into_iter().map(|x| [x, 0, 0, 0]).collect();
    measure!("[u64;4] sort() n=1000000 (32-byte elements)", { v.sort() }); black_box(&v);
    let mut v = data(1_000_000); measure!("u64 sort_by_key(|x| x % 1000) n=1000000", { v.sort_by_key(|x| x % 1000) });
    let mut v = data(1_000_000); measure!("u64 sort_by_cached_key(|x| (x % 1000).to_string()) n=1000000", { v.sort_by_cached_key(|x| (x % 1000).to_string()) });
    black_box(v);
}
```
`mem/m9b_to_string.rs`:
```rust
include!("count_alloc.rs");
use std::hint::black_box;
use std::time::Instant;
#[inline(never)] #[unsafe(no_mangle)] pub fn via_to_string(s: &str) -> String { s.to_string() }
#[inline(never)] #[unsafe(no_mangle)] pub fn via_to_owned(s: &str) -> String { s.to_owned() }
#[inline(never)] #[unsafe(no_mangle)] pub fn via_ref_ref(s: &&str) -> String { s.to_string() }
#[inline(never)] #[unsafe(no_mangle)] pub fn via_ref_ref_ref(s: &&&str) -> String { s.to_string() }
#[inline(never)] #[unsafe(no_mangle)] pub fn via_format(s: &str) -> String { format!("{s}") }
#[inline(never)] #[unsafe(no_mangle)] pub fn via_display_u32(x: u32) -> String { x.to_string() }
fn main() {
    let w: &str = "alpha-bravo-charlie";
    let n = 5_000_000u32;
    for round in 1..=3 {
        let t = Instant::now(); measure!(format!("r{round} s.to_string() s:&str x{n}"), { for _ in 0..n { black_box(via_to_string(black_box(w))); } }); println!("   {:.1} ns/call", t.elapsed().as_nanos() as f64 / n as f64);
        let t = Instant::now(); measure!(format!("r{round} s.to_owned()  s:&str x{n}"), { for _ in 0..n { black_box(via_to_owned(black_box(w))); } }); println!("   {:.1} ns/call", t.elapsed().as_nanos() as f64 / n as f64);
        let t = Instant::now(); measure!(format!("r{round} s.to_string() s:&&str x{n}"), { for _ in 0..n { black_box(via_ref_ref(black_box(&w))); } }); println!("   {:.1} ns/call", t.elapsed().as_nanos() as f64 / n as f64);
        let ww = &w;
        let t = Instant::now(); measure!(format!("r{round} s.to_string() s:&&&str x{n}"), { for _ in 0..n { black_box(via_ref_ref_ref(black_box(&ww))); } }); println!("   {:.1} ns/call", t.elapsed().as_nanos() as f64 / n as f64);
        let t = Instant::now(); measure!(format!("r{round} format!(\"{{s}}\") s:&str x{n}"), { for _ in 0..n { black_box(via_format(black_box(w))); } }); println!("   {:.1} ns/call", t.elapsed().as_nanos() as f64 / n as f64);
    }
}
```
`mem/asm_check.sh`:
```sh
set -e
rustc --edition 2024 -O --crate-type=lib --emit=asm -o /tmp/m9.s m9b_to_string.rs 2>/dev/null
for fn in via_to_string via_to_owned via_ref_ref via_ref_ref_ref via_format; do
  body=$(awk -v f="$fn:" '$1==f {p=1; next} p && /\.cfi_endproc/ {exit} p {print}' /tmp/m9.s)
  n=$(printf '%s\n' "$body" | grep -cE '^\s+[a-z]+(\s|$)' || true)
  calls=$(printf '%s\n' "$body" | grep -E '^\s+bl?\s' | awk '{print $2}' | sed 's/^_//' | tr '\n' ' ')
  echo "$fn: $n instruction lines; calls: $calls"
done
```
`mem/lints_mem.rs`:
```rust
#![warn(clippy::pedantic, clippy::restriction)]
#![allow(clippy::blanket_clippy_restriction_lints, clippy::missing_docs_in_private_items, clippy::print_stdout, clippy::use_debug, clippy::default_numeric_fallback, clippy::arithmetic_side_effects, clippy::implicit_return, clippy::single_call_fn, clippy::min_ident_chars, clippy::missing_trait_methods, clippy::std_instead_of_core, clippy::std_instead_of_alloc, clippy::shadow_reuse, clippy::shadow_unrelated, clippy::question_mark_used, clippy::absolute_paths, clippy::unwrap_used, clippy::let_underscore_must_use, clippy::let_underscore_untyped, clippy::as_conversions, clippy::indexing_slicing)]
use std::fmt::Write as _;
#[allow(dead_code)]
enum Msg { Ping, Ack(u32), Frame([u8; 1024]) }
fn main() {
    let src = vec![String::from("a"); 3];
    let mut dst = vec![String::new()];
    dst = src.clone();
    let mut out = String::new();
    out.push_str(&format!("{}", 1));
    let _ = write!(out, "{}", 2);
    let words = vec!["x", "y"];
    let owned: Vec<String> = words.iter().map(|w| w.to_string()).collect();
    let s = "abc";
    let t = format!("{}", s);
    let u = s.to_string();
    println!("{dst:?}{out}{owned:?}{t}{u}{}", std::mem::size_of::<Msg>());
}
```
`mem/its.rs`:
```rust
#![warn(clippy::inefficient_to_string)]
fn main() { let words = vec!["x", "y"]; let v: Vec<String> = words.iter().map(|w| w.to_string()).collect(); let r: &&str = &"z"; let s = r.to_string(); println!("{v:?}{s}"); }
```
`mem/run_mem_final.sh`:
```sh
set -u
cd /lab
for f in m1_clone_from m2_format_push m3_retain_collect m4_collect_hint m4b_chars m6_shared_str m7_large_variant m8b_sort_allocs m9b_to_string m5b_zeroed; do
  echo "=== $f"; rustc --edition 2024 -O -o /tmp/$f $f.rs 2>&1 | grep -E "^(warning|error)" ; /tmp/$f
done
echo "=== asm_check (release, aarch64)"; sh asm_check.sh
echo "=== clippy-driver lints_mem.rs"; clippy-driver --edition 2024 lints_mem.rs -o /tmp/l 2>&1 | grep -E "^warning: (assigning|.format!|useless use of .format|.to_string|large size)|implied by|on by default" | grep -B1 -E "assigning_clones|format_push_string|useless_format|str_to_string|large_enum_variant" | grep -v "^--"
echo "=== clippy-driver its.rs with #![warn(clippy::inefficient_to_string)]"; clippy-driver --edition 2024 its.rs -o /tmp/its 2>&1 | grep -E "^warning"
```
</details>

<details><summary>Memory output, final run (`docker run --rm -v "$PWD:/lab" -w /lab rustlab-bp:1 sh run_mem_final.sh`)</summary>

Compiled as listed, `m1`, `m2`, `m3`, `m4` and `m6` (which use `report`, not `measure!`) also print `warning: unused macro definition: measure` and `warning: 1 warning emitted`, and `run_mem_final.sh` keeps those lines; they are not in the output below. A re-run of the files as listed matched every other count, message and assembly line ✅[^rerun].

```text
 7:10  up 2 days, 22:06, 1 user, load averages: 6.29 5.06 4.02
=== m1_clone_from
Vec<String>: dst = src.clone(), 100 times                  alloc=100100  realloc=0     alloc_zeroed=0   bytes=4000000
Vec<String>: dst.clone_from(&src), 100 times               alloc=1001    realloc=0     alloc_zeroed=0   bytes=40000
String 4 KiB: t = s.clone(), 100 times                     alloc=100     realloc=0     alloc_zeroed=0   bytes=409600
String 4 KiB: t.clone_from(&s), 100 times                  alloc=1       realloc=0     alloc_zeroed=0   bytes=4096
&str 4 KiB: s.clone_into(&mut t), 100 times                alloc=0       realloc=0     alloc_zeroed=0   bytes=0
=== m2_format_push
push_str(&format!(..)) x1000 into a pre-sized String       alloc=1000    realloc=0     alloc_zeroed=0   bytes=8000
write!(out, ..) x1000 into a pre-sized String              alloc=0       realloc=0     alloc_zeroed=0   bytes=0
1000 x to_string() + join(",")                             alloc=1002    realloc=0     alloc_zeroed=0   bytes=30779
=== m3_retain_collect
v.retain(|x| x % 3 == 0)                                   alloc=0       realloc=0     alloc_zeroed=0   bytes=0
  len=33334 capacity=100000
v.into_iter().filter(..).collect::<Vec<u64>>()             alloc=0       realloc=0     alloc_zeroed=0   bytes=0
  len=33334 capacity=100000
v.iter().filter(..).copied().collect::<Vec<u64>>()         alloc=1       realloc=14    alloc_zeroed=0   bytes=32
  len=33334 capacity=65536
Vec<u64> into_iter().map(as u32).collect::<Vec<u32>>()     alloc=1       realloc=0     alloc_zeroed=0   bytes=400000
  len=100000 capacity=100000
into_iter().filter(keeps 0.1%).collect()                   alloc=0       realloc=0     alloc_zeroed=0   bytes=0
  len=100 capacity=100000 (bytes held: 800000)
  then shrink_to_fit()                                     alloc=0       realloc=1     alloc_zeroed=0   bytes=0
  len=100 capacity=100
=== m4_collect_hint
(0..n).map(..).collect()           exact size_hint         alloc=1       realloc=0     alloc_zeroed=0   bytes=40000
(0..n).filter(..).collect()        lower bound 0           alloc=1       realloc=11    alloc_zeroed=0   bytes=16
with_capacity(n) + extend(filter)                          alloc=1       realloc=0     alloc_zeroed=0   bytes=40000
(0..n).flat_map(|x| [x, x]).collect()                      alloc=1       realloc=0     alloc_zeroed=0   bytes=80000
size_hints: map=(10000, Some(10000)) filter=(0, Some(10000)) flat_map=(20000, Some(20000))
=== m4b_chars
5000 ASCII chars .chars().map(..).collect::<String>()      alloc=1       realloc=2     alloc_zeroed=0   bytes=1250
chars size_hint for 5000 bytes: (1250, Some(5000))
src.to_ascii_uppercase()                                   alloc=1       realloc=0     alloc_zeroed=0   bytes=5000
=== m6_shared_str
size_of: String=24 Box<str>=16 Arc<str>=16 Rc<str>=16 Option<Arc<str>>=16 &str=16 Vec<u8>=24 Box<[u8]>=16 Arc<String>=8
1000 clones of a String into a Vec<String>                 alloc=1001    realloc=0     alloc_zeroed=0   bytes=49000
1000 clones of an Arc<str> into a Vec<Arc<str>>            alloc=1       realloc=0     alloc_zeroed=0   bytes=16000
  Arc::strong_count = 1001
String::clone().into_boxed_str()                           alloc=1       realloc=0     alloc_zeroed=0   bytes=25
into_boxed_str() of len 3, capacity 100 (shrinks)          alloc=0       realloc=1     alloc_zeroed=0   bytes=0
=== m7_large_variant
size_of::<Msg>() = 1028
size_of::<MsgBoxed>() = 16
1000 Ack messages: Vec<Msg> buffer = 1028000 bytes, Vec<MsgBoxed> buffer = 16000 bytes
=== m8b_sort_allocs
u64  sort()          n=20                                  alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort_unstable() n=20                                  alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort()          n=21                                  alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort_unstable() n=21                                  alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort()          n=1000                                alloc=1       realloc=0     alloc_zeroed=0   bytes=8000
u64  sort_unstable() n=1000                                alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort()          n=100000                              alloc=1       realloc=0     alloc_zeroed=0   bytes=800000
u64  sort_unstable() n=100000                              alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort()          n=1000000                             alloc=1       realloc=0     alloc_zeroed=0   bytes=8000000
u64  sort_unstable() n=1000000                             alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort()          n=2000000                             alloc=1       realloc=0     alloc_zeroed=0   bytes=8000000
u64  sort_unstable() n=2000000                             alloc=0       realloc=0     alloc_zeroed=0   bytes=0
u64  sort()          n=10000000                            alloc=1       realloc=0     alloc_zeroed=0   bytes=40000000
u64  sort_unstable() n=10000000                            alloc=0       realloc=0     alloc_zeroed=0   bytes=0
[u64;4] sort() n=1000000 (32-byte elements)                alloc=1       realloc=0     alloc_zeroed=0   bytes=16000000
u64 sort_by_key(|x| x % 1000) n=1000000                    alloc=1       realloc=0     alloc_zeroed=0   bytes=8000000
u64 sort_by_cached_key(|x| (x % 1000).to_string()) n=1000000 alloc=1000001 realloc=0     alloc_zeroed=0   bytes=34889948
=== m9b_to_string
r1 s.to_string() s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   19.4 ns/call
r1 s.to_owned()  s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   18.0 ns/call
r1 s.to_string() s:&&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   11.2 ns/call
r1 s.to_string() s:&&&str x5000000                         alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   14.8 ns/call
r1 format!("{s}") s:&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   40.7 ns/call
r2 s.to_string() s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   63.5 ns/call
r2 s.to_owned()  s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   28.2 ns/call
r2 s.to_string() s:&&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   63.5 ns/call
r2 s.to_string() s:&&&str x5000000                         alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   15.0 ns/call
r2 format!("{s}") s:&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   33.7 ns/call
r3 s.to_string() s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   32.0 ns/call
r3 s.to_owned()  s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   20.7 ns/call
r3 s.to_string() s:&&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   27.1 ns/call
r3 s.to_string() s:&&&str x5000000                         alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   35.4 ns/call
r3 format!("{s}") s:&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   90.8 ns/call
=== m5b_zeroed
round 1: vec![0u8; n]                                      alloc=0       realloc=0     alloc_zeroed=1   bytes=268435456
round 1: vec![1u8; n]                                      alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
round 1: with_capacity(n) + push(0) loop                   alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
  times: vec![0;n] 121.542µs | vec![1;n] 1.102785981s | push loop 1.955602239s | first full read of vec![0;n] 51.618859ms
round 2: vec![0u8; n]                                      alloc=0       realloc=0     alloc_zeroed=1   bytes=268435456
round 2: vec![1u8; n]                                      alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
round 2: with_capacity(n) + push(0) loop                   alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
  times: vec![0;n] 147.417µs | vec![1;n] 285.144187ms | push loop 1.488068081s | first full read of vec![0;n] 190.565751ms
round 3: vec![0u8; n]                                      alloc=0       realloc=0     alloc_zeroed=1   bytes=268435456
round 3: vec![1u8; n]                                      alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
round 3: with_capacity(n) + push(0) loop                   alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
  times: vec![0;n] 156.293µs | vec![1;n] 270.243714ms | push loop 1.107508831s | first full read of vec![0;n] 37.041888ms
=== asm_check (release, aarch64)
via_to_string: 0 instruction lines; calls: 
via_to_owned: 40 instruction lines; calls: RNvCs5WqGp7zLRnA_7___rustc35___rust_no_alloc_shim_is_unstable_v2 _aarch64_ldadd8_relax _aarch64_ldadd8_relax malloc memcpy .LBB13_5 RNvNtCseXacos5ZgoL_5alloc7raw_vec12handle_error 
via_ref_ref: 40 instruction lines; calls: RNvCs5WqGp7zLRnA_7___rustc35___rust_no_alloc_shim_is_unstable_v2 _aarch64_ldadd8_relax _aarch64_ldadd8_relax malloc memcpy .LBB11_5 RNvNtCseXacos5ZgoL_5alloc7raw_vec12handle_error 
via_ref_ref_ref: 41 instruction lines; calls: RNvCs5WqGp7zLRnA_7___rustc35___rust_no_alloc_shim_is_unstable_v2 _aarch64_ldadd8_relax _aarch64_ldadd8_relax malloc memcpy .LBB12_5 RNvNtCseXacos5ZgoL_5alloc7raw_vec12handle_error 
via_format: 15 instruction lines; calls: RNvNvNtCseXacos5ZgoL_5alloc3fmt6format12format_inner 
=== clippy-driver lints_mem.rs
warning: large size difference between variants
  = note: `#[warn(clippy::large_enum_variant)]` on by default
warning: assigning the result of `Clone::clone()` may be inefficient
  = note: `#[warn(clippy::assigning_clones)]` implied by `#[warn(clippy::pedantic)]`
warning: `format!(..)` appended to existing `String`
   = note: `#[warn(clippy::format_push_string)]` implied by `#[warn(clippy::pedantic)]`
warning: useless use of `format!`
   = note: `#[warn(clippy::useless_format)]` on by default
warning: `to_string()` called on a `&str`
   = note: `#[warn(clippy::str_to_string)]` implied by `#[warn(clippy::restriction)]`
=== clippy-driver its.rs with #![warn(clippy::inefficient_to_string)]
warning: useless use of `vec!`
 7:10  up 2 days, 22:06, 1 user, load averages: 11.66 6.28 4.48
```

Second run of M5 and M9, under a lower load:

```text
=== m5b_zeroed
round 1: vec![0u8; n]                                      alloc=0       realloc=0     alloc_zeroed=1   bytes=268435456
round 1: vec![1u8; n]                                      alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
round 1: with_capacity(n) + push(0) loop                   alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
  times: vec![0;n] 22.042µs | vec![1;n] 53.828621ms | push loop 643.96669ms | first full read of vec![0;n] 32.705391ms
round 2: vec![0u8; n]                                      alloc=0       realloc=0     alloc_zeroed=1   bytes=268435456
round 2: vec![1u8; n]                                      alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
round 2: with_capacity(n) + push(0) loop                   alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
  times: vec![0;n] 69.376µs | vec![1;n] 36.1211ms | push loop 761.597303ms | first full read of vec![0;n] 54.997982ms
round 3: vec![0u8; n]                                      alloc=0       realloc=0     alloc_zeroed=1   bytes=268435456
round 3: vec![1u8; n]                                      alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
round 3: with_capacity(n) + push(0) loop                   alloc=1       realloc=0     alloc_zeroed=0   bytes=268435456
  times: vec![0;n] 112.253µs | vec![1;n] 48.631784ms | push loop 777.492654ms | first full read of vec![0;n] 38.268778ms
=== m9b_to_string
r1 s.to_string() s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   10.1 ns/call
r1 s.to_owned()  s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   11.2 ns/call
r1 s.to_string() s:&&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   10.7 ns/call
r1 s.to_string() s:&&&str x5000000                         alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   11.2 ns/call
r1 format!("{s}") s:&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   21.4 ns/call
r2 s.to_string() s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   13.7 ns/call
r2 s.to_owned()  s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   14.0 ns/call
r2 s.to_string() s:&&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   11.8 ns/call
r2 s.to_string() s:&&&str x5000000                         alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   10.4 ns/call
r2 format!("{s}") s:&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   20.4 ns/call
r3 s.to_string() s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   10.0 ns/call
r3 s.to_owned()  s:&str x5000000                           alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   10.3 ns/call
r3 s.to_string() s:&&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   10.2 ns/call
r3 s.to_string() s:&&&str x5000000                         alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   9.7 ns/call
r3 format!("{s}") s:&str x5000000                          alloc=5000000 realloc=0     alloc_zeroed=0   bytes=95000000
   21.1 ns/call
 0:58  up 2 days, 15:54, 1 user, load averages: 5.94 6.52 6.06
```

The two `via_` symbols in the assembly of `m9b_to_string.rs` (`grep -n` on the `.s` file):

```text
735:	.globl	via_to_owned
828:	.globl	via_to_string
830:via_to_string = via_to_owned
```
</details>

### 4.2 Files, I/O and processes

| # | Question | Result ✅[^lab] |
|---|---|---|
| I1 | 100,000 lines to stdout | `println!`: 100,000 `write` calls whether stdout was a file or a pipe (113 ms to a file); `io::stdout().lock()` plus `writeln!`: also 100,000; `BufWriter::new(io::stdout().lock())`: 193 calls, 5.1 ms to a file and 3.4 ms to a pipe |
| I2 | Writing through a `BufWriter` to a full device (`/dev/full`) | `write_all` returned `Ok(())`; dropping the writer lost the error silently; `flush()` returned `Err(StorageFull)`; `into_inner()` returned the error too. An unbuffered `File::write_all` failed at once |
| I3 | Reading 1 MiB one byte at a time | `File::bytes()`: 1,048,581 `read` calls, 270 to 296 ms; `BufReader<File>::bytes()`: 133 calls, 2.9 to 3.2 ms |
| I4 | Reading a whole 1 MiB file | `fs::read`, `fs::read_to_string` and `File` plus `read_to_end` into an empty `Vec`: 1 exact allocation of 1,048,576 bytes and 6 counted reads; wrapping the file in `BufReader` first added an 8 KiB buffer (2 allocations, same reads); a reader that hides the file size (`take(u64::MAX)`) needed 16 reallocations and 21 reads |
| I5 | `writeln!(file, "record {i}")` 200 times on an unbuffered `File` | 601 `write` calls under `strace` in every mode: 600 for the records, one per piece of the format string (`"record "`, the number, `"\n"`), and one for the program's final `println!` |
| I6 | 200 records, each followed by `flush`, `sync_data` or `sync_all` | `flush`: 0.6 ms, no `fsync` at all; `sync_data`: 200 `fdatasync`, 406 ms; `sync_all`: 200 `fsync`, 246 ms (overlay file system inside the virtual machine) |
| I7 | Replacing a 64 KiB file 2,000 times while another thread reads it | `fs::write` in place: 18,930 of 22,909 reads saw a partial or empty file; write to a temporary file in the same folder, then `fs::rename`: 0 of 20,328 |
| I8 | Two threads racing to create the same lock file, 5,000 rounds | `if !p.exists() { File::create(p) }`: both believed they had created it in 2,627 rounds; `OpenOptions::create_new(true)`: 0, and the loser gets `ErrorKind::AlreadyExists` |
| I9 | Copying 64 MiB between files | `io::copy`: 2 `copy_file_range` calls (plus 4 reads and 1 write); a manual 8 KiB loop: 8,197 reads and 8,193 writes |
| I10 | Exit codes and missing programs | `Command::new("false").status()`: `Ok(ExitStatus(unix_wait_status(256)))`, `success()` false; a missing program: `Err(NotFound)`; `output()` of `exit 3`: `Ok` with `code() == Some(3)` and both streams captured |
| I11 | Dropping a `Child` without waiting | After 300 ms the child was in state `Z` (zombie); after `wait()` its `/proc` entry was gone |
| I12 | Killing the whole virtual machine while a writer replaces a 64 KiB file in a loop, then booting it again (x86-64: a QEMU guest, ext4 with its defaults; 15 kills per form) | In place (`fs::write`): 6 of 15 files torn (empty, or 65,536 zero bytes), the other 9 back at version 0; temporary file plus `rename` with no `sync_all`: 1 of 15 torn (65,536 zero bytes), 6 back at version 0, 8 at a later version; the RB-I7 recipe: 15 of 15 intact, 14 at the last version it had reported durable and 1 at the version after it ✅[^x64] |

The I1 result goes past the docs: the `Stdout` page promises line buffering for a terminal and is silent about other targets ✅[^stdout], and in this build stdout stayed line-buffered for a file and a pipe too ✅[^lab], as the source predicts: it wraps stdout in a `LineWriter` for every target, under a FIXME saying the choice should depend on whether stdout is a terminal ✅[^stdio-src]. Locking stdout once did not reduce the system calls (113.2 against 112.8 ms to a file, 36.3 against 27.9 ms to a pipe); the Performance Book notes that `println!` locks stdout on every call and recommends both locking and buffering ✅[^perf-io].

**I12, the crash test (x86-64).** I7 shows what a concurrent reader sees. Whether the two `sync_all` calls of the RB-I7 recipe matter shows only when the machine dies, not just the process, and killing a container does not show it, because the kernel and its page cache live on. So the writer, `i12_crash_replace`, ran as the init program of a QEMU virtual machine (emulated with TCG, because the WSL 2 VM offers no `/dev/kvm`; guest kernel Ubuntu 6.8.0-151, 256 MiB, ext4 mounted "r/w with ordered data mode" on a virtio disk image), and the host sent `SIGKILL` to the QEMU process 1 to 4 s (10 kills per form) or 6 to 12 s (5 kills per form) after the writer started; a second boot of the same disk image checked the file. Every check boot printed `EXT4-fs (vda): recovery complete`, the journal replay of a file system that was not unmounted ✅[^x64].

ext4 commits its journal at least every 5 s by default ✅[^ext4], and the in-place and plain-`rename` writers never asked for more, so most of the early kills found version 0, the file as it was before the writer started (9 of 10 in place, 6 of 10 with `rename`) ✅[^x64]. In place, a commit could carry the truncation without the data written after it: an empty or zero-filled file, in all 5 of the later kills ✅[^x64]. ext4's `auto_da_alloc`, on by default, detects replace-via-rename and, in `data=ordered` mode, writes the new file's data blocks before the rename is committed ✅[^ext4]; 14 of the 15 plain renames came back intact, but one later kill still returned 65,536 zero bytes ✅[^x64]. Only the recipe never returned a torn file, nor a version older than the last one it had reported as saved ✅[^x64].

What the kill models: it ends the guest's kernel and loses its page cache, as a kernel panic or a hard reset would. The disk image is a file on a host that keeps running, so whatever QEMU had already written to it survives, and a disk that loses its own volatile write cache in a power cut is not modelled.

**`wsl --terminate` is not a VM kill.** WSL 2 runs its distributions as containers inside one managed VM ✅[^wsl-arch]; `wsl --terminate <name>` stops one distribution, and only `wsl --shutdown` stops the VM, with every distribution in it ✅[^wsl-cmd], which here would also have stopped Docker Desktop's engine and the other work on the machine. As a comparison, it was run on a dedicated distribution imported from `debian:trixie-slim` (ext4 on its own virtual disk; 5 terminations per form, 1 to 4 s after the writer started), the kernel log showed `EXT4-fs (sdg): unmounting filesystem` and a later mount with no journal recovery in each of the 9 trials where it was captured: a clean unmount, which writes the page cache out ✅[^x64]. The results are those of a killed process: in place, 4 of 5 files empty and 1 intact; plain `rename` 5 of 5 intact at a recent version; the recipe 5 of 5 intact at the last version it reported durable or the one after ✅[^x64]. `--terminate` therefore tests what a killed process leaves behind, not what a crash loses.

**I7 and the RB-I7 recipe natively on Windows (NTFS).** The same x86-64 machine, later on 2026-12-02, ran the programs as Windows programs (`x86_64-pc-windows-msvc`, rustc 1.100.0) on an NTFS volume, labelled "Windows 11 x64 native (Smart App Control off)" ✅[^win]. Earlier that day only the Linux runs above were made, because Smart App Control was on and blocked locally built programs; it was off for these runs.

What the recipe's calls map to. The `rename` docs say it corresponds to `MoveFileExW` with a fallback to `SetFileInformationByHandle` on Windows ✅[^rename]. In the 1.100.0 source, `rename` calls `MoveFileExW` with `MOVEFILE_REPLACE_EXISTING` only (no `MOVEFILE_WRITE_THROUGH`); only when that fails with `ERROR_ACCESS_DENIED` does it open the source with `DELETE` access and call `SetFileInformationByHandle` with `FileRenameInfoEx` and the flags `FILE_RENAME_FLAG_REPLACE_IF_EXISTS | FILE_RENAME_FLAG_POSIX_SEMANTICS` ✅[^win-fs-src]. `MOVEFILE_REPLACE_EXISTING` replaces the target's contents with the source's, and the guarantee stated for `MOVEFILE_WRITE_THROUGH` is worded for a move done as a copy and delete ✅[^movefileex]. `sync_all` and `sync_data` both call `FlushFileBuffers` ✅[^win-fs-src], which needs a handle with `GENERIC_WRITE` access ✅[^flushfilebuffers]; opening a folder needs `FILE_FLAG_BACKUP_SEMANTICS` ✅[^createfile], which `File::open` does not add, and std opens files with `FILE_SHARE_READ | FILE_SHARE_WRITE | FILE_SHARE_DELETE` by default ✅[^win-fs-src].

| Check (Windows 11 x64 native, Smart App Control off) | Result ✅[^win] |
|---|---|
| I7: 2,000 replacements of a 64 KiB file while another thread reads it, three runs per form | `fs::write` in place: 61 of 210, 162 of 473 and 118 of 241 reads torn; temporary file plus `rename`: 0 of 154, 0 of 271 and 0 of 150; no read failed to open the file in either form. The reader finished about 100 times fewer reads than on arm64 Linux (20,328 to 22,909); the cause was not measured |
| The recipe's last step as written, `File::open(dir)?.sync_all()` (`i12_crash_replace init`) | `File::open` on the folder: `Err`, "Access is denied. (os error 5)", kind `PermissionDenied`; the program panicked there (exit 101) after the `rename` had completed, and `check` found `INTACT gen=0` |
| The folder opened with `OpenOptionsExt::custom_flags(FILE_FLAG_BACKUP_SEMANTICS)` | Read access: opened, then `sync_all` returned `Err` "Access is denied. (os error 5)"; read and write access: opened, and `sync_all` returned `Ok` |
| Replacing a file that another handle (opened by `File::open`) still holds | `MoveFileExW(tmp, target, MOVEFILE_REPLACE_EXISTING)` called directly: failed, "Access is denied. (os error 5)"; `std::fs::rename`: `Ok`, through the fallback; the target then read the new version, and the handle opened before the replacement still read the old one |

So the recipe needs one change on Windows: the folder sync must open the folder with `FILE_FLAG_BACKUP_SEMANTICS` and write access, or skip that step. Whether flushing a folder handle makes a rename durable on NTFS is not documented: the `FlushFileBuffers` page covers files and volume handles (a volume flush needs administrator rights) and says nothing about folders ✅[^flushfilebuffers].

**No crash test on Windows.** Killing the host was ruled out. Hyper-V is enabled on the machine (`Microsoft-Hyper-V-All` enabled, the `vmms` service running), and `Stop-VM -TurnOff` is equivalent to disconnecting a virtual machine's power ✅[^stop-vm], so a Windows guest with an NTFS disk could be killed the way the QEMU guest was. It was not run, for three reasons ✅[^win]:
- No Windows guest image is on the machine. Making one means downloading a Windows installation image and accepting its licence terms, which the machine's owner decides.
- Creating, starting and turning off virtual machines needs administrator rights: `Get-VM` in the unelevated shell failed with "You do not have the required permission to complete this task", and the user is not in the Hyper-V Administrators group.
- A Linux guest reading an NTFS disk would test Linux's NTFS driver, not Windows'.

<details><summary>I/O and process programs</summary>

`io/` also holds a copy of `mem/count_alloc.rs`, which `i4_read_whole.rs` includes.

`io/i1_stdout.rs`:
```rust
include!("procio.rs");
use std::io::{self, BufWriter, Write};
use std::time::Instant;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let n = 100_000;
    let (_, w0) = procio();
    let t = Instant::now();
    match mode.as_str() {
        "println" => for i in 0..n { println!("line {i}"); },
        "lock" => { let mut out = io::stdout().lock(); for i in 0..n { writeln!(out, "line {i}").unwrap(); } }
        "bufwriter" => { let mut out = BufWriter::new(io::stdout().lock()); for i in 0..n { writeln!(out, "line {i}").unwrap(); } out.flush().unwrap(); }
        _ => unreachable!(),
    }
    let el = t.elapsed();
    let (_, w1) = procio();
    eprintln!("{mode:<10} {n} lines: write syscalls = {:>6}, time = {:?}", w1 - w0, el);
}
```
`io/i2_devfull.rs`:
```rust
use std::fs::OpenOptions;
use std::io::{BufWriter, Write};
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let f = OpenOptions::new().write(true).open("/dev/full").unwrap();
    match mode.as_str() {
        "unbuffered" => { let mut f = f; println!("File::write_all -> {:?}", f.write_all(b"hello\n")); }
        "drop" => { let mut w = BufWriter::new(f); println!("BufWriter::write_all -> {:?}", w.write_all(b"hello\n")); drop(w); println!("dropped the BufWriter: no error reported"); }
        "flush" => { let mut w = BufWriter::new(f); println!("BufWriter::write_all -> {:?}", w.write_all(b"hello\n")); println!("flush -> {:?}", w.flush()); }
        "into_inner" => { let mut w = BufWriter::new(f); w.write_all(b"hello\n").unwrap(); println!("into_inner -> {:?}", w.into_inner().map(|_| ()).map_err(|e| e.error().to_string())); }
        _ => unreachable!(),
    }
}
```
`io/i3_bufreader.rs`:
```rust
include!("procio.rs");
use std::fs::File;
use std::io::{BufReader, Read};
use std::time::Instant;
fn main() {
    std::fs::write("/tmp/one_mib.bin", vec![7u8; 1 << 20]).unwrap();
    for round in 1..=2 {
        let (r0, _) = procio(); let t = Instant::now();
        let n = File::open("/tmp/one_mib.bin").unwrap().bytes().count();
        let (r1, _) = procio(); println!("round {round}: File::bytes()             {n} bytes: read syscalls = {:>8}, time = {:?}", r1 - r0, t.elapsed());
        let (r0, _) = procio(); let t = Instant::now();
        let n = BufReader::new(File::open("/tmp/one_mib.bin").unwrap()).bytes().count();
        let (r1, _) = procio(); println!("round {round}: BufReader<File>::bytes()  {n} bytes: read syscalls = {:>8}, time = {:?}", r1 - r0, t.elapsed());
    }
}
```
`io/i4_read_whole.rs`:
```rust
include!("count_alloc.rs");
include!("procio.rs");
use std::fs::File;
use std::io::{BufReader, Read};
fn main() {
    std::fs::write("/tmp/one_mib.txt", "x".repeat(1 << 20)).unwrap();
    let (r0, _) = procio(); let v = measure!("fs::read(path)", { std::fs::read("/tmp/one_mib.txt").unwrap() }); let (r1, _) = procio(); println!("  read syscalls = {}, len = {}", r1 - r0, v.len());
    let (r0, _) = procio(); let s = measure!("fs::read_to_string(path)", { std::fs::read_to_string("/tmp/one_mib.txt").unwrap() }); let (r1, _) = procio(); println!("  read syscalls = {}, len = {}", r1 - r0, s.len());
    let (r0, _) = procio(); let w = measure!("File::open + read_to_end(&mut Vec::new())", { let mut b = Vec::new(); File::open("/tmp/one_mib.txt").unwrap().read_to_end(&mut b).unwrap(); b }); let (r1, _) = procio(); println!("  read syscalls = {}, len = {}", r1 - r0, w.len());
    let (r0, _) = procio(); let x = measure!("BufReader::new(File) + read_to_end(&mut Vec::new())", { let mut b = Vec::new(); BufReader::new(File::open("/tmp/one_mib.txt").unwrap()).read_to_end(&mut b).unwrap(); b }); let (r1, _) = procio(); println!("  read syscalls = {}, len = {}", r1 - r0, x.len());
    let (r0, _) = procio(); let y = measure!("io::stdin-like reader without size hint: (&File).take(u64::MAX) + read_to_end", { let mut b = Vec::new(); File::open("/tmp/one_mib.txt").unwrap().take(u64::MAX).read_to_end(&mut b).unwrap(); b }); let (r1, _) = procio(); println!("  read syscalls = {}, len = {}", r1 - r0, y.len());
}
```
`io/i5_sync.rs`:
```rust
use std::fs::File;
use std::io::Write;
use std::time::Instant;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let mut f = File::create("/tmp/journal.log").unwrap();
    let t = Instant::now();
    for i in 0..200 {
        writeln!(f, "record {i}").unwrap();
        match mode.as_str() { "flush" => f.flush().unwrap(), "sync_data" => f.sync_data().unwrap(), "sync_all" => f.sync_all().unwrap(), _ => unreachable!() }
    }
    println!("{mode:<9}: 200 records in {:?}", t.elapsed());
}
```
`io/i6_atomic_write.rs`:
```rust
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering::Relaxed};
use std::sync::Arc;
use std::{fs, thread};
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let dir = "/tmp/atomic"; let _ = fs::remove_dir_all(dir); fs::create_dir_all(dir).unwrap();
    let target = format!("{dir}/config.txt");
    let a = "a".repeat(64 * 1024); let b = "b".repeat(64 * 1024);
    fs::write(&target, &a).unwrap();
    let stop = Arc::new(AtomicBool::new(false));
    let (reads, torn) = (Arc::new(AtomicU64::new(0)), Arc::new(AtomicU64::new(0)));
    let reader = { let (stop, reads, torn, target, a, b) = (stop.clone(), reads.clone(), torn.clone(), target.clone(), a.clone(), b.clone());
        thread::spawn(move || while !stop.load(Relaxed) {
            if let Ok(s) = fs::read_to_string(&target) { reads.fetch_add(1, Relaxed); if s != a && s != b { torn.fetch_add(1, Relaxed); } }
        }) };
    for i in 0..2000 {
        let data = if i % 2 == 0 { &b } else { &a };
        match mode.as_str() {
            "fs_write" => fs::write(&target, data).unwrap(),
            "rename" => { let tmp = format!("{dir}/.config.txt.tmp"); fs::write(&tmp, data).unwrap(); fs::rename(&tmp, &target).unwrap(); }
            _ => unreachable!(),
        }
    }
    stop.store(true, Relaxed); reader.join().unwrap();
    println!("{mode:<8}: 2000 updates, {} reads, {} reads saw a partial or empty file", reads.load(Relaxed), torn.load(Relaxed));
}
```
`io/i7_create_new.rs`:
```rust
use std::fs::{self, File, OpenOptions};
use std::path::Path;
use std::sync::{Arc, Barrier};
use std::thread;
fn try_claim(mode: &str, p: &Path) -> bool {
    match mode {
        "exists_then_create" => { if !p.exists() { File::create(p).is_ok() } else { false } }
        "create_new" => OpenOptions::new().write(true).create_new(true).open(p).is_ok(),
        _ => unreachable!(),
    }
}
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let p = Path::new("/tmp/job.lock");
    let rounds = 5000; let mut double = 0;
    for _ in 0..rounds {
        let _ = fs::remove_file(p);
        let bar = Arc::new(Barrier::new(2));
        let hs: Vec<_> = (0..2).map(|_| { let bar = bar.clone(); let m = mode.clone(); thread::spawn(move || { bar.wait(); try_claim(&m, Path::new("/tmp/job.lock")) }) }).collect();
        let winners = hs.into_iter().map(|h| h.join().unwrap() as u32).sum::<u32>();
        if winners == 2 { double += 1; }
    }
    let e = OpenOptions::new().write(true).create_new(true).open(p).unwrap_err();
    println!("{mode:<18}: {rounds} races, {double} rounds where both threads believed they created the file; create_new on an existing file -> {:?} ({e})", e.kind());
}
```
`io/i8_io_copy.rs`:
```rust
use std::fs::File;
use std::io::{self, Read, Write};
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let mut src = File::open("/tmp/src.bin").unwrap();
    let mut dst = File::create("/tmp/dst.bin").unwrap();
    match mode.as_str() {
        "io_copy" => { let n = io::copy(&mut src, &mut dst).unwrap(); println!("io::copy copied {n} bytes"); }
        "manual_8k" => { let mut buf = [0u8; 8192]; let mut n = 0; loop { let k = src.read(&mut buf).unwrap(); if k == 0 { break; } dst.write_all(&buf[..k]).unwrap(); n += k; } println!("manual 8 KiB loop copied {n} bytes"); }
        _ => unreachable!(),
    }
}
```
`io/i9_command.rs`:
```rust
use std::process::Command;
fn main() {
    let st = Command::new("false").status();
    println!("Command::new(\"false\").status() -> {st:?}; success() = {}", st.as_ref().map(|s| s.success()).unwrap_or(false));
    let missing = Command::new("no-such-program").status();
    println!("Command::new(\"no-such-program\").status() -> {:?}", missing.map_err(|e| e.kind()));
    let out = Command::new("sh").args(["-c", "echo to-stdout; echo to-stderr >&2; exit 3"]).output().unwrap();
    println!("output(): status = {:?}, code = {:?}, stdout = {:?}, stderr = {:?}", out.status, out.status.code(), String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
}
```
`io/i10_zombie.rs`:
```rust
use std::process::Command;
use std::{fs, thread, time::Duration};
fn state(pid: u32) -> String { fs::read_to_string(format!("/proc/{pid}/stat")).map(|s| s.rsplit(')').next().unwrap().split_whitespace().next().unwrap().to_string()).unwrap_or_else(|_| "gone (no /proc entry)".into()) }
fn main() {
    let child = Command::new("true").spawn().unwrap();
    let pid = child.id();
    drop(child);
    thread::sleep(Duration::from_millis(300));
    println!("child {pid} after drop(Child) without wait(): state = {}", state(pid));
    let mut child2 = Command::new("true").spawn().unwrap();
    let pid2 = child2.id();
    let st = child2.wait().unwrap();
    println!("child {pid2} after wait() -> {st}: state = {}", state(pid2));
}
```
`io/run_io.sh`:
```sh
set -u
for f in i1_stdout i2_devfull i3_bufreader i4_read_whole i5_sync i6_atomic_write i7_create_new i8_io_copy i9_command i10_zombie; do rustc --edition 2024 -O -o /tmp/$f $f.rs 2>&1 | grep -E "^error" -A5; done
echo "=== i1 stdout is a regular file"; for m in println lock bufwriter; do /tmp/i1_stdout $m > /tmp/o.txt; done
echo "=== i1 stdout is a pipe"; for m in println lock bufwriter; do /tmp/i1_stdout $m | cat > /dev/null; done
echo "=== i2 /dev/full"; for m in unbuffered drop flush into_inner; do /tmp/i2_devfull $m; echo "exit=$?"; done
echo "=== i3"; /tmp/i3_bufreader
echo "=== i4"; /tmp/i4_read_whole
echo "=== i5"; for m in flush sync_data sync_all; do /tmp/i5_sync $m; strace -f -c -e trace=write,fsync,fdatasync -o /tmp/st.txt /tmp/i5_sync $m >/dev/null; grep -E "fsync|fdatasync|write|total" /tmp/st.txt; done
echo "=== i6"; for m in fs_write rename; do /tmp/i6_atomic_write $m; done
echo "=== i7"; for m in exists_then_create create_new; do /tmp/i7_create_new $m; done
echo "=== i8"; head -c 67108864 /dev/urandom > /tmp/src.bin; for m in io_copy manual_8k; do strace -c -e trace=read,write,copy_file_range,sendfile,splice -o /tmp/st.txt /tmp/i8_io_copy $m; cat /tmp/st.txt; cmp /tmp/src.bin /tmp/dst.bin && echo "copy identical"; done
echo "=== i9"; /tmp/i9_command
echo "=== i10"; /tmp/i10_zombie
echo "=== filesystem of /tmp"; df -hT /tmp | tail -1
```
I12 (x86-64) adds these files. `i12_crash_replace` was built as a static binary, `rustc --edition 2024 -O -C target-feature=+crt-static -o i12_crash_replace i12_crash_replace.rs`, in `rustlab-bp:1`, so that the guest needs no libraries; `crashvm:1` was built from `io/crashvm/Dockerfile`.
`io/i12_crash_replace.rs`:
```rust
// Crash test of the atomic-replace recipe (RB-I7): a writer replaces a 64 KiB file in a loop until the
// machine under it is killed; after the restart, `check` says whether the file is one complete version.
// Writer modes:
//   in_place      fs::write(target)                                         (truncate, then write)
//   rename_nosync fs::write(tmp) + fs::rename(tmp, target)                  (no fsync at all)
//   atomic        write tmp + tmp.sync_all() + rename + dir.sync_all()      (the RB-I7 recipe)
// Every version n is "gen=<n, 10 digits>\n" followed by the byte b'a' + n % 26, 65,536 bytes in all.
// In atomic mode the writer prints "durable <n>" after the directory sync of version n.
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;

const SIZE: usize = 64 * 1024;

fn content(n: u64) -> Vec<u8> {
    let mut v = format!("gen={n:010}\n").into_bytes();
    v.resize(SIZE, b'a' + (n % 26) as u8);
    v
}

fn check(dir: &Path) -> String {
    let leftovers: Vec<String> = fs::read_dir(dir).map(|rd| rd.filter_map(|e| e.ok()).map(|e| e.file_name().to_string_lossy().into_owned()).filter(|n| n != "config.bin").collect()).unwrap_or_default();
    let state = match fs::read(dir.join("config.bin")) {
        Err(e) => format!("MISSING ({e})"),
        Ok(d) if d.len() != SIZE => format!("TORN: length {} of {SIZE}", d.len()),
        Ok(d) => match std::str::from_utf8(&d[..15]).ok().and_then(|h| h.strip_prefix("gen=")).and_then(|h| h.trim_end().parse::<u64>().ok()) {
            Some(n) if d == content(n) => format!("INTACT gen={n}"),
            Some(n) => format!("TORN: header gen={n} but the body does not match"),
            None => format!("TORN: no valid header (first bytes {:?})", String::from_utf8_lossy(&d[..16.min(d.len())])),
        },
    };
    format!("check: {state}; other files in the folder: {leftovers:?}")
}

fn write_atomic(dir: &Path, n: u64, sync: bool) {
    let tmp = dir.join(format!(".config.bin.{}.tmp", std::process::id())); // same folder; one name per writer
    let mut f = File::create(&tmp).unwrap();
    f.write_all(&content(n)).unwrap();
    if sync { f.sync_all().unwrap(); }
    drop(f);
    fs::rename(&tmp, dir.join("config.bin")).unwrap();
    if sync { File::open(dir).unwrap().sync_all().unwrap(); } // makes the rename itself durable
}

fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let dir = std::env::args().nth(2).unwrap();
    let dir = Path::new(&dir);
    match mode.as_str() {
        "check" => println!("{}", check(dir)),
        "init" => { let _ = fs::remove_dir_all(dir); fs::create_dir_all(dir).unwrap(); write_atomic(dir, 0, true); File::open(dir.parent().unwrap()).unwrap().sync_all().unwrap(); println!("init: gen=0 written and synced"); }
        "in_place" | "rename_nosync" | "atomic" => {
            let out = std::io::stdout();
            writeln!(out.lock(), "writer {mode} started").unwrap();
            for n in 1.. {
                match mode.as_str() {
                    "in_place" => fs::write(dir.join("config.bin"), content(n)).unwrap(),
                    "rename_nosync" => write_atomic(dir, n, false),
                    _ => { write_atomic(dir, n, true); writeln!(out.lock(), "durable {n}").unwrap(); }
                }
                if mode != "atomic" && n % 1000 == 0 { writeln!(out.lock(), "written {n}").unwrap(); }
            }
        }
        _ => unreachable!(),
    }
}
```
`io/crashvm/Dockerfile`:
```dockerfile
# crashvm:1 = Ubuntu 24.04 + QEMU (x86-64 system emulator) + an Ubuntu guest kernel + busybox + e2fsprogs.
# Used by the T-77 crash test: a guest VM writes, the host kills the QEMU process (the whole VM), then boots it again.
FROM ubuntu:24.04
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends qemu-system-x86 linux-image-virtual busybox-static e2fsprogs \
 && rm -rf /var/lib/apt/lists/*
```
`io/crashvm/init`:
```sh
#!/bin/busybox sh
# PID 1 of the crash-test guest. crashmode=<writer mode> runs the writer until the VM is killed;
# crashmode=check (the boot after the kill) reports the file and the kernel's ext4 messages, then powers off.
/bin/busybox mount -t proc proc /proc
/bin/busybox mount -t devtmpfs dev /dev 2>/dev/null
MODE=check
for x in $(/bin/busybox cat /proc/cmdline); do case "$x" in crashmode=*) MODE="${x#crashmode=}";; esac; done
echo "guest: mode=$MODE; root mount: $(/bin/busybox grep ' / ' /proc/mounts)"
if [ "$MODE" = check ]; then
  /bin/busybox dmesg | /bin/busybox grep -E "EXT4-fs|recovery" | /bin/busybox sed 's/^/guest dmesg: /'
  /crash check /data
  /bin/busybox poweroff -f
fi
exec /crash "$MODE" /data
```
`io/crashvm/run_crash.sh`:
```bash
#!/bin/bash
# Host side of the T-77 crash test, run inside crashvm:1 with the io/ folder at /lab and a tmpfs at /work.
# For each trial: a fresh ext4 disk holding version 0, boot the guest writer, wait DMIN to DMAX s (random; default 1 to 4),
# kill -9 the QEMU process (the whole VM), boot the same disk again in check mode.
set -u
MODE=$1; TRIALS=$2; DMIN=${3:-1}; DMAX=${4:-4}
KERNEL=$(ls /boot/vmlinuz-* | head -1)
QEMU=(qemu-system-x86_64 -accel tcg -machine pc -m 256 -smp 1 -nographic -no-reboot -kernel "$KERNEL" -drive file=/work/disk.img,format=raw,if=virtio)
ARGS="root=/dev/vda rw rootfstype=ext4 console=ttyS0 init=/init panic=-1 quiet"
for t in $(seq 1 "$TRIALS"); do
  rm -rf /work/rootfs /work/disk.img
  mkdir -p /work/rootfs/bin /work/rootfs/proc /work/rootfs/dev /work/rootfs/sys /work/rootfs/tmp
  cp /usr/bin/busybox /work/rootfs/bin/busybox; ln -s busybox /work/rootfs/bin/sh
  cp /lab/i12_crash_replace /work/rootfs/crash; cp /lab/crashvm/init /work/rootfs/init; chmod 755 /work/rootfs/crash /work/rootfs/init
  /lab/i12_crash_replace init /work/rootfs/data > /dev/null
  mkfs.ext4 -q -d /work/rootfs /work/disk.img 128M > /dev/null 2>&1
  start=$(date +%s.%N); : > /work/run.log; : > /work/check.log
  "${QEMU[@]}" -append "$ARGS crashmode=$MODE" < /dev/null > /work/run.log 2>&1 &
  QPID=$!
  started=no; for i in $(seq 1 1500); do grep -aq "writer $MODE started" /work/run.log && { started=yes; break; }; sleep 0.2; done
  D=$(shuf -i $DMIN-$DMAX -n 1); sleep "$D"
  kill -9 "$QPID"; wait "$QPID" 2>/dev/null
  boot=$(awk -v s="$start" -v e="$(date +%s.%N)" 'BEGIN{printf "%.0f", e-s}')
  LAST=$(grep -aE "^(durable|written) [0-9]+" /work/run.log | tail -1 | tr -d '\r')
  timeout 600 "${QEMU[@]}" -append "$ARGS crashmode=check" < /dev/null > /work/check.log 2>&1
  echo "trial $t mode=$MODE: writer started: $started; killed ${D} s after that (${boot} s after QEMU started); last writer line before the kill: '${LAST:-none}'"
  grep -a -E "^(check:|guest dmesg:)" /work/check.log | tr -d '\r' | sed 's/^/  /'
  grep -aq "^check:" /work/check.log || { echo "  no check line; last lines of the check boot:"; tail -5 /work/check.log | tr -d '\r' | sed 's/^/    /'; }
done
```
`io/wsl/run_terminate.ps1` (PowerShell on the Windows host; the `rustcrash` distribution was created with `docker export` of a `debian:trixie-slim` container and `wsl --import rustcrash <folder> rootfs.tar --version 2`):
```powershell
# T-77, second method: `wsl --terminate` on a dedicated WSL 2 distro (rustcrash, imported from debian:trixie-slim)
# while i12_crash_replace writes to its own ext4 disk; then start the distro again and check the file.
# The kernel log is read before and after, to see what the terminate did to the distro's file system.
param([int]$Trials = 5)
$env:WSL_UTF8 = 1
$bin = '/mnt/d/Company/labs-windows/rust/io/i12_crash_replace'
$tmp = Join-Path $PSScriptRoot 'writer.out'
foreach ($mode in 'in_place', 'rename_nosync', 'atomic') {
  foreach ($t in 1..$Trials) {
    wsl -d rustcrash -- $bin init /root/crash | Out-Null
    $dev = (wsl -d rustcrash -- findmnt -no SOURCE /).Trim()
    $mark = [int](wsl -d rustcrash -- sh -c 'dmesg | wc -l').Trim()
    Remove-Item $tmp -ErrorAction SilentlyContinue
    $p = Start-Process wsl -ArgumentList "-d rustcrash -- $bin $mode /root/crash" -RedirectStandardOutput $tmp -NoNewWindow -PassThru
    for ($i = 0; $i -lt 100 -and -not ((Test-Path $tmp) -and (Select-String -Path $tmp -Pattern 'started' -Quiet)); $i++) { Start-Sleep -Milliseconds 100 }
    $d = Get-Random -Minimum 1 -Maximum 5
    Start-Sleep -Seconds $d
    wsl --terminate rustcrash | Out-Null
    $p.WaitForExit(10000) | Out-Null
    $last = (Get-Content $tmp | Select-String -Pattern '^(durable|written) ' | Select-Object -Last 1)
    $check = (wsl -d rustcrash -- $bin check /root/crash).Trim()
    $newdev = (wsl -d rustcrash -- findmnt -no SOURCE /).Trim()
    $klog = wsl -d rustcrash -- sh -c "dmesg | tail -n +$($mark + 1) | grep -E 'EXT4-fs \(sd[a-z]+\)' | sed 's/^\[ *[0-9.]*\] //' | sort | uniq -c"
    "trial $t mode=${mode}: terminated $d s after the writer started; last writer line: '$last'; root device before $dev, after $newdev"
    "  $check"
    $klog | ForEach-Object { "  kernel: $($_.Trim())" }
  }
}
```
</details>

<details><summary>I/O output (`docker run --rm --cap-add=SYS_PTRACE --security-opt seccomp=unconfined -v "$PWD:/lab" -w /lab rustlab-bp:1 sh run_io.sh`)</summary>

Labels in this output against the table: `i1`–`i4` = I1–I4; `i5` = I5 and I6 (its `strace` lines give both the `write` count and the sync calls); `i6` = I7, `i7` = I8, `i8` = I9, `i9` = I10, `i10` = I11. In the `i2` block, `exit=` is the program's exit code.

```text
 1:00  up 2 days, 15:56, 1 user, load averages: 6.95 6.38 6.04
=== i1 stdout is a regular file
println    100000 lines: write syscalls = 100000, time = 112.800886ms
lock       100000 lines: write syscalls = 100000, time = 113.163184ms
bufwriter  100000 lines: write syscalls =    193, time = 5.124844ms
=== i1 stdout is a pipe
println    100000 lines: write syscalls = 100000, time = 27.944508ms
lock       100000 lines: write syscalls = 100000, time = 36.283619ms
bufwriter  100000 lines: write syscalls =    193, time = 3.387186ms
=== i2 /dev/full
File::write_all -> Err(Os { code: 28, kind: StorageFull, message: "No space left on device" })
exit=0
BufWriter::write_all -> Ok(())
dropped the BufWriter: no error reported
exit=0
BufWriter::write_all -> Ok(())
flush -> Err(Os { code: 28, kind: StorageFull, message: "No space left on device" })
exit=0
into_inner -> Err("No space left on device (os error 28)")
exit=0
=== i3
round 1: File::bytes()             1048576 bytes: read syscalls =  1048581, time = 269.817453ms
round 1: BufReader<File>::bytes()  1048576 bytes: read syscalls =      133, time = 3.176975ms
round 2: File::bytes()             1048576 bytes: read syscalls =  1048581, time = 295.649923ms
round 2: BufReader<File>::bytes()  1048576 bytes: read syscalls =      133, time = 2.932095ms
=== i4
fs::read(path)                                             alloc=1       realloc=0     alloc_zeroed=0   bytes=1048576
  read syscalls = 6, len = 1048576
fs::read_to_string(path)                                   alloc=1       realloc=0     alloc_zeroed=0   bytes=1048576
  read syscalls = 6, len = 1048576
File::open + read_to_end(&mut Vec::new())                  alloc=1       realloc=0     alloc_zeroed=0   bytes=1048576
  read syscalls = 6, len = 1048576
BufReader::new(File) + read_to_end(&mut Vec::new())        alloc=2       realloc=0     alloc_zeroed=0   bytes=1056768
  read syscalls = 6, len = 1048576
io::stdin-like reader without size hint: (&File).take(u64::MAX) + read_to_end alloc=1       realloc=16    alloc_zeroed=0   bytes=32
  read syscalls = 21, len = 1048576
=== i5
flush    : 200 records in 589.719µs
  0.00    0.000000           0       601           write
100.00    0.000000           0       601           total
sync_data: 200 records in 405.823011ms
 89.74    0.019906          99       200           fdatasync
 10.26    0.002275           3       601           write
100.00    0.022181          27       801           total
sync_all : 200 records in 245.95856ms
 94.22    0.023274         116       200           fsync
  5.78    0.001427           2       601           write
100.00    0.024701          30       801           total
=== i6
fs_write: 2000 updates, 22909 reads, 18930 reads saw a partial or empty file
rename  : 2000 updates, 20328 reads, 0 reads saw a partial or empty file
=== i7
exists_then_create: 5000 races, 2627 rounds where both threads believed they created the file; create_new on an existing file -> AlreadyExists (File exists (os error 17))
create_new        : 5000 races, 0 rounds where both threads believed they created the file; create_new on an existing file -> AlreadyExists (File exists (os error 17))
=== i8
io::copy copied 67108864 bytes
% time     seconds  usecs/call     calls    errors syscall
------ ----------- ----------- --------- --------- ----------------
 99.92    0.045297       22648         2           copy_file_range
  0.06    0.000028           7         4           read
  0.02    0.000009           9         1           write
------ ----------- ----------- --------- --------- ----------------
100.00    0.045334        6476         7           total
copy identical
manual 8 KiB loop copied 67108864 bytes
% time     seconds  usecs/call     calls    errors syscall
------ ----------- ----------- --------- --------- ----------------
 76.62    0.057676           7      8193           write
 23.38    0.017600           2      8197           read
------ ----------- ----------- --------- --------- ----------------
100.00    0.075276           4     16390           total
copy identical
=== i9
Command::new("false").status() -> Ok(ExitStatus(unix_wait_status(256))); success() = false
Command::new("no-such-program").status() -> Err(NotFound)
output(): status = ExitStatus(unix_wait_status(768)), code = Some(3), stdout = "to-stdout\n", stderr = "to-stderr\n"
=== i10
child 20265 after drop(Child) without wait(): state = Z
child 20266 after wait() -> exit status: 0: state = gone (no /proc entry)
=== filesystem of /tmp
overlay        overlay  210G   28G  182G  14% /
 1:00  up 2 days, 15:56, 1 user, load averages: 6.73 6.35 6.03
```
</details>

<details><summary>I12 output, QEMU kills (x86-64; `docker run --rm --tmpfs /work:size=1g -v "$PWD/io:/lab:ro" crashvm:1 bash /lab/crashvm/run_crash.sh <mode> <trials> [<min s> <max s>]`, six runs side by side)</summary>

Every `recovery complete` line was followed by `EXT4-fs (vda): mounted filesystem <uuid> r/w with ordered data mode. Quota mode: none.`; those lines are left out. `check:` is the guest's verdict after the second boot, `gen` the version number found in the file, and `durable <n>` the last version the recipe reported as synced before the kill.

```text
######## run_crash.sh in_place 10
trial 1 mode=in_place: writer started: yes; killed 2 s after that (27 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   12.060133] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 2 mode=in_place: writer started: yes; killed 3 s after that (30 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   14.834464] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 3 mode=in_place: writer started: yes; killed 2 s after that (33 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   10.977409] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 4 mode=in_place: writer started: yes; killed 1 s after that (30 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.972469] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 5 mode=in_place: writer started: yes; killed 4 s after that (26 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   10.901594] EXT4-fs (vda): 1 truncate cleaned up
  guest dmesg: [   10.901950] EXT4-fs (vda): recovery complete
  check: TORN: length 0 of 65536; other files in the folder: []
trial 6 mode=in_place: writer started: yes; killed 3 s after that (26 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    8.159750] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 7 mode=in_place: writer started: yes; killed 4 s after that (22 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.348118] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 8 mode=in_place: writer started: yes; killed 3 s after that (19 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.822933] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 9 mode=in_place: writer started: yes; killed 1 s after that (25 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    9.154951] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 10 mode=in_place: writer started: yes; killed 1 s after that (16 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.476024] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
######## run_crash.sh rename_nosync 10
trial 1 mode=rename_nosync: writer started: yes; killed 1 s after that (24 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   12.030593] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 2 mode=rename_nosync: writer started: yes; killed 1 s after that (26 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   11.070704] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 3 mode=rename_nosync: writer started: yes; killed 4 s after that (35 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   11.188822] EXT4-fs (vda): recovery complete
  check: INTACT gen=215; other files in the folder: [".config.bin.1.tmp"]
trial 4 mode=rename_nosync: writer started: yes; killed 4 s after that (32 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    8.267902] EXT4-fs (vda): recovery complete
  check: INTACT gen=285; other files in the folder: [".config.bin.1.tmp"]
trial 5 mode=rename_nosync: writer started: yes; killed 4 s after that (24 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    8.768404] EXT4-fs (vda): recovery complete
  check: INTACT gen=134; other files in the folder: [".config.bin.1.tmp"]
trial 6 mode=rename_nosync: writer started: yes; killed 3 s after that (24 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    8.779375] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 7 mode=rename_nosync: writer started: yes; killed 4 s after that (21 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.973908] EXT4-fs (vda): 1 orphan inode deleted
  guest dmesg: [    7.975002] EXT4-fs (vda): recovery complete
  check: INTACT gen=332; other files in the folder: []
trial 8 mode=rename_nosync: writer started: yes; killed 3 s after that (18 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.924875] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 9 mode=rename_nosync: writer started: yes; killed 2 s after that (26 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    9.245761] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
trial 10 mode=rename_nosync: writer started: yes; killed 4 s after that (18 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    7.378721] EXT4-fs (vda): recovery complete
  check: INTACT gen=0; other files in the folder: []
######## run_crash.sh atomic 10
trial 1 mode=atomic: writer started: yes; killed 2 s after that (29 s after QEMU started); last writer line before the kill: 'durable 53'
  guest dmesg: [   10.878312] EXT4-fs (vda): recovery complete
  check: INTACT gen=53; other files in the folder: []
trial 2 mode=atomic: writer started: yes; killed 3 s after that (31 s after QEMU started); last writer line before the kill: 'durable 66'
  guest dmesg: [   12.100285] EXT4-fs (vda): recovery complete
  check: INTACT gen=66; other files in the folder: []
trial 3 mode=atomic: writer started: yes; killed 2 s after that (35 s after QEMU started); last writer line before the kill: 'durable 30'
  guest dmesg: [   11.389448] EXT4-fs (vda): recovery complete
  check: INTACT gen=30; other files in the folder: [".config.bin.1.tmp"]
trial 4 mode=atomic: writer started: yes; killed 2 s after that (26 s after QEMU started); last writer line before the kill: 'durable 81'
  guest dmesg: [    8.240755] EXT4-fs (vda): recovery complete
  check: INTACT gen=81; other files in the folder: [".config.bin.1.tmp"]
trial 5 mode=atomic: writer started: yes; killed 3 s after that (25 s after QEMU started); last writer line before the kill: 'durable 77'
  guest dmesg: [    8.684197] EXT4-fs (vda): recovery complete
  check: INTACT gen=77; other files in the folder: []
trial 6 mode=atomic: writer started: yes; killed 3 s after that (25 s after QEMU started); last writer line before the kill: 'durable 102'
  guest dmesg: [    8.466648] EXT4-fs (vda): recovery complete
  check: INTACT gen=102; other files in the folder: [".config.bin.1.tmp"]
trial 7 mode=atomic: writer started: yes; killed 2 s after that (20 s after QEMU started); last writer line before the kill: 'durable 76'
  guest dmesg: [    7.153515] EXT4-fs (vda): recovery complete
  check: INTACT gen=76; other files in the folder: []
trial 8 mode=atomic: writer started: yes; killed 3 s after that (19 s after QEMU started); last writer line before the kill: 'durable 126'
  guest dmesg: [    7.811507] EXT4-fs (vda): recovery complete
  check: INTACT gen=126; other files in the folder: [".config.bin.1.tmp"]
trial 9 mode=atomic: writer started: yes; killed 2 s after that (26 s after QEMU started); last writer line before the kill: 'durable 89'
  guest dmesg: [    7.445067] EXT4-fs (vda): recovery complete
  check: INTACT gen=89; other files in the folder: [".config.bin.1.tmp"]
trial 10 mode=atomic: writer started: yes; killed 4 s after that (19 s after QEMU started); last writer line before the kill: 'durable 175'
  guest dmesg: [    8.993501] EXT4-fs (vda): recovery complete
  check: INTACT gen=175; other files in the folder: []
######## run_crash.sh in_place 5 6 12
trial 1 mode=in_place: writer started: yes; killed 12 s after that (36 s after QEMU started); last writer line before the kill: 'written 1000'
  guest dmesg: [   10.426110] EXT4-fs (vda): recovery complete
  check: TORN: no valid header (first bytes "\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0"); other files in the folder: []
trial 2 mode=in_place: writer started: yes; killed 7 s after that (35 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   12.122872] EXT4-fs (vda): recovery complete
  check: TORN: no valid header (first bytes "\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0"); other files in the folder: []
trial 3 mode=in_place: writer started: yes; killed 7 s after that (35 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   11.757214] EXT4-fs (vda): recovery complete
  check: TORN: length 0 of 65536; other files in the folder: []
trial 4 mode=in_place: writer started: yes; killed 10 s after that (33 s after QEMU started); last writer line before the kill: 'written 1000'
  guest dmesg: [    9.822148] EXT4-fs (vda): recovery complete
  check: TORN: no valid header (first bytes "\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0"); other files in the folder: []
trial 5 mode=in_place: writer started: yes; killed 10 s after that (34 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    9.169414] EXT4-fs (vda): recovery complete
  check: TORN: length 0 of 65536; other files in the folder: []
######## run_crash.sh rename_nosync 5 6 12
trial 1 mode=rename_nosync: writer started: yes; killed 6 s after that (32 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    9.910015] EXT4-fs (vda): recovery complete
  check: INTACT gen=164; other files in the folder: [".config.bin.1.tmp"]
trial 2 mode=rename_nosync: writer started: yes; killed 8 s after that (40 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [   13.029505] EXT4-fs (vda): recovery complete
  check: INTACT gen=346; other files in the folder: [".config.bin.1.tmp"]
trial 3 mode=rename_nosync: writer started: yes; killed 6 s after that (36 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    9.002618] EXT4-fs (vda): recovery complete
  check: TORN: no valid header (first bytes "\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0\0"); other files in the folder: [".config.bin.1.tmp"]
trial 4 mode=rename_nosync: writer started: yes; killed 10 s after that (30 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    9.765733] EXT4-fs (vda): recovery complete
  check: INTACT gen=861; other files in the folder: [".config.bin.1.tmp"]
trial 5 mode=rename_nosync: writer started: yes; killed 12 s after that (33 s after QEMU started); last writer line before the kill: 'none'
  guest dmesg: [    8.364794] EXT4-fs (vda): recovery complete
  check: INTACT gen=692; other files in the folder: [".config.bin.1.tmp"]
######## run_crash.sh atomic 5 6 12
trial 1 mode=atomic: writer started: yes; killed 9 s after that (34 s after QEMU started); last writer line before the kill: 'durable 261'
  guest dmesg: [   10.942633] EXT4-fs (vda): recovery complete
  check: INTACT gen=261; other files in the folder: []
trial 2 mode=atomic: writer started: yes; killed 12 s after that (42 s after QEMU started); last writer line before the kill: 'durable 271'
  guest dmesg: [   13.280601] EXT4-fs (vda): recovery complete
  check: INTACT gen=272; other files in the folder: []
trial 3 mode=atomic: writer started: yes; killed 7 s after that (43 s after QEMU started); last writer line before the kill: 'durable 137'
  guest dmesg: [    9.368306] EXT4-fs (vda): recovery complete
  check: INTACT gen=137; other files in the folder: []
trial 4 mode=atomic: writer started: yes; killed 11 s after that (32 s after QEMU started); last writer line before the kill: 'durable 369'
  guest dmesg: [    8.835025] EXT4-fs (vda): recovery complete
  check: INTACT gen=369; other files in the folder: []
trial 5 mode=atomic: writer started: yes; killed 11 s after that (32 s after QEMU started); last writer line before the kill: 'durable 343'
  guest dmesg: [    8.737245] EXT4-fs (vda): recovery complete
  check: INTACT gen=343; other files in the folder: []
```
</details>

<details><summary>I12 output, `wsl --terminate` (x86-64; `run_terminate.ps1 -Trials 5`)</summary>

`kernel:` lines are the ext4 messages logged between the start of a trial and the check, counted by `uniq -c`; for the trials without them, the script's marker (the number of lines `dmesg` printed before the trial) found no new lines, probably because the kernel's log buffer was full and its line count no longer grew; this was not checked further.

```text
trial 1 mode=in_place: terminated 1 s after the writer started; last writer line: ''; root device before /dev/sdg, after /dev/sdg
  check: TORN: length 0 of 65536; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 2 mode=in_place: terminated 1 s after the writer started; last writer line: ''; root device before /dev/sdg, after /dev/sdg
  check: TORN: length 0 of 65536; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 3 mode=in_place: terminated 1 s after the writer started; last writer line: 'written 1000'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=1010; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 4 mode=in_place: terminated 3 s after the writer started; last writer line: 'written 2000'; root device before /dev/sdg, after /dev/sdg
  check: TORN: length 0 of 65536; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 5 mode=in_place: terminated 1 s after the writer started; last writer line: ''; root device before /dev/sdg, after /dev/sdg
  check: TORN: length 0 of 65536; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 1 mode=rename_nosync: terminated 4 s after the writer started; last writer line: 'written 6000'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=6502; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 2 mode=rename_nosync: terminated 2 s after the writer started; last writer line: 'written 3000'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=3857; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 3 mode=rename_nosync: terminated 2 s after the writer started; last writer line: 'written 4000'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=4790; other files in the folder: [".config.bin.38.tmp"]
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 4 mode=rename_nosync: terminated 2 s after the writer started; last writer line: 'written 3000'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=3170; other files in the folder: []
  kernel: 1 EXT4-fs (sdg): mounted filesystem 76bebf25-2243-432a-95ef-89adccf2fb47 r/w with ordered data mode. Quota mode: none.
  kernel: 1 EXT4-fs (sdg): unmounting filesystem 76bebf25-2243-432a-95ef-89adccf2fb47.
trial 5 mode=rename_nosync: terminated 1 s after the writer started; last writer line: 'written 1000'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=1760; other files in the folder: []
trial 1 mode=atomic: terminated 2 s after the writer started; last writer line: 'durable 74'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=74; other files in the folder: [".config.bin.38.tmp"]
trial 2 mode=atomic: terminated 4 s after the writer started; last writer line: 'durable 353'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=354; other files in the folder: []
trial 3 mode=atomic: terminated 1 s after the writer started; last writer line: 'durable 121'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=122; other files in the folder: []
trial 4 mode=atomic: terminated 1 s after the writer started; last writer line: 'durable 113'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=114; other files in the folder: []
trial 5 mode=atomic: terminated 2 s after the writer started; last writer line: 'durable 101'; root device before /dev/sdg, after /dev/sdg
  check: INTACT gen=102; other files in the folder: []
```
</details>

<details><summary>I7 and the recipe natively on Windows: programs, script and output (`native/io/run_native_io.ps1`)</summary>

`native/io/i6_atomic_write.rs` is `io/i6_atomic_write.rs` (listed above) with two changes: the folder is the second argument instead of the hard-coded `/tmp/atomic`, and the reader counts the reads whose open or read failed and keeps the first error, which the last line prints (`…; {failed} reads failed (first error: {first_err:?})`). `native/io/i12_crash_replace.rs` is a copy of `io/i12_crash_replace.rs`.

`native/io/i13_windows_replace.rs`:
```rust
// The two Windows-specific steps of the RB-I7 recipe, natively on NTFS:
//   dir_sync <dir>      the recipe's last step, File::open(dir)?.sync_all(), then the same with FILE_FLAG_BACKUP_SEMANTICS
//                       (read access, then write access), which is how a directory handle is opened on Windows
//   open_target <dir>   replace a file that another handle still has open (std opens with FILE_SHARE_DELETE):
//                       first MoveFileExW(MOVEFILE_REPLACE_EXISTING) called directly, then std::fs::rename,
//                       which falls back to SetFileInformationByHandle(FileRenameInfoEx, POSIX semantics) on ACCESS_DENIED
use std::fs::{self, File, OpenOptions};
use std::io::Read;
use std::os::windows::ffi::OsStrExt;
use std::os::windows::fs::OpenOptionsExt;
use std::path::Path;

const FILE_FLAG_BACKUP_SEMANTICS: u32 = 0x0200_0000;
const MOVEFILE_REPLACE_EXISTING: u32 = 0x1;
#[link(name = "kernel32")]
unsafe extern "system" {
    fn MoveFileExW(existing: *const u16, new: *const u16, flags: u32) -> i32;
}
fn wide(p: &Path) -> Vec<u16> { p.as_os_str().encode_wide().chain([0]).collect() }
fn show<T>(label: &str, r: std::io::Result<T>) -> Option<T> {
    match r { Ok(v) => { println!("{label}: Ok"); Some(v) } Err(e) => { println!("{label}: Err({e}) kind={:?}", e.kind()); None } }
}

fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let dir = std::env::args().nth(2).unwrap();
    let dir = Path::new(&dir);
    let _ = fs::remove_dir_all(dir);
    fs::create_dir_all(dir).unwrap();
    match mode.as_str() {
        "dir_sync" => {
            fs::write(dir.join("config.bin"), b"v1").unwrap();
            if let Some(f) = show("File::open(dir)", File::open(dir)) { show("  sync_all on it", f.sync_all()); }
            let ro = OpenOptions::new().read(true).custom_flags(FILE_FLAG_BACKUP_SEMANTICS).open(dir);
            if let Some(f) = show("open(dir) read + FILE_FLAG_BACKUP_SEMANTICS", ro) { show("  sync_all on it", f.sync_all()); }
            let rw = OpenOptions::new().read(true).write(true).custom_flags(FILE_FLAG_BACKUP_SEMANTICS).open(dir);
            if let Some(f) = show("open(dir) read + write + FILE_FLAG_BACKUP_SEMANTICS", rw) { show("  sync_all on it", f.sync_all()); }
        }
        "open_target" => {
            let target = dir.join("config.bin");
            fs::write(&target, b"old version").unwrap();
            let mut held = File::open(&target).unwrap(); // a reader that keeps the old file open
            let tmp1 = dir.join("tmp1");
            fs::write(&tmp1, b"new version 1").unwrap();
            let ok = unsafe { MoveFileExW(wide(&tmp1).as_ptr(), wide(&target).as_ptr(), MOVEFILE_REPLACE_EXISTING) };
            println!("MoveFileExW(tmp1, target, MOVEFILE_REPLACE_EXISTING) with target open: {}", if ok != 0 { "succeeded".to_string() } else { format!("failed: {}", std::io::Error::last_os_error()) });
            let tmp2 = dir.join("tmp2");
            fs::write(&tmp2, b"new version 2").unwrap();
            show("std::fs::rename(tmp2, target) with target open", fs::rename(&tmp2, &target));
            println!("target now reads: {:?}", fs::read_to_string(&target).map_err(|e| e.to_string()));
            let mut s = String::new(); held.read_to_string(&mut s).unwrap();
            println!("the handle opened before the replace reads: {s:?}");
            drop(held);
            let names: Vec<String> = fs::read_dir(dir).unwrap().map(|e| e.unwrap().file_name().to_string_lossy().into_owned()).collect();
            println!("folder after the handle closed: {names:?}");
        }
        _ => unreachable!(),
    }
}
```
`native/io/run_native_io.ps1` (PowerShell 7, unelevated):
```powershell
# T-77 natively on Windows: I7 (concurrent reader), the recipe's Windows-specific steps (i13), and i12_crash_replace's
# init step (the recipe as written, with File::open(dir).sync_all()). No crash test: this host is not killed.
$io = $PSScriptRoot; $out = Join-Path $io 'out_native_io.txt'; $bin = Join-Path $io 'bin'; $data = Join-Path $io 'data'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
New-Item -ItemType Directory -Force $bin, $data | Out-Null
function Run([string]$exe, [string[]]$a) {
  "--- $exe $($a -join ' ')"
  $o = & (Join-Path $bin "$exe.exe") @a 2>&1 | ForEach-Object { "$_" }
  "exit=$LASTEXITCODE"; $o | Where-Object { $_ -ne '' }
}
$vol = Get-Volume -DriveLetter ($io.Substring(0, 1))
$log = @("######## Windows 11 x64 native (Smart App Control off), $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')",
  "$(rustc +1.100.0 -V); volume $($vol.DriveLetter): $($vol.FileSystemType), $($vol.DriveType)")
Copy-Item (Join-Path (Split-Path (Split-Path $io)) 'io\i12_crash_replace.rs') $io -Force
foreach ($f in 'i6_atomic_write', 'i12_crash_replace', 'i13_windows_replace') {
  $b = rustc +1.100.0 --edition 2024 -O -o (Join-Path $bin "$f.exe") (Join-Path $io "$f.rs") 2>&1 | Select-String '^error' -Context 0, 5
  if ($b) { $log += "build $f failed:"; $log += $b }
}
$log += '=== I7: 2,000 replacements of a 64 KiB file while another thread reads it (three runs per form)'
foreach ($i in 1..3) { foreach ($m in 'fs_write', 'rename') { $log += Run i6_atomic_write $m, (Join-Path $data 'atomic') } }
$log += '=== i13: the folder sync, and replacing a file that is still open'
$log += Run i13_windows_replace dir_sync, (Join-Path $data 'dirsync')
$log += Run i13_windows_replace open_target, (Join-Path $data 'opentarget')
$log += '=== i12_crash_replace init (the RB-I7 recipe as written, then the parent folder synced the same way)'
$log += Run i12_crash_replace init, (Join-Path $data 'crash')
$log += Run i12_crash_replace check, (Join-Path $data 'crash')
$log += "######## end $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
$log | Set-Content -Encoding utf8NoBOM $out
$log
```
Output, with the lab folder `D:\Company\labs-windows\rust\native` shortened to `<native>`:
```text
######## Windows 11 x64 native (Smart App Control off), 2026-12-02 23:39:19 +07:00
rustc 1.100.0 (0ef1bc386 2026-11-09); volume D: NTFS, Fixed
=== I7: 2,000 replacements of a 64 KiB file while another thread reads it (three runs per form)
--- i6_atomic_write fs_write <native>\io\data\atomic
exit=0
fs_write: 2000 updates, 210 reads, 61 reads saw a partial or empty file; 0 reads failed (first error: None)
--- i6_atomic_write rename <native>\io\data\atomic
exit=0
rename  : 2000 updates, 154 reads, 0 reads saw a partial or empty file; 0 reads failed (first error: None)
--- i6_atomic_write fs_write <native>\io\data\atomic
exit=0
fs_write: 2000 updates, 473 reads, 162 reads saw a partial or empty file; 0 reads failed (first error: None)
--- i6_atomic_write rename <native>\io\data\atomic
exit=0
rename  : 2000 updates, 271 reads, 0 reads saw a partial or empty file; 0 reads failed (first error: None)
--- i6_atomic_write fs_write <native>\io\data\atomic
exit=0
fs_write: 2000 updates, 241 reads, 118 reads saw a partial or empty file; 0 reads failed (first error: None)
--- i6_atomic_write rename <native>\io\data\atomic
exit=0
rename  : 2000 updates, 150 reads, 0 reads saw a partial or empty file; 0 reads failed (first error: None)
=== i13: the folder sync, and replacing a file that is still open
--- i13_windows_replace dir_sync <native>\io\data\dirsync
exit=0
File::open(dir): Err(Access is denied. (os error 5)) kind=PermissionDenied
open(dir) read + FILE_FLAG_BACKUP_SEMANTICS: Ok
  sync_all on it: Err(Access is denied. (os error 5)) kind=PermissionDenied
open(dir) read + write + FILE_FLAG_BACKUP_SEMANTICS: Ok
  sync_all on it: Ok
--- i13_windows_replace open_target <native>\io\data\opentarget
exit=0
MoveFileExW(tmp1, target, MOVEFILE_REPLACE_EXISTING) with target open: failed: Access is denied. (os error 5)
std::fs::rename(tmp2, target) with target open: Ok
target now reads: Ok("new version 2")
the handle opened before the replace reads: "old version"
folder after the handle closed: ["config.bin", "tmp1"]
=== i12_crash_replace init (the RB-I7 recipe as written, then the parent folder synced the same way)
--- i12_crash_replace init <native>\io\data\crash
exit=101
thread 'main' (26540) panicked at <native>\io\i12_crash_replace.rs:42:31:
called `Result::unwrap()` on an `Err` value: Os { code: 5, kind: PermissionDenied, message: "Access is denied." }
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- i12_crash_replace check <native>\io\data\crash
exit=0
check: INTACT gen=0; other files in the folder: []
######## end 2026-12-02 23:39:49 +07:00
```
</details>

### 4.3 Untrusted input and secrets

| # | Question | Result ✅[^lab] |
|---|---|---|
| S1 | A length prefix from the input used as a capacity | `with_capacity(usize::MAX)`: panic "capacity overflow", exit 101, and `catch_unwind` caught it; `with_capacity(2^62)`: "memory allocation of 4611686018427387904 bytes failed", abort, exit 134, and `catch_unwind` did not help; `with_capacity(2^40)` (1 TiB) on an 8 GiB machine: succeeded; capping the claim with `claimed.min(1 << 20)`: 1 MiB reserved for a 4,294,967,295-byte claim |
| S2 | `try_reserve` as a memory guard | `try_reserve(2^62)`: `Err(AllocError)`; `try_reserve(2^40)`: `Ok`. In a container limited to 256 MiB, `try_reserve(1 GiB)` returned `Ok`, and filling the buffer got the process killed (exit 137); reading through `take(64 MiB + 1)` stopped at 67,108,865 bytes and the size check rejected it |
| S3 | Nesting depth | serde_json: 127 nested arrays parsed, 128 gave "recursion limit exceeded at line 1 column 128", and so did 1,000,000; a naive recursive parser on 1,000,000 levels: "has overflowed its stack", abort, exit 134; the same parser with a depth parameter: `Err("nesting deeper than 256")` |
| S4 | `Path::join` with names from users | `"/var/lib/app/secret.key"` replaced the base; `"../../var/lib/app/secret.key"` and `"a/../../x"` were kept and climb out of `/srv/uploads`; a check that allows only `Component::Normal` and `CurDir` rejected all three; `PathBuf::push("/tmp/x")` replaced the path |
| S5 | A file name containing `; echo second-command-ran` | As one `Command::arg`: printed literally; pasted into `sh -c "echo {input}"`: the second command ran; passed to `sh -c 'echo "$1"' sh <input>`: printed literally |
| S6 | `#[derive(Debug)]` on a login struct | Printed `password: "s3cr3t-value"`; with the field wrapped in a `Secret<T>` whose `Debug` writes `[REDACTED]`: `password: [REDACTED]`, while the code could still read the value |
| S7 | Overflow checks in release | `255u8 + 1` with `-O`: printed 0; with `-C overflow-checks=on` or `overflow-checks = true` in `[profile.release]`: panic "attempt to add with overflow", exit 101. A loop summing 50,000,000 `u32` into a `u64`: 5.0 to 15.6 ms without checks, 16.6 to 20.2 ms with them (final run, host load 9.5; 9.4 to 22.9 against 27.7 to 32.7 ms in the first run, whose output follows the final one). A quieter re-run on 2026-12-02 (host load 4.5 to 5.2, four passes of three rounds) gave 3.7 to 4.1 ms without checks against 16.0 to 19.0 ms with them, after one slow first round in each form (24.1 and 90.3 ms) ✅[^rerun]. These times vary with load; under load the unchecked loop varied most (5.0 to 15.6 ms in the final run, against 16.6 to 20.2 ms with checks) |
| S8 | `#![forbid(unsafe_code)]` | An `unsafe` block: "error: usage of an `unsafe` block"; an inner `#[allow(unsafe_code)]`: `error[E0453]: allow(unsafe_code) incompatible with previous forbid` |
| S9 | `std::random::random` on stable 1.100 | `error[E0658]: use of unstable library feature random` (tracking issue 130703) |
| S10 | `read_to_end` through `take(1 MiB + 1)` | An endless source (`io::repeat`): `Err(InvalidData, "body larger than 1048576 bytes")`; a 12-byte source: `Ok(12)` |

The S2 results have two causes. The 1 TiB results depend on the kernel setting: with `vm.overcommit_memory = 1` the kernel grants any amount of address space, so the allocator reported no failure for any size it could map ✅[^lab], while the heuristic mode `0` refuses "obvious overcommits" ✅[^overcommit]. The 256 MiB container result does not come from that setting, which is system-wide: mode `2` caps the whole system's commit at swap plus 50% of RAM, and mode `0` refuses only obvious overcommits ✅[^overcommit] (here 7.8 GiB of RAM, 8.8 GiB of swap and a mode-`2` `CommitLimit` of 12.7 GiB ✅[^rerun]), whereas a container's memory limit acts on memory usage and invokes the OOM killer when usage reaches it ✅[^cgroup-v2]; reserving 1 GiB was not usage, so `try_reserve` returned `Ok` and the process was killed only when the pages were touched ✅[^lab]. The other overcommit modes (`0`, heuristic, the Linux default; `2`, strict) were not run in this arm64 lab; the x86-64 runs below cover them.

**S1 and S2 under each overcommit mode (x86-64).** The same S1 programs, `run_sec3.sh` in a container limited to 256 MiB, and a new probe, `s1d_alloc_sizes`, which calls `try_reserve` for 1 to 1,024 GiB in turn ✅[^x64]:

| `vm.overcommit_memory` | `with_capacity(2^40)` (1 TiB) | `try_reserve(2^40)` | `try_reserve` sizes granted (`s1d`) | 256 MiB container: `try_reserve(1 GiB)`, then filling it |
|---|---|---|---|---|
| `1`, always (the VM's setting) | succeeded, as on arm64 | `Ok` | every size from 1 to 1,024 GiB | `Ok`, then killed (exit 137) |
| `0`, heuristic | "memory allocation of 1099511627776 bytes failed", abort, exit 134 | `Err(AllocError)` | up to 16 GiB; 20 GiB and more: `Err` | `Ok`, then killed (exit 137) |
| `2`, strict | the same abort, exit 134 | `Err(AllocError)` | up to 8 GiB; 12 GiB and more: `Err` | `Ok`, then killed (exit 137) |

Every other S1 result was the same in all three modes and the same as on arm64: `usize::MAX` panicked with "capacity overflow" (exit 101, caught by `catch_unwind`), `2^62` aborted (exit 134, not caught), `try_reserve(2^62)` returned `Err`, the capped pre-allocation reserved 1,048,576 bytes, and `take(64 MiB + 1)` stopped at 67,108,865 bytes ✅[^x64]. The only difference in the text is the shell's `Aborted (core dumped)` where arm64 printed `Aborted`.

The limits match the two checks the kernel makes. Mode `0` compares a single request with RAM plus swap ✅[^util-c]: 15.5 GiB plus 4 GiB is 19.5 GiB, between the 16 GiB granted and the 20 GiB refused ✅[^x64]. Mode `2` compares the whole system's committed memory with swap plus 50% of RAM ✅[^overcommit]: `CommitLimit` was 12,328,324 kB (11.8 GiB) and `Committed_AS` 3,506,552 kB (3.3 GiB) when mode `2` was on, which left 8.4 GiB, between the 8 GiB granted and the 12 GiB refused ✅[^x64]. Neither check reaches the 256 MiB container: 1 GiB fits under both, and the container's limit acts only when pages are used ✅[^cgroup-v2], so `try_reserve` said `Ok` and filling the buffer was killed in every mode ✅[^x64].

How the mode was changed: `vm.overcommit_memory` is one setting for the whole kernel, and the WSL distributions and Docker's containers share that kernel (§2), so `wsl -d Ubuntu-24.04 -u root -- sysctl -w vm.overcommit_memory=<n>` changed it for the lab containers too, which printed the new value. Two long-lived containers built the programs first, under mode `1`; then each mode was set, the programs ran (about two seconds), and the setting went back to `1` in a `finally` block ✅[^x64].

**S1 and S2 natively on Windows.** Windows has no overcommit modes, so `vm.overcommit_memory` has no Windows counterpart; the nearest one is the commit limit. Memory a process commits is charged at once against the system commit limit, "the sum of physical memory and all page files combined" ✅[^pagefile-intro]; `VirtualAlloc` with `MEM_COMMIT` allocates memory charges from the overall size of memory and the paging files, and physical pages are used only when the memory is first touched ✅[^virtualalloc]. Rust's `System` allocator on Windows calls `HeapAlloc` on the process heap (`GetProcessHeap`) ✅[^win-alloc-src], a growable heap that commits pages as it grows ✅[^heapcreate]. A system-managed page file grows on its own when the commit charge reaches 90% of the commit limit, up to 3 × RAM or 4 GB, whichever is larger, and no more than one-eighth of the volume ✅[^pagefile-intro] ✅[^pagefile-size]. The commit limit and the committed bytes were read with `Get-Counter '\Memory\Commit Limit','\Memory\Committed Bytes'` ✅[^get-counter] before and after each probe.

The S1 programs and `s1d` ran unchanged as Windows programs; `s1e_commit_probe` added finer sizes and one held reservation, and `s1w_job` ran `s1b`'s S2 modes inside a Job Object, a Windows object that manages processes as a unit ✅[^job-objects], with `ProcessMemoryLimit`, "the limit for the virtual memory that can be committed by a process" ✅[^job-limit], set to 256 MiB: the nearest counterpart of the 256 MiB container. Machine state at the start: 31.79 GiB of RAM, a system-managed page file of 2,176 MB on a 475.75 GiB C: volume, a commit limit of 33.92 GiB, 17.6 GiB committed; other agents were building on the machine ✅[^win].

| Check | Windows 11 x64 native, Smart App Control off ✅[^win] | Linux x86-64, modes `0` and `2` (table above) |
|---|---|---|
| `with_capacity(2^40)` (1 TiB) | "memory allocation of 1099511627776 bytes failed", exit `-1073740791` (`0xC0000409`) | the same message, abort, exit 134 |
| `try_reserve(2^40)` | `Err(AllocError)` | `Err(AllocError)` |
| `s1d`, `try_reserve` of 1 to 1,024 GiB (two runs) | 1 to 32 GiB: `Ok` (32 GiB is more than the 16.1 GiB of commit left); 1,024 GiB: `Err` | up to 16 GiB (mode `0`) and 8 GiB (mode `2`) |
| `s1e`, 32 to 512 GiB, then 72 to 79 GiB one at a time | 72 GiB: `Ok`; 73 GiB and more: `Err`, with 18.0 to 18.4 GiB committed before each request | — |
| `s1e hold 32 4`: 32 GiB granted and held for 4 s | While held: commit limit 51.3 GiB, 50.35 GiB committed, page file 19,971 MB; after exit: 33.92 GiB and 2,176 MB again | — |
| 256 MiB limit: `try_reserve(1 GiB)` | Job Object: `Err(AllocError)` with the size and pointer passed through `black_box`; `Ok` in the same program without `black_box` | container: `Ok` |
| 256 MiB limit: `try_reserve(1 GiB)`, then fill it through `read_to_end` | `try_reserve`: `Err`; `read_to_end` then returned `Err(Kind(OutOfMemory))`, and only the program's `unwrap` turned it into a panic (exit 101); no kill | `Ok`, then killed (exit 137) |
| 256 MiB limit: capped read through `take(64 MiB + 1)` | 67,108,865 bytes read, then rejected | the same |

Every other S1 result was the same as on Linux: `with_capacity(usize::MAX)` panicked with "capacity overflow" (exit 101, caught by `catch_unwind`), `2^62` aborted and `catch_unwind` did not help, `try_reserve(2^62)` returned `Err`, and the capped pre-allocation reserved 1,048,576 bytes ✅[^win]. Without a Job Object, `try_reserve(1 GiB)` and filling it succeeded ✅[^win].

What the numbers show:
- **Windows refuses at reservation time,** like modes `0` and `2`, but its line moves: a request larger than the commit left is granted when the page file can grow to cover it. The ceiling is RAM plus the page file's maximum: 31.79 GiB + 475.75 GiB / 8 = 91.26 GiB (3 × RAM, 95.4 GiB, is larger, so the volume cap applies), and with about 18.3 GiB committed that leaves about 72.9 GiB, between the 72 GiB granted and the 73 GiB refused ✅[^win] ✅[^pagefile-size].
- **A granted reservation costs disk space while it is held.** Holding 32 GiB grew the page file by 17.4 GiB on disk, and it shrank back after the process exited ✅[^win].
- **The exit code of an abort differs.** `0xC0000409` is the Windows code of a fast-fail request ✅[^fastfail], and std's `abort_internal` on x86-64 Windows raises one (`int 0x29` with `FAST_FAIL_FATAL_APP_EXIT`) ✅[^win-abort-src].
- **A per-process limit acts at reservation time, unlike the container.** Under the Job Object, `try_reserve` returned `Err` for 1 GiB, and `read_to_end` returned an error the program could handle instead of the process being killed. The default `read_to_end` reserves each step with `try_reserve` ✅[^read-src], while the trait's docs say other readers are not guaranteed to handle out-of-memory gracefully ✅[^read-src].
- **The optimizer can remove an unused reservation.** `try_reserve_claimed` (no `black_box`) printed `Ok(())` inside the same 256 MiB Job Object where the `black_box` form got `Err`, the constant-folding pitfall of §6 again; on Linux the container returned `Ok` for both reasons at once ✅[^win].

<details><summary>Untrusted-input programs</summary>

`sec/s1_alloc_limits.rs`:
```rust
use std::panic::catch_unwind;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    match mode.as_str() {
        "with_capacity_max" => { let v: Vec<u8> = Vec::with_capacity(usize::MAX); println!("{}", v.capacity()); }
        "with_capacity_1tib" => { let v: Vec<u8> = Vec::with_capacity(1 << 40); println!("got capacity {}", v.capacity()); }
        "catch_unwind_overflow" => { let r = catch_unwind(|| { let v: Vec<u8> = Vec::with_capacity(usize::MAX); v.capacity() }); println!("catch_unwind(with_capacity(usize::MAX)) -> is_err = {}", r.is_err()); }
        "catch_unwind_1tib" => { let r = catch_unwind(|| { let v: Vec<u8> = Vec::with_capacity(1 << 40); v.capacity() }); println!("catch_unwind(with_capacity(1 TiB)) -> is_err = {}", r.is_err()); }
        "try_reserve_1tib" => { let mut v: Vec<u8> = Vec::new(); match v.try_reserve(1 << 40) { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(1 TiB) -> Err: {e} | {e:?}") } }
        "try_reserve_max" => { let mut v: Vec<u8> = Vec::new(); match v.try_reserve(usize::MAX) { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(usize::MAX) -> Err: {e} | {e:?}") } }
        "capped" => {
            // A length prefix read from untrusted input, then a capped pre-allocation.
            let header: [u8; 4] = [0xFF, 0xFF, 0xFF, 0xFF];
            let claimed = u32::from_be_bytes(header) as usize;
            const MAX_PREALLOC: usize = 1 << 20;
            let v: Vec<u8> = Vec::with_capacity(claimed.min(MAX_PREALLOC));
            println!("claimed length {claimed}, pre-allocated {}", v.capacity());
        }
        _ => unreachable!(),
    }
}
```
`sec/s1b_alloc_limits.rs`:
```rust
use std::io::Read;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    let claimed: usize = 1 << 30; // a length prefix that claims 1 GiB
    match mode.as_str() {
        "with_capacity_2pow62" => { let v: Vec<u8> = Vec::with_capacity(1 << 62); println!("got capacity {}", v.capacity()); }
        "try_reserve_2pow62" => { let mut v: Vec<u8> = Vec::new(); match v.try_reserve(1 << 62) { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(2^62) -> Err: {e} | {e:?}") } }
        "try_reserve_claimed" => { let mut v: Vec<u8> = Vec::new(); println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed)); }
        "fill_claimed" => {
            // Trust the claim: reserve 1 GiB, then fill it from the (attacker-controlled) stream.
            let mut v: Vec<u8> = Vec::new();
            println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed));
            std::io::repeat(7).take(claimed as u64).read_to_end(&mut v).unwrap();
            println!("filled {} bytes", v.len());
        }
        "fill_capped" => {
            // Pre-allocate at most 1 MiB, and stop reading at a fixed body limit.
            const MAX_BODY: u64 = 64 << 20;
            let mut v: Vec<u8> = Vec::with_capacity(claimed.min(1 << 20));
            std::io::repeat(7).take(claimed as u64).take(MAX_BODY + 1).read_to_end(&mut v).unwrap();
            println!("read {} bytes, then rejected: over the {} byte limit = {}", v.len(), MAX_BODY, v.len() as u64 > MAX_BODY);
        }
        _ => unreachable!(),
    }
}
```
`sec/s1c_alloc_limits.rs`:
```rust
use std::hint::black_box;
use std::panic::catch_unwind;
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    match mode.as_str() {
        "with_capacity_1tib" => { let v: Vec<u8> = Vec::with_capacity(black_box(1 << 40)); black_box(v.as_ptr()); println!("got capacity {}", v.capacity()); }
        "with_capacity_2pow62" => { let v: Vec<u8> = Vec::with_capacity(black_box(1 << 62)); black_box(v.as_ptr()); println!("got capacity {}", v.capacity()); }
        "catch_unwind_2pow62" => { let r = catch_unwind(|| { let v: Vec<u8> = Vec::with_capacity(black_box(1 << 62)); black_box(v.as_ptr()); v.capacity() }); println!("catch_unwind returned is_err = {}", r.is_err()); }
        "try_reserve_1tib" => { let mut v: Vec<u8> = Vec::new(); let r = v.try_reserve(black_box(1 << 40)); black_box(v.as_ptr()); println!("try_reserve(2^40) -> {r:?}"); }
        "try_reserve_2pow62" => { let mut v: Vec<u8> = Vec::new(); let r = v.try_reserve(black_box(1 << 62)); black_box(v.as_ptr()); match r { Ok(()) => println!("reserved"), Err(e) => println!("try_reserve(2^62) -> Err: {e} | {e:?}") } }
        _ => unreachable!(),
    }
}
```
`sec/s2_depth/Cargo.toml`:
```toml
[package]
name = "s2_depth"
version = "0.1.0"
edition = "2024"

[dependencies]
serde_json = "1"
```
`sec/s2_depth/src/main.rs`:
```rust
// Untrusted nesting: serde_json's recursion limit, a naive recursive parser, and a depth-limited one.
fn nested(depth: usize) -> String {
    "[".repeat(depth) + &"]".repeat(depth)
}
fn naive(b: &[u8], i: &mut usize) -> usize {
    if *i < b.len() && b[*i] == b'[' {
        *i += 1;
        let d = naive(b, i) + 1;
        *i += 1;
        d
    } else {
        0
    }
}
fn limited(b: &[u8], i: &mut usize, depth: usize, max: usize) -> Result<usize, String> {
    if depth > max {
        return Err(format!("nesting deeper than {max}"));
    }
    if *i < b.len() && b[*i] == b'[' {
        *i += 1;
        let d = limited(b, i, depth + 1, max)? + 1;
        *i += 1;
        Ok(d)
    } else {
        Ok(0)
    }
}
fn main() {
    let mode = std::env::args().nth(1).unwrap();
    match mode.as_str() {
        "serde" => {
            for d in [127, 128, 129, 1_000_000] {
                let r: Result<serde_json::Value, _> = serde_json::from_str(&nested(d));
                let shown = match r {
                    Ok(_) => "Ok".to_string(),
                    Err(e) => format!("Err: {e}"),
                };
                println!("serde_json depth {d:>7}: {shown}");
            }
        }
        "naive" => {
            let s = nested(1_000_000);
            let mut i = 0;
            println!("naive parser depth = {}", naive(s.as_bytes(), &mut i));
        }
        "limited" => {
            let s = nested(1_000_000);
            let mut i = 0;
            println!("depth-limited parser -> {:?}", limited(s.as_bytes(), &mut i, 0, 256));
        }
        _ => unreachable!(),
    }
}
```
`sec/s3_path_join.rs`:
```rust
use std::path::{Component, Path, PathBuf};
fn safe_join(base: &Path, user: &str) -> Result<PathBuf, String> {
    let rel = Path::new(user);
    for c in rel.components() {
        match c {
            Component::Normal(_) | Component::CurDir => {}
            other => return Err(format!("rejected component {other:?} in {user:?}")),
        }
    }
    Ok(base.join(rel))
}
fn main() {
    let base = Path::new("/srv/uploads");
    for user in ["report.pdf", "/var/lib/app/secret.key", "../../var/lib/app/secret.key", "a/../../x", "./ok/./x.txt"] {
        println!("{:<32} join -> {:<44} safe_join -> {:?}", format!("{user:?}"), base.join(user).display().to_string(), safe_join(base, user));
    }
    let mut p = PathBuf::from("/srv/uploads");
    p.push("/tmp/x");
    println!("PathBuf::push(\"/tmp/x\") on /srv/uploads -> {}", p.display());
}
```
`sec/s4_command.rs`:
```rust
use std::process::Command;
fn main() {
    // A file name typed by a user, carrying a second shell command after the semicolon.
    let user_input = "report.txt; echo second-command-ran";
    let a = Command::new("echo").arg(user_input).output().unwrap();
    println!("Command::new(\"echo\").arg(input)           -> {:?}", String::from_utf8_lossy(&a.stdout));
    let script = format!("echo {user_input}");
    let b = Command::new("sh").arg("-c").arg(script).output().unwrap();
    println!("sh -c with the input pasted into the script -> {:?}", String::from_utf8_lossy(&b.stdout));
    let c = Command::new("sh").args(["-c", "echo \"$1\"", "sh", user_input]).output().unwrap();
    println!("sh -c 'echo \"$1\"' with the input as $1    -> {:?}", String::from_utf8_lossy(&c.stdout));
}
```
`sec/s5_debug_secret.rs`:
```rust
use std::fmt;
#[derive(Debug)]
#[allow(dead_code)]
struct LoginPlain { user: String, password: String }
struct Secret<T>(T);
impl<T> fmt::Debug for Secret<T> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str("[REDACTED]") }
}
impl<T> Secret<T> { fn expose(&self) -> &T { &self.0 } }
#[derive(Debug)]
#[allow(dead_code)]
struct Login { user: String, password: Secret<String> }
fn main() {
    let a = LoginPlain { user: "ana".into(), password: "s3cr3t-value".into() };
    println!("derive(Debug), plain field : {a:?}");
    let b = Login { user: "ana".into(), password: Secret("s3cr3t-value".into()) };
    println!("derive(Debug), Secret field: {b:?}");
    println!("explicit access still works: len = {}", b.password.expose().len());
}
```
`sec/s6_overflow.rs`:
```rust
use std::hint::black_box;
use std::time::Instant;
fn main() {
    let n = 50_000_000u32;
    let data: Vec<u32> = (0..n).map(|i| i % 1000).collect();
    for round in 1..=3 {
        let t = Instant::now();
        let mut s: u64 = 0;
        for &d in black_box(&data) { s += d as u64; }
        black_box(s);
        println!("round {round}: sum of {n} u32 values into a u64: {:?}", t.elapsed());
    }
    let x: u8 = black_box(255);
    let z = x + black_box(1);
    println!("255u8 + 1 = {z}");
}
```
`sec/s6_profile/Cargo.toml`:
```toml
[package]
name = "s6_profile"
version = "0.1.0"
edition = "2024"

[profile.release]
overflow-checks = true
```
`sec/s6_profile/src/main.rs`:
```rust
fn main() {
    let x: u8 = std::hint::black_box(255);
    let y = x + 1;
    println!("255u8 + 1 = {y}");
}
```
`sec/s7_forbid.rs`:
```rust
#![forbid(unsafe_code)]
fn main() {
    let x = 5u32;
    #[allow(unsafe_code)]
    let y = unsafe { std::ptr::read(&x) };
    println!("{y}");
}
```
`sec/s7b_forbid_plain.rs`:
```rust
#![forbid(unsafe_code)]
fn main() {
    let x = 5u32;
    let y = unsafe { std::ptr::read(&x) };
    println!("{y}");
}
```
`sec/s8_take.rs`:
```rust
use std::io::{self, Read};
const LIMIT: u64 = 1 << 20;
fn read_limited(r: impl Read) -> io::Result<Vec<u8>> {
    let mut buf = Vec::new();
    r.take(LIMIT + 1).read_to_end(&mut buf)?;
    if buf.len() as u64 > LIMIT {
        return Err(io::Error::new(io::ErrorKind::InvalidData, format!("body larger than {LIMIT} bytes")));
    }
    Ok(buf)
}
fn main() {
    println!("endless source (io::repeat) -> {:?}", read_limited(io::repeat(b'x')).map(|b| b.len()));
    println!("small source (12 bytes)     -> {:?}", read_limited(&b"hello, world"[..]).map(|b| b.len()));
}
```
`sec/s9_random.rs`:
```rust
fn main() {
    let x: u64 = std::random::random(..);
    println!("{x}");
}
```
`sec/run_sec_final.sh`:
```sh
set -u
cd /lab
echo "overcommit_memory=$(cat /proc/sys/vm/overcommit_memory) memory.max=$(cat /sys/fs/cgroup/memory.max)"
for f in s1_alloc_limits s1c_alloc_limits s3_path_join s4_command s5_debug_secret s8_take; do rustc --edition 2024 -O -o /tmp/$f $f.rs 2>&1 | grep -E "^error" -A5; done
run() { echo "--- $*"; "$@" > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; }
echo "=== S1 allocation size limits"
run /tmp/s1_alloc_limits with_capacity_max
run /tmp/s1_alloc_limits catch_unwind_overflow
for m in with_capacity_1tib with_capacity_2pow62 catch_unwind_2pow62 try_reserve_1tib try_reserve_2pow62; do run /tmp/s1c_alloc_limits $m; done
run /tmp/s1_alloc_limits capped
echo "=== S2 nesting depth"
cd /lab/s2_depth && cargo build --release -q 2>&1 | tail -3
for m in serde limited naive; do run ./target/release/s2_depth $m; done
cd /lab
echo "=== S3 Path::join"; /tmp/s3_path_join
echo "=== S4 Command"; /tmp/s4_command
echo "=== S5 Debug"; /tmp/s5_debug_secret
echo "=== S6 overflow checks"
rustc --edition 2024 -O -o /tmp/ov_off s6_overflow.rs 2>/dev/null; rustc --edition 2024 -O -C overflow-checks=on -o /tmp/ov_on s6_overflow.rs 2>/dev/null
run /tmp/ov_off
run /tmp/ov_on
cd /lab/s6_profile && cargo build --release -q 2>&1 | tail -3; run ./target/release/s6_profile; cd /lab
echo "=== S7 forbid(unsafe_code)"
echo "--- plain unsafe block"; rustc --edition 2024 -o /tmp/s7b s7b_forbid_plain.rs 2>&1 | grep -E "^error|-->" | head -6
echo "--- inner #[allow(unsafe_code)]"; rustc --edition 2024 -o /tmp/s7 s7_forbid.rs 2>&1 | grep -E "^error|-->" | head -6
echo "=== S8 Read::take"; /tmp/s8_take
echo "=== S9 std::random"; rustc --edition 2024 -o /tmp/s9 s9_random.rs 2>&1 | grep -E "^error|= note: see" | head -3
```
`sec/run_sec3.sh`:
```sh
set -u
cd /lab
echo "memory.max=$(cat /sys/fs/cgroup/memory.max 2>/dev/null)"
rustc --edition 2024 -O -o /tmp/s1b s1b_alloc_limits.rs 2>&1 | grep -E "^error" -A5
for m in try_reserve_claimed fill_claimed fill_capped; do echo "--- $m"; /tmp/s1b $m > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; done
```
`sec/run_sec.sh`:
```sh
set -u
cd /lab
for f in s1_alloc_limits s3_path_join s4_command s5_debug_secret s8_take; do rustc --edition 2024 -O -o /tmp/$f $f.rs 2>&1 | grep -E "^error" -A5; done
echo "=== s1 allocation limits"
for m in with_capacity_max catch_unwind_overflow with_capacity_1tib catch_unwind_1tib try_reserve_1tib try_reserve_max capped; do
  echo "--- $m"; /tmp/s1_alloc_limits $m 2>&1 | grep -v "^note: run with" ; echo "exit=$?"
done
echo "=== s2 nesting depth"
cd /lab/s2_depth && cargo build --release -q 2>&1 | tail -3
for m in serde limited naive; do echo "--- $m"; ./target/release/s2_depth $m 2>&1 | tail -3; echo "exit=$?"; done
grep -A2 'name = "serde_json"' Cargo.lock | head -3
cd /lab
echo "=== s3 Path::join"; /tmp/s3_path_join
echo "=== s4 Command"; /tmp/s4_command
echo "=== s5 Debug"; /tmp/s5_debug_secret
echo "=== s6 overflow checks"
rustc --edition 2024 -O -o /tmp/ov_off s6_overflow.rs 2>&1 | grep -E "^error" -A3
rustc --edition 2024 -O -C overflow-checks=on -o /tmp/ov_on s6_overflow.rs 2>&1 | grep -E "^error" -A3
echo "--- -O (release default, overflow-checks off)"; /tmp/ov_off 2>&1 | grep -v "^note: run with"; echo "exit=$?"
echo "--- -O -C overflow-checks=on"; /tmp/ov_on 2>&1 | grep -v "^note: run with"; echo "exit=$?"
cd /lab/s6_profile && cargo build --release -q 2>&1 | tail -3; echo "--- cargo release profile with overflow-checks = true"; ./target/release/s6_profile 2>&1 | grep -v "^note: run with"; echo "exit=$?"; cd /lab
echo "=== s7 forbid(unsafe_code)"
echo "--- plain unsafe block"; rustc --edition 2024 -o /tmp/s7b s7b_forbid_plain.rs 2>&1 | grep -E "^error|^ *= note|-->" | head -6
echo "--- inner #[allow(unsafe_code)]"; rustc --edition 2024 -o /tmp/s7 s7_forbid.rs 2>&1 | grep -E "^error|-->" | head -6
echo "=== s8 Read::take"; /tmp/s8_take
echo "=== s9 std::random on stable"; rustc --edition 2024 -o /tmp/s9 s9_random.rs 2>&1 | grep -E "^error|= note|= help" | head -6; echo "--- nightly"; rustc +nightly --edition 2024 -o /tmp/s9n s9_random.rs 2>&1 | grep -E "^error|= note|= help" | head -6
```
The x86-64 overcommit runs (§4.3) add these files; `run_overcommit.ps1` ran on the Windows host, in PowerShell:
`sec/s1d_alloc_sizes.rs`:
```rust
// Where does each overcommit mode draw the line? try_reserve for a list of sizes (GiB), each in a fresh Vec.
// try_reserve returns Err instead of aborting, so one process can probe every size.
use std::hint::black_box;
fn main() {
    for gib in [1u64, 4, 8, 12, 16, 20, 24, 32, 1024] {
        let mut v: Vec<u8> = Vec::new();
        let r = v.try_reserve(black_box((gib << 30) as usize));
        black_box(v.as_ptr());
        println!("try_reserve({gib:>4} GiB) -> {}", if r.is_ok() { "Ok".to_string() } else { format!("Err ({})", r.unwrap_err()) });
    }
}
```
`sec/build_s1.sh`:
```sh
set -u
cd /lab
# Build step of the overcommit runs (run once, under the host's original mode, before the mode is changed)
for f in s1_alloc_limits s1c_alloc_limits s1d_alloc_sizes; do rustc --edition 2024 -O -o /tmp/$f $f.rs 2>&1 | grep -E "^error" -A5; done
ls /tmp/s1_alloc_limits /tmp/s1c_alloc_limits /tmp/s1d_alloc_sizes
```
`sec/run_s1.sh`:
```sh
set -u
cd /lab
# The S1 block of run_sec_final.sh, with the binaries built beforehand by build_s1.sh, plus the commit figures and s1d.
echo "overcommit_memory=$(cat /proc/sys/vm/overcommit_memory) memory.max=$(cat /sys/fs/cgroup/memory.max)"
grep -E "MemTotal|SwapTotal|CommitLimit|Committed_AS" /proc/meminfo | tr -s ' ' | tr '\n' ' '; echo
run() { echo "--- $*"; "$@" > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; }
echo "=== S1 allocation size limits"
run /tmp/s1_alloc_limits with_capacity_max
run /tmp/s1_alloc_limits catch_unwind_overflow
for m in with_capacity_1tib with_capacity_2pow62 catch_unwind_2pow62 try_reserve_1tib try_reserve_2pow62; do run /tmp/s1c_alloc_limits $m; done
run /tmp/s1_alloc_limits capped
echo "=== s1d try_reserve sizes"
run /tmp/s1d_alloc_sizes
```
`sec/build_sec3.sh`:
```sh
set -u
cd /lab
rustc --edition 2024 -O -o /tmp/s1b s1b_alloc_limits.rs 2>&1 | grep -E "^error" -A5; ls /tmp/s1b
```
`sec/run_sec3_exec.sh`:
```sh
set -u
cd /lab
# run_sec3.sh without its rustc line: /tmp/s1b was built in this same container (by build_sec3.sh) before the mode changed
echo "memory.max=$(cat /sys/fs/cgroup/memory.max 2>/dev/null) overcommit_memory=$(cat /proc/sys/vm/overcommit_memory)"
for m in try_reserve_claimed fill_claimed fill_capped; do echo "--- $m"; /tmp/s1b $m > /tmp/o.txt 2>&1; echo "exit=$?"; sed '/^$/d' /tmp/o.txt; done
```
`sec/run_overcommit.ps1`:
```powershell
# S1 and S2 under vm.overcommit_memory 1, 0 and 2 (x86-64, Docker Desktop on Windows 11).
# The mode is kernel-wide and the WSL distributions share the kernel with Docker's containers, so it is set from WSL.
$sec = $PSScriptRoot; $out = "$sec\out_overcommit_x64.txt"
docker run -d --name t76a -v "${sec}:/lab" -w /lab rustlab-bp:1 sleep infinity | Out-Null
docker run -d --name t76b --memory=256m --memory-swap=256m -v "${sec}:/lab" -w /lab rustlab-bp:1 sleep infinity | Out-Null
docker exec t76a sh build_s1.sh; docker exec t76b sh build_sec3.sh   # built under the original mode (1)
function Run-Mode($m) {
  "######## vm.overcommit_memory=$m ($(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'))"
  "VM load average: $((wsl -d Ubuntu-24.04 -- cat /proc/loadavg).Trim())"
  docker exec t76a sh run_s1.sh
  "######## S2 in the container with --memory=256m --memory-swap=256m"
  docker exec t76b sh run_sec3_exec.sh
}
$log = @()
$log += Run-Mode 1
foreach ($m in 0, 2) {
  try {
    wsl -d Ubuntu-24.04 -u root -- sysctl -w vm.overcommit_memory=$m | Out-Null
    $log += Run-Mode $m
  } finally {
    wsl -d Ubuntu-24.04 -u root -- sysctl -w vm.overcommit_memory=1 | Out-Null
  }
}
$log += "######## restored: vm.overcommit_memory=$((wsl -d Ubuntu-24.04 -u root -- cat /proc/sys/vm/overcommit_memory).Trim()) (Ubuntu-24.04), $((docker exec t76a cat /proc/sys/vm/overcommit_memory).Trim()) (container)"
$log | Set-Content -Encoding utf8NoBOM $out
docker rm -f t76a t76b | Out-Null
```
</details>

<details><summary>Untrusted-input output (`run_sec_final.sh`, then `run_sec3.sh` with `--memory=256m --memory-swap=256m`)</summary>

Labels in this output against the table: `S1` = S1 and S2 (the container part at the end is S2); `S2 nesting depth` = S3; `S3` = S4; `S4` = S5; `S5` = S6; `S6` = S7; `S7` = S8; `S8 Read::take` = S10; `S9` = S9.

```text
 7:11  up 2 days, 22:07, 1 user, load averages: 9.48 6.28 4.54
overcommit_memory=1 memory.max=max
=== S1 allocation size limits
--- /tmp/s1_alloc_limits with_capacity_max
exit=101
thread 'main' (128) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- /tmp/s1_alloc_limits catch_unwind_overflow
exit=0
thread 'main' (130) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
catch_unwind(with_capacity(usize::MAX)) -> is_err = true
--- /tmp/s1c_alloc_limits with_capacity_1tib
exit=0
got capacity 1099511627776
--- /tmp/s1c_alloc_limits with_capacity_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted
--- /tmp/s1c_alloc_limits catch_unwind_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted
--- /tmp/s1c_alloc_limits try_reserve_1tib
exit=0
try_reserve(2^40) -> Ok(())
--- /tmp/s1c_alloc_limits try_reserve_2pow62
exit=0
try_reserve(2^62) -> Err: memory allocation failed because the memory allocator returned an error | TryReserveError { kind: AllocError { layout: Layout { size: 4611686018427387904, align: 1 (1 << 0) }, non_exhaustive: () } }
--- /tmp/s1_alloc_limits capped
exit=0
claimed length 4294967295, pre-allocated 1048576
=== S2 nesting depth
--- ./target/release/s2_depth serde
exit=0
serde_json depth     127: Ok
serde_json depth     128: Err: recursion limit exceeded at line 1 column 128
serde_json depth     129: Err: recursion limit exceeded at line 1 column 128
serde_json depth 1000000: Err: recursion limit exceeded at line 1 column 128
--- ./target/release/s2_depth limited
exit=0
depth-limited parser -> Err("nesting deeper than 256")
--- ./target/release/s2_depth naive
exit=134
thread 'main' (160) has overflowed its stack
fatal runtime error: stack overflow, aborting
Aborted
=== S3 Path::join
"report.pdf"                     join -> /srv/uploads/report.pdf                      safe_join -> Ok("/srv/uploads/report.pdf")
"/var/lib/app/secret.key"        join -> /var/lib/app/secret.key                      safe_join -> Err("rejected component RootDir in \"/var/lib/app/secret.key\"")
"../../var/lib/app/secret.key"   join -> /srv/uploads/../../var/lib/app/secret.key    safe_join -> Err("rejected component ParentDir in \"../../var/lib/app/secret.key\"")
"a/../../x"                      join -> /srv/uploads/a/../../x                       safe_join -> Err("rejected component ParentDir in \"a/../../x\"")
"./ok/./x.txt"                   join -> /srv/uploads/./ok/./x.txt                    safe_join -> Ok("/srv/uploads/./ok/./x.txt")
PathBuf::push("/tmp/x") on /srv/uploads -> /tmp/x
=== S4 Command
Command::new("echo").arg(input)           -> "report.txt; echo second-command-ran\n"
sh -c with the input pasted into the script -> "report.txt\nsecond-command-ran\n"
sh -c 'echo "$1"' with the input as $1    -> "report.txt; echo second-command-ran\n"
=== S5 Debug
derive(Debug), plain field : LoginPlain { user: "ana", password: "s3cr3t-value" }
derive(Debug), Secret field: Login { user: "ana", password: [REDACTED] }
explicit access still works: len = 12
=== S6 overflow checks
--- /tmp/ov_off
exit=0
round 1: sum of 50000000 u32 values into a u64: 15.627975ms
round 2: sum of 50000000 u32 values into a u64: 5.910355ms
round 3: sum of 50000000 u32 values into a u64: 5.03356ms
255u8 + 1 = 0
--- /tmp/ov_on
exit=101
round 1: sum of 50000000 u32 values into a u64: 20.199908ms
round 2: sum of 50000000 u32 values into a u64: 17.695191ms
round 3: sum of 50000000 u32 values into a u64: 16.628479ms
thread 'main' (208) panicked at s6_overflow.rs:14:13:
attempt to add with overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- ./target/release/s6_profile
exit=101
thread 'main' (222) panicked at src/main.rs:3:13:
attempt to add with overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
=== S7 forbid(unsafe_code)
--- plain unsafe block
error: usage of an `unsafe` block
 --> s7b_forbid_plain.rs:4:13
 --> s7b_forbid_plain.rs:1:11
error: aborting due to 1 previous error
--- inner #[allow(unsafe_code)]
error[E0453]: allow(unsafe_code) incompatible with previous forbid
 --> s7_forbid.rs:4:13
error: usage of an `unsafe` block
 --> s7_forbid.rs:5:13
 --> s7_forbid.rs:1:11
error: aborting due to 2 previous errors
=== S8 Read::take
endless source (io::repeat) -> Err(Custom { kind: InvalidData, error: "body larger than 1048576 bytes" })
small source (12 bytes)     -> Ok(12)
=== S9 std::random
error[E0658]: use of unstable library feature `random`
  = note: see issue #130703 <https://github.com/rust-lang/rust/issues/130703> for more information
error: aborting due to 1 previous error
######## S1 in a container with --memory=256m --memory-swap=256m
memory.max=268435456
--- try_reserve_claimed
exit=0
try_reserve(1 GiB) -> Ok(())
--- fill_claimed
exit=137
try_reserve(1 GiB) -> Ok(())
Killed
--- fill_capped
exit=0
read 67108865 bytes, then rejected: over the 67108864 byte limit = true
 7:11  up 2 days, 22:07, 1 user, load averages: 9.48 6.28 4.54
```

First run of S7 (`run_sec.sh`, the earlier version of the script; its `exit=` lines are the status of a `grep` pipe, not of the program):

```text
=== s6 overflow checks
--- -O (release default, overflow-checks off)
round 1: sum of 50000000 u32 values into a u64: 22.881328ms
round 2: sum of 50000000 u32 values into a u64: 10.680517ms
round 3: sum of 50000000 u32 values into a u64: 9.413348ms
255u8 + 1 = 0
exit=0
--- -O -C overflow-checks=on
round 1: sum of 50000000 u32 values into a u64: 32.690803ms
round 2: sum of 50000000 u32 values into a u64: 30.999008ms
round 3: sum of 50000000 u32 values into a u64: 27.657336ms

thread 'main' (317) panicked at s6_overflow.rs:14:13:
attempt to add with overflow
exit=0
--- cargo release profile with overflow-checks = true

thread 'main' (354) panicked at src/main.rs:3:13:
attempt to add with overflow
exit=0
```
</details>

<details><summary>Untrusted-input output, x86-64, three overcommit modes (`run_overcommit.ps1`)</summary>

```text
######## vm.overcommit_memory=1 (2026-12-02 15:08:17 +07:00)
VM load average: 4.95 6.96 4.82 2/447 21
overcommit_memory=1 memory.max=max
MemTotal: 16268040 kB SwapTotal: 4194304 kB CommitLimit: 12328324 kB Committed_AS: 3242996 kB 
=== S1 allocation size limits
--- /tmp/s1_alloc_limits with_capacity_max
exit=101
thread 'main' (127) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- /tmp/s1_alloc_limits catch_unwind_overflow
exit=0
thread 'main' (129) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
catch_unwind(with_capacity(usize::MAX)) -> is_err = true
--- /tmp/s1c_alloc_limits with_capacity_1tib
exit=0
got capacity 1099511627776
--- /tmp/s1c_alloc_limits with_capacity_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits catch_unwind_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits try_reserve_1tib
exit=0
try_reserve(2^40) -> Ok(())
--- /tmp/s1c_alloc_limits try_reserve_2pow62
exit=0
try_reserve(2^62) -> Err: memory allocation failed because the memory allocator returned an error | TryReserveError { kind: AllocError { layout: Layout { size: 4611686018427387904, align: 1 (1 << 0) }, non_exhaustive: () } }
--- /tmp/s1_alloc_limits capped
exit=0
claimed length 4294967295, pre-allocated 1048576
=== s1d try_reserve sizes
--- /tmp/s1d_alloc_sizes
exit=0
try_reserve(   1 GiB) -> Ok
try_reserve(   4 GiB) -> Ok
try_reserve(   8 GiB) -> Ok
try_reserve(  12 GiB) -> Ok
try_reserve(  16 GiB) -> Ok
try_reserve(  20 GiB) -> Ok
try_reserve(  24 GiB) -> Ok
try_reserve(  32 GiB) -> Ok
try_reserve(1024 GiB) -> Ok
######## S2 in the container with --memory=256m --memory-swap=256m
memory.max=268435456 overcommit_memory=1
--- try_reserve_claimed
exit=0
try_reserve(1 GiB) -> Ok(())
--- fill_claimed
exit=137
try_reserve(1 GiB) -> Ok(())
Killed
--- fill_capped
exit=0
read 67108865 bytes, then rejected: over the 67108864 byte limit = true
######## vm.overcommit_memory=0 (2026-12-02 15:08:18 +07:00)
VM load average: 4.95 6.96 4.82 2/447 27
overcommit_memory=0 memory.max=max
MemTotal: 16268040 kB SwapTotal: 4194304 kB CommitLimit: 12328324 kB Committed_AS: 3517124 kB 
=== S1 allocation size limits
--- /tmp/s1_alloc_limits with_capacity_max
exit=101
thread 'main' (156) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- /tmp/s1_alloc_limits catch_unwind_overflow
exit=0
thread 'main' (158) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
catch_unwind(with_capacity(usize::MAX)) -> is_err = true
--- /tmp/s1c_alloc_limits with_capacity_1tib
exit=134
memory allocation of 1099511627776 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits with_capacity_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits catch_unwind_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits try_reserve_1tib
exit=0
try_reserve(2^40) -> Err(TryReserveError { kind: AllocError { layout: Layout { size: 1099511627776, align: 1 (1 << 0) }, non_exhaustive: () } })
--- /tmp/s1c_alloc_limits try_reserve_2pow62
exit=0
try_reserve(2^62) -> Err: memory allocation failed because the memory allocator returned an error | TryReserveError { kind: AllocError { layout: Layout { size: 4611686018427387904, align: 1 (1 << 0) }, non_exhaustive: () } }
--- /tmp/s1_alloc_limits capped
exit=0
claimed length 4294967295, pre-allocated 1048576
=== s1d try_reserve sizes
--- /tmp/s1d_alloc_sizes
exit=0
try_reserve(   1 GiB) -> Ok
try_reserve(   4 GiB) -> Ok
try_reserve(   8 GiB) -> Ok
try_reserve(  12 GiB) -> Ok
try_reserve(  16 GiB) -> Ok
try_reserve(  20 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(  24 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(  32 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(1024 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
######## S2 in the container with --memory=256m --memory-swap=256m
memory.max=268435456 overcommit_memory=0
--- try_reserve_claimed
exit=0
try_reserve(1 GiB) -> Ok(())
--- fill_claimed
exit=137
try_reserve(1 GiB) -> Ok(())
Killed
--- fill_capped
exit=0
read 67108865 bytes, then rejected: over the 67108864 byte limit = true
######## vm.overcommit_memory=2 (2026-12-02 15:08:20 +07:00)
VM load average: 4.95 6.93 4.82 2/449 36
overcommit_memory=2 memory.max=max
MemTotal: 16268040 kB SwapTotal: 4194304 kB CommitLimit: 12328324 kB Committed_AS: 3506552 kB 
=== S1 allocation size limits
--- /tmp/s1_alloc_limits with_capacity_max
exit=101
thread 'main' (185) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- /tmp/s1_alloc_limits catch_unwind_overflow
exit=0
thread 'main' (187) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc/src/raw_vec/mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
catch_unwind(with_capacity(usize::MAX)) -> is_err = true
--- /tmp/s1c_alloc_limits with_capacity_1tib
exit=134
memory allocation of 1099511627776 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits with_capacity_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits catch_unwind_2pow62
exit=134
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
Aborted (core dumped)
--- /tmp/s1c_alloc_limits try_reserve_1tib
exit=0
try_reserve(2^40) -> Err(TryReserveError { kind: AllocError { layout: Layout { size: 1099511627776, align: 1 (1 << 0) }, non_exhaustive: () } })
--- /tmp/s1c_alloc_limits try_reserve_2pow62
exit=0
try_reserve(2^62) -> Err: memory allocation failed because the memory allocator returned an error | TryReserveError { kind: AllocError { layout: Layout { size: 4611686018427387904, align: 1 (1 << 0) }, non_exhaustive: () } }
--- /tmp/s1_alloc_limits capped
exit=0
claimed length 4294967295, pre-allocated 1048576
=== s1d try_reserve sizes
--- /tmp/s1d_alloc_sizes
exit=0
try_reserve(   1 GiB) -> Ok
try_reserve(   4 GiB) -> Ok
try_reserve(   8 GiB) -> Ok
try_reserve(  12 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(  16 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(  20 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(  24 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(  32 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
try_reserve(1024 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
######## S2 in the container with --memory=256m --memory-swap=256m
memory.max=268435456 overcommit_memory=2
--- try_reserve_claimed
exit=0
try_reserve(1 GiB) -> Ok(())
--- fill_claimed
exit=137
try_reserve(1 GiB) -> Ok(())
Killed
--- fill_capped
exit=0
read 67108865 bytes, then rejected: over the 67108864 byte limit = true
######## restored: vm.overcommit_memory=1 (Ubuntu-24.04), 1 (container)
```
</details>

<details><summary>S1 and S2 natively on Windows: programs, script and output (`native/sec/run_native_s1.ps1`)</summary>

`native/sec/` holds copies of `s1_alloc_limits.rs`, `s1c_alloc_limits.rs` and `s1d_alloc_sizes.rs` (listed above) and these files.

`native/sec/s1e_commit_probe.rs`:
```rust
// T-76 follow-up on Windows: where between 32 GiB and 1 TiB does try_reserve start to fail, and is a granted
// reservation charged against the commit limit while it is held?
// probe <GiB>...   try_reserve each size in a fresh Vec (size and pointer through black_box), print Ok or Err
// hold <GiB> <s>   try_reserve that size, print the result, keep the Vec for <s> seconds, then exit
use std::hint::black_box;
fn main() {
    let a: Vec<String> = std::env::args().skip(1).collect();
    match a[0].as_str() {
        "probe" => for g in &a[1..] {
            let gib: u64 = g.parse().unwrap();
            let mut v: Vec<u8> = Vec::new();
            let r = v.try_reserve(black_box((gib << 30) as usize));
            black_box(v.as_ptr());
            println!("try_reserve({gib:>4} GiB) -> {}", if r.is_ok() { "Ok" } else { "Err" });
        },
        "hold" => {
            let gib: u64 = a[1].parse().unwrap();
            let secs: u64 = a[2].parse().unwrap();
            let mut v: Vec<u8> = Vec::new();
            let r = v.try_reserve(black_box((gib << 30) as usize));
            black_box(v.as_ptr());
            println!("hold: try_reserve({gib} GiB) -> {}", if r.is_ok() { "Ok" } else { "Err" });
            std::thread::sleep(std::time::Duration::from_secs(secs));
            black_box(&v);
        }
        _ => unreachable!(),
    }
}
```
`native/sec/s1w_job.rs`:
```rust
// S2 natively on Windows: the s1b modes, run inside a Job Object that limits the memory this process may commit.
// A Job Object with JOB_OBJECT_LIMIT_PROCESS_MEMORY is the nearest Windows counterpart of a 256 MiB container.
// No crates: the four kernel32 functions and the two structs are declared here.
use std::ffi::c_void;
use std::io::Read;

#[repr(C)]
#[derive(Default)]
struct BasicLimit { per_process_user_time: i64, per_job_user_time: i64, limit_flags: u32, min_ws: usize, max_ws: usize, active_process_limit: u32, affinity: usize, priority_class: u32, scheduling_class: u32 }
#[repr(C)]
#[derive(Default)]
struct IoCounters { r: u64, w: u64, o: u64, rb: u64, wb: u64, ob: u64 }
#[repr(C)]
#[derive(Default)]
struct ExtendedLimit { basic: BasicLimit, io: IoCounters, process_memory_limit: usize, job_memory_limit: usize, peak_process_memory_used: usize, peak_job_memory_used: usize }

const JOB_OBJECT_LIMIT_PROCESS_MEMORY: u32 = 0x0000_0100;
const JOB_OBJECT_EXTENDED_LIMIT_INFORMATION: i32 = 9;

#[link(name = "kernel32")]
unsafe extern "system" {
    fn CreateJobObjectW(attrs: *const c_void, name: *const u16) -> *mut c_void;
    fn SetInformationJobObject(job: *mut c_void, class: i32, info: *const c_void, len: u32) -> i32;
    fn AssignProcessToJobObject(job: *mut c_void, process: *mut c_void) -> i32;
    fn GetCurrentProcess() -> *mut c_void;
}

fn enter_job(limit_bytes: usize) {
    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        assert!(!job.is_null(), "CreateJobObjectW: {}", std::io::Error::last_os_error());
        let mut info = ExtendedLimit::default();
        info.basic.limit_flags = JOB_OBJECT_LIMIT_PROCESS_MEMORY;
        info.process_memory_limit = limit_bytes;
        let ok = SetInformationJobObject(job, JOB_OBJECT_EXTENDED_LIMIT_INFORMATION, &info as *const _ as *const c_void, std::mem::size_of::<ExtendedLimit>() as u32);
        assert!(ok != 0, "SetInformationJobObject: {}", std::io::Error::last_os_error());
        let ok = AssignProcessToJobObject(job, GetCurrentProcess());
        assert!(ok != 0, "AssignProcessToJobObject: {}", std::io::Error::last_os_error());
    }
    println!("in a Job Object with ProcessMemoryLimit = {} MiB", limit_bytes >> 20);
}

fn main() {
    let mut args = std::env::args().skip(1);
    let limit_mib: usize = args.next().unwrap().parse().unwrap();
    let mode = args.next().unwrap();
    if limit_mib > 0 { enter_job(limit_mib << 20); } else { println!("no Job Object limit"); }
    let claimed: usize = 1 << 30; // a length prefix that claims 1 GiB
    match mode.as_str() {
        "try_reserve_claimed" => { let mut v: Vec<u8> = Vec::new(); println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed)); }
        // The same call with the size and the pointer passed through black_box, so the optimizer cannot drop the unused allocation.
        "try_reserve_claimed_bb" => { let mut v: Vec<u8> = Vec::new(); let r = v.try_reserve(std::hint::black_box(claimed)); std::hint::black_box(v.as_ptr()); println!("try_reserve(black_box(1 GiB)) -> {r:?}"); }
        "fill_claimed" => {
            // Trust the claim: reserve 1 GiB, then fill it from the (attacker-controlled) stream.
            let mut v: Vec<u8> = Vec::new();
            println!("try_reserve(1 GiB) -> {:?}", v.try_reserve(claimed));
            std::io::repeat(7).take(claimed as u64).read_to_end(&mut v).unwrap();
            println!("filled {} bytes", v.len());
        }
        "fill_capped" => {
            // Pre-allocate at most 1 MiB, and stop reading at a fixed body limit.
            const MAX_BODY: u64 = 64 << 20;
            let mut v: Vec<u8> = Vec::with_capacity(claimed.min(1 << 20));
            std::io::repeat(7).take(claimed as u64).take(MAX_BODY + 1).read_to_end(&mut v).unwrap();
            println!("read {} bytes, then rejected: over the {} byte limit = {}", v.len(), MAX_BODY, v.len() as u64 > MAX_BODY);
        }
        _ => unreachable!(),
    }
}
```
`native/sec/run_native_s1.ps1` (PowerShell 7, unelevated):
```powershell
# T-76 natively on Windows: the S1 programs, the s1d size probe and S2 (s1b's modes) under a Job Object memory limit.
# Windows has no overcommit modes: every committed page counts against the commit limit (RAM plus page files).
# The commit counters are read before and after each probe, to see whether a refused request grew the page file.
$ErrorActionPreference = 'Continue'
$sec = $PSScriptRoot; $out = Join-Path $sec 'out_native_s1.txt'; $bin = Join-Path $sec 'bin'
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
New-Item -ItemType Directory -Force $bin | Out-Null
function Commit { $c = (Get-Counter '\Memory\Commit Limit', '\Memory\Committed Bytes').CounterSamples
  "commit limit $([math]::Round($c[0].CookedValue / 1GB, 2)) GiB, committed $([math]::Round($c[1].CookedValue / 1GB, 2)) GiB, page file $((Get-CimInstance Win32_PageFileUsage | ForEach-Object { "$($_.AllocatedBaseSize) MB allocated" }) -join ', ')" }
function Run([string]$exe, [string[]]$a) {
  "--- $exe $($a -join ' ')"
  $o = & (Join-Path $bin "$exe.exe") @a 2>&1 | ForEach-Object { "$_" }
  $rc = $LASTEXITCODE
  "exit=$rc (0x$('{0:X8}' -f $rc))"
  $o | Where-Object { $_ -ne '' }
}
$log = @()
$log += "######## Windows 11 x64 native (Smart App Control off), $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"
$log += "$(rustc +1.100.0 -V); host $((rustc +1.100.0 -vV | Select-String '^host:').ToString())"
$os = Get-CimInstance Win32_OperatingSystem
$log += "RAM $([math]::Round($os.TotalVisibleMemorySize / 1MB, 2)) GiB; $(Commit)"
foreach ($f in 's1_alloc_limits', 's1c_alloc_limits', 's1d_alloc_sizes', 's1e_commit_probe', 's1w_job') {
  $b = rustc +1.100.0 --edition 2024 -O -o (Join-Path $bin "$f.exe") (Join-Path $sec "$f.rs") 2>&1 | Select-String '^error' -Context 0, 5
  if ($b) { $log += "build $f failed:"; $log += $b }
}
$log += '=== S1 allocation size limits'
$log += Run s1_alloc_limits with_capacity_max
$log += Run s1_alloc_limits catch_unwind_overflow
foreach ($m in 'with_capacity_1tib', 'with_capacity_2pow62', 'catch_unwind_2pow62', 'try_reserve_1tib', 'try_reserve_2pow62') { $log += Run s1c_alloc_limits $m }
$log += Run s1_alloc_limits capped
$log += '=== s1d try_reserve sizes (twice: a refused request may grow a system-managed page file)'
foreach ($i in 1, 2) { $log += Commit; $log += Run s1d_alloc_sizes @() }
$log += Commit
$log += '=== s1e: finer sizes between 32 GiB and 1 TiB, then one 32 GiB reservation held for 4 s while the counters are read'
$vol = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"
$log += "page file settings: automatic = $((Get-CimInstance Win32_ComputerSystem).AutomaticManagedPagefile); C: size $([math]::Round($vol.Size / 1GB)) GiB, free $([math]::Round($vol.FreeSpace / 1GB)) GiB"
$log += Run s1e_commit_probe (@('probe') + @(32, 40, 48, 56, 64, 72, 80, 96, 128, 256, 512) | ForEach-Object { "$_" })
$log += Commit
$p = Start-Process -FilePath (Join-Path $bin 's1e_commit_probe.exe') -ArgumentList 'hold', '32', '4' -NoNewWindow -PassThru -RedirectStandardOutput (Join-Path $sec 'hold.txt')
Start-Sleep -Milliseconds 2000
$log += "while holding 32 GiB: $(Commit)"
$p.WaitForExit(); $log += Get-Content (Join-Path $sec 'hold.txt'); $log += "after exit: $(Commit)"
$log += '######## S2 without a limit, then in a Job Object with ProcessMemoryLimit = 256 MiB'
foreach ($lim in 0, 256) { foreach ($m in 'try_reserve_claimed', 'try_reserve_claimed_bb', 'fill_claimed', 'fill_capped') { $log += Run s1w_job "$lim", $m } }
$log += "######## end $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz'); $(Commit)"
$log | Set-Content -Encoding utf8NoBOM $out
$log
```
The finer probe after it, run once in the same shell:
```powershell
$bin='<native>\sec\bin'; $out='<native>\sec\out_native_s1e_fine.txt'; $log=@("######## s1e fine probe, Windows 11 x64 native (Smart App Control off), $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss zzz')"); $vol = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='C:'"; $log += "C: size $($vol.Size) bytes ($([math]::Round($vol.Size/1GB,2)) GiB), / 8 = $([math]::Round($vol.Size/8/1GB,2)) GiB; RAM $((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory) bytes"; foreach ($g in 72,73,74,75,76,77,78,79) { $c=(Get-Counter '\Memory\Committed Bytes').CounterSamples[0].CookedValue; $r = & "$bin\s1e_commit_probe.exe" probe $g; $log += "committed before $([math]::Round($c/1GB,2)) GiB: $r" }; $log | Set-Content -Encoding utf8NoBOM $out; $log
```
Output of both, with the lab folder `D:\Company\labs-windows\rust\native` shortened to `<native>`:
```text
######## Windows 11 x64 native (Smart App Control off), 2026-12-02 23:36:07 +07:00
rustc 1.100.0 (0ef1bc386 2026-11-09); host host: x86_64-pc-windows-msvc
RAM 31.79 GiB; commit limit 33.92 GiB, committed 18.14 GiB, page file 2176 MB allocated
=== S1 allocation size limits
--- s1_alloc_limits with_capacity_max
exit=101 (0x00000065)
thread 'main' (20320) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc\src\raw_vec\mod.rs:29:5:
capacity overflow
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- s1_alloc_limits catch_unwind_overflow
exit=0 (0x00000000)
thread 'main' (22716) panicked at /rustc/0ef1bc386059596dada8fb65b50425aab2ea637a/library/alloc\src\raw_vec\mod.rs:29:5:
capacity overflow
catch_unwind(with_capacity(usize::MAX)) -> is_err = true
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- s1c_alloc_limits with_capacity_1tib
exit=-1073740791 (0xC0000409)
memory allocation of 1099511627776 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- s1c_alloc_limits with_capacity_2pow62
exit=-1073740791 (0xC0000409)
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- s1c_alloc_limits catch_unwind_2pow62
exit=-1073740791 (0xC0000409)
memory allocation of 4611686018427387904 bytes failed
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- s1c_alloc_limits try_reserve_1tib
exit=0 (0x00000000)
try_reserve(2^40) -> Err(TryReserveError { kind: AllocError { layout: Layout { size: 1099511627776, align: 1 (1 << 0) }, non_exhaustive: () } })
--- s1c_alloc_limits try_reserve_2pow62
exit=0 (0x00000000)
try_reserve(2^62) -> Err: memory allocation failed because the memory allocator returned an error | TryReserveError { kind: AllocError { layout: Layout { size: 4611686018427387904, align: 1 (1 << 0) }, non_exhaustive: () } }
--- s1_alloc_limits capped
exit=0 (0x00000000)
claimed length 4294967295, pre-allocated 1048576
=== s1d try_reserve sizes (twice: a refused request may grow a system-managed page file)
commit limit 33.92 GiB, committed 17.97 GiB, page file 2176 MB allocated
--- s1d_alloc_sizes 
exit=0 (0x00000000)
try_reserve(   1 GiB) -> Ok
try_reserve(   4 GiB) -> Ok
try_reserve(   8 GiB) -> Ok
try_reserve(  12 GiB) -> Ok
try_reserve(  16 GiB) -> Ok
try_reserve(  20 GiB) -> Ok
try_reserve(  24 GiB) -> Ok
try_reserve(  32 GiB) -> Ok
try_reserve(1024 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
commit limit 33.92 GiB, committed 18.27 GiB, page file 2176 MB allocated
--- s1d_alloc_sizes 
exit=0 (0x00000000)
try_reserve(   1 GiB) -> Ok
try_reserve(   4 GiB) -> Ok
try_reserve(   8 GiB) -> Ok
try_reserve(  12 GiB) -> Ok
try_reserve(  16 GiB) -> Ok
try_reserve(  20 GiB) -> Ok
try_reserve(  24 GiB) -> Ok
try_reserve(  32 GiB) -> Ok
try_reserve(1024 GiB) -> Err (memory allocation failed because the memory allocator returned an error)
commit limit 33.92 GiB, committed 18.28 GiB, page file 2176 MB allocated
=== s1e: finer sizes between 32 GiB and 1 TiB, then one 32 GiB reservation held for 4 s while the counters are read
page file settings: automatic = True; C: size 476 GiB, free 308 GiB
--- s1e_commit_probe probe 32 40 48 56 64 72 80 96 128 256 512
exit=0 (0x00000000)
try_reserve(  32 GiB) -> Ok
try_reserve(  40 GiB) -> Ok
try_reserve(  48 GiB) -> Ok
try_reserve(  56 GiB) -> Ok
try_reserve(  64 GiB) -> Ok
try_reserve(  72 GiB) -> Ok
try_reserve(  80 GiB) -> Err
try_reserve(  96 GiB) -> Err
try_reserve( 128 GiB) -> Err
try_reserve( 256 GiB) -> Err
try_reserve( 512 GiB) -> Err
commit limit 33.92 GiB, committed 18.15 GiB, page file 2176 MB allocated
while holding 32 GiB: commit limit 51.3 GiB, committed 50.35 GiB, page file 19971 MB allocated
hold: try_reserve(32 GiB) -> Ok
after exit: commit limit 33.92 GiB, committed 18.24 GiB, page file 2176 MB allocated
######## S2 without a limit, then in a Job Object with ProcessMemoryLimit = 256 MiB
--- s1w_job 0 try_reserve_claimed
exit=0 (0x00000000)
no Job Object limit
try_reserve(1 GiB) -> Ok(())
--- s1w_job 0 try_reserve_claimed_bb
exit=0 (0x00000000)
no Job Object limit
try_reserve(black_box(1 GiB)) -> Ok(())
--- s1w_job 0 fill_claimed
exit=0 (0x00000000)
no Job Object limit
try_reserve(1 GiB) -> Ok(())
filled 1073741824 bytes
--- s1w_job 0 fill_capped
exit=0 (0x00000000)
no Job Object limit
read 67108865 bytes, then rejected: over the 67108864 byte limit = true
--- s1w_job 256 try_reserve_claimed
exit=0 (0x00000000)
in a Job Object with ProcessMemoryLimit = 256 MiB
try_reserve(1 GiB) -> Ok(())
--- s1w_job 256 try_reserve_claimed_bb
exit=0 (0x00000000)
in a Job Object with ProcessMemoryLimit = 256 MiB
try_reserve(black_box(1 GiB)) -> Err(TryReserveError { kind: AllocError { layout: Layout { size: 1073741824, align: 1 (1 << 0) }, non_exhaustive: () } })
--- s1w_job 256 fill_claimed
exit=101 (0x00000065)
in a Job Object with ProcessMemoryLimit = 256 MiB
try_reserve(1 GiB) -> Err(TryReserveError { kind: AllocError { layout: Layout { size: 1073741824, align: 1 (1 << 0) }, non_exhaustive: () } })
thread 'main' (6324) panicked at <native>\sec\s1w_job.rs:57:73:
called `Result::unwrap()` on an `Err` value: Kind(OutOfMemory)
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace
--- s1w_job 256 fill_capped
exit=0 (0x00000000)
in a Job Object with ProcessMemoryLimit = 256 MiB
read 67108865 bytes, then rejected: over the 67108864 byte limit = true
######## end 2026-12-02 23:36:32 +07:00; commit limit 33.92 GiB, committed 19.07 GiB, page file 2176 MB allocated
######## s1e fine probe, Windows 11 x64 native (Smart App Control off), 2026-12-02 23:36:59 +07:00
C: size 510835101696 bytes (475.75 GiB), / 8 = 59.47 GiB; RAM 34136264704 bytes
committed before 18.34 GiB: try_reserve(  72 GiB) -> Ok
committed before 18.38 GiB: try_reserve(  73 GiB) -> Err
committed before 18.23 GiB: try_reserve(  74 GiB) -> Err
committed before 18.24 GiB: try_reserve(  75 GiB) -> Err
committed before 18.25 GiB: try_reserve(  76 GiB) -> Err
committed before 18.33 GiB: try_reserve(  77 GiB) -> Err
committed before 18.37 GiB: try_reserve(  78 GiB) -> Err
committed before 18 GiB: try_reserve(  79 GiB) -> Err
```
</details>

### 4.4 Lints, formatting and documentation builds

| # | Question | Result ✅[^lab] |
|---|---|---|
| L1 | `[workspace.lints]` with `unsafe_code = "forbid"` and Clippy `pedantic` | `lib_a` (with `lints.workspace = true`): the `unsafe` block was an error and `pedantic` lints warned; `lib_b` (no `[lints]` table): neither, and Cargo warned "missing `[lints]` to inherit `[workspace.lints]`" (`cargo::missing_lints_inheritance`) |
| L2 | `pedantic = "warn"` next to `must_use_candidate = "allow"`, both at priority 0 | `error: lint group pedantic has the same priority (0) as a lint` (`clippy::lint_groups_priority`, deny by default); `pedantic = { level = "warn", priority = -1 }` is the fix used in L1 |
| L3 | `#![warn(clippy::restriction)]` | `clippy::blanket_clippy_restriction_lints` warned, then lints such as `missing_inline_in_public_items` and `implicit_return` fired on a one-line function |
| L4 | `#[expect(clippy::cast_possible_truncation, reason = …)]` on code that no longer casts | "this lint expectation is unfulfilled" (warning); an expectation that matched stayed silent |
| L5 | Clippy with and without `--all-targets` | Lints in `#[cfg(test)]` code (`len_zero`, `useless_vec`) appeared only with `--all-targets`; with `-- -D warnings` the run failed with exit 101 |
| L6 | Failing a build on warnings | Setting `RUSTFLAGS="-D warnings"` recompiled the crate (switching back reused the earlier build); `--config 'build.warnings="deny"'` failed the build ("warnings are denied by `build.warnings` configuration") without recompiling. The warning it denied was Cargo's own `missing_lints_inheritance`, which `RUSTFLAGS="-D warnings"` did not turn into an error: that build of `lib_b` succeeded ✅[^rerun]. On a crate with an unused variable, `build.warnings="deny"` also failed without recompiling ✅[^rerun] |
| L7 | `rust-version` and Clippy | Edition 2024 with `rust-version = "1.70"`: manifest error, edition 2024 needs 1.85; edition 2021: `(a + b - 1) / b` was not flagged at 1.70, `manual_div_ceil` fired at 1.80, and `manual_is_multiple_of` joined at 1.87 |
| L8 | `cargo fmt --check` | Exit 1 with a diff; under edition 2024 `use` lists sort `x1, x2, x10`, and with `style_edition = "2021"` in `rustfmt.toml` they sort `x1, x10, x2` |
| L9 | A broken intra-doc link (`[`Missing`]`) | `cargo doc`: a warning and exit 0; `RUSTDOCFLAGS="-D warnings" cargo doc`: exit 101 |
| L10 | An unused dependency (`itoa`) | Cargo itself warned "unused dependency `itoa`" (`cargo::unused_dependencies`, warn by default); `[lints.cargo] unused_dependencies = "allow"` silenced it. The source's `#![warn(unused_crate_dependencies)]` added nothing of its own: Cargo ran rustc with `--force-warn=unused_crate_dependencies` and `--json=…,unused-externs-silent` and reported the result as its own lint, so with that lint allowed nothing was printed ✅[^rerun] |

<details><summary>Lint projects and scripts</summary>

Not listed below: `lint/ws/lib_b/src/lib.rs`, a copy of `lib_a/src/lib.rs` (the L1 and L5 output points into it at the same lines); the manifests of `prio`, `blanket`, `fmt` and `docs` (package `docslab`) and `prio/src/lib.rs`, on which no result depends. The re-run used a copy of `lib_a/src/lib.rs` and minimal versions of the others, and reproduced the output line for line ✅[^rerun].

`lint/ws/Cargo.toml`:
```toml
[workspace]
members = ["lib_a", "lib_b"]
resolver = "3"

[workspace.lints.rust]
unsafe_code = "forbid"

[workspace.lints.clippy]
pedantic = { level = "warn", priority = -1 }
module_name_repetitions = "allow"
```
`lint/ws/lib_a/Cargo.toml`:
```toml
[package]
name = "lib_a"
version = "0.1.0"
edition = "2024"

[lints]
workspace = true
```
`lint/ws/lib_a/src/lib.rs`:
```rust
pub fn parse_port(s: &str) -> Result<u16, std::num::ParseIntError> { s.parse() }
#[expect(clippy::cast_possible_truncation, reason = "callers pass values below 256")]
pub fn low_byte(x: u32) -> u8 { x as u8 }
#[expect(clippy::cast_possible_truncation, reason = "kept after a refactor that removed the cast")]
pub fn same_byte(x: u8) -> u8 { x }
pub fn first(v: &[u8]) -> u8 { unsafe { *v.get_unchecked(0) } }
#[cfg(test)]
mod tests {
    #[test]
    fn empty_check() { let v = vec![1, 2]; assert!(!(v.len() == 0)); }
}
```
`lint/ws/lib_b/Cargo.toml`:
```toml
[package]
name = "lib_b"
version = "0.1.0"
edition = "2024"
```
`lint/prio/Cargo.toml`:
```toml
[package]
name = "prio"
version = "0.1.0"
edition = "2024"

[lints.clippy]
pedantic = "warn"
must_use_candidate = "allow"
```
`lint/blanket/src/lib.rs`:
```rust
#![warn(clippy::restriction)]
pub fn add(a: u32, b: u32) -> u32 { a + b }
```
`lint/msrv/Cargo.toml`:
```toml
[package]
name = "msrv"
version = "0.1.0"
edition = "2024"
rust-version = "1.70"
```
`lint/msrv/src/lib.rs`:
```rust
pub fn pages(items: u32, per_page: u32) -> u32 { (items + per_page - 1) / per_page }
pub fn is_even(x: u32) -> bool { x % 2 == 0 }
```
`lint/fmt/src/lib.rs`:
```rust
mod x1 { pub fn f() {} }
mod x10 { pub fn f() {} }
mod x2 { pub fn f() {} }
pub use crate::{x10::f as f10, x2::f as f2, x1::f as f1};
pub fn   messy( a:u32,b :u32)->u32{a+b}
```
`lint/docs/src/lib.rs`:
```rust
//! Crate docs.
/// Returns the port, or see [`PortError`] and [`Missing`] for failures.
pub fn port() -> u16 { 8080 }
/// The error type.
pub struct PortError;
```
`lint/unused/Cargo.toml`:
```toml
[package]
name = "unusedlab"
version = "0.1.0"
edition = "2024"

[dependencies]
itoa = "1"
```
`lint/unused/src/lib.rs`:
```rust
#![warn(unused_crate_dependencies)]
pub fn two() -> u8 { 2 }
```
`lint/run_lint.sh`:
```sh
set -u
cd /lab/ws
echo "=== L1 workspace lints: lib_a (lints.workspace = true)"; cargo clippy -q -p lib_a 2>&1 | grep -E "^(warning|error)|= note: .*(implied|requested|#\[)|reason|-->" ; echo "exit=$?"
echo "=== L1 workspace lints: lib_b (no [lints] table)"; cargo clippy -q -p lib_b 2>&1 | grep -E "^(warning|error)|= note: .*(implied|requested|#\[)|reason|-->"
echo "=== L5 lib_b: cargo clippy -p lib_b --all-targets -- -D warnings"; cargo clippy -q -p lib_b --all-targets -- -D warnings > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(warning|error)|-->" /tmp/o.txt
echo "=== L6 RUSTFLAGS toggling: build counts"
cargo clean -q; cargo build -q -p lib_b 2>/dev/null; echo "first build done"
for f in "" "-D warnings" ""; do echo "--- RUSTFLAGS='$f'"; RUSTFLAGS="$f" cargo build -p lib_b 2>&1 | grep -cE "^\s+Compiling" ; done
echo "--- build.warnings config"; cargo build -p lib_b --config 'build.warnings="deny"' 2>&1 | tail -4
cd /lab/prio; echo "=== L2 group and member at the same priority"; cargo clippy -q 2>&1 | grep -E "^(warning|error)|= (note|help)|-->" | head -12; echo "exit=$?"
cd /lab/blanket; echo "=== L4 blanket restriction"; cargo clippy -q 2>&1 | grep -E "^(warning|error)|= (note|help)" | head -8
cd /lab/msrv; echo "=== L7 rust-version 1.70"; cargo clippy -q 2>&1 | grep -E "^(warning|error)|= (note|help)|-->" | head -12
sed -i 's/rust-version = "1.70"/rust-version = "1.87"/' Cargo.toml; echo "=== L7 rust-version 1.87"; cargo clippy -q 2>&1 | grep -E "^(warning|error)|= (note|help)|-->" | head -12
sed -i 's/rust-version = "1.87"/rust-version = "1.70"/' Cargo.toml
cd /lab/fmt; echo "=== L8 cargo fmt --check (default style edition from edition 2024)"; cargo fmt --check > /tmp/o.txt 2>&1; echo "exit=$?"; cat /tmp/o.txt | head -30
echo 'style_edition = "2021"' > rustfmt.toml; echo "=== L8 with style_edition = 2021"; cargo fmt --check 2>&1 | grep -E "^[-+]pub use" ; rm rustfmt.toml
cd /lab/docs; echo "=== L9 cargo doc"; cargo doc -q --no-deps > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(warning|error)|= note|-->" /tmp/o.txt
echo "=== L9 RUSTDOCFLAGS=-D warnings"; RUSTDOCFLAGS="-D warnings" cargo doc -q --no-deps > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(warning|error)" /tmp/o.txt
cd /lab/unused; echo "=== L10 unused_crate_dependencies"; cargo build -q 2>&1 | grep -E "^(warning|error)|= (note|help)|-->" | head -6
```
`lint/run_lint2.sh`:
```sh
set -u
cd /lab/msrv
echo "=== edition 2024 + rust-version 1.70"; cargo clippy -q 2>&1 | head -8
sed -i 's/edition = "2024"/edition = "2021"/' Cargo.toml
for v in 1.70 1.80 1.87; do sed -i "s/^rust-version = .*/rust-version = \"$v\"/" Cargo.toml; echo "=== edition 2021 + rust-version $v"; touch src/lib.rs; cargo clippy -q 2>&1 | grep -E "^(warning|error)|#\[warn" ; done
sed -i 's/edition = "2021"/edition = "2024"/; s/^rust-version = .*/rust-version = "1.70"/' Cargo.toml
cd /lab/unused; echo "=== L10 full output"; touch src/lib.rs; cargo build 2>&1 | grep -v "^\s*Compiling\|Finished\|Locking\|Adding\|Downloaded\|Downloading" 
echo "=== L10 with [lints.cargo] unused_dependencies = allow"; printf '\n[lints.cargo]\nunused_dependencies = "allow"\n' >> Cargo.toml; touch src/lib.rs; cargo build 2>&1 | grep -E "^(warning|error)" ; sed -i '/\[lints.cargo\]/,$d' Cargo.toml
cd /lab/ws; echo "=== cargo version"; cargo -V; echo "=== missing lints inheritance full"; cargo check -q -p lib_b 2>&1 | head -12
```
</details>

<details><summary>Lint output</summary>

Labels in this output against the table: `L1` = L1 and L4 (the unfulfilled `expect`); `L5` = L5 and L4; `L6` = L6; `L2` = L2; `L4 blanket restriction` = L3; `L7`–`L10` = L7–L10. An `exit=` printed after a `grep` pipe is the status of `grep`, not of Cargo; the ones that matter are printed from `> /tmp/o.txt` runs.

```text
=== L1 workspace lints: lib_a (lints.workspace = true)
warning: missing `[lints]` to inherit `[workspace.lints]`
 --> lib_b/Cargo.toml
error: usage of an `unsafe` block
 --> lib_a/src/lib.rs:6:32
  = note: requested on the command line with `-F unsafe-code`
warning: docs for function returning `Result` missing `# Errors` section
 --> lib_a/src/lib.rs:1:1
  = note: `-W clippy::missing-errors-doc` implied by `-W clippy::pedantic`
warning: this function could have a `#[must_use]` attribute
 --> lib_a/src/lib.rs:3:8
  = note: `-W clippy::must-use-candidate` implied by `-W clippy::pedantic`
warning: this function could have a `#[must_use]` attribute
 --> lib_a/src/lib.rs:5:8
warning: this function could have a `#[must_use]` attribute
 --> lib_a/src/lib.rs:6:8
warning: this lint expectation is unfulfilled
 --> lib_a/src/lib.rs:4:10
4 | #[expect(clippy::cast_possible_truncation, reason = "kept after a refactor that removed the cast")]
  = note: `#[warn(unfulfilled_lint_expectations)]` on by default
error: could not compile `lib_a` (lib) due to 1 previous error; 5 warnings emitted
exit=0
=== L1 workspace lints: lib_b (no [lints] table)
warning: missing `[lints]` to inherit `[workspace.lints]`
 --> lib_b/Cargo.toml
warning: this lint expectation is unfulfilled
 --> lib_b/src/lib.rs:4:10
4 | #[expect(clippy::cast_possible_truncation, reason = "kept after a refactor that removed the cast")]
  = note: `#[warn(unfulfilled_lint_expectations)]` on by default
=== L5 lib_b: cargo clippy -p lib_b --all-targets -- -D warnings
exit=101
warning: missing `[lints]` to inherit `[workspace.lints]`
 --> lib_b/Cargo.toml
error: this lint expectation is unfulfilled
 --> lib_b/src/lib.rs:4:10
error: length comparison to zero
  --> lib_b/src/lib.rs:10:54
error: useless use of `vec!`
  --> lib_b/src/lib.rs:10:32
error: could not compile `lib_b` (lib) due to 1 previous error
error: could not compile `lib_b` (lib test) due to 3 previous errors
=== L6 RUSTFLAGS toggling: build counts
first build done
--- RUSTFLAGS=''
0
--- RUSTFLAGS='-D warnings'
1
--- RUSTFLAGS=''
0
--- build.warnings config
  |
warning: `lib_b` (manifest) generated 1 warning
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 0.03s
error: warnings are denied by `build.warnings` configuration
=== L2 group and member at the same priority
error: lint group `pedantic` has the same priority (0) as a lint
 --> Cargo.toml:7:1
  = note: the order of the lints in the table is ignored by Cargo
  = help: for further information visit https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html#lint_groups_priority
  = note: `#[deny(clippy::lint_groups_priority)]` on by default
error: could not compile `prio` (lib) due to 1 previous error
exit=0
=== L4 blanket restriction
warning: `clippy::restriction` is not meant to be enabled as a group
  = help: enable the restriction lints you need individually
  = help: for further information visit https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html#blanket_clippy_restriction_lints
  = note: `#[warn(clippy::blanket_clippy_restriction_lints)]` on by default
warning: missing `#[inline]` on a publicly callable function
  = help: for further information visit https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html#missing_inline_in_public_items
  = note: `#[warn(clippy::missing_inline_in_public_items)]` implied by `#[warn(clippy::restriction)]`
warning: missing `return` statement
=== L7 rust-version 1.70
error: failed to parse manifest at `/lab/msrv/Cargo.toml`
=== L7 rust-version 1.87
warning: manually reimplementing `div_ceil`
 --> src/lib.rs:1:50
  = help: for further information visit https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html#manual_div_ceil
  = note: `#[warn(clippy::manual_div_ceil)]` on by default
warning: manual implementation of `.is_multiple_of()`
 --> src/lib.rs:2:34
  = help: for further information visit https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html#manual_is_multiple_of
  = note: `#[warn(clippy::manual_is_multiple_of)]` on by default
=== L8 cargo fmt --check (default style edition from edition 2024)
exit=1
Diff in /lab/fmt/src/lib.rs:1:
-mod x1 { pub fn f() {} }
-mod x10 { pub fn f() {} }
-mod x2 { pub fn f() {} }
-pub use crate::{x10::f as f10, x2::f as f2, x1::f as f1};
-pub fn   messy( a:u32,b :u32)->u32{a+b}
+mod x1 {
+    pub fn f() {}
+}
+mod x10 {
+    pub fn f() {}
+}
+mod x2 {
+    pub fn f() {}
+}
+pub use crate::{x1::f as f1, x2::f as f2, x10::f as f10};
+pub fn messy(a: u32, b: u32) -> u32 {
+    a + b
+}
 
=== L8 with style_edition = 2021
-pub use crate::{x10::f as f10, x2::f as f2, x1::f as f1};
+pub use crate::{x1::f as f1, x10::f as f10, x2::f as f2};
=== L9 cargo doc
exit=0
warning: unresolved link to `Missing`
 --> src/lib.rs:2:50
  = note: `#[warn(rustdoc::broken_intra_doc_links)]` on by default
=== L9 RUSTDOCFLAGS=-D warnings
exit=101
error: unresolved link to `Missing`
error: could not document `docslab`
=== L10 unused_crate_dependencies
warning: unused dependency `itoa`
 --> Cargo.toml:7:1
  = note: `cargo::unused_dependencies` is set to `warn` by default
######## second script (run_lint2.sh)
=== edition 2024 + rust-version 1.70
error: failed to parse manifest at `/lab/msrv/Cargo.toml`

Caused by:
  rust-version 1.70 is incompatible with the version (1.85.0) required by the specified edition (2024)
=== edition 2021 + rust-version 1.70
=== edition 2021 + rust-version 1.80
warning: manually reimplementing `div_ceil`
  = note: `#[warn(clippy::manual_div_ceil)]` on by default
=== edition 2021 + rust-version 1.87
warning: manually reimplementing `div_ceil`
  = note: `#[warn(clippy::manual_div_ceil)]` on by default
warning: manual implementation of `.is_multiple_of()`
  = note: `#[warn(clippy::manual_is_multiple_of)]` on by default
=== L10 full output
warning: unused dependency `itoa`
 --> Cargo.toml:7:1
  |
7 | itoa = "1"
  | ^^^^^^^^^^
  |
  = note: `cargo::unused_dependencies` is set to `warn` by default
help: consider removing the dependency on `itoa`
warning: `unusedlab` (manifest) generated 1 warning
=== L10 with [lints.cargo] unused_dependencies = allow
=== cargo version
cargo 1.100.0 (3acc79c0c 2026-11-05)
=== missing lints inheritance full
warning: missing `[lints]` to inherit `[workspace.lints]`
 --> lib_b/Cargo.toml
  = note: `cargo::missing_lints_inheritance` is set to `warn` by default
help: to inherit `workspace.lints, add:
  |
4 ~ edition = "2024"
5 + [lints]
6 + workspace = true
  |
help: to clarify your intent to not inherit, add:
  |
4 ~ edition = "2024"
```
</details>

### 4.5 Dependencies

| # | Question | Result ✅[^lab] |
|---|---|---|
| D1 | A new dependency in `Cargo.toml`, then `cargo build --locked` | Exit 101: "cannot update the lock file … because --locked was passed to prevent this" |
| D2 | `rust-version = "1.101"` built with 1.100.0 | Exit 101: "rustc 1.100.0 is not supported by the following package: newmsrv@0.1.0 requires rustc 1.101"; `--ignore-rust-version` built it |
| D3 | `itoa = { optional = true }` with and without `dep:` | Without: Cargo created the feature `itoa`; with `fast-format = ["dep:itoa"]`: `--features itoa` failed ("does not have feature `itoa`") and only `fast-format` turned it on |
| D4 | `smallvec = "=1.6.0"` and `cargo deny check advisories` | `error[vulnerability]: Buffer overflow in SmallVec::insert_many`, `RUSTSEC-2021-0003`, exit 1. A first attempt in an image without `git` failed with "failed to fetch advisory database … failed to spawn git: No such file or directory (os error 2)" (exit 1), which is why the image adds `git`; that output is at the end of the block below. x86-64 re-run, with `cargo deny init` first (cargo-deny 0.22.2, RustSec database of 2026-12-02): the same advisory, exit 1; `check licenses`: exit 4, `smallvec`'s `MIT/Apache-2.0` "not explicitly allowed" by the empty `allow` list of the generated `deny.toml`, and the root crate "unlicensed"; `cargo deny check`: exit 5 (advisories 1 + licenses 4), bans and sources ok ✅[^x64] ✅[^deny-check] |
| D5 | `cargo install hexyl@0.16.0` (published on 2024-12-27 with a `Cargo.lock`), with and without `--locked`, on Cargo 1.100.0 and 1.99.0 (x86-64) | Cargo 1.100.0: the same 32 packages with and without `--locked`, at the lock file's versions (`clap` 4.5.20, `anyhow` 1.0.91, `libc` 0.2.161); Cargo 1.99.0 without `--locked`: 35 packages at newer versions (`clap` 4.6.10, `anyhow` 1.0.105, `libc` 0.2.191); with it, the lock file's 32 ✅[^x64] |
| D6 | `-Z direct-minimal-versions` and `-Z minimal-versions` on nightly Cargo 1.102.0 of 2026-11-27 (x86-64) | `serde_json = "1"` and `itoa = "1"`: direct-minimal set both to 1.0.0 and left `serde_json`'s own dependencies at the newest versions its 1.0.0 allows (`serde` 1.0.229, `itoa` 0.3.4, `dtoa` 0.4.8); minimal set those to `serde` 1.0.0, `itoa` 0.3.0 and `dtoa` 0.4.0; all three resolutions built. `serde_json = "1"` in code that calls `Value::sort_all_objects`: built by default, `error[E0599]` under direct-minimal; 1.0.129 was the lowest version that built ✅[^x64] |
| D7 | cargo-semver-checks 0.52.0 on four pairs of a 1.0.0 and a 1.1.0 (x86-64) | A `pub` field added to an all-`pub` struct: `constructible_struct_adds_field`; a variant added to an exhaustive enum: `enum_variant_added`; `#[non_exhaustive]` added later to that struct: `struct_marked_non_exhaustive`; each "semver requires new major version", exit 100. The same field and variant added to types that were `#[non_exhaustive]` from 1.0.0: "no semver update required", exit 0 ✅[^x64] |

**D4 to D7 natively on Windows.** The same projects and scripts ran on 2026-12-02 and 2026-12-03 (UTC+7) as "Windows 11 x64 native (Smart App Control off)": Git Bash 5.3 drove the Windows MSVC toolchains (Cargo 1.100.0, 1.99.0 and nightly-2026-12-02, the same nightly Cargo as the x86-64 Linux run), and cargo-deny 0.22.2 and cargo-semver-checks 0.52.0 were built natively with `cargo +1.100.0 install --locked` ✅[^win]. Only the paths in the scripts changed. Every result matched the x86-64 Linux run ✅[^win]:
- **D4:** the same output line for line, apart from paths: `RUSTSEC-2021-0003`, exit 1; `check licenses` exit 4; `check` exit 5.
- **D5:** the same versions and the same conclusion; Cargo 1.100.0 used the lock file with or without `--locked`, and Cargo 1.99.0 compiled newer versions without it. Only the counts differ, by one, because the platform-specific dependencies differ: on Windows `windows-sys` 0.59.0, `windows-targets` 0.52.6 and `windows_x86_64_msvc` 0.52.6 (`terminal_size` and the `anstyle` crates ask for `windows-sys` on Windows), on Linux `rustix` and `linux-raw-sys` (`terminal_size` asks for `rustix` elsewhere): 33 packages with the lock file (32 on Linux), and 36 newer ones (35) on Cargo 1.99.0 without it.
- **D6:** the same output line for line.
- **D7:** the same output apart from paths and check times: exit 100 for the field, the variant and the late `#[non_exhaustive]`, exit 0 for `ne_v2`, 208 checks each.

<details><summary>Dependency projects and scripts</summary>

Each project also has a `src/lib.rs`; only `feat`'s matters and is listed. D4 ran `cargo deny check advisories` in `vuln/` with the cargo-deny 0.22.2 binary, which is not part of `rustlab-bp:1` ✅[^rerun]; its script is not kept. The x86-64 runs installed their tools into a Docker volume mounted at `/opt/tools` (cargo-deny 0.22.2 with `cargo install --locked`, as on arm64) and ran the scripts `run_d4.sh` to `run_d7.sh` listed at the end of this block.

`deps/locked/Cargo.toml`:
```toml
[package]
name = "locked"
version = "0.1.0"
edition = "2024"

[dependencies]
itoa = "1"
```
`deps/newmsrv/Cargo.toml`:
```toml
[package]
name = "newmsrv"
version = "0.1.0"
edition = "2024"
rust-version = "1.101"
```
`deps/feat/Cargo.toml`, as it is before `run_deps.sh` runs (the script appends `[features] fast-format = ["dep:itoa"]` itself for the second half of D3):
```toml
[package]
name = "feat"
version = "0.1.0"
edition = "2024"

[dependencies]
itoa = { version = "1", optional = true }
```
`deps/feat/src/lib.rs`:
```rust
#[cfg(feature = "itoa")] pub fn f() -> String { itoa::Buffer::new().format(1u8).to_string() }
```
`deps/vuln/Cargo.toml`:
```toml
[package]
name = "vuln"
version = "0.1.0"
edition = "2024"

[dependencies]
smallvec = "=1.6.0"
```
`deps/run_deps.sh`:
```sh
set -u
cd /lab/locked; cargo generate-lockfile -q; echo "=== D1 add a dependency to Cargo.toml, then build --locked"
printf 'ryu = "1"\n' >> Cargo.toml; cargo build --locked > /tmp/o.txt 2>&1; echo "exit=$?"; grep -vE "^\s+(Compiling|Downloaded|Downloading|Updating|Locking|Adding)" /tmp/o.txt | head -6; sed -i '/^ryu/d' Cargo.toml
cd /lab/newmsrv; echo "=== D2 rust-version newer than the toolchain"; cargo build > /tmp/o.txt 2>&1; echo "exit=$?"; cat /tmp/o.txt | head -8
echo "--- with --ignore-rust-version"; cargo build -q --ignore-rust-version > /tmp/o.txt 2>&1; echo "exit=$?"
cd /lab/feat; echo "=== D3 optional dependency without dep: -> implicit feature"; cargo metadata -q --format-version 1 --no-deps | grep -o '"features":{[^}]*}' | head -1
cargo build -q --features itoa > /tmp/o.txt 2>&1; echo "--features itoa exit=$?"
printf '\n[features]\nfast-format = ["dep:itoa"]\n' >> Cargo.toml
echo "=== D3 with [features] fast-format = [\"dep:itoa\"]"; cargo metadata -q --format-version 1 --no-deps | grep -o '"features":{[^}]*}' | head -1
cargo build -q --features itoa > /tmp/o.txt 2>&1; echo "--features itoa exit=$?"; head -6 /tmp/o.txt
cargo build -q --features fast-format > /tmp/o.txt 2>&1; echo "--features fast-format exit=$?"
```
The x86-64 runs installed the tools once, `docker run --rm -v rustlab-cargo:/usr/local/cargo/registry -v rustlab-tools:/opt/tools rustlab-bp:1 sh -c 'cargo install cargo-deny --version 0.22.2 --locked --root /opt/tools; cargo install cargo-semver-checks --locked --root /opt/tools'` (cargo-semver-checks resolved to 0.52.0; the builds took 10 min 40 s and 19 min 42 s on the loaded machine), and ran each script as `docker run --rm -v rustlab-cargo:/usr/local/cargo/registry -v rustlab-tools:/opt/tools -v "$PWD/deps:/lab" -e CARGO_TARGET_DIR=/tmp/target rustlab-bp:1 sh /lab/<script>` (`run_d5.sh` without `CARGO_TARGET_DIR`, since it gives each install its own target folder).
`deps/minver/Cargo.toml`:
```toml
[package]
name = "minver"
version = "0.1.0"
edition = "2024"

[dependencies]
serde_json = "1"
itoa = "1"
```
`deps/minver/src/lib.rs`:
```rust
pub fn render(n: u64) -> String {
    let v: serde_json::Value = serde_json::from_str(r#"{"n": 1}"#).unwrap();
    format!("{} {}", itoa::Buffer::new().format(n), v["n"])
}
```
`deps/minver_lie/Cargo.toml`:
```toml
[package]
name = "minver_lie"
version = "0.1.0"
edition = "2024"

[dependencies]
serde_json = "1"
```
`deps/minver_lie/src/lib.rs`:
```rust
// Declares serde_json = "1" but calls Value::sort_all_objects, which serde_json 1.0.0 does not have.
pub fn canonical(s: &str) -> String {
    let mut v: serde_json::Value = serde_json::from_str(s).unwrap();
    v.sort_all_objects();
    v.to_string()
}
```
`deps/semver/`: eight crates, each a `Cargo.toml` (package `cfg_struct`, `cfg_enum` or `cfg_ne`, version 1.0.0 in `*_v1` and 1.1.0 in `*_v2`, edition 2024, no dependencies) and this `src/lib.rs`:
```rust
// struct_v1 (package cfg_struct 1.0.0)
pub struct Config {
    pub port: u16,
}
// struct_v2 (package cfg_struct 1.1.0)
pub struct Config {
    pub port: u16,
    pub host: String,
}
// enum_v1 (package cfg_enum 1.0.0)
pub enum Mode {
    Fast,
    Safe,
}
// enum_v2 (package cfg_enum 1.1.0)
pub enum Mode {
    Fast,
    Safe,
    Paranoid,
}
// ne_v1 (package cfg_ne 1.0.0)
#[non_exhaustive]
pub struct Config {
    pub port: u16,
}

#[non_exhaustive]
pub enum Mode {
    Fast,
    Safe,
}
// ne_v2 (package cfg_ne 1.1.0)
#[non_exhaustive]
pub struct Config {
    pub port: u16,
    pub host: String,
}

#[non_exhaustive]
pub enum Mode {
    Fast,
    Safe,
    Paranoid,
}
// late_v2 (package cfg_struct 1.1.0)
#[non_exhaustive]
pub struct Config {
    pub port: u16,
}
```
`deps/run_d4.sh`:
```sh
set -u
# D4 again (T-102): cargo deny init, then the advisories and licenses checks, then all checks, in vuln/.
export PATH=/opt/tools/bin:$PATH
cd /lab/vuln
cargo deny --version
rm -f deny.toml Cargo.lock; cargo generate-lockfile -q; grep -A1 'name = "smallvec"' Cargo.lock | paste - -
echo "=== cargo deny init"; cargo deny init > /tmp/o.txt 2>&1; echo "exit=$?"; cat /tmp/o.txt | head -5
echo "--- [licenses] in the generated deny.toml (comments and blank lines dropped)"; sed -n '/^\[licenses\]/,/^\[bans\]/p' deny.toml | grep -vE '^\s*#|^\s*$' | head -20
for c in advisories licenses; do echo "=== cargo deny check $c"; cargo deny check $c > /tmp/o.txt 2>&1; echo "exit=$?"; grep -vE "^\s*$" /tmp/o.txt | head -60; done
echo "=== cargo deny check (all four)"; cargo deny check > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)\[|FAILED|ok$" /tmp/o.txt | sort | uniq -c
```
`deps/run_d5.sh`:
```sh
set -u
# D5 (RB-D5): cargo install of a published binary crate with and without --locked, on Cargo 1.100.0 and on Cargo 1.99.0.
# hexyl 0.16.0 (2024-12-27) ships a Cargo.lock; newer semver-compatible versions of its dependencies exist today.
rustup toolchain install 1.99.0 --profile minimal 2>&1 | grep -E "installed|unchanged" | head -2
crate=hexyl@0.16.0
for tc in 1.100.0 1.99.0; do
  for flag in "" "--locked"; do
    name="$tc${flag:+-locked}"
    cargo +$tc install $crate $flag --root /tmp/root-$name --target-dir /tmp/target-$name > /tmp/log-$name.txt 2>&1; rc=$?
    echo "=== cargo $(cargo +$tc -V | cut -d' ' -f2) install $crate ${flag:-(no --locked)}: exit=$rc"
    grep -E "^(warning|error)" /tmp/log-$name.txt | head -3
    grep -oE "Compiling [A-Za-z0-9_-]+ v[0-9][^ ]*" /tmp/log-$name.txt | sed 's/Compiling //' | sort > /tmp/deps-$name.txt
    echo "compiled $(wc -l < /tmp/deps-$name.txt) packages; $(grep -E '^(clap|clap_builder|anyhow|libc|owo-colors|terminal_size|thiserror) ' /tmp/deps-$name.txt | tr '\n' ',' )"
  done
done
echo "=== the Cargo.lock inside the published hexyl-0.16.0.crate"
tar -xzOf $(ls /usr/local/cargo/registry/cache/*/hexyl-0.16.0.crate | head -1) hexyl-0.16.0/Cargo.lock | grep -A1 -E '^name = "(clap|clap_builder|anyhow|libc|owo-colors|terminal_size|thiserror)"$' | grep -v '^--' | paste - - | sed 's/name = //; s/version = //'
echo "=== package lists that differ (diff of the sorted 'Compiling' lines)"
for pair in "1.100.0 1.100.0-locked" "1.99.0 1.99.0-locked" "1.100.0 1.99.0-locked" "1.99.0 1.99.0"; do set -- $pair; [ "$1" = "$2" ] && continue; n=$(diff /tmp/deps-$1.txt /tmp/deps-$2.txt | grep -c '^[<>]'); echo "$1 vs $2: $n differing lines"; done
diff /tmp/deps-1.99.0.txt /tmp/deps-1.99.0-locked.txt | grep '^[<>]' | head -40
```
`deps/run_d6.sh`:
```sh
set -u
# D6 (RB-D6): -Z direct-minimal-versions against -Z minimal-versions on a crate that asks for serde_json = "1", itoa = "1".
cd /lab/minver
echo "cargo +nightly: $(cargo +nightly -V)"
show() { cargo tree -q --prefix depth -e normal | sed -n '1,40p' | grep -E '^[12](serde_json|itoa|serde|ryu|memchr|serde_core|dtoa) ' | sort -u | tr '\n' ' '; echo; }
rm -f Cargo.lock; cargo generate-lockfile -q
echo "=== default resolution (newest compatible)"; show
cargo build -q > /tmp/o.txt 2>&1; echo "build exit=$?"
echo "=== cargo +nightly update -Z direct-minimal-versions"; cargo +nightly update -Z direct-minimal-versions > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)" /tmp/o.txt | head -3; show
cargo +nightly build > /tmp/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" -A4 /tmp/o.txt | head -12
echo "=== cargo +nightly update -Z minimal-versions"; cargo +nightly update -Z minimal-versions > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^(error|warning)" /tmp/o.txt | head -3; show
cargo +nightly build > /tmp/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" -A4 /tmp/o.txt | head -12
echo "######## minver_lie: serde_json = \"1\", but the code calls Value::sort_all_objects"
cd /lab/minver_lie
cp Cargo.toml /tmp/Cargo.toml.orig
rm -f Cargo.lock; cargo generate-lockfile -q
echo "=== default resolution"; cargo tree -q --depth 1 | tail -1; cargo build -q > /tmp/o.txt 2>&1; echo "build exit=$?"
echo "=== cargo +nightly update -Z direct-minimal-versions"; cargo +nightly update -Z direct-minimal-versions -q; cargo tree -q --depth 1 | tail -1
cargo +nightly build > /tmp/o.txt 2>&1; echo "build exit=$?"; grep -E "^error" /tmp/o.txt | head -3
echo "=== the lowest serde_json that compiles"
for v in 1.0.127 1.0.128 1.0.129 1.0.130; do cargo update -q -p serde_json --precise $v 2>/dev/null; cargo build -q > /tmp/o.txt 2>&1; echo "serde_json $v: build exit=$?"; done
echo "=== requirement raised to serde_json = \"1.0.129\", then -Z direct-minimal-versions again"
sed -i 's/^serde_json = "1"$/serde_json = "1.0.129"/' Cargo.toml
cargo +nightly update -Z direct-minimal-versions -q; cargo tree -q --depth 1 | tail -1; cargo +nightly build -q > /tmp/o.txt 2>&1; echo "build exit=$?"
cp /tmp/Cargo.toml.orig Cargo.toml
```
`deps/run_d7.sh`:
```sh
set -u
# D7 (RB-D7): cargo-semver-checks on the pairs in semver/ (each new version is 1.1.0, a minor release of 1.0.0).
export PATH=/opt/tools/bin:$PATH CARGO_TARGET_DIR=/tmp/target
cargo semver-checks --version
cd /lab/semver
run() { echo "=== $2 (1.0.0) -> $1 (1.1.0)"; (cd "$1" && cargo semver-checks --baseline-root "../$2" > /tmp/o.txt 2>&1; echo "exit=$?"); grep -vE "^\s*$|^\s+(Compiling|Documenting|Finished|Building|Parsing|Parsed|Built|Checking)\b" /tmp/o.txt | head -30; }
run struct_v2 struct_v1   # all-pub struct gains a pub field
run enum_v2 enum_v1       # exhaustive enum gains a variant
run ne_v2 ne_v1           # the same two additions, with #[non_exhaustive] from the first release
run late_v2 struct_v1     # #[non_exhaustive] added to the struct later
```
</details>

<details><summary>Dependency output</summary>

```text
=== D1 add a dependency to Cargo.toml, then build --locked
exit=101
error: cannot update the lock file /lab/locked/Cargo.lock because --locked was passed to prevent this
help: to generate the lock file without accessing the network, remove the --locked flag and use --offline instead.
=== D2 rust-version newer than the toolchain
exit=101
error: rustc 1.100.0 is not supported by the following package:
  newmsrv@0.1.0 requires rustc 1.101

--- with --ignore-rust-version
exit=0
=== D3 optional dependency without dep: -> implicit feature
"features":{"itoa":["dep:itoa"]}
--features itoa exit=0
=== D3 with [features] fast-format = ["dep:itoa"]
"features":{"fast-format":["dep:itoa"]}
--features itoa exit=101
error: package `feat v0.1.0 (/lab/feat)` does not have feature `itoa`

help: an optional dependency with that name exists, but the `features` table includes it with the "dep:" syntax so it does not have an implicit feature with that name
Dependency `itoa` would be enabled by these features:
	- `fast-format`
--features fast-format exit=0
######## cargo-deny 0.22.2: cargo deny check advisories (in vuln/)
error[vulnerability]: Buffer overflow in SmallVec::insert_many
  ┌─ /lab/vuln/Cargo.lock:1:1
  │
1 │ smallvec 1.6.0 registry+https://github.com/rust-lang/crates.io-index
  │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ security vulnerability detected
  │
  ├ ID: RUSTSEC-2021-0003
  ├ Advisory: https://rustsec.org/advisories/RUSTSEC-2021-0003
  ├ A bug in the `SmallVec::insert_many` method caused it to allocate a buffer that was smaller than needed.  It then wrote past the end of the buffer, causing a buffer overflow and memory corruption on the heap.
    
    This bug was only triggered if the iterator passed to `insert_many` yielded more items than the lower bound returned from its `size_hint` method.
     
    The flaw was corrected in smallvec 0.6.14 and 1.6.1, by ensuring that additional space is always reserved for each item inserted.  The fix also simplified the implementation of `insert_many` to use less unsafe code, so it is easier to verify its correctness.
    
    [credit line omitted]
  ├ Announcement: https://github.com/servo/rust-smallvec/issues/252
  ├ 1 dependent has version requirements that preclude updating:
  ├ vuln = 0.1.0
  ├   - smallvec = '=1.6.0'
  ├ smallvec v1.6.0
    └── vuln v0.1.0

advisories FAILED
exit=1
```

The first `cargo deny check advisories`, in the image before `git` was added:

```text
2026-11-30 18:11:13 [ERROR] failed to fetch advisory database https://github.com/RustSec/advisory-db with cli: failed to clone: failed to spawn git: No such file or directory (os error 2)
exit=1
```
</details>

<details><summary>Dependency output, x86-64 (D4 again, D5 to D7)</summary>

```text
######## run_d4.sh
cargo-deny 0.22.2
name = "smallvec"	version = "1.6.0"
=== cargo deny init
exit=0
--- [licenses] in the generated deny.toml (comments and blank lines dropped)
[licenses]
allow = [
]
confidence-threshold = 0.8
exceptions = [
]
[licenses.private]
ignore = false
registries = [
]
[bans]
=== cargo deny check advisories
exit=1
error[vulnerability]: Buffer overflow in SmallVec::insert_many
  ┌─ /lab/vuln/Cargo.lock:1:1
  │
1 │ smallvec 1.6.0 registry+https://github.com/rust-lang/crates.io-index
  │ ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ security vulnerability detected
  │
  ├ ID: RUSTSEC-2021-0003
  ├ Advisory: https://rustsec.org/advisories/RUSTSEC-2021-0003
  ├ A bug in the `SmallVec::insert_many` method caused it to allocate a buffer that was smaller than needed.  It then wrote past the end of the buffer, causing a buffer overflow and memory corruption on the heap.
    This bug was only triggered if the iterator passed to `insert_many` yielded more items than the lower bound returned from its `size_hint` method.
    The flaw was corrected in smallvec 0.6.14 and 1.6.1, by ensuring that additional space is always reserved for each item inserted.  The fix also simplified the implementation of `insert_many` to use less unsafe code, so it is easier to verify its correctness.
    [credit line omitted]
  ├ Announcement: https://github.com/servo/rust-smallvec/issues/252
  ├ 1 dependent has version requirements that preclude updating:
  ├ vuln = 0.1.0
  ├   - smallvec = '=1.6.0'
  ├ smallvec v1.6.0
    └── vuln v0.1.0
advisories FAILED
=== cargo deny check licenses
exit=4
error[rejected]: failed to satisfy license requirements
   ┌─ /usr/local/cargo/registry/src/index.crates.io-1949cf8c6b5b557f/smallvec-1.6.0/Cargo.toml:23:12
   │
23 │ license = "MIT/Apache-2.0"
   │            ━━━─━━━━━━━━━━
   │            │   │
   │            │   rejected: license is not explicitly allowed
   │            rejected: license is not explicitly allowed
   │
   ├ MIT - MIT License:
   ├   - OSI approved
   ├   - FSF Free/Libre
   ├ Apache-2.0 - Apache License 2.0:
   ├   - OSI approved
   ├   - FSF Free/Libre
   ├ smallvec v1.6.0
     └── vuln v0.1.0
warning[no-license-field]: license expression was not specified in manifest for crate 'vuln = 0.1.0'
 ├ vuln v0.1.0
warning[unlicensed]: a valid license expression could not be retrieved for the crate
  ┌─ path+file:///lab/vuln#0.1.0-synthesized.toml:2:9
  │
2 │ name = "vuln"
  │         ━━━━
  │
  ├ vuln v0.1.0 (*)
error[unlicensed]: vuln = 0.1.0 is unlicensed
 ├ vuln v0.1.0 (*)
licenses FAILED
=== cargo deny check (all four)
exit=5
      1 advisories FAILED, bans ok, licenses FAILED, sources ok
      1 error[rejected]: failed to satisfy license requirements
      1 error[unlicensed]: vuln = 0.1.0 is unlicensed
      1 error[vulnerability]: Buffer overflow in SmallVec::insert_many
      1 warning[no-license-field]: license expression was not specified in manifest for crate 'vuln = 0.1.0'
      1 warning[unlicensed]: a valid license expression could not be retrieved for the crate
######## run_d5.sh
  1.99.0-x86_64-unknown-linux-gnu installed - rustc 1.99.0 (b940084d7 2026-09-28)
=== cargo 1.100.0 install hexyl@0.16.0 (no --locked): exit=0
warning: be sure to add `/tmp/root-1.100.0/bin` to your PATH to be able to run the installed binaries
compiled 32 packages; anyhow v1.0.91,clap v4.5.20,clap_builder v4.5.20,libc v0.2.161,owo-colors v4.1.0,terminal_size v0.4.0,thiserror v1.0.65,
=== cargo 1.100.0 install hexyl@0.16.0 --locked: exit=0
warning: be sure to add `/tmp/root-1.100.0-locked/bin` to your PATH to be able to run the installed binaries
compiled 32 packages; anyhow v1.0.91,clap v4.5.20,clap_builder v4.5.20,libc v0.2.161,owo-colors v4.1.0,terminal_size v0.4.0,thiserror v1.0.65,
=== cargo 1.99.0 install hexyl@0.16.0 (no --locked): exit=0
warning: be sure to add `/tmp/root-1.99.0/bin` to your PATH to be able to run the installed binaries
compiled 35 packages; anyhow v1.0.105,clap v4.6.10,clap_builder v4.6.10,libc v0.2.191,owo-colors v4.4.2,terminal_size v0.4.4,thiserror v1.0.69,
=== cargo 1.99.0 install hexyl@0.16.0 --locked: exit=0
warning: be sure to add `/tmp/root-1.99.0-locked/bin` to your PATH to be able to run the installed binaries
compiled 32 packages; anyhow v1.0.91,clap v4.5.20,clap_builder v4.5.20,libc v0.2.161,owo-colors v4.1.0,terminal_size v0.4.0,thiserror v1.0.65,
=== the Cargo.lock inside the published hexyl-0.16.0.crate
"anyhow"	"1.0.91"
"clap"	"4.5.20"
"clap_builder"	"4.5.20"
"libc"	"0.2.161"
"owo-colors"	"4.1.0"
"terminal_size"	"0.4.0"
"thiserror"	"1.0.65"
=== package lists that differ (diff of the sorted 'Compiling' lines)
1.100.0 vs 1.100.0-locked: 0 differing lines
1.99.0 vs 1.99.0-locked: 55 differing lines
1.100.0 vs 1.99.0-locked: 0 differing lines
< anstream v1.0.0
< anstyle v1.0.14
< anstyle-parse v1.0.0
< anstyle-query v1.1.5
< anyhow v1.0.105
< bitflags v2.13.2
< clap v4.6.10
< clap_builder v4.6.10
< clap_derive v4.6.9
< clap_lex v1.1.2
< colorchoice v1.0.5
< const_format v0.2.37
< const_format_proc_macros v0.2.37
> anstream v0.6.17
> anstyle v1.0.9
> anstyle-parse v0.2.6
> anstyle-query v1.1.2
> anyhow v1.0.91
> bitflags v2.6.0
> clap v4.5.20
> clap_builder v4.5.20
> clap_derive v4.5.18
> clap_lex v0.7.2
> colorchoice v1.0.3
> const_format v0.2.33
> const_format_proc_macros v0.2.33
< is_terminal_polyfill v1.70.2
< konst v0.2.20
< konst_macro_rules v0.2.19
< libc v0.2.191
< linux-raw-sys v0.12.1
< owo-colors v4.4.2
< proc-macro2 v1.0.107
< quote v1.0.47
< rustix v1.1.6
> is_terminal_polyfill v1.70.1
> libc v0.2.161
> linux-raw-sys v0.4.14
> owo-colors v4.1.0
> proc-macro2 v1.0.89
######## run_d6.sh
cargo +nightly: cargo 1.102.0-nightly (39eba940b 2026-11-27)
=== default resolution (newest compatible)
1itoa v1.0.19 1serde_json v1.0.154 2itoa v1.0.19 2memchr v2.8.3 2serde_core v1.0.229 
build exit=0
=== cargo +nightly update -Z direct-minimal-versions
exit=0
1itoa v1.0.0 1serde_json v1.0.0 2dtoa v0.4.8 2itoa v0.3.4 2serde v1.0.229 
build exit=0
=== cargo +nightly update -Z minimal-versions
exit=0
1itoa v1.0.0 1serde_json v1.0.0 2dtoa v0.4.0 2itoa v0.3.0 2serde v1.0.0 
build exit=0
######## minver_lie: serde_json = "1", but the code calls Value::sort_all_objects
=== default resolution
└── serde_json v1.0.154
build exit=0
=== cargo +nightly update -Z direct-minimal-versions
└── serde_json v1.0.0
build exit=101
error[E0599]: no method named `sort_all_objects` found for enum `Value` in the current scope
error: could not compile `minver_lie` (lib) due to 1 previous error
=== the lowest serde_json that compiles
serde_json 1.0.127: build exit=101
serde_json 1.0.128: build exit=101
serde_json 1.0.129: build exit=0
serde_json 1.0.130: build exit=0
=== requirement raised to serde_json = "1.0.129", then -Z direct-minimal-versions again
└── serde_json v1.0.129
build exit=0
######## run_d7.sh
cargo-semver-checks 0.52.0
=== struct_v1 (1.0.0) -> struct_v2 (1.1.0)
exit=100
     Checked [   0.075s] 208 checks: 207 pass, 1 fail, 0 warn, 71 skip
--- failure constructible_struct_adds_field: struct exhaustively constructible through public API adds field ---
Description:
A pub struct that could be exhaustively constructed with a literal using only public API has a new pub field, breaking existing exhaustive literals.
        ref: https://doc.rust-lang.org/reference/expressions/struct-expr.html
       impl: https://github.com/obi1kenobi/cargo-semver-checks/tree/v0.52.0/src/lints/constructible_struct_adds_field.ron
Failed in:
  field Config.host in /lab/semver/struct_v2/src/lib.rs:3
     Summary semver requires new major version: 1 major and 0 minor checks failed
=== enum_v1 (1.0.0) -> enum_v2 (1.1.0)
exit=100
     Checked [   0.025s] 208 checks: 207 pass, 1 fail, 0 warn, 71 skip
--- failure enum_variant_added: enum variant added on exhaustive enum ---
Description:
A publicly-visible enum without #[non_exhaustive] has a new variant.
        ref: https://doc.rust-lang.org/cargo/reference/semver.html#enum-variant-new
       impl: https://github.com/obi1kenobi/cargo-semver-checks/tree/v0.52.0/src/lints/enum_variant_added.ron
Failed in:
  variant Mode:Paranoid in /lab/semver/enum_v2/src/lib.rs:4
     Summary semver requires new major version: 1 major and 0 minor checks failed
=== ne_v1 (1.0.0) -> ne_v2 (1.1.0)
exit=0
     Checked [   0.024s] 208 checks: 208 pass, 71 skip
     Summary no semver update required
=== struct_v1 (1.0.0) -> late_v2 (1.1.0)
exit=100
     Checked [   0.023s] 208 checks: 207 pass, 1 fail, 0 warn, 71 skip
--- failure struct_marked_non_exhaustive: struct marked #[non_exhaustive] ---
Description:
A public struct has been marked #[non_exhaustive], which will prevent it from being constructed using a struct literal outside of its crate. It previously had no private fields, so a struct literal could be used to construct it outside its crate.
        ref: https://doc.rust-lang.org/cargo/reference/semver.html#attr-adding-non-exhaustive
       impl: https://github.com/obi1kenobi/cargo-semver-checks/tree/v0.52.0/src/lints/struct_marked_non_exhaustive.ron
Failed in:
  struct Config in /lab/semver/late_v2/src/lib.rs:2
     Summary semver requires new major version: 1 major and 0 minor checks failed
```
</details>

<details><summary>Dependency scripts and D5 output, Windows 11 x64 native (`native/deps/run_d4_native.sh` to `run_d7_native.sh`)</summary>

Each native script is the x86-64 script above with this header in place of its first line and four substitutions made with `sed`: `/lab` to `$LAB`, `/tmp` to `$T`, `/usr/local/cargo/registry` to `$HOME/.cargo/registry`, and `+nightly` to `+nightly-2026-12-02` (only that nightly was installed); the line `export PATH=/opt/tools/bin:$PATH` became a no-op, because the header puts the native tool folder on `PATH`, and `run_d7_native.sh` keeps `export CARGO_TARGET_DIR=$T/target`. They ran from Git Bash as `bash run_d<n>_native.sh > out_d<n>_native.txt 2>&1`. The header of `run_d4_native.sh`:
```sh
set -u
# Native Windows copy of deps/run_d4.sh (Git Bash 5.3 driving the Windows MSVC toolchains): only the paths changed;
# /lab -> $LAB, /tmp -> $T, /opt/tools -> the native tool root, +nightly -> +nightly-2026-12-02, plain cargo = 1.100.0.
export PATH="$HOME/.cargo/bin:/d/Company/labs-windows/rust/native/tools/bin:$PATH" RUSTUP_TOOLCHAIN=1.100.0
LAB=/d/Company/labs-windows/rust/native/deps; T=$LAB/tmp; mkdir -p $T
# D4 again (T-102): cargo deny init, then the advisories and licenses checks, then all checks, in vuln/.
```
The D4, D6 and D7 outputs are those of the x86-64 block above, apart from the paths (a Windows path to `vuln/Cargo.lock` for `/lab/vuln/Cargo.lock`, and the Cargo registry under `%USERPROFILE%` for `/usr/local/cargo/registry`), the cargo-semver-checks check times and the nightly name. The D5 output, with the lab folder shortened to `<native>`:
```text
######## D5 native, 2026-12-02 23:48:29 +0700
  1.99.0-x86_64-pc-windows-msvc unchanged - rustc 1.99.0 (b940084d7 2026-09-28)
=== cargo 1.100.0 install hexyl@0.16.0 (no --locked): exit=0
warning: be sure to add `<native>\deps\tmp\root-1.100.0\bin` to your PATH to be able to run the installed binaries
compiled 33 packages; anyhow v1.0.91,clap v4.5.20,clap_builder v4.5.20,libc v0.2.161,owo-colors v4.1.0,terminal_size v0.4.0,thiserror v1.0.65,
=== cargo 1.100.0 install hexyl@0.16.0 --locked: exit=0
warning: be sure to add `<native>\deps\tmp\root-1.100.0-locked\bin` to your PATH to be able to run the installed binaries
compiled 33 packages; anyhow v1.0.91,clap v4.5.20,clap_builder v4.5.20,libc v0.2.161,owo-colors v4.1.0,terminal_size v0.4.0,thiserror v1.0.65,
=== cargo 1.99.0 install hexyl@0.16.0 (no --locked): exit=0
warning: be sure to add `<native>\deps\tmp\root-1.99.0\bin` to your PATH to be able to run the installed binaries
compiled 36 packages; anyhow v1.0.105,clap v4.6.10,clap_builder v4.6.10,libc v0.2.191,owo-colors v4.4.2,terminal_size v0.4.4,thiserror v1.0.69,
=== cargo 1.99.0 install hexyl@0.16.0 --locked: exit=0
warning: be sure to add `<native>\deps\tmp\root-1.99.0-locked\bin` to your PATH to be able to run the installed binaries
compiled 33 packages; anyhow v1.0.91,clap v4.5.20,clap_builder v4.5.20,libc v0.2.161,owo-colors v4.1.0,terminal_size v0.4.0,thiserror v1.0.65,
=== the Cargo.lock inside the published hexyl-0.16.0.crate
"anyhow"	"1.0.91"
"clap"	"4.5.20"
"clap_builder"	"4.5.20"
"libc"	"0.2.161"
"owo-colors"	"4.1.0"
"terminal_size"	"0.4.0"
"thiserror"	"1.0.65"
=== package lists that differ (diff of the sorted 'Compiling' lines)
1.100.0 vs 1.100.0-locked: 0 differing lines
1.99.0 vs 1.99.0-locked: 57 differing lines
1.100.0 vs 1.99.0-locked: 0 differing lines
< anstream v1.0.0
< anstyle v1.0.14
< anstyle-parse v1.0.0
< anstyle-query v1.1.5
< anstyle-wincon v3.0.11
< anyhow v1.0.105
< clap v4.6.10
< clap_builder v4.6.10
< clap_derive v4.6.9
< clap_lex v1.1.2
< colorchoice v1.0.5
< const_format v0.2.37
< const_format_proc_macros v0.2.37
> anstream v0.6.17
> anstyle v1.0.9
> anstyle-parse v0.2.6
> anstyle-query v1.1.2
> anstyle-wincon v3.0.6
> anyhow v1.0.91
> clap v4.5.20
> clap_builder v4.5.20
> clap_derive v4.5.18
> clap_lex v0.7.2
> colorchoice v1.0.3
> const_format v0.2.33
> const_format_proc_macros v0.2.33
< is_terminal_polyfill v1.70.2
< konst v0.2.20
< konst_macro_rules v0.2.19
< libc v0.2.191
< once_cell_polyfill v1.70.2
< owo-colors v4.4.2
< proc-macro2 v1.0.107
< quote v1.0.47
> is_terminal_polyfill v1.70.1
> libc v0.2.161
> owo-colors v4.1.0
> proc-macro2 v1.0.89
> quote v1.0.37
< supports-color v3.0.2
######## end 2026-12-02 23:54:46 +0700
```
</details>

### 4.6 Tests and documentation

| # | Question | Result ✅[^lab] |
|---|---|---|
| T1 | An assertion helper with and without `#[track_caller]` | With it, the failure pointed at the test's call (`src/lib.rs:95:9`); without it, at the `assert!` inside the helper (`src/lib.rs:91:45`) |
| T2 | Compile-time checks on a type | `const _: () = assert!(size_of::<Id>() == 8, …)` failed with `error[E0080]: evaluation panicked: Id must stay 8 bytes` when a feature added a field; `fn is_send_sync<T: Send + Sync>() {}` called on `Handle` failed with `E0277` naming the `Rc<String>` field |
| T3 | `compile_fail` doctests | Stable: all four passed, including a typo (`Conn::neww`) and a wrong error code (`compile_fail,E0308` on an `E0599` error); nightly: "Some expected error codes were not found: [\"E0308\"]" |
| T4 | `?` in a doctest | Without a final `Ok::<(), ParseIntError>(())`: `E0277`, the doctest's function returns `()`; with it: passed |
| T5 | `#![doc = include_str!("../README.md")]` | A README example asserting `2 + 2 == 5` failed `cargo test --doc` |
| T6 | Clippy `missing_errors_doc` and `missing_panics_doc` | Both fired on public functions that return `Result` or call `unwrap` without `# Errors` or `# Panics` sections |
| T7 | Tokio's paused clock | `#[tokio::test(start_paused = true)]`: a 3,600 s `timeout` fired after 35 µs of wall time; a real 2 s sleep took 2.0055 s |
| T8 | Coverage | `RUSTFLAGS="-C instrument-coverage"` with `LLVM_PROFILE_FILE`, `llvm-profdata merge -sparse` and `llvm-cov report`: 12.66% of regions for one test of `classify`. The first attempt looked for the test binary in `<target>/debug/deps/` and found nothing ("cannot access …/debug/deps/testlab-*"); Cargo 1.100, which made a new build-directory layout the default ✅[^stabilized] (its release notes say the layout is not a stable interface ✅[^rel-notes]), put it in `<target>/debug/build/testlab/<hash>/out/`, so the second attempt took the path from Cargo's `Running unittests …` line |

The rustdoc book documents `compile_fail` in its chapter on documentation tests ✅[^doctests], and the error-code suffix only as a nightly feature, adding that on stable such a block is "interpreted as plain text" ✅[^rustdoc-unstable]. On stable 1.100.0 the blocks, whose error codes follow `compile_fail` (`compile_fail,E0599` and `compile_fail,E0308`), still ran as `compile_fail` and the error codes were ignored: `cargo test --doc -- Conn` passed all four on stable, and nightly failed the `E0308` one ✅[^lab] ✅[^rerun]. With the error code first (`E0308,compile_fail`), stable did not run the block at all, which is the book's "plain text" case, and nightly ran and failed it ✅[^rerun]. cargo-nextest does not run doctests; its home page says to run `cargo test --doc` separately ✅[^nextest].

<details><summary>Test project and scripts</summary>

`testlab/Cargo.toml`:
```toml
[package]
name = "testlab"
version = "0.1.0"
edition = "2024"

[features]
grow = []
rc = []

[dev-dependencies]
tokio = { version = "1", features = ["macros", "rt", "time", "test-util"] }
```
`testlab/README.md`:
````markdown
# testlab

Adds two numbers:

```rust
assert_eq!(testlab::add(2, 2), 5);
```
````
`testlab/src/lib.rs`:
````rust
#![doc = include_str!("../README.md")]

/// Adds two numbers.
pub fn add(a: u32, b: u32) -> u32 { a + b }

/// An identifier stored in every index entry.
pub struct Id {
    pub value: u64,
    #[cfg(feature = "grow")]
    pub extra: u64,
}
const _: () = assert!(std::mem::size_of::<Id>() == 8, "Id must stay 8 bytes");

/// A handle that callers share between threads.
pub struct Handle {
    pub name: String,
    #[cfg(feature = "rc")]
    pub cache: std::rc::Rc<String>,
}
#[allow(dead_code)]
fn assert_handle_is_send_sync() {
    fn is_send_sync<T: Send + Sync>() {}
    is_send_sync::<Handle>();
}

/// Connection states.
pub struct Closed;
/// Connection states.
pub struct Open;
/// A connection that must be opened before use.
///
/// ```compile_fail
/// let c = testlab::Conn::new();
/// c.send(b"x"); // `send` exists only on an open connection
/// ```
///
/// ```compile_fail
/// let c = testlab::Conn::neww(); // a typo: it fails for the wrong reason
/// ```
///
/// ```compile_fail,E0599
/// let c = testlab::Conn::new();
/// c.send(b"x");
/// ```
///
/// ```compile_fail,E0308
/// let c = testlab::Conn::new(); // the real error is E0599, not E0308
/// c.send(b"x");
/// ```
pub struct Conn<S> { _s: std::marker::PhantomData<S> }
impl Conn<Closed> {
    /// Creates a closed connection.
    pub fn new() -> Self { Conn { _s: std::marker::PhantomData } }
    /// Opens it.
    pub fn open(self) -> Conn<Open> { Conn { _s: std::marker::PhantomData } }
}
impl Conn<Open> {
    /// Sends bytes.
    pub fn send(&self, _b: &[u8]) {}
}

/// Parses a port.
///
/// ```
/// let port: u16 = "8080".parse()?;
/// assert_eq!(port, 8080);
/// ```
pub fn parse_port(s: &str) -> Result<u16, std::num::ParseIntError> { s.parse() }

/// Parses a port, with the doctest ending in an explicit `Ok`.
///
/// ```
/// let port: u16 = "8080".parse()?;
/// assert_eq!(port, 8080);
/// Ok::<(), std::num::ParseIntError>(())
/// ```
pub fn parse_port2(s: &str) -> Result<u16, std::num::ParseIntError> { s.parse() }

/// Returns the first character.
pub fn first_char(s: &str) -> char { s.chars().next().unwrap() }

/// Sorts a number into a class.
pub fn classify(n: i32) -> &'static str {
    if n < 0 { "negative" } else if n == 0 { "zero" } else { "positive" }
}

#[cfg(test)]
mod tests {
    #[track_caller]
    fn assert_close(a: f64, b: f64) { assert!((a - b).abs() < 1e-9, "{a} is not close to {b}"); }
    fn assert_close_plain(a: f64, b: f64) { assert!((a - b).abs() < 1e-9, "{a} is not close to {b}"); }
    #[test]
    fn with_track_caller() {
        assert_close(0.1 + 0.2, 0.3);
        assert_close(1.0, 2.0);
    }
    #[test]
    fn without_track_caller() {
        assert_close_plain(0.1 + 0.2, 0.3);
        assert_close_plain(1.0, 2.0);
    }
    #[test]
    fn classify_positive() { assert_eq!(super::classify(5), "positive"); }
}

#[cfg(test)]
mod time_tests {
    use std::time::{Duration, Instant};
    #[tokio::test(start_paused = true)]
    async fn one_hour_timeout_paused() {
        let start = Instant::now();
        let r = tokio::time::timeout(Duration::from_secs(3600), std::future::pending::<()>()).await;
        assert!(r.is_err());
        println!("paused clock: a 3600 s timeout fired after {:?} of wall time", start.elapsed());
    }
    #[tokio::test]
    async fn two_second_sleep_real() {
        let start = Instant::now();
        tokio::time::sleep(Duration::from_secs(2)).await;
        println!("real clock: a 2 s sleep took {:?}", start.elapsed());
    }
}
````
`testlab/run_test.sh`:
```sh
set -u
cd /lab
cargo build -q 2>&1 | grep -E "^error" -A3
echo "=== Q1 track_caller"; cargo test -q --lib tests:: 2>&1 | grep -E "panicked at|is not close|test result"
echo "=== Q2 size assertion with feature grow"; cargo build -q --features grow 2>&1 | grep -E "^error|evaluation|Id must|-->" | head -6
echo "=== Q2 Send/Sync assertion with feature rc"; cargo build -q --features rc 2>&1 | grep -E "^error|cannot be|required by|-->" | head -8
echo "=== Q3/Q6/Q7 doctests on stable"; cargo test -q --doc > /tmp/o.txt 2>&1; echo "exit=$?"; grep -E "^test |FAILED|failures:|^---- |error\[|error:|test result|Expected error|line" /tmp/o.txt | head -40
echo "=== Q3 doctests on nightly (compile_fail error codes)"; cargo +nightly test -q --doc 2>&1 | grep -E "^test .*Conn|Some expected error codes|Expected|test result" | head -12
echo "=== Q4 missing_errors_doc / missing_panics_doc"; cargo clippy -q -- -W clippy::missing_errors_doc -W clippy::missing_panics_doc 2>&1 | grep -E "^(warning|error)|-->" | head -12
echo "=== Q8 paused time"; cargo test -q --lib time_tests -- --no-capture 2>&1 | grep -E "clock|test result"
echo "=== Q9 coverage"
export CARGO_TARGET_DIR=/tmp/covtarget; rm -rf /tmp/cov; mkdir -p /tmp/cov
RUSTFLAGS="-C instrument-coverage" LLVM_PROFILE_FILE="/tmp/cov/%p-%m.profraw" cargo test -q --lib tests::classify 2>&1 | grep "test result"
BIN=$(rustc --print sysroot)/lib/rustlib/aarch64-unknown-linux-gnu/bin
$BIN/llvm-profdata merge -sparse /tmp/cov/*.profraw -o /tmp/cov/merged.profdata
OBJ=$(ls -t /tmp/covtarget/debug/deps/testlab-* | grep -v '\.d$' | head -1)
$BIN/llvm-cov report --instr-profile=/tmp/cov/merged.profdata --object "$OBJ" --ignore-filename-regex='/rustc/|registry' 2>&1 | tail -4
$BIN/llvm-cov show --instr-profile=/tmp/cov/merged.profdata --object "$OBJ" --ignore-filename-regex='/rustc/|registry' --show-line-counts-or-regions 2>&1 | grep -A3 "pub fn classify" | head -5
```
`testlab/run_test2.sh`:
```sh
set -u
cd /lab
echo "=== parse_port doctest failure, full"; cargo test -q --doc parse_port 2>&1 | sed -n '/^---- src\/lib.rs - parse_port (line 64)/,/^failures:/p' | head -40
echo "=== README doctest failure"; cargo test -q --doc 2>&1 | sed -n '/^---- src\/..\/README.md/,/^failures:/p' | head -12
echo "=== Q9 coverage"
rm -rf /tmp/cov /tmp/covtarget; mkdir -p /tmp/cov
CARGO_TARGET_DIR=/tmp/covtarget RUSTFLAGS="-C instrument-coverage" LLVM_PROFILE_FILE="/tmp/cov/%p-%m.profraw" cargo test --lib tests::classify 2>&1 | grep -E "Running|test result"
ls /tmp/cov | head; find /tmp/covtarget -maxdepth 3 -name 'testlab-*' -type f | head
BIN=$(rustc --print sysroot)/lib/rustlib/aarch64-unknown-linux-gnu/bin
$BIN/llvm-profdata merge -sparse /tmp/cov/*.profraw -o /tmp/cov/merged.profdata
OBJ=$(find /tmp/covtarget/debug/deps -name 'testlab-*' -type f -perm -u+x | head -1)
echo "object: $OBJ"
$BIN/llvm-cov report --instr-profile=/tmp/cov/merged.profdata --object "$OBJ" --ignore-filename-regex='/rustc/|registry' 2>&1 | tail -4
$BIN/llvm-cov show --instr-profile=/tmp/cov/merged.profdata --object "$OBJ" --ignore-filename-regex='/rustc/|registry' 2>&1 | grep -A4 "pub fn classify"
```
`testlab/run_cov.sh`:
```sh
set -u
cd /lab
rm -rf /tmp/cov /tmp/covtarget; mkdir -p /tmp/cov
CARGO_TARGET_DIR=/tmp/covtarget RUSTFLAGS="-C instrument-coverage" LLVM_PROFILE_FILE="/tmp/cov/%p-%m.profraw" cargo test --lib tests::classify > /tmp/run.txt 2>&1
OBJ=$(grep -o 'Running unittests src/lib.rs ([^)]*)' /tmp/run.txt | sed 's/.*(\(.*\))/\1/')
echo "test binary: $OBJ"; grep "test result" /tmp/run.txt
BIN=$(rustc --print sysroot)/lib/rustlib/aarch64-unknown-linux-gnu/bin
$BIN/llvm-profdata merge -sparse /tmp/cov/*.profraw -o /tmp/cov/merged.profdata
$BIN/llvm-cov report --instr-profile=/tmp/cov/merged.profdata --object "$OBJ" --ignore-filename-regex='/rustc/|registry' 2>&1 | tail -3
$BIN/llvm-cov show --instr-profile=/tmp/cov/merged.profdata --object "$OBJ" --ignore-filename-regex='/rustc/|registry' 2>&1 | grep -B1 -A3 "pub fn classify"
```
</details>

<details><summary>Test output</summary>

Labels in this output against the table: `Q1` = T1, `Q2` = T2, `Q3/Q6/Q7` = T3 to T5, `Q4` = T6, `Q8` = T7, `Q9` = T8 (`run_cov.sh`). The coverage runs used `CARGO_TARGET_DIR=/tmp/covtarget`, so `target/` in the text means that folder.

```text
=== Q1 track_caller
thread 'tests::with_track_caller' (254) panicked at src/lib.rs:95:9:
1 is not close to 2
thread 'tests::without_track_caller' (255) panicked at src/lib.rs:91:45:
1 is not close to 2
test result: FAILED. 3 passed; 2 failed; 0 ignored; 0 measured; 0 filtered out; finished in 2.01s
=== Q2 size assertion with feature grow
error[E0080]: evaluation panicked: Id must stay 8 bytes
  --> src/lib.rs:12:15
12 | const _: () = assert!(std::mem::size_of::<Id>() == 8, "Id must stay 8 bytes");
   |               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ evaluation of `_` failed here
error: could not compile `testlab` (lib) due to 1 previous error
=== Q2 Send/Sync assertion with feature rc
error[E0277]: `Rc<String>` cannot be sent between threads safely
  --> src/lib.rs:23:20
   |                    ^^^^^^ `Rc<String>` cannot be sent between threads safely
  --> src/lib.rs:18:5
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this field
note: required by a bound in `is_send_sync`
  --> src/lib.rs:22:24
   |                        ^^^^ required by this bound in `is_send_sync`
=== Q3/Q6/Q7 doctests on stable
exit=101
src/lib.rs - parse_port (line 64) --- FAILED
src/../README.md - (line 5) --- FAILED
failures:
---- src/lib.rs - parse_port (line 64) stdout ----
error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
64 ~ fn main() { #[allow(non_snake_case)] fn _doctest_main_src_lib_rs_64_0() -> Result<(), Box<dyn std::error::Error>> {
error: aborting due to 1 previous error
---- src/../README.md - (line 5) stdout ----
failures:
    src/../README.md - (line 5)
    src/lib.rs - parse_port (line 64)
test result: FAILED. 5 passed; 2 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.35s
error: doctest failed, to rerun pass `--doc`
=== Q3 doctests on nightly (compile_fail error codes)
Some expected error codes were not found: ["E0308"]
test result: FAILED. 4 passed; 3 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.48s
=== Q4 missing_errors_doc / missing_panics_doc
warning: you should consider adding a `Default` implementation for `Conn<Closed>`
  --> src/lib.rs:53:5
warning: docs for function returning `Result` missing `# Errors` section
  --> src/lib.rs:68:1
warning: docs for function returning `Result` missing `# Errors` section
  --> src/lib.rs:77:1
warning: docs for function which may panic missing `# Panics` section
  --> src/lib.rs:80:1
  --> src/lib.rs:80:38
=== Q8 paused time
paused clock: a 3600 s timeout fired after 34.838µs of wall time
.real clock: a 2 s sleep took 2.005527497s
test result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 3 filtered out; finished in 2.01s
######## run_test2.sh (full doctest failures)
=== parse_port doctest failure, full
---- src/lib.rs - parse_port (line 64) stdout ----
error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
  --> src/lib.rs:65:31
   |
64 | fn main() { #[allow(non_snake_case)] fn _doctest_main_src_lib_rs_64_0() {
   |                                      ---------------------------------- this function should return `Result` or `Option` to accept `?`
65 | let port: u16 = "8080".parse()?;
   |                               ^ cannot use the `?` operator in a function that returns `()`
   |
help: consider adding return type
   |
64 ~ fn main() { #[allow(non_snake_case)] fn _doctest_main_src_lib_rs_64_0() -> Result<(), Box<dyn std::error::Error>> {
65 | let port: u16 = "8080".parse()?;
66 | assert_eq!(port, 8080);
67 +     Ok(())
   |

error: aborting due to 1 previous error

For more information about this error, try `rustc --explain E0277`.
Couldn't compile the test.

failures:
=== README doctest failure
---- src/../README.md - (line 5) stdout ----
Test executable failed (exit status: 101).

stderr:

thread 'main' (98) panicked at src/../README.md:5:1:
assertion `left == right` failed
  left: 4
 right: 5
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace


######## run_cov.sh
test binary: /tmp/covtarget/debug/build/testlab/3156b88c88870ab1/out/testlab-3156b88c88870ab1
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 4 filtered out; finished in 0.00s
/lab/src/lib.rs                    79                69    12.66%          19                17    10.53%          40                36    10.00%           0                 0         -
-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------
TOTAL                              79                69    12.66%          19                17    10.53%          40                36    10.00%           0                 0         -
   82|       |/// Sorts a number into a class.
   83|      1|pub fn classify(n: i32) -> &'static str {
   84|      1|    if n < 0 { "negative" } else if n == 0 { "zero" } else { "positive" }
   85|      1|}
   86|       |
```

The first coverage attempt (`run_test.sh`, section Q9), which guessed the binary's folder:

```text
=== Q9 coverage
test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 4 filtered out; finished in 0.00s
ls: cannot access '/tmp/covtarget/debug/deps/testlab-*': No such file or directory
error: failed to load coverage: '': No such file or directory
```
</details>

## 5. Reference & invariants

What each finding depends on, so it can be re-checked on another set-up:

| Finding | Depends on | Would change if |
|---|---|---|
| Allocation counts (M1–M9, I4) | The std implementation of 1.100.0 ✅[^lab]; in-place `collect` and sort buffer sizes are documented as implementation details ✅[^vec-collect] ✅[^slice] | A later std changes the algorithm; re-run the counting allocator |
| `to_string` specialization (M9) | `to_string_str!` in `alloc/src/string.rs` ✅[^string-src] | A type outside that list (for example a user type with `Display`) goes through `format_inner` |
| Stdout line buffering on pipes and files (I1) | The `LineWriter` that the 1.100.0 source uses for every target ✅[^stdio-src]; the docs speak only of terminals ✅[^stdout] | A std version that resolves the source's FIXME and picks the buffer by whether stdout is a terminal |
| `fsync` timings (I6) | The `overlay` file system in a virtual machine ✅[^lab] | Other storage gives other times; measure on the target disk |
| Atomic replace (I7) | POSIX `rename` on one file system ✅[^man-rename]; on Windows, `MoveFileExW` with `MOVEFILE_REPLACE_EXISTING` and, on access denied, `SetFileInformationByHandle` with POSIX semantics ✅[^win-fs-src] | Temporary file on another file system: `rename` fails instead (`EXDEV`); on Windows the recipe's folder sync fails as written (`File::open` on a folder: access denied) and works only with a handle opened with `FILE_FLAG_BACKUP_SEMANTICS` and write access ✅[^win] |
| Crash results (I12) | ext4 with its defaults, `data=ordered` and `auto_da_alloc` ✅[^ext4], in a QEMU guest whose disk writes reach the host's cache ✅[^x64] | Other file systems or mount options (`noauto_da_alloc`, `data=writeback`), or a disk that loses its volatile cache: none run here |
| Allocation failure behaviour (S1, S2) | The 1 TiB results: `vm.overcommit_memory = 1` ✅[^lab]; the kill in the 256 MiB container: its memory limit, which acts on usage, not on reservations ✅[^cgroup-v2] ✅[^lab] | For the 1 TiB results, overcommit mode `0` or `2` ✅[^overcommit]: on x86-64 both refused 1 TiB, while the 256 MiB container result stayed the same ✅[^x64]; for both, `ulimit -v` or a custom allocator (neither run here); on Windows, which has no overcommit modes, the commit limit (RAM plus page files, raised by a system-managed page file as it grows) ✅[^pagefile-intro]; natively, 1 TiB and 73 GiB were refused, and a 256 MiB Job Object limit made `try_reserve(1 GiB)` return `Err` where the container killed the process ✅[^win] |
| serde_json depth (S3) | `remaining_depth: 128` in serde_json 1.0.154 ✅[^serde-json-src] | `disable_recursion_limit`, or another JSON crate |
| Lint names and levels (L1–L10, T6) | Clippy 0.1.100 and Cargo 1.100.0 ✅[^lab] | Lints move between groups across releases ✅[^clippy-lints] |
| `compile_fail` error codes (T3) | Checked by nightly rustdoc only, a nightly-only feature in the rustdoc book ✅[^rustdoc-unstable], measured ✅[^lab]; on stable a block with the code before `compile_fail` is not run at all ✅[^rerun] | A future stable rustdoc |
| Test binary location (T8) | Cargo 1.100.0's build-directory layout ✅[^lab] ✅[^stabilized], which the release notes call not a stable interface ✅[^rel-notes] | Read the path from Cargo's output instead of guessing it |

## 6. Trade-offs, pitfalls & misconceptions

Advice that the lab overturned, narrowed or found outdated:

| Common advice | What the lab and the sources show | Evidence |
|---|---|---|
| "Use `to_owned()` instead of `to_string()` on `&str`; `to_string()` goes through the formatting machinery" | No longer true: `ToString` has been specialized for `str` since Rust 1.9 ✅[^rel-notes] and for `&&str` since 1.82 ✅[^clippy-lints]; std 1.100.0 specializes `str` and `&str` up to twelve references; `to_string` compiled to the same function as `to_owned`. Only `format!("{s}")` still formats (2× the time) | ✅[^string-src] ✅[^lab] |
| "Clippy's `inefficient_to_string` catches `&&str`" | Only when `rust-version` is below 1.82: the lint follows the crate's minimum supported Rust version, so Clippy 0.1.100 stayed silent with no `rust-version` or with 1.82, and warned with 1.81 | ✅[^clippy-lints] ✅[^lab] ✅[^rerun] |
| "Stdout is block-buffered when piped, so `println!` is fine in pipelines" | 100,000 `println!` calls made 100,000 `write` calls into a pipe and into a file | ✅[^lab] |
| "Locking stdout makes printing fast" | Locking alone made the same number of `write` calls; the gain came from `BufWriter` (193 calls) | ✅[^lab] ✅[^perf-io] |
| "`flush()` makes data safe on disk" | On a `File`, `flush` is a no-op; only `sync_all` and `sync_data` issued `fsync` and `fdatasync` | ✅[^file] ✅[^lab] |
| "`rename` alone makes a file replacement crash-safe" | Against a concurrent reader, yes (I7). Against a crash of the machine (I12, ext4 defaults), 14 of 15 plain renames came back intact but one came back as 65,536 zero bytes, and 6 of 15 lost every update since the writer started; with `sync_all` on the file and on the folder, 15 of 15 were intact at the last version reported saved or the one after | ✅[^ext4] ✅[^x64] |
| "`try_reserve` protects a server from huge allocations" | In a 256 MiB container it returned `Ok` for 1 GiB, and the process was killed when it filled the buffer, because the container's limit acts on usage, not on reservations; under `vm.overcommit_memory = 1` it also returned `Ok` for 1 TiB; under modes `0` and `2` (x86-64) it returned `Err` for 1 TiB, but still `Ok` for 1 GiB in the 256 MiB container, which was killed in every mode; natively on Windows it returned `Err` for 1 TiB and, under a 256 MiB Job Object limit, for 1 GiB, but it granted 72 GiB on a machine with 31.8 GiB of RAM by growing the page file; cap sizes and read through `take` instead | ✅[^lab] ✅[^cgroup-v2] ✅[^x64] ✅[^win] |
| "The atomic-replace recipe (temporary file, `sync_all`, `rename`, folder `sync_all`) is portable as written" | Not on Windows: `File::open` on a folder failed with "Access is denied", because a folder handle needs `FILE_FLAG_BACKUP_SEMANTICS`, and `sync_all` on a read-only folder handle failed too, because `FlushFileBuffers` needs write access; a handle opened with the flag and write access flushed. `rename` itself worked, also over a file another handle still held, through std's fallback after `MoveFileExW` was refused | ✅[^createfile] ✅[^flushfilebuffers] ✅[^win-fs-src] ✅[^win] |
| "`catch_unwind` around an allocation makes it safe" | Capacity overflow panics and is caught; an allocator failure aborts the process (exit 134) | ✅[^alloc-err] ✅[^lab] |
| "`cargo install` ignores `Cargo.lock` unless `--locked`" | Outdated since Cargo 1.100.0, whose release notes say `cargo install` now uses the packaged lock file by default and `--locked` becomes a no-op for it; the Cargo Book says the same. On Cargo 1.99 and earlier, keep `--locked`: installing `hexyl` 0.16.0 without it, Cargo 1.99.0 compiled newer versions than the packaged lock file, while Cargo 1.100.0 used the lock file's with or without it (x86-64) | ✅[^rel-notes] ✅[^cargo-install] ✅[^x64] |
| "`compile_fail,E0xxx` checks the error code" | Only on nightly, where the rustdoc book places the feature; on stable 1.100 a block tagged `compile_fail,E0xxx` passes when it fails for any reason, and one tagged `E0xxx,compile_fail` is not run at all | ✅[^rustdoc-unstable] ✅[^lab] ✅[^rerun] |
| "Stable `sort` allocates half the slice" | The wording of older docs; in 1.100.0 a slice of more than 20 elements gets `max(len - len / 2, min(len, 8 MB / element size), 48)` elements, on the stack when they fit in 4 KiB: the whole slice up to 8 MB of data, exactly 8 MB between 8 and 16 MB, half above that | ✅[^slice] ✅[^sort-src] ✅[^smallsort-src] ✅[^lab] |
| "`std::random` replaces the `rand` crate" | Nightly-only in 1.100 (`E0658`) | ✅[^random] ✅[^lab] |
| "Overflow checks are too slow for release" | On a loop that only sums 50,000,000 numbers, each round took 1.3× to 3.3× as long with them in the lab's two loaded runs (six rounds; the final run at host load 9.5), and 3.9× to 4.9× in a quieter re-run (host load 4.5 to 5.2; ten rounds, two slow first rounds left out); the times vary with load, and under load the unchecked loop slowed most (5.0 to 15.6 ms against 16.6 to 20.2 ms in the final run), so the loaded ratios understate the cost; no other code was timed, so the cost elsewhere is unknown, and the `checked_*` methods give the same safety only where they are written | ✅[^lab] ✅[^rerun] |
| "`fs::read` reads the size first" | True in the lab (one exact allocation), but the docs do not promise it | ✅[^fsread] ✅[^lab] |

**Pitfalls met while building the lab itself**, each a practice in miniature:

- **Counting your own labels.** The first memory run built each report label with `format!` before reading the counters, which added one 36-byte allocation to every row; reading the counters before formatting fixed it ✅[^lab]. The first rows of that run:

```text
=== m8_sort_allocs
sort()          n=16                                       alloc=1       realloc=0     alloc_zeroed=0   bytes=36
sort_unstable() n=16                                       alloc=1       realloc=0     alloc_zeroed=0   bytes=36
sort()          n=20                                       alloc=1       realloc=0     alloc_zeroed=0   bytes=36
sort_unstable() n=20                                       alloc=1       realloc=0     alloc_zeroed=0   bytes=36
```
- **A double lock in one statement.** In the companion synchronization lab, the first version of `y09_lock_props` called `s.lock()` twice inside one `println!`; the first guard was still alive, and the program hung until its container was stopped ✅[^sync-lab]. The rule is in `rust/concurrency/threads-channels-and-locks.md`.
- **Constant folding.** `Vec::with_capacity(1 << 62)` written as a constant, with the vector never touched, printed `got capacity 4611686018427387904` and exited 0, and `try_reserve(1 << 62)` returned `Ok`; with the size and the pointer passed through `std::hint::black_box`, the same calls aborted and returned `Err`. The optimizer had removed the unused allocation, so only the second form shows what a run-time size does ✅[^lab]. Output of the constant form:

```text
--- with_capacity_2pow62
exit=0
got capacity 4611686018427387904
--- try_reserve_2pow62
exit=0
reserved
```
- **Reading the previous trial's log.** The first version of `run_crash.sh` (I12) started QEMU with its output redirected to `run.log` and then waited for the line `writer <mode> started` in that file; the shell could check the file before the new QEMU process had emptied it, find the previous trial's line, and kill a VM that was still booting. One of the 6-to-12-s trials of that version showed it: killed 9 s after QEMU started, with version 0 on the disk ✅[^x64]. The fixed version empties both logs before starting QEMU and prints `writer started: yes` or `no` for each trial; every I12 trial above was run again with it.

## References
- Lab: the programs, run scripts and raw outputs in §2 and §4, run on 2026-12-01 (UTC+7) in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64 in OrbStack on an Apple M2, 8 CPUs, 8 GiB) as shown in each output block; the host's load average is printed at the start and end of each output. [^lab]
- Companion lab: `synchronization-patterns-deep-dive.md` §4, the note above its raw output and the doubled `=== y09_lock_props` heading in it; the first `y09` hung and its container was stopped, on 2026-12-01 in the same image. [^sync-lab]
- Re-run: the §4 programs and scripts as listed (`run_mem_final.sh`, `run_io.sh`, `run_sec_final.sh`, `run_sec3.sh` with `--memory=256m --memory-swap=256m`, `run_lint.sh`, `run_lint2.sh`, `run_deps.sh`, `run_test.sh`, `run_test2.sh`, `run_cov.sh`), re-run on 2026-12-02 in `rustlab-bp:1` (rustc and cargo 1.100.0, clippy 0.1.100, nightly 1.102.0 of 2026-11-23; Linux 7.2.12 aarch64, `/proc/meminfo` `MemTotal` 8,196,284 kB, `SwapTotal` 9,244,852 kB, `CommitLimit` 13,342,992 kB, `vm.overcommit_memory = 1`) as `docker run --rm --network none -e CARGO_NET_OFFLINE=true -v <copy of the rustlab-cargo volume>:/usr/local/cargo/registry -v "$PWD:/lab" -w /lab rustlab-bp:1 sh <script>`. Result: every count, message, exit code and assembly line matched, except the timings (which varied as §4 states) and the unused-macro warnings noted in §4.1; `ls /usr/local/cargo/bin` in the image lists no `cargo-deny`, so D4 was not re-run; `run_deps.sh` with `deps/feat/Cargo.toml` as listed reproduced the D1 to D3 output line for line. Extra runs on the same day: `s6_overflow` in three more passes; `inefficient_to_string` under `cargo clippy` with `rust-version = "1.81"` and `"1.82"`; `cargo build -p lib_b` with `RUSTFLAGS="-D warnings"` (exit 0) and `--config 'build.warnings="deny"'` on a crate with an unused variable (exit 101, nothing recompiled); `cargo test --doc -- Conn` on stable (4 passed) and nightly (`E0308` failed); `cargo build -v` in `lint/unused` (rustc got `--force-warn=unused_crate_dependencies`); a crate with two doctests on code that fails with `E0599`, one tagged `compile_fail,E0308` and one `E0308,compile_fail`: `cargo test --doc` on stable ran only the first ("running 1 test", 1 passed), nightly ran both and failed both ("Some expected error codes were not found: [\"E0308\"]"). [^rerun]
- x86-64 runs: the programs, scripts and raw outputs of I12 (§4.2), S1 and S2 under three overcommit modes (§4.3) and D4 to D7 (§4.5), run on 2026-12-02 (UTC+7) on the machine described in §2 (Windows 11 Pro 10.0.26300, Intel Core i7-10750H, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2, Docker Desktop 29.9.2 with a linux/amd64 engine), in `rustlab-bp:1` rebuilt there, in `crashvm:1` (Ubuntu 24.04, QEMU 8.2.2, guest kernel 6.8.0-151-generic) and in a WSL 2 distribution imported from `debian:trixie-slim`; the kernel boot ID compared across a container and the `Ubuntu-24.04` distribution; versions as printed in each output. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Native Windows runs: the programs, scripts and outputs of §4.2 (I7, `i13_windows_replace`, `i12_crash_replace init`), §4.3 (the S1 programs, `s1d_alloc_sizes`, `s1e_commit_probe`, `s1w_job`) and §4.5 (D4 to D7), run on 2026-12-02 and 2026-12-03 (UTC+7) on the machine of §2 as Windows programs (`x86_64-pc-windows-msvc`; versions in §2 and in each output), labelled "Windows 11 x64 native (Smart App Control off)"; the commit counters read with `Get-Counter`, the page file with `Win32_PageFileUsage`; Hyper-V's state read with `Get-CimInstance Win32_OptionalFeature`, `Get-Service vmms` and `Get-VM` in an unelevated shell. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [Announcing Rust 1.100.1](https://blog.rust-lang.org/2026/11/27/Rust-1.100.1/) — The Rust Release Team, 2026. Rank 1. Backs: §2, 1.100.1 changes only `Iterator` inference. [^rel-1001]
- [Clone::clone_from](https://doc.rust-lang.org/std/clone/trait.Clone.html#method.clone_from) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^clone]
- [impl FromIterator for Vec: Allocation behavior](https://doc.rust-lang.org/std/vec/struct.Vec.html#impl-FromIterator%3CT%3E-for-Vec%3CT%3E) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §5. [^vec-collect]
- [Vec](https://doc.rust-lang.org/std/vec/struct.Vec.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, `with_capacity` panics, `try_reserve` errors. [^vec]
- [vec!](https://doc.rust-lang.org/std/macro.vec.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §4.1, the macro clones the element; no zeroed path documented. [^vec-macro]
- [handle_alloc_error](https://doc.rust-lang.org/std/alloc/fn.handle_alloc_error.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §6, print and abort. [^alloc-err]
- [Primitive type slice: sort, sort_unstable](https://doc.rust-lang.org/std/primitive.slice.html#method.sort) — Rust standard library 1.100.1, living. Rank 1. Backs: §1, §3, §5, §6. [^slice]
- [library/core/src/slice/sort/stable/mod.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/core/src/slice/sort/stable/mod.rs) — Rust project, 2026. Rank 1. Backs: §3, §6, `MAX_FULL_ALLOC_BYTES = 8_000_000`. [^sort-src]
- [library/alloc/src/string.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/alloc/src/string.rs) — Rust project, 2026. Rank 1. Backs: §3, §4.1, §5, §6, the `to_string_str!` list. [^string-src]
- [Arc](https://doc.rust-lang.org/std/sync/struct.Arc.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^arc]
- [BufWriter](https://doc.rust-lang.org/std/io/struct.BufWriter.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^bufwriter]
- [BufReader](https://doc.rust-lang.org/std/io/struct.BufReader.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^bufreader]
- [Stdout](https://doc.rust-lang.org/std/io/struct.Stdout.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §4.2, §5. [^stdout]
- [File: sync_all, sync_data, flush](https://doc.rust-lang.org/std/fs/struct.File.html#method.sync_all) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §6. [^file]
- [fs::read](https://doc.rust-lang.org/std/fs/fn.read.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §6, no statement about pre-allocation. [^fsread]
- [fs::rename](https://doc.rust-lang.org/std/fs/fn.rename.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, §4.2, `MoveFileExW` with a fallback to `SetFileInformationByHandle` on Windows. [^rename]
- [rename(2)](https://man7.org/linux/man-pages/man2/rename.2.html) — Linux man-pages project, living. Rank 1. Backs: §3, §5, atomic replacement. [^man-rename]
- [fsync(2)](https://man7.org/linux/man-pages/man2/fsync.2.html) — Linux man-pages project, living. Rank 1. Backs: §3, directory `fsync`. [^man-fsync]
- [OpenOptions::create_new](https://doc.rust-lang.org/std/fs/struct.OpenOptions.html#method.create_new) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^create-new]
- [io::copy](https://doc.rust-lang.org/std/io/fn.copy.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^io-copy]
- [Command](https://doc.rust-lang.org/std/process/struct.Command.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §1, §3, `arg` without a shell, `status` and `output` return `Ok`. [^command]
- [Child](https://doc.rust-lang.org/std/process/struct.Child.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3, no `Drop`, zombies. [^child]
- [Path::join](https://doc.rust-lang.org/std/path/struct.Path.html#method.join) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^path]
- [Read::take](https://doc.rust-lang.org/std/io/trait.Read.html#method.take) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^take]
- [serde_json 1.0.154 source: src/de.rs](https://docs.rs/crate/serde_json/1.0.154/source/src/de.rs) — serde_json project, 2026. Rank 1. Backs: §3, §5, `remaining_depth: 128`. [^serde-json-src]
- [Deserializer::disable_recursion_limit](https://docs.rs/serde_json/1.0.154/serde_json/struct.Deserializer.html#method.disable_recursion_limit) — serde_json 1.0.154 docs, 2026. Rank 1. Backs: §3. [^serde-json]
- [Debug](https://doc.rust-lang.org/std/fmt/trait.Debug.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^debug]
- [Profiles: overflow-checks](https://doc.rust-lang.org/cargo/reference/profiles.html#overflow-checks) — The Cargo Book, living. Rank 1. Backs: §3. [^profiles]
- [Lint levels](https://doc.rust-lang.org/rustc/lints/levels.html) — The rustc book, living. Rank 1. Backs: §3, `forbid`. [^levels]
- [Allowed-by-default lints: unsafe_code](https://doc.rust-lang.org/rustc/lints/listing/allowed-by-default.html#unsafe-code) — The rustc book, living. Rank 1. Backs: §3. [^unsafe-code]
- [std::random](https://doc.rust-lang.org/std/random/index.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §6, nightly-only. [^random]
- [The manifest format: the lints section](https://doc.rust-lang.org/cargo/reference/manifest.html#the-lints-section) — The Cargo Book, living. Rank 1. Backs: §3, `priority`. [^manifest-lints]
- [Workspaces: the lints table](https://doc.rust-lang.org/cargo/reference/workspaces.html#the-lints-table) — The Cargo Book, living. Rank 1. Backs: §3. [^ws-lints]
- [Lints](https://doc.rust-lang.org/cargo/reference/lints.html) — The Cargo Book, living. Rank 1. Backs: §3, Cargo's lints and their levels. [^cargo-lints]
- [Unstable features: stabilized and removed features](https://doc.rust-lang.org/cargo/reference/unstable.html#stabilized-and-removed-features) — The Cargo Book, living. Rank 1. Backs: §3, §4.6, §5, `[lints.cargo]` and the new build-directory layout stabilized in 1.100. [^stabilized]
- [Diagnostic attributes: expect](https://doc.rust-lang.org/reference/attributes/diagnostics.html#the-expect-attribute) — The Rust Reference, living. Rank 1. Backs: §3. [^expect]
- [Announcing Rust 1.81.0](https://blog.rust-lang.org/2024/09/05/Rust-1.81.0/) — The Rust Release Team, 2024. Rank 1. Backs: §3, `expect` stabilized. [^rel-181]
- [Clippy documentation](https://doc.rust-lang.org/clippy/) — Rust project, living. Rank 1. Backs: §3, lint groups and default levels. [^clippy]
- [Clippy lints, Rust 1.100.0](https://rust-lang.github.io/rust-clippy/rust-1.100.0/index.html) — Clippy project, 2026. Rank 1. Backs: Summary, §3, §4.1, §5, §6, groups, the `msrv` default, and `inefficient_to_string` describing the slow path as "before Rust 1.82.0". [^clippy-lints]
- [Configuration: build.warnings](https://doc.rust-lang.org/cargo/reference/config.html#buildwarnings) — The Cargo Book, living. Rank 1. Backs: §3. [^build-warnings]
- [Rust version](https://doc.rust-lang.org/cargo/reference/rust-version.html) — The Cargo Book, living. Rank 1. Backs: §3. [^rust-version]
- [Dependency resolution: resolver versions](https://doc.rust-lang.org/cargo/reference/resolver.html#resolver-versions) — The Cargo Book, living. Rank 1. Backs: §3. [^resolver]
- [rustfmt README](https://github.com/rust-lang/rustfmt) — rustfmt project, living. Rank 1. Backs: §3, `--check` exit codes. [^rustfmt]
- [rustfmt Configurations.md: style_edition](https://github.com/rust-lang/rustfmt/blob/master/Configurations.md) — rustfmt project, living. Rank 1. Backs: §3. [^rustfmt-config]
- [Rustdoc-specific lints](https://doc.rust-lang.org/rustdoc/lints.html) — The rustdoc book, living. Rank 1. Backs: §3. [^rustdoc-lints]
- [cargo build: --locked](https://doc.rust-lang.org/cargo/commands/cargo-build.html) — The Cargo Book, living. Rank 1. Backs: §3. [^cargo-build]
- [cargo install: dealing with the lockfile](https://doc.rust-lang.org/cargo/commands/cargo-install.html#dealing-with-the-lockfile) — The Cargo Book, living. Rank 1. Backs: §3, §6. [^cargo-install]
- [Features: optional dependencies](https://doc.rust-lang.org/cargo/reference/features.html#optional-dependencies) — The Cargo Book, living. Rank 1. Backs: §3. [^features]
- [SemVer compatibility](https://doc.rust-lang.org/cargo/reference/semver.html) — The Cargo Book, living. Rank 1. Backs: §3. [^semver]
- [cargo-deny checks](https://embarkstudios.github.io/cargo-deny/checks/index.html) — cargo-deny project, living. Rank 1. Backs: §3. [^cargo-deny]
- [RustSec Advisory Database](https://rustsec.org/) — RustSec project, living. Rank 1. Backs: §3. [^rustsec]
- [The track_caller attribute](https://doc.rust-lang.org/reference/attributes/codegen.html#the-track_caller-attribute) — The Rust Reference, living. Rank 1. Backs: §3. [^track-caller]
- [Documentation tests](https://doc.rust-lang.org/rustdoc/write-documentation/documentation-tests.html) — The rustdoc book, living. Rank 1. Backs: §3, §4.6. [^doctests]
- [The #[doc] attribute](https://doc.rust-lang.org/rustdoc/write-documentation/the-doc-attribute.html) — The rustdoc book, living. Rank 1. Backs: §3. [^doc-attr]
- [tokio::time::pause](https://docs.rs/tokio/1.54.1/tokio/time/fn.pause.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, auto-advance. [^tokio-pause]
- [tokio::test](https://docs.rs/tokio/1.54.1/tokio/attr.test.html) — Tokio 1.54.1 docs, 2026. Rank 1. Backs: §3, `start_paused` needs `test-util`. [^tokio-test]
- [Instrumentation-based code coverage](https://doc.rust-lang.org/rustc/instrument-coverage.html) — The rustc book, living. Rank 1. Backs: §3. [^coverage]
- [cargo-nextest](https://nexte.st/) — nextest project, living. Rank 1. Backs: §4.6, doctests are not run. [^nextest]
- [Unstable features: error numbers for compile-fail doctests](https://doc.rust-lang.org/rustdoc/unstable-features.html#error-numbers-for-compile-fail-doctests) — The rustdoc book, living. Rank 1. Backs: §3, §4.6, §5, §6, the error-code suffix is nightly-only. [^rustdoc-unstable]
- [RELEASES.md at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/RELEASES.md) — Rust project, 2026. Rank 1. Backs: §3, §4.6, §5, §6, `ToString` specialized for `str` in 1.9.0 and for `String` and `Cow<str>` in 1.17.0; in 1.100.0 `cargo install` uses the packaged lock file and `--locked` is a no-op for it, and the new build-directory layout "is not a stable interface". [^rel-notes]
- [library/std/src/io/stdio.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/io/stdio.rs) — Rust project, 2026. Rank 1. Backs: §3, §4.2, §5, `Stdout` holds a `LineWriter` for every target, with a FIXME. [^stdio-src]
- [library/core/src/slice/sort/shared/smallsort.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/core/src/slice/sort/shared/smallsort.rs) — Rust project, 2026. Rank 1. Backs: §3, §6, `SMALL_SORT_GENERAL_SCRATCH_LEN` = 32 + 16. [^smallsort-src]
- [Overcommit accounting](https://docs.kernel.org/mm/overcommit-accounting.html) — The Linux kernel documentation, living. Rank 1. Backs: §4.3, §5, the three modes and what they compare a request with. [^overcommit]
- [Control Group v2: memory.max](https://docs.kernel.org/admin-guide/cgroup-v2.html) — The Linux kernel documentation, living. Rank 1. Backs: §4.3, §5, §6, the OOM killer runs when a cgroup's usage reaches its limit. [^cgroup-v2]
- [Comparing WSL Versions](https://learn.microsoft.com/en-us/windows/wsl/compare-versions) — Microsoft, living. Rank 1. Backs: §2, §4.2, WSL 2 runs its distributions as containers inside one managed VM. [^wsl-arch]
- [Basic commands for WSL](https://learn.microsoft.com/en-us/windows/wsl/basic-commands) — Microsoft, living. Rank 1. Backs: §4.2, `--terminate` stops one distribution and `--shutdown` stops the VM. [^wsl-cmd]
- [mm/util.c at v6.18: __vm_enough_memory](https://github.com/torvalds/linux/blob/v6.18/mm/util.c) — Linux kernel project, 2025. Rank 1. Backs: §3, §4.3, mode 0 refuses a single request larger than RAM plus swap. [^util-c]
- [ext4 General Information](https://docs.kernel.org/admin-guide/ext4.html) — The Linux kernel documentation, living. Rank 1. Backs: §3, §4.2, §5, §6, the 5 s commit interval, `auto_da_alloc` and `data=ordered`. [^ext4]
- [check - cargo-deny](https://embarkstudios.github.io/cargo-deny/cli/check.html) — cargo-deny project, living. Rank 1. Backs: §3, §4.5, the exit code is a bitset of the failed checks. [^deny-check]
- [cargo-semver-checks: Scan your Rust crate for semver violations](https://github.com/obi1kenobi/cargo-semver-checks) — cargo-semver-checks project, living. Rank 1. Backs: §3, the baseline options and exit code 100. [^semver-checks]
- [library/std/src/sys/fs/windows.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/fs/windows.rs) — Rust project, 2026. Rank 1. Backs: §4.2, §5, §6, `rename` calls `MoveFileExW(MOVEFILE_REPLACE_EXISTING)` and on `ERROR_ACCESS_DENIED` falls back to `SetFileInformationByHandle(FileRenameInfoEx)` with `FILE_RENAME_FLAG_REPLACE_IF_EXISTS | FILE_RENAME_FLAG_POSIX_SEMANTICS`; `fsync` and `datasync` call `FlushFileBuffers`; the default share mode includes `FILE_SHARE_DELETE`. [^win-fs-src]
- [library/std/src/sys/alloc/windows.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/alloc/windows.rs) — Rust project, 2026. Rank 1. Backs: §4.3, the `System` allocator calls `HeapAlloc` on `GetProcessHeap()`. [^win-alloc-src]
- [library/std/src/sys/pal/windows/mod.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/std/src/sys/pal/windows/mod.rs) — Rust project, 2026. Rank 1. Backs: §4.3, `abort_internal` uses `__fastfail` (`int 0x29` with `FAST_FAIL_FATAL_APP_EXIT` on x86-64). [^win-abort-src]
- [library/alloc/src/io/read.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/alloc/src/io/read.rs) — Rust project, 2026. Rank 1. Backs: §4.3, `default_read_to_end` reserves with `try_reserve(PROBE_SIZE)?`, and the `read_to_end` docs say other implementations may not handle out-of-memory gracefully. [^read-src]
- [Introduction to the page file](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/introduction-to-the-page-file) — Microsoft, living. Rank 1. Backs: §4.3, §5, the commit limit is RAM plus all page files; a system-managed page file grows at 90% of the commit limit, up to 3 × RAM or 4 GB and no more than one-eighth of the volume. [^pagefile-intro]
- [How to determine the appropriate page file size for 64-bit versions of Windows](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/how-to-determine-the-appropriate-page-file-size-for-64-bit-versions-of-windows) — Microsoft, living. Rank 1. Backs: §4.3, a system-managed page file's maximum is 3 × RAM or 4 GB, limited to the volume size ÷ 8. [^pagefile-size]
- [VirtualAlloc function](https://learn.microsoft.com/en-us/windows/win32/api/memoryapi/nf-memoryapi-virtualalloc) — Microsoft, living. Rank 1. Backs: §4.3, `MEM_COMMIT` allocates memory charges from memory and the paging files; physical pages only on first access. [^virtualalloc]
- [HeapCreate function](https://learn.microsoft.com/en-us/windows/win32/api/heapapi/nf-heapapi-heapcreate) — Microsoft, living. Rank 1. Backs: §4.3, a growable heap commits pages from its reserved space as it grows. [^heapcreate]
- [JOBOBJECT_EXTENDED_LIMIT_INFORMATION](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_extended_limit_information) — Microsoft, living. Rank 1. Backs: §4.3, `ProcessMemoryLimit` limits the virtual memory a process can commit, with `JOB_OBJECT_LIMIT_PROCESS_MEMORY`. [^job-limit]
- [Job Objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects) — Microsoft, living. Rank 1. Backs: §4.3, a job object manages a group of processes as a unit. [^job-objects]
- [__fastfail](https://learn.microsoft.com/en-us/cpp/intrinsics/fastfail) — Microsoft, living. Rank 1. Backs: §4.3, a user-mode fast fail appears with exception code `0xC0000409`. [^fastfail]
- [Get-Counter](https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.diagnostics/get-counter) — Microsoft, living. Rank 1. Backs: §4.3, reads performance counter data. [^get-counter]
- [MoveFileExW function](https://learn.microsoft.com/en-us/windows/win32/api/winbase/nf-winbase-movefileexw) — Microsoft, living. Rank 1. Backs: §4.2, `MOVEFILE_REPLACE_EXISTING` and the guarantee of `MOVEFILE_WRITE_THROUGH`. [^movefileex]
- [FlushFileBuffers function](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-flushfilebuffers) — Microsoft, living. Rank 1. Backs: §4.2, §6, the handle needs `GENERIC_WRITE`; files and volume handles are described, folders are not. [^flushfilebuffers]
- [CreateFileW function: Directories](https://learn.microsoft.com/en-us/windows/win32/api/fileapi/nf-fileapi-createfilew) — Microsoft, living. Rank 1. Backs: §4.2, §6, a folder is opened with `FILE_FLAG_BACKUP_SEMANTICS`. [^createfile]
- [Stop-VM](https://learn.microsoft.com/en-us/powershell/module/hyper-v/stop-vm) — Microsoft, living. Rank 1. Backs: §4.2, `-TurnOff` is equivalent to disconnecting the virtual machine's power. [^stop-vm]
- [I/O](https://nnethercote.github.io/perf-book/io.html) — Nicholas Nethercote and others, The Rust Performance Book, living. Rank 3. Backs: §4.2, §6, lock and buffer stdout. [^perf-io]
- [#[deny(warnings)]](https://rust-unofficial.github.io/patterns/anti_patterns/deny-warnings.html) — Rust Design Patterns, living. Rank 3. Backs: §3. [^deny-warnings]

## Related
- `rust/best-practices/index.md` — the catalogs this lab feeds.
- `rust/best-practices/synchronization-patterns-deep-dive.md` — the companion lab for threads, locks and async coordination.
- `linux/lab-setup.md` — the `rustlab:1` image this lab extends.
- `rust/performance/zero-cost-abstractions-and-optimization.md` — allocation counting, `black_box` and benchmarking, explained.
