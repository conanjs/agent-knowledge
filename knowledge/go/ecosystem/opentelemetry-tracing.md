---
schema: knowledge-doc/v1
type: concept
topic: go/ecosystem
status: verified
applies-to: ["Go 1.27.4", "go.opentelemetry.io/otel, otel/sdk, otel/trace, otel/exporters/stdout/stdouttrace v1.48.0", "go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp v0.73.0", "go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc v0.73.0", "google.golang.org/grpc v1.86.0", "W3C Trace Context (Recommendation, 2021)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, opentelemetry, otel, tracing, spans, traceparent, w3c-trace-context, propagation, otelhttp, otelgrpc, slog, sampling, batch-span-processor, semantic-conventions]
ranked-sources: true
---

# OpenTelemetry tracing in Go

## Summary
**TL;DR:** A trace is a tree of spans that share one trace ID. In Go you build a `TracerProvider` (resource, sampler, a `BatchSpanProcessor` feeding an exporter), register it and a `TraceContext` propagator globally, and wrap HTTP and gRPC with `otelhttp` and the `otelgrpc` stats handlers, which inject and extract the W3C `traceparent` header. Three defaults bite: the global propagator is a no-op until you set one (each service then starts its own trace), batched spans leave the process only on a 5 s timer, when 512 are queued, or on `ForceFlush` or `Shutdown` (so exit without `Shutdown` loses the rest), and a span started from `context.Background()` starts a new trace. Put `trace_id` and `span_id` on log records by reading the span from the same `ctx`.
**Use this when:** you add tracing to a Go service, a trace stops at a service boundary, spans are missing after a short-lived program exits, you want logs and traces joined, or you choose span names, status and sampling.
**Not this doc:** OpenTelemetry metrics and their cardinality limit (`otel.metric.overflow`) → `go/best-practices/logging-and-observability.md` (`GB-M7`); `log/slog` handlers in general → `go/standard-library/log-and-slog.md`; the gRPC service itself → `go/ecosystem/grpc-and-protobuf-services.md`; Rust's `tracing` with OpenTelemetry → `rust/ecosystem/tracing-and-observability.md`.

## Problem
Tracing fails quietly. The code compiles and spans are created, yet the backend shows one trace per service instead of one per request (no propagator registered), shows nothing for a command-line job (spans were still in the batch queue at exit), splits one request into two traces (a goroutine started its span from `context.Background()`), or fills up with one span name per user ID (the URL path used as the name).

## Mental model
**Analogy:** a parcel's tracking number. The first depot prints a tracking number (trace ID) on the label; every depot that handles the parcel records a scan (a span) with its own scan number (span ID) and the number of the scan before it (parent span ID). The label format all carriers agree on is `traceparent`. A depot that does not copy the label onto the next box starts a new tracking number, and scans written in a depot's notebook reach the website only when the notebook is sent in (export).

**Artifact:** the setup that the lab's calls add up to, and a header the lab captured. `research/go/go-ecosystem-2026-12-12/cmd/otellab/main.go` makes the same calls, but passes each provider with `otelhttp.WithTracerProvider` / `otelgrpc.WithTracerProvider`, records spans with `tracetest.SpanRecorder`, and uses `WithBatcher` only in its flush and stdout sections:
```go
otel.SetTextMapPropagator(propagation.NewCompositeTextMapPropagator(
	propagation.TraceContext{}, propagation.Baggage{}))
res, _ := resource.Merge(resource.Default(),
	resource.NewSchemaless(attribute.String("service.name", "otellab")))
tp := sdktrace.NewTracerProvider(sdktrace.WithBatcher(exporter), sdktrace.WithResource(res))
otel.SetTracerProvider(tp)
defer tp.Shutdown(context.Background()) // flushes queued spans

handler := otelhttp.NewHandler(mux, "server")
client := &http.Client{Transport: otelhttp.NewTransport(http.DefaultTransport)}
```
```
traceparent: 00-41d4b544eb9146b06693c7cf28cef96c-87109c693ce84f42-01
             │  └ trace ID (32 hex)              └ parent span ID  └ flags: 01 = sampled
             └ version
```

## How it works
**5 actors:**
- **Your code** — its job: start and end spans and pass `ctx` along, via `tracer.Start(ctx, name)` and `span.End()`.
- **The SDK `TracerProvider`** — its job: decide sampling and give each span its IDs and resource, via the sampler and span processors.
- **The span processor and exporter** — their job: queue ended spans and send them out, via `BatchSpanProcessor` and an exporter (stdout, in-memory, OTLP).
- **The propagator** — its job: copy the span context into and out of requests, via `traceparent`/`tracestate` headers or gRPC metadata.
- **Instrumentation libraries** — their job: create client and server spans around each call, via `otelhttp` handler/transport and `otelgrpc` stats handlers.

```
[service A, local]                                     [service B, local]
tracer.Start(ctx,"checkout") ─► otelhttp.Transport           otelhttp.Handler
  span IDs from the SDK           ├ client span "GET"        ├ Extract traceparent ─► server span
                                  └ Inject traceparent ═══ HTTP ═══►   parent = client span (remote)
   ended spans ─► BatchSpanProcessor ─(5 s, ForceFlush, Shutdown)─► exporter ═══► backend
```

1. **Global defaults (before setup).** Until `SetTextMapPropagator` runs, the global propagator is a no-op, and until `SetTracerProvider` runs, the global provider is a no-op `TracerProvider` ✅[^otel-pkg]. Lab: the propagator's fields were `[]` and a span from `otel.Tracer` was neither recording nor valid ✅[^lab]. After setting `TraceContext` plus `Baggage` the fields were `baggage`, `traceparent` and `tracestate` ✅[^lab]; `TraceContext` carries `traceparent` and `tracestate`, `Baggage` the W3C Baggage header ✅[^prop-pkg].
2. **The provider (your code → SDK).**
   - The default sampler is `ParentBased(root=AlwaysOn)` ✅[^sdk-spec]; lab: a root span from a default provider was sampled ✅[^lab].
   - `resource.Default()` carries a default `service.name` and SDK attributes; without `OTEL_SERVICE_NAME` or `OTEL_RESOURCE_ATTRIBUTES` the name is `unknown_service:` plus the executable name, and `OTEL_SERVICE_NAME` wins over a `service.name` in `OTEL_RESOURCE_ATTRIBUTES` ✅[^resource-pkg]. `resource.Merge` returns an error containing `ErrSchemaURLConflict` when the two schema URLs differ and both are non-empty ✅[^resource-pkg]. Lab: merging `resource.Default()` with a schemaless resource worked and kept the schema URL `https://opentelemetry.io/schemas/1.45.0`, and merging it with a `…/1.4.0` resource failed with `ErrSchemaURLConflict` ✅[^lab].
3. **Export (SDK → exporter).** The batch processor's defaults are a 5,000 ms batch timeout, a 2,048-span queue, 512 spans per export and a 30,000 ms export timeout, each also settable by an `OTEL_BSP_*` variable ✅[^sdktrace-pkg]. Besides the timer, the processor exports as soon as a full batch (512) is queued ✅[^bsp-src]. `ForceFlush` exports all spans not yet exported, and the package says to call `Shutdown` before the program exits to flush pending spans ✅[^sdktrace-pkg] ✅[^sdk-spec]. Lab with a counting exporter: 0 spans exported right after three `End` calls, 5 after two more `End` calls and a `ForceFlush`, still 5 after a sixth `End`, 6 after `Shutdown`, and a span started after `Shutdown` was not recording ✅[^lab]. The stdout exporter (`stdouttrace`) is for testing and debugging, not production ✅[^stdout-pkg]; the getting-started guide wires it with `WithBatcher` and calls the shutdown function on exit ✅[^getting-started].
4. **Propagation over HTTP (`otelhttp`).** `NewTransport` starts a client span and injects the span context into the outgoing headers; both it and the handler use the global propagator unless `WithPropagators` is given ✅[^otelhttp-pkg]. `traceparent` is `version-traceid-parentid-traceflags` in 2, 32, 16 and 2 lowercase hex digits; all-zero IDs are invalid, and the lowest flag bit means sampled ✅[^w3c]. Lab, one request from a `checkout` span ✅[^lab], as follows:

   | Propagator | Header at the server | Server span |
   |---|---|---|
   | none (default) | `""` | new trace `153598d8…`, no parent; client trace `d8815d69…` |
   | `TraceContext` + `Baggage` | `00-41d4b544eb9146b06693c7cf28cef96c-87109c693ce84f42-01` | trace `41d4b544…`, parent `87109c69` (remote) = the client span |
5. **Span names and attributes (`otelhttp`).** A span name should be the most general string for a class of spans: `get_user`, not `get_user/314159` ✅[^trace-api]. HTTP server spans should be named `{method} {http.route}`, or `{method}` alone, and instrumentation must not default to the URI path ✅[^semconv-http]. The client span's default name is the HTTP method for the nine standard methods, and `HTTP` for others ✅[^otelhttp-pkg]; in v0.73.0 the server handler's default name comes from the semantic conventions, not the `operation` argument, and is set again after the handler when `ServeMux` filled `r.Pattern` ✅[^otelhttp-src]. Lab with `mux.HandleFunc("GET /users/{id}", …)` and `NewHandler(mux, "server")`: client span `GET`, server span `GET /users/{id}`, server attributes `client.address`, `http.request.method`, `http.response.body.size`, `http.response.status_code`, `network.peer.address`, `network.peer.port`, `network.protocol.version`, `server.address`, `server.port`, `url.path`, `url.scheme`, `user_agent.original` and no `http.route` ✅[^lab]. `WithRouteTracking` (new in v0.73.0, not run here) lets `RouteMiddleware` record the matched route on the server span when middleware in between copies the request ✅[^otelhttp-pkg]; setting `http.route` from `r.Pattern` inside the handler added it ✅[^lab].
6. **Propagation over gRPC (`otelgrpc`).** `NewServerHandler` and `NewClientHandler` return `stats.Handler`s; v0.73.0 exports no interceptor functions, and its remaining interceptor options (`InterceptorFilter`, `WithInterceptorFilter`) are deprecated with "Use stats handlers instead" ✅[^otelgrpc-pkg]. RPC spans should be named after `rpc.method`, and for gRPC `rpc.system.name` must be `grpc`; on server spans only `UNKNOWN`, `DEADLINE_EXCEEDED`, `UNIMPLEMENTED`, `INTERNAL`, `UNAVAILABLE` and `DATA_LOSS` should be considered errors, on client spans every code except `OK` ✅[^semconv-rpc]. Lab over `bufconn`: the handler's metadata held `traceparent=[00-a9059b97…-dd81d776…-01]`; both spans were named `greet.v1.GreeterService/SayHello` with `rpc.method`, `rpc.status_code`, `rpc.system.name` and `server.address`; for a `NotFound` call the client span was `Error` and the server span `Unset` ✅[^lab].
7. **Logs joined to traces (your code).** The OpenTelemetry log data model has `TraceId`, `SpanId` and `TraceFlags` fields for records made during request processing ✅[^logs-dm]. With `slog`, a wrapper handler that reads `trace.SpanContextFromContext(ctx)` adds them, but only for calls that pass the context ✅[^lab], as follows:
   ```go
   func (h traceHandler) Handle(ctx context.Context, r slog.Record) error {
   	if sc := trace.SpanContextFromContext(ctx); sc.IsValid() {
   		r.AddAttrs(slog.String("trace_id", sc.TraceID().String()), slog.String("span_id", sc.SpanID().String()))
   	}
   	return h.Handler.Handle(ctx, r)
   }
   ```
   Lab: `logger.InfoContext(r.Context(), "loading user")` printed `"trace_id":"41d4b544eb9146b06693c7cf28cef96c","span_id":"2af17243c90a3c4e"` (the server span), and `logger.Info(…)` in the same handler printed no IDs ✅[^lab]. The `otelslog` bridge (v0.21.1) is the other route: an `slog.Handler` that sends records to the OpenTelemetry Logs API through the global `LoggerProvider` ✅[^otelslog-pkg] (not run here).
8. **Status, events and limits (your code → SDK).** `RecordError` records an `exception` event and does not change the status; `SetStatus` does not lower a status already set higher (`Ok` > `Error` > `Unset`) ✅[^trace-pkg] ✅[^instrumentation]. Lab: `RecordError` alone left `Unset` with an `exception` event; adding `SetStatus(codes.Error, "disk full")` gave `Error`; `Ok` then `Error` stayed `Ok` ✅[^lab]. The default limit is 128 attributes per span (`OTEL_SPAN_ATTRIBUTE_COUNT_LIMIT`) ✅[^sdktrace-pkg]; lab: 200 attributes set, 128 kept, 72 dropped ✅[^lab].
9. **Sampling (SDK).** `ParentBased` follows the parent's decision; by default a sampled remote parent gives `AlwaysOn` and an unsampled one `AlwaysOff` ✅[^sdk-spec]. Lab with `ParentBased(TraceIDRatioBased(0))`: a root span was not sampled or recording, a child of a sampled remote parent (`0af7651916cd43dd8448eb211c80319c`) was sampled, and 1 span reached the recorder ✅[^lab].

## Worked example
One run of `go run ./cmd/otellab` (Go 1.27.4, otel v1.48.0, otelhttp and otelgrpc v0.73.0, `--network none`, 2026-12-12), output in `out/otel.txt` ✅[^lab], as follows:
1. A root span `checkout` (`50277960…`) started from a provider with a `tracetest.SpanRecorder`; propagator `TraceContext` + `Baggage` set.
2. `http.Client` with `otelhttp.NewTransport` called `/users/42`: client span `GET` (`87109c69…`) injected `traceparent: 00-41d4b544eb9146b06693c7cf28cef96c-87109c693ce84f42-01`.
3. The server's `otelhttp.NewHandler` extracted it: server span `GET /users/{id}` in trace `41d4b544…`, parent `87109c69` marked remote.
4. Inside the handler, `logger.InfoContext` printed `trace_id` `41d4b544eb9146b06693c7cf28cef96c` and `span_id` `2af17243c90a3c4e`, the server span's ID.
5. A new `checkout` span over gRPC (trace `a9059b97…`): client and server spans `greet.v1.GreeterService/SayHello` in one trace, `rpc.status_code=OK`, then `NOT_FOUND` with client `Error` and server `Unset`.
6. A batch provider exported 0 spans before `ForceFlush` and all 6 after `Shutdown`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| No `otel.SetTextMapPropagator` | No `traceparent` sent; each service starts its own trace ✅[^lab] | The global default is a no-op ✅[^otel-pkg] |
| Program exits without `tp.Shutdown` | Spans still queued are never exported (0 exported before a flush in the lab) ✅[^lab] | The batch processor exports on a 5 s timer ✅[^sdktrace-pkg], a full batch of 512 ✅[^bsp-src], `ForceFlush` or `Shutdown` ✅[^sdktrace-pkg] |
| Child started from `context.Background()` | New trace (`7b70e148…` instead of the parent's `047b49ef…`), no parent ✅[^lab] | The parent travels only in `ctx` ✅[^instrumentation] |
| `logger.Info` instead of `logger.InfoContext` | No `trace_id` on the record ✅[^lab] | The handler sees only the context it is given |
| `WithSpanNameFormatter` returning `r.Method + " " + r.Pattern` | `GET GET /users/{id}` ✅[^lab] | `r.Pattern` already starts with the method, and the formatter runs again after `ServeMux` sets it ✅[^otelhttp-src] |
| URL path as span name (`/users/42`) | One name per user | Names must be low-cardinality ✅[^trace-api] ✅[^semconv-http]; put IDs in attributes |
| `NotFound` on a gRPC server span | Status `Unset` (client span `Error`) ✅[^lab] | On server spans only six codes should be considered errors ✅[^semconv-rpc] |
| `RecordError` without `SetStatus` | Status stays `Unset` ✅[^lab] | The guide highly recommends `SetStatus(codes.Error, …)` as well ✅[^instrumentation] |
| More than 128 attributes | Extra attributes dropped, counted in `DroppedAttributes` ✅[^lab] | Default attribute count limit ✅[^sdktrace-pkg] |
| Merging resources with different schema URLs | `ErrSchemaURLConflict` ✅[^lab] ✅[^resource-pkg] | Use `NewSchemaless` for your own attributes, or the same semantic-conventions version as `resource.Default()` |
| `TraceIDRatioBased` in new code | Works in Go v1.48.0 ✅[^lab] | The specification deprecates `TraceIdRatioBased` in favour of `ProbabilitySampler`, which is still marked Development, and SDKs keep the old sampler unchanged until at least 2027-01-01 ✅[^sdk-spec] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `BatchSpanProcessor` (`WithBatcher`) | Spans are exported in batches of up to 512 ✅[^sdktrace-pkg] | Needs `ForceFlush`/`Shutdown`; up to 5 s delay ✅[^lab] |
| `otelgrpc` stats handlers | One option per server or client; the only instrumentation form v0.73.0 exports ✅[^otelgrpc-pkg] | Attribute names follow the newer RPC conventions (`rpc.system.name`, `rpc.status_code`) ✅[^lab] ✅[^semconv-rpc], so dashboards built on older names need updating |
| Custom `slog` handler for IDs | Any `slog` backend gets `trace_id`/`span_id` ✅[^lab] | Only calls that pass `ctx`; logs stay outside the OpenTelemetry pipeline |
| `otelslog` bridge | Logs go through the OpenTelemetry Logs API ✅[^otelslog-pkg] | Needs a `LoggerProvider` and exporter as well |

## Takeaways
- Set the `TraceContext` propagator and the tracer provider at start-up, and `defer tp.Shutdown(ctx)` in `main` before any `os.Exit`. [rule-candidate]
- Start child spans from the `ctx` returned by the parent's `Start`, including in goroutines. [rule-candidate]
- Log with `InfoContext`/`ErrorContext` and a handler that adds `trace_id` and `span_id`. [rule-candidate]
- Name spans by route or RPC method, never by a URL path or ID; put IDs in attributes. [rule-candidate]
- Pair `RecordError` with `SetStatus(codes.Error, …)`.

## Verification status
- Verified: 71 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/lab-setup.md` — the Go 1.27.4 lab. This doc's run: `research/go/go-ecosystem-2026-12-12/cmd/otellab/` via `run.sh`, output `out/otel.txt`, `--network none`, linux/amd64, 2026-12-12. [^lab]
- [otel package](https://pkg.go.dev/go.opentelemetry.io/otel) — OpenTelemetry Authors, v1.48.0. Rank 1. Backs: How it works 1, Edge cases (no-op global propagator and tracer provider). [^otel-pkg]
- [propagation package](https://pkg.go.dev/go.opentelemetry.io/otel/propagation) — OpenTelemetry Authors, v1.48.0. Rank 1. Backs: How it works 1. [^prop-pkg]
- [trace package (API)](https://pkg.go.dev/go.opentelemetry.io/otel/trace) — OpenTelemetry Authors, v1.48.0. Rank 1. Backs: How it works 8 (`RecordError`, `SetStatus` order). [^trace-pkg]
- [sdk/trace package](https://pkg.go.dev/go.opentelemetry.io/otel/sdk/trace) — OpenTelemetry Authors, v1.48.0. Rank 1. Backs: How it works 3, 8; Edge cases; Trade-offs (batch defaults, `ForceFlush`, `Shutdown`, attribute limit). [^sdktrace-pkg]
- [sdk/resource package](https://pkg.go.dev/go.opentelemetry.io/otel/sdk/resource) — OpenTelemetry Authors, v1.48.0. Rank 1. Backs: How it works 2, Edge cases. [^resource-pkg]
- [stdouttrace package](https://pkg.go.dev/go.opentelemetry.io/otel/exporters/stdout/stdouttrace) — OpenTelemetry Authors, v1.48.0. Rank 1. Backs: How it works 3. [^stdout-pkg]
- [otelhttp package](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/net/http/otelhttp) — OpenTelemetry Authors, v0.73.0. Rank 1. Backs: How it works 4, 5 (`NewTransport` injects, global propagator default, client span name, `WithRouteTracking`). [^otelhttp-pkg]
- [sdk/trace/batch_span_processor.go at v1.48.0](https://github.com/open-telemetry/opentelemetry-go/blob/v1.48.0/sdk/trace/batch_span_processor.go) — OpenTelemetry Authors, 2026. Rank 1. Backs: How it works 3, Edge cases (a full batch of `MaxExportBatchSize` is exported at once). [^bsp-src]
- [otelhttp/handler.go at v0.73.0](https://github.com/open-telemetry/opentelemetry-go-contrib/blob/instrumentation/net/http/otelhttp/v0.73.0/instrumentation/net/http/otelhttp/handler.go) — OpenTelemetry Authors, 2026. Rank 1. Backs: How it works 5, Edge cases (default name from semantic conventions; renamed after the handler when `r.Pattern` is set). [^otelhttp-src]
- [otelgrpc package](https://pkg.go.dev/go.opentelemetry.io/contrib/instrumentation/google.golang.org/grpc/otelgrpc) — OpenTelemetry Authors, v0.73.0. Rank 1. Backs: How it works 6, Trade-offs. [^otelgrpc-pkg]
- [otelslog package](https://pkg.go.dev/go.opentelemetry.io/contrib/bridges/otelslog) — OpenTelemetry Authors, v0.21.1. Rank 1. Backs: How it works 7, Trade-offs. [^otelslog-pkg]
- [Getting Started by Example (Go)](https://opentelemetry.io/docs/languages/go/getting-started/) — OpenTelemetry project, living. Rank 1. Backs: How it works 3. [^getting-started]
- [Instrumentation (Go)](https://opentelemetry.io/docs/languages/go/instrumentation/) — OpenTelemetry project, living. Rank 1. Backs: How it works 8, Edge cases (child spans from the returned `ctx`, `RecordError` plus `SetStatus`). [^instrumentation]
- [Tracing API](https://opentelemetry.io/docs/specs/otel/trace/api/) — OpenTelemetry specification, living. Rank 1. Backs: How it works 5, Edge cases (span names). [^trace-api]
- [Tracing SDK](https://opentelemetry.io/docs/specs/otel/trace/sdk/) — OpenTelemetry specification, living. Rank 1. Backs: How it works 2, 3, 9; Edge cases (default sampler, `ParentBased` defaults, `ForceFlush`, `TraceIdRatioBased` deprecated). [^sdk-spec]
- [Trace Context](https://www.w3.org/TR/trace-context/) — W3C, 2021 (Recommendation). Rank 1. Backs: How it works 4 (`traceparent` format). [^w3c]
- [Semantic conventions for HTTP spans](https://opentelemetry.io/docs/specs/semconv/http/http-spans/) — OpenTelemetry, living. Rank 1. Backs: How it works 5, Edge cases. [^semconv-http]
- [Semantic conventions for RPC spans](https://opentelemetry.io/docs/specs/semconv/rpc/rpc-spans/) and [for gRPC](https://opentelemetry.io/docs/specs/semconv/rpc/grpc/) — OpenTelemetry, living. Rank 1. Backs: How it works 6, Edge cases, Trade-offs. [^semconv-rpc]
- [Logs Data Model](https://opentelemetry.io/docs/specs/otel/logs/data-model/) — OpenTelemetry specification, living. Rank 1. Backs: How it works 7. [^logs-dm]

## Related
- `go/best-practices/logging-and-observability.md` — `GB-M7` metric cardinality overflow, `slog` practices.
- `go/standard-library/log-and-slog.md` — `slog` handlers and `InfoContext`.
- `go/ecosystem/grpc-and-protobuf-services.md` — the gRPC service traced here.
- `go/concurrency/context-and-cancellation.md` — how `ctx` flows through calls.
- `rust/ecosystem/tracing-and-observability.md` — the same ideas in Rust.
