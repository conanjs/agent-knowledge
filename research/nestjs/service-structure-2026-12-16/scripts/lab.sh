#!/usr/bin/env bash
# Entry point of the lab. Run from the lab folder in Git Bash:  bash scripts/lab.sh <part>
# Parts: install up structure rules edges messaging config tests nest-cli down
# Every Docker object it creates is named nsvc-*; every port is on 127.0.0.1 inside 56550-56599.
set -euo pipefail
cd "$(dirname "$0")/.."
part=${1:?part}
out() { bash "scripts/run-$1.sh" 2>&1 | bash scripts/clean.sh > "out/$1.txt"; echo "out/$1.txt: $(wc -l < "out/$1.txt") lines"; }
case "$part" in
install) # offline: needs the pnpm store to hold every package of pnpm-lock.yaml (drop --offline here the first time)
  { pnpm install --frozen-lockfile --offline 2>&1; echo "[exit $?]"; } | bash scripts/clean.sh | grep -v "^Progress" > out/install.txt; tail -12 out/install.txt ;;
up)
  docker rm -f -v nsvc-postgres nsvc-redis >/dev/null 2>&1 || true
  docker run -d --name nsvc-postgres -p 127.0.0.1:56550:5432 -e POSTGRES_PASSWORD=lab-only-password -e POSTGRES_DB=shop postgres:17 >/dev/null
  docker run -d --name nsvc-redis -p 127.0.0.1:56551:6379 redis:8 >/dev/null
  until [ "$(docker logs nsvc-postgres 2>&1 | grep -c 'ready to accept connections')" -ge 2 ]; do sleep 1; done
  until docker exec nsvc-redis redis-cli ping 2>/dev/null | grep -q PONG; do sleep 1; done
  docker exec nsvc-postgres psql -U postgres -d shop -tAc 'select version()'; docker exec nsvc-redis redis-cli info server | grep redis_version ;;
down) docker rm -f -v nsvc-postgres nsvc-redis ;;
structure|rules|edges|messaging|config|tests|nest-cli) out "$part" ;;
*) echo "unknown part: $part" >&2; exit 2 ;;
esac
