#!/usr/bin/env bash
# What cross does, by hand, with the image cross 0.2.5 would pull (ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5):
# the Linux toolchain of rust:1.100.1 (copied into Docker volumes, plus `rustup target add aarch64-unknown-linux-gnu`)
# mounted into the cross image, whose environment supplies the aarch64 linker, C compiler and QEMU runner.
# Then file, a run under the image's QEMU, and a +crt-static build run on FROM --platform=linux/arm64 scratch.
# Writes out/cross_image.txt. CTX: an empty folder outside the repository (build context).
set -u
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1 CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys"
CTX="${CTX:?set CTX to an empty folder outside the repository}"
IMG=ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5
scripts/capture.sh cross_image.txt bash -c '
  LAB=$(pwd -W); IMG='"$IMG"'; CTX='"$CTX"'; TIMEFORMAT="wall time: %Rs"
  echo "== pull $IMG"; time docker pull -q $IMG
  for i in $IMG rust:1.100.1; do echo "image $i $(docker image inspect --format "{{index .RepoDigests 0}}" $i)"; done
  echo "== environment the cross image sets"; docker run --rm $IMG sh -c "env | grep -iE \"aarch64|qemu|cross\" | sort; grep PRETTY /etc/os-release; ldd --version | head -1"
  echo "== Linux toolchain from rust:1.100.1 into volumes, plus the aarch64 std"
  docker run --rm -v rlab-rustup:/usr/local/rustup -v rlab-cargo:/usr/local/cargo rust:1.100.1 sh -c "rustup target add aarch64-unknown-linux-gnu 2>&1 | tail -1; rustup target list --installed"
  run() { docker run --rm -v rlab-rustup:/rust/rustup -v rlab-cargo:/rust/cargo -v rlab-registry:/rust/cargo/registry -e RUSTUP_HOME=/rust/rustup -e CARGO_HOME=/rust/cargo -e PATH=/rust/cargo/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin -v "$LAB:/src:ro" -v rlab-tgt-arm:/target -e CARGO_TARGET_DIR=/target -w /src "$@"; }
  echo "== cargo build --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu, in $IMG"
  time run $IMG sh -c "rustc -V; cargo build --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | tail -1"
  echo "== the same with RUSTFLAGS=\"-C target-feature=+crt-static\" (target dir /target/static)"
  time run -e RUSTFLAGS="-C target-feature=+crt-static" -e CARGO_TARGET_DIR=/target/static $IMG sh -c "cargo build --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | grep -E \"Finished|error|statically linked\" | sort -u"
  echo "== file, size, and a run under the image QEMU runner (\$CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_RUNNER)"
  run $IMG sh -c "for b in /target/aarch64-unknown-linux-gnu/release/deploy-lab /target/static/aarch64-unknown-linux-gnu/release/deploy-lab; do echo \"-- \$b\"; file -b \$b | sed \"s/BuildID\[sha1\]=[0-9a-f]*/BuildID[sha1]=.../\"; echo \"bytes: \$(stat -c %s \$b)\"; echo \"run: \$(\$CARGO_TARGET_AARCH64_UNKNOWN_LINUX_GNU_RUNNER \$b 2>&1)\"; done"
  echo "== cargo run under the runner (cargo picks the runner from the environment)"
  run $IMG sh -c "cargo run --locked --release -p deploy-lab --target aarch64-unknown-linux-gnu 2>&1 | grep -vE \"^ +(Compiling|Finished)\""
  echo "== static aarch64 binary on FROM --platform=linux/arm64 scratch, run by Docker Desktop with --platform linux/arm64"
  mkdir -p "$CTX"
  docker run --rm -v rlab-tgt-arm:/t:ro -v "$(cd "$CTX" && pwd -W):/out" alpine:3 cp /t/static/aarch64-unknown-linux-gnu/release/deploy-lab /out/deploy-lab-arm64
  printf "FROM --platform=linux/arm64 scratch\nCOPY deploy-lab-arm64 /app\nENTRYPOINT [\"/app\"]\n" > "$CTX/Dockerfile"
  docker build -q --platform linux/arm64 -t rlab-arm64-scratch "$CTX" >/dev/null
  docker image inspect --format "image architecture: {{.Architecture}}, size {{.Size}} bytes" rlab-arm64-scratch
  docker run --rm --platform linux/arm64 rlab-arm64-scratch; echo "exit=$?"
'
