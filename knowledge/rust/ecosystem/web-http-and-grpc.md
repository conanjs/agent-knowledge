---
schema: knowledge-doc/v1
type: concept
topic: rust/ecosystem
status: verified
applies-to: ["Rust 1.100.0 (edition 2024)", "Lab versions (built and run, Windows 11 x64, offline, 2026-12-12): reqwest 0.13.5, http 1.6.0", "Docs only, latest on docs.rs on 2026-12-12: axum 0.8.9, actix-web 4.22.0, rocket 0.5.4, warp 0.4.4, tonic 0.14.10, tonic-build 0.14.10, tonic-prost-build 0.14.10, prost 0.14.6, prost-build 0.14.6"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [rust, ecosystem, web, http, grpc, axum, actix-web, rocket, warp, tower, hyper, reqwest, tonic, prost, tonic-prost-build]
ranked-sources: true
---

# Rust web frameworks, HTTP clients and gRPC

## Summary
**TL;DR:** Rust's networked-service ecosystem splits across four HTTP server frameworks, one dominant HTTP client (`reqwest`) and one dominant gRPC stack (`tonic` + `prost`). On the server side, `axum` is designed for `tokio` and `hyper`, uses `tower` middleware and has macro-free routing and extractors ✅[^axum]; `actix-web` runs one worker per CPU with its own application instance and ships WebSocket and cookie support ✅[^actix-web] ✅[^actix-server]; `rocket` uses attribute-macro routing and request guards ✅[^rocket]; and `warp` composes endpoints from `Filter` combinators ✅[^warp]. For outbound HTTP, `reqwest::Client` is an 8-byte `Arc`-backed handle (`size_of::<reqwest::Client>() == 8`) that owns the connection pool and treats 4xx/5xx responses as `Ok(Response)` until you call `error_for_status()` ✅[^lab] ✅[^reqwest]. For service-to-service RPC, `tonic` layers HTTP/2 gRPC over `tokio`, `hyper` and `tower`, while `prost` messages and `tonic` service stubs are generated from `.proto` contracts inside `build.rs` by `tonic-prost-build` (since tonic 0.14, `tonic-build` points prost users to that crate) ✅[^tonic] ✅[^prost] ✅[^tonic-build].
**Versions:** only `reqwest 0.13.5` and `http 1.6.0` were built and run (offline lab of 2026-12-12); `axum`, `actix-web`, `rocket`, `warp`, `tonic`, `tonic-build`, `tonic-prost-build` and `prost` are described from their docs on docs.rs on 2026-12-12 (versions in `applies-to`).
**Use this when:** you choose an HTTP framework for a Rust backend, configure `reqwest` safely in production, or add gRPC with `tonic` and `prost`.
**Not this doc:** end-to-end `axum` + `tower-http` + `sqlx` service with timeouts, body limits and graceful shutdown → `rust/async/building-an-async-http-service.md`; `build.rs` and `OUT_DIR` mechanics → `rust/project-structure/conditional-compilation-and-build-scripts.md`; gRPC protocol internals across languages → `grpc/`.

## Problem
Backend teams hit four common traps in Rust's web ecosystem: creating a fresh `reqwest::Client` per request (destroying TLS session and HTTP keep-alive reuse), forgetting `error_for_status()` so HTTP 404/500 responses silently proceed as `Ok`, choosing a web framework without noticing whether its middleware aligns with `tower` (which `axum` and `tonic` share), or calling `reqwest`'s `blocking` client from inside a Tokio async runtime, which panics when it tries to block.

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
- **`axum`** (Tokio project): macro-free routing and typed extractors (`State`, `Path`, `Query`, `Json`), designed to work with `tokio` and `hyper` and using `tower` middleware ✅[^axum]. Handler futures must be `Send` ✅[^axum-handler]. Any `tower` or `tower-http` layer (`TimeoutLayer`, `RequestBodyLimitLayer`, `TraceLayer`, `CorsLayer`) applies directly; see `rust/async/building-an-async-http-service.md` for a full lab service.
- **`actix-web`**: `HttpServer` starts one worker per CPU by default (`std::thread::available_parallelism()` on docs.rs; "physical CPUs" in the actix.rs guide), and each worker gets its own application instance from the `HttpServer::new` factory, so per-worker application state need not be `Send` or `Sync`; state shared across workers goes in `web::Data<T>`, which wraps an `Arc` ✅[^actix-web] ✅[^actix-server]. The core crate ships WebSocket and cookie support (sessions come from the separate `actix-session` crate) and uses its own `Transform`/`Service` middleware traits instead of `tower` ✅[^actix-web].
- **`rocket`**: emphasizes ergonomics via attribute macros (`#[get("/users/<id>")]`), typed `FromRequest` request guards and lifecycle `Fairing` hooks, plus built-in `figment` configuration ✅[^rocket].
- **`warp`**: composes routes as typed `Filter` chains (`warp::path("items").and(warp::get()).and_then(…)`) and builds on `hyper` ✅[^warp]. Concise for small services, though deeply nested `Filter` tuples can produce long type signatures and slower compile times.

### 2. Outbound HTTP with `reqwest`
- **Reuse one `Client`:** `reqwest::Client` holds a connection pool and already uses an `Arc` internally, and its docs advise creating one and reusing it ✅[^reqwest]; the handle measured 8 bytes on x86-64 in the lab ✅[^lab]. Construct one `Client` at startup with `Client::builder()`, configure `connect_timeout` and total `timeout`, and clone it cheaply into handlers or app state ✅[^reqwest] ✅[^lab].
- **Explicit status checks:** `send()` is documented to fail on errors while sending the request or on redirect loops/limits, not on HTTP status codes; a 4xx or 5xx response stays `Ok(Response)` until `.error_for_status()` turns it into a `reqwest::Error` with `is_status() == true` ✅[^reqwest] ✅[^lab].
- **TLS backends:** docs.rs lists `default-tls` as enabled by default and `rustls` and `native-tls` as separate features ✅[^reqwest]; in `reqwest 0.13.5`, `default-tls` maps to `rustls` (checked in the lab's `reqwest-0.13.5/Cargo.toml`) ✅[^lab]. `native-tls` remains opt-in when OS/OpenSSL certificate stores or specific enterprise ciphers are required.
- **`blocking` feature trap:** the docs say `reqwest::blocking` must not be executed within an async runtime, or it panics when attempting to block, so async services should always use the async `reqwest::Client` ✅[^reqwest-blocking].

### 3. gRPC with `tonic` and `prost`
- **`prost`** turns `.proto` message definitions into Rust structs that derive `prost::Message`; the generation runs at build time through `prost-build` in a build script ✅[^prost].
- **`tonic-prost-build`** (`compile_protos`, `configure`) runs inside `build.rs`, writing generated Rust modules into `OUT_DIR` that are included with `tonic::include_proto!("pkg")`; since tonic 0.14, `tonic-build` only provides the generic service-stub generator and says to use `tonic-prost-build` for protobuf via prost ✅[^tonic] ✅[^tonic-build]. The generated code holds the `tonic` service stubs for the `.proto` services ✅[^tonic-build].
- **`tonic`** runs HTTP/2 over `tokio`, `hyper` and `tower`, so services can reuse `tower` layers (tracing, timeouts, rate limits) across `axum` and `tonic`; its `router` feature provides an axum-based service router ✅[^tonic]. Errors map to typed `tonic::Status` codes (`InvalidArgument`, `NotFound`, `DeadlineExceeded`) ✅[^tonic].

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
| Using `reqwest::blocking` inside a `#[tokio::main]` async function | Runtime panic when the call tries to block | The docs state that `reqwest::blocking` must not be executed within an async runtime ✅[^reqwest-blocking] |
| Forgetting `protoc` in CI when using `tonic-prost-build` | `build.rs` fails unless `protoc` is on `PATH` or `PROTOC` points to it (for example a vendored binary) | Protobuf generation goes through `prost-build`, which no longer bundles `protoc` and looks it up on `PATH` or in `PROTOC` ✅[^prost-build] |
| Sharing non-`Send` state in `axum` vs `actix-web` | `axum` handler futures must be `Send` ✅[^axum-handler]; `actix-web` application state need not be `Send` or `Sync` ✅[^actix-server] | `actix-web` builds a separate application instance per worker thread, so that state is never shared between threads ✅[^actix-server] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `axum` | Direct `tower` / `tower-http` / `tonic` middleware sharing; macro-free Rust types ✅[^axum] | Fewer built-in batteries (sessions/cookies come from Tower/community crates) |
| `actix-web` | One application instance per worker thread; first-party WebSocket and cookie support ✅[^actix-web] ✅[^actix-server] | Custom `Transform` middleware ecosystem separate from `tower` |
| `rocket` | Concise attribute macros, request guards, integrated `figment` config ✅[^rocket] | More macro magic; smaller middleware ecosystem than `tower` |
| `warp` | Clean composable `Filter` pipelines for small endpoints ✅[^warp] | Complex nested generic types and compiler error messages on large routers |
| `tonic` + `prost` | Strongly typed HTTP/2 RPC, streaming, shared `tower` middleware ✅[^tonic] ✅[^prost] | Build-time `.proto` / `protoc` codegen step in `build.rs` ✅[^prost-build] |

## Takeaways
- Pick `axum` by default when you want seamless `tokio`, `tower-http` and `tonic` middleware sharing; consider `actix-web` for per-worker, non-`Send` application state or `rocket` for macro-driven ergonomics ✅[^axum] ✅[^actix-server] ✅[^rocket].
- Create one `reqwest::Client` with explicit `connect_timeout` and `timeout`, clone its 8-byte handle everywhere, and always call `error_for_status()` before treating a response as success ✅[^lab] ✅[^reqwest]. [rule-candidate]
- Never use `reqwest::blocking` inside an async Tokio runtime ✅[^reqwest-blocking]. [rule-candidate]
- Use `tonic` + `prost` (generated by `tonic-prost-build` since tonic 0.14) for typed HTTP/2 gRPC services and keep generated code in `OUT_DIR` ✅[^tonic] ✅[^tonic-build].

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- Lab: `src/bin/reqwest_client.rs` and `out/reqwest_client.txt` (plus manifest check of `reqwest 0.13.5`), run offline on 2026-12-12 natively on Windows 11 x64 with Rust 1.100.0, `reqwest 0.13.5` and `http 1.6.0`. Programs and outputs: [`research/rust/rust-ecosystem-2026-12-12/`](../../../research/rust/rust-ecosystem-2026-12-12/README.md). [^lab]
- [axum](https://docs.rs/axum/) — docs.rs (0.8.9 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §1, Trade-offs, Takeaways. [^axum]
- [Module `axum::handler`](https://docs.rs/axum/latest/axum/handler/index.html) — docs.rs (0.8.9), living. Rank 1. Backs: How it works §1, Edge cases (handler futures must be `Send`). [^axum-handler]
- [actix-web](https://docs.rs/actix-web/) — docs.rs (4.22.0 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §1, Trade-offs (`HttpServer` workers, `web::Data`, features, `Transform`). [^actix-web]
- [Server](https://actix.rs/docs/server) — Actix Web guide, actix project, living. Rank 1. Backs: Summary, How it works §1, Edge cases, Trade-offs, Takeaways (one application instance per worker; state need not be `Send`/`Sync`). [^actix-server]
- [rocket](https://docs.rs/rocket/) — docs.rs (0.5.4 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §1, Trade-offs, Takeaways. [^rocket]
- [warp](https://docs.rs/warp/) — docs.rs (0.4.4 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §1, Trade-offs. [^warp]
- [reqwest](https://docs.rs/reqwest/) — docs.rs (0.13.5 on 2026-12-12, the lab version), living. Rank 1. Backs: Summary, How it works §2, Edge cases, Takeaways (`Client` reuse, `reqwest::get`, `send` errors, `error_for_status`, TLS features). [^reqwest]
- [Module `reqwest::blocking`](https://docs.rs/reqwest/latest/reqwest/blocking/index.html) — docs.rs (0.13.5), living. Rank 1. Backs: Problem, How it works §2, Edge cases, Takeaways (must not run inside an async runtime). [^reqwest-blocking]
- [tonic](https://docs.rs/tonic/) — docs.rs (0.14.10 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §3, Trade-offs, Takeaways. [^tonic]
- [tonic-build](https://docs.rs/tonic-build/) and [tonic-prost-build](https://docs.rs/tonic-prost-build/) — docs.rs (both 0.14.10 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §3, Takeaways (service-stub generation; prost users go to `tonic-prost-build`). [^tonic-build]
- [prost](https://docs.rs/prost/) — docs.rs (0.14.6 on 2026-12-12), living. Rank 1. Backs: Summary, How it works §3, Trade-offs. [^prost]
- [prost-build](https://docs.rs/prost-build/) — docs.rs (0.14.6 on 2026-12-12), living. Rank 1. Backs: Edge cases, Trade-offs (`protoc` on `PATH` or `PROTOC`; no bundled `protoc`). [^prost-build]

## Related
- `rust/async/building-an-async-http-service.md` — lab-verified `axum` + `tower-http` + `sqlx` service.
- [crate-landscape-reference.md](crate-landscape-reference.md) — broader Rust crate selection matrix.
- `rust/project-structure/conditional-compilation-and-build-scripts.md` — `build.rs` and `OUT_DIR` mechanics used by `tonic-build`.
- `grpc/` — gRPC protocol and keepalive behavior across languages.
