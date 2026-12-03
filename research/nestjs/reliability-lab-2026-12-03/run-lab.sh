#!/usr/bin/env bash
# Runs the reliability lab: two app instances (containers app-a and app-b) per package and store,
# PostgreSQL and Redis containers, all on one Docker network; the driver runs in a container too.
# Usage: bash run-lab.sh [locks|idem|outbox ...]    (default: all three)
# Prerequisite: npm install && npx tsc -p tsconfig.json in this folder.
set -uo pipefail
export MSYS_NO_PATHCONV=1

HERE="$(cd "$(dirname "$0")" && pwd)"
LAB="$(cd "$HERE" && (pwd -W 2>/dev/null || pwd))"   # a Windows path under Git Bash, for docker -v
P=r1203-w3-t73
NET=$P-net
NODE_IMG=node:24.22.1-bookworm-slim
PG_IMG=postgres:18.3
REDIS_IMG=redis:8.12.0
OUT="$HERE/out/linux-amd64"
mkdir -p "$OUT"

digest() { docker image inspect "$1" --format '{{index .RepoDigests 0}}' | sed 's/.*@//'; }
NODE_DIGEST=$(digest $NODE_IMG); PG_DIGEST=$(digest $PG_IMG); REDIS_DIGEST=$(digest $REDIS_IMG)

infra_up() {
  docker network create $NET >/dev/null
  docker run -d --name $P-pg --network $NET --network-alias pg -e POSTGRES_PASSWORD=lab -e POSTGRES_DB=lab $PG_IMG >/dev/null
  docker run -d --name $P-redis --network $NET --network-alias redis $REDIS_IMG >/dev/null
  until docker exec $P-pg pg_isready -U postgres -d lab -q; do sleep 1; done
  until docker exec $P-pg psql -U postgres -d lab -tAc 'select 1' >/dev/null 2>&1; do sleep 1; done
  until [ "$(docker exec $P-redis redis-cli ping 2>/dev/null)" = PONG ]; do sleep 1; done
}
infra_down() {
  docker rm -f $P-a $P-b $P-drv $P-pg $P-redis >/dev/null 2>&1
  docker network rm $NET >/dev/null 2>&1
}
reset_stores() {
  docker exec -i $P-pg psql -U postgres -d lab -v ON_ERROR_STOP=1 -q -c "SET client_min_messages = warning" -f - < "$HERE/schema.sql"
  docker exec $P-redis redis-cli FLUSHALL >/dev/null
}
# app_up <instance> <feature> <store> [docker run options...]
app_up() {
  local i=$1 f=$2 s=$3; shift 3
  docker run -d --name $P-$i --network $NET --network-alias app-$i -e NO_COLOR=1 -e INSTANCE=$i -e FEATURE=$f -e STORE=$s "$@" \
    -v "$LAB:/lab" -w /lab $NODE_IMG node dist/main.js >/dev/null
}
# apps_down <log prefix>: SIGTERM both (graceful shutdown hooks), keep their logs
apps_down() {
  for i in a b; do
    docker stop -t 20 $P-$i >/dev/null 2>&1
    docker logs $P-$i > "$OUT/$1-$i.log" 2>&1
    docker rm $P-$i >/dev/null 2>&1
  done
}
drv() { docker run --rm --name $P-drv --network $NET -v "$LAB:/lab" -w /lab $NODE_IMG node dist/driver.js "$@"; }
# step <file> <driver args...>: one driver step, appended to the output file with its command
step() {
  local file=$1; shift
  echo "## driver: node dist/driver.js $*" >> "$file"
  drv "$@" 2>&1 | tee -a "$file"
  echo "exit=${PIPESTATUS[0]}" >> "$file"
}
header() {
  local file=$1 feature=$2 store=$3
  {
    echo "# Windows 11 x64 host, Docker linux/amd64; $NODE_IMG (sha256 ${NODE_DIGEST#sha256:}), $PG_IMG (${PG_DIGEST}), $REDIS_IMG (${REDIS_DIGEST}); $(date -u +%Y-%m-%dT%H:%M:%SZ)"
    echo "# FEATURE=$feature STORE=$store; two app instances app-a and app-b: node dist/main.js; versions: $(node -e "const l=require('$LAB/package-lock.json').packages;console.log(['@nestjs/core','@nestjs/locks','@nestjs/idempotency','@nestjs/outbox','@nestjs/schedule','@nestjs/typeorm','typeorm','pg','ioredis'].map(n=>n+' '+l['node_modules/'+n].version).join(', '))")"
  } > "$file"
}
# wait_hung <message id>: the instance that hung while publishing it
wait_hung() {
  local v=""
  for _ in $(seq 1 200); do
    v=$(docker exec $P-redis redis-cli GET "lab:hung:$1" | tr -d '\r')
    [ -n "$v" ] && { echo "$v"; return 0; }
    sleep 0.1
  done
  return 1
}

