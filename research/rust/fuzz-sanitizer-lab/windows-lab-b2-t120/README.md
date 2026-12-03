# Lab folder `round-1203\b2-t120`: the files not already in `..` (T-120)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\b2-t120\`, the Windows lab folder of tracker item T-120 (fuzzing and sanitizers), after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The parent folder holds the programs, the scripts and the outputs the doc cites; this folder holds the rest of the lab folder, byte for byte.

Backs: `knowledge/rust/best-practices/fuzzing-and-sanitizers.md` (T-120). Runs: 2026-12-03, Windows 11 x64 native (Smart App Control off) and the `rust:1.100.1` container; versions in `../README.md`.

## What is here

`run-linux.sh`: the container runner as it ran in this lab folder (first committed in 2ae7510); `../run-linux.sh` is a later edit of it.

`out.tar.gz` (129 files, 166 KB unpacked, paths as in the lab folder):

| Path | What it is |
|---|---|
| `out/win-10-asan.txt`, `-11-asan-build-std`, `-12-tsan`, `-13-other-sanitizers`, `-30-cargo-fuzz-install`, `-33-fuzz-reproduce-tmin`, `-35-fuzz-pairs`, `-40-miri` | The raw Windows outputs. `../out/` has the same 8 files with `C:\Users\<name>` written as `%USERPROFILE%` and LF line ends; nothing else differs |
| `out/win-artifacts-pairs/` | The crash file the Windows `pairs` run saved (also in `../out/`) |
| `fuzzlab/fuzz/artifacts/` | Every crash and `minimized-from-*` file the Windows fuzz runs wrote (`decode` and `pairs` targets) |
| `fuzzlab/fuzz/corpus/` | The corpora the Windows fuzz runs grew (`decode`, `header`, `pairs`) |
| `_wintarget/corpus-decode/`, `_wintarget/long-crash`, `_wintarget/odd-input` | Inputs kept in the Windows target folder: a corpus copy and the two hand-made inputs of the reproduce steps |

## How to re-run

As `../README.md` says ("How to run"): `run-windows.ps1 <step>` writes `out/win-<step>.txt`, with `CARGO_TARGET_DIR` set to the lab's `_wintarget`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `_wintarget/asan`, `asan-std`, `fuzz`, `miri`, `plain` (715 files, 306 MB); `fuzzlab/target/` (96 files, 9.3 MB) | Build output | Run the steps of `run-windows.ps1` again |
| `sources/` (56 files, 2.3 MB) | Saved copies of third-party pages and source files read for the doc (the rust-fuzz book, the Unstable Book, rustc and cargo-fuzz sources, Microsoft's ASan and NTSTATUS pages, Docker's seccomp page) | Fetch the pages the doc's footnotes cite |
