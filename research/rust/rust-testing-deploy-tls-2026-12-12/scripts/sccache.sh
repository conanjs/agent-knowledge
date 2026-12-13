#!/usr/bin/env bash
# sccache as RUSTC_WRAPPER with a local disk cache in cache/sccache (gitignored by the repository's /research/**/cache/):
# one release build of deploy-lab without sccache, then two with it, each from an empty target folder, then a dev
# build (incremental workspace crate) and CARGO_INCREMENTAL=1. Needs .tools/bin/sccache. Writes out/sccache.txt.
# Run nothing else meanwhile: the timings are single runs.
set -u
cd "$(dirname "$0")/.."
export CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys"
scripts/capture.sh sccache.txt bash -c '
  S="$(pwd -W)/.tools/bin/sccache.exe"; TIMEFORMAT="wall time: %Rs"; export CARGO_TERM_COLOR=never
  export SCCACHE_DIR="$(pwd -W)/cache/sccache"
  "$S" --version; "$S" --stop-server >/dev/null 2>&1; rm -rf cache/sccache target/sccache-0 target/sccache-1 target/sccache-2 target/sccache-dev
  stats() { "$S" --show-stats | grep -vE "^(Version|Cache location)" | sed "/^ *$/d"; }
  build() { CARGO_TARGET_DIR="target/$1" cargo +stable build --locked "${@:2}" -p deploy-lab 2>&1 | grep -cE "^ +Compiling" | sed "s/^/crates compiled: /"; }
  echo "== 0. baseline: cargo build --release, no wrapper, empty target/sccache-0"; time build sccache-0 --release
  export RUSTC_WRAPPER="$S"
  "$S" --start-server >/dev/null 2>&1; "$S" --zero-stats >/dev/null
  echo "== 1. RUSTC_WRAPPER=sccache, empty cache, empty target/sccache-1"; time build sccache-1 --release; stats
  echo "cache folder: $(du -sb cache/sccache | cut -f1) bytes, $(find cache/sccache -type f | wc -l) files"
  "$S" --zero-stats >/dev/null
  echo "== 2. the same, warm cache, empty target/sccache-2"; time build sccache-2 --release; stats
  "$S" --zero-stats >/dev/null
  echo "== 3. dev profile (cargo build, workspace crate incremental), empty target/sccache-dev"; time build sccache-dev; stats
  echo "== 4. CARGO_INCREMENTAL=1, dev profile, after touching src/main.rs"
  touch deploy-lab/src/main.rs
  CARGO_INCREMENTAL=1 CARGO_TARGET_DIR=target/sccache-dev cargo +stable build --locked -p deploy-lab 2>&1 | grep -vE "^ +(Compiling|Finished)" | tail -6 | cut -c1-300; echo "exit=${PIPESTATUS[0]}"
  "$S" --stop-server >/dev/null 2>&1
'
