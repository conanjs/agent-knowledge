#!/bin/sh
# Review rerun of D6 (Redis Stream: the consumer is killed after the database
# commit, before XACK), cut in two steps so that the host can ask redis-cli for
# the group's pending list between them. The original D6 in run-db.sh did not
# query the pending list. Same commands as D6 otherwise.
#
# Host side (Git Bash), with gsvc-postgres and gsvc-redis started on the internal
# network gsvc-net exactly as `host.sh db` starts them, and $L, $GO, $VOLS, $PGURL
# as in host.sh:
#   step() { docker run --rm --name gsvc-review-d6 --network gsvc-net -e DATABASE_URL="$PGURL" \
#     -e REDIS_ADDR=gsvc-redis:6379 $VOLS -v "$L:/lab:ro" $GO sh /lab/scripts/review-rerun-d6.sh "$1"; }
#   step 1
#   docker exec gsvc-redis redis-cli XPENDING orders.placed inventory
#   docker exec gsvc-redis redis-cli XPENDING orders.placed inventory - + 10
#   docker exec gsvc-redis redis-cli XINFO GROUPS orders.placed
#   step 2
#   docker exec gsvc-redis redis-cli XPENDING orders.placed inventory
. /lab/scripts/lib.sh
export GOPROXY=off
mkdir -p /tmp/work /tmp/bin && cp -r /lab/shop /tmp/work/shop && cd /tmp/work/shop
go build -o /tmp/bin/ ./cmd/worker ./cmd/shopdemo
B=/tmp/bin
W="env BUS_KIND=redis WORKER_RELAY_INTERVAL=100ms REDIS_BLOCK=200ms $B/worker"
case "$1" in
1)
  go version
  run "$B/shopdemo versions"
  run "$B/shopdemo seed 3"
  run "WORKER_ROLES=relay WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
  run "WORKER_ROLES=consumer WORKER_LAB_KILL_BEFORE_ACK=1 $W"
  run "$B/shopdemo state" ;;
2)
  run "WORKER_ROLES=consumer WORKER_LAB_EXIT_AFTER_IDLE=1s $W"
  run "$B/shopdemo state" ;;
*) echo "usage: sh review-rerun-d6.sh 1|2"; exit 2 ;;
esac
