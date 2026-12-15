#!/bin/sh
# Part D: the scenarios that need PostgreSQL and Redis. The container joins
# the internal Docker network gsvc-net (no route outside); DATABASE_URL and
# REDIS_ADDR point at the gsvc-postgres and gsvc-redis containers. GOPROXY=off.
. /lab/scripts/lib.sh
export GOPROXY=off
mkdir -p /tmp/work /tmp/bin && cp -r /lab/shop /tmp/work/shop && cd /tmp/work/shop
go version
go build -o /tmp/bin/ ./cmd/...
B=/tmp/bin
# W: the worker with the settings every run here shares
W="env BUS_KIND=redis WORKER_RELAY_INTERVAL=100ms REDIS_BLOCK=200ms $B/worker"
run "$B/shopdemo versions"

section "D1 transaction passed explicitly against transaction in context (re-run of the previous lab's scenario)"
run "$B/shopdemo tx"

section "D2 WebSocket: a slow client, Shutdown, two replicas"
run "$B/shopdemo ws"

section "D3 dual write, then the outbox"
run "$B/shopdemo dualwrite"

section "D4 Redis Pub/Sub against a Stream with a consumer group"
run "$B/shopdemo redis"

section "D5 outbox relay killed between publish and mark-as-sent; a naive and an idempotent consumer"
run "$B/shopdemo seed 1"
run "WORKER_ROLES=relay WORKER_LAB_KILL_AFTER_PUBLISH=1 $W"
run "$B/shopdemo state"
run "WORKER_ROLES=relay WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
run "$B/shopdemo state"
echo "# consumer group inventory-naive: every delivery counts"
run "WORKER_ROLES=consumer WORKER_GROUP=inventory-naive WORKER_LAB_NAIVE=1 WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
run "$B/shopdemo state"
run "$B/shopdemo clear-sales"
echo "# consumer group inventory: the event ID is recorded in the same transaction as the change"
run "WORKER_ROLES=consumer WORKER_GROUP=inventory WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
run "$B/shopdemo state"

section "D6 Redis Stream: the consumer is killed after the database commit, before XACK"
run "$B/shopdemo seed 3"
run "WORKER_ROLES=relay WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
run "WORKER_ROLES=consumer WORKER_LAB_KILL_BEFORE_ACK=1 $W"
run "$B/shopdemo state"
run "WORKER_ROLES=consumer WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
run "$B/shopdemo state"

section "D7 one request through both binaries: cmd/api, then cmd/worker"
$B/shopdemo seed 0 >/dev/null
PROVIDER_ADDR=127.0.0.1:9090 $B/shopdemo provider > /tmp/provider.out 2>&1 &
ppid=$!
env HTTP_ADDR=127.0.0.1:8080 PAYMENTS_PROVIDER_URL=http://127.0.0.1:9090 PAYMENTS_API_KEY=lab-only-api-key \
  $B/api > /tmp/api.out 2> /tmp/api.err &
apid=$!
WORKER_ROLES=relay,consumer $W > /tmp/worker.out 2>&1 &
wpid=$!
sleep 1
cat /tmp/provider.out /tmp/api.out
run "API_URL=http://127.0.0.1:8080 $B/shopdemo e2e"
P='curl -s -w " -> %{http_code}\n" -X POST -H "Content-Type: application/json" http://127.0.0.1:8080/orders -d'
echo "# three more requests: over the payment limit, more than the stock, invalid"
run "$P '{\"sku\":\"pen\",\"qty\":7,\"unit_cents\":150}'"
run "$P '{\"sku\":\"pen\",\"qty\":20,\"unit_cents\":10}'"
run "$P '{\"sku\":\"pen\",\"qty\":0,\"unit_cents\":150}'"
run "$B/shopdemo state"
kill -TERM $apid $wpid; wait $apid; echo "api exit status: $?"; wait $wpid; echo "worker exit status: $?"; kill $ppid
echo "# api stdout:"; cat /tmp/api.out
echo "# api stderr (one JSON log line; the time and the two secrets are the parts to look at):"; cat /tmp/api.err
echo "# worker stdout:"; cat /tmp/worker.out

section "D8 scheduled job in cmd/worker: a ticker that calls a facade, stopped by SIGTERM"
WORKER_ROLES=jobs WORKER_JOB_INTERVAL=200ms WORKER_LOW_STOCK=6 $W > /tmp/jobs.out 2>&1 &
jpid=$!
sleep 1.1; kill -TERM $jpid; wait $jpid; echo "worker exit status: $?"
cat /tmp/jobs.out

section "D9 an external call inside a database transaction: pool of 2, six orders at once"
run "$B/shopdemo pool"
