#!/usr/bin/env bash
# The lab on linux/amd64 in the official rust:1.100.0 image, driven from the host with docker:
# 1. cargo fetch (network), then an offline build with --network none and SQLX_OFFLINE=true
#    (no database reachable at compile time: the macros read .sqlx);
# 2. the runtime behaviours of run-windows.ps1, with SIGTERM instead of Ctrl+C;
# 3. docker stop against the server as PID 1, with and without a SIGTERM handler.
# Usage (from any folder): bash run-linux.sh
# Needs: docker, the PostgreSQL container r1203-b2-t121-pg on network r1203-b2-t121-net, the
# schema from setup.sql. Creates volumes r1203-b2-t121-cargo and r1203-b2-t121-target and
# containers r1203-b2-t121-rs / -svc, and removes the containers at the end.
set -u
LAB="$(cd "$(dirname "$0")" && pwd)"
if command -v cygpath >/dev/null 2>&1; then HOSTLAB="$(cygpath -w "$LAB")"; export MSYS_NO_PATHCONV=1; else HOSTLAB="$LAB"; fi
IMG=rust:1.100.0
PG=r1203-b2-t121-pg; NET=r1203-b2-t121-net; RS=r1203-b2-t121-rs; SVC=r1203-b2-t121-svc
VOL_CARGO=r1203-b2-t121-cargo; VOL_TARGET=r1203-b2-t121-target
DBURL="postgres://lab:labpw@$PG:5432/lab"
BASE=http://127.0.0.1:3000
CURL_FMT='[HTTP %{http_code}]\n'

fmt_args() {   # arguments as typed: quoted when they contain a space
  local out=() a
  for a in "$@"; do case "$a" in *' '*) out+=("'$a'") ;; *) out+=("$a") ;; esac; done
  echo "${out[*]}"
}
curl_in() {   # curl inside the runtime container, printed as typed
  echo "\$ curl $(fmt_args "$@")"
  docker exec "$RS" curl -sS -w "$CURL_FMT" "$@" 2>&1
  echo "curl exit=$?"
}
curl_bg() {   # name, url: background curl inside the runtime container
  echo "\$ curl $2 &   (background: $1)"
  docker exec -d "$RS" sh -c "curl -sS -w '$CURL_FMT' '$2' > /tmp/$1.out 2>&1; echo \"curl exit=\$?\" >> /tmp/$1.out"
}
curl_bg_together() {   # url, name...: background curls started by one docker exec, so they start together
  local url=$1 cmd='' n; shift
  for n in "$@"; do
    echo "\$ curl $url &   (background: $n)"
    cmd="$cmd (curl -sS -w '$CURL_FMT' '$url' > /tmp/$n.out 2>&1; echo \"curl exit=\$?\" >> /tmp/$n.out) &"
  done
  docker exec -d "$RS" sh -c "$cmd wait"
}
curl_wait() {
  for _ in $(seq 1 200); do docker exec "$RS" grep -q '^curl exit=' "/tmp/$1.out" 2>/dev/null && break; sleep 0.1; done
  echo "-- background request $1:"; docker exec "$RS" cat "/tmp/$1.out"
}
start_server() {   # name, VAR=value...
  local name=$1; shift
  echo "\$ $* async-http-lab   (server '$name')" | sed 's/^\$  /$ /'
  docker exec -d "$RS" sh -c "echo \$\$ > /tmp/server.pid; exec env $* /target/debug/async-http-lab > /tmp/$name.log 2>&1"
  for _ in $(seq 1 100); do docker exec "$RS" grep -q 'listening on' "/tmp/$name.log" 2>/dev/null && break; sleep 0.1; done
}
signal_server() {
  echo '$ kill -TERM <server pid>'
  docker exec "$RS" sh -c 'kill -TERM "$(cat /tmp/server.pid)"'
}
wait_server() {
  for _ in $(seq 1 200); do docker exec "$RS" sh -c 'kill -0 "$(cat /tmp/server.pid)" 2>/dev/null' || break; sleep 0.1; done
}
stop_server() { signal_server; wait_server; }
server_log() { echo "-- server log ($1)"; docker exec "$RS" cat "/tmp/$1.log"; }
pg_activity() {
  echo "\$ psql -c \"SELECT pid, state, wait_event, query FROM pg_stat_activity WHERE application_name = 'async-http-lab'\""
  docker exec "$PG" psql -U lab -d lab -c "SELECT pid, state, wait_event, query FROM pg_stat_activity WHERE application_name = 'async-http-lab' ORDER BY pid"
}

