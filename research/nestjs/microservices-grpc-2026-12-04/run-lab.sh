#!/usr/bin/env bash
# Runs the probes of this lab in node:24.22.1-bookworm-slim, one container per probe, output to out/<probe>.txt.
# The NATS probe uses a nats:2.15.3 container on the Docker network e1-t72-net; everything is removed at the end.
# Usage (Git Bash on Windows or any bash with Docker): bash run-lab.sh [probe ...]
# Prerequisite: the install step in README.md (npm install, npx tsc) has been run.
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
LAB="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"
IMG=node:24.22.1-bookworm-slim
NATS_IMG=nats:2.15.3
NET=e1-t72-net
digest() { docker image inspect "$1" --format '{{index .RepoDigests 0}}' | sed 's/.*@//'; }
mkdir -p "$HERE/out"
docker network create $NET >/dev/null
docker run -d --pull never --name e1-t72-nats --network $NET --network-alias nats $NATS_IMG >/dev/null
sleep 2
for p in ${*:-tcp-pipeline hybrid grpc nats}; do
  { echo "# image $IMG@$(digest $IMG) | nats $NATS_IMG@$(digest $NATS_IMG) | $(date -u +%FT%TZ)"
    [ "$p" = nats ] && echo "# nats server: $(docker logs e1-t72-nats 2>&1 | grep -m1 -o 'Version:.*')"
    timeout 120 docker run --rm --name e1-t72-probe-$p --network $NET -v "$LAB:/lab" -w /lab $IMG node dist/$p.js 2>&1
    echo "exit=$?"; } > "$HERE/out/$p.txt"
done
docker rm -f e1-t72-nats >/dev/null
docker network rm $NET >/dev/null
