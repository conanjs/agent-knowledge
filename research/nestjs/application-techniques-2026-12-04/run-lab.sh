#!/usr/bin/env bash
# Runs every probe of this lab in node:24.22.1-bookworm-slim, one container per run, output to out/<name>.txt.
# Usage (Git Bash on Windows or any bash with Docker): bash run-lab.sh [probe ...]
# Prerequisite: the install step in README.md (npm install, npx tsc) has been run.
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
LAB="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"
IMG=node:24.22.1-bookworm-slim
DIGEST=$(docker image inspect $IMG --format '{{index .RepoDigests 0}}' | sed 's/.*@//')
mkdir -p "$HERE/out"
# run <output name> <docker run options...> -- <node args...>
run() {
  local name=$1; shift
  local opts=(); while [ "$1" != "--" ]; do opts+=("$1"); shift; done; shift
  { echo "# image $IMG@$DIGEST | $(date -u +%FT%TZ) | docker run ${opts[*]} node $*"
    timeout 120 docker run --rm --name e1-t70-$name "${opts[@]}" -v "$LAB:/lab" -w /lab $IMG node "$@" 2>&1
    echo "exit=$?"; } > "$HERE/out/$name.txt"
}
for p in ${*:-config logger events cqrs http-client upload i18n}; do
  case $p in
    config)
      run config-valid -e PORT=8080 -e DB_URL=https://db.example.test -e EXTRA=kept -- dist/config.js valid
      run config-invalid -e PORT=abc -- dist/config.js invalid
      run config-namespaces -e DB_HOST=db.internal.test -- dist/config.js namespaces
      run config-envfile -e PORT=2222 -- dist/config.js envfile ;;
    *) run $p -- dist/$p.js ;;
  esac
done
