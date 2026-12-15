#!/usr/bin/env bash
# Reruns every scenario and rewrites out/*.txt. Needs Docker (see README):
# scripts/infra_up.sh starts PostgreSQL and Redis, scripts/brokers_up.sh starts
# Kafka and RabbitMQ. Pass --no-brokers to skip the Kafka and RabbitMQ files.
set -u
cd "$(dirname "$0")/.."
mkdir -p out
scripts/capture.sh 00-toolchain.txt             scripts/toolchain.sh
scripts/capture.sh s1-structure.txt             scripts/s1_structure.sh
scripts/capture.sh s2-http-dto.txt              scripts/probe.sh http
scripts/capture.sh s3-websocket.txt             scripts/probe.sh ws
scripts/capture.sh s4-dual-write-and-outbox.txt scripts/probe.sh dual-write outbox
scripts/capture.sh s4-redis.txt                 scripts/probe.sh redis
if [ "${1:-}" != "--no-brokers" ]; then
  scripts/capture.sh s4-kafka.txt               scripts/s4_kafka.sh
  scripts/capture.sh s4-rabbitmq.txt            scripts/s4_rabbitmq.sh
fi
scripts/capture.sh s5-external-api.txt          scripts/probe.sh external
scripts/capture.sh s6-config.txt                scripts/s6_config.sh
scripts/capture.sh s7-read-model.txt            scripts/probe.sh read-model
scripts/capture.sh s8-worker.txt                scripts/s8_worker.sh
