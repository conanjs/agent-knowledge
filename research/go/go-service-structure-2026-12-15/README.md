# Lab: how one Go service with several business areas is structured (2026-12-15)

The lab behind `knowledge/go/packages-modules/service-structure-deep-dive.md`, `service-transports-and-integrations.md`, `service-messaging-and-outbox.md` and `service-configuration.md`.

It grows the module `example.com/shop` of the previous lab (`research/go/go-project-init-2026-12-15/shop/`, copied, never edited there) from one driver program into a service with two binaries, and it builds each rejected structure next to it so that the cost of each can be read from a command's output.

## What ran, and on what

| Part | Version | How it ran |
|---|---|---|
| Go | go1.27.4 linux/amd64, image `golang:1.27.4` (`sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`) | every Go command, in a container |
| PostgreSQL | 17.12, image `postgres:17` (`sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9`) | container on an internal Docker network |
| Redis | 8.12.0, image `redis:8` (`sha256:56a1737794e36c3ebe8a4544a8ab421af3ab1a6488fb2238aec228c404933fed`) | same |
| Apache Kafka | 4.4.0, image `apache/kafka:4.4.0` (`sha256:833b867a9585a141da455dc2b57431c65cbccb27f11c91f694444cca9f777e0f`, 705 MB), one node that is broker and controller | same |
| RabbitMQ | 4.4.2, image `rabbitmq:4.4.2` (`sha256:adbc4978c0a963c7318bae4ba862473c9ed50d0383c647d27ee22de5af5e13e8`, 465 MB) | same |
| Host | Docker Engine 29.9.2 on one Windows 11 laptop (Docker Desktop, Linux containers) | timing numbers come from this one machine |

Go modules, all from `proxy.golang.org` in the download step (`out/download.txt`), pinned in `shop/go.mod` and `shop/go.sum`:

| Module | Version | Used by |
|---|---|---|
| `github.com/lib/pq` | v1.12.3 | PostgreSQL driver |
| `github.com/coder/websocket` | v1.8.16 | `internal/platform/ws` |
| `github.com/redis/go-redis/v9` | v9.24.1 | `internal/platform/redisbus` |
| `github.com/twmb/franz-go` | v1.22.4 (with `pkg/kmsg` v1.15.2) | `internal/platform/kafkabus` |
| `github.com/rabbitmq/amqp091-go` | v1.17.0 | `internal/platform/rabbitbus` |
| `github.com/caarlos0/env/v11` | v11.4.2 | `alt/configlibs` only |

Indirect: `github.com/cespare/xxhash/v2` v2.3.0, `github.com/klauspost/compress` v1.20.5, `github.com/pierrec/lz4/v4` v4.1.34, `go.uber.org/atomic` v1.12.0, `golang.org/x/sys` v0.50.0.

Network rules of the lab: only `scripts/host.sh download` has a route outside. In that step `go` fetches from `proxy.golang.org` only (`GOPROXY` without a `direct` fallback) and checks against `sum.golang.org`; the container's network itself is not restricted. Every other Go step runs with `GOPROXY=off`, either with `--network none` or on the Docker network `gsvc-net`, which is created with `--internal` (no route outside, no published port).

## Layout

```text
go-service-structure-2026-12-15/
├── shop/                         module example.com/shop: the structure the docs describe
│   ├── cmd/api/                  binary 1: HTTP and WebSocket; composition root and root config
│   ├── cmd/worker/               binary 2: outbox relay, message consumer, scheduled job
│   ├── cmd/shopdemo/             lab driver (also the example of an admin command)
│   ├── internal/orders/          business area: facade, HTTP handler and DTOs, event DTO, interfaces it needs
│   ├── internal/inventory/       business area: stock, the consumer's handler, internal/stockrules
│   ├── internal/payments/        business area: gateway, internal/provider (the provider's client and DTOs)
│   ├── internal/kernel/          shared value types
│   ├── internal/platform/        technical packages: env, httpapi, sqldb, ws, outbox, bus, redisbus, kafkabus, rabbitbus
│   ├── internal/queries/         read model
│   ├── migrations/               0001 … 0004 (.sql, embedded)
│   └── tests/                    fakeprovider (a fake payment provider, an http.Handler), integration
├── alt/                          the rejected options, each a module of its own
│   ├── flat/                     one package for everything
│   ├── layers/                   models/ repositories/ services/ handlers/
│   ├── configstyles/             global variable, value passed in, t.Setenv, os.Getenv at request time
│   └── configlibs/               github.com/caarlos0/env/v11
├── scripts/                      host.sh (every docker command), run-*.sh (inside the container), variants/
└── out/                          what each part printed
```

