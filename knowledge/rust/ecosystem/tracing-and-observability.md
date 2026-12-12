---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "Lab versions (built and run, Windows 11 x64, offline, 2026-12-12): tracing 0.1.44, tracing-subscriber 0.3.23", "Docs only, latest on docs.rs on 2026-12-12: tracing-opentelemetry 0.34.0, opentelemetry 0.33.1, opentelemetry_sdk 0.33.1, opentelemetry-otlp 0.33.1"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, observability, tracing, tracing-subscriber, tracing-opentelemetry, opentelemetry, spans, structured-logging, env-filter]
ranked-sources: true
---

# Structured logging and distributed tracing (`tracing` and OpenTelemetry)

## Summary
**TL;DR:** Rust's `tracing` crate replaces flat string logs with async-aware **spans** (periods of time with parent-child nesting) and structured **events** (key-value points in time) ✅[^tracing]. Libraries emit spans and events using only `tracing`; binaries assemble a pipeline with `tracing-subscriber`'s `Registry` and composable `Layer`s (`fmt::layer()` for text/JSON output, `EnvFilter` or `Targets` for per-target levels, and `tracing-opentelemetry` to export spans over OTLP) ✅[^tracing-sub] ✅[^tracing-otel] ✅[^lab]. `#[tracing::instrument(skip(secret), fields(user = %user))]` automatically attaches span context to every event inside a function while keeping secrets out of logs ✅[^lab] ✅[^tracing].
**Versions:** `tracing 0.1.44` and `tracing-subscriber 0.3.23` (both still the latest on 2026-12-12) were built and run offline; the OpenTelemetry crates (`tracing-opentelemetry 0.34.0`, `opentelemetry`/`opentelemetry_sdk`/`opentelemetry-otlp 0.33.1`) are described from their docs only.
**Use this when:** you set up structured logging for a Rust binary or library, configure `RUST_LOG` filtering, redact secrets in `#[instrument]`, or export spans to an OpenTelemetry collector.
**Not this doc:** async span propagation pitfalls (`span.enter()` vs `.instrument(span)` across `.await` and `tokio::spawn`) → `rust/best-practices/async-tasks-and-coordination.md` (`RB-A8`); redacting credentials in `Debug` impls → `rust/best-practices/untrusted-input-and-secrets.md` (`RB-S7`).

## Problem
Plain `println!` or flat `log::info!("user {} failed", u)` output cannot be queried reliably in log aggregators and loses which concurrent Tokio request produced each line. Conversely, initializing a subscriber inside a library crate panics or silently fails when the application tries to configure its own logging, and careless `#[tracing::instrument]` on functions taking passwords or huge structs logs every argument via `Debug` by default.

## Mental model
**Analogy:** A traditional logger is a single scrolling ticker tape where concurrent requests interleave into unreadable confetti. `tracing` is a set of nested folders (`Span`s) where each dated sticky note (`Event`) carries structured key-value fields and automatically knows which folder stack it belongs to. `tracing-subscriber::Registry` is the mailroom desk, and each `Layer` is a clerk sitting at that desk — one filters by department (`EnvFilter`/`Targets`), one prints readable or JSON lines (`fmt::layer()`), and one mails trace trees to OpenTelemetry (`tracing-opentelemetry`).

**Artifact:** `tracing 0.1.44` + `tracing-subscriber 0.3.23` (`Registry` + `Targets` filter `"warn,cli_tracing=debug"` + `fmt::layer()` + `#[tracing::instrument(skip(secret), fields(user = %user))]`) run offline in `rust_ecosystem_lab` (`src/bin/cli_tracing.rs`) ✅[^lab]:
```rust
#[tracing::instrument(skip(secret), fields(user = %user))]
fn handle_deploy(user: &str, secret: &str, tag: &str) {
    debug!(tag = ?tag, "validating release tag");
    info!(status = "ok", "deploy step completed");
}
```
```console
 WARN other_crate: warn from other_crate passes filter
DEBUG handle_deploy{tag="v2.4.0" user=ana}: cli_tracing: validating release tag tag="v2.4.0"
 INFO handle_deploy{tag="v2.4.0" user=ana}: cli_tracing: deploy step completed status="ok"
```

## How it works

