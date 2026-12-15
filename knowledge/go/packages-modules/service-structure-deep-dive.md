---
schema: deep-dive/v1
topic: go/packages-modules
status: verified
applies-to: ["Go 1.27 (go1.27.4, linux/amd64, golang:1.27.4 image), lab of 2026-12-15", "PostgreSQL 17.12, Redis 8.12.0, Apache Kafka 4.4.0, RabbitMQ 4.4.2 (one node each, in containers)", "github.com/coder/websocket v1.8.16, github.com/redis/go-redis/v9 v9.24.1, github.com/twmb/franz-go v1.22.4, github.com/rabbitmq/amqp091-go v1.17.0, github.com/lib/pq v1.12.3, github.com/caarlos0/env/v11 v11.4.2"]
last-updated: 2026-12-15
last-verified: 2026-12-15
synthesized-into:
  - { path: go/packages-modules/service-with-internal-modules.md, on: 2026-12-15 }
  - { path: go/packages-modules/service-transports-and-integrations.md, on: 2026-12-15 }
  - { path: go/packages-modules/service-messaging-and-outbox.md, on: 2026-12-15 }
  - { path: go/packages-modules/service-configuration.md, on: 2026-12-15 }
tags: [go, golang, project-layout, internal, cmd, modular-monolith, composition-root, adapters, dto, websocket, outbox, idempotent-consumer, kafka, rabbitmq, redis, external-api, configuration, environment-variables, decision-record]
ranked-sources: true
---

# Go service structure deep dive: how the layout of one service with several business areas is chosen

## Summary
**TL;DR:** The layout `cmd/<binary>` + `internal/<business area>` + `internal/platform/<technical package>` is what is left after each simpler layout failed a test in a lab: one flat package let orders write inventory's data, layer folders re-tested every package after one change and let a handler skip a business rule, and business areas that import each other do not compile. Every way into the service (HTTP, WebSocket, a message, a timer) and every way out (the database, a broker, another company's API) then gets the same treatment: the business area declares a small interface or a plain function, a technical package holds the library, and only a `main` package connects the two. Configuration follows the same rule: each owner declares the few values it needs, `main` reads the environment once and stops the program if anything is wrong.
**Use this when:** you must decide, or explain, where a piece of a Go service goes: a handler, a request or response struct, a WebSocket hub, a Kafka, RabbitMQ or Redis consumer, a call to an external API, a scheduled job, a second binary, an environment variable; or you review a layout and want the reason behind each folder.
**Depth:** the path from one package to the final layout, with every rejected option and what it cost in the lab; one order followed through every folder and both binaries; each edge of the service (HTTP in and out, WebSocket, events out through an outbox, events in on three brokers, an external API, jobs); configuration from environment variables with the other ways compared; invariants, a "where does it go" table, misconceptions.

## 1. Mental model

### 1.1 Words first

One word causes most of the confusion, so it comes first. In Go, a **module** is the whole unit that one `go.mod` file declares: here `example.com/shop`, every folder of the service together. What other ecosystems call a "module" (orders, inventory, payments) is in Go one **package**: one folder of `.go` files. This document calls orders, inventory and payments **business areas**, and the folder that holds one a **module package**. The sibling doc `service-with-internal-modules.md` says "module" for the same thing.

| Term | Plain meaning | Everyday comparison | Artifact in the lab |
|---|---|---|---|
| Module | Everything one `go.mod` declares | The whole building | `shop/go.mod`: `module example.com/shop` |
| Package | One folder of `.go` files that are compiled together | One room | `internal/orders/` |
| Business area (module package) | A package that holds one part of the business: its rules, its tables, its entry functions | A department with its own counter and stockroom | `internal/orders`, `internal/inventory`, `internal/payments` |
| `internal/` | A folder name the `go` command treats specially: code outside the parent folder cannot import what is below it | A "staff only" door | `internal/payments/internal/provider` |
| `cmd/<name>` | A folder with `package main`: one program that can be started | One entrance to the building | `cmd/api`, `cmd/worker` |
| Composition root | The one place that creates every part and hands each part what it needs | The manager who assigns desks on opening day | `run` in `cmd/api/main.go` |
| Facade | The exported functions of a business area: the only way in | The counter | `orders.Service.PlaceOrder` |
| Interface declared by the consumer | The package that *calls* writes down the one or two methods it needs | A job advert: "someone who wraps gifts" | `orders.Authorizer` |
| Adapter | Code that translates between one technology and the facade. **Inbound**: something outside calls in. **Outbound**: the service calls out | A receptionist (inbound), a courier (outbound) | `orders.CreateHandler`; `payments.Gateway` |
| Technical package | A package that knows a library or a protocol and no business rule | The building's wiring and plumbing | `internal/platform/ws`, `internal/platform/kafkabus` |
| DTO (data transfer object) | A struct that exists only to define a wire format | A form with fixed boxes | `orders.CreateRequest`, `orders.Response`, `orders.PlacedEvent` |
| Domain type | The struct the business rules work on | The paper file kept behind the counter | `orders.Order` |
| Broker | A separate server that stores messages and hands them to consumers | A post office | Redis, Kafka, RabbitMQ |
| Outbox | A database table of messages waiting to be sent | The outgoing-mail tray | table `outbox` |
| Idempotent | Doing it twice leaves the same result as doing it once | Pressing a lift button twice | `inventory.RecordSale` |

Abbreviations used below: API (application programming interface), HTTP (Hypertext Transfer Protocol), JSON (JavaScript Object Notation), SQL (Structured Query Language), URL (uniform resource locator), RFC (Request for Comments, the IETF's published standards).

### 1.2 The picture to keep

A department store in one building. Each department has a counter (its facade) and a stockroom nobody else enters. The building has several doors: the customers' entrance (HTTP), a public-address system (WebSocket), a goods-in dock (messages arriving), an outgoing-mail tray (the outbox) and a phone line to the bank (an external API). A door never decides anything: it turns what arrives into a request at a counter. On opening day the manager reads the rulebook once (configuration) and gives each department only its own page.

```text
shop/                               module example.com/shop
├── cmd/
│   ├── api/                        program 1: HTTP + WebSocket   (composition root, root config)
│   └── worker/                     program 2: outbox relay, message consumer, scheduled job
├── internal/
│   ├── orders/                     business area   facade · http.go (handler, request and response DTO)
│   │                                               events.go (event DTO) · the interfaces it needs
│   ├── inventory/                  business area   facade · sales.go (handler for the incoming event)
│   │   └── internal/stockrules/    private to inventory
│   ├── payments/                   business area   gateway.go (maps the provider to payments' own errors)
│   │   └── internal/provider/      private to payments: the provider's HTTP client and its DTOs
│   ├── kernel/                     shared value types: OrderID, SKU (stock-keeping unit), Cents
│   ├── platform/                   technical packages: env httpapi sqldb ws outbox bus redisbus kafkabus rabbitbus
│   └── queries/ordersummary/       read model: one read-only JOIN
├── migrations/                     0001 … 0004 .sql, embedded in the binary
└── tests/                          fakeprovider (a fake payment provider), integration
```

The arrows between these folders point one way ✅[^lab]:

```text
        cmd/api            cmd/worker            may import any business area; nothing imports them
           │                   │
           ▼                   ▼
   orders   inventory   payments                 know no other business area
           │
           ▼
   kernel    platform/*                          know no business area
```

In the lab's final tree, counting non-test files, only the three `cmd/` packages import more than one business area; `orders` imports `kernel` and three technical packages (`platform/env`, `platform/httpapi`, `platform/sqldb`), and `scripts/check-imports.sh` (a `go list` loop over each package's `Imports`, which leaves `_test.go` files out) confirmed that no business area imports another and that no `kernel` or `platform` package imports a business area ✅[^lab]. The flow test in `tests/integration` imports all three areas from its `_test.go` file, as a test of a whole flow has to.

