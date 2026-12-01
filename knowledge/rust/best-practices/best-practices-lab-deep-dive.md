---
schema: deep-dive/v1
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024 (stable 1.100.1 of 2026-11-27 changes only Iterator type inference)", "Linux 7.2 aarch64 in an OrbStack virtual machine on an Apple M2: 8 CPUs, 8 GiB, vm.overcommit_memory = 1", "serde_json 1.0.154, tokio 1.54.1, cargo-deny 0.22.2"]
last-updated: 2026-12-02
last-verified: 2026-12-02
synthesized-into:
  - { path: rust/best-practices/memory-and-allocation.md, on: 2026-12-02 }
  - { path: rust/best-practices/io-files-and-processes.md, on: 2026-12-02 }
  - { path: rust/best-practices/untrusted-input-and-secrets.md, on: 2026-12-02 }
  - { path: rust/best-practices/lints-formatting-and-ci.md, on: 2026-12-02 }
  - { path: rust/best-practices/dependencies-and-releases.md, on: 2026-12-02 }
  - { path: rust/best-practices/tests-and-documentation.md, on: 2026-12-02 }
ranked-sources: true
tags: [rust, best-practices, lab, allocation, clone_from, collect, sort, bufwriter, fsync, rename, create_new, command, overcommit, try_reserve, serde_json, path-traversal, clippy, lints, rustfmt, rustdoc, cargo-deny, rust-version, doctests, coverage]
---

# Rust best practices lab: memory, I/O, untrusted input, lints, dependencies and tests

## Summary
**TL;DR:** Fifty-two experiments run in one Rust 1.100.0 lab, each a small program whose output decides whether a common piece of Rust advice holds, and under which conditions. Most advice held and now carries numbers: `clone_from` cut 100,100 allocations to 1,001, a `BufWriter` cut 100,000 `write` calls to 193, and a temporary file plus `rename` stopped 18,930 torn reads. Some advice no longer holds: `to_string` on `&&str` has not been slower since Rust 1.82 ✅[^clippy-lints], and `try_reserve` did not stop an out-of-memory kill in a memory-limited container ✅[^lab]. Others hold on nightly only: `compile_fail` error codes in doctests are checked only there.
**Use this when:** you want the evidence behind a practice in the `rust/best-practices/` catalogs, want to re-run one of its experiments, or meet advice that the lab found outdated (§6).
**Depth:** the lab set-up and its measuring tools; every script, command and raw output; memory and allocation (9 experiments), files, I/O and processes (11), untrusted input and secrets (10), lints, formatting and documentation builds (10), dependencies (4), tests and documentation (8); the official statement behind each mechanism; the advice the lab overturned or narrowed.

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
| I/O | On Linux `io::copy` uses `copy_file_range`, `sendfile` or `splice` when it can | ✅[^io-copy] |
| Processes | `Command` passes each argument to the program literally, not through a shell; `status` and `output` return `Ok` when the child runs and fails | ✅[^command] |
| Processes | `Child` has no `Drop`; a child that ended but was not waited for stays a zombie | ✅[^child] |
| Untrusted input | `with_capacity` panics above `isize::MAX` bytes; `try_reserve` returns an error for an overflow or an allocator failure; `handle_alloc_error`'s default prints a message and aborts, which is the message the lab's allocation failures printed | ✅[^vec] ✅[^alloc-err] |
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
| Dependencies | cargo-deny checks advisories, bans, licenses and sources; RustSec is the advisory database | ✅[^cargo-deny] ✅[^rustsec] |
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

The I1 result goes past the docs: the `Stdout` page promises line buffering for a terminal and is silent about other targets ✅[^stdout], and in this build stdout stayed line-buffered for a file and a pipe too ✅[^lab], as the source predicts: it wraps stdout in a `LineWriter` for every target, under a FIXME saying the choice should depend on whether stdout is a terminal ✅[^stdio-src]. Locking stdout once did not reduce the system calls (113.2 against 112.8 ms to a file, 36.3 against 27.9 ms to a pipe); the Performance Book notes that `println!` locks stdout on every call and recommends both locking and buffering ✅[^perf-io].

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

The S2 results have two causes. The 1 TiB results depend on the kernel setting: with `vm.overcommit_memory = 1` the kernel grants any amount of address space, so the allocator reported no failure for any size it could map ✅[^lab], while the heuristic mode `0` refuses "obvious overcommits" ✅[^overcommit]. The 256 MiB container result does not come from that setting, which is system-wide: mode `2` caps the whole system's commit at swap plus 50% of RAM, and mode `0` refuses only obvious overcommits ✅[^overcommit] (here 7.8 GiB of RAM, 8.8 GiB of swap and a mode-`2` `CommitLimit` of 12.7 GiB ✅[^rerun]), whereas a container's memory limit acts on memory usage and invokes the OOM killer when usage reaches it ✅[^cgroup-v2]; reserving 1 GiB was not usage, so `try_reserve` returned `Ok` and the process was killed only when the pages were touched ✅[^lab]. The other overcommit modes (`0`, heuristic, the Linux default; `2`, strict) were not run here.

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
| D4 | `smallvec = "=1.6.0"` and `cargo deny check advisories` | `error[vulnerability]: Buffer overflow in SmallVec::insert_many`, `RUSTSEC-2021-0003`, exit 1. A first attempt in an image without `git` failed with "failed to fetch advisory database … failed to spawn git: No such file or directory (os error 2)" (exit 1), which is why the image adds `git`; that output is at the end of the block below |

