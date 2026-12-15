#!/usr/bin/env bash
# Starts the Kafka and RabbitMQ containers of the lab (names rsvc-*, ports on
# 127.0.0.1 only). Kafka runs as one KRaft node with two listeners: PLAINTEXT
# for use inside the container, HOST advertised as 127.0.0.1:56492 for the
# programs on the host. The RabbitMQ user is a throwaway value for this local
# container (the built-in guest user may only connect from localhost).
set -u
export MSYS_NO_PATHCONV=1   # Git Bash on Windows: do not rewrite /opt/... into a Windows path
docker rm -f -v rsvc-kafka rsvc-rabbitmq >/dev/null 2>&1   # -v: also the anonymous volumes of an earlier run
docker run -d --name rsvc-kafka -p 127.0.0.1:56492:9092 \
  -e KAFKA_NODE_ID=1 \
  -e KAFKA_PROCESS_ROLES=broker,controller \
  -e KAFKA_LISTENERS=PLAINTEXT://:19092,HOST://:9092,CONTROLLER://:9093 \
  -e KAFKA_ADVERTISED_LISTENERS=PLAINTEXT://localhost:19092,HOST://127.0.0.1:56492 \
  -e KAFKA_LISTENER_SECURITY_PROTOCOL_MAP=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT,HOST:PLAINTEXT \
  -e KAFKA_INTER_BROKER_LISTENER_NAME=PLAINTEXT \
  -e KAFKA_CONTROLLER_LISTENER_NAMES=CONTROLLER \
  -e KAFKA_CONTROLLER_QUORUM_VOTERS=1@localhost:9093 \
  -e KAFKA_OFFSETS_TOPIC_REPLICATION_FACTOR=1 \
  -e KAFKA_TRANSACTION_STATE_LOG_REPLICATION_FACTOR=1 \
  -e KAFKA_TRANSACTION_STATE_LOG_MIN_ISR=1 \
  -e KAFKA_GROUP_INITIAL_REBALANCE_DELAY_MS=0 \
  -e KAFKA_NUM_PARTITIONS=1 \
  apache/kafka:4.4.0 >/dev/null
docker run -d --name rsvc-rabbitmq -p 127.0.0.1:56472:5672 \
  -e RABBITMQ_DEFAULT_USER=lab -e RABBITMQ_DEFAULT_PASS=lab rabbitmq:4.4.2 >/dev/null
for i in $(seq 1 90); do
  docker exec rsvc-kafka sh -c "/opt/kafka/bin/kafka-topics.sh --bootstrap-server localhost:19092 --list" >/dev/null 2>&1 \
    && docker exec rsvc-rabbitmq rabbitmqctl await_startup >/dev/null 2>&1 && break
  sleep 1
done
echo "Kafka: $(docker exec rsvc-kafka sh -c "/opt/kafka/bin/kafka-topics.sh --version" 2>/dev/null)"
echo "RabbitMQ: $(docker exec rsvc-rabbitmq rabbitmqctl version 2>/dev/null)"
docker image inspect apache/kafka:4.4.0 rabbitmq:4.4.2 --format '{{index .RepoTags 0}}  {{index .RepoDigests 0}}'
docker ps --filter name=rsvc- --format '{{.Names}}  {{.Image}}  {{.Ports}}'