## How to rerun

From this folder, in Git Bash or any POSIX shell with Docker:

```sh
sh scripts/host.sh download    # once, online: fills the volumes gsvc-modcache and gsvc-cache
sh scripts/host.sh structure   # offline -> out/run-structure.txt   (S0-S9)
sh scripts/host.sh edges       # offline -> out/run-edges.txt       (E1-E9)
sh scripts/host.sh godoc       # offline -> out/godoc.txt
sh scripts/host.sh db          # starts gsvc-postgres and gsvc-redis -> out/run-db.txt       (D1-D9)
sh scripts/host.sh brokers     # starts gsvc-kafka and gsvc-rabbitmq -> out/run-brokers.txt  (K1-K2, R1-R2)
sh scripts/host.sh cleanup     # removes the containers and gsvc-net; keeps the two volumes
```

`out/review-rerun.txt` comes from a review of the docs on the same day: D6 run once more by `scripts/review-rerun-d6.sh`, with `redis-cli XPENDING` asked between the kill and the restart. `host.sh` has no part for it; the header of that script holds the host commands.

Event IDs, timestamps, ports chosen by `httptest` and pointer addresses differ per run. Durations (D2, D8, D9, the start-to-exit times in E4) are single measurements on the machine above, not benchmarks.

## Claims, evidence, verdict

`out/run-structure.txt`

| # | Claim tested | What the run printed | Verdict |
|---|---|---|---|
| S0 | In the final layout only the `cmd/` packages import more than one business area | `cmd/api -> inventory orders payments …`; `orders -> kernel, platform/env, platform/httpapi, platform/sqldb`; `scripts/check-imports.sh` exit 0 | holds for non-test files: the listing and the check read `go list`'s `Imports`, which leaves `_test.go` files out, and `tests/integration/flow_test.go` imports all three areas |
| S1 | Each binary links only the client libraries it wires | `cmd/api`: coder/websocket and lib/pq; `cmd/worker`: lib/pq, go-redis, franz-go, amqp091-go, no websocket; `internal/orders` depends on no third-party package; binaries 12,828,806 / 20,311,751 bytes | holds |
| S2 | Two business areas that import each other do not build | `import cycle not allowed` | holds |
| S3 | A nested `internal/` is closed to the sibling area | `use of internal package …/inventory/internal/stockrules not allowed`, and the same for `payments/internal/provider` | holds |
| S4 | The compiler rejects a one-way import between areas, or a platform package importing an area | both build (exit 0); only `check-imports.sh` reports `RULE 1 BROKEN` / `RULE 2 BROKEN` | does not hold: this rule needs its own check |
| S5 | One flat package protects inventory's data from orders | orders wrote the unexported `stock` map directly: `stock["pen"] = -5`; `go vet` silent | does not hold |
| S6 | Layer folders keep a business rule in one place | handlers import services, repositories and models; a handler wrote the repository directly, status 200, pens in stock −5; 4 non-test files in 4 packages name `Order` | does not hold |
| S7 | What one change re-tests | flat: its 1 package; layers: 3 of 3 test packages after a field added to an inventory type in `models`; shop: 3 of 6 (`payments`, `cmd/api`, `tests/integration`) after a change in `payments`, `orders` stays cached | measured, one run per tree |
| S8 | `internal/` against `pkg/` for a second module | `use of internal package example.com/shop/internal/kernel not allowed`; the same code under `pkg/kernel` builds and prints `1` | holds |
| S9 | A root configuration package can compose the areas' structs and be imported by them | `import cycle not allowed` | does not hold: the root config belongs in `cmd/` |

`out/run-edges.txt`