<details><summary>Dependency projects and scripts</summary>

Each project also has a `src/lib.rs`; only `feat`'s matters and is listed. D4 ran `cargo deny check advisories` in `vuln/` with the cargo-deny 0.22.2 binary, which is not part of `rustlab-bp:1` ✅[^rerun]; its script is not kept.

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
| Atomic replace (I7) | POSIX `rename` on one file system ✅[^man-rename] | Temporary file on another file system: `rename` fails instead (`EXDEV`) |
| Allocation failure behaviour (S1, S2) | The 1 TiB results: `vm.overcommit_memory = 1` ✅[^lab]; the kill in the 256 MiB container: its memory limit, which acts on usage, not on reservations ✅[^cgroup-v2] ✅[^lab] | For the 1 TiB results, overcommit mode `0` or `2` ✅[^overcommit]; for both, `ulimit -v` or a custom allocator (none run here) |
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
| "`try_reserve` protects a server from huge allocations" | In a 256 MiB container it returned `Ok` for 1 GiB, and the process was killed when it filled the buffer, because the container's limit acts on usage, not on reservations; under `vm.overcommit_memory = 1` it also returned `Ok` for 1 TiB; cap sizes and read through `take` instead | ✅[^lab] ✅[^cgroup-v2] |
| "`catch_unwind` around an allocation makes it safe" | Capacity overflow panics and is caught; an allocator failure aborts the process (exit 134) | ✅[^alloc-err] ✅[^lab] |
| "`cargo install` ignores `Cargo.lock` unless `--locked`" | Outdated since Cargo 1.100.0, whose release notes say `cargo install` now uses the packaged lock file by default and `--locked` becomes a no-op for it; the Cargo Book says the same. On Cargo 1.99 and earlier, keep `--locked` | ✅[^rel-notes] ✅[^cargo-install] |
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

## References
- Lab: the programs, run scripts and raw outputs in §2 and §4, run on 2026-12-01 (UTC+7) in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64 in OrbStack on an Apple M2, 8 CPUs, 8 GiB) as shown in each output block; the host's load average is printed at the start and end of each output. [^lab]
- Companion lab: `synchronization-patterns-deep-dive.md` §4, the note above its raw output and the doubled `=== y09_lock_props` heading in it; the first `y09` hung and its container was stopped, on 2026-12-01 in the same image. [^sync-lab]
- Re-run: the §4 programs and scripts as listed (`run_mem_final.sh`, `run_io.sh`, `run_sec_final.sh`, `run_sec3.sh` with `--memory=256m --memory-swap=256m`, `run_lint.sh`, `run_lint2.sh`, `run_deps.sh`, `run_test.sh`, `run_test2.sh`, `run_cov.sh`), re-run on 2026-12-02 in `rustlab-bp:1` (rustc and cargo 1.100.0, clippy 0.1.100, nightly 1.102.0 of 2026-11-23; Linux 7.2.12 aarch64, `/proc/meminfo` `MemTotal` 8,196,284 kB, `SwapTotal` 9,244,852 kB, `CommitLimit` 13,342,992 kB, `vm.overcommit_memory = 1`) as `docker run --rm --network none -e CARGO_NET_OFFLINE=true -v <copy of the rustlab-cargo volume>:/usr/local/cargo/registry -v "$PWD:/lab" -w /lab rustlab-bp:1 sh <script>`. Result: every count, message, exit code and assembly line matched, except the timings (which varied as §4 states) and the unused-macro warnings noted in §4.1; `ls /usr/local/cargo/bin` in the image lists no `cargo-deny`, so D4 was not re-run; `run_deps.sh` with `deps/feat/Cargo.toml` as listed reproduced the D1 to D3 output line for line. Extra runs on the same day: `s6_overflow` in three more passes; `inefficient_to_string` under `cargo clippy` with `rust-version = "1.81"` and `"1.82"`; `cargo build -p lib_b` with `RUSTFLAGS="-D warnings"` (exit 0) and `--config 'build.warnings="deny"'` on a crate with an unused variable (exit 101, nothing recompiled); `cargo test --doc -- Conn` on stable (4 passed) and nightly (`E0308` failed); `cargo build -v` in `lint/unused` (rustc got `--force-warn=unused_crate_dependencies`); a crate with two doctests on code that fails with `E0599`, one tagged `compile_fail,E0308` and one `E0308,compile_fail`: `cargo test --doc` on stable ran only the first ("running 1 test", 1 passed), nightly ran both and failed both ("Some expected error codes were not found: [\"E0308\"]"). [^rerun]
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
- [fs::rename](https://doc.rust-lang.org/std/fs/fn.rename.html) — Rust standard library 1.100.1, living. Rank 1. Backs: §3. [^rename]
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
- [I/O](https://nnethercote.github.io/perf-book/io.html) — Nicholas Nethercote and others, The Rust Performance Book, living. Rank 3. Backs: §4.2, §6, lock and buffer stdout. [^perf-io]
- [#[deny(warnings)]](https://rust-unofficial.github.io/patterns/anti_patterns/deny-warnings.html) — Rust Design Patterns, living. Rank 3. Backs: §3. [^deny-warnings]

## Related
- `rust/best-practices/index.md` — the catalogs this lab feeds.
- `rust/best-practices/synchronization-patterns-deep-dive.md` — the companion lab for threads, locks and async coordination.
- `linux/lab-setup.md` — the `rustlab:1` image this lab extends.
- `rust/performance/zero-cost-abstractions-and-optimization.md` — allocation counting, `black_box` and benchmarking, explained.
