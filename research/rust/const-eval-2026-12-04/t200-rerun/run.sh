#!/usr/bin/env bash
# T-200 lab L1, case R2: is an overflow in a const or static initializer an error under -O,
# and does an overflow inside a const fn follow the crate's overflow-checks setting?
# Usage (Git Bash on Windows, from any folder): bash run.sh smoke | bash run.sh main
# Same setup as ../run.sh (rustc --edition 2024, host toolchain), plus a private CARGO_HOME and
# CARGO_NET_OFFLINE=true as in research/rust/cargo-config-2026-12-04/run.sh. Nothing is downloaded.
set -u
cd "$(dirname "$0")"
STAGE=${1:-}
export CARGO_HOME=$PWD/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS

# build NAME MODE FLAGS...: compile src/NAME.rs, run it if it built; log to out/NAME.MODE.txt
# in ../run.sh's format.
build() {
  local n=$1 mode=$2; shift 2
  local log="out/$n.$mode.txt"
  echo "\$ rustc --edition 2024 $* src/$n.rs -o build/$n.$mode.exe" > "$log"
  rustc --edition 2024 "$@" "src/$n.rs" -o "build/$n.$mode.exe" >> "$log" 2>&1
  echo "[rustc exit code: $?]" >> "$log"
  if [ -f "build/$n.$mode.exe" ]; then
    echo "\$ build/$n.$mode.exe" >> "$log"
    "./build/$n.$mode.exe" >> "$log" 2>&1
    echo "[program exit code: $?]" >> "$log"
  fi
}

case "$STAGE" in
smoke)
  rm -rf build out && mkdir -p build out "$CARGO_HOME"
  { rustc -vV; cargo -V; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE"
    echo "\$ rustc --print cfg | grep debug_assertions"; rustc --print cfg | grep debug_assertions; echo "[grep exit code: $?]"
    echo "\$ rustc -O --print cfg | grep debug_assertions"; rustc -O --print cfg | grep debug_assertions; echo "[grep exit code: $?]"
  } > out/00_smoke.txt 2>&1
  grep -q '^release: 1.100.1$' out/00_smoke.txt \
    || { echo "SMOKE FAILED: rustc is not 1.100.1" | tee -a out/00_smoke.txt; exit 1; }
  echo "smoke ok" | tee -a out/00_smoke.txt
  ;;
main)
  [ -f out/00_smoke.txt ] || { echo "run the smoke stage first"; exit 1; }
  rm -f out/c1*.txt out/c2*.txt out/c21*.mir
  for n in c18_const_item_overflow c19_static_overflow; do
    build $n debug
    build $n release -O
  done
  n=c20_const_fn_overflow_checks
  build $n debug
  build $n release -O
  build $n release-checks-on -O -C overflow-checks=on
  build $n debug-checks-off -C overflow-checks=off
  n=c21_mir_checked_adds
  build $n debug
  build $n release -O
  for v in "debug:" "release:-O" "release-checks-on:-O -C overflow-checks=on"; do
    mode=${v%%:*}; flags=${v#*:}
    # shellcheck disable=SC2086
    rustc --edition 2024 $flags --emit=mir "src/$n.rs" -o "out/$n.$mode.mir" > "out/$n.$mode.emit-mir.txt" 2>&1
    echo "[rustc --edition 2024 $flags --emit=mir exit code: $?]" >> "out/$n.$mode.emit-mir.txt"
  done
  # Every add in the three MIR files, with the body it belongs to.
  for f in out/$n.*.mir; do
    echo "== $f"
    awk '/^(const|static|fn) /{body=$0} /AddWithOverflow|= Add\(|assert\(/{print FNR": ["body"] "$0}' "$f"
  done > out/c21_mir_adds_summary.txt
  ;;
*) echo "usage: bash run.sh smoke|main"; exit 2 ;;
esac
