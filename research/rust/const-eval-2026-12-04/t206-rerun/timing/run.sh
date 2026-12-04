#!/usr/bin/env bash
# T-206 part 6b: does a heavy const/static table lengthen the release build? Times `cargo build --release`
# of ./heavy (a 65,536-entry static table computed by a const fn) against ./trivial (the same table type,
# zero initializer), on a machine the coordinator kept quiet.
# Usage (Git Bash on Windows, from any folder):
#   bash run.sh calibrate ROUNDS   one recorded build of heavy with that ROUNDS value (to pick ROUNDS)
#   bash run.sh main ROUNDS        one warm-up build (heavy), then 3 alternating timed runs of each
# Every timed run: `cargo clean`, CPU load, the build, CPU load. Private CARGO_HOME, offline, no dependencies.
set -u
cd "$(dirname "$0")"
STAGE=${1:-}; ROUNDS=${2:-}
export CARGO_HOME=$PWD/build/cargo-home
export CARGO_NET_OFFLINE=true
unset RUSTFLAGS CARGO_ENCODED_RUSTFLAGS RUSTC_BOOTSTRAP CARGO_BUILD_JOBS CARGO_INCREMENTAL
mkdir -p out "$CARGO_HOME"

load() { powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Processor | Measure-Object -Property LoadPercentage -Average).Average" | tr -d '\r'; }
now_ms() { date +%s%3N; }

# set_rounds N: write N into heavy/src/main.rs (the committed file keeps the value of the last stage run).
set_rounds() { sed -i -E "s/^const ROUNDS: u32 = [A-Z_0-9]+;/const ROUNDS: u32 = $1;/" heavy/src/main.rs; grep -n '^const ROUNDS' heavy/src/main.rs; }

# timed CRATE LABEL LOG: cargo clean, load, build --release, load, run the binary; append to LOG.
timed() {
  local c=$1 label=$2 log=$3
  {
    echo "=== $label: $c"
    echo "\$ cargo clean --manifest-path $c/Cargo.toml"; cargo clean --manifest-path "$c/Cargo.toml" 2>&1; echo "[exit code: $?]"
    echo "cpu load before (%): $(load)"
    echo "\$ cargo build --release --manifest-path $c/Cargo.toml"
    local t0=$(now_ms); cargo build --release --manifest-path "$c/Cargo.toml" 2>&1; local rc=$?; local t1=$(now_ms)
    echo "[exit code: $rc]"
    echo "wall ms: $((t1 - t0))"
    echo "cpu load after (%): $(load)"
    echo "\$ $c/target/release/t206_$c.exe"; "./$c/target/release/t206_$c.exe" 2>&1; echo "[exit code: $?]"
    echo "binary bytes: $(stat -c %s "$c/target/release/t206_$c.exe")"
  } >> "$log"
}

case "$STAGE" in
calibrate)
  [ -n "$ROUNDS" ] || { echo "usage: bash run.sh calibrate ROUNDS"; exit 2; }
  log=out/calibrate-rounds-$ROUNDS.txt; [ -e "$log" ] && { echo "$log exists"; exit 1; }
  { date -Is; rustc -vV; cargo -V; set_rounds "$ROUNDS"; } > "$log" 2>&1
  timed heavy "calibration, ROUNDS=$ROUNDS" "$log"
  ;;
main)
  [ -n "$ROUNDS" ] || { echo "usage: bash run.sh main ROUNDS"; exit 2; }
  log=out/main.txt; [ -e "$log" ] && { echo "$log exists: move it to out/superseded/<name>/ first"; exit 1; }
  { date -Is; rustc -vV; cargo -V; set_rounds "$ROUNDS";
    powershell.exe -NoProfile -Command "Get-CimInstance Win32_Processor | Select-Object Name,NumberOfCores,NumberOfLogicalProcessors | Format-List" | tr -d '\r'; } > "$log" 2>&1
  timed heavy "warm-up" "$log"
  for i in 1 2 3; do
    timed heavy "run $i" "$log"
    timed trivial "run $i" "$log"
  done
  { echo "=== summary (wall ms of the timed runs, from the lines above)"; grep -E '^=== run|^wall ms' "$log" | paste - -; date -Is; } >> "$log"
  ;;
*) echo "usage: bash run.sh calibrate ROUNDS | main ROUNDS"; exit 2 ;;
esac
