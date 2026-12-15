#!/usr/bin/env bash
# E7: the same generated service as one crate with a module per domain
# (shapes/mono) and as a workspace with a crate per domain (shapes/ws).
# Measures `cargo build` (dev profile) wall time, 3 rounds each:
#   clean build; then incremental rebuilds after
#   1) a body edit in `inventory` (orders and shipping depend on it in ws),
#   2) a body edit in `catalog` (only the app depends on it),
#   3) a body edit in the shared `kernel` (every domain depends on it),
#   4) a signature edit of an unused pub fn in `inventory`.
# Lists the crates Cargo recompiled in round 1 of each case.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../shapes"
ms() { date +%s%3N; }
build() {  # $1 = label, $2 = 1 to print the Compiling lines
  local s e out; s=$(ms); out=$(cargo +stable build 2>&1); local rc=$?; e=$(ms)
  echo "$1: $((e - s)) ms (exit $rc)"
  [ "$2" = 1 ] && echo "$out" | grep -E "^ *Compiling" | sed -E 's/^ *Compiling ([^ ]+) .*/    recompiled: \1/'
}
file_of() {  # $1 shape, $2 domain
  if [ "$1" = mono ]; then echo "src/$2.rs"; else echo "crates/$2/src/lib.rs"; fi
}
set_body() { sed -i -E "s/^pub fn touch_point\(\) -> u64 \{ [0-9]+ \}/pub fn touch_point() -> u64 { $2 }/" "$1"; }
set_sig() {
  if [ "$2" = u32 ]; then sed -i -E 's/^pub fn api_point\(x: u64\) -> u64 \{ x \}/pub fn api_point(x: u32) -> u64 { u64::from(x) }/' "$1"
  else sed -i -E 's/^pub fn api_point\(x: u32\) -> u64 \{ u64::from\(x\) \}/pub fn api_point(x: u64) -> u64 { x }/' "$1"; fi
}
echo "machine: $(nproc) logical CPUs; Intel Core i7-10750H, 32 GB RAM; Windows 11 x64; dev profile"
for shape in mono ws; do
  cd "$shape"
  echo "================ $shape"
  for r in 1 2 3; do cargo +stable clean -q; build "round $r clean build" $([ $r = 1 ] && echo 1 || echo 0); done
  for d in inventory catalog kernel; do
    f=$(file_of "$shape" "$d")
    for r in 1 2 3; do set_body "$f" "$r"; build "round $r body edit in $d" $([ $r = 1 ] && echo 1 || echo 0); done
    set_body "$f" 0; cargo +stable build -q
  done
  f=$(file_of "$shape" inventory)
  for r in 1 2 3; do
    [ $((r % 2)) = 1 ] && set_sig "$f" u32 || set_sig "$f" u64
    build "round $r signature edit in inventory" $([ $r = 1 ] && echo 1 || echo 0)
  done
  set_sig "$f" u64; cargo +stable build -q
  [ "$shape" = mono ] && ./target/debug/shop-mono || ./target/debug/app
  cd ..
done