echo "# host: $(uname -s) $(uname -m); docker $(docker version --format '{{.Server.Version}}') ($(docker version --format '{{.Server.Os}}/{{.Server.Arch}}'))"
echo "# image: $IMG $(docker image inspect "$IMG" --format '{{index .RepoDigests 0}} {{.Os}}/{{.Architecture}}')"
echo "start $(date -u +%Y-%m-%dT%H:%M:%SZ)"
docker rm -f "$RS" "$SVC" >/dev/null 2>&1

echo
echo '== 0. Build: cargo fetch with network, then cargo build --offline in a container with --network none'
docker run --rm -v "$VOL_CARGO:/usr/local/cargo/registry" -v "$HOSTLAB:/lab:ro" "$IMG" \
  cargo fetch -q --locked --manifest-path /lab/Cargo.toml
echo "cargo fetch exit=$?"
echo '$ docker run --network none -e SQLX_OFFLINE=true ... rust:1.100.0 cargo build --offline --locked'
docker run --rm --network none -e SQLX_OFFLINE=true -e CARGO_TARGET_DIR=/target -e CARGO_TERM_COLOR=never \
  -v "$VOL_CARGO:/usr/local/cargo/registry" -v "$VOL_TARGET:/target" -v "$HOSTLAB:/lab:ro" -w /lab "$IMG" \
  sh -c 'rustc -V; cargo -V; cargo build -q --offline --locked; echo "cargo build exit=$?"; ls /target/debug/async-http-lab'
echo '$ the same container, a query! that is not in .sqlx (--features new-query)'
docker run --rm --network none -e SQLX_OFFLINE=true -e CARGO_TARGET_DIR=/target -e CARGO_TERM_COLOR=never \
  -v "$VOL_CARGO:/usr/local/cargo/registry" -v "$VOL_TARGET:/target" -v "$HOSTLAB:/lab:ro" -w /lab "$IMG" \
  sh -c 'cargo build -q --offline --locked --features new-query 2>&1; echo "cargo build exit=$?"'

docker run -d --init --name "$RS" --network "$NET" -e DATABASE_URL="$DBURL" -v "$VOL_TARGET:/target" "$IMG" sleep infinity >/dev/null
docker exec "$RS" sh -c 'head -c 500 /dev/zero > /tmp/body-500.bin; head -c 2000 /dev/zero > /tmp/body-2000.bin'

echo
echo '== 1. Request timeout and body limit (tower_http TimeoutLayer, RequestBodyLimitLayer)'
start_server limits REQUEST_TIMEOUT_MS=1000 BODY_LIMIT=1024
curl_in "$BASE/slow/200"
curl_in -i "$BASE/slow/3000"
curl_in -X POST --data-binary @/tmp/body-500.bin "$BASE/upload"
curl_in -i -X POST --data-binary @/tmp/body-2000.bin "$BASE/upload"
curl_in -i -X POST -H 'Transfer-Encoding: chunked' --data-binary @/tmp/body-2000.bin "$BASE/upload"
stop_server; server_log limits

echo
echo '== 2. A blocking handler against spawn_blocking, on a runtime with one worker thread'
start_server blocking WORKERS=1
curl_bg block "$BASE/block/2000"; sleep 0.5; curl_in "$BASE/health"; curl_wait block
curl_bg spawn-blocking "$BASE/spawn-blocking/2000"; sleep 0.5; curl_in "$BASE/health"; curl_wait spawn-blocking
stop_server; server_log blocking

echo
echo '== 3. Pool exhausted: max_connections=2, acquire_timeout=1 s, three requests that each hold a connection for 3 s'
start_server pool POOL_MAX=2 ACQUIRE_TIMEOUT_MS=1000 REQUEST_TIMEOUT_MS=10000
curl_bg_together "$BASE/db/sleep/3" db-a db-b db-c
curl_wait db-a; curl_wait db-b; curl_wait db-c
curl_in "$BASE/db/stats"
stop_server; server_log pool

