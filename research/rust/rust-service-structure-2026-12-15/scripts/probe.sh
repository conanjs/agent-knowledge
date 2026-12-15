#!/usr/bin/env bash
# Runs one scenario of the probes binary against the built workspace.
# Usage: scripts/probe.sh <scenario> [<scenario> ...]
set -u
export RUSTUP_AUTO_INSTALL=0
cd "$(dirname "$0")/../shop"
cargo +stable build -q --workspace || exit 1
for scenario in "$@"; do
  echo "######## cargo run -q -p probes -- $scenario"
  cargo +stable run -q -p probes -- "$scenario" 2>&1; echo "exit $?"
done
