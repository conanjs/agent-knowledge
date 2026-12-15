#!/usr/bin/env bash
# RabbitMQ: deliveries that were not acknowledged go back to the queue when the
# consumer's connection ends, and arrive again with redelivered=true.
# Needs scripts/infra_up.sh (PostgreSQL) and scripts/brokers_up.sh (RabbitMQ).
set -u
export RUSTUP_AUTO_INSTALL=0 MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../shop"
queues() { docker exec rsvc-rabbitmq rabbitmqctl -q list_queues name durable messages_ready messages_unacknowledged 2>&1 | sed 's/^/   /'; }
lab() { echo "\$ rabbit-lab $*"; target/debug/rabbit-lab "$@" 2>&1 | sed 's/^/   /'; echo "   exit ${PIPESTATUS[0]}"; }
cargo +stable build -q -p brokerlab || exit 1
echo "== broker and client"; echo "RabbitMQ $(docker exec rsvc-rabbitmq rabbitmqctl version)"; cargo +stable tree -q -p brokerlab --depth 1 | grep -E "lapin"
docker exec rsvc-rabbitmq rabbitmqctl -q delete_queue rsvc.orders >/dev/null 2>&1
echo "== 1. a durable queue, a fresh database, 3 persistent messages published with publisher confirms"
lab reset
lab publish
echo "-- rabbitmqctl list_queues name durable messages_ready messages_unacknowledged"; queues
echo "== 2. the consumer handles the deliveries (database commit each) and dies before it acknowledges any"
lab consume --crash-before-ack
lab state
sleep 6   # the queue totals shown by rabbitmqctl are refreshed every few seconds
echo "-- list_queues after the consumer's connection is gone"; queues
echo "== 3. the consumer starts again"
lab consume
lab state
sleep 6
echo "-- list_queues after the acknowledgements"; queues
