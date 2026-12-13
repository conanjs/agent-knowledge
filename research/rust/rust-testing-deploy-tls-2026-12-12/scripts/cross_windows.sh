#!/usr/bin/env bash
# cross 0.2.5 (crates.io) on the Windows host. cross wants a Linux toolchain on a non-Linux host and
# installs it with rustup by itself; that install was not approved for the lab, so RUSTUP_DIST_SERVER
# and RUSTUP_UPDATE_ROOT point to a closed local port and the download fails. Writes out/cross_windows.txt.
set -u
cd "$(dirname "$0")/.."
export PATH="$PWD/.tools/bin:$PATH" CARGO_TERM_COLOR=never
scripts/capture.sh cross_windows.txt bash -c '
  cross --version 2>&1 | head -2; rustup --version 2>/dev/null
  echo "== rustup toolchain list (before)"; rustup toolchain list
  echo "== cross build -p deploy-lab --target aarch64-unknown-linux-gnu (downloads blocked)"
  RUSTUP_DIST_SERVER=http://127.0.0.1:9 RUSTUP_UPDATE_ROOT=http://127.0.0.1:9 cross build -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | sed "s/\x1b\[[0-9;]*m//g" | head -20
  echo "exit=${PIPESTATUS[0]}"
  echo "== rustup toolchain list (after)"; rustup toolchain list
  echo "== cross images present"; docker image ls --format "{{.Repository}}:{{.Tag}}" | grep cross-rs || echo "(none)"
'
