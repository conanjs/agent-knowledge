#!/usr/bin/env bash
# Kafka: records whose offset was not committed come back after a consumer
# crash; the consumer commits its database transaction first, the offset second.
# Needs scripts/infra_up.sh (PostgreSQL) and scripts/brokers_up.sh (Kafka).
set -u
export RUSTUP_AUTO_INSTALL=0 MSYS_NO_PATHCONV=1
cd "$(dirname "$0")/../shop"
kafka() { docker exec rsvc-kafka sh -c "/opt/kafka/bin/$*" 2>&1 | grep -v -E '^\s*$'; }
lab() { echo "\$ kafka-lab $*"; target/debug/kafka-lab "$@" 2>&1 | sed 's/^/   /'; echo "   exit ${PIPESTATUS[0]}"; }
cargo +stable build -q -p brokerlab || exit 1
echo "== broker and client"; kafka "kafka-topics.sh --version"; cargo +stable tree -q -p brokerlab --depth 1 | grep -E "krafka|lapin"
kafka "kafka-topics.sh --bootstrap-server localhost:19092 --delete --if-exists --topic rsvc.orders" >/dev/null
kafka "kafka-consumer-groups.sh --bootstrap-server localhost:19092 --delete --group payments" >/dev/null
echo "== 1. a topic with one partition, a fresh database, 3 events produced"
kafka "kafka-topics.sh --bootstrap-server localhost:19092 --create --topic rsvc.orders --partitions 1 --replication-factor 1"
lab reset
lab produce
echo "== 2. the consumer handles the records (database commit each) and dies before it commits an offset"
lab consume --crash-before-commit
lab state
echo "-- what Kafka knows about group 'payments' (waiting 8 s for the dead member's 6 s session to expire)"
sleep 8
kafka "kafka-consumer-groups.sh --bootstrap-server localhost:19092 --describe --group payments"
echo "== 3. the consumer starts again: no committed offset, so Kafka serves the same records again"
lab consume
lab state
kafka "kafka-consumer-groups.sh --bootstrap-server localhost:19092 --describe --group payments"