| # | Claim tested | What the run printed | Verdict |
|---|---|---|---|
| E1 | Request DTO, strict decoding, size limit, validation, response DTO | 201 with the response DTO; unknown field, wrong type, second JSON value, not JSON → 400; 1,000 bytes against a limit of 256 → 413; three invalid fields → 422 with 3 entries; 409; 500 without the internal text (the test passes a stub for the facade and a stand-in for `statusOf`). In a lenient variant of the handler without `DisallowUnknownFields` the extra field is ignored (201). Decoding into `orders.Order` set `ID:999 Total:1 PaymentToken:forged`. Of a 1,048,586-byte body the handler read 257 bytes | holds |
| E2 | `encoding/json` against `encoding/json/v2` on five bodies | unknown field: both accept unless told otherwise; name in another case: v1 matches, v2 leaves zero values; duplicate name: v1 keeps the last (`Qty:50`), v2 errors; data after the value: `Unmarshal` errors in both, a v1 `Decoder` does not | measured |
| E3 | External API through a nested client | approved: 1 call, 1 charge, 26-character key; declined → `payments.ErrDeclined`, 1 call; 300 ms provider with a 100 ms limit → returned after 100 ms as `ErrUnavailable`; lost response: with a key 2 calls and 1 charge, retry without a key 2 calls and 2 charges, no key and no retry 1 call | holds |
| E4 | One config struct per owner, fake lookup, every problem at once | three parallel subtests pass under `-race`; `%+v` and the JSON log show `[REDACTED]`; 3 problems in one error; the built `api` binary exits 1 with the same 3 lines after 4 ms in each of 5 runs; `cmd/worker` with `BUS_KIND=kafka` asks for `KAFKA_BROKERS` and for no `HTTP_` or `PAYMENTS_` variable | holds |
| E5 | A secret type that cannot be printed | a `string`-based type with `String()` leaks on 7 of 13 paths, a struct with a `string` field on 5, `env.Secret` (pointer inside, four methods) on 0 | holds |
| E6 | A package-level config variable under parallel tests | race detector: `WARNING: DATA RACE`, both tests fail; without `-race` 10 of 10 runs fail; a later sequential test sees the leftover value; with the value passed in, 10 of 10 pass under `-race` | global rejected |
| E7 | `t.Setenv` with `t.Parallel` | panic in either order: `test using t.Setenv, t.Chdir, or cryptotest.SetGlobalRandom can not use t.Parallel` | holds |
| E8 | `os.Getenv` while a request is handled | process starts, `GET /healthz` → 200, first `POST /pay` → 500 `PAYMENTS_PROVIDER_URL is not set` | rejected |
| E9 | A config library gives the same shape | `caarlos0/env` v11.4.2: nested structs with `envPrefix`, a map as the environment, one `AggregateError` with 3 errors; its plain `string` key prints in `%+v` | holds, with the secret caveat |

`out/run-db.txt` (PostgreSQL 17.12, Redis 8.12.0)

