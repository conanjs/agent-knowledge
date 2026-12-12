---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.21–1.27 (log/slog: Go ≥ 1.21; runtime/metrics: Go ≥ 1.16; runtime/trace.FlightRecorder: Go ≥ 1.25; slog.NewMultiHandler: Go ≥ 1.26)", "Prometheus & OpenTelemetry Metrics SDK"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, best-practices, logging, slog, observability, metrics, runtime-metrics, flight-recorder, cardinality, opentelemetry, prometheus]
ranked-sources: true
---

# Go best practices: structured logging and observability

## Summary
**TL;DR:** Seven production practices (`GB-M1` to `GB-M7`) for Go logging, runtime metrics, and continuous tracing. Use `slog.LogAttrs` (the call form the `log/slog` docs name as most efficient) and `slog.LogValuer` to cut hot-path logging work and redact secrets centrally, toggle log levels dynamically with `slog.LevelVar` on an admin-only endpoint, read runtime stats from `runtime/metrics` instead of Stop-The-World `runtime.ReadMemStats`, capture tail-latency anomalies with Go 1.25's `runtime/trace.FlightRecorder`, and keep unbounded IDs out of metric labels so neither Prometheus nor OpenTelemetry's 2,000-series overflow cap breaks dashboards.
**Use this when:** instrumenting a Go service with `log/slog`, exporting runtime or business metrics, capturing execution traces on rare latency spikes, or reviewing logging and telemetry code for performance or PII leaks.
**Not this doc:** `log/slog` API walkthrough (`TextHandler`, `JSONHandler`, `ReplaceAttr`, `slogtest`) → `go/standard-library/log-and-slog.md`; pprof profiles, `goroutineleak`, and PGO → `go/runtime/profiling-and-diagnostics.md`; cross-language structured logging standards → `operations/structured-logging.md`; keeping debug endpoints off the public mux → `go/best-practices/services-and-operations.md` (`GB-O5`).

## Scope
Covers seven production observability practices (`GB-M1` to `GB-M7`) verified against official Go package docs (`log/slog`, `runtime/metrics`, `runtime/trace`), the Go 1.27.4 runtime source (`mstats.go`, `metrics.go`), the Go 1.26 release notes, the Go blog, the Prometheus instrumentation and naming docs, the OpenTelemetry specification (Metrics SDK, Prometheus compatibility), and the OpenTelemetry Collector's Prometheus exporter README, with `slog`, `runtime/metrics`, and `FlightRecorder` also run offline in `golang:1.27.4` (`research/go/go-expansion-2026-12-12/`) on 2026-12-12 ✅[^lab].

