#!/usr/bin/env bash
# T-74 lab: NestJS security, reliability and observability. Git Bash on Windows (or any bash) with Docker.
# Usage: bash run-lab.sh [smoke|build|probes|all]   (default: all)
# Prerequisite: npm install --ignore-scripts inside the node container (README, "How to run").
set -uo pipefail
export MSYS_NO_PATHCONV=1
HERE="$(cd "$(dirname "$0")" && pwd)"
LAB="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"
NET=e2-net
NODE_IMG=node:24.22.1-bookworm-slim
PG_IMG=postgres:18
OUT="$HERE/out"
mkdir -p "$OUT"

node_run() { docker run --rm --pull never --network $NET ${NODE_ENV_ARG:-} -e PGHOST=e2-pg -e NO_COLOR=1 -v "$LAB:/lab" -w /lab "$NODE_IMG" "$@"; }
header() { echo "# $(date -u +%FT%TZ) node image $(docker image inspect $NODE_IMG --format '{{index .RepoDigests 0}}'), pg image $(docker image inspect $PG_IMG --format '{{index .RepoDigests 0}}')"; }
infra_up() {
  docker network create $NET >/dev/null
  docker run -d --pull never --name e2-pg --network $NET -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=lab $PG_IMG >/dev/null
  until docker exec e2-pg psql -U postgres -d lab -tAc 'select 1' >/dev/null 2>&1; do sleep 1; done
}
infra_down() { docker rm -f -v e2-pg >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; }
build() { node_run npx tsc -p tsconfig.json > "$OUT/build.txt" 2>&1; echo "exit=$?" >> "$OUT/build.txt"; }
# probe <output name> <node arguments...>
probe() { local name=$1; shift; { header; echo "## node $*"; node_run node "$@"; echo "exit=$?"; } > "$OUT/$name.txt" 2>&1; }

steps=${*:-all}
trap infra_down EXIT
infra_up
for s in $steps; do
  case $s in
    smoke|all) build; probe probe-smoke dist/probe-smoke.js; cat "$OUT/probe-smoke.txt"; grep -q '^200 {"msg":"hello"}' "$OUT/probe-smoke.txt" || { echo "smoke failed"; exit 1; } ;;&
    build) build ;;&
    probes|all)
      for p in ${PROBES:-probe-web probe-throttle probe-auth probe-resilience probe-health}; do probe $p dist/$p.js; done
      NODE_ENV_ARG="-e NODE_ENV=production" probe probe-auth-production dist/probe-auth.js prod
      [ -z "${PROBES:-}" ] && probe otel-require --require ./dist/otel.js dist/otel-app.js
      [ -z "${PROBES:-}" ] && probe otel-loader --experimental-loader=@opentelemetry/instrumentation/hook.mjs --require ./dist/otel.js dist/otel-app.js ;;
  esac
done