## 2. Concept architecture

### 2.1 What any layout has to answer

| # | Force | The question behind it |
|---|---|---|
| F1 | Boundaries that a tool enforces | Can orders change inventory's data without going through inventory's rules? |
| F2 | A change stays local | After a change in payments, what has to be rebuilt and re-tested? |
| F3 | A feature can be found | Where do I read everything about "place an order"? |
| F4 | Wire formats are contracts | Does renaming a field of a domain struct change what clients, consumers or a provider see? |
| F5 | One user action, one transaction | Can an order row and a stock change commit or roll back together across two areas? |
| F6 | Each program carries only what it uses | Does the HTTP binary link a Kafka client? |
| F7 | Wrong settings stop the start, not a request | When is a missing variable found? |
| F8 | Tests run in parallel | Can two tests use different settings at the same time? |

### 2.2 The path, option by option

Each option was built as real code and run. "Rejected" means it failed one of the forces in that run, on Go 1.27.4.

| Stage | Option | What it promises | What the lab showed | Verdict |
|---|---|---|---|---|
| 0 | One flat package (`alt/flat`) | Nothing to design | `orders.go` wrote inventory's unexported map: `stock["pen"] = -5`, and `go vet` said nothing, because unexported names are visible to the whole package ✅[^lab]. Every test re-ran after a one-line change in payments ✅[^lab] | Fine for a small program; fails F1 once two areas share it |
| 1 | Folders by technical layer: `models/ repositories/ services/ handlers/` (`alt/layers`) | Familiar from other frameworks | A handler imported the repository and wrote stock directly: status 200, pens in stock −5, the rule in `services` skipped. Adding one field to an inventory type in `models` re-ran 3 of 3 test packages. 4 files in 4 packages name `Order` ✅[^lab] | Rejected: fails F1, F2, F3 |
| 2 | One package per business area, areas import each other freely | Short code: call the function you need | The first two-way call: `import cycle not allowed` ✅[^lab]. The language forbids a package importing itself directly or indirectly ✅[^spec] | Rejected: does not build |
| 3 | One package per business area; each declares the interfaces it needs; `main` wires | Areas cannot depend on each other | Builds. A change in payments re-ran `payments`, `cmd/api` and `tests/integration` and left `orders` cached (3 of 6 test packages) ✅[^lab] | **Chosen** |
| 4 | Area code under `pkg/` instead of `internal/` | "Public packages go in `pkg/`" | A second module imported `example.com/shop/pkg/kernel` and built; the same import of `internal/kernel` failed with `use of internal package … not allowed` ✅[^lab]. The Go project's layout guide keeps the packages that implement a server's logic in `internal/` ✅[^layout] | Rejected for a service: nothing is meant for other modules |
| 5 | Marshal the domain struct directly | No mapping code | A request decoded into `orders.Order` set `ID:999 Total:1 PaymentToken:forged` from the client's JSON ✅[^lab] | Rejected: fails F4, and is a security hole |
| 6 | Carry the transaction in `context` | Shorter signatures | One store that fell back to the pool wrote outside the transaction: a declined order left stock at 3 instead of 10 ✅[^lab] | Kept as a documented alternative; the explicit `*sql.Tx` is the default |
| 7 | Publish the event straight to the broker | One step less than an outbox | A consumer received `order_id=1` for an order that was rolled back; in the other order of the two writes the order was committed and no event existed ✅[^lab] | Rejected for events that must not be lost |
| 8 | One `internal/config` package that composes every area's settings and is imported by the areas | "One place for config" | `import cycle not allowed` ✅[^lab] | Rejected: the composed struct belongs to `main` |
| 9 | A package-level config variable | No parameters to pass | Two parallel tests that set different limits, each waiting 20 ms between setting the variable and using it so that the two overlap: data race, both failed; 10 of 10 runs failed without the race detector ✅[^lab] | Rejected: fails F8 |
| 10 | `os.Getenv` where the value is used | No config code at all | The process started, `GET /healthz` answered 200, the first `POST /pay` answered 500: `PAYMENTS_PROVIDER_URL is not set` ✅[^lab] | Rejected: fails F7 |

### 2.3 What the compiler enforces, and what it does not

Three boundaries cost nothing to keep, because the `go` command refuses the build: a cycle between packages ✅[^spec]; an import of another area's nested `internal/` (`use of internal package example.com/shop/internal/inventory/internal/stockrules not allowed`) ✅[^lab]; an import of `internal/` from another module ✅[^lab].

One boundary is a convention only. A *one-way* import from one business area to another, and a technical package that imports a business area, both built without a word; only the lab's own check reported `RULE 1 BROKEN: internal/orders imports internal/inventory` and `RULE 2 BROKEN: a kernel or platform package imports internal/orders` ✅[^lab]. A team that wants these rules needs such a check in CI (continuous integration), or a linter that does the same.

### 2.4 Who owns what

| Thing | Lives in | Why there |
|---|---|---|
| Business rule, domain type, SQL for the area's tables | The area's package | F1, F3 |
| The interfaces an area needs from others (`StockTaker`, `Authorizer`, `EventRecorder`, `Broadcaster`) | The area that calls them | Go's convention puts an interface with its user, not its implementer ✅[^crc]; it is also what removes the cycle |
| HTTP handler, request DTO, response DTO of one area | The area's package (`orders/http.go`) | The handler is that area's inbound adapter; with it next to the facade, "place an order" reads in one folder (F3) |
| Decoding, size limit, error body shared by every handler | `platform/httpapi` | No business rule in it |
| Mapping of *other* areas' errors to HTTP statuses | `cmd/api` (`statusOf`) | Only a `main` package may import `inventory` and `payments` together |
| WebSocket connections, broker clients, the outbox table code | `platform/ws`, `platform/redisbus`, `platform/kafkabus`, `platform/rabbitbus`, `platform/outbox` | Each holds one library; swapping the broker touched no business area |
| Event DTO | The area that *publishes* it (`orders.PlacedEvent`); each consuming area declares its own struct for the fields it reads (`inventory.orderPlaced`) | A consumer does not import the publisher (F1), and reads only what it uses |
| The provider's request and response structs | `payments/internal/provider` | Nobody else can import them ✅[^lab] |
| Settings | A `Config` struct next to the code that uses them; the composed struct in each `main` | §3.9 |
| Wiring | `cmd/<binary>/main.go` | The composition root |

## 3. How it works

### 3.1 The inner structure, and the reason behind each of its nine parts

The full mechanism, code and measurements of this part are in `service-with-internal-modules.md`. This table gives the *reason* each part exists.

