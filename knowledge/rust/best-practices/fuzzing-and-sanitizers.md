---
schema: knowledge-doc/v1
type: how-to
topic: rust/best-practices
status: verified
applies-to: ["Rust nightly-2026-12-02: rustc 1.102.0-nightly (852931e6d 2026-12-01), LLVM 23.1.6", "cargo-fuzz 0.13.2 with libfuzzer-sys 0.4.13", "Linux x86-64: container rust:1.100.1@sha256:a3bc561ec852be20425a44271bb91b77669b42e6a46e6798b3e1d4d7f4666674 (linux/amd64) under Docker Desktop 29.9.2, WSL 2 kernel 6.18.58.1, Docker's default seccomp profile (runs of 2026-12-03)", "ThreadSanitizer starts in the same container image with Docker Engine 29.9.2's default seccomp profile plus a rule for personality(0x0040000) (runs of 2026-12-03)", "Windows 11 x64 native (Smart App Control off), x86_64-pc-windows-msvc, VS Build Tools 2026 18.12.1 with the MSVC 14.52.37025 AddressSanitizer runtime (runs of 2026-12-03)", "Miri 0.1.0 (852931e6d0 2026-12-01)"]
last-verified: 2026-12-03
last-updated: 2026-12-03
tags: [rust, best-practices, fuzzing, cargo-fuzz, libfuzzer, sanitizers, addresssanitizer, threadsanitizer, asan, tsan, miri, corpus, dictionary, unsafe, data-race, use-after-free, build-std, nightly, windows, msvc, docker, seccomp, aslr, personality]
ranked-sources: true
---

# Fuzzing and sanitizers in Rust: cargo-fuzz, AddressSanitizer and ThreadSanitizer

## Summary
**TL;DR:** `cargo fuzz` feeds a fuzz target generated inputs through libFuzzer, saves the first crashing input as a file and shrinks it. AddressSanitizer (ASan) and ThreadSanitizer (TSan) turn silent memory errors and data races in `unsafe` code into reports that name the file and line. In the lab, a planted index bug crashed after 37,297 inputs with a 2-byte crash file ✅[^lab]. Without a sanitizer, an out-of-bounds read, a use-after-free and a data race all exited 0 ✅[^lab]. ASan and TSan reported each of them, and so did Miri ✅[^lab]. In a Docker container on the Windows Subsystem for Linux (WSL) 2 kernel, TSan started in only 0 to 2 of 10 tries per program under Docker's default seccomp (secure computing mode) profile, and in 10 of 10 once the container's profile also allowed `personality(ADDR_NO_RANDOMIZE)` ✅[^lab-seccomp]. On Windows with the Microsoft Visual C++ (MSVC) toolchain only ASan exists ✅[^win]. `cargo fuzz` runs there with the MSVC ASan DLL on PATH, but it cannot save a panic as a crash file ✅[^win].
**Use this when:** you write a parser or decoder for input you do not control; you own `unsafe` code, a hand-written synchronization type, or a foreign function interface (FFI) wrapper; you want a capped fuzz smoke run in continuous integration (CI); or you need to know which of these tools work on Windows.
**Not this doc:** what `unsafe` promises and how to read a Miri report → `rust/unsafe/unsafe-rust-and-undefined-behavior.md`; hardening code against hostile input (size caps, depth limits) → [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md); unit tests and doctests → [tests-and-documentation.md](tests-and-documentation.md); Go's built-in fuzzing → `go/tooling/testing-benchmarks-and-fuzzing.md`; the lab's files → `research/rust/fuzz-sanitizer-lab/` at the root of this repo.

## Goal & prerequisites

**End state.**
- A `fuzz/` crate with one fuzz target per entry point, run with a time or run cap.
- Every crash saved as a file that replays it, shrunk with `cargo fuzz tmin`, and replayed again after the fix.
- `unsafe` code run once under ASan, threaded `unsafe` code under TSan, and both under Miri.

**Terms.** Undefined behaviour (UB) is a list of things the Rust compiler assumes never happen; a program that does one of them has no defined meaning (see the unsafe doc above).

| Term | Analogy | Example from the lab |
|---|---|---|
| Fuzz target | A crash-test rig with one input slot: it takes any bytes and calls the code under test | `fuzz_target!(\|data: &[u8]\| { let _ = fuzzlab::decode_escapes(data); });` ✅[^lab] |
| libFuzzer, coverage-guided fuzzing | A robot pressing random button sequences that keeps the sequences that opened a new room | the status line `#37297 NEW cov: 43 ft: 95 corp: 31/710b` (a new input covered more code) ✅[^lab] |
| Corpus | The robot's notebook of sequences worth mutating | `fuzz/corpus/decode/` held 89 files before it was shrunk ✅[^lab] |
| Crash file (artifact) | The exact key that broke the lock, kept in an envelope | `fuzz/artifacts/decode/crash-fc9847dcc99e708ce77a85aa95896c79139e7dfe`, 2 bytes `\x` ✅[^lab] |
| Dictionary | A list of likely words given to the robot, so it does not have to spell them letter by letter | `key_checksum="checksum"` in `fuzz/header.dict` ✅[^lab] |
| Sanitizer | A referee compiled into the program who checks every memory access (ASan) or every access to shared memory (TSan) and stops the game on a foul | `==4526==ERROR: AddressSanitizer: heap-buffer-overflow` ✅[^lab] |
| Shadow memory | A seating chart next to the hall: one mark per 8 seats says which may be used | the ASan report's `=>0x6e60541e0000: fa fa 00 00[fa]fa` (`00` usable, `fa` heap redzone) ✅[^lab] |
| `-Zbuild-std` | Rewiring the whole house, the standard library included, with the referee's wiring | `cargo run -Zbuild-std --target x86_64-unknown-linux-gnu` ✅[^lab] |
| Miri | A step-by-step interpreter that checks each operation against Rust's rules instead of running machine code | `error: Undefined Behavior: memory access failed: alloc702 has been freed` ✅[^lab] |

**Prerequisites.**

