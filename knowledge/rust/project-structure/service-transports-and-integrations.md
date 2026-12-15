---
schema: knowledge-doc/v1
type: concept
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1, edition 2024; Windows 11 x64 native lab of 2026-12-15, one run per scenario", "axum 0.8.9 (features http1, json, query, tokio, ws), tokio 1.54.2, tokio-util 0.7.20, serde 1.0.230, serde_json 1.0.157, sqlx 0.9.1 on PostgreSQL 17.12, reqwest 0.13.5"]
derived-from: [rust/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [rust, project-structure, adapter, inbound-adapter, outbound-adapter, dto, request-dto, response-dto, deny-unknown-fields, tryfrom, axum, body-limit, websocket, broadcast-channel, graceful-shutdown, external-api, reqwest, timeout, retry, idempotency-key, worker-binary, scheduled-job]
ranked-sources: true
---

# Transports and integrations of one Rust service: where each edge goes

## Summary
**TL;DR:** Every way into or out of a service is an *adapter* (code that translates between an outside format and the business code's own types), and it lives outside the crates of the *business areas* (the parts of the business with their own rules and tables, here orders, inventory and payments; also called *domains*). An inbound adapter decodes the outside format into a DTO (data transfer object: a struct that only mirrors a wire format), turns the DTO into the business area's input type, calls one public function, and encodes the result into another DTO. An outbound adapter implements a trait the business area declares. In a lab service on axum 0.8.9 this gave a request DTO and a response DTO per endpoint, with 11 kinds of bad or conflicting request each answered by the layer that knows the rule ✅[^s2]; a WebSocket on which all 100 orders were answered while one slowed socket missed 79 of the 100 messages ✅[^s3]; a payment client whose retry, against a mock provider that honours the key, charged once with an idempotency key and twice without ✅[^s5]; and a second program for jobs and messages that links neither the web framework nor the orders crate ✅[^s8].
**Use this when:** you add an HTTP (Hypertext Transfer Protocol) endpoint with a JSON (JavaScript Object Notation) body; a struct needs `#[derive(Deserialize)]` and you wonder where it goes; the service must push to browsers; it must call another company's API (application programming interface); a job or a second program is needed.
**Not this doc:** events, brokers and the outbox → [service-messaging-and-outbox.md](service-messaging-and-outbox.md); environment variables → [service-configuration.md](service-configuration.md); why the crates are cut this way → [service-structure-deep-dive.md](service-structure-deep-dive.md) and [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md); axum itself (routing, state, middleware, timeouts) → `rust/async/building-an-async-http-service.md` and `rust/ecosystem/web-http-and-grpc.md`.

## Problem
Edges are where a service's structure wears out first. A handler grows business rules because the request is right there. A domain struct gets `#[derive(Serialize)]` and becomes the public JSON by accident. An order takes two seconds because one browser tab on a train is slow to read its socket. A timeout is retried and a customer pays twice. The field names of a provider's JSON appear in four crates, so changing provider means changing all four. A nightly job copies a rule out of a handler, and the two copies drift.

## Mental model
**Analogy:** a business area is an office that works only with its own forms. At every door stands an interpreter. At an entrance (inbound) the interpreter takes whatever the visitor brought, fills in the office's own form, hands it in, and translates the answer back. At an exit (outbound) the office says what it needs in its own words ("charge this order"), and an interpreter who knows the other company's paperwork does it. The office never sees foreign paperwork, and a new door needs a new interpreter, not a new office.

**Artifact:** the edge files of the lab service, the workspace `shop/` in [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md) ✅[^lab]:
```text
crates/api/src/                program 1
├── main.rs        read the environment once, call api::serve
├── lib.rs         composition root: pool, adapters, use case, router; serve; shut down in order
├── config.rs      the settings of the HTTP and WebSocket edges, and the program's root configuration
├── http.rs        request DTOs, response DTOs, error -> status code, handlers, router
├── ws.rs          the WebSocket endpoint and the DTO of its messages
└── adapters.rs    InventoryStock, OutboxRecorder, Hub: the three ports of `orders`, implemented
crates/acmepay/src/            outbound adapter in its own crate
├── lib.rs         Client: implements payments::PaymentProvider
└── dto.rs         private: the provider's JSON
crates/worker/src/             program 2
├── main.rs        modes: relay-once, consume-once, run (three loops)
└── lib.rs         relay_once, consume_once, low_stock_job
```
The business areas are `crates/orders/`, `crates/inventory/` and `crates/payments/`. None of them lists serde, axum, reqwest or a broker client in its manifest ✅[^s1].

## How it works
**5 actors:**
- **The outside party** — its job: speak its own format (a browser sending JSON, a payment provider answering JSON, a clock), via the network or a timer.
- **The DTO** — its job: mirror that format exactly and nothing else, via serde derives in the edge crate.
- **The adapter** — its job: translate between the DTO and the business area's types, via a function in an edge crate.
- **The business area** — its job: the rules, via public functions and the traits (*ports*) it declares for what it needs from outside.
- **The composition root** — its job: build every part once and connect them, via `api::serve` and the `main` of `worker`.

### 1. One shape for every inbound adapter
| Step | HTTP handler | Message consumer | Scheduled job |
|---|---|---|---|
| 1. Decode the outside format | axum's `Json<CreateOrderRequest>` | `OrderPlacedV1::from_json` | Nothing: the clock carries no data |
| 2. Turn it into the area's input | `NewOrder::try_from(dto)` | Fields of the event passed as arguments | The job's settings |
| 3. Call one public function | `PlaceOrder::place` | `payments::apply_order_placed` | `inventory::count_low_stock` |
| 4. Report the result | Response DTO and status code | Acknowledge the message | A log line |

All three are in the lab ✅[^lab]. Because step 3 is the same kind of call each time, a rule written in the business area holds whichever door the request used.

Outbound adapters start from a trait. `orders` declares `Stock`, `EventRecorder` and `Announcer`, and `api/src/adapters.rs` implements all three; `payments` declares `PaymentProvider`, and the crate `acmepay` implements it ✅[^lab]. The business area owns the trait because it is the one that knows what it needs; what each trait is for is tabulated in [service-structure-deep-dive.md](service-structure-deep-dive.md) section 2.

### 2. HTTP: a DTO for the request and a DTO for the response
```rust
// crates/api/src/http.rs (lab, axum 0.8.9; line breaks and comments condensed)
#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct CreateOrderRequest { pub order_id: i64, pub customer: String, pub sku: String, pub quantity: u32 }

impl TryFrom<CreateOrderRequest> for NewOrder {              // request DTO -> the area's input
    type Error = Invalid;
    fn try_from(dto: CreateOrderRequest) -> Result<Self, Invalid> {
        NewOrder::new(dto.order_id, &dto.customer, &dto.sku, dto.quantity)   // the checks are in `orders`
    }
}

#[derive(Debug, PartialEq, Eq, Serialize)]
pub struct OrderResponse { pub id: i64, pub sku: String, pub qty: u32, pub total_cents: i64 }

async fn create_order(State(state): State<AppState>, Json(dto): Json<CreateOrderRequest>)
    -> Result<(StatusCode, Json<OrderResponse>), ApiError> {
    let input = NewOrder::try_from(dto)?;                     // 422 if a value makes no sense
    let order = state.place_order.place(input).await?;       // 409, 422 or 500 from the use case
    Ok((StatusCode::CREATED, Json(OrderResponse::from(order))))
}
```
- **Two types for one request.** `CreateOrderRequest` says "the JSON had these fields with these types". `orders::NewOrder` has private fields and one constructor, so it says "and the values make sense"; nothing can call `place` without passing that constructor ✅[^lab]. The request DTO stays in the edge crate because the business crate cannot name serde at all: a serde derive there fails with E0433 ✅[^s1].
- **The response has its own type** so that the JSON is a contract. The domain field is `quantity`, the JSON field is `qty`, and a unit test pins the exact JSON, so renaming the domain field cannot change what clients receive ✅[^lab] ✅[^s2].
- **Unknown fields.** By default serde ignores unknown fields in self-describing formats such as JSON; `#[serde(deny_unknown_fields)]` makes them an error ✅[^serde-attrs]. With the attribute, a body with an extra `coupon` field got 422; without it the order was created and the field silently dropped ✅[^s2]. Strict suits a request a client fills in on purpose (a typo in an optional field's name should not pass unnoticed); lenient suits messages whose sender may add fields first.
- **Extractor order and size.** `Json` consumes the body, so it must be the last extractor of a handler ✅[^axum-json]. axum refuses bodies over 2 MB by default for `Json` and the other extractors built on `Bytes`, and `DefaultBodyLimit::max` changes that limit ✅[^axum-limit]; with the lab's limit at 1024 bytes a 2053-byte body got 413 ✅[^s2].

Which layer answered, for every case run ✅[^s2]:

| Request | Status | Answered by | Body |
|---|---|---|---|
| Valid | 201 | Handler | `{"id":1,"sku":"A-1","qty":2,"total_cents":2500}` |
| No `Content-Type: application/json` | 415 | axum | Plain text |
| Broken JSON | 400 | axum | Plain text |
| Field of the wrong type, missing field, unknown field (strict DTO) | 422 | axum, through serde | Plain text naming the field |
| Body over the limit | 413 | axum | Plain text |
| `quantity` 0 | 422 | `NewOrder::new`, through `TryFrom` | `{"error":"validation","message":"must be at least 1","field":"quantity"}` |
| `quantity` over the configured limit, unknown item | 422 | The use case | The same JSON shape |
| Not enough stock, order id already used | 409 | The use case and the database | `{"error":"insufficient_stock",…}`, `{"error":"duplicate_order",…}` |

The four cases axum answers correspond to the four rejections the `Json` extractor documents ✅[^axum-json]. That page names the cases, not their status codes: the codes in the table are what axum 0.8.9 returned in this one run ✅[^s2]. One enum in the edge crate (`ApiError`) maps each domain error to a status code, and an unexpected error is logged in full while the client gets a fixed `{"error":"internal","message":"internal error"}` ✅[^lab] ✅[^s6].

### 3. WebSocket: push without making the use case wait
A WebSocket is a connection the server keeps open so it can send messages without being asked. `orders` declares the port; `api` implements it:
```rust
// crates/orders/src/lib.rs: not async, returns nothing
pub trait Announcer { fn announce(&self, event: &OrderPlaced); }

// crates/api/src/adapters.rs: a bounded broadcast channel
impl orders::Announcer for Hub {
    fn announce(&self, event: &OrderPlaced) {
        let text = crate::ws::order_placed_message(event);
        let _ = self.tx.send(text.into()); // Err only means "no socket is open"
    }
}
```
- `place` calls `announce` **after** `tx.commit()`, so a listener never hears of an order that was rolled back ✅[^lab].
- The channel decides who pays for a slow reader. On a bounded `mpsc` queue, a send waits once the buffer is full ✅[^mpsc]. With capacity 8 and no reader, the 9th send was still waiting after 300 ms ✅[^s3]. On a `broadcast` channel, a receiver that falls behind loses the oldest values and its next receive returns `RecvError::Lagged` ✅[^broadcast]. In the lab, 100 sends into capacity 16 all returned, and the receiver then got `Lagged(84)` and the last 16 values ✅[^s3].
- In the running service (buffer 16, 100 orders, one socket whose server-side task sleeps 30 ms after each message, standing in for a slow client) all 100 requests were answered 201, in one run 726 ms in total and the slowest 109 ms; the fast socket received 100 messages, the slow one 21 plus 17 notices reporting 79 missed ✅[^s3]. The socket task turns `Lagged(n)` into a message `{"type":"lagged","missed":n}`, so the client knows it must reload ✅[^lab].
- The endpoint is `WebSocketUpgrade::on_upgrade` from axum's `ws` module, which exists only with the crate feature `ws` ✅[^axum-ws]. The text a socket client reads has its own DTO (`type`, `order_id`, `sku`, `qty`): it is one more wire contract ✅[^lab].
- **Stopping.** Each socket task also waits on a cancellation token and, when it fires, sends a close frame with code 1001 and ends; the composition root tracks the tasks with a `TaskTracker`, whose `wait` returns once it is closed and empty ✅[^tracker], and waits at most 5 seconds ✅[^lab]. The client then saw "close frame, code 1001", the code the protocol defines for an endpoint that is going away ✅[^rfc6455], and the process exited with code 0 ✅[^s3]. With that branch switched off, `axum::serve` returned while 1 socket task was still open, and the client saw "Connection reset without closing handshake" ✅[^s3]. This is one run on axum 0.8.9, not a documented guarantee. A likely reason: axum runs the callback given to `on_upgrade` in a task it spawns separately ✅[^axum-ws-src], while graceful shutdown waits for the server's own connection tasks (`rust/async/building-an-async-http-service.md`, step 7). The lab did not trace axum, so this explanation is an inference.

### 4. Another company's API: the port in the business area, the client in its own crate
```rust
// crates/payments/src/lib.rs: the port, in the domain's words (derives and comments left out)
pub struct ChargeRequest { pub order_id: i64, pub amount_cents: i64, pub idempotency_key: String }
pub enum ProviderError { Declined(String), Unavailable(String), Protocol(String) }
pub trait PaymentProvider {
    fn charge(&self, request: &ChargeRequest) -> impl Future<Output = Result<Receipt, ProviderError>> + Send;
}
```
`acmepay::Client` implements it with reqwest. The provider's JSON (`amount_minor`, `reference`, an error object with a `code`) is a set of structs in the private module `acmepay::dto` ✅[^lab].

| Rule | Why | Lab |
|---|---|---|
| The provider's types are private to the adapter crate | Changing provider then changes one crate | Naming them from `orders` is E0433; from `api`, which depends on `acmepay`, "module `dto` is private" (E0603) ✅[^s1] |
| The adapter maps every outcome to the port's error type | No HTTP status and no provider error code reaches the business code | 402 with the provider's error JSON reached the caller as `Declined { reason: "insufficient funds (card_declined)" }`; a timeout and a refused connection both as `ProviderUnavailable { attempts, last }` ✅[^s5] |
| Every call has a deadline | reqwest's total request timeout covers connecting until the body has finished, and by default there is none ✅[^reqwest] | Timeout 300 ms against a provider needing 1500 ms: two attempts failed in 616 ms ✅[^s5] |
| The business area decides what is retried | Only it knows that a declined charge will be declined again and that an unanswered one is unknown | `payments::charge_order` retries `Unavailable` only; the decline made 1 call ✅[^s5] |
| A retried `POST` carries an idempotency key | `POST` is not idempotent; the Idempotency-Key header field exists to make such requests fault-tolerant. It is specified in an Internet-Draft of the IETF (Internet Engineering Task Force), a work in progress that is not yet a standard ✅[^idem-draft] | Against a mock provider written to honour the header: first answer late, same key on the retry, 2 calls, 1 charge. Without the header: 2 calls, 2 charges ✅[^s5] |
| The key is derived from the business fact | Every attempt, and a later repeat, then carries the same key | `order-{id}-charge` ✅[^lab] |

At the HTTP edge, `Declined` became 402 and an unknown order 404 ✅[^s5]. The handler releases its database connection before calling the provider, so a slow provider does not hold a connection of the pool ✅[^lab].

### 5. Jobs and a second program
A scheduled job, the outbox relay and the message consumer are started by something other than an HTTP request, so they live in a second program, `worker`, in the same workspace. Each program is its own package with its own dependency list ✅[^s8]:

| | `api` | `worker` |
|---|---|---|
| Starts work on | An HTTP request | A timer tick, a message |
| Workspace crates it depends on | `orders`, `inventory`, `payments`, `acmepay`, `outbox`, `queries`, `eventwire`, `db`, `envcfg` | `payments`, `inventory`, `outbox`, `redisbus`, `eventwire`, `db`, `envcfg` |
| Not in its dependency graph | redis | axum, `orders` |

In one run, `worker run` drove three loops in one process (relay, consumer, a job on a timer): the job ran 5 times, 2 events were relayed and applied, and all three loops ended when a stop was requested ✅[^s8]. The loops reuse the stopping pattern of section 3 (one cancellation token, one task tracker) ✅[^lab].

### 6. Other use cases, placed by the same rule
| Use case | Where it goes | Who declares the trait | Evidence or further reading |
|---|---|---|---|
| Scheduled job | A loop in `worker` that calls a public function of a business area | None | Section 5 |
| Message consumer, publisher, outbox | `worker`, a broker crate, the `outbox` crate | The publishing area, for the publisher | [service-messaging-and-outbox.md](service-messaging-and-outbox.md) |
| Read across business areas | A `queries` crate with read-only SQL (Structured Query Language) | None | [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) section 9 |
| gRPC (remote procedure calls over HTTP/2) inbound | A module beside `http.rs`, with the generated message types as its DTOs | None | Not run here; tonic in `rust/ecosystem/web-http-and-grpc.md` |
| Cache | An outbound adapter | The area that reads through it | Not run here |
| Health check, graceful shutdown, request timeouts | The composition root and the router | None | `rust/async/building-an-async-http-service.md`; rule RB-A3 in `rust/best-practices/async-tasks-and-coordination.md` |
| Administrator's command line | A third program crate that calls the same public functions | None | Not run here; argument parsing in `rust/ecosystem/cli-tui-and-configuration.md` |
| Logs, traces, metrics | Set up in each program's `main` | None | `rust/ecosystem/tracing-and-observability.md` |

## Worked example
Charging order 1 through `POST /orders/1/charge`, one run against a mock provider on `127.0.0.1` ✅[^s5]:

| # | Who | Does | Value |
|---|---|---|---|
| 1 | Client → `api` | HTTP request | `POST /orders/1/charge` |
| 2 | Handler | Loads the order, releases the connection | total 2500 cents |
| 3 | `payments::charge_order` | Builds the domain request | `ChargeRequest { order_id: 1, amount_cents: 2500, idempotency_key: "order-1-charge" }` |
| 4 | `acmepay::Client` | Translates to the provider's JSON and sends it with a bearer token and the `Idempotency-Key` header | The provider's names: `amount_minor` 2500, `currency`, `reference` |
| 5 | Provider | Answers | An object with `id` `ch_1` and a status |
| 6 | `acmepay::Client` | Translates back | `Receipt { provider_ref: "ch_1" }` |
| 7 | Handler → Client | Response DTO | `200` `{"order_id":1,"provider_ref":"ch_1","attempts":1}` |

The same route for an order whose amount the mock declines answered `402` `{"error":"payment_declined","message":"payment declined: insufficient funds (card_declined)"}`, and for an order that does not exist `404` ✅[^s5]. Within the service's crates, steps 4 to 6 are the only place where the provider's field names occur ✅[^lab].

## Edge cases
| Case | What happens | Why, or what to do |
|---|---|---|
| A client sends a field the server does not know yet | 422 with a strict DTO, silently ignored with a lenient one ✅[^s2] | Choose per contract; a strict request DTO must be relaxed before clients start sending a new field |
| A request fails in axum, another in the handler | The first is plain text, the second JSON ✅[^s2] | Two layers wrote the bodies. Making them uniform needs a custom extractor or rejection handler, which this lab did not run |
| A WebSocket client reads slowly | It misses messages and is told how many ✅[^s3] | The broadcast buffer is bounded. Size it for the burst a healthy client must survive, and let the client reload after a `lagged` notice |
| Several instances of the service | A socket connected to one instance hears only that instance's orders | The hub is in-process memory ✅[^lab]. Fan-out across instances needs a broker; not run here |
| The server stops with sockets open | Without a close branch the client sees a reset ✅[^s3] | In one run on axum 0.8.9, `with_graceful_shutdown` did not end the socket task (section 3); cancel and track the tasks yourself |
| The provider is slow but working | A timeout, then a retry; the first request may still succeed at the provider | Exactly why the retry needs the same idempotency key ✅[^s5] |
| Nothing listens on the provider's address | Connection refused, reported as `ProviderUnavailable` after 1 attempt; on this Windows machine it took 2034 ms with a 5000 ms timeout ✅[^s5] | The refusal took about 2 s to surface on this machine. `connect_timeout` sets a limit for the connect phase alone ✅[^reqwest] |
| The retry is sent without the header | A second charge ✅[^s5] | Never retry a request that creates something unless the receiver can recognise the repeat |

## Trade-offs
| Choice | Gains | Costs |
|---|---|---|
| A DTO per direction, separate from the domain type | The wire contract and the domain can change independently; validation has one home ✅[^lab] | Two more structs and two conversions per endpoint |
| `deny_unknown_fields` on requests | Typos and unsupported fields are rejected ✅[^s2] | A new optional field must be deployed on the server first |
| Broadcast channel for push | The use case does not wait: 100 of 100 requests were answered while one socket lagged ✅[^s3] | Slow clients lose messages; not a delivery guarantee |
| A small adapter inside the program crate (`adapters.rs`) | No extra manifest | It cannot be reused by the other program |
| An adapter in its own crate (`acmepay`) | Its heavy library and its wire types stay in one place ✅[^s1] | One more crate; it depends on the business area whose port it implements |
| A second program for jobs and messages | Each program links only what it uses ✅[^s8]; they scale and restart separately | Two start-up functions and two configurations to keep honest |

## Takeaways
- An inbound adapter does four things: decode, convert, call one public function, encode. Business rules stay out of it ✅[^lab].
- Every wire format has its own DTO in an edge crate: request, response, socket message, provider request and provider response. The business crates cannot name serde ✅[^s1]. [rule-candidate]
- Check the shape at the edge and the meaning in the business area's constructor; map domain errors to status codes in one place ✅[^s2]. [rule-candidate]
- In-process listeners are told after the commit through a call that cannot wait; a slow reader loses messages, never the use case ✅[^s3]. [rule-candidate]
- An outbound call has a deadline, and a request that creates something is retried only with an idempotency key ✅[^s5]. [rule-candidate]
- Jobs and consumers go in a second program that calls the same public functions ✅[^s8].

## Verification status
- Verified: 74 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- Lab source and README: [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md), 2026-12-15, Windows 11 x64 native, Rust and Cargo 1.100.1: the workspace `shop/` (`crates/api`, `crates/worker`, `crates/acmepay`, `crates/payments`, `crates/orders`) and its `Cargo.lock`. [^lab]
- Lab output `out/s1-structure.txt` (`scripts/s1_structure.sh`): the dependency table and the compile failures E0433 and E0603. [^s1]
- Lab output `out/s2-http-dto.txt` (`scripts/probe.sh http`): 14 requests against the real `api` program. [^s2]
- Lab output `out/s3-websocket.txt` (`scripts/probe.sh ws`): channel shapes, a slow socket, stopping with and without the close branch. [^s3]
- Lab output `out/s5-external-api.txt` (`scripts/probe.sh external`): the provider adapter against a local mock that counts calls and charges. [^s5]
- Lab output `out/s6-config.txt` (`scripts/s6_config.sh`), part 4: an internal error logged in full and answered with a fixed body. [^s6]
- Lab output `out/s8-worker.txt` (`scripts/s8_worker.sh`): what each program links; `worker run`. [^s8]
- [Json in axum](https://docs.rs/axum/0.8.9/axum/struct.Json.html) — axum maintainers, version 0.8.9 (read 2026-12-15). Rank 1. Backs: How it works §2 (the four rejection cases; `Json` must be the last extractor). [^axum-json]
- [DefaultBodyLimit in axum::extract](https://docs.rs/axum/0.8.9/axum/extract/struct.DefaultBodyLimit.html) — axum maintainers, version 0.8.9 (read 2026-12-15). Rank 1. Backs: How it works §2 (2 MB default, `max`). [^axum-limit]
- [Module axum::extract::ws](https://docs.rs/axum/0.8.9/axum/extract/ws/index.html) — axum maintainers, version 0.8.9 (read 2026-12-15). Rank 1. Backs: How it works §3 (`WebSocketUpgrade`, the `ws` feature). [^axum-ws]
- [axum src/extract/ws.rs](https://docs.rs/crate/axum/0.8.9/source/src/extract/ws.rs) — axum maintainers, source of version 0.8.9 (read 2026-12-16). Rank 1. Backs: How it works §3 (`on_upgrade` runs its callback inside `tokio::spawn`). [^axum-ws-src]
- [Container attributes](https://serde.rs/container-attrs.html) — serde project, living (read 2026-12-15). Rank 1. Backs: How it works §2 (`deny_unknown_fields` and the default). [^serde-attrs]
- [Function channel in tokio::sync::mpsc](https://docs.rs/tokio/1.54.2/tokio/sync/mpsc/fn.channel.html) — Tokio project, version 1.54.2 (read 2026-12-15). Rank 1. Backs: How it works §3 (a send waits once the buffer is full). [^mpsc]
- [Module tokio::sync::broadcast](https://docs.rs/tokio/1.54.2/tokio/sync/broadcast/index.html) — Tokio project, version 1.54.2 (read 2026-12-15). Rank 1. Backs: How it works §3 (lagging, `RecvError::Lagged`). [^broadcast]
- [TaskTracker in tokio_util::task::task_tracker](https://docs.rs/tokio-util/0.7.20/tokio_util/task/task_tracker/struct.TaskTracker.html) — Tokio project, version 0.7.20 (read 2026-12-15). Rank 1. Backs: How it works §3 (`close`, `wait`). [^tracker]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — I. Fette and A. Melnikov, IETF, 2011. Rank 1. Backs: How it works §3 (status code 1001, section 7.4.1). [^rfc6455]
- [ClientBuilder in reqwest](https://docs.rs/reqwest/0.13.5/reqwest/struct.ClientBuilder.html) — reqwest maintainers, version 0.13.5 (read 2026-12-15). Rank 1. Backs: How it works §4 (`timeout`, default none), Edge cases (`connect_timeout`). [^reqwest]
- [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) — J. Jena, S. Dalal and D. Tishkin, IETF httpapi working group, Internet-Draft 09 (active, not an RFC), 2026. Rank 2. Backs: How it works §4 (POST is not idempotent; the header's purpose). [^idem-draft]

## Related
- [service-structure-deep-dive.md](service-structure-deep-dive.md) — the options tried for each edge and what each cost.
- [service-messaging-and-outbox.md](service-messaging-and-outbox.md) — the message publisher, the outbox and the consumer.
- [service-configuration.md](service-configuration.md) — the `Config` struct each adapter owns.
- [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) — the crate boundaries the adapters sit on, and the orphan rule behind adapter types.
- `rust/async/building-an-async-http-service.md` — routing, state, layers and graceful shutdown in axum.
- `rust/ecosystem/web-http-and-grpc.md` — axum, tonic and HTTP clients compared.
- `rust/ecosystem/serde-data-model.md` — how serde maps types to formats.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters, language-neutral.
