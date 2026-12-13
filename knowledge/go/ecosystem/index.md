---
schema: topic-index/v1
kind: subtopic
topic: go/ecosystem
last-updated: 2026-12-12
---

# Go ecosystem: libraries beyond the standard library

Widely used Go modules that are not part of the standard library, each run in the `golang:1.27.4` lab with pinned versions: gRPC and Protocol Buffers (`google.golang.org/grpc` v1.86.0, `google.golang.org/protobuf` v1.36.12, `protoc-gen-go-grpc` v1.6.2 and `buf` v1.76.0 for code generation), and OpenTelemetry tracing (`go.opentelemetry.io/otel` v1.48.0 with the `otelhttp` and `otelgrpc` instrumentation v0.73.0). Not covered: gRPC deadlines, retries and load balancing across languages (see `grpc/`), how buf classifies breaking `.proto` changes (see `documentation/interface-description-standards.md`), OpenTelemetry metrics and their cardinality limit (see `go/best-practices/logging-and-observability.md`, `GB-M7`), running Go in containers (see `go/runtime/running-go-in-containers.md`).

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [grpc-and-protobuf-services.md](grpc-and-protobuf-services.md) | concept | `.proto` → `buf generate` with local `protoc-gen-go`/`protoc-gen-go-grpc`; the generated API (`Unimplemented…Server`, generic stream types); unary and three streaming kinds; chained interceptors; deadline and cancel reaching the handler; `status` with error details; metadata; health; `GracefulStop` versus `Stop`; `bufconn` and the `passthrough:///` target; keepalive ping strikes, `MaxConnectionIdle` and `MaxConnectionAge` measured over real TCP | verified |
| [opentelemetry-tracing.md](opentelemetry-tracing.md) | concept | TracerProvider, resource, sampler, `BatchSpanProcessor` and `Shutdown`; W3C `traceparent` across an `otelhttp` and an `otelgrpc` hop (and the no-op default propagator that breaks it); `trace_id`/`span_id` on `slog` records; status, events and limits; route-shaped span names | verified |

## References
- [gRPC Go basics tutorial](https://grpc.io/docs/languages/go/basics/) — gRPC project, living. Backs: subtopic scope (gRPC).
- [Getting Started by Example (OpenTelemetry Go)](https://opentelemetry.io/docs/languages/go/getting-started/) — OpenTelemetry project, living. Backs: subtopic scope (tracing).

## Related
- `go/index.md` — the Go topic and its other subtopics.
- `grpc/` — gRPC reliability and operations, language-neutral.
- `go/standard-library/net-http.md` — the HTTP server and client that `otelhttp` wraps.
