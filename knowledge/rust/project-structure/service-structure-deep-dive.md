---
schema: deep-dive/v1
topic: rust/project-structure
status: verified
applies-to: ["Rust and Cargo 1.100.1, edition 2024, resolver 3, dev profile; Windows 11 x64 native lab of 2026-12-15, one run per scenario", "axum 0.8.9, tokio 1.54.2, tokio-util 0.7.20, sqlx 0.9.1 on PostgreSQL 17.12, serde 1.0.230, reqwest 0.13.5", "Redis 8.12.0 (redis crate 1.8.5), Apache Kafka 4.4.0 (krafka 0.34.0), RabbitMQ 4.4.2 (lapin 4.13.0)", "config 0.15.27, figment 0.10.19, envy 0.4.2, clap 4.6.10, secrecy 0.10.3"]
last-updated: 2026-12-16
last-verified: 2026-12-15
synthesized-into:
  - { path: rust/project-structure/structuring-a-service-with-many-modules.md, on: 2026-12-16 }
  - { path: rust/project-structure/service-transports-and-integrations.md, on: 2026-12-16 }
  - { path: rust/project-structure/service-messaging-and-outbox.md, on: 2026-12-16 }
  - { path: rust/project-structure/service-configuration.md, on: 2026-12-16 }
tags: [rust, project-structure, modular-monolith, workspace, crate-per-domain, layer-folders, ports-and-adapters, composition-root, dto, websocket, outbox, dual-write, idempotent-consumer, kafka, rabbitmq, redis, external-api, idempotency-key, worker-binary, read-model, configuration, environment-variables]
ranked-sources: true
---

# Structuring one Rust service deep dive: how the folders, the edges and the configuration are chosen

## Summary
**TL;DR:** For one service that ships as one program but holds several business areas (orders, inventory, payments) on one database, every simpler layout failed in a way a lab could show, and the layout that is left is a Cargo workspace with one crate per business area, one technical crate per outside system, and one thin crate per program. With folders per layer, the orders code set inventory's stock to -3 after inventory had refused the same request ✅[^s1]; a publisher called inside the use case told a listener about an order whose transaction rolled back ✅[^s4]; and a variable read when a request arrives let the program start and answer the first request with 500 ✅[^s6]. Three rules then place every edge (HTTP, the Hypertext Transfer Protocol; WebSocket; messages in and out; another company's API, application programming interface; jobs): the business area declares what it needs as a trait, code outside it implements that trait, and each program's start-up function builds the parts and connects them; in the lab no business-area crate depends on another or lists serde, axum, a broker client or an HTTP client ✅[^s1].
**Use this when:** you choose folders for a service with more than one business area; someone proposes `handlers/`, `services/`, `repositories/`; you must place a WebSocket, a message consumer, a publisher, an external API client, a scheduled job or a second program; you decide how environment variables reach the code; you want the reasoning behind [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md).
**Depth:** the path from one crate with a flat `src/` to folders per layer, modules per business area, a crate per business area and the hybrid, with what broke at each stop; seven smaller decisions (how areas call each other, where the types for JSON (JavaScript Object Notation) live, pool or connection, migrations, shared types, tests, configuration); one request followed through the folders; then each edge and the configuration, each with the options tried and one lab run. Not covered: load, clusters of brokers, Linux and macOS.

## 1. Mental model

### 1.1 Words first
Rust uses the word *module* for something smaller than what people mean by "the orders module of our service". The table fixes the words this document uses. The lab is the service `shop/` in [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md).

| Word | Plain meaning | Analogy | Real artifact in the lab |
|---|---|---|---|
| Service | One system that is deployed and run as a unit | A shop | The workspace `shop/` |
| Program (binary) | A file the operating system can start | A shift of staff: the front desk and the back room are two shifts of one shop | `crates/api/src/main.rs`, `crates/worker/src/main.rs` |
| Business area (domain) | A part of the business with its own words, rules and tables | A department | orders, inventory, payments |
| Crate | What the Rust compiler compiles in one go: a library or a program | A building with one reception desk | `crates/orders/` with its `Cargo.toml` and `src/lib.rs` |
| Module (`mod`) | A named part **inside** one crate: a file or folder under `src/` | A room inside the building | `mod repo;` in `crates/orders/src/lib.rs`, the file `src/repo.rs` |
| Workspace | Several packages managed together, with one `Cargo.lock` and one `target/` folder ✅[^workspaces] | A campus | `shop/Cargo.toml` with `members = ["crates/*"]` |
| Technical crate | A crate about a tool, not about the business | The utilities: power, post room | `crates/db/`, `crates/redisbus/` |
| Edge | A place where data enters or leaves the process | A door or a loading dock | `POST /orders`, a Redis stream |
| Adapter | Code at an edge that translates between an outside format and the business area's own types. *Inbound*: the outside calls in. *Outbound*: the service reaches out | An interpreter at the door | `api::http::create_order` (inbound), `acmepay::Client` (outbound) |
| Port | A trait a business area declares for something it needs from outside | A job description the department writes; someone else hires the person | `pub trait Stock` in `crates/orders/src/lib.rs` |
| DTO (data transfer object) | A struct whose only job is to match a wire format, such as a JSON body | A paper form: whoever receives it fixes its boxes | `CreateOrderRequest`, `OrderResponse` |
| Use case | One business operation from start to finish | A procedure in the handbook | `orders::PlaceOrder::place` |
| Composition root | The one function that creates every part and hands each what it needs | The manager who hires and introduces people on opening day | `api::serve` in `crates/api/src/lib.rs` |
| Transaction | Database writes that all happen or none | A bank transfer | `pool.begin()` … `tx.commit()` |
| Event | A record that something happened, sent so that other code can react | A notice on the board | `orders::OrderPlaced` |
| Broker | A server that stores and forwards messages between programs | A post office | Redis, Kafka, RabbitMQ |
| Outbox | A table where the event is written in the same transaction as the business change, to be sent later | The out-tray on a desk | Table `outbox`, migration `0003_outbox.sql` |
| At-least-once delivery | The broker hands a message over again until the receiver confirms it, so it can arrive twice | A courier who rings again until someone signs | Section 3.7 |
| Idempotent | Doing it twice has the effect of doing it once | Pressing a lift button twice | `payments::apply_order_placed` |
| Read model | A read-only query shaped for one screen, allowed to join tables of several business areas | A printed report | `queries::order_summaries` |
| Configuration | Values that differ between deployments | The settings sheet of a branch | `ORDERS_MAX_QUANTITY=10` |