| Need | Why | Source |
|---|---|---|
| A nightly toolchain | cargo-fuzz uses `-Z` compiler flags, and `-Zsanitizer` is a nightly flag | ✅[^fuzz-setup] ✅[^unstable] |
| The `rust-src` component | `-Zbuild-std` rebuilds the standard library from its source, and every Cargo call must pass the flag | ✅[^build-std] |
| cargo-fuzz | `cargo install cargo-fuzz`; the lab pinned `--version 0.13.2 --locked` | ✅[^fuzz-setup] ✅[^lab] |
| A C++ compiler with C++11 support | libfuzzer-sys builds libFuzzer, which is C++ | ✅[^fuzz-setup] |
| The `miri` component | `rustup +nightly component add miri` | ✅[^miri] |
| `llvm-symbolizer` on PATH (optional) | sanitizer stacks name functions and lines only when the runtime finds it; without it, `ASAN_OPTIONS=allow_addr2line=1` lets the runtime use binutils `addr2line` | ✅[^unstable] ✅[^sanitizer-flags] ✅[^lab] |
| Windows: Visual Studio (VS) Build Tools with "C++ AddressSanitizer", and the folder holding `clang_rt.asan_dynamic-x86_64.dll` on PATH | the instrumented program loads the MSVC ASan runtime DLL (dynamic-link library) at start | ✅[^fuzz-win-setup] ✅[^win] |

**Where each tool works** (2026-12-03, the versions in the front-matter):

| Tool | Linux x86-64 (container) | Windows x86-64 (MSVC host) |
|---|---|---|
| `cargo fuzz run` (ASan by default) | finds, saves and replays panics and ASan reports ✅[^lab] | runs with the ASan DLL on PATH; an ASan report is saved as a crash file, a panic is not (exit `0xc0000409`) ✅[^win] |
| `cargo fuzz tmin` | shrinks panics ✅[^lab] | shrinks ASan-reported crashes; fails on panics ✅[^win] |
| `-Zsanitizer=address` | reports both bugs, with or without `-Zbuild-std` ✅[^lab] | reports both bugs, with or without `-Zbuild-std` ✅[^win] |
| `-Zsanitizer=thread` | reports the race; needs `-Zbuild-std`; under Docker's default seccomp (secure computing mode) profile most starts fail (see Troubleshooting) ✅[^lab]; with that profile plus a rule for `personality(0x0040000)`, 10 of 10 starts ran (step 11) ✅[^lab-seccomp] | `error: thread sanitizer is not supported for this target` ✅[^win] |
| `-Zsanitizer=leak`, `memory` | in the target's supported list (not run here) ✅[^win] | `error: leak sanitizer is not supported for this target`, the same for `memory` ✅[^win] |
| Miri | reports all three bugs ✅[^lab] | reports all three bugs ✅[^win] |

Each target's sanitizer list comes from its target specification: `x86_64-pc-windows-msvc` lists `address` only, `x86_64-unknown-linux-gnu` lists `address, leak, memory, thread, cfi, kcfi, safestack, dataflow, realtime`, and `aarch64-pc-windows-msvc` lists none ✅[^win].

## Steps

The commands are the lab's, run from the crate folder; `+nightly-2026-12-02` pins the toolchain. The lab adds `--target-dir /work/fuzz-target` inside the container, to keep builds off the Windows bind mount.

1. **Install the toolchain and cargo-fuzz.**
   ```sh
   rustup toolchain install nightly-2026-12-02 --profile minimal --component rust-src,miri,llvm-tools
   cargo install cargo-fuzz --version 0.13.2 --locked
   ```
   This installed rustc 1.102.0-nightly (852931e6d 2026-12-01) and cargo-fuzz 0.13.2 in the container ✅[^lab]. On Windows the lab added the components to an existing nightly with `rustup component add rust-src miri --toolchain nightly-2026-12-02-x86_64-pc-windows-msvc` ✅[^win].

2. **Create the fuzz crate.** `cargo +nightly-2026-12-02 fuzz init -t decode`, then `cargo +nightly-2026-12-02 fuzz add header`. They wrote `fuzz/Cargo.toml`, `fuzz/fuzz_targets/decode.rs`, `fuzz/fuzz_targets/header.rs` and a `fuzz/.gitignore` that ignores `target`, `corpus`, `artifacts` and `coverage` ✅[^lab]. Without `-t`, `init` names the first target `fuzz_target_1` ✅[^lab]. The Rust Fuzz Book advises committing the files `init` generates ✅[^fuzz-tutorial].

3. **Write the targets.** libFuzzer calls the body of `fuzz_target!` again and again with generated bytes, until the code panics or crashes ✅[^fuzz-tutorial]:
   ```rust
   #![no_main]
   use libfuzzer_sys::fuzz_target;

   fuzz_target!(|data: &[u8]| {
       // black_box keeps the optimizer from deleting a call whose result is unused.
       std::hint::black_box(fuzzlab::sum_pairs(data));
   });
   ```
   Keep the result alive with `std::hint::black_box` when the function has no other effect. With `let _ = fuzzlab::sum_pairs(data);` the `pairs` target ran 6,252,962 inputs without a crash, its coverage fixed at `cov: 14` ✅[^lab]. With `black_box`, the first input crashed ✅[^lab]. The standard library describes `black_box` as a best-effort hint that asks the compiler to be "maximally pessimistic" ✅[^black-box].
   - **Feature flags.** To fuzz the crate with a feature, forward it in `fuzz/Cargo.toml`, for example `[features] fixed = ["fuzzlab/fixed"]` ✅[^fuzz-guide].
   - **`cfg(fuzzing)`.** Every crate in the build gets `--cfg fuzzing`, so a check that blocks fuzzing (a signature check, for example) can sit behind `#[cfg(not(fuzzing))]` ✅[^fuzz-guide].