| # there | Decision | The reason, from the options above |
|---|---|---|
| 1 | One package per business area; exported names are its facade | Stage 0 and 1: without a package boundary nothing stops one area from writing another's data |
| 2 | The consumer declares the interface; `main` wires | Stage 2: the only way two areas can cooperate without importing each other |
| 3 | An import cycle is removed with an interface or by moving code down | The build refuses it ✅[^spec] |
| 4 | A small shared kernel | Both areas need `OrderID` and `Cents`; because everything imports it, each change re-tests everything, so it stays small |
| 5 | DTOs apart from domain types | Stage 5; §3.2 extends it to requests, events and providers |
| 6 | A read model for screens that span areas | 6 queries through two facades (the order list once, then one product read per order) against 1 JOIN for the same 5 rows ✅[^lab] |
| 7 | The transaction is passed as `*sql.Tx` | Stage 6: a forgotten parameter does not compile, a forgotten context value compiles and writes outside the transaction ✅[^lab] |
| 8 | Migrations in one embedded folder | One schema history for one database |
| 9 | Unit tests beside the code, flow tests in `tests/integration` | A flow test needs several areas, so it cannot live in one of them |

### 3.2 HTTP in and out: four structs, not one

A request crosses four shapes, and each exists for one reason:

```text
JSON bytes ──▶ CreateRequest ──▶ PlaceInput ──▶ (rules, tables) ──▶ Order ──▶ Response ──▶ JSON bytes
               request DTO       domain input                      domain    response DTO
               what a client     what the facade                   type      what a client
               may send          accepts                                     may see
```