So "the orders module" of everyday speech is, in this layout, the orders **crate**. From here on, orders, inventory and payments are *business areas* or *domains*, and *module* means a Rust `mod`. Packages, crates and modules themselves: [packages-crates-and-modules.md](packages-crates-and-modules.md).

### 1.2 The picture
Think of the shop as a small campus. Each department has its own building and shows visitors only its lobby. A department that needs something from another does not walk into the other building: it writes a job description ("someone who can tell me a price and take stock"), and the manager hires a go-between who knows both buildings. The doors to the street (a counter for customers, a loading dock for deliveries, a phone line to the bank) are staffed by interpreters who turn outside paperwork into the department's own forms. On opening day the manager reads the settings sheet once, checks every line, and tells each department only its own lines.

### 1.3 Artifact
The lab's workspace; it builds, and its 9 unit tests pass ✅[^s1]:
```text
shop/                      one workspace: one Cargo.lock, one target/
├── Cargo.toml             [workspace] members = ["crates/*"], shared dependency versions
└── crates/
    ├── orders/            business area: types, rules, the use case PlaceOrder, 3 ports (traits)
    │   └── src/           lib.rs, repo.rs (a private module: the SQL statements of the orders table)
    ├── inventory/         business area: items, taking stock
    ├── payments/          business area: charging an order, what a customer owes; 1 port
    ├── envcfg/            technical: NAME=value pairs -> typed values (standard library only)
    ├── db/                technical: the connection pool and the only migrations/ folder
    ├── outbox/            technical: the outbox table
    ├── eventwire/         technical: the JSON form of events (serde is here)
    ├── redisbus/          technical: Redis client (Pub/Sub, Streams)
    ├── acmepay/           technical: client of an invented payment provider; implements payments' port
    ├── queries/           technical: read models (a JOIN over two areas' tables)
    ├── api/               program 1: HTTP and WebSocket
    │   └── src/           main.rs, lib.rs (composition root), config.rs, http.rs, ws.rs, adapters.rs
    └── worker/            program 2: outbox relay, message consumer, scheduled job
```
Two more packages under `crates/`, `probes` and `brokerlab`, are the lab's drivers (they run the scenarios, serve a mock payment provider and hold the Kafka and RabbitMQ consumers); they are not part of the service.

## 2. Concept architecture
**3 kinds of crate, and one rule for the arrows between them** (`A -> B` means "A lists B under `[dependencies]`"):

- **Business-area crates** — their job: hold the rules. In the lab each lists exactly `envcfg` and `sqlx` ✅[^s1].
- **Technical crates** — their job: talk to one outside system or hold one shared technical thing. One of them, `acmepay`, also depends on `payments`, because it implements the port `payments` declares ✅[^s1].
- **Program crates** — their job: connect. `api` lists 9 workspace crates and `worker` 7 ✅[^s1].

The rule: arrows point from programs to everything, from an adapter to the one business area whose port it implements, and never from one business area to another.

```text
            api (HTTP, WebSocket)                       worker (relay, consumer, job)
              │  builds and connects                       │  builds and connects
   ┌──────────┼───────────┬───────────────┐       ┌───────┴────────┬──────────────┐
   v          v           v               v       v                v              v
 orders   inventory   payments <──── acmepay    payments       inventory      redisbus
 3 ports              1 port     implements                     (job)       (Redis client)
                                 the port
   both programs also use: db (pool, migrations), outbox, eventwire, envcfg; api alone uses queries
```

Who declares which trait, and who implements it ✅[^lab]:

| Need | Port (trait) | Declared in | Implemented by | The implementation lives in |
|---|---|---|---|---|
| A price, and taking stock | `Stock` | `orders` | `InventoryStock`, which calls `inventory::find_item` and `inventory::reserve` | `api/src/adapters.rs` |
| The event must leave the service | `EventRecorder` | `orders` | `OutboxRecorder`, which calls `outbox::append` | `api/src/adapters.rs` |
| Tell live listeners | `Announcer` | `orders` | `Hub`, a bounded broadcast channel | `api/src/adapters.rs` |
| Charge money | `PaymentProvider` | `payments` | `acmepay::Client` | `crates/acmepay/` |

