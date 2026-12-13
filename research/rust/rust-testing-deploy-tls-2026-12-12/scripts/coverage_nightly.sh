#!/usr/bin/env bash
# Doctest coverage on the existing nightly-2026-12-02 toolchain: adds llvm-tools-preview to that toolchain only,
# then cargo llvm-cov on testing-lab without and with --doctests. Needs .tools/bin/cargo-llvm-cov.
# Writes out/coverage_5_nightly_doctests.txt; reports go to target/llvm-cov-target (gitignored).
set -u
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH" CARGO_TERM_COLOR=never CARGO_LLVM_COV_SETUP=no CRATES="mockall insta serde"
N=nightly-2026-12-02
scripts/capture.sh coverage_5_nightly_doctests.txt bash -c '
  N='"$N"'; cargo llvm-cov --version; rustc +$N -V
  echo "== rustup component add llvm-tools-preview --toolchain $N"; rustup component add llvm-tools-preview --toolchain $N 2>&1 | tail -2
  rustup +$N component list --installed | grep llvm
  cargo +$N llvm-cov clean --workspace
  echo "== cargo +$N llvm-cov -p testing-lab (no --doctests)"
  cargo +$N llvm-cov -p testing-lab 2>&1 | grep -E "Running|Doc-tests|test result|^Filename|^-|TOTAL|lib.rs|^error|^warning"; echo "exit=${PIPESTATUS[0]}"
  echo "== cargo +$N llvm-cov -p testing-lab --doctests"
  cargo +$N llvm-cov -p testing-lab --doctests 2>&1 | grep -E "Running|Doc-tests|test result|^Filename|^-|TOTAL|lib.rs|^error|^warning|src/lib.rs - "; echo "exit=${PIPESTATUS[0]}"
'
