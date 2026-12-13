#!/usr/bin/env bash
# deploy-lab built for Linux inside the official Rust images (Docker Desktop, Windows host):
# x86_64-unknown-linux-musl in rust:1.100.1-alpine, x86_64-unknown-linux-gnu in rust:1.100.1 (Debian),
# and the gnu target with -C target-feature=+crt-static. Then file/ldd/size, and each binary run on
# FROM scratch. Writes out/deploy_musl_static.txt. Builds use Docker volumes rlab-* (removed at the end
# by scripts/docker_cleanup.sh); the lab folder is mounted read-only.
set -u
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1 CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys"
CTX="${CTX:?set CTX to an empty folder outside the repository, used as the build context of the scratch images}"
scripts/capture.sh deploy_musl_static.txt bash -c '
  LAB=$(pwd -W); TIMEFORMAT="wall time: %Rs"
  dr() { docker run --rm -v "$LAB:/src:ro" -v rlab-registry:/usr/local/cargo/registry -w /src "$@"; }
  for i in rust:1.100.1-alpine rust:1.100.1; do echo "image $i $(docker image inspect --format "{{index .RepoDigests 0}}" $i)"; done
  echo "== musl: rust:1.100.1-alpine, cargo build --locked --release -p deploy-lab (host target x86_64-unknown-linux-musl)"
  time dr -v rlab-tgt-musl:/target -e CARGO_TARGET_DIR=/target rust:1.100.1-alpine sh -c "rustc -vV | grep host; cargo build --locked --release -p deploy-lab 2>&1 | tail -1"
  echo "== gnu: rust:1.100.1, cargo build --locked --release -p deploy-lab (host target x86_64-unknown-linux-gnu)"
  time dr -v rlab-tgt-gnu:/target -e CARGO_TARGET_DIR=/target rust:1.100.1 sh -c "rustc -vV | grep host; cargo build --locked --release -p deploy-lab 2>&1 | tail -1"
  echo "== gnu + crt-static: rust:1.100.1, RUSTFLAGS=\"-C target-feature=+crt-static\" cargo build --locked --release -p deploy-lab --target x86_64-unknown-linux-gnu"
  time dr -v rlab-tgt-gnu:/target -e CARGO_TARGET_DIR=/target -e RUSTFLAGS="-C target-feature=+crt-static" rust:1.100.1 sh -c "cargo build --locked --release -p deploy-lab --target x86_64-unknown-linux-gnu 2>&1 | grep -E \"statically linked|Finished|error\" | sort -u"
  echo "== inspect the three binaries in rust:1.100.1 (file, ldd, size, run)"
  docker run --rm -v rlab-tgt-musl:/musl:ro -v rlab-tgt-gnu:/gnu:ro rust:1.100.1 sh -c "
    for b in /musl/release/deploy-lab /gnu/release/deploy-lab /gnu/x86_64-unknown-linux-gnu/release/deploy-lab; do
      echo \"-- \$b\"; file -b \$b | sed \"s/BuildID\[sha1\]=[0-9a-f]*/BuildID[sha1]=.../\"; echo \"ldd: \$(ldd \$b 2>&1 | tr \"\n\" \" \" | sed \"s/ (0x[0-9a-f]*)//g\")\"; echo \"bytes: \$(stat -c %s \$b)\"; echo \"run: \$(\$b)\"
    done"
  echo "== FROM scratch images"
  mkdir -p '"$CTX"'
  docker run --rm -v rlab-tgt-musl:/musl:ro -v rlab-tgt-gnu:/gnu:ro -v "$(cd '"$CTX"' && pwd -W):/out" alpine:3 sh -c "cp /musl/release/deploy-lab /out/musl; cp /gnu/release/deploy-lab /out/gnu; cp /gnu/x86_64-unknown-linux-gnu/release/deploy-lab /out/gnu-static"
  for b in musl gnu gnu-static; do
    printf "FROM scratch\nCOPY %s /app\nENTRYPOINT [\"/app\"]\n" $b > '"$CTX"'/Dockerfile.$b
    docker build -q -t rlab-scratch-$b -f '"$CTX"'/Dockerfile.$b '"$CTX"' >/dev/null
    echo "-- rlab-scratch-$b: image size $(docker image inspect --format "{{.Size}}" rlab-scratch-$b) bytes"
    docker run --rm rlab-scratch-$b 2>&1; echo "exit=$?"
  done
'