### 1. Instrumentation (`tracing`): libraries emit, binaries collect
- **Events (`trace!`, `debug!`, `info!`, `warn!`, `error!`):** structured key-value records attached to the active span ✅[^tracing]. Use `%val` to record via `Display` (unquoted: `user=ana`) and `?val` to record via `Debug` (quoted: `tag="v2.4.0"`) ✅[^tracing] ✅[^lab].
- **Spans (`info_span!`, `#[tracing::instrument]`):** represent a unit of work with enter/exit/close lifecycles ✅[^tracing]. By default `#[tracing::instrument]` records **every** function argument as a span field (types implementing `tracing::Value` as values, all others via `fmt::Debug`); use `skip(secret)` or `skip_all` (then opt in via `fields(…)`) to exclude credentials, large payloads or non-`Debug` types, and `err` to log `Err` returns automatically ✅[^tracing] ✅[^lab].
- **Library vs binary split:** libraries depend only on `tracing` and must not call `set_global_default()`; when no subscriber is interested in a span or event, it is never constructed ✅[^tracing].

### 2. Composing subscribers (`tracing-subscriber`)
- **`Registry` + `Layer`:** `tracing_subscriber::registry()` stores span hierarchy and extensions once, while stacked `.with(layer)` calls format, filter or export the same spans without duplicating storage ✅[^tracing-sub] ✅[^lab].
- **Filtering (`EnvFilter` vs `Targets`):**
  - `EnvFilter` (requires the `env-filter` feature) parses `RUST_LOG` directives including span-field matching (e.g. `warn,my_service=debug,tower_http=info`) ✅[^tracing-sub].
  - `Targets` (needs only the `std` or `alloc` feature, not `env-filter`) is a lighter-weight filter by target and level (`"warn,cli_tracing=debug"`) ✅[^tracing-targets] ✅[^lab]; either filter can be attached per layer with `.with_filter(…)`, so stdout can show `info` while an OpenTelemetry layer captures `debug` ✅[^tracing-sub].
- **Formatting (`fmt::layer()`):** outputs human-readable text locally or structured JSON (`.json()`, requires the `json` feature) in production containers ✅[^tracing-sub].
- **Bridging `log` crates:** with `tracing-subscriber`'s `tracing-log` feature (enabled by default), `init()` / `try_init()` also set up a `log` compatibility layer, so records from dependencies still using the older `log` facade reach the subscriber ✅[^tracing-sub] ✅[^tracing-init].

### 3. Distributed tracing (`tracing-opentelemetry`)
- **`tracing-opentelemetry::layer().with_tracer(tracer)`** attaches as another `Layer` on the same `Registry`, converting `tracing` spans into OpenTelemetry spans and exporting them via an OTLP exporter (`opentelemetry-otlp` + `opentelemetry_sdk`) ✅[^tracing-otel].
- **Cross-service context propagation:** HTTP/gRPC middleware extracts incoming W3C `traceparent` headers into the root request span (`span.set_parent(cx)`) and injects the active context into outbound `reqwest`/`tonic` headers so traces connect across services ✅[^tracing-otel].
- **Shutdown flush:** `BatchSpanProcessor` buffers spans in memory and exports them in batches; shutting down triggers an export of all buffered spans, and `force_flush()` exports on demand, so call `tracer_provider.shutdown()` during graceful shutdown ✅[^otel-batch].

## Worked example
In `src/bin/cli_tracing.rs` (`tracing 0.1.44`, `tracing-subscriber 0.3.23`, Rust 1.100.0, offline) ✅[^lab]:
1. `Targets` parsed `"warn,cli_tracing=debug"` and combined with `fmt::layer()` on `tracing_subscriber::registry()`.
2. `tracing::debug!(target: "other_crate", …)` was suppressed; `warn!(target: "other_crate", …)` printed `WARN other_crate: warn from other_crate passes filter`.
3. `handle_deploy("ana", "sk_live_do_not_log", "v2.4.0")` opened span `handle_deploy{tag="v2.4.0" user=ana}`: `secret` was omitted by `skip(secret)`, `user` rendered via `%` (`user=ana`), `tag` rendered via `?` (`tag="v2.4.0"`), and both inner `DEBUG` and `INFO` events automatically inherited the span context.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Holding `let _guard = span.enter();` across an `.await` | Spans corrupt across concurrently interleaved Tokio tasks | `enter()` uses thread-local state; use `.instrument(span)` on futures instead (`rust/best-practices/async-tasks-and-coordination.md` `RB-A8`) ✅[^tracing] |
| Putting `#[tracing::instrument]` on a function with a password or token parameter without `skip(…)` | Credential is recorded into span fields and printed/exported | `#[instrument]` records every argument by default (as a value or via `Debug`); prefer `skip_all` on sensitive functions ✅[^tracing] ✅[^lab] |
| Calling `set_global_default` or `fmt().init()` twice (e.g., across parallel unit tests) | Second call returns `Err` / panics | Only one global default subscriber can be installed per process; use `tracing::subscriber::with_default` in tests ✅[^tracing] |
| Enabling `EnvFilter` without `env-filter` feature on `tracing-subscriber` | `EnvFilter` type is unavailable | `EnvFilter` is behind the `env-filter` feature ✅[^tracing-sub]; `Targets` works without it (the lab enabled only `fmt` and `registry`) ✅[^tracing-targets] ✅[^lab] |
| Exiting `main` without shutting down `SdkTracerProvider` | Spans still buffered in the batch processor may never be exported | The SDK recommends calling shutdown before the application exits so all buffered spans are exported ✅[^otel-batch] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `tracing` + `tracing-subscriber` (`fmt`) | Async-aware spans, structured fields, composable layers, `log` bridge ✅[^tracing] ✅[^tracing-sub] | Larger API and compile footprint than bare `log` + `env_logger` |
| `Targets` vs `EnvFilter` | `Targets` is the lighter-weight filter and needs no `env-filter` feature ✅[^tracing-targets] | Only `EnvFilter` supports filtering on span names and field values ✅[^tracing-sub] |
| `fmt::layer().json()` vs text | Machine-queryable JSON logs in production clusters ✅[^tracing-sub] | Harder for humans to scan in a local terminal (pick text in dev, JSON in prod) |
| Adding `tracing-opentelemetry` | End-to-end distributed traces across HTTP/gRPC services ✅[^tracing-otel] | Version alignment across `tracing-opentelemetry`, `opentelemetry` and `opentelemetry-otlp` crates |