| # | Claim tested | What the run printed | Verdict |
|---|---|---|---|
| D1 | The previous lab's transaction scenario still holds in the grown module | explicit `*sql.Tx`: declined order leaves `orders=1 pen_in_stock=8`; transaction in `context` with one slip: `orders=0 pen_in_stock=3`; 6 queries against 1 | holds |
| D2 | One slow WebSocket client must not block `PlaceOrder`; `Shutdown` and WebSocket | naive hub: broadcast 41 of 64 KiB messages did not return within 1 s and `PlaceOrder` not within 2 s, although the order was committed; bounded hub (8 messages): 300 broadcasts, slowest call 90 µs, slow client disconnected at broadcast 51, `PlaceOrder` 2 ms; after `srv.Shutdown` returned nil, 2 clients were still registered and each received 1 more message; `hub.Shutdown` → close code 1001 twice; second replica: 0 messages in process, 1 through Redis Pub/Sub | holds |
| D3 | Dual write, then the outbox | publish inside the transaction, then declined: the consumer received `order_id=1`, 0 rows with id 1; commit, then broker unreachable: 1 row, 0 events; outbox: declined `orders=0 outbox=0`, accepted `orders=1 outbox=1` | holds |
| D4 | Redis Pub/Sub against a Stream with a consumer group | Pub/Sub: published 10, received 5, lost 5 (`PUBLISH` returned 0 five times); Stream: 5 + 5, lost 0; failure before `XACK`: `XPENDING` 2 entries, both delivered again, then 0 | holds |
| D5 | Relay killed between publish and mark-as-sent | exit 137, `outbox_unsent=1`, stream 1 entry; next relay: `outbox_sent=1`, stream 2 entries; naive consumer `units_sold(pen)=2` for a 1-pen order; idempotent consumer `units_sold(pen)=1 processed_events=1` | holds |
| D6 | Consumer killed after the database commit, before `XACK` | exit 137 with `units_sold(pen)=1`; restart: 3 deliveries, the first `applied=false`; end `units_sold(pen)=3 processed_events=3`. `redelivered=true` on all 3 is set by the lab's adapter for entries read from its pending list, not by Redis. Review rerun (`out/review-rerun.txt`): same result, and `XPENDING` after the kill shows 3 pending entries owned by `worker-1`, 0 after the restart | holds |
| D7 | One request through both binaries | `POST /orders` → 201; WebSocket message; worker relays and consumes → `units_sold(pen)=2`; 402, 409, 422 for the three refused requests; both processes exit 0 on SIGTERM; both secrets `[REDACTED]` in the log | holds |
| D8 | A scheduled job in `cmd/worker` | 5 runs at a 200 ms interval, then `stopped`, exit 0 | holds |
| D9 | An external call inside a transaction | 6 orders for one product, pool of 2, provider 200 ms: 1.22 s inside the transaction (waited for a connection 4 times, 2.04 s in total), 210 ms with the call before it (4 waits, 20 ms) | measured once |

`out/run-brokers.txt` (Apache Kafka 4.4.0, RabbitMQ 4.4.2; one run each)

| # | Claim tested | What the run printed | Verdict |
|---|---|---|---|
| K1 | Kafka: killed after the database commit, before the offset commit | exit 137; `units_sold(pen)=1`; `kafka-consumer-groups.sh`: `CURRENT-OFFSET -`, `LOG-END-OFFSET 3` | holds |
| K2 | Kafka: restart in the same group | offsets 0, 1, 2 delivered; offset 0 `applied=false`; `units_sold(pen)=3 processed_events=3`; `CURRENT-OFFSET 3`, `LAG 0` | holds with the lab's client, which starts a group that has no committed offset at the oldest record (`ConsumeResetOffset(kgo.NewOffset().AtStart())` in `kafkabus`) |
| R1 | RabbitMQ: killed after the database commit, before the acknowledgement | exit 137; `units_sold(pen)=1`; `rabbitmqctl list_queues`: `messages_ready 3`, `messages_unacknowledged 0` | holds |
| R2 | RabbitMQ: restart on the same queue | first delivery `redelivered=true applied=false`, the other two `redelivered=false`; `units_sold(pen)=3`; queue `0 0` | holds |

`out/godoc.txt` holds the standard-library documentation the docs quote, as `go doc` of go1.27.4 prints it, the lines of `$GOROOT/api/go1.*.txt` that say which release added each symbol, and the test-cache rule of `go help test`.

## Not run

- NATS: an image was available, but Kafka and RabbitMQ covered the same questions.
- Kafka and RabbitMQ got one run per claim, on one node each: no broker restart, no partition rebalance between two live consumers, no timing, and no Kafka client that starts a new group at the latest offset (`auto.offset.reset=latest`, the default of the Kafka consumer configuration).
- `XAUTOCLAIM` (taking over another consumer's pending entries in Redis), Kafka transactions and RabbitMQ quorum queues: read in the official docs only.
- `github.com/spf13/viper`, `github.com/knadh/koanf`, `github.com/sethvargo/go-envconfig` and `github.com/kelseyhightower/envconfig`: read in their repositories only.
- A browser as the WebSocket client: the clients are Go programs.

## Cleanup

`sh scripts/host.sh cleanup` removes `gsvc-postgres`, `gsvc-redis`, `gsvc-kafka`, `gsvc-rabbitmq` and the network `gsvc-net`. The volumes `gsvc-modcache` (the module cache) and `gsvc-cache` (the build cache) stay, so the lab reruns offline; remove them with `docker volume rm gsvc-modcache gsvc-cache`.
