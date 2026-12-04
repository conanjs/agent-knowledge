---
schema: deep-dive/v1
topic: nestjs/microservices
status: draft
applies-to: ["NestJS 12.6.3 (@nestjs/microservices, @nestjs/platform-express)", "@grpc/grpc-js 1.14.7, @grpc/proto-loader 0.8.1", "@nats-io/transport-node 3.5.0 against nats-server 2.15.3", "Kafka, Redis, RabbitMQ, MQTT: docs only, not run", "Node.js 24.22.1", "TypeScript 6.0.3, CommonJS output", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: nestjs/microservices/transports-clients-and-pipeline.md, on: 2026-12-04 }
  - { path: nestjs/microservices/grpc-and-brokers.md, on: 2026-12-04 }
tags: [nestjs, microservices, transports, ClientProxy, hybrid-application, pre-request-hooks, grpc, GrpcExceptionFilter, nats, kafka]
ranked-sources: true
---

# NestJS microservices and gRPC: a deep dive

## Summary
**TL;DR:** A Nest microservice is the same container and pipeline as an HTTP app with a different front door: a transporter delivers messages, patterns pick handlers, and v12 pre-request hooks, guards, interceptors and pipes run around them ✅[^docs-basics][^docs-hooks][^lab]. What differs from HTTP is the contract with the caller: `send()` is lazy and has no timeout, events have no reply path, errors must be `RpcException` (or, on gRPC, carry a status code, which v12's `GrpcExceptionFilter` adds), and brokers decide whether one or every replica sees a message ✅[^docs-basics][^docs-filters][^docs-grpc][^docs-nats][^lab].
**Use this when:** you design service-to-service calls in NestJS 12, choose between TCP, gRPC and a broker, or upgrade microservices to v12 (NATS v3, gRPC exceptions, Kafka `RegExp`, pre-request hooks).
**Depth:** transporters and patterns; `ClientProxy` (`send`/`emit`, laziness, timeouts, metadata); the message pipeline with pre-request hooks; `RpcException` shapes and filters; hybrid apps and `inheritAppConfig`; gRPC methods, clients, metadata, `keepCase` and v12 status-code exceptions; NATS v3 request-response, fan-out, queue groups, wildcards and no-responders; Kafka `RegExp` patterns (docs only).

## 1. Mental model
**Analogy:** a post office with several counters. Each transporter is a counter type (a phone line for TCP, a typed form for gRPC, a public notice board for NATS). The pattern on the envelope picks the clerk. Every envelope passes reception (pre-request hooks), security (guards), the supervisor (interceptors) and the form checker (pipes) before the clerk. A letter that needs an answer (`send`) is only posted when someone waits for the answer; a notice (`emit`) is pinned at once.

```
client                                  transport                       server (NestMicroservice)
send(pattern, data) ─ cold ─ subscribe ──► TCP / NATS / gRPC / … ──► pre-request hooks ─► guards ─► interceptors ─► pipes ─► handler
emit(pattern, data) ─ hot ─────────────► (no reply channel)              │ RpcException / Grpc*Exception
          ◄───────────── reply or {status:'error', message} / gRPC status ◄┘ (via filters)
```

## 2. Concept architecture
| Part | Role | Typed doc |
|---|---|---|
| Transporter | Moves packets; TCP by default ✅[^docs-basics] | `nestjs/microservices/transports-clients-and-pipeline.md` |
| Pattern and handler | `@MessagePattern` answers, `@EventPattern` does not ✅[^docs-basics] | same |
| `ClientProxy` | `send()` cold, `emit()` hot, lazy connect, no default timeout ✅[^docs-basics] | same |
| Pre-request hooks (v12) | Run before guards on every message ✅[^docs-hooks] | same |
| Hybrid app | HTTP plus listeners; global enhancers not inherited by default ✅[^docs-hybrid] | same |
| gRPC transport | `.proto` contract, `@GrpcMethod`, `ClientGrpc`, v12 status exceptions ✅[^docs-grpc] | `nestjs/microservices/grpc-and-brokers.md` |
| NATS (v3 driver) | Reply subjects, fan-out, queue groups, wildcards ✅[^docs-nats] | same |
| Kafka | v12 `RegExp` patterns; redelivery when an event handler throws, or a message handler throws `KafkaRetriableException` ✅[^docs-kafka] (corrected on 2026-12-04: read "redelivery on throw", without the handler kind) | same |

## 3. How it works
### 3.1 From client to handler
`send()` builds a packet only when subscribed; the transporter delivers it; Nest finds the handler by pattern and runs hooks, guards, interceptors and pipes in that order ✅[^docs-basics][^docs-hooks]. The lab printed that order for one message ✅[^lab].

### 3.2 Errors on the way back
`RpcException` with a string becomes `{ status: 'error', message }`; with an object, the object; an `HttpException` becomes `Internal server error`; a `false` guard becomes `Forbidden resource` ✅[^docs-filters][^docs-pipes][^docs-guards][^lab]. On gRPC, a status code must be on the error: status-specific exceptions need `GrpcExceptionFilter`, an `RpcException` with a numeric `code` already maps ✅[^docs-grpc][^lab].

### 3.3 One process, two front doors
A hybrid app connects microservice listeners to an HTTP app; its global enhancers apply to them only with `inheritAppConfig: true` ✅[^docs-hybrid][^lab].

### 3.4 Brokers decide fan-out
On NATS, events go to every subscriber, and a `queue` group gives each message to one member; requests go out with a reply subject ✅[^docs-nats], and a request no one subscribes to fails with `EmptyResponseException` rather than the caller's `timeout(3000)` ✅[^lab] (corrected on 2026-12-04: this said it "fails at once"; the lab only watched a 3-second window and measured no time, and the NATS page does not describe this case). Kafka maps topics to handlers, now also by `RegExp` ✅[^docs-kafka].

## 4. Worked examples
All rows come from `research/nestjs/microservices-grpc-2026-12-04/out/` ✅[^lab].

| Probe | Case | Observed |
|---|---|---|
| TCP | unsubscribed `send()` / unsubscribed `emit()` | 0 handler calls / 1 |
| TCP | pipeline order | hook 1 → hook 2 → guard (`rpc`) → interceptor → pipe → handler → interceptor |
| TCP | hook registered after `listen()` | warning, never ran |
| TCP | `ForbiddenException` in a handler | `Internal server error` |
| Hybrid | global interceptor, `inheritAppConfig` false / true | TCP reply untouched / wrapped |
| gRPC | `GrpcNotFoundException`, no filter / filter | `UNKNOWN` / `NOT_FOUND` |
| gRPC | `trace_id` with the default loader | dropped |
| NATS | 2 servers, no queue, 4 events | 8 deliveries |
| NATS | 2 servers, queue `orders`, 6 events | 6 deliveries, 3 each |
| NATS | no subscriber | `EmptyResponseException` |

## 5. Reference & invariants
| Invariant | Source |
|---|---|
| Default transporter: TCP | ✅[^docs-basics] |
| `send()` cold, `emit()` hot, no default timeout on `send()` | ✅[^docs-basics][^lab] |
| Hooks → guards → interceptors → pipes → handler | ✅[^docs-hooks][^lab] |
| Hooks must be registered before initialization | ✅[^docs-hooks][^lab] |
| Connected microservices do not inherit global enhancers unless `inheritAppConfig` | ✅[^docs-hybrid][^lab] |
| gRPC: without a status, errors are `UNKNOWN` | ✅[^docs-grpc][^lab] |
| gRPC: underscored fields need `keepCase: true` | ✅[^docs-grpc][^lab] |
| NATS v12 driver: `@nats-io/transport-node` | ✅[^docs-nats] |
| Kafka-only `RegExp` patterns | ✅[^docs-kafka] |

## 6. Trade-offs, pitfalls & misconceptions
- **"A timeout on the server protects the client."** `send()` has no timeout of its own; only the caller's `timeout()` bounds the wait ✅[^docs-basics][^lab].
- **"Events report failures."** An event handler has no response stream, so a filter that rethrows never reaches the producer ✅[^docs-filters].
- **"`RpcException` is enough on gRPC."** A plain `RpcException` gives `UNKNOWN`; only a numeric `code`, or the v12 exceptions with the filter, give real statuses ✅[^docs-grpc][^lab].
- **"NATS requests use NATS request-reply."** Nest publishes with its own reply subject ✅[^docs-nats].
- **Choosing a transport.** TCP needs no broker but couples caller and server addresses; gRPC adds a typed contract and status codes; a broker adds fan-out, queue groups and decoupling at the cost of running it ⚠️ unverified (analysis, ours: a comparison drawn from the pages above, not a statement on any one of them).
- **Replicas and events.** On a broker, a side effect in an event handler runs once per subscribed replica unless a queue group (or the broker's consumer group) shares the messages ✅[^docs-nats][^lab]. The other brokers follow their own rules, read from their docs and not run here. Nest's Kafka server appends `-server` to the configured `groupId` (`hero-consumer` becomes `hero-consumer-server`), so replicas built from the same options share one group id ✅[^docs-kafka], the string that identifies a consumer group ✅[^kafka-config]. Kafka appends each event to one partition of its topic ✅[^kafka-intro] and gives each partition to exactly one consumer in each subscribing group ✅[^kafka-design], so an event reaches one replica. Nest's RabbitMQ server listens to the queue named in its `queue` option ✅[^docs-rmq], and consumers of one queue receive its messages in turn (round-robin) ✅[^rmq-consumers]. Nest's Redis transporter uses Redis Pub/Sub, where one message can be received by several subscribers, and its options list no queue or group setting ✅[^docs-redis]. So with Nest's defaults, Kafka and RabbitMQ give each event to one replica, while Redis, like NATS without `queue`, gives it to every replica. MQTT was not checked. Updated on 2026-12-04 (T-201): this sentence ended "the same holds for other brokers by their own consumer-group rules ⚠️ unverified (analysis, ours; only NATS was run)"; excerpts in `research/_audit/t201-sources-2026-12-04/js/nestjs-broker-consumer-groups.txt`.

## References
- [`research/nestjs/microservices-grpc-2026-12-04/`](../../../research/nestjs/microservices-grpc-2026-12-04/README.md) — the lab of 2026-12-04: `@nestjs/microservices` 12.6.3 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, `@grpc/grpc-js` 1.14.7, `@nats-io/transport-node` 3.5.0, `nats:2.15.3`; four probes in `src/`, raw outputs in `out/`. [^lab]
- [Microservices: overview](https://docs.nestjs.com/microservices/basics) — NestJS, living. Rank 1. Backs: §3.1, transporters, clients, timeouts. [^docs-basics]
- [Pre-request hooks](https://docs.nestjs.com/microservices/pre-request-hooks) — NestJS, living. Rank 1. Backs: §3.1 order and registration. [^docs-hooks]
- [Microservices: exception filters](https://docs.nestjs.com/microservices/exception-filters) — NestJS, living. Rank 1. Backs: §3.2 `RpcException`, events without a response stream. [^docs-filters]
- [Microservices: pipes](https://docs.nestjs.com/microservices/pipes) — NestJS, living. Rank 1. Backs: §3.2 `HttpException` → `Internal server error`. [^docs-pipes]
- [Microservices: guards](https://docs.nestjs.com/microservices/guards) — NestJS, living. Rank 1. Backs: §3.2 `Forbidden resource`. [^docs-guards]
- [Hybrid application](https://docs.nestjs.com/faq/hybrid-application) — NestJS, living. Rank 1. Backs: §3.3. [^docs-hybrid]
- [gRPC](https://docs.nestjs.com/microservices/grpc) — NestJS, living. Rank 1. Backs: §3.2 gRPC statuses, `keepCase`. [^docs-grpc]
- [NATS](https://docs.nestjs.com/microservices/nats) — NestJS, living. Rank 1. Backs: §3.4 NATS. [^docs-nats]
- [Kafka](https://docs.nestjs.com/microservices/kafka) — NestJS, living. Rank 1. Backs: §3.4 Kafka; §6 the `-server` suffix on `groupId`. [^docs-kafka]
- [RabbitMQ](https://docs.nestjs.com/microservices/rabbitmq) — NestJS, living, read 2026-12-04 (docs repo commit 6c3251a). Rank 1. Backs: §6 the `queue` option. Excerpt: `research/_audit/t201-sources-2026-12-04/js/nestjs-broker-consumer-groups.txt`. [^docs-rmq]
- [Redis](https://docs.nestjs.com/microservices/redis) — NestJS, living, read 2026-12-04 (docs repo commit 6c3251a). Rank 1. Backs: §6 Pub/Sub delivery to several subscribers, the options. Excerpt: same file. [^docs-redis]
- [Design (docs at 4.4.0)](https://github.com/apache/kafka/blob/4.4.0/docs/design/design.md) — Apache Kafka documentation in the Kafka repository (Apache Software Foundation), 2026, read 2026-12-04. Rank 1. Backs: §6 "Consumer Position": one consumer per partition in each consumer group. Excerpt: same file. [^kafka-design]
- [Introduction (docs at 4.4.0)](https://github.com/apache/kafka/blob/4.4.0/docs/getting-started/introduction.md) — Apache Kafka documentation in the Kafka repository (Apache Software Foundation), 2026, read 2026-12-04. Rank 1. Backs: §6 a new event is appended to one partition. Excerpt: same file. [^kafka-intro]
- [`CommonClientConfigs.java` (4.4.0)](https://github.com/apache/kafka/blob/4.4.0/clients/src/main/java/org/apache/kafka/clients/CommonClientConfigs.java) — Apache Kafka source (Apache Software Foundation), 2026, read 2026-12-04: `GROUP_ID_DOC`, the `group.id` description of the consumer configuration docs. Rank 1. Backs: §6 `group.id` identifies the consumer group. Excerpt: same file. [^kafka-config]
- [Consumers](https://www.rabbitmq.com/docs/consumers) — RabbitMQ documentation (version 4.4), living, read 2026-12-04. Rank 1. Backs: §6 round-robin delivery to the consumers of one queue. Excerpt: same file. [^rmq-consumers]

## Related
- `nestjs/microservices/transports-clients-and-pipeline.md`, `nestjs/microservices/grpc-and-brokers.md` — the typed docs synthesized from this dive.
- `nestjs/request-pipeline/request-lifecycle.md` — the HTTP pipeline.
- `grpc/` — gRPC outside Nest.