- **Request DTO** lists the only fields a client may set. Binding request data straight onto an internal object is the mass-assignment weakness, and a dedicated input object with only the editable fields is the first listed defence ✅[^owasp]. In the lab the same JSON that forged `ID`, `Total` and `PaymentToken` on `orders.Order` was refused when decoded into `orders.CreateRequest` with unknown fields disallowed: `json: unknown field "ID"` ✅[^lab].
- **Decoding is strict only if asked.** By default `encoding/json` ignores object keys that match no struct field; `Decoder.DisallowUnknownFields` (Go ≥ 1.10) turns that into an error ✅[^json][^lab]. A handler written without it (a lenient variant in the lab's test) accepted `"total_cents":1` and answered 201 ✅[^lab].
- **The body is limited before it is read.** `http.MaxBytesReader` returns an error of type `*http.MaxBytesError` (Go ≥ 1.19) for a read beyond the limit ✅[^http][^lab]; of a 1,048,586-byte body the handler read 257 bytes (limit 256) and answered 413 ✅[^lab].
- **Validation returns every problem at once** and maps to 422 with one entry per field; a malformed body is 400 ✅[^lab]. That follows the definitions: 400 is for a request the server cannot or will not process because of what it perceives as a client error, such as malformed syntax; 422 is for content whose type the server understands and whose syntax is correct, but whose instructions it could not process; 413 is for content larger than the server is willing to process ✅[^rfc9110].
- **Response DTO** keeps the domain's field names and private fields off the wire; `NewResponse(o Order)` is the only mapping.
- **Errors of other areas are mapped where they are all known.** `orders` cannot name `inventory.ErrOutOfStock` (it does not import inventory), so `cmd/api` passes a `statusOf(error)` function into the handler. In the end-to-end run it returned 409 and 402; its other two branches (503 for an unavailable provider, 500 for anything else) are in the code and no run reached them. The handler test shows the 500 case, with the fixed text `internal_error`, through a stand-in function of the same shape ✅[^lab].

Go 1.27 changes what "strict" means. `encoding/json/v2` is a regular package from Go 1.27, and `encoding/json` is now implemented on top of it while keeping its marshaling and unmarshaling behaviour; the release notes add that the exact text of error messages may differ, and that building with `GOEXPERIMENT=nojsonv2` restores the old implementation for now ✅[^go127]. The lab's scripts set no `GOEXPERIMENT`, so its `encoding/json` results come from the v2-backed implementation. It ran five request bodies through both packages; the body with exact field names was accepted in all four columns, and the other four bodies differ ✅[^lab]:

| Body | `encoding/json` `Unmarshal` | `encoding/json` `Decoder` + `DisallowUnknownFields` | `encoding/json/v2` `Unmarshal` | v2 + `RejectUnknownMembers(true)` |
|---|---|---|---|---|
| Unknown field `"admin":true` | accepted | error | accepted | error |
| Names in another case (`"SKU"`, `"QTY"`) | matched | matched | **not matched: fields stay zero, no error** | error |
| `"qty"` twice (2, then 50) | `Qty:50` | `Qty:50` | error | error |
| Text after the value | error | **accepted** (a `Decoder` reads one value and stops) | error | error |

So a v1 `Decoder` needs an explicit check for trailing data (the lab's `httpapi.DecodeJSON` does one), and a move to v2 without `RejectUnknownMembers` turns a wrongly-cased field name into a silent zero. v2 matches names case-sensitively and rejects duplicate names by default, where v1 matches case-insensitively and allows duplicates ✅[^json][^jsonv2]. `go/standard-library/io-and-encoding-json.md` has the wider list of differences between the two packages.

### 3.3 WebSocket: the hub is plumbing, the message is the area's

A WebSocket is one long-lived connection over which the server can send at any time. Three decisions:

1. **Library.** The standard library has no WebSocket server. `github.com/coder/websocket` v1.8.16 was chosen: its README lists zero dependencies, `context.Context` support and concurrent writes, and says the Coder company maintains it ✅[^ws-repo]. `github.com/gorilla/websocket` is the long-standing alternative: its README calls the package API stable ✅[^gorilla], and coder/websocket's own comparison lists "mature and widely used" as its advantage and calls `golang.org/x/net/websocket` deprecated ✅[^ws-repo].
2. **Placement.** The hub (the set of open connections) lives in `platform/ws`. `orders` declares `Broadcaster interface { Broadcast(msg []byte) }`, builds its own message DTO and calls it after the commit. The hub never learns what an order is.
3. **A slow client must not slow the business.** With a hub that wrote to each connection in turn, holding one lock and setting no deadline on a write, one client that never read stopped broadcast number 41 of 64 KiB messages (KiB: kibibyte, 1,024 bytes) for more than 1 s, and `PlaceOrder` did not return within 2 s although its transaction was committed. With one buffered channel of 8 messages per client and "full buffer means disconnect", 300 broadcasts took at most 90 µs each, the slow client was dropped at broadcast 51, and `PlaceOrder` returned in 2 ms (one run) ✅[^lab].

Shutdown needs a second step. `http.Server.Shutdown` does not close and does not wait for hijacked connections such as WebSockets ✅[^http]. In the lab it returned nil after 20 µs with 2 WebSocket clients still connected, and each still received a message sent afterwards; `hub.Shutdown` then closed them with status 1001 ✅[^lab], the code for an endpoint that is going away ✅[^rfc6455].

A hub in memory reaches only the clients of its own process: a client on a second replica received 0 messages, and 1 after the announcement went through a Redis Pub/Sub channel that every replica subscribes to ✅[^lab]. That fan-out may lose messages (§3.5), which is acceptable for a live notice and not for an event.

### 3.4 Events out: why not just publish

Publishing to a broker inside the business function is a **dual write**: one operation writes to two systems, and a failure of either leaves them disagreeing ✅[^outbox-aws]. Both orders of the two writes failed in the lab, as stage 7 of §2.2 records ✅[^lab]: publishing before the commit delivered an event for an order that was then rolled back, and committing before the publish left an order with no event when the broker could not be reached. `service-messaging-and-outbox.md` has the table of both runs.

The **transactional outbox** removes the second system from the business transaction: the event is stored in the database as part of the transaction that updates the business rows, and a separate process sends it to the broker ✅[^outbox-ms]. In the lab `orders` declares `EventRecorder` (one method that takes the `*sql.Tx`), `platform/outbox` inserts the row, and a declined order left `orders=0 outbox=0` while an accepted one left `orders=1 outbox=1` ✅[^lab].

The **relay** (in `cmd/worker`) selects unsent rows with `FOR UPDATE SKIP LOCKED`, publishes each, marks it sent and commits. `SKIP LOCKED` skips rows another transaction has locked, which the PostgreSQL manual describes as suited to several consumers of a queue-like table ✅[^pg-select]. The relay can publish a message more than once, so the consumer must be idempotent ✅[^outbox-ms]: killed between "publish" and "mark as sent", the lab's relay left `outbox_unsent=1` with 1 entry already in the stream, and the next relay published the same event again (2 entries) ✅[^lab].

### 3.5 Events in: the consumer is one more inbound adapter

A consumer is to a message what a handler is to an HTTP request: decode a DTO, validate, call a facade. `inventory.HandleOrderPlaced` decodes into inventory's own `orderPlaced` struct (three fields of the seven the publisher sends) and calls `RecordSale`. The loop that reads from the broker is in a technical package; the process is `cmd/worker`.

Two rules make it correct on every broker:

- **Acknowledge after the database commit.** If the consumer saves its position first and then processes, a crash loses the message (at most once); if it processes first and then saves its position, a crash repeats it (at least once) ✅[^kafka-design].
- **Make the handler idempotent.** Record the IDs of processed messages in the database, for example in a `PROCESSED_MESSAGES` table ✅[^idem-ms]. `RecordSale` inserts `(consumer, event_id)` with `ON CONFLICT DO NOTHING` and changes `sales` only if the insert added a row, both in one transaction. A consumer without that table counted 2 pens for a 1-pen order after the relay's duplicate; with it, 1 ✅[^lab].

The same crash on three brokers (3 events; the consumer process is killed after the database commit of the first and before the acknowledgement; then it is started again under the same consumer name; one run each on one node) ✅[^lab]:

| | Redis 8.12.0 Stream + consumer group | Apache Kafka 4.4.0 | RabbitMQ 4.4.2 |
|---|---|---|---|
| What "acknowledge" is | `XACK` per entry | Commit of the group's offset | `basic.ack` per delivery |
| Broker's view after the kill | `XPENDING`: 3 entries pending, all owned by consumer `worker-1` (read in a rerun of this step) | `CURRENT-OFFSET -` (no offset committed yet), `LOG-END-OFFSET 3` | `messages_ready 3`, `messages_unacknowledged 0` |
| Delivered after restart | all 3, read from that pending list; the lab's adapter marks every entry it reads that way as a redelivery (Redis itself sends no such flag) | offsets 0, 1, 2 (no redelivery flag exists) | 3; only the first has the broker's `redelivered=true` |
| First event applied twice? | no (`applied=false`) | no | no |
| End state | `units_sold(pen)=3 processed_events=3` | same | same |

The Kafka column depends on one client setting. No offset had been committed when the consumer was killed, so the restart was a group without a committed offset, and where such a group starts is the client's choice. The lab's franz-go client is set to the start of the partition with `ConsumeResetOffset(kgo.NewOffset().AtStart())`, which the package documents as the equivalent of `auto.offset.reset=earliest` and which also sets the start offset when none is given ✅[^kgo]. In the Kafka consumer configuration the default of `auto.offset.reset`, the setting for a group with no initial offset, is `latest` ✅[^kafka-config]; by that definition a client left on the default would have started at offset 3 and received none of the three records. That case was not run.

The official descriptions match what ran: a Redis consumer group keeps every entry delivered but not acknowledged as pending, and a read with an ID other than `>` returns the consumer's own pending history ✅[^redis-streams]; RabbitMQ requeues any delivery that was not acknowledged when the channel or connection closes, flags redeliveries, and tells consumers to be prepared for them ✅[^rabbit-confirms]; in Kafka the consumer controls its position, and the Java client's `enable.auto.commit` defaults to `true` with a 5-second interval ✅[^kafka-design][^kafka-config], which is "save the position on a timer", so the lab's client turns auto-commit off (franz-go: `DisableAutoCommit`, then `CommitRecords` after the handler; its own default interval is also 5 s) ✅[^kgo].

Redis Pub/Sub is not in that table because it is not a queue: delivery is at most once, and a message sent while the subscriber is disconnected is lost ✅[^redis-pubsub]. The lab published 10 messages with the subscriber away for 5: `PUBLISH` returned 0 receivers five times, 5 were lost; the same 10 through a Stream with a consumer group lost 0 ✅[^lab].

### 3.6 An external API: a client the rest of the service cannot see

`payments` talks to a card provider. The provider's URL paths, JSON field names (`amount_minor`), status codes and error codes are *its* contract, so they stay in `payments/internal/provider`; `payments.Gateway` translates to the area's own vocabulary. Four behaviours: the first three ran against the lab's fake provider served by an `httptest` server, and the fourth is a build ✅[^lab]:

| Behaviour | Run | Result |
|---|---|---|
| Own DTOs, own errors | Provider answers 402 `card_declined` | Caller sees `payments.ErrDeclined`; the provider's code is not in the message; 1 call (a 402 is not retried) |
| Deadline | Provider answers after 300 ms, `PAYMENTS_TIMEOUT=100ms` | Returned after 100 ms with an error that `errors.Is` matches to `payments.ErrUnavailable`; its text ends with `context deadline exceeded` |
| Retry only with an idempotency key | Provider makes the charge, then answers 503 once | With a key, which the fake provider is written to recognise: 2 calls, 1 charge. Retrying without a key: 2 calls, **2 charges**. No key and no retry: 1 call, 1 charge, an error |
| Privacy of the client | `orders` imports `payments/internal/provider` | `use of internal package … not allowed` |

One payment provider's API reference defines an idempotency key as a unique value the client generates so that the server can recognise retries of the same request ✅[^stripe]; an IETF (Internet Engineering Task Force) Internet-Draft defines an `Idempotency-Key` header for making `POST` and `PATCH` fault-tolerant and recommends a UUID (universally unique identifier) or a similar random value ✅[^idem-draft]. The lab's key is `crypto/rand.Text()` (Go ≥ 1.24), 26 characters ✅[^lab].

Where the call sits matters. Inside the order's transaction, 6 orders for one product against a pool of 2 connections and a 200 ms provider took 1.22 s and waited 2.04 s in total for a connection; with the provider called before the transaction, 210 ms and 20 ms (one run) ✅[^lab]. The explanation comes from reading the code, not from a separate measurement: `PlaceOrder` lowers the stock (an `UPDATE` of that product's row) before it calls the provider, so each transaction keeps its connection, and the lock on that row, for the whole call; 1.22 s is about six 200 ms calls one after another. The price of calling first is that a failed transaction afterwards needs a refund, so the choice is a business one.

### 3.7 Jobs and a second binary

A second program is a second folder under `cmd/` that imports the same `internal/` packages. It is worth having when work has no HTTP request to belong to: the outbox relay, the message consumer, a timer. In the lab `cmd/worker` takes `WORKER_ROLES=relay,consumer,jobs`, so one deployment can run all roles or scale them apart ✅[^lab].

The split also keeps each binary small in what it links: `cmd/api` links the WebSocket library and the PostgreSQL driver and no broker client; `cmd/worker` links the three broker clients and no WebSocket library; `internal/orders` depends on no third-party package at all ✅[^lab].

A scheduled job is a ticker in `cmd/worker` that calls a facade (`inventory.LowStock`), stopped by the same signal as everything else: 5 runs at a 200 ms interval, then exit status 0 on `SIGTERM` ✅[^lab]. With two replicas each ticker fires, so a job that must run once needs a lock or a schedule held outside the process; `postgresql/advisory-locks.md` covers one way.

### 3.8 Other use cases, placed by the same rule

The rule: *who starts the conversation?* If the outside world does, it is an inbound adapter that calls a facade. If the service does, the business area declares what it needs and a technical package provides it.

WebSocket seems to break the rule because it is both at once; the lab splits it along the rule into an HTTP handler that accepts the connection and an interface for pushing (`service-transports-and-integrations.md`, §1). A read that spans areas is the other special case: `queries/ordersummary` imports no business area and reads their tables with one SQL statement, which is why invariant I6 below speaks of writes only ✅[^lab].

| Use case | Where it goes | Who declares the interface | Evidence or pointer |
|---|---|---|---|
| HTTP endpoint | Handler and DTOs in the area's package; shared decoding in `platform/httpapi` | The handler declares what it needs from the facade (`orders.Placer`) | Lab, §3.2 |
| gRPC (remote procedure calls over HTTP/2) endpoint | Generated code in its own package; the server type is an inbound adapter next to the facade, registered in `cmd/api` | Same as HTTP | Not run here; `go/ecosystem/grpc-and-protobuf-services.md` |
| WebSocket push | `platform/ws` | The announcing area (`orders.Broadcaster`) | Lab, §3.3 |
| Event published | `platform/outbox` + a relay in `cmd/worker` | The publishing area (`orders.EventRecorder`) | Lab, §3.4 |
| Event consumed | Handler in the consuming area; broker loop in `platform/<broker>bus`; process `cmd/worker` | None: the adapter calls a facade | Lab, §3.5 |
| External API | `<area>/internal/<provider>` + a gateway in the area | The caller of the area (`orders.Authorizer`) | Lab, §3.6 |
| Scheduled job | Ticker in `cmd/worker` calling a facade | None | Lab, §3.7 |
| Cache | A technical package (for example `platform/rediscache`) | The area that reads through it | Not run here; same shape as the external API |
| Health checks, graceful shutdown | `cmd/api` | None | `GET /healthz` and exit status 0 on `SIGTERM` in the lab; `go/best-practices/services-and-operations.md` (`GB-O6`, `GB-O7`) |
| Admin command | Another `cmd/<name>` sharing `internal/` | None | `cmd/shopdemo` (`seed`, `state`, `clear-sales`); `go/standard-library/command-line-programs.md` |
| Schema changes | `migrations/` | None | `service-with-internal-modules.md` §8 |

### 3.9 Configuration: every value has one owner, and `main` reads the environment once

The twelve-factor methodology defines config as everything likely to vary between deploys and stores it in environment variables ✅[^12factor]. Go's standard library gives the raw access: `os.Getenv` returns an empty string for an unset variable, and `os.LookupEnv` (Go ≥ 1.5) also reports whether the variable is present ✅[^os]. What to build on top is a design choice; the lab compared five designs.

**The chosen design.** Each owner (a business area or a technical package) declares a small `Config` struct and a `LoadConfig(r *env.Reader) Config` next to the code that uses it. Each `main` has a root struct with one field per owner and loads them all through one lookup function. In `cmd/api` that root struct has five fields (`HTTP`, `Database`, `WS`, `Orders`, `Payments`), and `loadConfig` fills each with the owner's `LoadConfig(r.Sub("<PREFIX>_"))` and returns `r.Err()`; `service-configuration.md` has the code.

What that bought, measured ✅[^lab]:

- **Every problem in one message, before anything listens.** With one variable missing and two malformed, the built `api` binary printed three lines (`DATABASE_URL: required, but not set`, `PAYMENTS_PROVIDER_URL: not an absolute http(s) URL`, `PAYMENTS_TIMEOUT: not a duration such as 500ms or 2s: "2sec"`) and exited with status 1 after 4 ms in each of 5 runs. `errors.Join` (Go ≥ 1.20) builds the one error ✅[^errors].
- **Each binary demands only its own variables.** `cmd/worker` with `BUS_KIND=kafka` asked for `KAFKA_BROKERS` and for nothing of HTTP or payments.
- **Tests in parallel.** `lookup` is a function, so a test passes a map; three subtests with three values of `HTTP_ADDR` passed under the race detector. `t.Setenv` cannot do that: it changes the whole process and cannot be used in parallel tests ✅[^testing], and the lab's test panicked in either order of the two calls.
- **Secrets that cannot be printed by accident.** §6.3 has the counts.

**The other ways.**

| Way | What it is | What it cost |
|---|---|---|
| Package-level variable (`var C Config`) | Any code reads `config.C` | Stage 9 above. Google's Go guidance tells libraries not to force clients onto APIs that rely on global state and to pass dependencies explicitly ✅[^google-bp] |
| `os.Getenv` at the point of use | No config code | Stage 10 above: found on the first request, not at start |
| One `internal/config` package imported by all | "One class that holds every variable" | Either it imports the areas to compose their structs (cycle, stage 8), or it declares every area's settings itself, and then every area depends on every other area's settings |
| A library | Struct tags describe the variables | `github.com/caarlos0/env/v11` v11.4.2 gave the same shape: nested structs with an `envPrefix`, a map in place of the environment, one aggregate error holding 3 problems ✅[^lab]. Its parse errors named the Go field (`MaxBodyBytes`), not the variable, and a plain `string` key printed in full with `%+v` ✅[^lab] |
| Files plus environment | A file of defaults, variables override | Not run. `github.com/spf13/viper` merges, in order, explicit sets, flags, environment variables, config files, a key/value store and defaults ✅[^viper] |

Compared with the usual first sketch, "one config object that reads every variable and that every service queries", the chosen design keeps three things (read once, typed and validated before the service accepts work, every variable in exactly one group named after its owner) and reverses one: nothing below `main` queries a shared object. Each owner declares and validates its own group, `main` pushes the finished struct into the owner's constructor, and the composed struct is imported by nobody.

Twelve-factor's warning against grouping is about something else: bundling values into named environments (`development`, `staging`, `production`), which it says does not scale; variables are to stay independent of each other and managed per deploy ✅[^12factor]. Grouping by *owner in code* keeps that: each variable is still set on its own.

The language-neutral case for failing at startup is in `operations/config-at-startup.md`.

## 4. Worked examples

### 4.1 One order through every folder and both binaries

Seven actors. LOCAL means inside one process; NETWORK means a socket to another process.

- **Client** — its job: asks for an order and listens for live notices, via HTTP and one WebSocket connection.
- **`cmd/api` process** — its job: turns the request into a call of the orders facade and answers, via `orders.CreateHandler`.
- **Payment provider** (in the lab the fake provider of `tests/fakeprovider`, served on `127.0.0.1:9090`) — its job: approves or declines an amount, via `POST /v1/charges`.
- **PostgreSQL** — its job: stores the order, the stock, the outbox row, the sales count, via SQL.
- **`cmd/worker` relay** — its job: moves outbox rows to the broker, via a poll every `WORKER_RELAY_INTERVAL`.
- **Broker** (Redis Stream `orders.placed` in this run) — its job: keeps the event until a consumer acknowledges it.
- **`cmd/worker` consumer** — its job: turns each event into a call of the inventory facade, via `inventory.HandleOrderPlaced`.

```text
Client ──HTTP POST /orders──▶ cmd/api ──SQL──▶ PostgreSQL ◀──SQL── cmd/worker relay ──XADD──▶ Redis Stream
   ▲                            │  │                    ▲                                        │
   └──── WebSocket message ─────┘  └─HTTP──▶ provider   └────SQL──── cmd/worker consumer ◀─XREADGROUP
```

1. **Client → `cmd/api`** (NETWORK, HTTP): `POST /orders` with `{"sku":"pen","qty":2,"unit_cents":150}`.
2. **`cmd/api`, in `orders/http.go` + `platform/httpapi`** (LOCAL): limits the body, decodes it into `orders.CreateRequest`, validates it against `orders.Config`, maps it to `orders.PlaceInput`.
3. **`cmd/api`, in `orders/orders.go`** (LOCAL, then NETWORK to PostgreSQL): `PlaceOrder` opens a transaction and inserts the order row.
4. **Same transaction, through `orders.StockTaker` into `inventory`**: lowers the stock of `pen` by 2, passing the `*sql.Tx`.
5. **`cmd/api`, through `orders.Authorizer` into `payments` → `payments/internal/provider`** (NETWORK, HTTP): `POST /v1/charges` with an `Idempotency-Key` header; the provider approves 300.
6. **Same transaction, through `orders.EventRecorder` into `platform/outbox`**: inserts the event row; the transaction commits.
7. **`cmd/api`, through `orders.Broadcaster` into `platform/ws`** (LOCAL, then NETWORK): the hub queues `{"type":"order_placed","order_id":1,"sku":"pen","qty":2}` for each connected client.
8. **`cmd/api` → Client** (NETWORK): `201` with `{"id":1,"sku":"pen","qty":2,"total_cents":300}`, built by `orders.NewResponse`.
9. **`cmd/worker` relay** (NETWORK to PostgreSQL, then to Redis): reads the unsent row, publishes it to the stream, marks it sent.
10. **`cmd/worker` consumer → `inventory`** (NETWORK from Redis, LOCAL call, NETWORK to PostgreSQL): `HandleOrderPlaced` records the event ID and adds 2 to the sales of `pen` in one transaction, then acknowledges the entry.

What the run printed ✅[^lab]: the 201 body and the WebSocket message as quoted; `state: orders=1 outbox_unsent=0 outbox_sent=1 units_sold(pen)=2 processed_events=1`; three further requests answered `402 {"error":"payment_declined"}` (7 pens, over the provider's limit), `409 {"error":"out_of_stock"}` (20 pens) and `422` with one field error (0 pens), and left the state unchanged; both processes exited with status 0 on `SIGTERM`; the API's one log line showed `"URL":"[REDACTED]"` and `"APIKey":"[REDACTED]"`.

### 4.2 The relay dies between "publish" and "mark as sent"

1 order placed: `outbox_unsent=1`, stream empty. The relay publishes and is killed (exit status 137): `outbox_unsent=1`, stream 1 entry. A new relay publishes the row again and marks it: `outbox_sent=1`, stream **2 entries** for one order. A consumer group that counts every delivery ends with `units_sold(pen)=2`; the group whose handler records event IDs applies the first (`applied=true`), skips the second (`applied=false`) and ends with `units_sold(pen)=1 processed_events=1` ✅[^lab].

## 5. Reference & invariants

### 5.1 Invariants of the layout

| # | Invariant | Kept by |
|---|---|---|
| I1 | A business area imports no other business area | Convention + a `go list` check (the compiler allows a one-way import ✅[^lab]) |
| I2 | `kernel` and `platform/*` import no business area | Same check |
| I3 | Outside test files, only `cmd/*` packages import several areas | Review, and the import listing of the lab's run S0. I1 and I2 do not imply it: a package that is neither an area nor `kernel` nor `platform` (a read model, for example) could import two areas, and the lab's check would not report it |
| I4 | An area's private helpers and its provider client sit in a nested `internal/` | The `go` command ✅[^lab] |
| I5 | No domain type is decoded from or encoded to a wire format | Review; DTO tests with golden files |
| I6 | A write to another area's tables goes through that area's facade, inside the caller's `*sql.Tx` | Review; the facade's signature |
| I7 | An event leaves the service only through the outbox | Review |
| I8 | A consumer acknowledges after its database commit, and its handler is idempotent | Review; a kill test such as §4.2 |
| I9 | The environment is read in `main` only, once | `grep -r "os.Getenv\|os.LookupEnv" internal/` prints nothing |
| I10 | A secret is a type that redacts itself | The type; a printing test |

### 5.2 The lab's variables, by owner

| Prefix | Owner (package that declares the struct) | Variables | Read by |
|---|---|---|---|
| `HTTP_` | `platform/httpapi` | `ADDR`, `MAX_BODY_BYTES`, `READ_HEADER_TIMEOUT`, `SHUTDOWN_TIMEOUT` | `cmd/api` |
| `DATABASE_` | `platform/sqldb` | `URL` (secret, required), `MAX_OPEN_CONNS` | both |
| `WS_` | `platform/ws` | `SEND_BUFFER`, `WRITE_TIMEOUT` | `cmd/api` |
| `ORDERS_` | `orders` | `MAX_QTY` | `cmd/api` |
| `PAYMENTS_` | `payments` | `PROVIDER_URL` (required), `API_KEY` (secret, required), `TIMEOUT`, `ATTEMPTS` | `cmd/api` |
| `WORKER_` | `cmd/worker` | `NAME`, `ROLES`, `GROUP`, `RELAY_INTERVAL`, `JOB_INTERVAL`, `LOW_STOCK` | `cmd/worker` |
| `BUS_KIND`, then `REDIS_`, `KAFKA_` or `RABBITMQ_` | `cmd/worker`, then the chosen `platform/<broker>bus` | `REDIS_ADDR`, `REDIS_BLOCK`; `KAFKA_BROKERS`, `KAFKA_SESSION_TIMEOUT`; `RABBITMQ_URL` (secret) | `cmd/worker` |

### 5.3 Standard-library calls used, and the Go release each needs

From the `api/go1.*.txt` files of the Go 1.27.4 toolchain ✅[^lab]:

| Call | Since | Used for |
|---|---|---|
| `http.MaxBytesReader` / `*http.MaxBytesError` | Go 1.0 / 1.19 | Body limit and its 413 |
| `(*json.Decoder).DisallowUnknownFields` | Go 1.10 | Strict request DTO |
| `encoding/json/v2` | Go 1.27 | Compared only; the lab's handler uses `encoding/json` |
| `(*http.Server).Shutdown` / `RegisterOnShutdown` | Go 1.8 / 1.9 | Stop accepting; hook for other protocols |
| `signal.NotifyContext` | Go 1.16 | One context cancelled by `SIGTERM` |
| `os.LookupEnv` | Go 1.5 | Present-but-empty against unset |
| `errors.Join` | Go 1.20 | All configuration problems in one error |
| `slog.LogValuer` | Go 1.21 | A secret redacts itself in logs |
| `(*testing.T).Setenv` | Go 1.17 | Shown as the thing a fake lookup replaces |
| `crypto/rand.Text` | Go 1.24 | Event IDs and idempotency keys |
| `(*sync.WaitGroup).Go` | Go 1.25 | Goroutines in the lab driver |

### 5.4 Delivery guarantees at a glance

| Channel | Guarantee | Source |
|---|---|---|
| In-process WebSocket hub | None across a disconnect (the hub keeps no history: read from its code, not run); none across replicas (run) | ✅[^lab] |
| Redis Pub/Sub | At most once | ✅[^redis-pubsub] |
| Redis Stream + consumer group, acknowledged after the commit; the restarted consumer reads its own pending entries first | At least once | ✅[^redis-streams][^lab] |
| Kafka, offset committed after the commit; a group with no committed offset starts at the oldest record (§3.5) | At least once | ✅[^kafka-design][^lab] |
| RabbitMQ durable queue, manual acknowledgement after the commit | At least once | ✅[^rabbit-confirms][^lab] |
| Outbox + relay | At least once from the database to the broker | ✅[^outbox-ms][^lab] |

"At most once" and "at least once" are the terms of Kafka's design documentation and of the Redis Pub/Sub page ✅[^kafka-design][^redis-pubsub]. The RabbitMQ guide describes the same behaviour without the term: a delivery that was not acknowledged is requeued when the channel or connection closes, so consumers must expect redeliveries ✅[^rabbit-confirms].

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 What the chosen layout costs

| Choice | Gain | Cost |
|---|---|---|
| One package per area + interfaces + wiring in `main` | F1 to F3; a payments change left `orders` tests cached ✅[^lab] | More small interfaces; `main` grows with every dependency; one boundary rule needs its own CI check |
| Four structs per endpoint | F4; forged fields refused ✅[^lab] | Mapping code for every endpoint |
| Outbox + relay + idempotent consumer | No lost and no phantom event ✅[^lab] | Two tables, a second process, events arrive later (the relay's poll interval) and can arrive twice |
| Handler and DTOs inside the area package | The feature reads in one folder | The area depends on `net/http` (the lab's `orders` does ✅[^lab]). A team that wants the area free of transport code moves `http.go` to `internal/orders/ordershttp` at the price of exporting more of the facade |
| Root config per binary | No cycle; each binary asks only for its variables ✅[^lab] | The same prefix is written in two `main` packages when both use an owner |
| A second binary | Each links only its clients ✅[^lab]; roles scale apart | Two deployments to version together |
| Hexagonal vocabulary (ports and adapters) | A shared name for "the outside drives it" and "it drives the outside": Cockburn calls the two kinds of actors primary and secondary, and their adapters driving and driven ✅[^hex] | None in code: Go needs no `ports/` or `adapters/` folder for it. `software-design/architecture-styles/hexagonal-architecture.md` has the style itself |

### 6.2 Misconceptions the lab corrected

| Belief | What ran |
|---|---|
| "Put each module in its own Go module" | One `go.mod` held everything. Separate `go.mod` files are for code released on separate schedules (`project-layout-and-wiring.md`) |
| "The compiler keeps the areas apart" | Only cycles and `internal/`. A one-way import between areas built ✅[^lab] |
| "`Shutdown` closes everything" | It left 2 WebSocket connections open and they kept receiving ✅[^lab][^http] |
| "`DisallowUnknownFields` makes decoding strict" | A `Decoder` still accepted text after the first value, a field named in another case, and the same field twice ✅[^lab] |
| "`redelivered=true` means it was processed before" | After the Redis consumer was killed, all 3 entries came back marked as redelivered, although 2 had never reached the handler. On Redis the mark is the lab adapter's (it sets it on whatever it reads from its pending list); on RabbitMQ the broker's own flag was set on the first delivery only. Either way it means "delivered before", not "handled" ✅[^lab] |
| "A broker gives exactly once" | On all three brokers the first event was delivered twice after the kill; the handler's table made the effect happen once ✅[^lab] |
| "A `String()` method hides a secret" | See §6.3 |
| "Retry failed calls" | The retry without an idempotency key charged twice ✅[^lab] |
| "Twelve-factor forbids grouping variables" | It rejects named environments, not owners ✅[^12factor] |

### 6.3 A secret type: which printing paths leak

The lab wrapped the string `hunter2` in three ways and printed each through 13 paths (seven `fmt` verbs, a struct that holds it with `%+v` and `%#v`, `fmt.Errorf`, `json.Marshal`, and `log/slog` with its text and JSON handlers). A `string`-based type with a `String` method leaked on 7 paths, a struct with a `string` field and a `String` method on 5, and a struct that keeps the value behind a pointer and has `String`, `GoString`, `LogValue` and `MarshalText` on none ✅[^lab]. The reasons are documented: `String` is used for the verbs valid for strings, `%#v` uses `GoString`, and `fmt` does not invoke formatting methods on unexported struct fields ✅[^fmt]; a value that implements `slog.LogValuer` (Go ≥ 1.21) is logged as what `LogValue` returns ✅[^slog]. The pointer covers what the methods cannot: a path that ignores them prints an address. `service-configuration.md` lists the paths per type.

### 6.4 What was not tested

- Kafka and RabbitMQ each got one run per claim on one node: no broker restart, no rebalance between two live consumers, no ordering across partitions, no timing, and no Kafka client that starts a new group at the latest offset.
- Taking over another consumer's pending entries (`XAUTOCLAIM` in Redis, added in Redis 6.2 ✅[^redis-streams]), Kafka transactions and RabbitMQ quorum queues were read, not run.
- RabbitMQ's publisher confirms are used by the lab's adapter but were not tested against a failing broker; the manual says a persistent message routed to a durable queue is confirmed after it is persisted to disk ✅[^rabbit-confirms].
- gRPC, a cache and file-based configuration have a row in §3.8 or §3.9 and no run here.
- Timing numbers (WebSocket, pool, start-up) are single runs on one laptop inside Docker; they show the order of magnitude, not a benchmark.

## References
- `research/go/go-service-structure-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64) with PostgreSQL 17.12, Redis 8.12.0, Apache Kafka 4.4.0 and RabbitMQ 4.4.2 on an internal Docker network: module `shop/` (the final layout), `alt/` (the rejected options), and the outputs `out/run-structure.txt` (S0–S9: imports, cycle, `internal/`, flat, layers, test cache, `pkg/`, root config), `out/run-edges.txt` (E1–E9: handler and DTOs, JSON v1 and v2, provider client, configuration, secrets, global variable, `t.Setenv`, lazy `os.Getenv`, `caarlos0/env`), `out/run-db.txt` (D1–D9: transaction, WebSocket, dual write and outbox, Redis Pub/Sub and Streams, relay and consumer kills, the end-to-end run, job, pool), `out/run-brokers.txt` (K1–K2, R1–R2), `out/review-rerun.txt` (D6 run again with `XPENDING` read from `redis-cli` after the kill) and `out/godoc.txt` (standard-library documentation and the release that added each symbol). [^lab]
- [Organizing a Go module](https://go.dev/doc/modules/layout) — Go team, living. Rank 1. Backs: a server's packages in `internal/`, commands in `cmd/`, no `pkg/`. [^layout]
- [The Go Programming Language Specification](https://go.dev/ref/spec) — Go team, language version go1.27. Rank 1. Backs: §Import declarations (a package may not import itself directly or indirectly). [^spec]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `encoding/json/v2` available; `encoding/json` backed by the v2 implementation with its behaviour preserved. [^go127]
- [Package encoding/json](https://pkg.go.dev/encoding/json) — Go team, Go 1.27. Rank 1. Backs: unknown keys ignored by default, `DisallowUnknownFields`, the v1 and v2 differences (case, duplicate names). [^json]
- [Package encoding/json/v2](https://pkg.go.dev/encoding/json/v2) — Go team, Go 1.27. Rank 1. Backs: case-sensitive matching, unknown members ignored unless `RejectUnknownMembers`, duplicate names rejected. [^jsonv2]
- [Package net/http](https://pkg.go.dev/net/http) — Go team, Go 1.27. Rank 1. Backs: `MaxBytesReader` and `MaxBytesError`; `Server.Shutdown` and hijacked connections. [^http]
- [Package fmt](https://pkg.go.dev/fmt) — Go team, Go 1.27. Rank 1. Backs: `String` and `GoString`, no formatting methods on unexported fields. [^fmt]
- [Package log/slog](https://pkg.go.dev/log/slog) — Go team, Go 1.27. Rank 1. Backs: `LogValuer`. [^slog]
- [Package testing](https://pkg.go.dev/testing) — Go team, Go 1.27. Rank 1. Backs: `T.Setenv` cannot be used in parallel tests. [^testing]
- [Package os](https://pkg.go.dev/os) — Go team, Go 1.27. Rank 1. Backs: `Getenv` and `LookupEnv`. [^os]
- [Package errors](https://pkg.go.dev/errors) — Go team, Go 1.27. Rank 1. Backs: `Join`. [^errors]
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110) — IETF, 2022. Rank 1. Backs: §15.5.1 (400), §15.5.14 (413) and §15.5.21 (422). [^rfc9110]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — IETF, 2011. Rank 1. Backs: §7.4.1, status code 1001. [^rfc6455]
- [coder/websocket](https://github.com/coder/websocket) — Coder, living. Rank 1. Backs: the library's features, its maintainer, its comparison with gorilla/websocket and `golang.org/x/net/websocket`. [^ws-repo]
- [gorilla/websocket](https://github.com/gorilla/websocket) — Gorilla project, living. Rank 1. Backs: its README's status statement. [^gorilla]
- [PostgreSQL 17 documentation: SELECT](https://www.postgresql.org/docs/17/sql-select.html) — PostgreSQL Global Development Group, PostgreSQL 17. Rank 1. Backs: §The Locking Clause, `SKIP LOCKED`. [^pg-select]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: at-most-once delivery. [^redis-pubsub]
- [Redis Streams](https://redis.io/docs/latest/develop/data-types/streams/) — Redis, living. Rank 1. Backs: consumer groups, pending entries, the `>` ID, `XAUTOCLAIM`. [^redis-streams]
- [Apache Kafka 4.4 documentation: Design](https://kafka.apache.org/44/design/design/) — Apache Software Foundation, Kafka 4.4. Rank 1. Backs: §Message Delivery Semantics. [^kafka-design]
- [Apache Kafka 4.4 documentation: Consumer Configs](https://kafka.apache.org/44/configuration/consumer-configs/) — Apache Software Foundation, Kafka 4.4. Rank 1. Backs: `enable.auto.commit`, `auto.commit.interval.ms` and `auto.offset.reset` defaults. [^kafka-config]
- [Package kgo](https://pkg.go.dev/github.com/twmb/franz-go/pkg/kgo) — franz-go authors, v1.22.4. Rank 1. Backs: `DisableAutoCommit`, `CommitRecords`, the 5 s default, `ConsumeResetOffset` and the start offset. [^kgo]
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms) — RabbitMQ, RabbitMQ 4.4. Rank 1. Backs: requeue of unacknowledged deliveries, the redelivery flag, publisher confirms. [^rabbit-confirms]
- [The Twelve-Factor App: III. Config](https://12factor.net/config) — Adam Wiggins, last updated 2017. Rank 1. Backs: config in environment variables; no named environments. [^12factor]
- [Transactional outbox pattern](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html) — AWS Prescriptive Guidance, living. Rank 1. Backs: the definition of a dual write. [^outbox-aws]
- [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/) — Alistair Cockburn, 2005. Rank 1. Backs: primary and secondary actors, driving and driven adapters. [^hex]
- [Idempotent requests](https://docs.stripe.com/api/idempotent_requests) — Stripe API reference, living. Rank 1. Backs: what an idempotency key is, as one provider defines it. [^stripe]
- [spf13/viper](https://github.com/spf13/viper) — Viper authors, living. Rank 1. Backs: its precedence order. [^viper]
- [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) — IETF HTTPAPI working group, Internet-Draft 09, 2026 (not an RFC). Rank 2. Backs: purpose of the header, key uniqueness. [^idem-draft]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: §Interfaces. [^crc]
- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) — Chris Richardson, living. Rank 3. Backs: the solution, the relay, duplicates. [^outbox-ms]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, living. Rank 3. Backs: recording processed message IDs. [^idem-ms]
- [Mass Assignment Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html) — OWASP (Open Worldwide Application Security Project), living. Rank 3. Backs: the weakness and DTOs as a defence. [^owasp]
- [Go Style Best Practices](https://google.github.io/styleguide/go/best-practices) — Google, living. Rank 4. Backs: §Global state. [^google-bp]

## Related
- `go/packages-modules/service-with-internal-modules.md` — the inner structure in full: facades, interfaces, cycles, kernel, read model, transactions, migrations, tests.
- `go/packages-modules/service-transports-and-integrations.md` — HTTP, WebSocket, external API and jobs, with the code.
- `go/packages-modules/service-messaging-and-outbox.md` — events out and in, with the code and the three brokers.
- `go/packages-modules/service-configuration.md` — the configuration steps.
- `go/packages-modules/project-layout-and-wiring.md` — official layouts for every kind of project, and `main` → `run`.
- `operations/config-at-startup.md` — why configuration fails at startup, in any language.
- `postgresql/queues-and-events.md` — `SKIP LOCKED`, outbox and inbox on the database side.
- `software-design/architecture-styles/hexagonal-architecture.md` and `software-design/ddd/bounded-contexts.md` — the same ideas without Go.
