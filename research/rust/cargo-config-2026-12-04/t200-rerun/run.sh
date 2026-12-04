#!/usr/bin/env bash
# T-200 lab L1, cases R1, R1b and a control: which target dir makes Cargo rebuild a package
# whose build.rs has no rerun-if-changed.
# Usage (Git Bash on Windows, from any folder): bash run.sh smoke | bash run.sh main
# Works on copies of ../ws in build/ (git-ignored by ../.gitignore), with a private CARGO_HOME
# (build/cargo-home) and CARGO_NET_OFFLINE=true, as ../run.sh does: nothing is downloaded.
set -u
cd "$(dirname "$0")"
RR=$PWD
STAGE=${1:-}
export CARGO_HOME=$RR/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS CARGO_BUILD_RUSTFLAGS CARGO_TARGET_DIR CARGO_BUILD_TARGET_DIR CARGO_BUILD_TARGET LAB_GREETING

# run LOG CMD...: append "$ CMD", its output and its exit code to out/LOG (same helper as ../run.sh).
run() {
  local log="$RR/out/$1"; shift
  echo "\$ $*   [cwd: ${PWD#$RR/}]" >> "$log"
  "$@" >> "$log" 2>&1
  echo "[exit code: $?]" >> "$log"
}
tdir() { cargo metadata --format-version 1 --no-deps --offline "$@" | grep -o '"target_directory":"[^"]*"'; }

# copy_ws NAME: a fresh copy of ../ws in build/NAME, its project config without build.target-dir
# unless NAME is ws-td (the control keeps the original td-ws).
copy_ws() {
  rm -rf "build/$1" && cp -r ../ws "build/$1"
  [ "$1" = ws-td ] || sed -i '/^target-dir = /d' "build/$1/.cargo/config.toml"
}

case "$STAGE" in
smoke)
  rm -rf build out && mkdir -p build out
  mkdir -p "$CARGO_HOME" && cp fixtures/cargo-home/config.toml "$CARGO_HOME/config.toml"
  { rustc -vV; cargo -V; echo "CARGO_HOME=$CARGO_HOME"; echo "CARGO_NET_OFFLINE=$CARGO_NET_OFFLINE"; } > out/00_smoke.txt 2>&1
  run 00_smoke.txt cat "$CARGO_HOME/config.toml"
  run 00_smoke.txt git check-ignore -v build/ws-default
  grep -q '^release: 1.100.1$' out/00_smoke.txt && grep -q '^cargo 1.100.1 ' out/00_smoke.txt \
    || { echo "SMOKE FAILED: toolchain is not 1.100.1" | tee -a out/00_smoke.txt; exit 1; }
  echo "smoke ok" | tee -a out/00_smoke.txt
  ;;
main)
  [ -f "$CARGO_HOME/config.toml" ] || { echo "run the smoke stage first"; exit 1; }
  rm -f out/R1_*.txt out/R1b_*.txt out/R1c_*.txt

  # R1: no target-dir anywhere, so Cargo uses its default <package>/target.
  copy_ws ws-default && cd build/ws-default
  run R1_default_target.txt cat .cargo/config.toml
  run R1_default_target.txt tdir
  run R1_default_target.txt cargo build --offline -v
  run R1_default_target.txt cargo build --offline -v
  run R1_default_target.txt bash -c "ls -d */"
  cd "$RR"

  # R1b: the same name, "target", but set explicitly with --config instead of left to the default.
  copy_ws ws-named && cd build/ws-named
  run R1b_named_target.txt cat .cargo/config.toml
  run R1b_named_target.txt tdir --config 'build.target-dir="target"'
  run R1b_named_target.txt cargo build --offline -v --config 'build.target-dir="target"'
  run R1b_named_target.txt cargo build --offline -v --config 'build.target-dir="target"'
  run R1b_named_target.txt bash -c "ls -d */"
  cd "$RR"

  # R1c control: the original 3a setup (target-dir "td-ws" inside the package), re-run today.
  copy_ws ws-td && cd build/ws-td
  run R1c_control_td_ws.txt cat .cargo/config.toml
  run R1c_control_td_ws.txt tdir
  run R1c_control_td_ws.txt cargo build --offline -v
  run R1c_control_td_ws.txt cargo build --offline -v
  run R1c_control_td_ws.txt bash -c "ls -d */"
  cd "$RR"
  grep -HnE '^ +(Dirty|Fresh|Compiling) ' out/R1*.txt > out/summary.txt
  ;;
*) echo "usage: bash run.sh smoke|main"; exit 2 ;;
esac
