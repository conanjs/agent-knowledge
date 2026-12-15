#!/bin/sh
# Part B: the same consumer crash on Apache Kafka and on RabbitMQ. The host
# script calls this file once per step, so that it can ask each broker's own
# command-line tool for the group's or the queue's state between the steps.
# The container joins gsvc-net; GOPROXY=off.
. /lab/scripts/lib.sh
export GOPROXY=off
mkdir -p /tmp/work /tmp/bin && cp -r /lab/shop /tmp/work/shop && cd /tmp/work/shop
go build -o /tmp/bin/ ./cmd/worker ./cmd/shopdemo
B=/tmp/bin
case "$1" in
kafka-1|kafka-2) W="env BUS_KIND=kafka KAFKA_BROKERS=gsvc-kafka:9092 KAFKA_SESSION_TIMEOUT=6s WORKER_RELAY_INTERVAL=100ms $B/worker" ;;
rabbitmq-1|rabbitmq-2) W="env BUS_KIND=rabbitmq RABBITMQ_URL=amqp://lab:lab-only-password@gsvc-rabbitmq:5672/ WORKER_RELAY_INTERVAL=100ms $B/worker" ;;
esac
case "$1" in
kafka-1)
  section "K1 Kafka: 3 events; the consumer is killed after the database commit, before the offset commit"
  go version
  run "$B/shopdemo seed 3"
  run "WORKER_ROLES=relay WORKER_LAB_EXIT_AFTER_IDLE=2s $W"
  run "WORKER_ROLES=consumer WORKER_LAB_KILL_BEFORE_ACK=1 $W"
  run "$B/shopdemo state" ;;
kafka-2)
  section "K2 Kafka: the consumer starts again in the same group"
  run "WORKER_ROLES=consumer WORKER_LAB_EXIT_AFTER_IDLE=15s $W"
  run "$B/shopdemo state" ;;
rabbitmq-1)
  section "R1 RabbitMQ: 3 events; the consumer is killed after the database commit, before the acknowledgement"
  run "$B/shopdemo seed 3"
  run "WORKER_ROLES=relay WORKER_LAB_EXIT_AFTER_IDLE=2s $W"
  run "WORKER_ROLES=consumer WORKER_LAB_KILL_BEFORE_ACK=1 $W"
  run "$B/shopdemo state" ;;
rabbitmq-2)
  section "R2 RabbitMQ: the consumer starts again on the same queue"
  run "WORKER_ROLES=consumer WORKER_LAB_EXIT_AFTER_IDLE=2s $W"
  run "$B/shopdemo state" ;;
esac
