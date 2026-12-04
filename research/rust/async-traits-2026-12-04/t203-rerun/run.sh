#!/usr/bin/env bash
# T-203 re-run of the async-traits lab: allocation and indirect calls of the dyn adapter (b01),
# the borrow of self (b02-b04), Send of an async closure's future (b05-b07), Send in BoxFuture (b08-b09).
# Usage (Git Bash on Windows, from any folder): bash run.sh smoke | bash run.sh main | bash run.sh extract
# Same setup as ../run.sh (rustc --edition 2024, host toolchain, include!("exec.rs")), plus a private
# CARGO_HOME and CARGO_NET_OFFLINE=true as in ../../const-eval-2026-12-04/t200-rerun/run.sh.
# Nothing is downloaded.
set -u
cd "$(dirname "$0")"
STAGE=${1:-}
export CARGO_HOME=$PWD/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS

# build SRC NAME MODE FLAGS...: compile SRC, run it if it built; log to out/NAME.MODE.txt in ../run.sh's format.
build() {
  local src=$1 n=$2 mode=$3; shift 3
  local log="out/$n.$mode.txt"
  echo "\$ rustc --edition 2024 $* $src -o build/$n.$mode.exe" > "$log"
  rustc --edition 2024 "$@" "$src" -o "build/$n.$mode.exe" >> "$log" 2>&1
  echo "[rustc exit code: $?]" >> "$log"
  if [ -f "build/$n.$mode.exe" ]; then
    echo "\$ build/$n.$mode.exe" >> "$log"
    "./build/$n.$mode.exe" >> "$log" 2>&1
    echo "[program exit code: $?]" >> "$log"
  fi
}

# fn_asm FILE REGEX: print the functions of an assembly file whose label matches REGEX, each up to
# its .seh_endproc (or the next .def), with the file's line numbers.
fn_asm() {
  awk -v re="$2" '
    !on && $0 ~ ("^" re ".*:$") { on=1; print "== " FNR ": " $0; next }
    on && /^[ 	]*\.def[ 	]/ { on=0; next }
    on { print FNR ": " $0 }
    on && /^[ 	]*\.seh_endproc/ { on=0 }
  ' "$1"
}

# extract_asm: from the release .s of b01, the functions drive_dyn and the blanket adapter's
# methods, every indirect call and every allocator call, into out/b01_alloc_per_call.release.asm-extract.txt.
extract_asm() {
  local s=out/b01_alloc_per_call.release.s
  {
    echo "# Functions of $s: drive_dyn, and the blanket adapter's methods (<Plus as DynNum>::get,"
    echo "# <Zst as DynNum>::get, <Mem as DynStore>::load). rustc 1.100.1 uses v0 mangling (_R...)."
    echo "# Each line starts with its line number in the .s file."
    fn_asm "$s" '_RNvCs[A-Za-z0-9]+_18b01_alloc_per_call9drive_dyn'
    fn_asm "$s" '_RNvX.*Dyn(Num3get|Store4load)'
    echo
    echo "# Every call or jmp through a register or memory operand (an indirect call) in the whole file:"
    grep -nE '^\s+(call|jmp)[a-z]*\s+\*' "$s"
    echo "# Every call to the allocator entry points in the whole file:"
    grep -nE '^\s+(call|jmp)[a-z]*\s+.*(__rust_alloc|__rust_dealloc|__rust_no_alloc_shim|__rg_alloc|__rdl_alloc)' "$s"
  } > out/b01_alloc_per_call.release.asm-extract.txt 2>&1
}

case "$STAGE" in
smoke)
  rm -rf build out && mkdir -p build out "$CARGO_HOME"
  { rustc -vV; cargo -V; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE"; } > out/00_smoke.txt 2>&1
  grep -q '^release: 1.100.1$' out/00_smoke.txt \
    || { echo "SMOKE FAILED: rustc is not 1.100.1" | tee -a out/00_smoke.txt; exit 1; }
  # The original lab's a07 again: the same program output as ../out/a07_dyn_boxed.txt?
  build ../src/a07_dyn_boxed.rs a07_dyn_boxed debug
  if diff <(sed -n '/^\$ build/,$p' out/a07_dyn_boxed.debug.txt | tail -n +2) \
          <(sed -n '/^\$ build/,$p' ../out/a07_dyn_boxed.txt | tail -n +2) >> out/00_smoke.txt 2>&1; then
    echo "a07 program output equals ../out/a07_dyn_boxed.txt" | tee -a out/00_smoke.txt
  else
    echo "SMOKE FAILED: a07 output differs from ../out/a07_dyn_boxed.txt" | tee -a out/00_smoke.txt; exit 1
  fi
  echo "smoke ok" | tee -a out/00_smoke.txt
  ;;
main)
  [ -f out/00_smoke.txt ] || { echo "run the smoke stage first"; exit 1; }
  if ls out/b0* >/dev/null 2>&1; then echo "out/ already holds main-stage output: move it to out/superseded/<name>/ first"; exit 1; fi
  # Claim 1: allocations per call, debug and release; release assembly of the call path.
  build src/b01_alloc_per_call.rs b01_alloc_per_call debug
  build src/b01_alloc_per_call.rs b01_alloc_per_call release -O
  log=out/b01_alloc_per_call.release.emit-asm.txt
  rustc --edition 2024 -O --emit=asm src/b01_alloc_per_call.rs -o out/b01_alloc_per_call.release.s > "$log" 2>&1
  echo "[rustc --edition 2024 -O --emit=asm exit code: $?]" >> "$log"
  extract_asm
  # Claims 2-4: compile errors and their contrasts, debug as in ../run.sh.
  for f in src/b0[2-9]*.rs; do
    n=$(basename "$f" .rs)
    build "$f" "$n" debug
  done
  ;;
extract)
  # Re-reads the existing .s only; used after the extraction regexes were fixed (README, "Superseded").
  [ -f out/b01_alloc_per_call.release.s ] || { echo "run the main stage first"; exit 1; }
  extract_asm
  ;;
*) echo "usage: bash run.sh smoke|main|extract"; exit 2 ;;
esac
