#!/usr/bin/env bash
# testcontainers on Docker Desktop (Windows host): cold pull, warm start, removal on drop,
# TESTCONTAINERS_COMMAND=keep, and an unreachable DOCKER_HOST. Writes out/containers_testcontainers.txt.
# The first run pulls the module's default image (redis:5.0) only if it is not present yet.
set -u
cd "$(dirname "$0")/.."
export CARGO_TERM_COLOR=never CRATES="testcontainers testcontainers-modules bollard"
cargo +stable test -p containers-lab --no-run -q 2>/dev/null
scripts/capture.sh containers_testcontainers.txt bash -c '
  run() { cargo +stable test -q -p containers-lab --test redis -- --nocapture 2>&1 | grep -vE "^running|^$|^test result: ok. 0 passed"; }
  ids() { grep -o "container id: [0-9a-f]*" | cut -d" " -f3; }
  echo "== docker version (server)"; docker version --format "{{.Server.Version}} on {{.Server.Os}}/{{.Server.Arch}}"
  echo "== redis:5.0 present before run 1?"; docker image ls -q redis:5.0 | grep -q . && echo yes || echo no
  for i in 1 2 3; do
    echo "== run $i"; TIMEFORMAT="wall time (cargo test, built): %Rs"
    time out=$(run); echo "$out"
    id=$(echo "$out" | ids)
    echo "docker ps -a --filter id=$id after the test: $(docker ps -a -q --filter id=$id | wc -l) container(s)"
  done
  echo "== redis:5.0 after the runs"; docker image ls --digests --format "{{.Repository}}:{{.Tag}} {{.Digest}} {{.Size}}" redis:5.0
  echo "== TESTCONTAINERS_COMMAND=keep"
  out=$(TESTCONTAINERS_COMMAND=keep run); echo "$out"
  id=$(echo "$out" | ids)
  echo "docker ps -a --filter id=$id after the test:"; docker ps -a --filter id=$id --format "{{.Image}} {{.Status}}"
  docker rm -f $id >/dev/null && echo "removed it with docker rm -f"
  echo "== DOCKER_HOST=tcp://127.0.0.1:1 (nothing listens)"
  DOCKER_HOST=tcp://127.0.0.1:1 cargo +stable test -q -p containers-lab --test redis 2>&1 | grep -E "panicked|start the Redis|Error|error|test result|FAILED" | head -8
  echo "== DOCKER_HOST=npipe:////./pipe/no_such_pipe"
  DOCKER_HOST=npipe:////./pipe/no_such_pipe cargo +stable test -q -p containers-lab --test redis 2>&1 | grep -E "panicked|start the Redis|Error|error|test result|FAILED" | head -8
'