How to read the **Applies** column: `always` (use by default), `hot path` (code running per request at high rate), `service` (long-running services), `check version` (requires the Go version in front-matter).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Cardinality | The number of distinct label-value combinations on a metric | The number of separate filing folders created for one report type |
| Stop-The-World (STW) | Pausing every goroutine simultaneously so the runtime can inspect consistent state | Freezing every player on a field to take one headcount photo |
| Flight recorder | A rolling in-memory ring buffer of recent runtime trace events saved only when an anomaly occurs | A dashboard camera that overwrites old footage until a crash locks the last minute |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| `slog` setup, `SetDefault`, `With`, `WithGroup`, `go vet` slog check, `slog.DiscardHandler` | `go/standard-library/log-and-slog.md` |
| Keep `/debug/pprof` and `/debug/vars` on a `127.0.0.1` admin listener | `go/best-practices/services-and-operations.md` (`GB-O5`) |
| Stable event names, JSON to stdout, correlation fields across languages | `operations/structured-logging.md` |
| CPU, heap, block, mutex, and `goroutineleak` profiling | `go/runtime/profiling-and-diagnostics.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-M1` | High-rate request logging with `logger.Info(msg, "k", v)` or expensive formatting in `Debug(...)` arguments | Use `slog.LogAttrs` with typed `slog.Attr` on hot paths, and guard expensive debug computations with `logger.Enabled(ctx, level)` or `slog.LogValuer` | hot path | The `log/slog` docs call `LogAttrs` the most efficient way to log because accepting only `Attr`s lets it avoid allocation ✅[^slog-pkg] ✅[^blog-slog]; Go evaluates regular call arguments before checking log level, whereas `LogValuer.LogValue` runs only when the record is enabled ✅[^slog-pkg]. Measured gap depends on the values: in the Go 1.27.4 lab both forms made 0 allocations with two small attributes (see Lookup notes) ✅[^lab] |
| `GB-M2` | Secrets, tokens, or PII structs passed directly to logs, relying on callers to remember redaction | Implement `slog.LogValuer` on sensitive domain types so every log site redacts them automatically | always | `LogValuer` lets a type control its own logged `slog.Value` centrally, invoked by any standard handler ✅[^slog-pkg] |
| `GB-M3` | Restarting a service to turn on `DEBUG` logs during an incident | Wire a `*slog.LevelVar` into `HandlerOptions.Level` and expose a change handler on an authenticated localhost/admin listener | service | `LevelVar` is safe for use by multiple goroutines and its zero value is `LevelInfo` ✅[^slog-pkg], so the level changes at runtime without a restart |
| `GB-M4` | Request/trace correlation IDs passed manually on every log call | Call `*Context` methods (`InfoContext`, `ErrorContext`) and wrap a `slog.Handler` that clones the record (`r.Clone()`) and appends context attributes | service | Context methods pass `ctx` into `Handler.Handle`; canceling `ctx` does not drop the log record ✅[^slog-pkg] |
| `GB-M5` | Calling `runtime.ReadMemStats` in a metrics scrape or health handler | Read memory and GC metrics through `runtime/metrics.Read` instead of `runtime.ReadMemStats` | service | In the Go 1.27.4 runtime source, `runtime.ReadMemStats` calls `stopTheWorld(stwReadMemStats)` before filling `MemStats` ✅[^mstats-src], while `runtime/metrics.Read` takes the runtime's internal `metricsLock` and makes no stop-the-world call ✅[^metrics-src]; `runtime/metrics` also exposes GC pause histograms (`/sched/pauses/total/gc:seconds`) ✅[^metrics-pkg] |
| `GB-M6` | Rare production tail-latency spikes that vanish before manual `pprof` or `trace.Start` can catch them | Keep a `runtime/trace.FlightRecorder` (Go 1.25+) running with bounded `MinAge`/`MaxBytes` and snapshot via `WriteTo` guarded by `sync.Once` or a rate-limited mutex | check version | `FlightRecorder` keeps a moving window of the most recent trace data in memory; `MaxBytes` takes precedence over `MinAge`; at most one recorder active and one `WriteTo` call at a time ✅[^trace-pkg]; the Go blog's example snapshots the trace once (`sync.Once`) on the first response slower than 100 ms ✅[^blog-flight] |
| `GB-M7` | Putting `user_id`, request IDs, emails, or raw URL paths into Prometheus or OpenTelemetry metric labels | Restrict metric labels to low-cardinality bounded enums (route templates like `/orders/{id}`, status class); put high-cardinality IDs in logs and traces | service | Prometheus: each labelset is an additional time series with RAM, CPU, disk and network cost ✅[^prom-inst], and labels must not hold unbounded values such as user IDs or email addresses ✅[^prom-naming]; the OTel Metrics SDK specification sets a default limit of 2,000 data points per instrument per collection cycle (a SHOULD) and aggregates the excess under the attribute `otel.metric.overflow=true` ✅[^otel-spec] |

## Lookup notes

### `GB-M1` and `GB-M2`: Why `LogValuer` beats caller-side redaction and `Debug` string building
Because Go evaluates every argument expression before calling `logger.Debug("payload", "dump", expensiveDump(req))`, an expensive formatter runs even when `DEBUG` is disabled. Checking `if logger.Enabled(ctx, slog.LevelDebug)` or implementing `slog.LogValuer` avoids that wasted work because handlers invoke `LogValue()` only for enabled records ✅[^slog-pkg]. Implementing `LogValuer` on secret types (`type APIToken string`) guarantees that even an accidental `logger.Info("auth", "token", tok)` prints `[REDACTED]` ✅[^slog-pkg]. In the Go 1.27.4 lab, `var lv slog.LevelVar` defaulted to `INFO` with `lazy.LogValue()` called `0` times on `logger.Debug`; after `lv.Set(slog.LevelDebug)`, `LogValue()` ran once (`debugLazyCalls=1`) and logged `"token":"[REDACTED]"` ✅[^lab].

