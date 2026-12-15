#!/usr/bin/env bash
# E6: 20 integration-test files directly in tests/ (split) against the same 20
# files as modules of one tests/it/main.rs (single). For each layout: the test
# executables Cargo builds, their size, and wall times (3 rounds) for
#   a) building the package's own targets after `cargo clean -p tlayout`
#      (dependencies stay built),
#   b) rebuilding after an edit to src/lib.rs,
#   c) rebuilding after an edit to one test file (group 7),
#   d) running `cargo test` with everything built.
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../tests-layout"
ms() { date +%s%3N; }
timeit() { local s e; s=$(ms); "$@" >/dev/null 2>&1; local rc=$?; e=$(ms); echo "$((e - s)) ms (exit $rc)"; }
echo "machine: $(nproc) logical CPUs; Intel Core i7-10750H, 32 GB RAM; Windows 11 x64"
for layout in split single; do
  cd "$layout"
  echo "================ $layout"
  [ "$layout" = split ] && t7=tests/t07.rs || t7=tests/it/t07.rs
  cargo +stable build -q --tests --locked 2>&1   # warm-up: dependencies and all targets
  echo "---- cargo test --no-run: executables"
  cargo +stable test --no-run --locked 2>&1 | grep -E "Executable" | sed -E 's/\(target.*\)/(...)/'
  n=$(cargo +stable test --no-run --locked 2>&1 | grep -c "Executable")
  sz=$(cargo +stable test --no-run --locked --message-format=json 2>/dev/null | grep -o '"executable":"[^"]*"' | sed 's/"executable":"//;s/"$//' | sed 's|\\\\|/|g' | xargs -I{} stat -c %s {} | awk '{s+=$1} END {print s}')
  echo "test executables: $n, total size: $sz bytes"
  for r in 1 2 3; do
    cargo +stable clean -q -p tlayout
    echo "round $r a) own targets from clean: $(timeit cargo +stable test --no-run --locked)"
    sed -i "s/^pub const REV: u32 = .*/pub const REV: u32 = $r;/" src/lib.rs
    echo "round $r b) after editing src/lib.rs: $(timeit cargo +stable test --no-run --locked)"
    sed -i "1s/.*/\/\/ Test group 7: edited in round $r./" "$t7"
    echo "round $r c) after editing $t7: $(timeit cargo +stable test --no-run --locked)"
    echo "round $r d) cargo test (built): $(timeit cargo +stable test --locked)"
  done
  sed -i "s/^pub const REV: u32 = .*/pub const REV: u32 = 0;/" src/lib.rs
  sed -i "1s/.*/\/\/ Test group 7: 5 tests that use the public API./" "$t7"
  echo "---- tests run (cargo test -q, summary lines)"
  cargo +stable test -q --locked 2>&1 | grep -E "^test result" | awk '{p+=$4} END {print NR " result lines, " p " passed"}'
  cd ..
done
echo "================ single: run one module only"
( cd single && cargo +stable test -q --locked --test it t07:: 2>&1 | grep -E "^test result" )
