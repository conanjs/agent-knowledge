---
schema: knowledge-doc/v1
type: concept
topic: nestjs/microservices
status: verified
applies-to: ["NestJS 12.6.3 (@nestjs/microservices)", "@grpc/grpc-js 1.14.7, @grpc/proto-loader 0.8.1", "@nats-io/transport-node 3.5.0 against nats-server 2.15.3", "Kafka (kafkajs): docs only, not run", "Node.js 24.22.1", "docs.nestjs.com read 2026-12-04 (docs repo commit 6c3251a)"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [nestjs/microservices/microservices-deep-dive.md]
tags: [nestjs, microservices, grpc, GrpcExceptionFilter, grpc-status, keepCase, nats, nats-v3, queue-groups, kafka, regexp-patterns]
ranked-sources: true
---

# NestJS gRPC and message brokers: gRPC status codes, NATS v3 and Kafka patterns

## Summary
**TL;DR:** With gRPC, a handler error reaches the client as `UNKNOWN` unless it carries a status: v12 adds status-specific exceptions (`GrpcNotFoundException` and others) and a `GrpcExceptionFilter` that turns them into real gRPC status codes, while an `RpcException` whose error has a numeric `code` already maps without the filter ✅[^docs-grpc][^lab]. The default proto loader renames `snake_case` fields to `camelCase`, so a client sending `trace_id` loses it unless `keepCase` is set ✅[^docs-grpc][^lab]. NATS in v12 runs on the NATS v3 driver `@nats-io/transport-node`; events fan out to every subscriber unless a queue group shares them, and a request with no subscriber fails with `EmptyResponseException` ✅[^docs-nats][^lab]. Kafka in v12 accepts `RegExp` patterns (not run here) ✅[^docs-kafka].
**Use this when:** you expose or call a gRPC service from Nest, map domain errors to gRPC status codes, upgrade the NATS transport to v12, or subscribe to many Kafka topics with one handler.
**Not this doc:** what all transports share (`ClientProxy`, patterns, pipeline, hybrid apps) → `nestjs/microservices/transports-clients-and-pipeline.md`.

## Problem
gRPC clients branch on status codes (`NOT_FOUND`, `ALREADY_EXISTS`, `RESOURCE_EXHAUSTED`), but a Nest gRPC handler that throws without a code gives every failure the same `UNKNOWN`, so clients cannot tell "missing" from "broken". Field names silently change between the `.proto` file and JavaScript objects. On brokers, the difference between "every instance gets the event" and "one instance gets it" decides whether a side effect happens once or once per replica.

## Mental model
**Analogy:** gRPC status codes are the reason codes on a returned parcel; without them every return is stamped "other". `GrpcExceptionFilter` is the clerk who copies the reason from your note onto the official stamp. A NATS subject without a queue group is a loudspeaker (everyone hears), a queue group is a ticket dispenser (one listener per message).

**Artifact:**
```ts
@GrpcMethod('HeroesService', 'FindOne')
findOne(data: { id: number }) {
  throw new GrpcNotFoundException(`Hero ${data.id} not found`);   // NOT_FOUND only with the filter
}
app.useGlobalFilters(new GrpcExceptionFilter());                    // v12
NestFactory.createMicroservice(AppModule, { transport: Transport.NATS, options: { servers: ['nats://nats:4222'], queue: 'orders' } });
```

## How it works
1. **gRPC handlers and clients.** Install `@grpc/grpc-js` and `@grpc/proto-loader`; `@GrpcMethod(service, method)` replaces `@MessagePattern()`, and both arguments can be inferred from class and method names ✅[^docs-grpc]. Clients use `ClientGrpc.getService<T>(name)` instead of `ClientProxy` ✅[^docs-grpc]. The handler's second argument is the call's `Metadata` ✅[^docs-grpc][^lab].
2. **gRPC errors (v12).** A plain `RpcException` carries no gRPC status, so clients get `UNKNOWN`; v12 adds `GrpcException(message, GrpcStatus.X)`, one class per status (`GrpcNotFoundException`, `GrpcAlreadyExistsException`, …) and `GrpcExceptionFilter` to serialize them ✅[^docs-grpc]. The filter also reads a numeric `code` or `status` from an `RpcException`'s error object, and reports any other exception as `UNKNOWN` with a generic message ✅[^docs-grpc].
3. **Field names.** The gRPC client does not send fields with an underscore unless `loader.keepCase: true` is set ✅[^docs-grpc]; with the default loader the JavaScript name is the `camelCase` form ✅[^lab].
4. **NATS v3.** v12 targets NATS v3 through `@nats-io/transport-node`; the old `nats` package is uninstalled ✅[^docs-nats]. Nest serializes NATS packets as JSON strings, and custom deserializers receive the full message ✅[^migration].
5. **NATS messaging.** Request-response does not use NATS's request-reply API: the client publishes with a unique reply subject ✅[^docs-nats]. Events use publish-subscribe, so every subscriber gets each message; a `queue` option puts servers in a queue group that shares the messages; subjects can use wildcards such as `time.us.*`, and `NatsContext.getSubject()` gives the actual subject ✅[^docs-nats].
6. **Kafka `RegExp` patterns (v12).** `@MessagePattern()` and `@EventPattern()` accept a `RegExp` on Kafka only; Nest forwards it to KafkaJS `subscribe()` and matches incoming topics against it; other transporters match by exact value ✅[^docs-kafka]. An unhandled exception in an event handler makes KafkaJS redeliver the message, as its offset is not committed; a `@MessagePattern()` handler answering a Nest client gets this only by throwing `KafkaRetriableException`, while a message without the `kafka_correlationId` and `kafka_replyTopic` headers is handled as an event even in a `@MessagePattern()` handler ✅[^docs-kafka]. (Corrected on 2026-12-04: this sentence said "A handler that throws makes KafkaJS redeliver the message" for every handler; the Kafka page limits it to event handlers by default and to `KafkaRetriableException` in message handlers.)

## Worked example
gRPC service `HeroesService.FindOne` from `proto/hero.proto`, server with and without `GrpcExceptionFilter`; NATS with `nats-server` 2.15.3 and two Nest servers A and B ✅[^lab]:

| Call | Without filter | With `GrpcExceptionFilter` |
|---|---|---|
| `FindOne(1)` | `{"id":1,"name":"Ada",…}` | same |
| throws `GrpcNotFoundException('Hero 404 not found')` | `UNKNOWN`, `Internal server error` | `NOT_FOUND`, `Hero 404 not found` |
| throws `GrpcException('Rate limit exceeded', RESOURCE_EXHAUSTED)` | `UNKNOWN`, `Internal server error` | `RESOURCE_EXHAUSTED`, `Rate limit exceeded` |
| throws `RpcException({ code: PERMISSION_DENIED, message: 'not yours' })` | `PERMISSION_DENIED`, `not yours` | same |
| throws `RpcException('plain rpc exception')` | `UNKNOWN`, `plain rpc exception` | same |
| throws `Error('database password is hunter2')` | `UNKNOWN`, `Internal server error` | same |

| Field names (proto field `trace_id`) | Server received |
|---|---|
| default loader, client sends `{ id: 1, trace_id: 't1' }` | `{"id":1}`: field dropped |
| default loader, client sends `{ id: 1, traceId: 't2' }` | `{"id":1,"traceId":"t2"}` |
| `keepCase: true` on both sides, sends `{ id: 1, trace_id: 't3' }` | `{"id":1,"trace_id":"t3"}` |

| NATS case | Result |
|---|---|
| `send('math.sum', [1,2,3])` with dispatch-hook metadata | `{"by":"B","subject":"math.sum","sum":6,"meta":{"x-correlation-id":"corr-7"}}` (corrected on 2026-12-04 to the full line of `out/nats.txt`; it read `{"sum":6,"meta":{"x-correlation-id":"corr-7"}}`, with `by` and `subject` left out) |
| `send('time.us.east')` to a `time.us.*` handler | `{"by":"B","subject":"time.us.east"}` (corrected on 2026-12-04 to the full line of `out/nats.txt`; it read `{"subject":"time.us.east"}`) |
| A and B without a queue group, 4 `emit('order.created')` | 8 deliveries: each server got all 4 |
| A and B in queue group `orders`, 6 emits; then 6 `send()` | 6 deliveries (A: 1, 3, 4; B: 2, 5, 6); requests answered by B, B, B, A, A, A |
| no server listening, `send('math.sum')` piped through `timeout(3000)` | `EmptyResponseException: Empty response. There are no subscribers listening to that message ("math.sum")` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Status-specific gRPC exception without the filter | `UNKNOWN`, generic message ✅[^lab] | Only the filter serializes them ✅[^docs-grpc] |
| Unknown error with the filter | `UNKNOWN`, `Internal server error`; the message is not leaked ✅[^lab] | Generic message for other exceptions ✅[^docs-grpc] |
| `snake_case` proto fields and the default loader | Underscored keys are dropped silently ✅[^lab] | `keepCase` is off by default ✅[^docs-grpc] |
| Several replicas subscribed to a NATS event without `queue` | Each replica handles every event ✅[^lab] | Publish-subscribe fan-out ✅[^docs-nats] |
| Kafka `RegExp` with `/g` | Matches consistently ✅[^docs-kafka] | Nest resets `lastIndex` before matching ✅[^docs-kafka] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `GrpcExceptionFilter` with status-specific exceptions | Correct status codes for clients ✅[^docs-grpc][^lab] | v12 only; filter must be registered ✅[^docs-grpc] |
| `RpcException({ code })` | Works without the filter ✅[^lab] | Hand-written codes, no typing per status |
| NATS queue group | One handler per event across replicas ✅[^docs-nats][^lab] | Each server that shares the work sets the `queue` option ✅[^docs-nats] |

## Takeaways
- Register `GrpcExceptionFilter` on every Nest gRPC server and throw status-specific exceptions. [rule-candidate]
- Set `loader.keepCase` deliberately and the same way on client and server when protos use `snake_case`. [rule-candidate]
- Give NATS event handlers that must run once per event a `queue` group. [rule-candidate]
- On upgrade to v12, replace `nats` with `@nats-io/transport-node` and review custom NATS deserializers.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-04

## References
- [`research/nestjs/microservices-grpc-2026-12-04/`](../../../research/nestjs/microservices-grpc-2026-12-04/README.md) — the lab of 2026-12-04: `@nestjs/microservices` 12.6.3, `@grpc/grpc-js` 1.14.7, `@grpc/proto-loader` 0.8.1, `@nats-io/transport-node` 3.5.0 on Node.js 24.22.1 in `node:24.22.1-bookworm-slim`, `nats:2.15.3`; probes `src/grpc.ts`, `src/nats.ts`, raw outputs `out/grpc.txt`, `out/nats.txt`. [^lab]
- [gRPC](https://docs.nestjs.com/microservices/grpc) — NestJS, living. Rank 1. Backs: packages, `@GrpcMethod`, `ClientGrpc`, metadata, `keepCase`, v12 exceptions and `GrpcExceptionFilter`. [^docs-grpc]
- [NATS](https://docs.nestjs.com/microservices/nats) — NestJS, living. Rank 1. Backs: NATS v3 driver, request-response via reply subjects, publish-subscribe, queue groups, wildcards, `getSubject()`. [^docs-nats]
- [Kafka](https://docs.nestjs.com/microservices/kafka) — NestJS, living. Rank 1. Backs: `RegExp` patterns, `lastIndex` reset, redelivery on a thrown exception. [^docs-kafka]
- [Migration guide](https://docs.nestjs.com/migration-guide) — NestJS, living. Rank 1. Backs: NATS packets as JSON strings and full messages in custom deserializers. [^migration]
- `nestjs/microservices/microservices-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `nestjs/microservices/transports-clients-and-pipeline.md` — what all transports share.
- `nestjs/versions-and-migration.md` — the v12 microservices changes in the upgrade table.
- `grpc/` — gRPC itself, outside Nest.
