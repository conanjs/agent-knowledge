#!/usr/bin/env bash
# cargo-llvm-cov on testing-lab (stable toolchain with llvm-tools-preview): summary table, lcov, HTML,
# nextest, and what happens to doctests. Needs .tools/bin/cargo-llvm-cov and cargo-nextest.
# Writes out/coverage_*.txt; reports go to target/llvm-cov/ (gitignored).
set -u
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH" CARGO_TERM_COLOR=never CARGO_LLVM_COV_SETUP=no CRATES="mockall insta serde"
C=scripts/capture.sh
$C coverage_1_summary.txt bash -c 'cargo llvm-cov --version; rustup +stable component list --installed | grep llvm; cargo +stable llvm-cov clean --workspace; cargo +stable llvm-cov -p testing-lab 2>&1 | grep -vE "^ +Compiling"'
$C coverage_2_lcov_html.txt bash -c 'mkdir -p target/llvm-cov; cargo +stable llvm-cov -p testing-lab --lcov --output-path target/llvm-cov/lcov.info 2>&1 | grep -E "Finished|Running|Doc-tests|test result|Finished report|error"; echo "exit=${PIPESTATUS[0]}"
  echo "== lcov.info: size and record keys"; wc -c < target/llvm-cov/lcov.info; cut -d: -f1 target/llvm-cov/lcov.info | sed "s/,.*//" | sort | uniq -c
  echo "== SF, FNF/FNH, LF/LH lines"; grep -E "^(SF|FNF|FNH|LF|LH|BRF|BRH):" target/llvm-cov/lcov.info
  echo "== --html"; cargo +stable llvm-cov -p testing-lab --html 2>&1 | grep -E "Finished report|error"; echo "== files under target/llvm-cov/html"; find target/llvm-cov/html -type f | sort | sed -E "s|html/coverage/.*/testing-lab/|html/coverage/<path of the lab>/testing-lab/|"'
$C coverage_3_nextest.txt bash -c 'cargo nextest --version | head -1; cargo +stable llvm-cov nextest -p testing-lab 2>&1 | grep -vE "^ +Compiling"'
$C coverage_4_doctests.txt bash -c 'echo "== default run: which test binaries ran (doctests?)"; cargo +stable llvm-cov -p testing-lab 2>&1 | grep -E "Running|Doc-tests"
  echo "== --doctests on stable"; cargo +stable llvm-cov -p testing-lab --doctests 2>&1 | grep -E "^warning|^error|Doc-tests|Running|nightly|help:" | grep -v "process didn"; echo "exit=${PIPESTATUS[0]}"
  echo "== nextest docs sequence on stable: --no-report nextest, --no-report --doc, report --doctests"
  cargo +stable llvm-cov --no-report nextest -p testing-lab 2>&1 | tail -1
  cargo +stable llvm-cov --no-report --doc -p testing-lab 2>&1 | grep -E "^warning|^error|Doc-tests|nightly" | grep -v "process didn"
  cargo +stable llvm-cov report --doctests --lcov --output-path target/llvm-cov/lcov-doc.info 2>&1 | tail -3'