4. **Run with a cap.** Arguments after `--` go to libFuzzer ✅[^fuzz-guide]. `-max_total_time` caps the run in seconds, `-runs` caps the number of inputs, and `-seed` fixes the random seed ✅[^libfuzzer]:
   ```sh
   cargo +nightly-2026-12-02 fuzz run decode -- -max_total_time=60 -seed=1
   ```
   The run printed `panicked at /lab/fuzzlab/src/lib.rs:31:26: index out of bounds: the len is 2 but the index is 2` after input `#37297` ✅[^lab]. It wrote `Test unit written to /lab/fuzzlab/fuzz/artifacts/decode/crash-fc9847dcc99e708ce77a85aa95896c79139e7dfe` with `Base64: XHg=` and ended `Error: Fuzz target exited with exit status: 77` ✅[^lab]. 77 is libFuzzer's default exit code when libFuzzer itself, not a sanitizer, reports the bug ✅[^libfuzzer].

   What `cargo fuzz build` passes: a release build (`-C opt-level=3`, `-C debuginfo=line-tables-only`) with `-Cpasses=sancov-module`, the `-sanitizer-coverage-*` LLVM options, `--cfg fuzzing`, `-Zsanitizer=address`, `-Cdebug-assertions` and `-Ccodegen-units=1`, and no `-Zbuild-std` ✅[^lab] ✅[^cargo-fuzz-project]. cargo-fuzz adds `-Zbuild-std` only with `--build-std`, `--careful` or `-s memory`, and never for `cargo fuzz coverage` ✅[^cargo-fuzz-project].

5. **Replay the crash file.** Pass the file instead of a corpus:
   ```sh
   cargo +nightly-2026-12-02 fuzz run decode fuzz/artifacts/decode/crash-fc9847dcc99e708ce77a85aa95896c79139e7dfe
   ```
   It printed `Running 1 inputs 1 time(s) each.`, the same panic and exit status 77 ✅[^lab]. With `RUST_BACKTRACE=1` the Rust backtrace showed `decode_escapes` and `./fuzz/fuzz_targets/decode.rs:6:13` ✅[^lab]. With `ASAN_OPTIONS=allow_addr2line=1` libFuzzer's own stack named `fuzzlab::decode_escapes /lab/fuzzlab/src/lib.rs:?` ✅[^lab].

6. **Shrink the crash.** `cargo +nightly-2026-12-02 fuzz tmin decode <file>` runs libFuzzer's crash minimization, which keeps an input only if it still crashes ✅[^libfuzzer] ✅[^lab]:
   - A 32-byte crashing input shrank in rounds of 32, 22, 11, 10, 9, 5, 4, 3 and 2 bytes, each written as `fuzz/artifacts/decode/minimized-from-<sha1>`, down to `\x` ✅[^lab].
   - On the 2-byte crash file it printed `CRASH_MIN: failed to minimize beyond … (2 bytes), exiting` and exited 0: nothing shorter crashes ✅[^lab].

7. **Fix, then replay every crash file.** After the fix (the `fixed` feature here):
   ```sh
   cargo +nightly-2026-12-02 fuzz run --features fixed decode fuzz/artifacts/decode/*
   ```
   It printed `Running 9 inputs 1 time(s) each.` and `NOTE: fuzzing was not performed, you have only executed the target code on a fixed set of inputs.`, and exited 0 ✅[^lab]. A 30-second fuzz run of the fixed code then ended `DONE` after 1,295,583 inputs without a crash ✅[^lab].

8. **Seed a corpus and add a dictionary.** A corpus of valid and invalid sample inputs makes the fuzzer more efficient on structured input ✅[^libfuzzer]. A dictionary lists keywords, one per line, as `name="value"` with `\xAB` for a hex byte ✅[^libfuzzer]:
   ```text
   key_name="name"
   key_checksum="checksum"
   sep=": "
   newline="\x0a"
   ```
   ```sh
   cargo +nightly-2026-12-02 fuzz run header <corpus-dir> -- -dict=fuzz/header.dict -runs=1000000 -seed=1
   ```
   The `header` bug needs a line that starts with `checksum:`. Each run started from a copy of the one-file seed corpus `name: demo\n` ✅[^lab]:

   | Seed | Without the dictionary (1,000,000 inputs) | With the dictionary |
   |---|---|---|
   | 1 | no crash; no corpus line starts with more than `c` | `Dictionary: 4 entries`; `attempt to subtract with overflow` at `lib.rs:86:25`; `MS: 1 ManualDict- DE: "checksum"-` |
   | 2 | no crash; `c` | the same panic, after `MS: 1 EraseBytes-` |
   | 3 | no crash; `c` | the same panic; `MS: 1 ManualDict- DE: "checksum"-` |

   ✅[^lab]. The crash files were `checksum:` (9 bytes) and `checksum: +` (11 bytes) ✅[^lab].

9. **Shrink the corpus.** `cargo +nightly-2026-12-02 fuzz cmin decode` runs libFuzzer's merge, which keeps only the inputs that add coverage ✅[^libfuzzer] ✅[^lab]. The corpus went from 89 files and 9,526 bytes to 70 files and 9,261 bytes ✅[^lab].

10. **Run `unsafe` code under ASan.** Pass `--target`, so the flags do not reach build scripts and procedural macros ✅[^unstable]:
    ```sh
    export RUSTFLAGS=-Zsanitizer=address RUSTDOCFLAGS=-Zsanitizer=address
    cargo +nightly-2026-12-02 run -Zbuild-std --target x86_64-unknown-linux-gnu --bin heap_oob
    ```
    The Unstable Book gives this command and strongly recommends an instrumented standard library ✅[^unstable]. ASan without `-Zbuild-std` still reported both bugs in the lab ✅[^lab] ✅[^win]. rustc lets ASan code link a standard library built without it: it treats every sanitizer except AddressSanitizer and LeakSanitizer as a "target modifier" that all linked crates must share ✅[^rustc-options].

