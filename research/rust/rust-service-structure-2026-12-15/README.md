# Lab: one Rust service, several business areas, every edge (2026-12-15)

Evidence for the documents under `knowledge/rust/project-structure/`:
`service-structure-deep-dive.md`, `service-transports-and-integrations.md`,
`service-messaging-and-outbox.md`, `service-configuration.md`, and the request-DTO
paragraph and read-model section of `structuring-a-service-with-many-modules.md`.

It grows the `facade/` and `sqlx-tx/` ideas of
[`../rust-project-init-2026-12-15/`](../rust-project-init-2026-12-15/README.md)
(two crates with one port, one transaction over two tables) into a service with
three business areas, two binaries and every edge a service usually has: HTTP
requests and responses, a WebSocket, a message publisher with an outbox, a
message consumer, an external HTTP API, a scheduled job, and configuration from
environment variables. That older lab is not changed.

## What is here

| Path | What it is |
|---|---|
| `shop/` | The service: a virtual Cargo workspace of 14 packages (table below), `Cargo.lock` included |
| `layouts/by-layer/`, `layouts/by-domain/` | The same tiny in-memory program twice: folders named after layers, and folders named after business areas |
| `configlab/` | Other ways to load configuration (`config`, `figment`, `envy`, `clap`), `secrecy`, a global `static`, and `std::env::set_var` in a test |
| `scripts/` | One script per scenario; `capture.sh` writes `out/`; `review_rerun.sh` holds three reruns made during review |
| `out/` | The captured output of every run (UTF-8, LF; repository and home paths replaced by `<REPO>` and `<HOME>`) |

### The packages of `shop/` (from `out/s1-structure.txt`, section B)