## Takeaways
- Libraries depend only on `tracing` and never install a global subscriber; binaries wire `tracing-subscriber::registry()` with `fmt`, filtering and optional OpenTelemetry layers ✅[^tracing] ✅[^tracing-sub]. [rule-candidate]
- Default to `#[tracing::instrument(skip_all, fields(…))]` or explicit `skip(…)` on functions handling secrets or large buffers ✅[^tracing] ✅[^lab]. [rule-candidate]
- Use `%` (`Display`) and `?` (`Debug`) structured fields instead of `format!` inside event messages so logs remain machine-filterable ✅[^tracing] ✅[^lab].
- Always pair `#[instrument]` / spans in async code with `.instrument(span)` rather than holding `span.enter()` across `.await`, and flush OpenTelemetry providers on shutdown ✅[^tracing] ✅[^otel-batch]. [rule-candidate]

## Verification status
- Verified: 49 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/cli_tracing.rs` and `out/cli_tracing.txt`, run offline on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `tracing 0.1.44` and `tracing-subscriber 0.3.23`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- [tracing](https://docs.rs/tracing/) — docs.rs (0.1.44 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways (spans, events, `%`/`?` fields, `#[instrument]`, global default). [^tracing]
- [tracing-subscriber](https://docs.rs/tracing-subscriber/) — docs.rs (0.3.23 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §2, Edge cases, Trade-offs, Takeaways (`Registry`, `Layer`, `EnvFilter`, `with_filter`, `json`, `tracing-log`). [^tracing-sub]
- [Struct `tracing_subscriber::filter::Targets`](https://docs.rs/tracing-subscriber/latest/tracing_subscriber/filter/targets/struct.Targets.html) — docs.rs (0.3.23), living. Rank 1. Backs: How it works §2, Edge cases, Trade-offs (feature requirements; lighter-weight than `EnvFilter`). [^tracing-targets]
- [Trait `tracing_subscriber::util::SubscriberInitExt`](https://docs.rs/tracing-subscriber/latest/tracing_subscriber/util/trait.SubscriberInitExt.html) — docs.rs (0.3.23), living. Rank 1. Backs: How it works §2 (`init` sets up the `log` compatibility layer). [^tracing-init]
- [tracing-opentelemetry](https://docs.rs/tracing-opentelemetry/) — docs.rs (0.34.0 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §3, Trade-offs (`layer().with_tracer`, `OpenTelemetrySpanExt::set_parent`). [^tracing-otel]
- [Struct `opentelemetry_sdk::trace::BatchSpanProcessor`](https://docs.rs/opentelemetry_sdk/latest/opentelemetry_sdk/trace/struct.BatchSpanProcessor.html) — docs.rs (0.33.1 on 2026-12-12), living. Rank 1. Backs: How it works §3, Edge cases, Takeaways (in-memory buffering, export on shutdown and `force_flush`). [^otel-batch]

## Related
- `rust/best-practices/async-tasks-and-coordination.md` — `RB-A8` (`.instrument(span)` on async futures and `tokio::spawn`).
- `rust/best-practices/untrusted-input-and-secrets.md` — `RB-S7` (redacting credentials in `Debug`).
- [crate-landscape-reference.md](crate-landscape-reference.md) — full Rust crate selection catalog.
- [web-http-and-grpc.md](web-http-and-grpc.md) — HTTP and gRPC middleware layers that carry trace context.
