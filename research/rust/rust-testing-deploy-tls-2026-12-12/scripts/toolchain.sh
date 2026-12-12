#!/usr/bin/env bash
# Records what the lab machine had: toolchains, components, targets, build tools, Docker images.
set -u
cd "$(dirname "$0")/.."
scripts/capture.sh toolchain.txt bash -c '
echo "== rustup toolchain list"; rustup toolchain list
echo "== rustup +stable component list --installed"; rustup +stable component list --installed
echo "== rustup +stable target list --installed"; rustup +stable target list --installed
echo "== cmake / nasm on PATH"; for t in cmake nasm; do command -v $t >/dev/null && echo "$t: found" || echo "$t: not found"; done
echo "== docker images with rust, musl, distroless or chef in the name"; docker images --format "{{.Repository}}:{{.Tag}}" | grep -iE "rust|musl|distroless|chef|cross" || echo "(none)"
echo "== .tools/bin"; ls .tools/bin
echo "== cargo nextest --version"; PATH="$PWD/.tools/bin:$PATH" cargo +stable nextest --version
echo "== cargo insta --version"; PATH="$PWD/.tools/bin:$PATH" cargo +stable insta --version
echo "== rustls 0.23.49 features (cargo info)"; cargo +stable info rustls@0.23.49 2>/dev/null | sed -n "/^features:/,/^dependencies:/p" | head -20
'