**Measured allocations (`GB-M1`).** `testing.AllocsPerRun(100, …)` in the same lab (Go 1.27.4, `linux/amd64`) gave `0` allocations per call for **both** `logger.Info("req", "code", 42, "status", "ok")` and `logger.LogAttrs(ctx, slog.LevelInfo, "req", slog.Int("code", 42), slog.String("status", "ok"))`, with `slog.DiscardHandler` and with a `JSONHandler` writing to `io.Discard` ✅[^lab]. So under these conditions — two attributes, a small `int` and a short `string`, an enabled `INFO` record — `LogAttrs` bought nothing measurable over `Info`. The run did not test larger values, more attributes, or other handlers; benchmark your own call sites before rewriting `Info` calls to `LogAttrs`.

### `GB-M3` and `slog.NewMultiHandler` (Go 1.26+)
- Pass `&levelVar` to `slog.HandlerOptions{Level: &levelVar}` and change levels at runtime with `levelVar.Set(slog.LevelDebug)` ✅[^slog-pkg]. Keep any HTTP endpoint that calls `levelVar.Set` on the admin-only listener (`GB-O5`), never the public mux.
- When fanning logs out to multiple sinks with Go 1.26's `slog.NewMultiHandler(h1, h2)` ✅[^go126], remember that `Enabled` returns `true` if **any** child handler is enabled ✅[^slog-pkg]; pair an expensive debug sink carefully with a quiet production sink so `Enabled` does not force extra work unnecessarily. In the Go 1.27.4 lab, a `MultiHandler` combining an `INFO` handler and an `ERROR` handler reported `Enabled(Info)=true`, `Enabled(Debug)=false`, and wrote `57` bytes to the `INFO` buffer and `0` bytes to the `ERROR` buffer on `Info("hello-multi")` ✅[^lab].

### `GB-M5`: Migrating from deprecated `/gc/pauses:seconds`
In `runtime/metrics`, prefer `/sched/pauses/total/gc:seconds` and `/sched/pauses/stopping/gc:seconds` (both `KindFloat64Histogram`) rather than the deprecated `/gc/pauses:seconds` ✅[^metrics-pkg]. Reuse the `[]metrics.Sample` slice across scrapes to avoid per-scrape allocations ✅[^metrics-pkg].

### `GB-M6`: `FlightRecorder` concurrency and configuration rules
```go
fr := trace.NewFlightRecorder(trace.FlightRecorderConfig{
	MinAge:   5 * time.Second,
	MaxBytes: 4 << 20, // 4 MiB hard cap; takes precedence over MinAge
})
if err := fr.Start(); err != nil {
	return err
}
defer fr.Stop()
```
Two rules from the `runtime/trace` documentation prevent runtime errors ✅[^trace-pkg] ✅[^blog-flight]:
1. At most **one** `FlightRecorder` may be active in a process at a time (it can coexist with an explicit `trace.Start`).
2. Only **one** goroutine may call `fr.WriteTo(w)` at a time — concurrent calls fail with an error, so guard anomaly triggers (for example, a slow HTTP request > 2 s) with a `sync.Once`, `atomic.Bool`, or cooldown mutex so a latency storm captures one clean snapshot rather than racing on `WriteTo`. In the Go 1.27.4 lab, `fr.Start()` succeeded, a second `fr2.Start()` returned `flight recorder already enabled`, `fr.WriteTo` emitted `2478` bytes (`writeErr=<nil>`), and `runtime/metrics.Read` returned `KindFloat64Histogram` (`kind=3`) for `/sched/pauses/total/gc:seconds` ✅[^lab].

### `GB-M7`: Detecting OpenTelemetry cardinality overflow
When an OpenTelemetry instrument exceeds its SDK cardinality limit (default **2,000** data points per collection cycle), the SDK aggregates further measurements into one series carrying the single attribute `otel.metric.overflow=true`, and measurements must not be double-counted or dropped ✅[^otel-spec]. Exporters to Prometheus replace discouraged characters with `_` ✅[^otel-prom], so the series appears as `otel_metric_overflow="true"`. The instrument's total stays whole, but filtered dashboards and per-route SLOs silently undercount. Alert on the presence of `otel_metric_overflow="true"`, and keep resource attributes on the `target_info` metric rather than copying them onto every series ✅[^otel-prom]; in the Collector's Prometheus exporter, `resource_to_telemetry_conversion` (disabled by default, deprecated in favour of `resource_constant_labels`) is the setting that copies them ✅[^prom-exporter].

