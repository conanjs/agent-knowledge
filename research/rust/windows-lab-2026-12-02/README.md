# Rust best-practices lab on the Windows x64 laptop (2026-12-02 and 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\rust\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine; the docs below describe the runs but did not say where the files were.

## What ran, and what it backs

| Folder | What ran | When | Backs (tracker) |
|---|---|---|---|
| `image/`, `rustlab/`, `build_bp.log`, `build_rustlab.log` | The Dockerfiles and build logs of `rustlab:1` and `rustlab-bp:1` rebuilt for linux/amd64 | 2026-12-02 | every x86-64 run below |
| `sync/`, `sync-smoke/` | x86-64 quiet pass of the synchronization programs in `rustlab-bp:1` (Docker Desktop, WSL 2 VM) | 2026-12-02 | `synchronization-patterns-deep-dive.md`, `threads-and-locks.md`, `async-tasks-and-coordination.md` `[^x64]` (T-79) |
| `native/sync/`, `native/sync-smoke/` | Windows 11 x64 native quiet pass (Smart App Control off), `run_quiet_pass.ps1`, 00:24 to 00:28 UTC+7 | 2026-12-03 | the same docs, `[^win]` (T-79) |
| `io/` | I12 crash test: `crashvm/` (QEMU guest image and `run_crash.sh`), `out_crash_qemu_*.txt`, the WSL terminate test (`wsl/run_terminate.ps1`) | 2026-12-02 | `best-practices-lab-deep-dive.md` §4.2, `io-files-and-processes.md` `[^x64]` (T-77) |
| `native/io/` | I6, I7, `i13_windows_replace`, `i12_crash_replace init` as Windows programs (`run_native_io.ps1`) | 2026-12-02 | §4.2, `io-files-and-processes.md` `[^win]` (T-77) |
| `sec/` | S1 and S2 under `vm.overcommit_memory` 1, 0 and 2 (`run_overcommit.ps1`, `run_sec3*.sh`) | 2026-12-02 | §4.3, `untrusted-input-and-secrets.md` `[^x64]` (T-76) |
| `native/sec/` | S1 programs, `s1d_alloc_sizes`, `s1e_commit_probe`, `s1w_job` as Windows programs (`run_native_s1.ps1`) | 2026-12-02 | §4.3, `untrusted-input-and-secrets.md` `[^win]` (T-76) |
| `deps/` | D4 (cargo-deny), D5 (`--locked`), D6 (`-Z direct-minimal-versions`), D7 (cargo-semver-checks) in `rustlab-bp:1` | 2026-12-02 | §4.5, `dependencies-and-releases.md` `[^x64]` (T-78, T-102) |
| `native/deps/`, `native/tools/` | D4 to D7 natively through Git Bash with MSVC toolchains; the tool install log | 2026-12-02 and 03 | §4.5, `dependencies-and-releases.md` `[^win]` (T-78, T-102) |

The doc paths are under `knowledge/rust/best-practices/`. `best-practices-lab-deep-dive.md` quotes some commands with the lab paths `D:\Company\labs-windows\rust\native` and `/mnt/d/Company/labs-windows/rust/io/...`; those are the folders copied here.

## Files

- Programs, scripts and lock files (`*.rs`, `Cargo.toml`, `Cargo.lock`, `*.sh`, `*.ps1`, `*.py`, Dockerfiles, `io/crashvm/init`): plain files, 220 of them.
- `out.tar.gz` (72 files, 369 KB unpacked): every output and log (`out_*.txt`, `*.log`, `native/io/data/`, `native/sec/hold.txt`), paths as in the lab folder.

## How to re-run

Each `run_*.sh` runs inside `rustlab-bp:1` (build it from `image/Dockerfile`); each `run_*.ps1` runs natively in PowerShell 7 with rustup's MSVC toolchains (Rust 1.100.0 and 1.99.0; nightly 1.102.0 for D6). The quiet passes (`sync/`, `native/sync/run_quiet_pass.ps1`) need a machine with nothing else running.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `native/deps/tmp/target*` and `root-*` (the D5 builds and installs, 1,485 files, 305 MB), `native/io/bin/` (6 files, 5 MB), `native/sec/bin/` (10 files, 7.8 MB) | Build output | `native/deps/run_d5_native.sh`, `native/io/run_native_io.ps1`, `native/sec/run_native_s1.ps1` build them again |
| `native/tools/bin/` (2 files, 32 MB) | Built tool binaries (cargo-deny, cargo-semver-checks) | `cargo install --locked cargo-deny@0.22.2 cargo-semver-checks@0.52.0 --root native/tools` |
| `io/i12_crash_replace` (5.5 MB) | Linux binary built from `io/i12_crash_replace.rs` | `rustc -O io/i12_crash_replace.rs` in `rustlab-bp:1` |
| `io/wsl/rootfs.tar` (81 MB) | Root file system of the throwaway WSL distribution `rustcrash`, made from `debian:trixie-slim` (`io/wsl/run_terminate.ps1`, line 1) | `docker export` of a `debian:trixie-slim` container, then `wsl --import rustcrash <folder> rootfs.tar` |
