#!/usr/bin/env bash
# cross 0.2.5 on Linux: run from inside a throwaway rust:1.100.1 container with the host Docker socket mounted
# (Docker Desktop), so cross starts its ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5 container on the host daemon.
# The lab is mounted read-only at /lab-ro and copied inside; /var/lib/rlab-cross is a folder in the Docker VM, emptied at
# the end. Writes out/cross_linux.txt.
set -u
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1 CRATES="tokio tokio-rustls rustls rcgen aws-lc-rs aws-lc-sys"
scripts/capture.sh cross_linux.txt bash -c '
  for i in rust:1.100.1 ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5; do echo "image $i $(docker image inspect --format "{{index .RepoDigests 0}}" $i)"; done
  docker info --format "host engine {{.ServerVersion}}, storage driver {{.Driver}}"
  docker run --rm -v /var/run/docker.sock:/var/run/docker.sock -v /var/lib/rlab-cross:/var/lib/rlab-cross \
    -v "$(pwd -W):/lab-ro:ro" rust:1.100.1 bash /lab-ro/scripts/cross_linux_inner.sh
  docker run --rm -v /var/lib:/h alpine:3 rmdir /h/rlab-cross
'
