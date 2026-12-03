# Rust fuzzing and sanitizer lab (tracker item T-120)

The programs, scripts and outputs behind `knowledge/rust/best-practices/fuzzing-and-sanitizers.md`. Correctness runs only: every fuzz run is capped (`-max_total_time` or `-runs`), and no timing in these files is a measurement, because other agents shared the machine.

## Versions

| Item | Linux runs | Windows runs |
|---|---|---|
| Where | Container `rust:1.100.1`, linux/amd64, digest `sha256:a3bc561ec852be20425a44271bb91b77669b42e6a46e6798b3e1d4d7f4666674` (Debian 13 trixie), Docker Desktop 29.9.2, WSL 2 kernel 6.18.58.1-microsoft-standard-WSL2, 12 CPUs, Docker's default seccomp profile, no added capabilities | Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel Core i7-10750H |
| Nightly | `nightly-2026-12-02`: rustc 1.102.0-nightly (852931e6d 2026-12-01), LLVM 23.1.6; components rust-src, miri, llvm-tools | the same nightly for `x86_64-pc-windows-msvc`; components rust-src, miri |
| Stable (image default) | rustc 1.100.1 (20ddd0171 2026-11-25), LLVM 23.1.5 | rustc 1.100.1 (20ddd0171 2026-11-25), LLVM 23.1.5 |
| cargo-fuzz | 0.13.2 (`cargo install cargo-fuzz --version 0.13.2 --locked`), libfuzzer-sys 0.4.13 | the same |
| Miri | miri 0.1.0 (852931e6d0 2026-12-01) | the same |
| Sanitizer runtime | LLVM compiler-rt shipped with the nightly; no `llvm-symbolizer` on PATH, binutils `addr2line` at `/usr/bin/addr2line` | MSVC 14.52.37025 `clang_rt.asan_dynamic-x86_64.dll` from VS Build Tools 2026 18.12.1 |

`out/linux-00-versions.txt` and `out/win-00-components.txt` hold the `rustc -Vv` output, the image digest and the installed components.

## Layout

- `fuzzlab/` — a tiny `key: value` header parser with three planted bugs; the `fixed` feature turns on the fixes:
  - `decode_escapes` reads `input[i + 2]` and `input[i + 3]` after `\x` without a length check (`src/lib.rs:31` and `:32`): an index panic;
  - `parse_header` computes `value.len() - 2` for a `checksum:` line (`src/lib.rs:86`): an overflow panic with debug assertions on;
  - `sum_pairs` reads two bytes at a time through a raw pointer while `i < len` (`src/lib.rs:109`): an out-of-bounds read on odd lengths that only a sanitizer or Miri reports.