| Package | Kind | Depends on (workspace) | Depends on (third party) |
|---|---|---|---|
| `orders`, `inventory`, `payments` | business area | `envcfg` | `sqlx` |
| `envcfg` | technical: typed values from `NAME=value` pairs | none | none (standard library only) |
| `db` | technical: pool, the one `migrations/` folder | `envcfg` | `sqlx` |
| `outbox` | technical: the outbox table | none | `sqlx` |
| `eventwire` | technical: the JSON form of events | none | `serde`, `serde_json` |
| `redisbus` | technical: Redis Pub/Sub and Streams | `envcfg` | `redis`, `tokio`, `futures-util` |
| `acmepay` | technical: client of an invented payment provider | `envcfg`, `payments` | `reqwest`, `serde`, `serde_json` |
| `queries` | technical: read models (one JOIN over two areas' tables) | none | `sqlx` |
| `api` | binary + library: HTTP, WebSocket, composition root | 9 of the crates above | `axum`, `serde`, `serde_json`, `sqlx`, `tokio`, `tokio-util` |
| `worker` | binary + library: outbox relay, consumer, scheduled job | 7 of the crates above, not `orders` | `sqlx`, `tokio`, `tokio-util` |
| `probes` | lab driver: runs the scenarios, the mock provider | all of the above | test clients |
| `brokerlab` | lab driver: the consumer on Kafka and RabbitMQ | `db`, `eventwire`, `payments` | `krafka`, `lapin`, `sqlx`, `tokio`, `futures-util` |

"Acme Pay" is an invented provider; `probes` serves it on `127.0.0.1`.

## Environment

- Windows 11 x64, native (no WSL), Intel Core i7-10750H, 12 logical CPUs, 32 GB RAM.
- Rust and Cargo **1.100.1** (`stable`) built and ran everything. That toolchain
  has no `rustfmt` and no Clippy here, so formatting and lints ran on toolchain
  **1.100.0** (`cargo +1.100.0 fmt --check`: exit 0 in all four Cargo roots;
  `cargo +1.100.0 clippy --workspace --all-targets` in `shop/`: 0 warnings).
  Every script sets `RUSTUP_AUTO_INSTALL=0`; no toolchain, component or target
  was installed. Details: `out/00-toolchain.txt`. Its list of direct third-party
  dependencies lacks `redis 1.8.5`: `cargo tree --depth 1` printed the member
  `redisbus` once as a cut-off dependency and then as a root marked `(*)`
  without its own dependencies. `scripts/toolchain.sh` now passes `--no-dedupe`,
  and the complete list is in `out/review-rerun.txt` (part R3).
- Crates (exact versions in the `Cargo.lock` files): axum 0.8.9, tokio 1.54.2,
  tokio-util 0.7.20, sqlx 0.9.1 (PostgreSQL driver), serde 1.0.230,
  serde_json 1.0.157, reqwest 0.13.5, redis 1.8.5, tokio-tungstenite 0.30.0,
  futures-util 0.3.34, krafka 0.34.0, lapin 4.13.0; in `configlab/`:
  config 0.15.27, figment 0.10.19, envy 0.4.2, clap 4.6.10, secrecy 0.10.3.
- Docker 29.9.2. Servers, each as a container named `rsvc-*` and published on
  `127.0.0.1` only:

| Container | Image (digest in `out/00-toolchain.txt`) | Server version | Host port |
|---|---|---|---|
| `rsvc-postgres` | `postgres:17` | PostgreSQL 17.12 | 56432 |
| `rsvc-redis` | `redis:8` | Redis 8.12.0 | 56479 |
| `rsvc-kafka` | `apache/kafka:4.4.0`, `sha256:833b867a9585a141da455dc2b57431c65cbccb27f11c91f694444cca9f777e0f` | Kafka 4.4.0, one KRaft node | 56492 |
| `rsvc-rabbitmq` | `rabbitmq:4.4.2`, `sha256:adbc4978c0a963c7318bae4ba862473c9ed50d0383c647d27ee22de5af5e13e8` | RabbitMQ 4.4.2 | 56472 |

  The programs of the lab listen on 56480 (`api`) and 56481 (the mock provider).
  **Ports:** the range 56000 to 56099 could not be used on this machine: Windows
  reserves 55942 to 56241 (`netsh interface ipv4 show excludedportrange
  protocol=tcp`), and binding inside it fails with "An attempt was made to
  access a socket in a way forbidden by its access permissions". The lab uses
  56400 to 56499 instead.
- The Kafka client: `rdkafka` wraps the C library librdkafka and compiles it
  from source, which needs GNU make or CMake (its `cmake-build` feature); this
  machine has neither (`command -v make cmake` finds nothing). `krafka` 0.34.0
  is written in Rust; its default TLS backend (`ring` 0.17.14) compiles C and
  assembly with the platform's C compiler (here MSVC) and built without CMake.
  `krafka` is a young crate that is still before version 1.0: the lab uses it
  to show offset commits, not to recommend it.

## How to rerun

From this folder, in Git Bash:

```sh
scripts/infra_up.sh        # PostgreSQL and Redis
scripts/brokers_up.sh      # Kafka and RabbitMQ (images must already be present; the script pulls nothing)
scripts/run_all.sh         # every scenario; rewrites out/*.txt (about 4 minutes once built)
scripts/run_all.sh --no-brokers   # the same without Kafka and RabbitMQ
scripts/infra_down.sh      # removes every container, network and volume named rsvc-*
```

One scenario: `scripts/capture.sh <file> scripts/probe.sh <scenario>`, where the
scenario is one of `pool-vs-tx`, `http`, `ws`, `dual-write`, `outbox`, `redis`,
`worker-run`, `external`, `config`, `read-model`. `target/`, `.tools/` and
`tmp/` are ignored by git.

Each scenario ran **once** for the captured file. Durations in the output
(milliseconds, counts of messages a slow socket missed) are from that one run on
this machine and differ from run to run; the pass or fail results do not depend
on them. Two things to know when reading them:

- **Exit times include 100 ms of the driver.** `probes` waits a fixed 100 ms
  after a child process exits (so that its last output lines are printed) before
  it reads the clock. "exit code 2 after 127 ms" (S6) and "106 ms after the
  stop" (S3) therefore mean that the process was gone within about 27 ms and
  6 ms.
- **A crash is the process ending itself.** The relay and the consumers have
  lab switches (`--crash-after-publish`, `--crash-before-ack`,
  `--crash-before-commit`) that call `std::process::exit` with code 86 or 87 at
  the chosen line. No signal is sent from outside and no power loss is
  simulated.

### Review reruns (`out/review-rerun.txt`)

`scripts/capture.sh review-rerun.txt scripts/review_rerun.sh`, no containers:

- R1: the four configuration crates on the broken environment of S6, 6 runs.
  Each reported exactly 1 problem in every run. `figment`, `envy` and `clap`
  always named the listen address; `config` named the listen address in 3 runs
  and the quantity in 3; none named the missing database URL.
- R2: `cargo tree -e normal -p orders -i serde --depth 1`: `sqlx-core` and
  `sqlx-postgres` depend on serde directly (S1 shows the first 12 lines of the
  depth-2 tree only).
- R3: the direct third-party dependencies of the workspace with `--no-dedupe`
  (12 crates, `redis 1.8.5` included).

## Claims and where they are shown

Verdict: **shown** = the output file contains it.

### Structure (`out/s1-structure.txt`)

| # | Claim | Section | Verdict |
|---|---|---|---|
| 1 | With folders per layer, the files of one business area sit in 4 folders (`handlers`, `models`, `repositories`, `services`); with folders per area, in 1 | A | shown |
| 2 | With folders per layer and a `pub(crate)` repository, the orders service changed inventory's stock without inventory's check: stock went to -3 after inventory's own handler had refused the same request | A | shown |
| 3 | Narrowing that function to `pub(super)` broke inventory's own service too: 2 × E0603 | A | shown |
| 4 | With folders per area and a private `mod repo`, the same shortcut is E0603 "module `repo` is private", and the order is refused with stock 2 | A | shown |
| 5 | No business-area crate depends on another; `orders` lists only `envcfg` and `sqlx` | B, C | shown |
| 6 | serde is below `orders` in the dependency graph (through sqlx), yet `orders` cannot name it: `derive(serde::Serialize)` there is E0433; axum is not in its graph at all | C | shown |
| 7 | `orders` cannot name the provider adapter's types (E0433); `api`, which depends on the adapter, cannot name its private `dto` module (E0603) | C | shown |
| 8 | A function that takes the pool, called while its caller holds a transaction: its write survived the caller's rollback (stock 49 of 50); with a pool of 1 and `acquire_timeout` 1000 ms it failed after 1002 ms with "pool timed out while waiting for an open connection" | D | shown |
| 9 | `cargo build --workspace` exit 0; `cargo test --workspace`: 9 passed, 0 failed | B | shown |

### HTTP request and response DTOs (`out/s2-http-dto.txt`)

| # | Claim | Verdict |
|---|---|---|
| 10 | A valid body: 201 with `{"id":1,"sku":"A-1","qty":2,"total_cents":2500}` (the domain field is `quantity`, the JSON field `qty`) | shown |
| 11 | An unknown field: 422 with `#[serde(deny_unknown_fields)]`, 201 without it (the field is dropped silently) | shown |
| 12 | Wrong type and missing field: 422; malformed JSON: 400; no `Content-Type`: 415; a body of 2053 bytes with a limit of 1024: 413. All four come from axum, as `text/plain` | shown |
| 13 | `TryFrom<CreateOrderRequest> for NewOrder` failing (quantity 0) gives 422 with the service's own JSON error body; rules that need configuration or the database (limit 10, unknown sku) give 422; state conflicts (stock, duplicate id) give 409 | shown |

### WebSocket (`out/s3-websocket.txt`)

| # | Claim | Verdict |
|---|---|---|
| 14 | `mpsc::channel(8)` with no reader: 8 sends returned, the 9th was still waiting after 300 ms | shown |
| 15 | `broadcast::channel(16)`, 100 sends, no reader: all returned (93 µs in total); the receiver then got `Lagged(84)` and the 16 values 84 to 99 | shown |
| 16 | Real service, `WS_BUFFER=16`, 100 orders, one socket whose server-side task sleeps 30 ms after each message (a stand-in for a slow client): 100 of 100 requests answered 201 (726 ms in total, slowest 109 ms); the fast socket got 100 messages; the slow one got 21 and 17 lag notices for 79 missed (21 + 79 = 100) | shown |
| 17 | On stop, with the close branch: the client got a close frame with code 1001 and the process exited 0 (106 ms after the stop on the driver's clock, which includes its 100 ms pause); without it: `axum::serve` returned while 1 socket task was open and the client saw "Connection reset without closing handshake" | shown |

### Messaging (`out/s4-*.txt`)

| # | Claim | File | Verdict |
|---|---|---|---|
| 18 | Dual write: the adapter published inside `place`, the transaction rolled back, and the listener had received `order-2-placed` for an order that is not in the database | `s4-dual-write-and-outbox.txt` | shown |
| 19 | Outbox: a failed order leaves 0 outbox rows; a placed order leaves 1 waiting row and nothing published | same | shown |
| 20 | The relay ended (exit code 86 at its lab switch) between publish and mark-as-sent publishes the event again on restart: 2 stream entries for 1 event | same | shown |
| 21 | A consumer without a duplicate check applied both: the customer owed 5000 for a 2500 order. The idempotent consumer applied one and skipped one: 2500, 1 row in `processed_events` | same | shown |
| 22 | A consumer ended (exit code 87 at its lab switch) after its database commit and before `XACK`: 1 pending entry; on restart it is delivered again and skipped; pending 0 | same | shown |
| 23 | Redis Pub/Sub: 3 messages published with no subscriber were delivered to 0 subscribers; the subscriber received 2 of 5 | `s4-redis.txt` | shown |
| 24 | Redis Streams with a consumer group: 5 entries appended with no consumer running were all read later; 2 unacknowledged entries stayed pending, were not given to a second consumer reading `>`, and came back to the first on `XREADGROUP ... 0` | same | shown |
| 25 | Kafka 4.4.0: 3 records handled and committed in the database, process ended (exit code 87) before the offset commit; the group had no committed offset; on restart the same 3 records arrived and were skipped; then offset 3 committed, lag 0. Condition: the client is built with `auto_offset_reset(Earliest)` and `enable_auto_commit(false)`, and this was the group's first run, so the records came again because a group without a committed offset starts at the earliest record; with `latest` they would have been skipped | `s4-kafka.txt` | shown |
| 26 | RabbitMQ 4.4.2: 3 persistent messages confirmed by the broker; 3 deliveries handled and not acknowledged, process ended (exit code 87); the queue showed 3 ready again; on restart they arrived with `redelivered=true` and were skipped; queue 0 | `s4-rabbitmq.txt` | shown |

### External API (`out/s5-external-api.txt`)

| # | Claim | Verdict |
|---|---|---|
| 27 | The provider's `402` with its own error JSON becomes `PaymentError::Declined` and is not retried (1 call) | shown |
| 28 | First answer late (1500 ms against a 300 ms timeout), retry with the same `Idempotency-Key`: 2 calls, 1 charge (the mock provider is written to honour the header) | shown |
| 29 | The same without the header: 2 calls, 2 charges | shown |
| 30 | All answers late: `ProviderUnavailable { attempts: 2 }` after 616 ms; nothing listening: connection refused, mapped to the same variant | shown |
| 31 | At the HTTP edge: declined is 402, unknown order 404, success 200 with the service's own response DTO | shown |

### Configuration (`out/s6-config.txt`)

| # | Claim | Verdict |
|---|---|---|
| 32 | A root config composed of per-owner sections loads from a literal list of pairs; both secrets print as `[REDACTED]` | shown |
| 33 | Five problems in one error: 1 missing, 2 malformed, 1 out of range, 1 empty secret. The same variables give the `worker` 2 problems, because it composes other sections | shown |
| 34 | The real `api` binary with a broken environment: exit code 2, both problems on stderr, no port opened ("after 127 ms" on the driver's clock, which includes its 100 ms pause) | shown |
| 35 | A handler that calls `std::env::var` at request time: the process started, and the first request got 500 | shown |
| 36 | `config` 0.15.27, `figment` 0.10.19, `envy` 0.4.2 and `clap` 4.6.10 each reported 1 of the 3 problems of one broken environment. Which one `config` reports changes between runs (`out/review-rerun.txt`, R1) | shown |
| 37 | `envy::from_iter` and `config::Environment::source` load from a list or map instead of the process environment | shown |
| 38 | `derive(Debug)` on a struct with a `String` key prints the key; `envcfg::Secret` and `secrecy::SecretString` do not; `SecretString` has no `Display` (E0277) | shown |
| 39 | Global `static`: of two tests that need limits 10 and 1000, the second fails when both run in one process and passes alone; with the limit as a parameter both pass | shown |
| 40 | `std::env::set_var` in a test without `unsafe`, edition 2024: E0133 | shown |

### Read model and the second binary

| # | Claim | File | Verdict |
|---|---|---|---|
| 41 | 5 orders with product name and stock: 6 statements through the two areas' public functions (1 + 5), 1 statement with a JOIN, the same rows | `s7-read-model.txt` | shown |
| 42 | `worker` does not link `orders` or axum; `api` does not link redis | `s8-worker.txt` | shown |
| 43 | `worker run`: three loops (relay, consumer, scheduled job) in one process handled 2 orders end to end and stopped cleanly on request | `s8-worker.txt` | shown |

## Not run

- No load test, soak test or benchmark. The millisecond values are incidental.
- Kafka and RabbitMQ: one run each of the smallest case (3 messages, a crash
  before the acknowledgement, a restart). No clusters, no rebalancing between
  two live consumers, no transactions, no dead-letter queue.
- Linux or macOS. Signals other than "a line on standard input": a script on
  Windows cannot send Ctrl+C to a background process, so the binaries take
  `--stop-on-stdin` in the lab and Ctrl+C otherwise.
- gRPC, a cache, health checks beyond `/health`, an admin command line: covered
  by links to other documents, not by this lab.

## Cleanup

`scripts/infra_down.sh` removes the four containers (and the anonymous volumes
they created). The images stay. The four `target/` directories stay on disk for
reruns and are ignored by git.
