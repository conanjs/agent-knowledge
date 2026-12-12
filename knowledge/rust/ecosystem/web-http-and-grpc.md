---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "reqwest 0.13.5, http 1.6.0 (Windows 11 x64 offline lab of 2026-12-12)", "axum, actix-web, rocket, warp, tonic, prost as documented on docs.rs on 2026-12-12"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, web, http, grpc, axum, actix-web, rocket, warp, tower, hyper, reqwest, tonic, prost]
ranked-sources: true
---

# Rust web frameworks, HTTP clients and gRPC

## Summary
**TL;DR:** Rust's networked-service ecosystem splits across four HTTP server frameworks, one dominant HTTP client (`reqwest`) and one dominant gRPC stack (`tonic` + `prost`). On the server side, `axum` builds directly on `tokio`, `hyper` and `tower` with macro-free extractors ✅[^axum]; `actix-web` runs independent single-threaded workers (thread-per-core) with built-in batteries ✅[^actix-web]; `rocket` uses attribute-macro routing and request guards ✅[^rocket]; and `warp` composes endpoints from `Filter` combinators ✅[^warp]. For outbound HTTP, `reqwest::Client` is an 8-byte `Arc`-backed handle (`size_of::<reqwest::Client>() == 8`) that owns the connection pool and treats 4xx/5xx responses as `Ok(Response)` until you call `error_for_status()` ✅[^lab] ✅[^reqwest]. For service-to-service RPC, `tonic` layers HTTP/2 gRPC over `hyper` and `tower` while `prost` + `tonic-build` compile `.proto` contracts into Rust structs and service traits inside `build.rs` ✅[^tonic] ✅[^prost].
**Use this when:** you choose an HTTP framework for a Rust backend, configure `reqwest` safely in production, or add gRPC with `tonic` and `prost`.
**Not this doc:** end-to-end `axum` + `tower-http` + `sqlx` service with timeouts, body limits and graceful shutdown → `rust/async/building-an-async-http-service.md`; `build.rs` and `OUT_DIR` mechanics → `rust/project-structure/conditional-compilation-and-build-scripts.md`; gRPC protocol internals across languages → `grpc/`.

## Problem
Backend teams hit four common traps in Rust's web ecosystem: creating a fresh `reqwest::Client` per request (destroying TLS session and HTTP keep-alive reuse), forgetting `error_for_status()` so HTTP 404/500 responses silently proceed as `Ok`, choosing a web framework without noticing whether its middleware aligns with `tower` (which `axum` and `tonic` share), or enabling `reqwest`'s `blocking` client inside a Tokio async runtime and panicking when its inner runtime drops.

## Mental model
**Analogy:** `hyper` is the HTTP engine, `tower::Service` is the universal hitch, and `axum` + `tonic` are trailers built for the exact same hitch — one middleware layer (timeouts, tracing, auth, rate limiting) pulls both HTTP and gRPC. `actix-web` is a fleet of self-contained single-driver vans (one runtime per CPU core) with its own custom hitch (`Transform`). `reqwest::Client` is a shared company dispatch pool (`Arc`-sized key fob): clone the fob into every handler, never build a new garage per trip.

**Artifact:** `reqwest 0.13.5` handle size and `error_for_status()` behavior verified offline in `rust_ecosystem_lab` (`src/bin/reqwest_client.rs`, Rust 1.100.0) ✅[^lab]:
```rust
let client = reqwest::Client::builder()
    .connect_timeout(Duration::from_secs(3))
    .timeout(Duration::from_secs(15))
    .build()?;
// size_of::<reqwest::Client>() == 8 (Arc-backed pool handle)

let err = not_found.error_for_status().unwrap_err();
// 200 error_for_status is_ok = true
// 404 error_for_status: is_status=true status=Some(404)
```

## How it works