11. **Run threaded `unsafe` code under TSan.** Use the same command with `-Zsanitizer=thread` and keep `-Zbuild-std` ✅[^unstable]. Without it the build fails with ``error: mixing `-Zsanitizer` will cause an ABI mismatch`` (ABI: application binary interface) ✅[^lab]. For a fuzz target: `cargo +nightly-2026-12-02 fuzz build -s thread --build-std decode` built, and the same command without `--build-std` failed with the same error ✅[^lab].
    - **A fuzz target under TSan.** In the container with the seccomp profile below, `cargo +nightly-2026-12-02 fuzz run -s thread --build-std decode -- -max_total_time=60 -seed=1` (plus an empty corpus folder and `-artifact_prefix`) found the planted panic (`index out of bounds: the len is 3 but the index is 3` at `lib.rs:31:26`), saved the 3-byte input `$\x` as a crash file and ended `Error: Fuzz target exited with exit status: 77` ✅[^lab-seccomp].
    - **Inside Docker, allow `personality(ADDR_NO_RANDOMIZE)` for that one container.** On a kernel with high address space layout randomization (ASLR) entropy (`vm.mmap_rnd_bits=32` under WSL 2 here), most TSan starts end with `FATAL: ThreadSanitizer: encountered an incompatible memory layout but was unable to disable ASLR` (see Troubleshooting) ✅[^lab]. The lab gave one container Docker Engine 29.9.2's default seccomp profile plus this rule, placed after the default's own `personality` rules ✅[^lab-seccomp]:
      ```json
      { "names": ["personality"], "action": "SCMP_ACT_ALLOW",
        "args": [{ "index": 0, "value": 262144, "op": "SCMP_CMP_EQ" }] }
      ```
      ```sh
      docker run --security-opt seccomp=default-plus-addr-no-randomize.json …
      ```
      Docker applies its default profile unless `--security-opt` overrides it, and that profile is an allowlist, like a guest list at the kernel's door: its `defaultAction` is `SCMP_ACT_ERRNO`, so a call that no rule allows fails ✅[^docker-seccomp]. Engine 29.9.2's default allows `personality` only with the argument 0x0, 0x8, 0x20000, 0x20008 or 0xffffffff ✅[^docker-default-json]; 0xffffffff reads the persona (the process's execution domain, whose flag bits include `ADDR_NO_RANDOMIZE`) without changing it ✅[^personality-2]. When the memory layout does not fit, TSan calls `personality(old_personality | ADDR_NO_RANDOMIZE)` and re-executes itself ✅[^tsan-linux-rust]. `ADDR_NO_RANDOMIZE` is 0x0040000 ✅[^personality-h], and the container's persona was 0 (`/proc/self/personality`, a hexadecimal value, printed `00000000`) ✅[^proc-personality] ✅[^lab-seccomp], so TSan passes 0x0040000, which is 262144 ✅[^tsan-linux-rust] ✅[^personality-h]. The rule matches only that value: `setarch x86_64 -R`, which turns on `ADDR_NO_RANDOMIZE` ✅[^setarch], printed the persona `00040000`, while `setarch x86_64 -L` (`ADDR_COMPAT_LAYOUT`, 0x0200000) and `setarch x86_64 -R -L` still failed with `Operation not permitted` ✅[^setarch] ✅[^personality-h] ✅[^lab-seccomp]. `--security-opt seccomp=unconfined` would instead drop the whole default profile ✅[^docker-seccomp]. Starts in the lab, all in the same image; the control run and the lab-profile run started the very same binaries:

      | Container's seccomp profile | `data_race` | `data_race ok` | TSan fuzz binary `decode` (`-runs=10000`) |
      |---|---|---|---|
      | Docker's default, first run | 1 of 10 started | 0 of 10 | not run |
      | Docker's default, control run | 1 of 10 | 1 of 10 | 1 of 10 |
      | Docker's default plus `personality(0x0040000)` | 10 of 10, each exit 66 with `ThreadSanitizer: reported 2 warnings` | 10 of 10, each exit 0 with `atomic counter = 20000` | 10 of 10, each `Done 10000 runs`, exit 0 |

      ✅[^lab] ✅[^lab-seccomp]. With `TSAN_OPTIONS=verbosity=1`, 9 of 10 racy starts and 8 of 10 control starts under the lab profile printed `WARNING: ThreadSanitizer: memory layout is incompatible, possibly due to high-entropy ASLR.` and then ran; under the default profile the same warning was followed by the FATAL line ✅[^lab-seccomp]. So TSan re-executed itself on 17 of those 20 starts, and only 3 found a fitting layout on the first try ✅[^lab-seccomp].

12. **Run the same code under Miri.** `cargo +nightly-2026-12-02 miri run --bin heap_oob` (and `cargo miri test` for tests) ✅[^miri]. Miri reported the out-of-bounds read, the use-after-free and the data race, on Linux and on Windows ✅[^lab] ✅[^win].

13. **On Windows, put the ASan DLL on PATH first** (PowerShell):
    ```powershell
    $dll = Get-ChildItem "${env:ProgramFiles(x86)}\Microsoft Visual Studio\*\BuildTools\VC\Tools\MSVC\*\bin\Hostx64\x64\clang_rt.asan_dynamic-x86_64.dll" | Select-Object -First 1
    $env:Path = "$($dll.DirectoryName);$env:Path"
    ```
    MSVC 14.52.37025 ships the DLL in both `bin\Hostx64\x64` and `bin\Hostx86\x64`; the lab used the first ✅[^win]. With it, `-Zsanitizer=address` and `cargo fuzz run` worked natively ✅[^win].

14. **Add a capped smoke run to CI.** The Fuzz Book's GitHub workflow builds each target, runs it with `-max_total_time`, and uploads `fuzz/artifacts` when the job fails ✅[^fuzz-ci]. Its example pins cargo-fuzz 0.12.0 ✅[^fuzz-ci]; this lab used 0.13.2 ✅[^lab].

## Verify

| Check | Command | Expected result |
|---|---|---|
| Targets exist | `cargo +nightly-2026-12-02 fuzz list` | one name per line: `decode`, `header` ✅[^lab] |
| Crash replays | step 5's command | the panic at `lib.rs:31:26`, `exit status: 77` ✅[^lab] |
| Fix holds | step 7's command | `NOTE: fuzzing was not performed`, exit 0 ✅[^lab] |
| ASan catches the bug | step 10's command | exit 1 and `SUMMARY: AddressSanitizer: heap-buffer-overflow` ✅[^lab] |
| TSan catches the race | step 11's command for `data_race` | exit 66 and `ThreadSanitizer: reported 2 warnings` ✅[^lab] |
| TSan starts inside Docker | `data_race ok`, 10 times, in the container with the profile of step 11 | 10 × `atomic counter = 20000`, exit 0; under Docker's default profile only 1 of 10 started ✅[^lab-seccomp] |
| Control runs pass | the same commands with the `ok` argument | `v[3] = 40`, `value = 42`, `atomic counter = 20000`, exit 0 ✅[^lab] |

The bugs are invisible without a sanitizer: the same programs built normally printed `v[4] = 30` (debug) and `v[4] = 32` (release), `value after free = 24068347265`, and `racy counter = 18557 (expected 20000)`, all with exit 0 ✅[^lab]. On Windows: `v[4] = 4653131` and `racy counter = 13190 (expected 20000)`, exit 0 ✅[^win].

**What each report prints** (Linux unless marked):

| Tool and bug | First line | Lines that locate the bug | Exit |
|---|---|---|---|
| libFuzzer, Rust panic | `thread '<unnamed>' (2046) panicked at /lab/fuzzlab/src/lib.rs:31:26:` then `==2046== ERROR: libFuzzer: deadly signal` | the input as bytes (`0x5c,0x78,`), the crash file path, `Base64: XHg=`, and cargo-fuzz's "Reproduce with" and "Minimize test case with" commands | 77 ✅[^lab] |
| ASan, out-of-bounds read | `==4526==ERROR: AddressSanitizer: heap-buffer-overflow on address 0x6e60541e0020 …` | `READ of size 4 … thread T0`; `located 0 bytes after 16-byte region`; `allocated by thread T0 here:`; shadow bytes `fa fa 00 00[fa]` and their legend | 1 ✅[^lab] |
| ASan, use-after-free | `ERROR: AddressSanitizer: heap-use-after-free` | `READ of size 8`; `located 0 bytes inside of 8-byte region`; `freed by thread T0 here:` and `previously allocated by thread T0 here:`; shadow `[fd]` (freed heap region) | 1 ✅[^lab] |
| ASan in a fuzz target (`pairs`) | `ERROR: AddressSanitizer: heap-buffer-overflow` | `READ of size 2`; `located 0 bytes after 1-byte region`; `SUMMARY: AddressSanitizer: heap-buffer-overflow /lab/fuzzlab/src/lib.rs:109 in sum_pairs`; crash file `crash-adc83b19e793491b1c6ea0fd8b46cd9f32e592fc` (one byte, `\n`) | 1 ✅[^lab] |
| TSan, data race | `WARNING: ThreadSanitizer: data race (pid=5680)` | `Read of size 8 … by thread T2` and `Previous write of size 8 … by thread T1`, each at `data_race.rs:36`; `Location is stack of main thread.`; where each thread was created; `SUMMARY: ThreadSanitizer: data race /lab/sanlab/src/bin/data_race.rs:36 in data_race::main::{closure#1}::{closure#0}` | 66 ✅[^lab] |
| Miri | `error: Undefined Behavior:` followed by `memory access failed: attempting to access 4 bytes, but got alloc695+0x10 which is at or beyond the end of the allocation of size 16 bytes` | `--> src/bin/heap_oob.rs:10:22`, and `alloc695 was allocated here:`; for the race, ``Data race detected between (1) non-atomic write on thread `unnamed-1` and (2) non-atomic read on thread `unnamed-2` `` at `data_race.rs:36:30` | 1 ✅[^lab] |
| ASan, Windows | `ERROR: AddressSanitizer: heap-buffer-overflow` | `#0 … in heap_oob::main …\sanlab\src\bin\heap_oob.rs:10` without any option; `allocated by thread T0 here:` with `RtlAllocateHeap …asan_malloc_win.cpp`; for the use-after-free, `freed by thread T0 here:` with `RtlFreeHeap` | 1 ✅[^win] |

On Linux the ASan frames were bare addresses such as `(heap_oob+0x22506c) (BuildId: …)` until `ASAN_OPTIONS=allow_addr2line=1`, which gave `#0 … in heap_oob::main /lab/sanlab/src/bin/heap_oob.rs:10` ✅[^lab]. The TSan report named functions and lines with no option ✅[^lab].

## Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| Millions of inputs, no crash, coverage never grows (`#6252962 DONE cov: 14`) | the target dropped the result of a function with no other effect (`let _ = fuzzlab::sum_pairs(data);`), and the planted out-of-bounds read was never reached ✅[^lab] | pass the result to `std::hint::black_box`, a best-effort hint for code where some optimizations are not wanted ✅[^black-box]; the first input then crashed ✅[^lab] |
| A keyword-guarded bug is never found | the fuzzer has to build `checksum` from random bytes; in 1,000,000 inputs per seed the corpus never got past `c` ✅[^lab] | add a dictionary (step 8) ✅[^lab] |
| ``error: mixing `-Zsanitizer` will cause an ABI mismatch in crate `heap_oob` `` with ``note: `-Zsanitizer=thread` in this crate is incompatible with `-Zsanitizer` being unset in dependency `std` `` | TSan is a target modifier, and the prebuilt standard library has no TSan ✅[^rustc-options] ✅[^lab] | add `-Zbuild-std`, or `--build-std` for `cargo fuzz` ✅[^lab]. The error's own help offers `-Cunsafe-allow-abi-mismatch=sanitizer` ✅[^lab]; TSan without all code instrumented can report false positives ✅[^unstable] |
| `cargo fuzz build -s thread` fails as above, although `--build-std`'s help says it "defaults to true" | in cargo-fuzz 0.13.2 the flag's value defaults to `false` ✅[^cargo-fuzz-options], and the build log shows no `-Zbuild-std` ✅[^lab] | pass `--build-std` ✅[^lab] |
| `FATAL: ThreadSanitizer: encountered an incompatible memory layout but was unable to disable ASLR (perhaps sandboxing is enabled?).`, exit 66, inside Docker | with `vm.mmap_rnd_bits=32` the memory layout may not fit TSan, so the runtime calls `personality(ADDR_NO_RANDOMIZE)` to turn off address space layout randomization (ASLR) and re-executes itself ✅[^tsan-linux] ✅[^lab]; Docker's default seccomp profile blocks `personality` ✅[^docker-seccomp]: it allows the call only with 0x0, 0x8, 0x20000, 0x20008 or 0xffffffff, not with 0x0040000 ✅[^docker-default-json], and `setarch x86_64 -R true` failed with `Operation not permitted` ✅[^lab]. 9 of 10 starts of the racy binary and 10 of 10 of the control failed this way ✅[^lab]; in a second run, 9 of 10 of each, and 9 of 10 starts of a TSan fuzz binary ✅[^lab-seccomp] | give that one container Docker's default profile plus a rule that allows `personality(0x0040000)` (step 11): then 10 of 10 starts of each binary and of the fuzz binary ran ✅[^lab-seccomp]. Without it, rerun until a start succeeds: the lab's control started on attempt 4 and the racy binary on attempt 14 ✅[^lab]. The runtime's own advice is to rerun "with lower ASLR entropy, ASLR disabled, and/or sandboxing disabled" ✅[^lab]; the TSan source prefers lower ASLR entropy ✅[^tsan-linux]. Lowering `vm.mmap_rnd_bits` or turning ASLR off changes a kernel setting for the whole machine, and `seccomp=unconfined` drops every seccomp rule of the container ✅[^docker-seccomp]; the lab tested none of these |
| Sanitizer frames show only `(decode+0x125c01) (BuildId: …)` | no `llvm-symbolizer` on PATH: the image has none, and the nightly's `llvm-tools` component did not ship it ✅[^lab] | put `llvm-symbolizer` on PATH ✅[^unstable], or set `ASAN_OPTIONS=allow_addr2line=1` ✅[^sanitizer-flags] ✅[^lab] |
| Windows: the program exits at once with code `-1073741515`, no message; `cargo fuzz` says `(exit code: 0xc0000135, STATUS_DLL_NOT_FOUND)` | the ASan runtime DLL is not on PATH ✅[^win] ✅[^ntstatus] | step 13 ✅[^fuzz-win-setup] ✅[^win] |
| Windows: `cargo fuzz run` prints the panic, then `(exit code: 0xc0000409, STATUS_STACK_BUFFER_OVERRUN)`, and no crash file appears | libfuzzer-sys's panic hook calls `std::process::abort()` ✅[^libfuzzer-sys]; on Windows x86-64 that is a fast-fail `int 0x29` ✅[^std-windows], which raises `0xC0000409` without running any exception handler ✅[^fastfail], so libFuzzer never writes the artifact ✅[^win] | find and shrink panics on Linux; replaying a crash file on Windows works (it shows the panic) ✅[^win]. An ASan-reported crash is saved on Windows ✅[^win] |
| Windows: `cargo fuzz tmin` on a panic prints `No such directory: …\minimized-from-5b6b9557…; exiting` and `Error: Test case minimization failed.` | the minimized file is never written, by the same abort path ✅[^win] ✅[^fastfail] | shrink panics on Linux. On Windows, `tmin` of the ASan crash in `pairs` worked: 35 bytes down to 3 ✅[^win] |
| Windows: `error: thread sanitizer is not supported for this target` (also `leak`, `memory`), exit 101 | `x86_64-pc-windows-msvc` lists only `address` ✅[^win] | run TSan on Linux; Miri catches the race on Windows ✅[^win] |
| The Unstable Book's AddressSanitizer target list has no Windows target | the chapter lists seven targets, none for Windows ✅[^unstable]; the compiler's target specification lists `address` for `x86_64-pc-windows-msvc`, and the lab ran it ✅[^win] | check `rustc +nightly -Zunstable-options --print target-spec-json --target <triple>` ✅[^win] |
| `cargo fuzz cmin` prints `MERGE-INNER: '…/fc9847dcc99e708ce77a85aa95896c79139e7dfe' caused a failure at the previous merge step` | a corpus file still crashes the target ✅[^lab] | the merge retried and finished (`MERGE-OUTER: successful in 2 attempt(s)`) ✅[^lab]; fix the bug, then run `cmin` again |
| `cargo fuzz init --help` offers `--fuzz-engine libafl`, but the Fuzz Book says libFuzzer is the only fuzzer cargo-fuzz supports | cargo-fuzz 0.13.2 lists `libfuzzer` and `libafl`, default `libfuzzer` ✅[^lab]; the book's page says otherwise ✅[^fuzz-cargo-fuzz] | this lab used only the default |
| Docs disagree on Windows | ⚖️ open conflict: the cargo-fuzz README (0.13.2) says libFuzzer works "only on Unix-like operating systems (not Windows)" ✅[^cargo-fuzz-readme]; the Rust Fuzz Book says cargo-fuzz works on Windows "thanks to the MSVC AddressSanitizer" ✅[^fuzz-setup] ✅[^fuzz-win] | the lab's result on Windows: ASan-reported crashes are found, saved and shrunk; panics are found but not saved or shrunk ✅[^win] |

## Takeaways
- Cap every fuzz run with `-max_total_time` or `-runs`, locally and in CI ✅[^fuzz-ci]. [rule-candidate]
- Keep each crash file, and replay all of them with `cargo fuzz run <target> <files>` after the fix ✅[^lab]. [rule-candidate]
- Pass a fuzz target's result to `black_box` when the function has no other effect ✅[^lab]. [rule-candidate]
- Give the fuzzer a dictionary when the input has keywords ✅[^lab].
- Run `unsafe` code under ASan and Miri, and threaded `unsafe` code under TSan on Linux, with `-Zbuild-std` ✅[^lab] ✅[^unstable]. [rule-candidate]
- On Windows, fuzz for ASan-reported bugs, and find and shrink panics on Linux ✅[^win].
- When TSan in a Docker container stops with the incompatible-memory-layout FATAL (here on a kernel with `vm.mmap_rnd_bits=32`), add one rule for `personality(0x0040000)` to Docker's default seccomp profile for that container, rather than `seccomp=unconfined` ✅[^lab-seccomp] ✅[^docker-seccomp].

## Verification status
- Verified: 196 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- Lab: `research/rust/fuzz-sanitizer-lab/` (at the root of this repo), Linux runs of 2026-12-03 (UTC+7) in `rust:1.100.1`, digest `sha256:a3bc561ec852be20425a44271bb91b77669b42e6a46e6798b3e1d4d7f4666674` (linux/amd64, Debian 13), under Docker Desktop 29.9.2 on Windows 11 Pro (Intel Core i7-10750H; Windows Subsystem for Linux (WSL) 2 kernel 6.18.58.1, 12 CPUs, `vm.mmap_rnd_bits=32`), Docker's default seccomp profile, a shared machine: nightly-2026-12-02 (rustc 1.102.0-nightly 852931e6d, LLVM 23.1.6), cargo-fuzz 0.13.2, libfuzzer-sys 0.4.13, Miri 0.1.0. The `fuzzlab` parser with three planted bugs and three fuzz targets, the `sanlab` programs (out-of-bounds read, use-after-free, data race, each with a control run), `run-linux.sh` and every output in `out/linux-*`. [^lab]
- Lab: the same folder, Windows 11 x64 native (Smart App Control off) runs of 2026-12-03 on the same machine: nightly-2026-12-02 for `x86_64-pc-windows-msvc`, stable 1.100.1, cargo-fuzz 0.13.2, the MSVC 14.52.37025 ASan runtime from VS Build Tools 2026 18.12.1; `run-windows.ps1` and every output in `out/win-*`. [^win]
- Lab: the same folder, ThreadSanitizer starts of 2026-12-03 on the same machine (tracker item T-179): image `rust:1.100.1` with the same digest, Docker Engine 29.9.2 (git commit 0367cbe, daemon `profile=builtin`), WSL 2 kernel 6.18.58.1 with `vm.mmap_rnd_bits=32`, nightly-2026-12-02 and cargo-fuzz 0.13.2. Container `r1203-b3-t179-seccomp` ran with `--security-opt seccomp=seccomp/default-plus-addr-no-randomize.json` (Docker's default profile plus one `personality(0x0040000)` rule; not privileged, no capability added), and container `r1203-b3-t179-default` with Docker's default profile ran the same binaries as the control. `seccomp/default-plus-addr-no-randomize.json`, the diff against the default in the folder's README, `run-linux.sh` steps 46 to 48, and `out/linux-46a-containers.txt`, `out/linux-46-tsan-seccomp.txt`, `out/linux-47-fuzz-thread-seccomp.txt`, `out/linux-48-tsan-default.txt`. [^lab-seccomp]
- [Setup](https://rust-fuzz.github.io/book/cargo-fuzz/setup.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Goal & prerequisites (nightly, C++ compiler, `cargo install cargo-fuzz`, Windows), Troubleshooting. [^fuzz-setup]
- [Tutorial](https://rust-fuzz.github.io/book/cargo-fuzz/tutorial.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Steps 2 and 3. [^fuzz-tutorial]
- [Guide](https://rust-fuzz.github.io/book/cargo-fuzz/guide.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Steps 3 and 4 (feature forwarding, `cfg(fuzzing)`, libFuzzer options after `--`). [^fuzz-guide]
- [Fuzzing with cargo-fuzz](https://rust-fuzz.github.io/book/cargo-fuzz.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Troubleshooting (libFuzzer the only fuzzer). [^fuzz-cargo-fuzz]
- [Fuzzing on Windows](https://rust-fuzz.github.io/book/cargo-fuzz/windows.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Troubleshooting (Windows conflict). [^fuzz-win]
- [Windows Setup](https://rust-fuzz.github.io/book/cargo-fuzz/windows/setup.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Goal & prerequisites (C++ AddressSanitizer component, the DLL on PATH), Troubleshooting. [^fuzz-win-setup]
- [Fuzzing in CI](https://rust-fuzz.github.io/book/cargo-fuzz/ci.html) — Rust Fuzz Book, rust-fuzz project, living. Rank 1. Backs: Step 14, Takeaways. [^fuzz-ci]
- [cargo-fuzz 0.13.2 README](https://github.com/rust-fuzz/cargo-fuzz/blob/0.13.2/README.md) — rust-fuzz project, 2026. Rank 1. Backs: Troubleshooting (Windows conflict). [^cargo-fuzz-readme]
- [cargo-fuzz 0.13.2 source: src/project.rs](https://github.com/rust-fuzz/cargo-fuzz/blob/0.13.2/src/project.rs) — rust-fuzz project, 2026. Rank 1. Backs: Step 4 (the flags cargo-fuzz passes, when it adds `-Zbuild-std`). [^cargo-fuzz-project]
- [cargo-fuzz 0.13.2 source: src/options.rs](https://github.com/rust-fuzz/cargo-fuzz/blob/0.13.2/src/options.rs) — rust-fuzz project, 2026. Rank 1. Backs: Troubleshooting (`--build-std` defaults to `false`). [^cargo-fuzz-options]
- [libfuzzer-sys 0.4.13 source: src/lib.rs](https://github.com/rust-fuzz/libfuzzer/blob/0.4.13/src/lib.rs) — rust-fuzz project, 2026. Rank 1. Backs: Troubleshooting (the panic hook aborts). [^libfuzzer-sys]
- [libFuzzer – a library for coverage-guided fuzz testing](https://llvm.org/docs/LibFuzzer.html) — LLVM project, living. Rank 1. Backs: Steps 4, 6, 8 and 9 (options, exit code 77, corpus, dictionaries, merge). [^libfuzzer]
- [sanitizer](https://doc.rust-lang.org/nightly/unstable-book/compiler-flags/sanitizer.html) — The Rust Unstable Book, nightly, living. Rank 1. Backs: Goal & prerequisites, Steps 10 and 11, Troubleshooting (`--target`, `-Zbuild-std`, `llvm-symbolizer`, target lists, TSan false positives). [^unstable]
- [Unstable features: build-std](https://doc.rust-lang.org/nightly/cargo/reference/unstable.html#build-std) — The Cargo Book, nightly, living. Rank 1. Backs: Goal & prerequisites (`rust-src`, the flag on every call). [^build-std]
- [compiler/rustc_session/src/options.rs at 852931e6d](https://github.com/rust-lang/rust/blob/852931e6d0b2fc1b2f3f353f1f004b77cc02409f/compiler/rustc_session/src/options.rs) — Rust project, 2026. Rank 1. Backs: Step 10, Troubleshooting (sanitizers that are target modifiers). [^rustc-options]
- [library/std/src/sys/pal/windows/mod.rs at 852931e6d](https://github.com/rust-lang/rust/blob/852931e6d0b2fc1b2f3f353f1f004b77cc02409f/library/std/src/sys/pal/windows/mod.rs) — Rust project, 2026. Rank 1. Backs: Troubleshooting (`abort_internal` uses `int 0x29`). [^std-windows]
- [std::hint::black_box](https://doc.rust-lang.org/std/hint/fn.black_box.html) — Rust standard library, living. Rank 1. Backs: Step 3, Troubleshooting. [^black-box]
- [Miri README](https://github.com/rust-lang/miri) — Rust project, living. Rank 1. Backs: Goal & prerequisites, Step 12. [^miri]
- [compiler-rt/lib/tsan/rtl/tsan_platform_linux.cpp at 0c5cea7db](https://github.com/llvm/llvm-project/blob/0c5cea7db9895b60d1098b92e9366a3c74fe968d/compiler-rt/lib/tsan/rtl/tsan_platform_linux.cpp) — LLVM project, 2026. Rank 1. Backs: Troubleshooting (TSan disables ASLR with `personality` and re-executes). [^tsan-linux]
- [compiler-rt/lib/tsan/rtl/tsan_platform_linux.cpp at 08ec928a5 (rust-lang/llvm-project)](https://github.com/rust-lang/llvm-project/blob/08ec928a5bd1866f4008c8ad216166ca685fd380/compiler-rt/lib/tsan/rtl/tsan_platform_linux.cpp) — Rust project's LLVM fork, the `src/llvm-project` submodule of rustc 852931e6d, 2026. Rank 1. Backs: Step 11 (`ReExecIfNeeded` reads the persona with `personality(0xffffffff)`, and only when the layout is incompatible calls `personality(old_personality | ADDR_NO_RANDOMIZE)` and `ReExec()`). [^tsan-linux-rust]
- [compiler-rt/lib/sanitizer_common/sanitizer_flags.inc](https://github.com/llvm/llvm-project/blob/main/compiler-rt/lib/sanitizer_common/sanitizer_flags.inc) — LLVM project, living. Rank 1. Backs: Goal & prerequisites, Troubleshooting (`allow_addr2line`). [^sanitizer-flags]
- [__fastfail](https://learn.microsoft.com/en-us/cpp/intrinsics/fastfail) — Microsoft, living. Rank 1. Backs: Troubleshooting (`0xC0000409`, no exception handlers). [^fastfail]
- [[MS-ERREF]: NTSTATUS Values](https://learn.microsoft.com/en-us/openspecs/windows_protocols/ms-erref/596a1078-e883-4972-9bbc-49e60bebca55) — Microsoft, living. Rank 1. Backs: Troubleshooting (`0xC0000135` `STATUS_DLL_NOT_FOUND`). [^ntstatus]
- [Seccomp security profiles for Docker](https://docs.docker.com/engine/security/seccomp/) — Docker, living. Rank 1. Backs: Step 11 (`--security-opt seccomp=<file>`, the default profile applies unless overridden, `defaultAction` `SCMP_ACT_ERRNO`, `unconfined`), Troubleshooting (the default profile blocks `personality`). [^docker-seccomp]
- [vendor/github.com/moby/profiles/seccomp/default.json at docker-v29.9.2](https://github.com/moby/moby/blob/docker-v29.9.2/vendor/github.com/moby/profiles/seccomp/default.json) — Docker (moby project), the default seccomp profile of Docker Engine 29.9.2 (moby/profiles seccomp v0.2.4), 2026. Rank 1. Backs: Step 11, Troubleshooting (the `personality` arguments the default allows). [^docker-default-json]
- [include/uapi/linux/personality.h at v6.18](https://github.com/torvalds/linux/blob/v6.18/include/uapi/linux/personality.h) — Linux kernel, 2025. Rank 1. Backs: Step 11 (`ADDR_NO_RANDOMIZE` = 0x0040000, `ADDR_COMPAT_LAYOUT` = 0x0200000). [^personality-h]
- [personality(2) — Linux manual page](https://man7.org/linux/man-pages/man2/personality.2.html) — Linux man-pages project, living. Rank 1. Backs: Step 11 (0xffffffff reads the persona without changing it). [^personality-2]
- [proc_pid_personality(5) — Linux manual page](https://man7.org/linux/man-pages/man5/proc_pid_personality.5.html) — Linux man-pages project, living. Rank 1. Backs: Step 11 (`/proc/pid/personality` shows the persona in hexadecimal). [^proc-personality]
- [setarch(8) — Linux manual page](https://man7.org/linux/man-pages/man8/setarch.8.html) — util-linux, via the Linux man-pages project, living. Rank 1. Backs: Step 11 (`-R` turns on `ADDR_NO_RANDOMIZE`, `-L` turns on `ADDR_COMPAT_LAYOUT`). [^setarch]

## Related
- `rust/unsafe/unsafe-rust-and-undefined-behavior.md` — what `unsafe` promises, the kinds of UB, and reading Miri reports.
- [untrusted-input-and-secrets.md](untrusted-input-and-secrets.md) — the input-hardening practices a fuzzer tests.
- [tests-and-documentation.md](tests-and-documentation.md) — unit tests, doctests and coverage.
- `rust/concurrency/building-a-spinlock-channel-and-arc.md` — hand-written synchronization, where TSan and Miri earn their keep.
- `rust/unsafe/ffi-and-c-interop.md` — FFI code, another place for ASan.
- `go/tooling/testing-benchmarks-and-fuzzing.md` — Go's built-in fuzzing, for comparison.
