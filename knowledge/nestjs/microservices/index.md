---
schema: topic-index/v1
kind: subtopic
topic: nestjs/microservices
last-updated: 2026-12-04
---

# NestJS microservices

Service-to-service messaging in NestJS 12: transporters and patterns, the `ClientProxy` contract (`send()` and `emit()`, timeouts, metadata), the message pipeline with v12 pre-request hooks, errors with `RpcException`, hybrid HTTP-plus-microservice apps, gRPC with v12 status-code exceptions and `keepCase`, NATS on the v3 driver, and Kafka `RegExp` patterns. TCP, gRPC and NATS were run in the lab of 2026-12-04; Kafka, Redis, RabbitMQ and MQTT are covered from their docs pages only. Not covered yet: custom transporters, gRPC streaming and health checks, and the WebSocket gateways.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [microservices-deep-dive.md](microservices-deep-dive.md) | deep-dive | From `send()` to the handler and back across TCP, gRPC and NATS, with the v12 changes; one claim of our own analysis is marked ⚠️ (the other was settled from the Kafka, RabbitMQ and Redis docs on 2026-12-04) | draft |
| [transports-clients-and-pipeline.md](transports-clients-and-pipeline.md) | concept | Transporters, patterns, cold `send()` and hot `emit()`, timeouts, metadata, pre-request hooks, `RpcException`, hybrid apps and `inheritAppConfig` | verified |
| [grpc-and-brokers.md](grpc-and-brokers.md) | concept | gRPC status codes with v12 `GrpcExceptionFilter`, `keepCase`, NATS v3 fan-out, queue groups and no-responders, Kafka `RegExp` patterns | verified |
| [grpc-stream-errors-and-metadata.md](grpc-stream-errors-and-metadata.md) | concept | How a gRPC streaming handler's exception becomes the call status (`code` or `UNKNOWN`, `details`, metadata trailers) and reaches the Nest client's `error` callback; unary versus stream, `drain`, cancel — NestJS 11.2.4, grpc-js 1.14.5 | verified |

## References
- [Microservices: overview](https://docs.nestjs.com/microservices/basics) — NestJS, living. Backs: subtopic scope.

## Related
- `nestjs/request-pipeline/` — the HTTP pipeline the message pipeline mirrors.
- `grpc/` — gRPC itself, outside Nest.