### 1. HTTP server frameworks compared
- **`axum`** (Tokio project): macro-free routing and typed extractors (`State`, `Path`, `Query`, `Json`) built directly on `hyper` and `tower::Service` ✅[^axum]. Any `tower` or `tower-http` layer (`TimeoutLayer`, `RequestBodyLimitLayer`, `TraceLayer`, `CorsLayer`) applies directly; see `rust/async/building-an-async-http-service.md` for a full lab service.
- **`actix-web`**: spawns one independent single-threaded runtime per CPU core, passing shared state via `web::Data<T>` (`Arc<T>`) and per-worker state via `HttpServer::new` closures ✅[^actix-web]. Ships built-in WebSocket, cookie and session support, using its own `Transform`/`Service` middleware trait instead of `tower` ✅[^actix-web].
- **`rocket`**: emphasizes ergonomics via attribute macros (`#[get("/users/<id>")]`), typed `FromRequest` request guards and lifecycle `Fairing` hooks, plus built-in `figment` configuration ✅[^rocket].
- **`warp`**: composes routes as typed `Filter` chains (`warp::path("items").and(warp::get()).and_then(…)`) over `hyper` ✅[^warp]. Concise for small services, though deeply nested `Filter` tuples can produce long type signatures and slower compile times.

### 2. Outbound HTTP with `reqwest`
- **Reuse one `Client`:** `reqwest::Client` wraps its connection pool and TLS state in an `Arc` (8 bytes on x86-64 in the lab) ✅[^reqwest] ✅[^lab]. Construct one `Client` at startup with `Client::builder()`, configure `connect_timeout` and total `timeout`, and clone it cheaply into handlers or app state ✅[^reqwest] ✅[^lab].
- **Explicit status checks:** `client.get(url).send().await?` returns `Err` only on transport/redirect/timeout failures; HTTP 4xx and 5xx responses return `Ok(Response)` until `.error_for_status()` converts them into a `reqwest::Error` with `is_status() == true` ✅[^reqwest] ✅[^lab].
- **TLS backends:** in `reqwest 0.13.5`, `default-tls` maps to pure-Rust `rustls` (checked in `reqwest-0.13.5/Cargo.toml`) ✅[^lab] ✅[^reqwest]; `native-tls` remains opt-in when OS/OpenSSL certificate stores or specific enterprise ciphers are required.
- **`blocking` feature trap:** `reqwest::blocking::Client` embeds its own Tokio runtime; calling it from inside an async Tokio thread panics when dropped, so async services should always use the async `reqwest::Client` ✅[^reqwest].

### 3. gRPC with `tonic` and `prost`
- **`prost`** compiles `.proto` message definitions into Rust structs implementing `prost::Message` (pure-Rust protobuf encoding/decoding, zero reflection) ✅[^prost].
- **`tonic-build`** runs inside `build.rs` (writing generated Rust modules into `OUT_DIR`, included via `tonic::include_proto!("pkg")`), generating both async client stubs and async server traits for unary and streaming RPCs ✅[^tonic] ✅[^tonic-build].
- **`tonic`** runs HTTP/2 over `hyper` and `tower::Service`, so services can reuse `tower` layers (tracing, timeouts, rate limits) across `axum` and `tonic`, and even multiplex HTTP/REST and gRPC routes on one server ✅[^tonic]. Errors map to typed `tonic::Status` codes (`InvalidArgument`, `NotFound`, `DeadlineExceeded`) ✅[^tonic].

## Worked example
Building a shared `reqwest::Client` and checking HTTP status codes in `src/bin/reqwest_client.rs` (Rust 1.100.0, `reqwest 0.13.5`, `http 1.6.0`, offline) ✅[^lab]:

