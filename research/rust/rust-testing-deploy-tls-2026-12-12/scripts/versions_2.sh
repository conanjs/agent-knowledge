#!/usr/bin/env bash
# Latest crates.io release, on the day of the follow-up, of each crate or tool it used.
set -u
cd "$(dirname "$0")/.."
scripts/capture.sh versions_2.txt bash -c 'for c in cargo-llvm-cov cargo-nextest testcontainers testcontainers-modules cargo-chef cross; do printf "%-24s %s\n" $c "$(cargo +stable info $c 2>/dev/null | grep -E "^version:")"; done'