## Takeaways
- Use `slog.LogAttrs` on hot paths when a benchmark shows it helps (with two small attributes in the Go 1.27.4 lab, `Info` also made 0 allocations), and implement `slog.LogValuer` on every type that holds secrets or PII. [rule-candidate]
- Wire `*slog.LevelVar` for runtime debug toggling (admin listener only) and use `*Context` log methods with a wrapping `slog.Handler` for request/trace correlation. [rule-candidate]
- Read Go memory and GC stats from `runtime/metrics`, never `runtime.ReadMemStats` in hot or frequent scrape paths. [rule-candidate]
- Keep metric labels strictly bounded (route templates, status classes, enum values) and alert on `otel_metric_overflow="true"`; send unbounded IDs to logs and traces. [rule-candidate]
- Use Go 1.25's `runtime/trace.FlightRecorder` with bounded `MaxBytes` and synchronized `WriteTo` triggers to capture intermittent tail-latency spikes.

## Verification status
- Verified: 33 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/lab-setup.md` — offline Go 1.27.4 lab (`golang:1.27.4`, `linux/amd64`, `--network none`, 2026-12-12). Programs and captured output: `research/go/go-expansion-2026-12-12/out/run.txt`. [^lab]
- [Package log/slog](https://pkg.go.dev/log/slog) — Go team, Go 1.27. Rank 1. Backs: `GB-M1`–`GB-M4`, Lookup notes (`LogAttrs`, `LogValuer`, `LevelVar`, `NewMultiHandler`). [^slog-pkg]
- [runtime/mstats.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/mstats.go) — Go team, 2026. Rank 1. Backs: `GB-M5` (`ReadMemStats` calls `stopTheWorld`). [^mstats-src]
- [runtime/metrics.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/runtime/metrics.go) — Go team, 2026. Rank 1. Backs: `GB-M5` (`readMetrics` takes `metricsLock`, no stop-the-world call). [^metrics-src]
- [Package runtime/metrics](https://pkg.go.dev/runtime/metrics) — Go team, Go 1.27. Rank 1. Backs: `GB-M5`, Lookup notes (`Read`, `/sched/pauses/total/gc:seconds`, deprecated `/gc/pauses:seconds`). [^metrics-pkg]
- [Package runtime/trace](https://pkg.go.dev/runtime/trace) — Go team, Go 1.27. Rank 1. Backs: `GB-M6`, Lookup notes (`FlightRecorderConfig`, `MaxBytes` precedence, single active recorder and single `WriteTo`). [^trace-pkg]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: Lookup notes (`slog.NewMultiHandler`). [^go126]
- [Instrumentation](https://prometheus.io/docs/practices/instrumentation/#do-not-overuse-labels) — Prometheus project, living. Rank 1. Backs: `GB-M7` (each labelset is an additional time series). [^prom-inst]
- [Metric and label naming](https://prometheus.io/docs/practices/naming/#labels) — Prometheus project, living. Rank 1. Backs: `GB-M7` (no unbounded label values such as user IDs or email addresses). [^prom-naming]
- [Metrics SDK](https://opentelemetry.io/docs/specs/otel/metrics/sdk/#cardinality-limits) — OpenTelemetry specification, living. Rank 1. Backs: `GB-M7`, Lookup notes (default 2,000 limit, `otel.metric.overflow=true`, no double-counting or dropping). [^otel-spec]
- [Prometheus and OpenMetrics Compatibility](https://opentelemetry.io/docs/specs/otel/compatibility/prometheus_and_openmetrics/) — OpenTelemetry specification, living. Rank 1. Backs: Lookup notes (`_` replacement of discouraged characters, resource to `target_info`). [^otel-prom]
- [Prometheus Exporter README](https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/exporter/prometheusexporter/README.md) — OpenTelemetry Collector contrib, living. Rank 1. Backs: Lookup notes (`resource_to_telemetry_conversion` default and deprecation). [^prom-exporter]
- [Structured Logging with slog](https://go.dev/blog/slog) — Jonathan Amsterdam, Go blog, 2023. Rank 4. Backs: `GB-M1` (`LogAttrs` and `Attr` to minimize allocations). [^blog-slog]
- [Flight Recorder in Go 1.25](https://go.dev/blog/flight-recorder) — Carlos Amedee and Michael Knyszek, Go blog, 2025. Rank 4. Backs: `GB-M6` (snapshot-once-on-slow-request example). [^blog-flight]

## Related
- `go/standard-library/log-and-slog.md` — `log/slog` API mechanics and lab measurements.
- `go/runtime/profiling-and-diagnostics.md` — `pprof`, `runtime/metrics` table, `goroutineleak`, and PGO.
- `go/best-practices/services-and-operations.md` — admin listener isolation (`GB-O5`).
- `operations/structured-logging.md` — cross-language structured logging guidelines.