- `fuzzlab/fuzz/` — made by `cargo fuzz init -t decode`, `cargo fuzz add header` and `cargo fuzz add pairs` (each target's body then edited), and `[features] fixed = ["fuzzlab/fixed"]` forwards the feature. `header.dict` is the dictionary, `seeds/header/valid-name` the seed corpus. `target/`, `corpus/`, `artifacts/` and `coverage/` are ignored (`fuzz/.gitignore`).
- `sanlab/` — three programs with undefined behaviour through `unsafe`, each with an `ok` argument for a control run: `heap_oob` (reads one `u32` past a 4-element `Vec`), `use_after_free` (reads a `Box<u64>` after `drop`), `data_race` (two scoped threads increment one `u64` through a pointer wrapper falsely marked `Send`; `ok` uses `AtomicU64`).
- `run-linux.sh`, `run-windows.ps1` — one step per call; each writes `out/linux-<step>.txt` or `out/win-<step>.txt`.
- `out/crash-inputs/` — the crash files the doc cites, renamed `<target>-crash-<sha1>`; `out/win-artifacts-pairs/` — the crash file the Windows run saved.

## How to run

Linux (from the folder that holds this README):

```sh
docker run -d --name lab --platform linux/amd64 -v "$PWD":/lab rust:1.100.1@sha256:a3bc561ec852be20425a44271bb91b77669b42e6a46e6798b3e1d4d7f4666674 sleep infinity
docker exec lab sh -c 'rustup toolchain install nightly-2026-12-02 --profile minimal --component rust-src,miri,llvm-tools && cargo install cargo-fuzz --version 0.13.2 --locked'
docker exec lab sh /lab/run-linux.sh 15-build      # then 20-run-decode, 21-reproduce, 22-tmin, 23-fixed, 24-run-pairs, 25-fuzz-thread,
                                                   # 30-header-dict, 31-cmin, 40-plain, 41-asan, 42-asan-no-build-std, 43-tsan,
                                                   # 44-tsan-no-build-std, 45-tsan-aslr, 50-miri
```

Step `10-init` deletes `fuzzlab/fuzz` and recreates it with `cargo fuzz init`; run it only to see what `init` makes, then restore `fuzz/` from git. Builds go to `/work` inside the container, not to the bind mount.

Windows (PowerShell 7, from the same folder; needs VS Build Tools with the "C++ AddressSanitizer" component):

```powershell
rustup toolchain install nightly-2026-12-02 --profile minimal --component rust-src,miri
pwsh -NoProfile -File run-windows.ps1 01-supported-sanitizers   # then 02-asan-dll, 10-asan, 11-asan-build-std, 12-tsan,
                                                                # 13-other-sanitizers, 20-plain, 30-cargo-fuzz-install,
                                                                # 31-fuzz-no-asan-path, 32-fuzz-run, 33-fuzz-reproduce-tmin,
                                                                # 35-fuzz-pairs, 40-miri
```

Step `33` reproduces the Linux crash file from `fuzzlab/fuzz/artifacts/decode/`, which git does not keep: copy `out/crash-inputs/decode-crash-fc9847dcc99e708ce77a85aa95896c79139e7dfe` there as `crash-fc9847dcc99e708ce77a85aa95896c79139e7dfe` first.

## Steps and outputs

| Output | What it shows |
|---|---|
| `linux-00-versions.txt`, `linux-00-nightly-install.txt`, `linux-01-cargo-fuzz-install.txt` | image digest, kernel, `rustc -Vv` for stable and nightly, cargo-fuzz and Miri versions, installed components, no `llvm-symbolizer` |
| `linux-02-cargo-fuzz-help.txt` | the help of `cargo fuzz`, `cargo fuzz init` and `cargo fuzz run` (0.13.2) |
| `linux-10-init.txt` | the files `init` and `add` create |
| `linux-15-build.txt` | the unit tests, then `cargo fuzz build -v`: every `rustc` line with the flags cargo-fuzz adds |
| `linux-20-run-decode.txt` | the first crash of `decode` (seed 1, 60 s cap) and the saved artifact |
| `linux-21-reproduce.txt` | replaying the crash file, then with `RUST_BACKTRACE=1` and `ASAN_OPTIONS=allow_addr2line=1` |
| `linux-22-tmin.txt` | `tmin` on the 2-byte crash and on a 32-byte hand-made input (the `printf` turned `\t` into a tab) |
| `linux-23-fixed.txt` | every crash file replayed with `--features fixed`, then 30 s of fuzzing with the fix |
| `linux-24-run-pairs.txt` | the `pairs` target under ASan, then with `--sanitizer none` |
| `linux-24a-run-pairs-result-unused.txt` | the same target before its result was passed to `black_box`: no crash in 6,252,962 inputs |
| `linux-25-fuzz-thread.txt` | `cargo fuzz build -s thread` without and with `--build-std` |
| `linux-30-header-dict.txt`, `linux-30-{nodict,dict}-{1,2,3}.log` | the `header` target, seeds 1 to 3, 1,000,000 runs each, without and with `header.dict` |
| `linux-31-cmin.txt` | `cargo fuzz cmin decode` before and after |
| `linux-40-plain.txt` | the `sanlab` programs without a sanitizer, debug and release |
| `linux-41-asan.txt`, `linux-42-asan-no-build-std.txt` | ASan with and without `-Zbuild-std` |
| `linux-43-tsan.txt`, `linux-44-tsan-no-build-std.txt`, `linux-45-tsan-aslr.txt` | TSan: 10 starts of each binary, the retried runs, the build without `-Zbuild-std` (the two `not found` lines at its end follow from the failed build), the full FATAL message and `setarch -R` |
| `linux-50-miri.txt` | Miri on the three programs and their controls |
| `win-00-components.txt`, `win-01-supported-sanitizers.txt`, `win-02-asan-dll.txt` | Windows versions, each target's `supported-sanitizers`, where the ASan DLL is |
| `win-10-asan.txt`, `win-11-asan-build-std.txt` | ASan without the DLL on PATH, then with it, without and with `-Zbuild-std` |
| `win-12-tsan.txt`, `win-13-other-sanitizers.txt` | thread, leak and memory sanitizers on `x86_64-pc-windows-msvc` |
| `win-20-plain.txt` | the programs without a sanitizer |
| `win-30-cargo-fuzz-install.txt`, `win-31-fuzz-no-asan-path.txt` | cargo-fuzz installed natively; a run without the DLL on PATH |
| `win-32-fuzz-run.txt`, `win-33-fuzz-reproduce-tmin.txt`, `win-35-fuzz-pairs.txt` | the `decode` run, replay and `tmin` of panics, and the `pairs` run and `tmin` of an ASan-reported crash |
| `win-40-miri.txt` | Miri on the three programs |

User-profile paths in the Windows outputs are replaced with `%USERPROFILE%`.

## Notes

- **`black_box` in `pairs.rs`.** With `let _ = fuzzlab::sum_pairs(data);` the run in `linux-24a` never crashed and its coverage stayed at `cov: 14`; passing the result to `std::hint::black_box` made the first input crash (`linux-24`).
- **TSan under Docker.** The kernel has `vm.mmap_rnd_bits=32`. The TSan runtime then tries `personality(ADDR_NO_RANDOMIZE)` and re-executes itself; Docker's default seccomp profile refuses that call, so most starts end with `FATAL: ThreadSanitizer: encountered an incompatible memory layout …` (exit 66). `run-linux.sh` retries a binary up to 20 times until it starts. The lab did not change the seccomp profile or the kernel setting.
- **Timing for a quiet machine.** Time to first crash was not measured. On a quiet machine: `docker exec lab sh -c 'cd /lab/fuzzlab && time cargo +nightly-2026-12-02 fuzz run --target-dir /work/fuzz-target decode -- -seed=1 -max_total_time=60'` (delete `fuzz/corpus/decode` first).