An adapter stays in the program crate while it is a few lines. A technical part gets its own crate when it brings a heavy library (`acmepay` brings reqwest, `redisbus` the Redis client), when both programs use it (`db`, `outbox`, `eventwire`), or when it has wire types to hide (`acmepay`'s private `dto` module). Either way the type that implements the trait is defined in the crate that writes the `impl`: the binary cannot implement one crate's trait for another crate's type, which is the orphan rule shown in [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) section 2.

What each program links ✅[^s8]:

| | `api` | `worker` |
|---|---|---|
| Edges | HTTP in, WebSocket out, provider API out | Broker in and out, a timer |
| Business areas | orders, inventory, payments | payments, inventory |
| Not in its dependency graph | redis | axum, orders |

## 3. How it works

### 3.1 From a flat `src/` to a crate per business area: what broke at each stop
Stops 1 and 2 were run as the same tiny program in two layouts (`layouts/by-layer`, `layouts/by-domain`). What stop 2 costs beyond that program, and all of stop 3, come from the lab service `shop/` and from the older lab (several small workspaces and a generated 7-area service), whose numbers [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) carries in full. Stops 0 and 4 were not run: they are described so that the path is complete.

| Stop | Layout | What it gives | What broke or what it cost |
|---|---|---|---|
| 0 | One crate, flat `src/` (`main.rs`, `handlers.rs`, `db.rs`) | Nothing to set up | Nothing, while there is one business area |
| 1 | One crate, a folder per **layer**: `handlers/`, `services/`, `repositories/`, `models/` | The shape many web frameworks teach | The files of inventory sit in 4 folders ✅[^s1]. For inventory's own service (in `services/`) to call inventory's repository (in `repositories/`), the repository function must be visible across folders, so it is `pub(crate)`, which opens it to the orders service as well. Orders then wrote the stock directly: inventory's handler had refused a request for 5 with 2 left, and after the orders code ran the stock was -3 ✅[^s1]. Narrowing the function to `pub(super)` produced E0603 twice, once for the orders service and once for inventory's own ✅[^s1] |
| 2 | One crate, a folder (module) per **business area**, the repository a private `mod repo` | Inventory's files in 1 folder; the same shortcut is `error[E0603]: module repo is private`; the order is refused and the stock stays 2 ✅[^s1] | The boundary holds only for private items. `pub(crate)` makes an item visible in the whole crate ✅[^visibility]; two modules may use each other, so a cycle compiles ✅[^old]; there is one `[dependencies]` list, so every module can name serde or axum; and the crate is one compiler invocation: 43.4–54.1 s from clean against 23.2–23.9 s for the workspace form of the same generated service ✅[^old] |
| 3 | A workspace, a **crate per business area** | The same `pub(crate)` call across crates is E0603, and two packages that depend on each other stop Cargo with "cyclic package dependency" ✅[^old]. A crate can name only what its own manifest lists: `derive(serde::Serialize)` in `orders` and a provider type in `orders` are both E0433 ✅[^s1] | A manifest per crate; a go-between type for every port, because the binary may not implement a foreign trait for a foreign type (E0117) ✅[^old]; an edit in a crate that every other crate uses recompiled all 8 crates ✅[^old] |
| 4 | Hybrid: the areas as modules of one `domain` crate; programs and technical parts as their own crates | Thin programs; heavy libraries stay out of the domain crate | Between the areas, the boundaries are those of stop 2 again |

**How the choice is made.** Four forces decide: whether a boundary must be enforced by the compiler or can be left to code review; how many people change the code at once; build time; and the price of manifests and adapter types. Stop 2 is right while one team changes two or three areas together. The lab's service is at stop 3 for two reasons: the three areas must not reach into each other's tables, and every edge brings a large library (axum, reqwest, redis, a Kafka client, a RabbitMQ client) that only a per-crate dependency list keeps out of the business code.

### 3.2 Seven smaller decisions inside that layout

| Decision | Option tried or considered | What it cost | What the lab service does |
|---|---|---|---|
| How orders reaches inventory | `orders` depends on `inventory` | It compiles, until inventory needs something from orders: then Cargo refuses the cycle ✅[^old]. And orders can be tested only with inventory's tables in place | `orders` declares `trait Stock`; `api` implements it on its own type. The gain shows in `payments`: its two unit tests run against a fake provider with no HTTP and without the adapter crate ✅[^lab] ✅[^s1] |
| Where JSON shapes live | `#[derive(Serialize)]` on domain types | Renaming a domain field renames the public JSON field. In the lab the derive does not even compile in `orders` (E0433), because serde is not in its manifest ✅[^s1] | A DTO per direction in the edge crate; the domain says `quantity`, the response JSON says `qty`, and a unit test pins the JSON ✅[^lab] ✅[^s2]. Section 3.4 |
| What a function that runs SQL (Structured Query Language) takes | The pool (`&PgPool`) | Called while its caller held a transaction, it took a second connection: its write stayed after the caller rolled back (stock 49 of 50). With a pool of 1 and an acquire timeout of 1000 ms it waited for the connection its own caller held and failed after 1002 ms with "pool timed out while waiting for an open connection" ✅[^s1] | `&mut PgConnection`. The use case opens the transaction and passes it down; a transaction dropped without commit is rolled back ✅[^sqlx-tx] |
| Where migrations live | A folder per business area, on one database | The second folder's run failed with `VersionMissing(1)`: each run checks the versions already applied ✅[^old]. A new file was also not picked up until a build script told Cargo to watch the folder ✅[^old] | One `migrations/` folder in the `db` crate, each file marked with an `-- owner:` comment ✅[^lab] |
| Where shared types go | A shared-kernel crate (`Id`, `Money`) every area uses | One edit there recompiled all 8 crates of the generated service ✅[^old], and whatever is put there is reachable from everywhere | No kernel crate: ids and amounts are plain integers. The only workspace crate every area uses is `envcfg`, which has no dependencies ✅[^s1] |
| Where tests go | 20 files directly in `tests/`; shared test helpers as a crate in `[dev-dependencies]` that depends back on the crate under test | 21 test executables instead of 2 (measured in [testing.md](testing.md)); a unit test that took one of the crate's own types from such a helper failed with E0308, because two copies of the crate were linked ✅[^old] | Unit tests beside the code; the placement table is in [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) section 8 |
| How settings reach the code | A global `static`, or `std::env::var` where the value is used | Section 3.11 | One typed struct per owner, loaded once and passed in |

On the second row, one correction to a common belief: serde **is** in the dependency graph of `orders`, because sqlx uses it: `cargo tree -p orders -i serde` shows `sqlx-core` and `sqlx-postgres` among the crates that pull it in ✅[^s1], and both depend on it directly ✅[^rerun]. What the per-crate manifest controls is what the business code can *name*, not what ends up in the program.

### 3.3 One request through the folders
`POST /orders` with `{"order_id":1,"customer":"ana","sku":"A-1","quantity":2}`; item A-1 costs 1250 cents and has 5 in stock.

**7 actors:**
- **Client** — its job: send the request, via HTTP to `127.0.0.1:56480`.
- **axum** (a library inside `api`) — its job: read the bytes and turn them into the request DTO, via the `Json<CreateOrderRequest>` extractor.
- **Handler** `create_order` in `api/src/http.rs` — its job: translate in both directions and choose the status code.
- **Use case** `PlaceOrder::place` in `orders/src/lib.rs` — its job: the business rule and the transaction.
- **Adapters** `InventoryStock`, `OutboxRecorder`, `Hub` in `api/src/adapters.rs` — their job: do what orders asked for through its ports.
- **inventory** and **outbox** crates — their job: the SQL of their own tables.
- **PostgreSQL** — its job: keep all the writes or none.

```text
Client ─HTTP─> axum ──> create_order ──────> PlaceOrder::place                           (crate)
   NETWORK     api      api/http.rs          orders/lib.rs
               limit,   DTO -> NewOrder        BEGIN ────────────────────────────────> PostgreSQL
               JSON                            ├ Stock::unit_price_cents ─> InventoryStock ─> inventory::find_item ─SQL─>
                                               ├ repo::insert (orders' own private module) ─────────────────────────SQL─>
                                               ├ EventRecorder::record ──> OutboxRecorder ──> outbox::append ───────SQL─>
                                               ├ Stock::reserve ─────────> InventoryStock ─> inventory::reserve ───SQL─>
                                               COMMIT ───────────────────────────────> PostgreSQL
                                               └ Announcer::announce ────> Hub ─> each open WebSocket (NETWORK)
Client <─201─ create_order: Order -> OrderResponse
```

1. **Client → api** (NETWORK): the request arrives.
2. **axum** (LOCAL, inside the process): refuses a body over the limit, a missing `Content-Type`, broken JSON, and a wrong, missing or unknown field. Nothing of the business has run yet.
3. **Handler** (LOCAL, a function call): `NewOrder::try_from(dto)` calls `orders::NewOrder::new`, which checks the values (id positive, names not empty, quantity at least 1). `NewOrder` has private fields, so this constructor is the only way to make one.
4. **Handler → use case** (LOCAL): `state.place_order.place(input)`. From here the code is in the `orders` crate, which knows neither HTTP nor JSON.
5. **Use case** (LOCAL, then NETWORK to PostgreSQL): checks the quantity against its own setting, then `pool.begin()`.
6. **Use case → `Stock` → `InventoryStock` → `inventory::find_item`** (LOCAL calls, one SQL statement over the NETWORK): the price, 1250.
7. **Use case → `orders::repo::insert`** (SQL): the order row, total 2500.
8. **Use case → `EventRecorder` → `OutboxRecorder` → `outbox::append`** (SQL): one outbox row holding the event as JSON.
9. **Use case → `Stock` → `inventory::reserve`** (SQL): stock 5 becomes 3. If there is not enough, the function returns an error, `tx` is dropped, and steps 7 and 8 are undone.
10. **Use case → PostgreSQL**: `tx.commit()`.
11. **Use case → `Announcer` → `Hub`** (LOCAL, in memory): a text message goes onto a channel; each open socket's task sends it to its client (NETWORK).
12. **Handler → Client** (NETWORK): `201` with `{"id":1,"sku":"A-1","qty":2,"total_cents":2500}` ✅[^s2].
13. Later, in the other program, the relay reads the outbox row and publishes it (section 3.6).

Steps 6 to 9 all use the connection of step 5, so they commit or roll back together: an order of 9 with 3 in stock left no order row and no outbox row ✅[^s4].

### 3.4 HTTP: three checks and two DTOs
The checks sit in three places because each knows something the others do not:

| Check | Who | Knows | Lab answer |
|---|---|---|---|
| Shape of the bytes | axum's `Json` extractor, which rejects a request without a JSON content type, with invalid JSON, with JSON that does not fit the target type, or whose body cannot be buffered ✅[^axum-json] | The DTO's fields and types, the size limit | 415, 400, 422, 413 ✅[^s2] |
| Values, without context | `TryFrom<CreateOrderRequest> for NewOrder` | The business area's own rules about one value | quantity 0: 422 with the service's JSON error ✅[^s2] |
| Values, with context | The use case and the database | Settings, stock, existing rows | over the limit or unknown item: 422; not enough stock or a duplicate id: 409 ✅[^s2] |

Why two types for one request. The DTO says "the JSON had these fields with these types"; `NewOrder` says "and the values make sense". Keeping the second in `orders` means every future inbound adapter (a message consumer, a command line) must pass the same constructor. The response has its own DTO for the reason of section 3.2: the JSON is a contract with clients and must not change when a domain field is renamed.

Unknown fields are a choice, not a default. serde ignores them for self-describing formats such as JSON unless the type carries `#[serde(deny_unknown_fields)]` ✅[^serde-attrs]. With the attribute an extra `coupon` field was a 422; without it the order was created and the field dropped silently ✅[^s2]. The lab's event DTO makes the opposite choice on purpose (section 3.7). The code, the size limit and the error table: [service-transports-and-integrations.md](service-transports-and-integrations.md).

### 3.5 WebSocket: the use case must not wait for a browser
A WebSocket is a connection the server keeps open to push messages. Orders announces "order placed" through its port `Announcer`, which is not `async` and returns nothing, so an implementation cannot make `place` wait or fail ✅[^lab]. Two channel shapes were compared:

| Shape | Behaviour when the reader is slow | Lab |
|---|---|---|
| Bounded `mpsc` queue, `send().await` | Once the buffer is full, a send waits until a message is received ✅[^mpsc] | Capacity 8, no reader: 8 sends returned, the 9th was still waiting after 300 ms ✅[^s3] |
| Bounded `broadcast` channel | A receiver that falls behind loses the oldest values and gets `RecvError::Lagged` on its next receive ✅[^broadcast] | Capacity 16, 100 sends, no reader: all returned (93 µs in total); the receiver then got `Lagged(84)` and the values 84 to 99 ✅[^s3] |

With the broadcast channel in the real service (buffer 16, 100 orders, one socket whose server-side task sleeps 30 ms after each message, standing in for a slow client), all 100 requests were answered 201, the slowest in 109 ms; the fast socket received 100 messages and the slow one 21, plus 17 notices that together reported 79 missed ✅[^s3]. The cost is explicit: a slow client misses messages and is told how many.

Stopping needs its own code. In the one run without it (axum 0.8.9), `axum::serve` returned while one socket task was still open, and the client saw "Connection reset without closing handshake" ✅[^s3]; why `serve` did not wait for that task is discussed in [service-transports-and-integrations.md](service-transports-and-integrations.md) section 3. With a cancellation token that every socket task watches and a task tracker the composition root waits on ✅[^tracker], the client received a close frame with code 1001, which the protocol defines for an endpoint that is going away, such as a server going down ✅[^rfc6455] ✅[^s3].

### 3.6 Events out: why the publisher is not called inside the use case
The first attempt put a Redis publisher behind `EventRecorder` and published inside `place`. For an order of 9 with 3 in stock, the listener received `order-2-placed`, then the stock check failed and the transaction rolled back: the listener knew about an order that does not exist ✅[^s4]. Publishing after the commit instead only moves the gap: a crash between the commit and the publish loses the event. This is the *dual write* problem: one operation must change two systems, and no transaction covers both.

The *transactional outbox* pattern closes it: store the message in the database as part of the same transaction, and let a separate process send it to the broker ✅[^outbox]. In the lab the adapter behind the same port writes a row through the caller's connection: the failed order left 0 outbox rows, the placed order 1 waiting row, and nothing was published during the request ✅[^s4]. A *relay* in the `worker` program publishes waiting rows and marks them as sent.

The relay itself writes to two systems, so the pattern's own description warns that it might publish a message more than once ✅[^outbox]. Stopped between publishing and marking, the lab's relay published the same event again on restart: 2 stream entries for 1 event ✅[^s4]. ("Stopped", "died" and "killed" in this document always mean that the process ended itself with `std::process::exit` at a switch the lab added at that point; nothing was killed from outside.) The order of its two steps decides which failure is possible: marking first and publishing second would lose an event instead of repeating one, the "save the position, then process" order that Kafka's design notes call at-most-once ✅[^kafka-design]. Repeats can be handled by the receiver (section 3.7); a lost event cannot.

### 3.7 Events in: the consumer is one more inbound adapter
The consumer lives in `worker`. For each message it decodes the wire DTO, opens a transaction, calls `payments::apply_order_placed`, commits, and only then tells the broker the message is done ✅[^lab]. It is the same shape as the HTTP handler: outside format in, a public function of a business area called, result reported back.

What "done" means differs per broker, and so does what happens to a message whose receiver died first:

| Broker | Kept for a receiver that is not running? | The receiver's "done" | Died after its database commit and before "done" |
|---|---|---|---|
| Redis Pub/Sub | No: at-most-once; if the subscriber cannot handle the message it is lost ✅[^redis-pubsub]. 3 messages published with no subscriber reached 0 subscribers; 2 of 5 were received ✅[^s4r] | None | Not applicable: nothing is kept |
| Redis Streams with a consumer group | Yes. A delivered entry is listed in the group's pending entries list until `XACK` removes it ✅[^redis-xreadgroup]. 5 entries appended with no consumer were all read later ✅[^s4r] | `XACK` | The entry stayed pending, was not given to a second consumer asking for new entries, and came back to the first when it read with ID `0` ✅[^s4r] ✅[^s4] |
| Kafka 4.4.0 | Yes: records stay in the log after they are read (a consumer can rewind to an old offset and read them again), and a consumer's position in a partition is a single number that it saves from time to time ✅[^kafka-design] | Committing the offset. The Java client's default commits it periodically in the background (`enable.auto.commit`, default `true`) ✅[^kafka-consumer-cfg]; the lab's client has it switched off | The group had no committed offset, so where the restarted consumer began was decided by its offset-reset setting. The lab's client sets it to the earliest record, and it received the same 3 records ✅[^s4k]; under the Java client's default, `latest` ✅[^kafka-consumer-cfg], a group that has never committed starts after them. Processing and then saving the position is the at-least-once order ✅[^kafka-design] |
| RabbitMQ 4.4.2 | Yes, in a queue; the lab's is durable and its messages persistent | `basic.ack`, in manual acknowledgement mode | Unacknowledged deliveries are requeued when the channel or connection closes, and arrive again flagged as redelivered ✅[^rabbit-confirms]. The queue showed 3 ready again; all 3 came back with `redelivered=true` ✅[^s4q] |

So with the three brokers that keep messages, the receiver gets some messages twice. The receiver's part is to be idempotent: record the id of each processed message in the database, in the transaction that applies the effect, and skip an id that is already there ✅[^idem-consumer]. In the lab a consumer without that check left the customer owing 5000 for a 2500 order after the relay's repeat; with the check the result was 2500 and one row in `processed_events` ✅[^s4]. The same function absorbed the repeats of all three brokers ✅[^s4] ✅[^s4k] ✅[^s4q]. Detail, and why the Kafka client is `krafka`: [service-messaging-and-outbox.md](service-messaging-and-outbox.md).

### 3.8 Another company's API: a port in the business area, the client in its own crate
`payments` declares `trait PaymentProvider` in its own words (an order id, an amount, a receipt, three kinds of failure). `acmepay` implements it with reqwest and keeps the provider's JSON structs in a private module ✅[^lab]. Three things were tested:

- **The provider's types stay out.** Naming them from `orders` is E0433; naming them from `api`, which does depend on `acmepay`, is "module `dto` is private" ✅[^s1].
- **A deadline.** reqwest has no timeout unless one is set ✅[^reqwest]. With 300 ms set and a provider that needed 1500 ms, the adapter returned the domain's "unavailable" error, and two attempts took 616 ms in total ✅[^s5].
- **Retrying a request that costs money.** `POST` is not idempotent, and the Idempotency-Key header field is specified, for making such requests fault-tolerant, in an Internet-Draft of the IETF (Internet Engineering Task Force): a work in progress, not yet a standard ✅[^idem-draft]. With the same key on the retry, the mock provider, which is written to honour the header, saw 2 calls and created 1 charge; without the header, 2 calls and 2 charges ✅[^s5]. A decline (HTTP 402) was mapped to `PaymentError::Declined` and not retried: 1 call ✅[^s5].

The rule about who retries lives in `payments` (`charge_order`), because whether a second attempt is safe is a business fact; how to send it lives in the adapter.

### 3.9 Jobs and a second program
A scheduled job, an outbox relay and a consumer are all "something other than an HTTP request starts work". Each is an inbound adapter with a loop around it. They live in a second program, `worker`, in the same workspace; a package may have several binaries, and a binary can use its package's library ✅[^targets]. Here each program is its own package, so each has its own dependency list: `worker` does not link axum or `orders`, and `api` does not link redis ✅[^s8]. Running `worker run` in the lab, three loops in one process relayed 2 events, applied both and ran the job 5 times before stopping cleanly on request ✅[^s8].

### 3.10 Reading across business areas
A screen that lists orders with the product's name and current stock needs columns of two areas' tables. Through the areas' public functions it took 6 statements for 5 orders (1 for the orders, 1 per order for its item); one `JOIN` in the `queries` crate took 1 and returned the same rows ✅[^s7]. The statements were counted by PostgreSQL's `pg_stat_statements`, which records how many times each statement ran ✅[^pgss]. The exception is narrow: `queries` only reads, and a write still goes through the owning area's functions. Numbers and the rule: [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) section 9.

### 3.11 Configuration: five ways, one kept
The twelve-factor method asks for configuration to be kept in environment variables, strictly separate from the code ✅[^12f]. That fixes where the values come from, not how they reach the code. Five ways were compared:

| Way | What the lab showed |
|---|---|
| Each function calls `std::env::var` when it needs a value | The variable was missing, the program started, and the first request to that handler got 500 ✅[^s6] |
| One global `static` that any code reads | Of two tests that need limits 10 and 1000, the second failed when both ran in one process and passed alone ✅[^s6]: a `OnceLock` can be written only once ✅[^oncelock] |
| Tests that set process variables | `std::env::set_var` without `unsafe` is error E0133 in edition 2024 ✅[^s6]; the function is unsafe because other threads may be reading the environment ✅[^set-var] |
| A configuration crate that fills one struct (`config`, `figment`, `envy`, or `clap` with `env`) | Each of the four reported 1 of the 3 problems of one broken environment ✅[^s6]. In 6 reruns none named the missing database URL, and `config` named one malformed value in 3 runs and the other in 3 ✅[^rerun]. Two of them can read from a map or a list instead of the process, which suits tests ✅[^s6] ✅[^config-env] ✅[^envy] |
| One small struct per owner, read once in `main` from a copy of the variables, composed into a root struct per program | 5 problems reported in one error; the real `api` printed its problems and exited with code 2 without opening a port ✅[^s6] |

The last way is what the lab service uses: `orders::Config`, `db::Config`, `acmepay::Config` and so on each declare and check their own variables, named with the owner's prefix; `AppConfig` and `WorkerConfig` compose the sections their program needs, so the same broken variables gave `api` 5 problems and `worker` 2 ✅[^s6]. Twelve-factor's remark that variables are "never grouped" is about named sets such as development or production, not about giving every variable an owner ✅[^12f]. Detail and code: [service-configuration.md](service-configuration.md).

## 4. Worked examples

### 4.1 One event, from the order to the customer's account
One run of `probes outbox` ✅[^s4]:

| # | What happened | Outbox rows (waiting / sent) | Stream entries | Customer owes |
|---|---|---|---|---|
| 1 | `place` order 1 (ana, 2 × A-1 at 1250): order row and outbox row in one transaction | 1 / 0 | 0 | 0 |
| 2 | Relay publishes, then is killed before marking the row (exit code 86) | 1 / 0 | 1 | 0 |
| 3 | Relay starts again and publishes the waiting row a second time | 0 / 1 | 2 | 0 |
| 4 | A consumer without a duplicate check handles both entries | 0 / 1 | 2 | 5000, for an order of 2500 |
| 5 | The accounts table is emptied; the idempotent consumer, in another consumer group, handles the same two entries: "applied", then "duplicate, skipped" | 0 / 1 | 2 | 2500, with 1 row in `processed_events` |

### 4.2 The same missing variable, found at two different moments
| Where the variable is read | What the operator sees | When |
|---|---|---|
| In `main`, with every other variable | `api: not started. 2 configuration problem(s):` with both names on standard error, exit code 2 | At the start, before any port is open: the lab driver saw the exit within 127 ms of starting the program, 100 ms of which is the driver's own fixed pause ✅[^s6] |
| In a handler, with `std::env::var` | `api: listening`, then `500 Internal Server Error` for the first caller of that route | Whenever that route is first used ✅[^s6] |

### 4.3 Three consumers that died at the same point
Each handled its messages, committed its database transaction, and then ended itself at the lab's switch before telling the broker.

| Broker | Messages | What the broker showed after the exit | After the restart |
|---|---|---|---|
| Redis Streams | 1 | 1 entry pending for the group | Delivered again, "duplicate, skipped", pending 0 ✅[^s4] |
| Kafka | 3 | No committed offset for the group | The same 3 offsets again (the client starts a group without a committed offset at the earliest record), all skipped; then offset 3 committed, lag 0 ✅[^s4k] |
| RabbitMQ | 3 | 3 messages ready in the queue | All 3 again with `redelivered=true`, all skipped; queue empty ✅[^s4q] |

In all three the database held the right amounts before and after the restart (for Kafka and RabbitMQ: ana 3399, bob 400, 3 rows in `processed_events`) ✅[^s4k] ✅[^s4q].

## 5. Reference & invariants

### 5.1 Invariants of the layout
| # | Invariant | How the lab shows it |
|---|---|---|
| I1 | No business-area crate depends on another | Dependency table ✅[^s1] |
| I2 | A business-area crate cannot name serde, the web framework, a broker client or a provider's types | E0433 twice; axum is not in the graph of `orders`; the dependency table shows no broker or HTTP client in a business-area manifest ✅[^s1] |
| I3 | A provider's wire types are private to its adapter crate | E0603 from `api` ✅[^s1] |
| I4 | A function that runs SQL takes a connection; the use case owns the transaction | The pool-taking variant's write survived a rollback ✅[^s1] |
| I5 | Whatever must happen "if and only if the order exists" is written in the order's transaction | 0 outbox rows after a failed order ✅[^s4] |
| I6 | In-process listeners are told after the commit, through a call that cannot wait | 100 of 100 requests answered with a slow socket attached ✅[^s3] |
| I7 | A consumer commits its database transaction first and acknowledges second, and its effect is idempotent | Three brokers, section 4.3 |
| I8 | The process environment is read in one place, once | A broken environment stops the start with every problem listed ✅[^s6] |
| I9 | A write goes through the owning area's functions; only read models join across areas | 6 statements against 1, the same rows ✅[^s7] |

### 5.2 Where each use case goes
| Use case | Kind of adapter | Crate and file in the lab | Who declares the trait | Shown in |
|---|---|---|---|---|
| HTTP request and response | Inbound | `api/src/http.rs` | None: the handler calls the use case directly | ✅[^s2] |
| WebSocket push | Outbound, in process | `api/src/ws.rs`, `Hub` in `api/src/adapters.rs` | `orders::Announcer` | ✅[^s3] |
| Event out | Outbound | `OutboxRecorder` in `api`, table code in `outbox`, relay in `worker` | `orders::EventRecorder` | ✅[^s4] |
| Event in | Inbound | `worker/src/lib.rs` (`consume_once`), broker client in `redisbus` | None: it calls `payments` | ✅[^s4] |
| Another company's API | Outbound | `crates/acmepay/` | `payments::PaymentProvider` | ✅[^s5] |
| Scheduled job | Inbound | `worker/src/lib.rs` (`low_stock_job`), loop in `worker/src/main.rs` | None: it calls `inventory` | ✅[^s8] |
| Read across areas | Read model | `crates/queries/` | None | ✅[^s7] |
| Settings | Start-up | A `Config` in each owner; `api/src/config.rs`; `envcfg` | Each owner declares its struct | ✅[^s6] |

Not run in this lab, placed by the same rules: an inbound gRPC service (remote procedure calls over HTTP/2) is one more module beside `http.rs` (the framework is in `rust/ecosystem/web-http-and-grpc.md`); a cache is an outbound adapter behind a port of the area that reads through it; an administrator's command line is a third program crate that calls the same public functions.

## 6. Trade-offs, pitfalls & misconceptions

| Belief or choice | What the evidence says |
|---|---|
| "Layer folders are a neutral default" | They force the repository of every area to be visible crate-wide, and the compiler then cannot tell an area's own service from a foreign one ✅[^s1] |
| "`pub(crate)` means internal to this business area" | It means visible within the current crate ✅[^visibility]. In a one-crate service that is every area |
| "A crate per area always pays off" | It costs a manifest per crate and an adapter type per port, and a crate every other crate uses becomes a rebuild hub ✅[^old]. For two areas changed by one team, modules with private `repo` modules are enough |
| "Domain crates are free of serde" | Not in the program: serde is below `orders` through sqlx ✅[^s1]. The rule that holds is that the business code cannot name it |
| "The outbox gives exactly-once delivery" | It gives "sent if and only if the transaction commits"; the relay can publish twice ✅[^outbox] ✅[^s4]. Exactly-once *effect* comes from the idempotent receiver |
| "Redis Pub/Sub is a queue" | A message published while the subscriber is away is gone ✅[^redis-pubsub] ✅[^s4r]. It suits "tell whoever is listening now", such as the WebSocket hub of a service with several instances |
| "Acknowledge first, it is faster" | Then a crash after the acknowledgement and before the database commit loses the message's effect; that order is at-most-once ✅[^kafka-design] |
| "Graceful shutdown of the HTTP server also closes WebSockets" | In the lab `axum::serve` returned with a socket task still open ✅[^s3] |
| "A retry is always safe" | Without an idempotency key the retry of a timed-out charge created a second charge ✅[^s5] |
| "Reading a variable where it is used keeps things simple" | It moves the failure from the start to the first request that needs it ✅[^s6] |
| "One global config object is the standard way" | One object, yes; global, no. Two tests with different values could not both pass ✅[^s6]. Passing each owner its own section keeps every function testable with a literal value |
| "A config crate validates everything" | The four tried here stopped at the first problem ✅[^s6]. They remain a good parser underneath when files or command-line flags must be layered over variables: `rust/ecosystem/cli-tui-and-configuration.md` |
| "Twelve-factor forbids grouping variables" | It warns against named sets per deployment (development, production) ✅[^12f]. An owner prefix is a naming rule, not such a set |

**Limits of this evidence.** Every scenario ran once, on one Windows 11 laptop, against single-node servers in containers. The millisecond values are from that run, and a duration measured up to a process exit includes a fixed 100 ms pause of the lab driver. A crash is simulated by the process ending itself at a chosen line, not by a kill from outside or a power loss. Nothing here measures throughput, a broker cluster, a rebalance between two live consumers, or behaviour on Linux or macOS.

## References
- Lab source and README: [`research/rust/rust-service-structure-2026-12-15/`](../../../research/rust/rust-service-structure-2026-12-15/README.md), 2026-12-15, Windows 11 x64 native, Rust and Cargo 1.100.1 (rustfmt and Clippy from toolchain 1.100.0): the workspace `shop/` and its `Cargo.lock`. [^lab]
- Lab output `out/s1-structure.txt` (`scripts/s1_structure.sh`): the two layouts, the dependency table, the compile failures, pool against connection. [^s1]
- Lab output `out/s2-http-dto.txt` (`scripts/probe.sh http`): 14 requests against the real `api` program. [^s2]
- Lab output `out/s3-websocket.txt` (`scripts/probe.sh ws`): channel shapes, a slow socket, stopping. [^s3]
- Lab output `out/s4-dual-write-and-outbox.txt` (`scripts/probe.sh dual-write outbox`), Redis 8.12.0. [^s4]
- Lab output `out/s4-redis.txt` (`scripts/probe.sh redis`): Pub/Sub against Streams. [^s4r]
- Lab output `out/s4-kafka.txt` (`scripts/s4_kafka.sh`), Apache Kafka 4.4.0, krafka 0.34.0. [^s4k]
- Lab output `out/s4-rabbitmq.txt` (`scripts/s4_rabbitmq.sh`), RabbitMQ 4.4.2, lapin 4.13.0. [^s4q]
- Lab output `out/s5-external-api.txt` (`scripts/probe.sh external`): the provider adapter against a local mock. [^s5]
- Lab output `out/s6-config.txt` (`scripts/s6_config.sh`): the loader, four configuration crates, secrets, a global static, `set_var`. [^s6]
- Lab output `out/s7-read-model.txt` (`scripts/probe.sh read-model`), PostgreSQL 17.12. [^s7]
- Lab output `out/s8-worker.txt` (`scripts/s8_worker.sh`): what each program links, the worker's loops. [^s8]
- Lab output `out/review-rerun.txt` (`scripts/review_rerun.sh`), review reruns without containers: the four configuration crates 6 times, the direct dependents of serde below `orders`. [^rerun]
- Older lab, experiments E5 to E9 of [`research/rust/rust-project-init-2026-12-15/`](../../../research/rust/rust-project-init-2026-12-15/README.md): `out/e5_cycles.txt`, `out/e7_shapes_compile.txt`, `out/e8_facade.txt`, `out/e9_sqlx_checkout.txt`. [^old]
- [Workspaces](https://doc.rust-lang.org/cargo/reference/workspaces.html) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: §1.1 (members managed together, one `Cargo.lock`, one output directory). [^workspaces]
- [Visibility and privacy](https://doc.rust-lang.org/reference/visibility-and-privacy.html) — The Rust Reference, living (read 2026-12-15). Rank 1. Backs: §3.1, §6 (`pub(crate)` makes an item visible within the current crate). [^visibility]
- [Cargo Targets](https://doc.rust-lang.org/cargo/reference/cargo-targets.html) — The Cargo Book, living (read 2026-12-15). Rank 1. Backs: §3.9 (several `[[bin]]` tables; binaries can use the package's library). [^targets]
- [Transaction in sqlx](https://docs.rs/sqlx/0.9.1/sqlx/struct.Transaction.html) — sqlx maintainers, version 0.9.1 (read 2026-12-15). Rank 1. Backs: §3.2 (rollback when dropped without commit). [^sqlx-tx]
- [Json in axum](https://docs.rs/axum/0.8.9/axum/struct.Json.html) — axum maintainers, version 0.8.9 (read 2026-12-15). Rank 1. Backs: §3.4 (the four cases in which the extractor rejects a request). [^axum-json]
- [Container attributes](https://serde.rs/container-attrs.html) — serde project, living (read 2026-12-15). Rank 1. Backs: §3.4 (`deny_unknown_fields`; unknown fields ignored by default for self-describing formats). [^serde-attrs]
- [Function channel in tokio::sync::mpsc](https://docs.rs/tokio/1.54.2/tokio/sync/mpsc/fn.channel.html) — Tokio project, version 1.54.2 (read 2026-12-15). Rank 1. Backs: §3.5 (a send waits once the buffer is full). [^mpsc]
- [Module tokio::sync::broadcast](https://docs.rs/tokio/1.54.2/tokio/sync/broadcast/index.html) — Tokio project, version 1.54.2 (read 2026-12-15). Rank 1. Backs: §3.5 (lagging receivers, `RecvError::Lagged`). [^broadcast]
- [TaskTracker in tokio_util::task::task_tracker](https://docs.rs/tokio-util/0.7.20/tokio_util/task/task_tracker/struct.TaskTracker.html) — Tokio project, version 0.7.20 (read 2026-12-15). Rank 1. Backs: §3.5 (waiting until tracked tasks exit, used with `CancellationToken` for graceful shutdown). [^tracker]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — I. Fette and A. Melnikov, IETF, 2011. Rank 1. Backs: §3.5 (status code 1001, section 7.4.1). [^rfc6455]
- [Redis Pub/sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living (read 2026-12-15). Rank 1. Backs: §3.7, §6 (at-most-once delivery). [^redis-pubsub]
- [XREADGROUP](https://redis.io/docs/latest/commands/xreadgroup/) — Redis, living (read 2026-12-15). Rank 1. Backs: §3.7 (pending entries list, `XACK`, the IDs `>` and `0`). [^redis-xreadgroup]
- [Design](https://kafka.apache.org/44/design/design/) — Apache Kafka, 4.4 (read 2026-12-15). Rank 1. Backs: §3.6, §3.7, §6 (message delivery semantics; the consumer's position and rewinding it). [^kafka-design]
- [Consumer and Share Consumer Configs](https://kafka.apache.org/44/configuration/consumer-configs/) — Apache Kafka, 4.4 (read 2026-12-15). Rank 1. Backs: §3.7 (`enable.auto.commit`, default `true`; `auto.offset.reset`, default `latest`). [^kafka-consumer-cfg]
- [Consumer Acknowledgements and Publisher Confirms](https://www.rabbitmq.com/docs/confirms) — RabbitMQ, living (read 2026-12-15). Rank 1. Backs: §3.7 (automatic requeueing, redelivery). [^rabbit-confirms]
- [ClientBuilder in reqwest](https://docs.rs/reqwest/0.13.5/reqwest/struct.ClientBuilder.html) — reqwest maintainers, version 0.13.5 (read 2026-12-15). Rank 1. Backs: §3.8 (`timeout`: default is no timeout). [^reqwest]
- [pg_stat_statements](https://www.postgresql.org/docs/17/pgstatstatements.html) — PostgreSQL Global Development Group, version 17. Rank 1. Backs: §3.10 (the `calls` column). [^pgss]
- [III. Config](https://12factor.net/config) — Adam Wiggins, The Twelve-Factor App, 2017. Rank 1. Backs: §3.11, §6 (configuration in environment variables; variables not grouped into named environments). [^12f]
- [OnceLock in std::sync](https://doc.rust-lang.org/std/sync/struct.OnceLock.html) — Rust project, std 1.100.1. Rank 1. Backs: §3.11 (written only once). [^oncelock]
- [set_var in std::env](https://doc.rust-lang.org/std/env/fn.set_var.html) — Rust project, std 1.100.1. Rank 1. Backs: §3.11 (the Safety section). [^set-var]
- [Environment in config](https://docs.rs/config/0.15.27/config/struct.Environment.html) — config-rs maintainers, version 0.15.27 (read 2026-12-15). Rank 1. Backs: §3.11 (`source`: a map instead of the process environment). [^config-env]
- [Crate envy](https://docs.rs/envy/0.4.2/envy/) — envy maintainers, version 0.4.2 (read 2026-12-15). Rank 1. Backs: §3.11 (`from_iter`). [^envy]
- [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) — J. Jena, S. Dalal and D. Tishkin, IETF httpapi working group, Internet-Draft 09 (active, not an RFC), 2026. Rank 2. Backs: §3.8 (POST is not idempotent; the header's purpose). [^idem-draft]
- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) — Chris Richardson, microservices.io, living (read 2026-12-15). Rank 3. Backs: §3.6, §6 (the pattern, the message relay, repeated publishing). [^outbox]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, microservices.io, living (read 2026-12-15). Rank 3. Backs: §3.7 (recording processed message ids in the database). [^idem-consumer]

## Related
- [structuring-a-service-with-many-modules.md](structuring-a-service-with-many-modules.md) — the typed synthesis of sections 3.1, 3.2 and 3.10: the boundary table, measured rebuild times, transactions, migrations, tests, the read model.
- [service-transports-and-integrations.md](service-transports-and-integrations.md) — sections 3.3 to 3.5, 3.8 and 3.9 as a concept doc with the code.
- [service-messaging-and-outbox.md](service-messaging-and-outbox.md) — sections 3.6 and 3.7 with the code and the broker table.
- [service-configuration.md](service-configuration.md) — section 3.11 with the loader's code.
- [start-a-new-rust-project.md](start-a-new-rust-project.md) — creating the workspace these layouts live in.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters, language-neutral.
- `operations/config-at-startup.md` — validating configuration at start-up, across languages.
- `go/packages-modules/service-with-internal-modules.md` — the same questions answered for Go.
