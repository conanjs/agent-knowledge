---
schema: knowledge-doc/v1
type: reference
topic: rust/best-practices
status: verified
applies-to: ["Rust 1.100.0, edition 2024, std on Linux aarch64 (lab of 2026-12-01)", "Linux with vm.overcommit_memory = 1 for the 1 TiB allocation results", "Rust 1.100.0 on Linux 6.18 x86-64 (the WSL 2 VM of Docker Desktop on Windows 11) with vm.overcommit_memory = 0, 1 and 2 (re-run of 2026-12-02)", "Rust 1.100.0 x86_64-pc-windows-msvc on Windows 11 x64 native (Smart App Control off), 31.79 GiB of RAM, a system-managed page file (run of 2026-12-02)", "serde_json 1.0.154"]
last-verified: 2026-12-02
last-updated: 2026-12-03
tags: [rust, best-practices, security, untrusted-input, allocation, overcommit, commit-limit, job-object, windows, try_reserve, read-take, recursion-limit, stack-overflow, path-traversal, command-injection, secrets, debug, overflow-checks, forbid-unsafe, hashdos]
derived-from: [rust/best-practices/best-practices-lab-deep-dive.md]
ranked-sources: true
---

# Rust best practices: untrusted input and secrets

## Summary
**TL;DR:** Ten practices for code that reads data an attacker controls, or holds secrets. Memory safety does not cover them: a length prefix used as a capacity aborted the process (exit 134) in a way `catch_unwind` cannot catch ✅[^lab], `try_reserve` said `Ok` to 1 GiB in a 256 MiB container that was then killed ✅[^lab], a recursive parser overflowed its stack at a million nested brackets ✅[^lab], `Path::join` let `../../` and absolute names out of an upload folder ✅[^lab], and `#[derive(Debug)]` printed a password ✅[^lab]. The fixes are all small: cap sizes, read through `take`, limit depth, check path components, pass arguments without a shell, and wrap secrets.
**Use this when:** you parse network input, files or command lines; build paths or commands from user data; log structs that may hold credentials; or decide release-profile settings for a service.
**Not this doc:** unsafe code and undefined behaviour → `rust/unsafe/unsafe-rust-and-undefined-behavior.md`; integer overflow rules → `rust/fundamentals/variables-types-and-control-flow.md`; `HashMap` and its hasher → `rust/collections/vec-hashmap-and-std-collections.md`; size and timeout caps on sockets → `rust/project-structure/build-a-single-threaded-web-server.md`; the lab → [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.3.

## Scope
Ten practices, `RB-S1` to `RB-S10`, for safe Rust on Rust 1.100.0 ✅[^lab]. The 1 TiB allocation results depend on the kernel's overcommit setting: the lab ran with `vm.overcommit_memory = 1` (always grant); the Linux default (`0`, heuristic) refuses "obvious overcommits" and was not run in that arm64 lab ✅[^lab] ✅[^overcommit]. An x86-64 re-run did run it: under modes `0` and `2` the 1 TiB request failed (abort, exit 134, and `Err` from `try_reserve`), under mode `1` it succeeded there too ✅[^x64]. The kill in a 256 MiB container comes from the container's memory limit, which acts on memory in use, not on reserved address space ✅[^cgroup-v2], so it does not depend on the overcommit mode as long as the reservation keeps the system's total commit under mode `2`'s limit (swap plus 50% of RAM, 12.7 GiB on the lab machine) ✅[^overcommit] ✅[^lab]; on x86-64 the 1 GiB reservation returned `Ok` and filling it was killed (exit 137) under each of the modes `0`, `1` and `2` ✅[^x64]. Exit codes are those the shell reported: 101 for a Rust panic, 134 for an abort (signal 6, `SIGABRT`), 137 for a kill (signal 9, `SIGKILL`), which is how the container's memory limit stopped the process ✅[^lab]. Windows has no overcommit modes: committed memory counts against the commit limit, RAM plus all page files ✅[^pagefile-intro]. Run natively on Windows 11 x64, 1 TiB was refused (abort, exit `0xC0000409`), and in a Job Object limited to 256 MiB `try_reserve(1 GiB)` returned `Err` ✅[^win].

How to read **Applies**: `untrusted input` (data from a network, a file or a user), `always` (any code), `secrets` (code that holds credentials or personal data).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Overcommit | The kernel promising memory it does not have, betting most of it stays unused | An airline overbooking a flight |
| Path traversal | A user-supplied name with `..` or a leading `/` that escapes the intended folder | A visitor badge that also opens the server room |
| Command injection | User text that a shell reads as a second command | A note to the courier that says "and also deliver this to my rival" |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `RB-S1` | `Vec::with_capacity(len)` where `len` comes from the input | Cap it: `with_capacity(len.min(LIMIT))`, and let the vector grow as real data arrives | untrusted input | `usize::MAX`: panic, exit 101; `2^62`: abort, exit 134, not caught by `catch_unwind` ✅[^lab]; allocation failure aborts by default ✅[^alloc-err]; `2^40` (1 TiB): granted under overcommit mode 1, abort (exit 134) under modes 0 and 2 ✅[^x64], abort (exit `0xC0000409`) natively on Windows ✅[^win] |
| `RB-S2` | `try_reserve(len)` used as the memory guard | Use a size limit and `take`; treat `try_reserve` as a guard only against impossible sizes, because a container's memory limit and (with overcommit mode 1) the machine's memory are not checked when it reserves | untrusted input | 1 GiB in a 256 MiB container: `Ok`, then killed (exit 137) while filling ✅[^lab], under overcommit modes 0, 1 and 2 alike ✅[^x64]; the limit acts on memory in use ✅[^cgroup-v2]; natively on Windows a Job Object limit acts on commit, so `try_reserve(1 GiB)` returned `Err` under a 256 MiB limit ✅[^job-limit] ✅[^win] |
| `RB-S3` | `read_to_end` or `read_to_string` on a socket, request body or upload | `reader.take(LIMIT + 1)`, then reject if more than `LIMIT` arrived | untrusted input | An endless source stopped at the limit with `InvalidData` ✅[^lab]; `take` reads at most `n` bytes ✅[^take] |
| `RB-S4` | A recursive parser or tree walk over input | Count depth and fail beyond a limit; keep serde_json's default limit | untrusted input | 1,000,000 levels: stack overflow, abort, exit 134; with a depth check: `Err` ✅[^lab]; serde_json stops at 128 ✅[^serde-json-src] ✅[^lab] |
| `RB-S5` | `base.join(user_path)` | Accept only `Component::Normal` (and `CurDir`) parts before joining | untrusted input | An absolute name replaced the base and `../..` climbed out; the component check rejected both ✅[^lab]; `join` replaces on an absolute path ✅[^path] |
| `RB-S6` | `Command::new("sh").arg("-c").arg(format!("… {input}"))` | Pass input as its own `arg`; if a shell is needed, as a positional parameter (`"$1"`) | untrusted input | `; echo …` ran as a second command only when pasted into the script ✅[^lab]; `arg` bypasses the shell ✅[^command] |
| `RB-S7` | `#[derive(Debug)]` on a struct with a password, token or key | A wrapper type whose `Debug` prints `[REDACTED]` (or the `secrecy` crate) | secrets | Derived `Debug` printed the password; the wrapper printed `[REDACTED]` ✅[^lab] ✅[^debug] ✅[^secrecy] |
| `RB-S8` | Size and offset arithmetic on input in a release build | `checked_*` for that arithmetic, or `overflow-checks = true` in `[profile.release]` | untrusted input | Release default: `255u8 + 1 == 0`; with the profile key: panic, exit 101; a summing loop took 1.3× to 3.3× as long under load and 3.9× to 4.9× in a quieter re-run ✅[^lab] ✅[^profiles] |
| `RB-S9` | A crate that needs no `unsafe` | `#![forbid(unsafe_code)]` (or `unsafe_code = "forbid"` in `[lints.rust]`) | always | An inner `#[allow(unsafe_code)]` was rejected with `E0453` ✅[^lab] ✅[^levels] |
| `RB-S10` | A `HashMap` keyed by attacker-chosen values, or a "faster hasher" swap | Keep the default hasher for untrusted keys; use Fx-style hashers only for trusted keys | untrusted input | The default resists HashDoS ✅[^hashmap]; `FxHasher` is not designed to ✅[^rustc-hash] |

## Lookup notes
### `RB-S1` and `RB-S2` A claimed length is not a capacity
**Prefer:**
```rust
const MAX_PREALLOC: usize = 1 << 20;
let mut body = Vec::with_capacity(claimed_len.min(MAX_PREALLOC));
reader.take(MAX_BODY + 1).read_to_end(&mut body)?;
if body.len() as u64 > MAX_BODY { return Err(too_large()); }
```
**Why:** `with_capacity` panics above `isize::MAX` bytes ✅[^vec]; below that, the lab's failed allocation printed "memory allocation of … bytes failed" and aborted, which is the documented default of `handle_alloc_error` ✅[^alloc-err] ✅[^lab]. Under overcommit mode 1, requests that fit the address space do not fail: the kernel granted 1 TiB of address space on an 8 GiB machine ✅[^lab]. Under modes 0 and 2 the kernel checks each request: on an x86-64 machine with 15.5 GiB of RAM and 4 GiB of swap, `try_reserve` succeeded up to 16 GiB and failed from 20 GiB under mode 0, whose check compares one request with RAM plus swap ✅[^util-c], and succeeded up to 8 GiB and failed from 12 GiB under mode 2, where the whole system's commit limit was 11.8 GiB and 3.3 GiB of it was already committed ✅[^overcommit] ✅[^x64]. So on such a kernel `try_reserve` does catch absurd sizes, but a size it grants can still be more than the process may use. A container's memory limit acts on memory in use, not on reservations ✅[^cgroup-v2], so in a 256 MiB container a 1 GiB reservation still succeeded and the process was killed when the pages were touched ✅[^lab]. **Evidence:** `with_capacity(usize::MAX)`: "capacity overflow", exit 101, caught by `catch_unwind`; `with_capacity(2^62)`: "memory allocation of 4611686018427387904 bytes failed", exit 134, `catch_unwind` did not help; `with_capacity(2^40)` (1 TiB on an 8 GiB machine): succeeded; `try_reserve(2^62)`: `Err`, `try_reserve(2^40)`: `Ok`; 256 MiB container: `try_reserve(1 GiB)` `Ok`, filling it killed the process (exit 137); the capped form read 64 MiB + 1 byte and rejected the body ✅[^lab]. The x86-64 re-run under overcommit modes 0 and 2: `with_capacity(2^40)` printed "memory allocation of 1099511627776 bytes failed" and aborted (exit 134), `try_reserve(2^40)` returned `Err(AllocError)`; every other result, the 256 MiB container included, was the same as under mode 1 ✅[^x64].

**Windows:** run natively on Windows 11 x64 (Smart App Control off, 31.79 GiB of RAM, a system-managed page file of 2,176 MB, commit limit 33.92 GiB) on 2026-12-02 ✅[^win]:
- **1 TiB is refused:** `with_capacity(2^40)` printed "memory allocation of 1099511627776 bytes failed" and aborted with exit `0xC0000409`, the code of a fast-fail abort ✅[^fastfail]; `try_reserve(2^40)` returned `Err`.
- **The line moves with the page file:** a system-managed page file grows when the commit charge nears the commit limit, up to 3 × RAM or 4 GB and no more than one-eighth of the volume ✅[^pagefile-intro] ✅[^pagefile-size]. `try_reserve` granted up to 72 GiB and refused 73 GiB with about 18.3 GiB committed, which matches RAM plus one-eighth of the 475.75 GiB volume; holding a granted 32 GiB grew the page file from 2,176 MB to 19,971 MB until the process exited ✅[^win].
- **A per-process limit acts at reservation:** in a Job Object with `ProcessMemoryLimit`, the limit on the memory a process can commit ✅[^job-limit], set to 256 MiB, `try_reserve(1 GiB)` returned `Err`, and filling the buffer through `read_to_end` returned `Err(OutOfMemory)` instead of the process being killed; std's default `read_to_end` reserves with `try_reserve`, and the docs warn that other readers may not ✅[^read-src] ✅[^win]. Without `black_box` around the size, the optimizer removed the unused reservation and the same call printed `Ok` ✅[^win].

**Exceptions:** a trusted, bounded size (for example from your own file header after validation).

### `RB-S3` Bound every read of unknown length
**Why:** `read_to_end` keeps reading until the source ends, and a hostile source never ends ✅[^lab]. Reading `LIMIT + 1` bytes tells "exactly at the limit" from "over it" ✅[^take]. **Evidence:** `io::repeat` (endless): `Err(InvalidData, "body larger than 1048576 bytes")`; a 12-byte source: `Ok(12)` ✅[^lab].

### `RB-S4` Limit nesting
**Why:** each nested level of a recursive parser uses stack; Rust reports stack overflow by aborting the process, not by a panic ✅[^lab]. **Evidence:** 1,000,000 nested `[`: "thread 'main' has overflowed its stack … fatal runtime error: stack overflow, aborting", exit 134; the same parser with `depth > 256` → `Err`; serde_json: 127 levels `Ok`, 128 and 1,000,000 "recursion limit exceeded at line 1 column 128" ✅[^lab]. **Exceptions:** `serde_json`'s `disable_recursion_limit` (only with the `unbounded_depth` feature) removes the limit and leaves stack-overflow protection to the caller, for example through `serde_stacker` ✅[^serde-json].

### `RB-S5` Check path components before joining
**Prefer:**
```rust
fn safe_join(base: &Path, user: &str) -> Option<PathBuf> {
    let rel = Path::new(user);
    rel.components().all(|c| matches!(c, Component::Normal(_) | Component::CurDir))
        .then(|| base.join(rel))
}
```
**Why:** `join` (and `PathBuf::push`) replace the base when the argument is absolute ✅[^path], and `..` is kept as written ✅[^lab]. **Evidence:** base `/srv/uploads`: `"/var/lib/app/secret.key"` → `/var/lib/app/secret.key`; `"../../var/lib/app/secret.key"` → `/srv/uploads/../../var/lib/app/secret.key`; the component check rejected both and `a/../../x` ✅[^lab]. **Exceptions:** symbolic links inside the base can still point outside; this check covers names only (the lab did not test links).

### `RB-S6` No user text in shell scripts
**Why:** `Command::arg` passes one argument to the program literally, with no shell parsing ✅[^command]. A string handed to `sh -c` is parsed by the shell ✅[^lab]. On Windows, arguments to `.bat` and `.cmd` files were escaped wrongly before Rust 1.77.2 (CVE-2024-24576) ✅[^cve]. **Evidence:** input `report.txt; echo second-command-ran`: printed literally with `arg`; ran the second command when formatted into `sh -c`; printed literally as `sh -c 'echo "$1"' sh <input>` ✅[^lab].

### `RB-S7` Secrets do not derive `Debug`
**Prefer:**
```rust
struct Secret<T>(T);
impl<T> fmt::Debug for Secret<T> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result { f.write_str("[REDACTED]") }
}
```
**Why:** derived `Debug` prints every field's name and value ✅[^debug], and `{:?}` reaches logs, panics and error reports. The same wrapper as a type-design tool: `rust/design-patterns/type-driven-design.md`. **Evidence:** `LoginPlain { user: "ana", password: "s3cr3t-value" }` against `Login { user: "ana", password: [REDACTED] }` ✅[^lab]. The `secrecy` crate exists for this goal ✅[^secrecy]. **Exceptions:** none for real credentials.

### `RB-S8` Overflow in release builds wraps
**Why:** `overflow-checks` is on in the `dev` profile and off in `release` ✅[^profiles], so `255u8 + 1` silently becomes 0 in a release build ✅[^lab]; a wrapped size or offset then flows into the next comparison as a small, valid-looking number. **Evidence:** release: `255u8 + 1 = 0`, exit 0; with `overflow-checks = true`: "attempt to add with overflow", exit 101; a 50,000,000-element summing loop took 1.3× to 3.3× as long per round with checks on a loaded machine (six rounds over two runs) ✅[^lab], and 3.9× to 4.9× per round in a quieter re-run, 16.0 to 19.0 ms against 3.7 to 4.1 ms, with the slow first rounds left out ✅[^lab]; another re-run gave 3.6× to 4.7× ✅[^rerun]. These times vary with load; under load the unchecked loop slowed most (5.0 to 15.6 ms against 16.6 to 20.2 ms with checks in the final run), so the loaded ratios understate the cost; no other code was timed ✅[^lab]. The profile defaults and the debug-build panic are explained in `rust/fundamentals/variables-types-and-control-flow.md`; this practice adds the security reason and the cost. **Exceptions:** if the cost matters in one hot crate, leave the checks off for that crate only (`[profile.release.package.<name>]`) and use `checked_add`/`checked_mul` on its input-derived values.

### `RB-S9` Forbid what you do not use
**Why:** `forbid` cannot be lowered by a later `allow` ✅[^levels]; `unsafe_code` flags `unsafe` blocks and related attributes ✅[^unsafe-code]. **Evidence:** an `unsafe` block failed to compile; adding `#[allow(unsafe_code)]` produced `error[E0453]: allow(unsafe_code) incompatible with previous forbid` ✅[^lab]. Setting it once for a workspace: [lints-formatting-and-ci.md](lints-formatting-and-ci.md) `RB-L1`.

### `RB-S10` Hashers and random numbers
**Why:** the default `HashMap` hasher is chosen to resist HashDoS attacks ✅[^hashmap]; `rustc-hash`'s `FxHasher` is fast, and its docs say it was written for a compiler that is "not really worried about DOS attempts" ✅[^rustc-hash]; the Performance Book advises faster hashers only when HashDoS is not a concern ✅[^perf-hash]. `std::random` is nightly-only in 1.100 (`error[E0658]` on stable) ✅[^random] ✅[^lab], so random tokens and keys still come from a crate. **Exceptions:** keys your own program generates (indices, interned IDs).

## Takeaways
- Never size an allocation from input without a cap; read through `take(limit + 1)` ✅[^lab]. [rule-candidate]
- Put a depth limit on every recursive parser of untrusted data ✅[^lab]. [rule-candidate]
- Reject non-`Normal` path components before joining a user-supplied path ✅[^lab]. [rule-candidate]
- Pass user input to `Command` only as separate arguments ✅[^command]. [rule-candidate]
- Wrap credentials in a type whose `Debug` redacts them ✅[^lab]. [rule-candidate]

## Verification status
- Verified: 98 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- Lab: experiments S1 to S10 in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.3, run on 2026-12-01 in `rustlab-bp:1` (Rust 1.100.0, Linux 7.2.12 aarch64, `vm.overcommit_memory = 1`, one run in a container limited to 256 MiB); scripts and raw output there, with the re-runs of 2026-12-02 recorded in its references. [^lab]
- Re-run: on 2026-12-02 in `rustlab-bp:1` (Rust 1.100.0; load average about 0.5 inside the virtual machine during the overflow timing), the lab's `run_sec_final.sh` and `run_sec3.sh` (256 MiB container) again: every exit code and message as in the lab; `s6_overflow.rs` built with `rustc --edition 2024 -O`, with and without `-C overflow-checks=on`, three runs of three rounds: 4.0 to 4.5 ms without checks (8.2 ms in one first round) against 16.0 to 19.6 ms with them, 3.6× to 4.7× per round after the first. [^rerun]
- x86-64 re-run: on 2026-12-02 (UTC+7) in `rustlab-bp:1` rebuilt for linux/amd64 (Rust 1.100.0) under Docker Desktop 29.9.2 on Windows 11 Pro (Intel Core i7-10750H; WSL 2 kernel 6.18.58.1, 12 CPUs, `MemTotal` 16,268,040 kB, `SwapTotal` 4,194,304 kB, `CommitLimit` 12,328,324 kB, `vm.overcommit_memory = 1` by default): the S1 programs and `run_sec3.sh` (256 MiB container) under `vm.overcommit_memory` 1, 0 and 2, each mode set for about two seconds with `sysctl` from WSL and then set back to 1, plus a `try_reserve` probe from 1 to 1,024 GiB; programs, scripts and output in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.3. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^x64]
- Windows 11 x64 native (Smart App Control off): on 2026-12-02 (UTC+7) on the same machine, Rust 1.100.0 for `x86_64-pc-windows-msvc`: the S1 programs, the `try_reserve` probes (1 GiB to 1 TiB, then 72 to 79 GiB one at a time, then 32 GiB held for 4 s) with the commit limit and committed bytes read by `Get-Counter` before and after, and `s1b`'s S2 modes inside a Job Object limited to 256 MiB; programs, script and output in [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) §4.3. Programs and outputs: [`research/rust/windows-lab-2026-12-02/`](../../../research/rust/windows-lab-2026-12-02/README.md). [^win]
- [Vec::with_capacity](https://doc.rust-lang.org/std/vec/struct.Vec.html#method.with_capacity) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-S1`. [^vec]
- [handle_alloc_error](https://doc.rust-lang.org/std/alloc/fn.handle_alloc_error.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-S1`, Lookup notes. [^alloc-err]
- [Read::take](https://doc.rust-lang.org/std/io/trait.Read.html#method.take) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-S3`, Lookup notes. [^take]
- [serde_json 1.0.154 source: src/de.rs](https://docs.rs/crate/serde_json/1.0.154/source/src/de.rs) — serde_json project, 2026. Rank 1. Backs: Catalog `RB-S4`. [^serde-json-src]
- [Deserializer::disable_recursion_limit](https://docs.rs/serde_json/1.0.154/serde_json/struct.Deserializer.html#method.disable_recursion_limit) — serde_json 1.0.154 docs, 2026. Rank 1. Backs: Lookup notes `RB-S4`. [^serde-json]
- [Path::join](https://doc.rust-lang.org/std/path/struct.Path.html#method.join) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-S5`, Lookup notes. [^path]
- [Command](https://doc.rust-lang.org/std/process/struct.Command.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-S6`, Lookup notes, Takeaways. [^command]
- [Security advisory for the standard library (CVE-2024-24576)](https://blog.rust-lang.org/2024/04/09/cve-2024-24576/) — Rust Security Response WG, 2024. Rank 1. Backs: Lookup notes `RB-S6`. [^cve]
- [Debug](https://doc.rust-lang.org/std/fmt/trait.Debug.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-S7`, Lookup notes. [^debug]
- [secrecy](https://docs.rs/secrecy/0.10.3/secrecy/) — secrecy 0.10.3 docs, 2024. Rank 1. Backs: Catalog `RB-S7`, Lookup notes. [^secrecy]
- [Profiles: overflow-checks](https://doc.rust-lang.org/cargo/reference/profiles.html#overflow-checks) — The Cargo Book, living. Rank 1. Backs: Catalog `RB-S8`, Lookup notes. [^profiles]
- [Lint levels](https://doc.rust-lang.org/rustc/lints/levels.html) — The rustc book, living. Rank 1. Backs: Catalog `RB-S9`, Lookup notes. [^levels]
- [Allowed-by-default lints: unsafe_code](https://doc.rust-lang.org/rustc/lints/listing/allowed-by-default.html#unsafe-code) — The rustc book, living. Rank 1. Backs: Lookup notes `RB-S9`. [^unsafe-code]
- [HashMap](https://doc.rust-lang.org/std/collections/struct.HashMap.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Catalog `RB-S10`, Lookup notes. [^hashmap]
- [rustc_hash::FxHasher](https://docs.rs/rustc-hash/2.1.3/rustc_hash/struct.FxHasher.html) — rustc-hash 2.1.3 docs, 2026. Rank 1. Backs: Catalog `RB-S10`, Lookup notes. [^rustc-hash]
- [std::random](https://doc.rust-lang.org/std/random/index.html) — Rust standard library 1.100.1, living. Rank 1. Backs: Lookup notes `RB-S10`. [^random]
- [Overcommit accounting](https://docs.kernel.org/mm/overcommit-accounting.html) — The Linux kernel documentation, living. Rank 1. Backs: Scope, the overcommit modes and mode 2's limit of swap plus 50% of RAM. [^overcommit]
- [Control Group v2: memory.max](https://docs.kernel.org/admin-guide/cgroup-v2.html) — The Linux kernel documentation, living. Rank 1. Backs: Scope, Catalog `RB-S2`, Lookup notes `RB-S1` and `RB-S2`, the container memory limit. [^cgroup-v2]
- [mm/util.c at v6.18: __vm_enough_memory](https://github.com/torvalds/linux/blob/v6.18/mm/util.c) — Linux kernel project, 2025. Rank 1. Backs: Lookup notes `RB-S1` and `RB-S2`, mode 0 refuses a single request larger than RAM plus swap. [^util-c]
- [Introduction to the page file](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/introduction-to-the-page-file) — Microsoft, living. Rank 1. Backs: Scope, Lookup notes `RB-S1` and `RB-S2`, the commit limit is RAM plus all page files, and a system-managed page file grows. [^pagefile-intro]
- [How to determine the appropriate page file size for 64-bit versions of Windows](https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/how-to-determine-the-appropriate-page-file-size-for-64-bit-versions-of-windows) — Microsoft, living. Rank 1. Backs: Lookup notes `RB-S1` and `RB-S2`, the system-managed maximum of 3 × RAM or 4 GB, limited to the volume size ÷ 8. [^pagefile-size]
- [JOBOBJECT_EXTENDED_LIMIT_INFORMATION](https://learn.microsoft.com/en-us/windows/win32/api/winnt/ns-winnt-jobobject_extended_limit_information) — Microsoft, living. Rank 1. Backs: Catalog `RB-S2`, Lookup notes, `ProcessMemoryLimit` limits the memory a process can commit. [^job-limit]
- [__fastfail](https://learn.microsoft.com/en-us/cpp/intrinsics/fastfail) — Microsoft, living. Rank 1. Backs: Lookup notes `RB-S1`, exception code `0xC0000409`. [^fastfail]
- [library/alloc/src/io/read.rs at 1.100.0](https://github.com/rust-lang/rust/blob/1.100.0/library/alloc/src/io/read.rs) — Rust project, 2026. Rank 1. Backs: Lookup notes `RB-S2`, the default `read_to_end` reserves with `try_reserve`, and other readers may not handle out-of-memory gracefully. [^read-src]
- [Hashing](https://nnethercote.github.io/perf-book/hashing.html) — Nicholas Nethercote and others, The Rust Performance Book, living. Rank 3. Backs: Lookup notes `RB-S10`. [^perf-hash]

## Related
- [best-practices-lab-deep-dive.md](best-practices-lab-deep-dive.md) — the experiments, scripts and outputs.
- [io-files-and-processes.md](io-files-and-processes.md) — exit statuses, zombies, atomic file replacement.
- [lints-formatting-and-ci.md](lints-formatting-and-ci.md) — setting `forbid` and other levels for a whole workspace.
- `rust/unsafe/unsafe-rust-and-undefined-behavior.md` — what `unsafe` promises and Miri.
- `security/` — token storage and other application-security topics.
