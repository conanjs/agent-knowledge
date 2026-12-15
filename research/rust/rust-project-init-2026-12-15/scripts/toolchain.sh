#!/usr/bin/env bash
# Records the toolchains and components the lab used (no installs: RUSTUP_AUTO_INSTALL=0).
set -u
cd "$(dirname "$0")/.."
scripts/capture.sh toolchain.txt bash -c '
echo "== rustup --version"; rustup --version
echo "== rustup toolchain list"; rustup toolchain list
echo "== components of stable (1.100.1)"; rustup component list --installed --toolchain stable
echo "== components of 1.100.0"; rustup component list --installed --toolchain 1.100.0
echo "== rustfmt +1.100.0 --version"; rustfmt +1.100.0 --version
echo "== node"; node --version
echo "== git"; git --version
'
