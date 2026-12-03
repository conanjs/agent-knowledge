#!/usr/bin/env bash
# T-71 lab: NestJS data integrations and caching. Git Bash on Windows (or any bash) with Docker.
# Usage: bash run-lab.sh [smoke|generate|build|probes|all]   (default: all = smoke, generate, build, probes)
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

node_run() { docker run --rm --pull never --network "${NODE_NET:-$NET}" -e PGHOST=e2-pg -v "$LAB:/lab" -w /lab "$NODE_IMG" "$@"; }
header() {
  echo "# $(date -u +%FT%TZ) node image $(docker image inspect $NODE_IMG --format '{{index .RepoDigests 0}}'), pg image $(docker image inspect $PG_IMG --format '{{index .RepoDigests 0}}')"
}
infra_up() {
  docker network create $NET >/dev/null
  docker run -d --pull never --name e2-pg --network $NET -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=lab $PG_IMG >/dev/null
  until docker exec e2-pg psql -U postgres -d lab -tAc 'select 1' >/dev/null 2>&1; do sleep 1; done
  docker exec e2-pg psql -U postgres -d lab -qc 'create database lab_analytics' -c 'create database lab_empty'
}
infra_down() { docker rm -f -v e2-pg >/dev/null 2>&1; docker network rm $NET >/dev/null 2>&1; }

build() { node_run npx tsc -p tsconfig.json > "$OUT/build.txt" 2>&1; echo "exit=$?" >> "$OUT/build.txt"; }
probe() { { header; echo "## node dist/$1.js"; node_run node "dist/$1.js"; echo "exit=$?"; } > "$OUT/$1.txt" 2>&1; }

steps=${*:-all}
trap infra_down EXIT
infra_up
for s in $steps; do
  case $s in
    smoke|all) build; probe probe-smoke; cat "$OUT/probe-smoke.txt"; grep -q '^200 {"msg":"hello"}' "$OUT/probe-smoke.txt" || { echo "smoke failed"; exit 1; } ;;&
    generate|all)
      # Prisma Client generation with no network at all: any attempt to download an engine fails instead of downloading
      # Prisma 7.10.1 generate fetches a schema-engine binary from binaries.prisma.sh (out/prisma-generate.txt), so probe-prisma is not run (not-run/)
      { header; echo "## docker run --network none ... npx prisma generate"; NODE_NET=none node_run npx prisma generate; echo "exit=$?"; } > "$OUT/prisma-generate.txt" 2>&1 ;;&
    build|all) build ;;&
    probes|all) for p in probe-typeorm probe-drizzle probe-cache; do probe $p; done ;;
  esac
done
