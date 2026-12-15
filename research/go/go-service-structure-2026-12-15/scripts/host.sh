#!/bin/sh
# Host side of the lab: every docker command, one function per part.
# Run from Git Bash or a POSIX shell:   sh scripts/host.sh <part>
# Parts: download structure edges godoc db brokers cleanup
# Every container, network and volume it creates is named gsvc-*.
set -eu
export MSYS_NO_PATHCONV=1
L=$(cd "$(dirname "$0")/.." && (pwd -W 2>/dev/null || pwd))
GO=golang:1.27.4
VOLS="-v gsvc-modcache:/go/pkg/mod -v gsvc-cache:/root/.cache/go-build"
PGURL='postgres://postgres:lab-only-password@gsvc-postgres:5432/shop?sslmode=disable'
net() { docker network inspect gsvc-net >/dev/null 2>&1 || docker network create --internal gsvc-net >/dev/null; }
postgres() {
  net
  docker rm -f -v gsvc-postgres >/dev/null 2>&1 || true
  docker run -d --name gsvc-postgres --network gsvc-net -e POSTGRES_PASSWORD=lab-only-password -e POSTGRES_DB=shop postgres:17 >/dev/null
  until [ "$(docker logs gsvc-postgres 2>&1 | grep -c 'ready to accept connections')" -ge 2 ]; do sleep 1; done
}
case "$1" in
download) # the only step with a route outside: proxy.golang.org
  docker volume create gsvc-modcache >/dev/null; docker volume create gsvc-cache >/dev/null
  docker run --rm --name gsvc-download $VOLS -v "$L:/lab" $GO sh /lab/scripts/download.sh > "$L/out/download.txt" 2>&1 ;;
structure)
  docker run --rm --name gsvc-structure --network none $VOLS -v "$L:/lab:ro" $GO sh /lab/scripts/run-structure.sh > "$L/out/run-structure.txt" 2>&1 ;;
edges)
  docker run --rm --name gsvc-edges --network none $VOLS -v "$L:/lab:ro" $GO sh /lab/scripts/run-edges.sh > "$L/out/run-edges.txt" 2>&1 ;;
godoc)
  docker run --rm --name gsvc-godoc --network none -v "$L:/lab:ro" $GO sh /lab/scripts/godoc.sh > "$L/out/godoc.txt" 2>&1 ;;
db)
  postgres
  docker rm -f -v gsvc-redis >/dev/null 2>&1 || true
  docker run -d --name gsvc-redis --network gsvc-net redis:8 >/dev/null
  until docker exec gsvc-redis redis-cli ping 2>/dev/null | grep -q PONG; do sleep 1; done
  docker run --rm --name gsvc-run-db --network gsvc-net -e DATABASE_URL="$PGURL" -e REDIS_ADDR=gsvc-redis:6379 \
    $VOLS -v "$L:/lab:ro" $GO sh /lab/scripts/run-db.sh > "$L/out/run-db.txt" 2>&1 ;;
brokers)
  OUT="$L/out/run-brokers.txt"
  step() { docker run --rm --name gsvc-run-brokers --network gsvc-net -e DATABASE_URL="$PGURL" $VOLS -v "$L:/lab:ro" $GO sh /lab/scripts/run-brokers.sh "$1" >> "$OUT" 2>&1; }
  tool() { printf '$ %s\n' "$*" >> "$OUT"; "$@" >> "$OUT" 2>&1 || true; }
  postgres
  docker rm -f -v gsvc-kafka gsvc-rabbitmq >/dev/null 2>&1 || true
  # Apache Kafka: one node that is broker and controller (KRaft), reachable as gsvc-kafka:9092
  docker run -d --name gsvc-kafka --network gsvc-net \
    -e KAFKA_NODE_ID=1 -e KAFKA_PROCESS_ROLES=broker,controller \
    -e KAFKA_LISTENERS=PLAINTEXT://:9092,CONTROLLER://:9093 \
    -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://gsvc-kafka:9092 \
    -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER \
    -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT \
    -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
    -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 -e KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 \
    -e KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 -e KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0 -e KAFKA_NUM_PARTITIONS=1 \
    apache/kafka:4.4.0 >/dev/null
  docker run -d --name gsvc-rabbitmq --network gsvc-net \
    -e RABBITMQ_DEFAULT_USER=lab -e RABBITMQ_DEFAULT_PASS=lab-only-password rabbitmq:4.4.2 >/dev/null
  KT="docker exec gsvc-kafka /opt/kafka/bin"
  until $KT/kafka-topics.sh --bootstrap-server localhost:9092 --list >/dev/null 2>&1; do sleep 2; done
  until docker exec gsvc-rabbitmq rabbitmq-diagnostics -q check_port_connectivity >/dev/null 2>&1; do sleep 2; done
  : > "$OUT"
  tool $KT/kafka-topics.sh --version
  step kafka-1
  echo "# the broker's view of the group, from its own tool:" >> "$OUT"
  tool $KT/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group inventory
  step kafka-2
  tool $KT/kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group inventory
  tool docker exec gsvc-rabbitmq rabbitmqctl -q version
  step rabbitmq-1
  echo "# the broker's view of the queue, from its own tool:" >> "$OUT"
  tool docker exec gsvc-rabbitmq rabbitmqctl -q list_queues name messages_ready messages_unacknowledged
  step rabbitmq-2
  tool docker exec gsvc-rabbitmq rabbitmqctl -q list_queues name messages_ready messages_unacknowledged
  # cut the terminal colour codes and carriage returns the tools print
  sed -i 's/\x1b\[[0-9;]*m//g; s/\r$//' "$OUT" ;;
cleanup) # keeps the volumes gsvc-modcache and gsvc-cache for an offline rerun
  docker rm -f -v gsvc-postgres gsvc-redis gsvc-kafka gsvc-rabbitmq >/dev/null 2>&1 || true
  docker network rm gsvc-net >/dev/null 2>&1 || true
  docker ps -a --format '{{.Names}}' | grep '^gsvc-' || echo "no gsvc- container left"
  docker network ls --format '{{.Name}}' | grep '^gsvc-' || echo "no gsvc- network left"
  docker volume ls --format '{{.Name}}' | grep '^gsvc-' ;;
*) echo "usage: sh scripts/host.sh download|structure|edges|godoc|db|brokers|cleanup"; exit 2 ;;
esac
