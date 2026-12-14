#!/usr/bin/env bash
# Records the toolchains, components and tools the lab used.
set -u
cd "$(dirname "$0")/.."
scripts/capture.sh toolchain.txt bash -c '
echo "== rustup toolchain list"; rustup toolchain list
echo "== components of stable (1.100.1)"; rustup component list --installed --toolchain stable
echo "== components of 1.100.0"; rustup component list --installed --toolchain 1.100.0
echo "== cargo +1.100.0 clippy -V"; cargo +1.100.0 clippy -V
echo "== rustfmt +1.100.0 --version"; rustfmt +1.100.0 --version
echo "== .tools/bin"; ls .tools/bin
echo "== cargo-semver-checks"; PATH="$PWD/.tools/bin:$PATH" cargo +stable semver-checks --version
echo "== node"; node --version
echo "== git"; git --version
'
