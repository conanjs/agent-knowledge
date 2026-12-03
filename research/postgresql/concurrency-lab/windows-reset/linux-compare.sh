#!/usr/bin/env bash
# T-157: the probe against the same PostgreSQL versions in Linux containers (Docker Desktop, linux/amd64).
# Client 1: node in a Linux container that shares the server container's network namespace (Linux to Linux, loopback).
# Client 2: node on the host through the published port; on Windows, Docker Desktop's port forwarder sits in between
#           (the set-up of the 2026-12-02 x86-64 re-run).
# Needs `npm install` in the parent folder (pg 8.22.0). usage: bash linux-compare.sh   (Bash, also Git Bash)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
if command -v cygpath >/dev/null 2>&1; then
  export MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL='*'
  hostpath() { cygpath -m "$1"; }
else
  hostpath() { printf '%s\n' "$1"; }
fi
lab=$(hostpath "$here/..")
node_img=node:24.22.1-bookworm-slim@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c
port=56599 # one server at a time
for spec in 16.13:postgres:16.13 17.12:postgres:17.12 18.3:postgres:18.3 \
    18.7:postgres@sha256:64c8b0d31e4ab6ea665e8426ea406a94bf52de3c05b3a4a8bf713704eefa9328 19.0:postgres:19.0; do
  v=${spec%%:*}; img=${spec#*:}
  name=r1203-w1-java-pg-pg${v//./}
  docker run -d --name "$name" -p "127.0.0.1:$port:5432" -e POSTGRES_HOST_AUTH_METHOD=trust "$img" >/dev/null
  # The image's entrypoint runs a temporary server for initdb, stops it, then starts the real one: wait for the
  # "ready" line that follows "PostgreSQL init process complete".
  until docker logs "$name" 2>&1 | sed -n '/init process complete/,$p' | grep -q 'ready to accept connections'; do
    sleep 0.2
  done
  echo "## $v image $img $(docker image inspect "$img" --format '{{index .RepoDigests 0}}')"
  docker run --rm --name "$name-node" --network "container:$name" -v "$lab:/lab:ro" -w /lab/windows-reset "$node_img" \
    node probe.mjs 127.0.0.1 5432 "linux-$v" stmt,idle,idle-busy,session,terminate,txn 1 --debug-log
  docker run --rm --name "$name-node" --network "container:$name" -v "$lab:/lab:ro" -w /lab/windows-reset "$node_img" \
    node probe.mjs 127.0.0.1 5432 "linux-$v" idle,idle-busy,txn 5
  (cd "$here" && node probe.mjs 127.0.0.1 "$port" "host-to-container-$v" stmt,idle,idle-busy,terminate 1)
  docker logs "$name" > "$here/out/linux-serverlog-$v.txt" 2>&1
  docker rm -fv "$name" >/dev/null
done
