#!/usr/bin/env bash
# T-206 re-run of the async-traits lab: does a `Box<dyn Fn(..) -> BoxFuture<..>>` callback build and run
# (deep dive §3.5 and its §5 callback table)? Usage (Git Bash on Windows, from any folder):
# bash run.sh smoke | bash run.sh main
# Same setup as ../t203-rerun/run.sh (rustc --edition 2024, host toolchain, include!("exec.rs"), private
# CARGO_HOME, CARGO_NET_OFFLINE=true). Nothing is downloaded.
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

case "$STAGE" in
smoke)
  rm -rf build && mkdir -p build out "$CARGO_HOME"
  ls out/*.txt >/dev/null 2>&1 && { echo "out/ holds a run: move it to out/superseded/<name>/ first"; exit 1; }
  { rustc -vV; cargo -V; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE"; } > out/00_smoke.txt 2>&1
  grep -q '^release: 1.100.1$' out/00_smoke.txt \
    || { echo "SMOKE FAILED: rustc is not 1.100.1" | tee -a out/00_smoke.txt; exit 1; }
  # The original lab's a13 again: Box<dyn AsyncFn> must still be E0038, the reason for the boxed form.
  build ../src/a13_asyncfn_dyn.rs a13_asyncfn_dyn debug
  grep -q 'E0038' out/a13_asyncfn_dyn.debug.txt \
    || { echo "SMOKE FAILED: a13 did not give E0038" | tee -a out/00_smoke.txt; exit 1; }
  echo "smoke ok" | tee -a out/00_smoke.txt
  ;;
main)
  [ -f out/00_smoke.txt ] && grep -q 'smoke ok' out/00_smoke.txt || { echo "run the smoke stage first"; exit 1; }
  if ls out/g0* >/dev/null 2>&1; then echo "out/ already holds main-stage output: move it to out/superseded/<name>/ first"; exit 1; fi
  build src/g01_boxed_dyn_fn_callback.rs g01_boxed_dyn_fn_callback debug
  build src/g01_boxed_dyn_fn_callback.rs g01_boxed_dyn_fn_callback release -O
  ;;
*) echo "usage: bash run.sh smoke|main"; exit 2 ;;
esac