echo
echo '== 4a. Request cancelled by the timeout layer mid-query: max_connections=1, request timeout 2 s, pg_sleep(8)'
start_server cancel-timeout POOL_MAX=1 ACQUIRE_TIMEOUT_MS=1000 REQUEST_TIMEOUT_MS=2000
curl_in "$BASE/db/sleep/8"
pg_activity
curl_in "$BASE/db/stats"
curl_in "$BASE/db/sleep/0"
echo '(waiting 6 s for pg_sleep(8) to end on the server)'; sleep 6
pg_activity
curl_in "$BASE/db/stats"
curl_in "$BASE/db/sleep/0"
stop_server; server_log cancel-timeout

echo
echo '== 4b. Client disconnects mid-query (curl --max-time 1), pg_sleep(6)'
start_server cancel-disconnect POOL_MAX=1 ACQUIRE_TIMEOUT_MS=1000 REQUEST_TIMEOUT_MS=10000
curl_in --max-time 1 "$BASE/db/sleep/6"
sleep 0.3
pg_activity
curl_in "$BASE/db/stats"
echo '(waiting 6 s for pg_sleep(6) to end on the server)'; sleep 6
pg_activity
curl_in "$BASE/db/stats"
stop_server; server_log cancel-disconnect

echo
echo '== 4c. The fix: statement_timeout 1.5 s sent as a connection startup parameter, request timeout 5 s, pg_sleep(8)'
start_server statement-timeout POOL_MAX=1 ACQUIRE_TIMEOUT_MS=1000 REQUEST_TIMEOUT_MS=5000 STATEMENT_TIMEOUT_MS=1500
curl_in "$BASE/db/sleep/8"
pg_activity
curl_in "$BASE/db/stats"
curl_in "$BASE/db/sleep/0"
stop_server; server_log statement-timeout

echo
echo '== 5. Graceful shutdown: SIGTERM while GET /slow/3000 is in flight, then a new request'
start_server graceful
curl_bg in-flight "$BASE/slow/3000"; sleep 0.7
signal_server; sleep 0.5
curl_in "$BASE/health"
curl_wait in-flight
wait_server; server_log graceful

echo
echo '== 5c. Graceful shutdown with a request longer than the request timeout (2 s): GET /slow/6000'
start_server graceful-timeout REQUEST_TIMEOUT_MS=2000
curl_bg in-flight-3 "$BASE/slow/6000"; sleep 0.7
stop_server; server_log graceful-timeout
curl_wait in-flight-3

echo
echo '== 6. Compile-time checked query against runtime queries'
start_server queries
for p in users/1 users/2 users/99 runtime/users/2 runtime/bad-column runtime/bad-type/1 runtime/bad-type/2; do curl_in "$BASE/$p"; done
stop_server; server_log queries

echo
echo '== 7. docker stop: the server is PID 1 of its container, with a SIGTERM handler'
docker run -d --name "$SVC" --network "$NET" -e DATABASE_URL="$DBURL" -e LISTEN=0.0.0.0:3000 \
  -v "$VOL_TARGET:/target:ro" "$IMG" /target/debug/async-http-lab >/dev/null
sleep 2
curl_bg in-flight-svc "http://$SVC:3000/slow/3000"; sleep 0.7
echo "\$ docker stop -t 10 $SVC"; docker stop -t 10 "$SVC" >/dev/null
echo "exit code: $(docker inspect "$SVC" --format '{{.State.ExitCode}}')"
curl_wait in-flight-svc
echo "-- docker logs $SVC"; docker logs "$SVC"
docker rm "$SVC" >/dev/null

echo
echo '== 8. docker stop: the same, with only a Ctrl+C (SIGINT) handler (ONLY_CTRL_C=1), grace period 3 s'
docker run -d --name "$SVC" --network "$NET" -e DATABASE_URL="$DBURL" -e LISTEN=0.0.0.0:3000 -e ONLY_CTRL_C=1 \
  -v "$VOL_TARGET:/target:ro" "$IMG" /target/debug/async-http-lab >/dev/null
sleep 2
curl_bg in-flight-svc2 "http://$SVC:3000/slow/6000"; sleep 0.7
echo "\$ docker stop -t 3 $SVC"; docker stop -t 3 "$SVC" >/dev/null
echo "exit code: $(docker inspect "$SVC" --format '{{.State.ExitCode}}')"
curl_wait in-flight-svc2
echo "-- docker logs $SVC"; docker logs "$SVC"
docker rm "$SVC" >/dev/null

docker rm -f "$RS" >/dev/null
echo
echo "end $(date -u +%Y-%m-%dT%H:%M:%SZ)"
