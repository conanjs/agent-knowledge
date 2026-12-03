#!/usr/bin/env bash
# Runs every probe of this lab in node:24.22.1-bookworm-slim, one container per probe, output to out/<probe>.txt.
# Usage (Git Bash on Windows or any bash with Docker): bash run-lab.sh [probe ...]
# Prerequisite: the install step in README.md (npm install, npx tsc) has been run.
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
LAB="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"
IMG=node:24.22.1-bookworm-slim
PROBES=${*:-dynamic-modules module-ref-lazy discovery context-decorators interceptors-serialization routes}
mkdir -p "$HERE/out"
for p in $PROBES; do
  { echo "# image $IMG@$(docker image inspect $IMG --format '{{index .RepoDigests 0}}' | sed 's/.*@//') | $(date -u +%FT%TZ)"
    timeout 120 docker run --rm --name e1-t69-$p -v "$LAB:/lab" -w /lab $IMG node dist/$p.js 2>&1
    echo "exit=$?"; } > "$HERE/out/$p.txt"
done
