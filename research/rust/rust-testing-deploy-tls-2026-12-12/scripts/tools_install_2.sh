#!/usr/bin/env bash
# 2026-12-13 follow-up: installs cargo-llvm-cov, cargo-nextest and cross from crates.io into .tools/
# (gitignored) and keeps the last lines of each build in out/tools_install_2.txt.
set -u
cd "$(dirname "$0")/.."
scripts/capture.sh tools_install_2.txt bash -c '
for t in cargo-llvm-cov cargo-nextest cross; do
  echo "== cargo +stable install --locked --root .tools $t (last 4 lines)"
  cargo +stable install --locked --root .tools $t 2>&1 | grep -v "^warning: be sure" | tail -4
done
echo "== .tools/bin"; ls .tools/bin
'
