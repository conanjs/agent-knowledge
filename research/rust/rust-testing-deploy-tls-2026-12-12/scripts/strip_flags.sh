#!/usr/bin/env bash
# The strip flag Cargo passes to rustc for deploy-lab under `release` and `rel-strip`,
# and whether a .pdb is still written. Clean build in target/flags.
set -u
cd "$(dirname "$0")/.."
export CARGO_TERM_COLOR=never CRATES="${CRATES:-rustls aws-lc-sys}"
scripts/capture.sh deploy_strip_flags.txt bash -c '
  for p in release rel-strip; do
    rm -rf target/flags/$p
    echo "== $p: rustc flags for deploy-lab"
    cargo +stable build -v -p deploy-lab --profile $p --target-dir target/flags 2>&1 | grep -- "--crate-name deploy_lab" | grep -oE -- "-C (strip|debuginfo|opt-level|lto|codegen-units|panic)=[a-z0-9]+" | sort -u
    echo "exe $(stat -c %s target/flags/$p/deploy-lab.exe) bytes, pdb $( [ -f target/flags/$p/deploy_lab.pdb ] && stat -c %s target/flags/$p/deploy_lab.pdb || echo none)"
  done
'