| Check | Call | Observed output ✅[^lab] |
|---|---|---|
| Handle size | `size_of::<reqwest::Client>()` | `8` bytes (single `Arc` pointer; cheap to clone) |
| Client builder | `Client::builder().connect_timeout(3s).timeout(15s).build()` | `Ok(Client)` with bounded connect and total request waits |
| HTTP 200 | `ok_resp.error_for_status().is_ok()` | `true` |
| HTTP 404 | `not_found.error_for_status().unwrap_err()` | `is_status=true status=Some(404)` |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Calling `reqwest::get(url)` in a hot loop | Creates and drops a new `Client` and connection pool on every call | Convenience `reqwest::get` constructs a fresh `Client` without reusing keep-alive sockets or TLS sessions ✅[^reqwest] |
| Ignoring `Response::status()` after `.send().await?` | HTTP 500 or 404 body is parsed as if it were a 200 payload | `send()` succeeds whenever an HTTP response arrives; call `error_for_status()` first ✅[^reqwest] ✅[^lab] |
| Using `reqwest::blocking` inside a `#[tokio::main]` async function | Runtime panic when the blocking client or runtime drops | `reqwest::blocking` creates an internal Tokio runtime that cannot be dropped inside another runtime ✅[^reqwest] |
| Forgetting `protoc` in CI when using `tonic-build` | `build.rs` fails unless `protoc` is installed or vendored (`protoc-bin-vendored`) | `tonic-build` invokes `prost-build`, which shells out to `protoc` to parse `.proto` descriptors ✅[^tonic-build] |
| Sharing non-`Send` state in `axum` vs `actix-web` | `axum` handlers require `Send` futures (multi-threaded Tokio); `actix-web` worker state may be `!Send` | `actix-web` pins each worker to a single-threaded runtime per core ✅[^axum] ✅[^actix-web] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `axum` | Direct `tower` / `tower-http` / `tonic` middleware sharing; macro-free Rust types ✅[^axum] | Fewer built-in batteries (sessions/cookies come from Tower/community crates) |
| `actix-web` | High thread-per-core throughput; rich first-party feature set ✅[^actix-web] | Custom `Transform` middleware ecosystem separate from `tower` |
| `rocket` | Concise attribute macros, request guards, integrated `figment` config ✅[^rocket] | More macro magic; smaller middleware ecosystem than `tower` |
| `warp` | Clean composable `Filter` pipelines for small endpoints ✅[^warp] | Complex nested generic types and compiler error messages on large routers |
| `tonic` + `prost` | Strongly typed HTTP/2 RPC, streaming, shared `tower` middleware ✅[^tonic] ✅[^prost] | Build-time `.proto` / `protoc` codegen step in `build.rs` ✅[^tonic-build] |

## Takeaways
- Pick `axum` by default when you want seamless `tokio`, `tower-http` and `tonic` middleware sharing; consider `actix-web` for thread-per-core workloads or `rocket` for macro-driven ergonomics ✅[^axum] ✅[^actix-web] ✅[^rocket].
- Create one `reqwest::Client` with explicit `connect_timeout` and `timeout`, clone its 8-byte handle everywhere, and always call `error_for_status()` before treating a response as success ✅[^lab] ✅[^reqwest]. [rule-candidate]
- Never use `reqwest::blocking` inside an async Tokio runtime ✅[^reqwest]. [rule-candidate]
- Use `tonic` + `prost` (`tonic-build`) for typed HTTP/2 gRPC services and keep generated code in `OUT_DIR` ✅[^tonic] ✅[^tonic-build].

## Verification status
- Verified: 52 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/reqwest_client.rs` and `out/reqwest_client.txt` (plus manifest check of `reqwest 0.13.5`), run offline on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `reqwest 0.13.5` and `http 1.6.0`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- [axum](https://docs.rs/axum/) — docs.rs, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways. [^axum]
- [actix-web](https://docs.rs/actix-web/) — docs.rs, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways. [^actix-web]
- [rocket](https://docs.rs/rocket/) — docs.rs, living. Rank 1. Backs: Summary, How it works §1, Trade-offs, Takeaways. [^rocket]
- [warp](https://docs.rs/warp/) — docs.rs, living. Rank 1. Backs: Summary, How it works §1, Trade-offs. [^warp]
- [reqwest](https://docs.rs/reqwest/) — docs.rs, living. Rank 1. Backs: Summary, How it works §2, Edge cases, Takeaways (`Client` pooling, `error_for_status`, TLS, `blocking` runtime caveat). [^reqwest]
- [tonic](https://docs.rs/tonic/) — docs.rs, living. Rank 1. Backs: Summary, How it works §3, Trade-offs, Takeaways. [^tonic]
- [tonic-build](https://docs.rs/tonic-build/) — docs.rs, living. Rank 1. Backs: How it works §3, Edge cases, Trade-offs, Takeaways. [^tonic-build]
- [prost](https://docs.rs/prost/) — docs.rs, living. Rank 1. Backs: Summary, How it works §3, Trade-offs. [^prost]

## Related
- `rust/async/building-an-async-http-service.md` — lab-verified `axum` + `tower-http` + `sqlx` service.
- [crate-landscape-reference.md](crate-landscape-reference.md) — broader Rust crate selection matrix.
- `rust/project-structure/conditional-compilation-and-build-scripts.md` — `build.rs` and `OUT_DIR` mechanics used by `tonic-build`.
- `grpc/` — gRPC protocol and keepalive behavior across languages.