run_locks() {
  local s=$1 file="$OUT/locks-$1.txt"
  reset_stores
  header "$file" locks "$s"
  app_up a locks "$s" -e LOCK_TTL=3s -e LOG_LEVELS=log,warn,error,debug
  app_up b locks "$s" -e LOCK_TTL=3s -e LOG_LEVELS=log,warn,error,debug
  step "$file" wait-up locks
  step "$file" locks-cron 8
  step "$file" locks-contend 5 10 500
  step "$file" locks-wait 5 100
  if [ "$s" != memory ]; then
    step "$file" locks-acquire
    local owner survivor
    owner=$(drv locks-owner | tee -a "$file" | sed -n 's/^OWNER=//p')
    survivor=$([ "$owner" = a ] && echo b || echo a)
    echo "## docker kill $P-$owner (SIGKILL: no shutdown hooks)" | tee -a "$file"
    docker kill $P-$owner >/dev/null
    step "$file" locks-handover "$owner" "$survivor"
    echo "## docker start $P-$owner" | tee -a "$file"
    docker start $P-$owner >/dev/null
    step "$file" wait-one "$owner" locks
    step "$file" locks-sticky "$owner"
    echo "## locks table at the end" >> "$file"
    if [ "$s" = pg ]; then
      docker exec $P-pg psql -U postgres -d lab -c "SELECT key, owner IS NOT NULL AS held, fencing_token FROM locks ORDER BY key" >> "$file"
    else
      docker exec $P-redis redis-cli --scan --pattern 'locks:*' | sort | while read -r k; do echo "$k $(docker exec $P-redis redis-cli TYPE "$k")"; done >> "$file"
      echo "locks:fencing-token = $(docker exec $P-redis redis-cli GET locks:fencing-token)" >> "$file"
    fi
  fi
  apps_down "locks-$s"
}

run_idem() {
  local s=$1 file="$OUT/idem-$1.txt"
  reset_stores
  header "$file" idem "$s"
  app_up a idem "$s" -e HANDLER_MS=1000
  app_up b idem "$s" -e HANDLER_MS=1000
  step "$file" wait-up idem
  step "$file" idem-all 1000
  if [ "$s" = pg ]; then
    echo "## idempotency_keys at the end" >> "$file"
    docker exec $P-pg psql -U postgres -d lab -c "SELECT left(key, 20) AS key, owner IS NULL AS completed, response->>'status' AS status FROM idempotency_keys ORDER BY key" >> "$file"
  elif [ "$s" = redis ]; then
    echo "## idem:* hashes at the end" >> "$file"
    docker exec $P-redis redis-cli --scan --pattern 'idem:*' | sort | while read -r k; do echo "$k state=$(docker exec $P-redis redis-cli HGET "$k" state)"; done >> "$file"
  fi
  apps_down "idem-$s"
}

run_outbox() {
  local s=$1 file="$OUT/outbox-$1.txt"
  reset_stores
  header "$file" outbox "$s"
  app_up a outbox "$s"
  app_up b outbox "$s"
  step "$file" wait-up outbox
  step "$file" outbox-load 20
  step "$file" outbox-rollback 5
  if [ "$s" = pg ]; then
    local mode msg hung victim survivor
    for mode in before after; do
      msg=$(drv outbox-kill-start $mode a | tee -a "$file" | sed -n 's/^MESSAGE=//p')
      hung=$(wait_hung "$msg") || { echo "no instance hung on $msg" | tee -a "$file"; break; }
      victim=${hung%%:*}
      echo "## lab:hung:$msg = $hung; docker kill $P-$victim (SIGKILL while its relay holds the lease)" | tee -a "$file"
      docker kill $P-$victim >/dev/null
      step "$file" outbox-kill-check "$msg" "$victim"
      echo "## docker start $P-$victim" | tee -a "$file"
      docker start $P-$victim >/dev/null
      step "$file" wait-one "$victim" outbox
    done
    survivor=$([ "${victim:-a}" = a ] && echo b || echo a)
    step "$file" outbox-consume "$survivor"
  fi
  apps_down "outbox-$s"
}

FEATURES=("$@"); [ ${#FEATURES[@]} -eq 0 ] && FEATURES=(locks idem outbox)
infra_down
infra_up
docker exec $P-pg psql -U postgres -d lab -tAc 'select version()' > "$OUT/versions.txt"
docker exec $P-redis redis-server --version >> "$OUT/versions.txt"
for f in "${FEATURES[@]}"; do
  case $f in
    locks) for s in memory pg redis; do run_locks $s; done ;;
    idem) for s in memory pg redis; do run_idem $s; done ;;
    outbox) for s in memory pg; do run_outbox $s; done ;;
  esac
done
infra_down
