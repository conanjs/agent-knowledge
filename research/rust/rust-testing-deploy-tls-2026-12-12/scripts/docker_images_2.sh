#!/usr/bin/env bash
# The base images the 2026-12-13 follow-up pulled: digest, size and platform as `docker image inspect` reports them.
set -u
cd "$(dirname "$0")/.."
export MSYS_NO_PATHCONV=1
scripts/capture.sh docker_images_2.txt bash -c 'docker version --format "{{.Server.Platform.Name}}, engine {{.Server.Version}} ({{.Server.Os}}/{{.Server.Arch}})"
for i in rust:1.100.1 rust:1.100.1-alpine lukemathwalker/cargo-chef:0.1.78-rust-1.100.1 gcr.io/distroless/cc-debian13:nonroot gcr.io/distroless/static-debian13:nonroot redis:5.0 ghcr.io/cross-rs/aarch64-unknown-linux-gnu:0.2.5; do
  docker image inspect --format "$i  {{index .RepoDigests 0}}  {{.Size}} bytes  {{.Os}}/{{.Architecture}}" $i
done
echo "== operating system of the build images"
for i in rust:1.100.1 rust:1.100.1-alpine lukemathwalker/cargo-chef:0.1.78-rust-1.100.1; do echo "$i: $(docker run --rm $i grep PRETTY_NAME /etc/os-release)"; done'
