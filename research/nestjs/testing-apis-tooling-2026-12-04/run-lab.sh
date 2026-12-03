#!/usr/bin/env bash
# T-75 lab: NestJS testing (Jest, Vitest, supertest), OpenAPI and WebSockets. Git Bash on Windows (or any bash) with Docker.
# Usage: bash run-lab.sh [smoke|probes|tests|all]   (default: all)
# Prerequisite: npm install --ignore-scripts inside the node container (README, "How to run").
# No database and no network: every container runs with --network none.
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
LAB="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"
NODE_IMG=node:24.22.1-bookworm-slim
OUT="$HERE/out"
mkdir -p "$OUT"

node_run() { docker run --rm --pull never --name "e2-t75-$$-$RANDOM" --network none -e NO_COLOR=1 -e CI=1 -v "$LAB:/lab" -w /lab "$NODE_IMG" "$@"; }
header() { echo "# $(date -u +%FT%TZ) node image $(docker image inspect $NODE_IMG --format '{{index .RepoDigests 0}}')"; }
build() { node_run npx tsc -p tsconfig.json > "$OUT/build.txt" 2>&1; echo "exit=$?" >> "$OUT/build.txt"; }
# run <output name> <command...>
run() { local name=$1; shift; { header; echo "## $*"; node_run "$@"; echo "exit=$?"; } > "$OUT/$name.txt" 2>&1; }

steps=${*:-all}
for s in $steps; do
  case $s in
    smoke|all) build; run probe-smoke node dist/probe-smoke.js; cat "$OUT/probe-smoke.txt"; grep -q '^200 {"msg":"hello"}' "$OUT/probe-smoke.txt" || { echo "smoke failed"; exit 1; } ;;&
    probes|all) run probe-swagger node dist/probe-swagger.js; run probe-ws node dist/probe-ws.js ;;&
    tests|all)
      run test-jest-dist npx jest --ci --rootDir dist --testMatch '**/tests/*.spec.js'
      run test-jest-dist-vm-modules env NODE_OPTIONS=--experimental-vm-modules npx jest --ci --rootDir dist --testMatch '**/tests/*.spec.js'
      run test-vitest-dist npx vitest run --globals --dir dist
      run test-vitest-src npx vitest run --globals --dir src ;;
  esac
done
