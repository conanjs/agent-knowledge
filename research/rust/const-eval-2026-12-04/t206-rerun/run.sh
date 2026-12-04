#!/usr/bin/env bash
# T-206 re-run of the const-eval lab: the `for` loop mechanism (deep dive :79) and the wasm32 assertion
# (deep dive :124). Usage (Git Bash on Windows, from any folder): bash run.sh smoke | bash run.sh main
# Same setup as ../run.sh (rustc --edition 2024, host toolchain 1.100.1), plus a private CARGO_HOME and
# CARGO_NET_OFFLINE=true as in ../t200-rerun/run.sh. Nothing is downloaded: the wasm32 `core` is compiled
# here from the rust-src component already installed with the 1.100.0 toolchain.
set -u
cd "$(dirname "$0")"
STAGE=${1:-}
export CARGO_HOME=$PWD/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS RUSTC_BOOTSTRAP
LIB_1000="$(rustc +1.100.0 --print sysroot)/lib/rustlib/src/rust/library"
SRC_1000="$LIB_1000/core/src/lib.rs"
CB_1000="$LIB_1000/compiler-builtins/compiler-builtins/src/lib.rs"
WCORE=build/wasm32-core

# step LOG CMD...: run CMD, log the command line, its output and its exit code to out/LOG.txt.
step() {
  local log="out/$1.txt"; shift
  echo "\$ $*" > "$log"
  "$@" >> "$log" 2>&1
  echo "[exit code: $?]" >> "$log"
}

# core and compiler_builtins for wasm32-unknown-unknown, compiled by the active rustc from 1.100.0's
# library source (a `#![no_std]` crate needs both: run 1 failed with E0463 for compiler_builtins).
# RUSTC_BOOTSTRAP=1 lets the stable compiler accept the unstable features their own source uses.
build_wasm_core() {
  mkdir -p "$WCORE"
  step "$1" env RUSTC_BOOTSTRAP=1 rustc --edition 2024 --crate-type rlib --crate-name core \
    --target wasm32-unknown-unknown -O --cap-lints allow "$SRC_1000" -o "$WCORE/libcore.rlib"
  step "$2" env RUSTC_BOOTSTRAP=1 rustc --edition 2024 --crate-type rlib --crate-name compiler_builtins \
    --target wasm32-unknown-unknown -O --cap-lints allow --cfg 'feature="compiler-builtins"' \
    -L "$WCORE" "$CB_1000" -o "$WCORE/libcompiler_builtins.rlib"
}

case "$STAGE" in
smoke)
  rm -rf build && mkdir -p build out "$CARGO_HOME"
  ls out/*.txt >/dev/null 2>&1 && { echo "out/ holds a run: move it to out/superseded/<name>/ first"; exit 1; }
  { rustc -vV; cargo -V; rustc +1.100.0 -vV; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE";
    echo "1.100.0 library source: $SRC_1000, $CB_1000"; ls -l "$SRC_1000" "$CB_1000"; rustup target list --installed; } > out/00_smoke.txt 2>&1
  grep -q '^release: 1.100.1$' out/00_smoke.txt \
    || { echo "SMOKE FAILED: rustc is not 1.100.1" | tee -a out/00_smoke.txt; exit 1; }
  [ -f "$SRC_1000" ] || { echo "SMOKE FAILED: no 1.100.0 rust-src" | tee -a out/00_smoke.txt; exit 1; }
  # Fail fast: can the active rustc build the wasm32 core and compiler_builtins at all?
  build_wasm_core 00_smoke_wasm32_core 00_smoke_wasm32_compiler_builtins
  for f in out/00_smoke_wasm32_core.txt out/00_smoke_wasm32_compiler_builtins.txt; do
    tail -1 "$f" | grep -q '\[exit code: 0\]' \
      || { echo "SMOKE FAILED: $f" | tee -a out/00_smoke.txt; exit 1; }
  done
  echo "smoke ok" | tee -a out/00_smoke.txt
  ;;
main)
  [ -f out/00_smoke.txt ] && grep -q 'smoke ok' out/00_smoke.txt || { echo "run the smoke stage first"; exit 1; }
  if ls out/e0* out/f0* >/dev/null 2>&1; then echo "out/ already holds main-stage output: move it to out/superseded/<name>/ first"; exit 1; fi
  # :79, the for loop. f01: the original c17 again on 1.100.1; f02: the same file on 1.100.0 (counter-case:
  # 1.100.0 shipped an unstable const Iterator impl for Range); f03: the HIR rustc 1.100.1 lowers c17 to
  # (unstable -Zunpretty=hir, enabled with RUSTC_BOOTSTRAP=1); e01: the desugared calls written by hand.
  step f01_c17_for.rustc-1.100.1 rustc --edition 2024 ../src/c17_for_in_const_fn.rs -o build/f01.exe
  step f02_c17_for.rustc-1.100.0 rustc +1.100.0 --edition 2024 ../src/c17_for_in_const_fn.rs -o build/f02.exe
  step f03_c17_for.hir env RUSTC_BOOTSTRAP=1 rustc --edition 2024 -Zunpretty=hir ../src/c17_for_in_const_fn.rs
  step e01_for_explicit_calls rustc --edition 2024 src/e01_for_explicit_calls.rs -o build/e01.exe
  # :124, the wasm32 assertion. f04: c05b for the host (expected: E0080); f05: c05b for wasm32 against the
  # core built in the smoke stage (expected: builds); e02: the same with `== 64` for wasm32 (expected: E0080).
  step f04_c05b.host rustc --edition 2024 --crate-type lib ../src/c05b_wasm_lib.rs -o build/f04.rlib
  step f05_c05b.wasm32 rustc --edition 2024 --crate-type lib --target wasm32-unknown-unknown \
    -L "$WCORE" ../src/c05b_wasm_lib.rs -o build/f05.rlib
  step e02_wasm_lib_bits64.wasm32 rustc --edition 2024 --crate-type lib --target wasm32-unknown-unknown \
    -L "$WCORE" src/e02_wasm_lib_bits64.rs -o build/e02.rlib
  step e02_wasm_lib_bits64.host rustc --edition 2024 --crate-type lib src/e02_wasm_lib_bits64.rs -o build/e02h.rlib
  ;;
*) echo "usage: bash run.sh smoke|main"; exit 2 ;;
esac
