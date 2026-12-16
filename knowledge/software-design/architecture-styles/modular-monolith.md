---
schema: knowledge-doc/v1
type: concept
topic: software-design/architecture-styles
status: verified
applies-to: ["Any language whose compiler, build tool or lint can check which code may use which", "Lab figures: Go 1.27.4 (linux/amd64, PostgreSQL 17.12) and Rust 1.100.1 (Windows 11 x64, SQLite and PostgreSQL 17.12), labs of 2026-12-15; no other language was run"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [modular-monolith, monolith, microservices, module-boundaries, information-hiding, composition-root, shared-kernel, dto, transactions, read-model, transactional-outbox, bounded-context]
ranked-sources: true
---

# Modular monolith: one deployable program, business areas with checked boundaries

## Summary
**TL;DR:** A modular monolith, in the strict sense this doc uses (How it works §1), is one deployable program (built, released and started as one unit) whose code is divided by business area, such as orders, inventory and payments, and whose boundaries between areas are checked by a tool: the compiler, the build tool or a lint (a program that reads source code and reports rule violations). It keeps what one program gives, local calls and one database transaction across areas, and adds what a pile of layer folders lacks: a rule a machine enforces about who may use what. Six rules make the boundaries hold: a small public surface per area; interfaces declared by the area that needs them and wired in one place; a small shared kernel (the few types every area uses); one data shape per direction at every boundary; a transaction opened by the coordinating function and passed explicitly; one read query per cross-area screen. In the Go and Rust labs the absence of each rule produced a concrete failure or a measured cost, for example a stock of −5 and −3 units in the two layer-folder programs ✅[^go2][^rs2].
**Use this when:** you organise one service that holds several business areas and want the rules before the mechanics of a language; you choose between layer folders, a modular monolith and separate services; you review a change in which one area reaches into another; or you have read the Go or the Rust service docs and want what they share.
**Not this doc:** how one area is arranged inside (ports and adapters, rings, slices, use-case folders) → `software-design/architecture-styles/hexagonal-architecture.md`, `clean-architecture.md`, `vertical-slice-architecture.md`, `use-case-folders.md`; how to find the areas → `software-design/ddd/bounded-contexts.md`; the code and the measurements behind each rule → `go/packages-modules/service-with-internal-modules.md` and `rust/project-structure/structuring-a-service-with-many-modules.md`; how separately deployed services talk to each other is not covered.

## Problem
A service usually starts with folders named after technical layers: `handlers/`, `services/`, `repositories/`, `models/`. Each business area is then spread over every folder, and any file can call any other. One large codebase organised this way (models, views and controllers, the typical layout of its web framework) reported that a harmless-looking change set off unrelated test failures, for example if the shipping-rate code called into the tax-rate code, and traced it to a lack of boundaries between its functionalities ✅[^shopify]. Both labs reproduced the mechanism in a few files: the orders code wrote inventory's storage directly, went past the stock rule, and left a negative stock ✅[^go2][^rs2].

The opposite move, one separately deployed service per area, does draw boundaries, but it buys them with a distributed system: automated deployment, monitoring, failure handling and eventual consistency (data that agrees only after a delay) all become the team's work, a cost that Martin Fowler named the microservice premium ✅[^premium].

So the question is how to get boundaries that hold without paying for distribution: which rules, what breaks without each, and what can check it.

## Mental model
**Analogy:** A modular monolith is one office building with one front door and one electricity bill, in which each department has its own locked room and a reception window. A layer-folder program is an open-plan floor arranged by job title: all clerks in one row, all filing cabinets in another, and anyone can open any cabinet. Separate services are departments moved to separate buildings: independent, but every conversation is now a phone call that can fail.

This doc says **business area** for the unit that gets a room. "Module" is avoided because it already names a set of packages versioned together in Go (`go/packages-modules/modules-and-dependencies.md`) and a namespace inside one crate in Rust (`rust/project-structure/packages-crates-and-modules.md`).

**Artifact:** the shape the six rules produce, as a folder tree and its allowed dependencies (names belong to no language).
```text
shop/                  one repository, one database
  programs/
    api/               entry point: loads configuration, opens the pool, builds every area, starts the web server
    worker/            entry point: builds only what the jobs and the event relay need
  areas/
    orders/            public: place_order, Order, and the interfaces it needs (StockReserver, PaymentGateway)
                       private: storage, rules
    inventory/         public: take, product                private: storage, stock rules
    payments/          public: authorize                    private: the provider's client
  kernel/              OrderId, Sku, Money: value types, no input or output
  queries/             order_summaries: one read-only query for the "recent orders" screen
  migrations/          0001_…, 0002_…: one ordered history for the one database

programs/api  ──►  orders, inventory, payments, queries, kernel
orders ──► kernel      inventory ──► kernel      payments ──► kernel
orders ──X──► inventory     never: orders declares StockReserver, and api passes inventory in
```

## How it works
Every lab figure below comes from a run of 2026-12-15: Go 1.27.4 on linux/amd64, Rust 1.100.1 on Windows 11 x64. Each is one run of the script that printed it; the Go and Rust docs named under "Shown in" hold the versions, the re-runs and the code. There, "Go" with a section number means `go/packages-modules/service-with-internal-modules.md` and "Rust" means `rust/project-structure/structuring-a-service-with-many-modules.md`.

### 1. The name: who uses it, and what it does not settle
The term is in wide use among practitioners. The sources read for this doc (2026-12-16) include no standard and no publication that presents itself as the term's origin.
- A 2019 engineering post about a large Ruby on Rails codebase defines a modular monolith as one application that holds all the code, with boundaries between its domains that are strictly enforced ✅[^shopify].
- The microservices.io pattern catalogue lists modularising the monolith, with subdomains as vertical slices in place of the traditional layers, as one way to reduce some of a monolith's drawbacks, and calls the result the modular monolith ✅[^msmono]. A consultancy's 2023 post uses the term the same way: modules with a business boundary, developed and tested independently, deployed as one unit ✅[^tw].
- A 2024 review collected 140 search results and included 64 studies (grey literature: writing published outside academic journals, such as blog posts). From the 47 that say what the term means it derived a definition: modules with little coupling between them, each with well-defined boundaries and its dependencies on other modules stated explicitly, grouped by business domain rather than by technical layer, developed independently and deployed together as one unit. The studies it included start in 2019, and it names three frameworks built for the style ✅[^su2024].

The review's definition was therefore assembled from practitioners' articles. The sources also do not all say whether a tool must check the boundaries: the first asks for enforced boundaries, the review's definition for well-defined ones. This doc uses the strict reading, because the labs show what an unchecked boundary allows (rules 1 and 2). The objection to the name itself is in Edge cases.

### 2. When it fits, and when it does not
- **Fits** when the areas must change data together and the boundaries are still being learned. One program gives local calls and, usually, one all-or-nothing transaction per operation ✅[^msmono]; Fowler's guideline, in the entry that names the microservice premium, is to build most systems as one program, pay attention to modularity inside it, and not consider separate services until the system is too complex to manage that way ✅[^premium]. This is advice from experience, not a measured result, and the related advice to start with one program and split it later is contested: Edge cases has the counter-argument.
- **Does not fit** when areas need different technology stacks, or separate scaling, availability or security: one deployable has one stack and cannot separate areas by such characteristics, and its deployment pipeline can become slow as the program and the number of teams grow ✅[^msmono]. Separate services give those and independent deployment, at the price of distributed operations and of transactions that are only eventually consistent, because each service has its own database ✅[^msmicro].
- **Not needed** for a program with one business area: there is nothing to separate.

### 3. Rule 1: each business area shows a small public surface and hides the rest
- **Rule.** Other code may use only the few names an area publishes, its *public surface*. It works like a shop counter: customers are served at the counter and do not walk into the stockroom. Example: `inventory` publishes `take` and `product`, and keeps its tables, queries and stock rules private.
- **Why.** Parnas's criterion for dividing a system: give each module one design decision to keep to itself, and choose its interface so that it tells the rest of the system as little as it can about how the module works. Among the benefits he expected from modules: one can be changed without changing the others, and the system can be understood one module at a time ✅[^parnas].
- **Without it.** In the layer-folder program of each lab, the orders code wrote inventory's storage directly, and stock went to −5 (Go) and −3 (Rust) ✅[^go2][^rs2]. In the Rust lab's folder-per-area program the same order was refused and stock stayed at 2 ✅[^rs2].
- **Enforced by.** The language's visibility rules, once each area is a unit the compiler treats as closed: importing another area's private package failed the Go build (`use of internal package … not allowed`) ✅[^go1], and calling a function that another crate keeps to itself failed the Rust build (`error[E0603]: function audit_log is private`) ✅[^rs1]; a crate is the unit the Rust compiler checks at one time, and each area was one crate. Where the language cannot express it, a lint that knows the folders can: `software-design/architecture-styles/vertical-slice-architecture.md` has a tested configuration.
- **Shown in.** Go: §1. Rust: §1.

### 4. Rule 2: the area that needs something declares the interface, and one place wires
- **Rule.** An area that needs another's help declares a small interface in its own words, areas never import each other, and the *composition root* connects them. The composition root is the program's entry point, used like a switchboard where every cable is plugged in once. Example: `orders` declares `StockReserver` with the one operation it calls; the entry point builds `inventory` and hands it to `orders` as its `StockReserver`.
- **Why.** It is ports and adapters applied between areas: the application talks to the outside through ports, and an adapter on the outside converts between a technology and the port ✅[^cockburn]. Mark Seemann, whose book describes the pattern, defines the composition root as the one place in an application, ideally the only one and as near the entry point as it can be, where its modules are put together ✅[^seemann]. Why the consumer owns the interface, and how much the root should wire: `software-design/design-principles/dependency-inversion.md`, `software-design/design-principles/interface-segregation.md`, `software-design/oop/dependency-injection.md` (shapes W1 to W3).
- **Without it.** Two areas that import each other do not build once each is its own package or crate: `import cycle not allowed` in Go ✅[^go1], `cyclic package dependency` in Rust ✅[^rs1]. A one-way import is the quieter failure, because it builds: with `orders` importing `inventory`, `go build` exited 0 and only the lab's script over the import graph reported `RULE 1 BROKEN: internal/orders imports internal/inventory` ✅[^go2].
- **Enforced by.** The compiler or build tool for cycles. For a one-way import: a script over the import graph run in continuous integration (CI, the automated checks on every change), a dependency list per area that a reviewer can read (in the Rust lab no area crate lists another area ✅[^rs2]), or a boundaries lint.
- **Shown in.** Go: §2 and §3. Rust: §2.

### 5. Rule 3: the shared kernel stays small and changes rarely
- **Rule.** The *shared kernel* is the handful of types every area uses, like the measuring units on a building site: everyone uses metres and nobody redefines them alone. Example: `OrderId`, `Sku`, `Money`. It holds stable value types only: no input or output, and no rule that belongs to one area.
- **Why.** Evans's Shared Kernel pattern: two teams agree on a part of the model that both will use, draw a line around it, keep it small, and change it only after asking the other team ✅[^evans]. The other relationships between areas: `software-design/ddd/bounded-contexts.md`.
- **Without it.** Most of the program depends on the kernel, so a change to it reaches most of the program. In Go, 5 of the lab module's 9 other packages depended on it; in a re-run that started with an empty cache, adding one method re-ran the tests of the 3 test packages that depend on it and left the one that does not cached ✅[^go1]. In Rust, an edit to one function body in the kernel crate recompiled all 8 crates of the workspace ✅[^rs1]. Whatever is placed in it also becomes reachable from every area.
- **Enforced by.** Its size is a matter for review. Its direction can be checked: the same import-graph script reported a kernel or technical package importing an area (`RULE 2 BROKEN`) while the build passed ✅[^go2].
- **Shown in.** Go: §4. Rust: §4.

### 6. Rule 4: data crosses a boundary in a shape made for that direction
- **Rule.** Where data enters or leaves the program (a request coming in, a response going out, an event sent to a message broker, which is a server that passes messages from one program to others), it travels as a *data transfer object* (DTO): a type that exists only to define the wire format. It is the customs form, not the goods: it lists what may cross. There is one per direction, and the business types are never serialised directly.
- **Why.** A DTO carries data between processes and keeps serialisation in one place, with an assembler converting between it and the domain objects, which gives one clear point at which the wire format changes ✅[^dto]. Which data may cross a boundary: `software-design/architecture-styles/clean-architecture.md`.
- **Without it.** Going out: the serialised business type exposed a payment token, and renaming one of its fields changed the output, while the response DTO's output stayed the same ✅[^go1]. Coming in: a request body decoded straight into the business type set the order's ID, total and payment token without an error, and the request DTO, decoded with unknown fields disallowed, refused the same body (`unknown field "ID"`) ✅[^go2]; in Rust a body with an undeclared field was answered 422 by a strict request DTO and accepted with 201 by a lenient one ✅[^rs2].
- **Enforced by.** Keeping the serialisation library out of the area's dependency list where the build tool allows it: a serialisation derive on the Rust business type failed with `error[E0433]` ✅[^rs2]. And a test that pins the exact wire text.
- **Shown in.** Go: §5, then `go/packages-modules/service-transports-and-integrations.md` §2 and `go/packages-modules/service-messaging-and-outbox.md` §2. Rust: §5, then `rust/project-structure/service-transports-and-integrations.md` §2 and `rust/project-structure/service-messaging-and-outbox.md` §1. Where the DTOs of HTTP (Hypertext Transfer Protocol) requests and responses live differs: in the area's own package in the Go doc, in the program's edge crate in the Rust doc.

### 7. Rule 5: the coordinating function opens the transaction and passes it
- **Rule.** A use case that writes in two areas has one coordinating function. It opens the database *transaction*, a group of writes that all happen or none do, like the debit and the credit of a bank transfer, and hands it as an explicit parameter to every area function it calls.
- **Why.** Only the coordinator knows where the use case starts and ends. The pattern catalogue of *Patterns of Enterprise Application Architecture* gives this job to the service layer, which controls transactions and coordinates the response of each operation ✅[^servicelayer].
- **Without it.** Go, with the transaction carried implicitly in the request's context and stores that fall back to the pool when the context holds none: one call was given the wrong context and still compiled; after a declined payment the order was gone (`orders=0`) but stock had dropped from 10 to 3 ✅[^go2]. Rust: an area function that takes the connection pool, called while its caller held a transaction, kept its write after the rollback (`B-2=49 (kept: it was never in the transaction)`), and with a pool of one connection and an acquire timeout of 1000 ms it failed after 1002 ms, waiting for the connection its caller held ✅[^rs2].
- **Enforced by.** The type of the parameter: a function that must run inside its caller's transaction takes the transaction, not the pool; in the Go lab, passing the pool then failed to compile ✅[^go1].
- **Shown in.** Go: §7. Rust: §6.

### 8. Rule 6: a screen that reads across areas gets a read model
- **Rule.** A screen that lists data owned by several areas (orders with product names and the stock left) is served by a *read model*: one read-only query written for that screen. It is the printed timetable compiled from several departments' records: readers consult it, and nobody changes a record through it. Every write still goes through the owning area.
- **Why.** Calling each area's public function once per row costs one query per row (the N+1 pattern: `performance/database-query-performance.md`). Keeping a read model apart from the write model on one shared database is the basic form of command query responsibility segregation (CQRS): the read model returns shapes made for presentation and holds no business logic, and queries never alter data ✅[^cqrs].
- **Without it.** For 5 rows, going through the areas took 6 queries and the read model 1, with the same rows returned, in both labs ✅[^go2][^rs2].
- **Enforced by.** Convention only: one place for such queries, which imports no business area and never writes (in both labs it depends on no area ✅[^go2][^rs2]). Its cost is that it names the tables of several areas, so a schema change in any of them can break it; one place keeps such queries findable.
- **Shown in.** Go: §6. Rust: §9. Commands and queries inside one area: `software-design/architecture-styles/use-case-folders.md` (option D).

### 9. The rules at the edges
| Edge | Rule | What the labs showed | Where to read |
|---|---|---|---|
| Schema migrations (ordered scripts that change the database's tables) | One history per database, not one per area | Rust, sqlx 0.9.1 with its migrator at default settings: a migration folder per area on one database failed, because the second folder did not contain a migration that was already applied (`VersionMissing(1)`); it ran once the migrator was told to ignore missing migrations ✅[^rs1] | Go §8; Rust §7; `postgresql/operations-and-migrations.md` |
| Transports: HTTP, WebSocket, a broker consumer, a client for another company's API (application programming interface) | Each is an adapter at the edge: it converts and calls the application ✅[^cockburn]. Each program (an API program, a worker program) composes only what it needs | Go: the orders package depended on no third-party package; the API binary linked no broker client and the worker binary no WebSocket library ✅[^go2]. Rust: the broker client was not below the API program, and the HTTP framework was not below the worker ✅[^rs2] | Go and Rust `service-transports-and-integrations.md` §1 and §5; `software-design/architecture-styles/hexagonal-architecture.md` |
| Events to a message broker | A database change and a broker message usually cannot share one transaction: the database or the broker may not support a distributed transaction, and tying the service to both is often unwanted. Write the message as a row in the same transaction (the *transactional outbox*), let a separate relay send it, and make the consumer *idempotent* (handling a message twice gives the same result as once), because the relay may send it twice ✅[^outbox][^idempotent] | Publishing from inside the use case told a consumer about an order that was then rolled back, in both labs ✅[^go2][^rs2] | Go and Rust `service-messaging-and-outbox.md`; `postgresql/queues-and-events.md` |
| Configuration | Values that vary between deploys come from environment variables ✅[^12factor]; each owner declares its own, and the composition root loads and checks all of them once, before anything starts | See the owning doc | `operations/config-at-startup.md`; Go and Rust `service-configuration.md` |

### 10. How Go and Rust enforce each rule
Every cell comes from the Go and Rust docs. Section numbers refer to `go/packages-modules/service-with-internal-modules.md` (Go) and `rust/project-structure/structuring-a-service-with-many-modules.md` (Rust) unless another doc is named.

| Rule | Go mechanism | Rust mechanism | Where to read |
|---|---|---|---|
| 1. Public surface | One package per area under `internal/`; its exported identifiers are the surface; a nested `internal/` hides sub-packages | One crate per area in a workspace: `pub` items are the surface, and `pub(crate)` stops at the crate. As modules of one crate, the same boundaries are conventions | Go §1; Rust §1 |
| 2. Interface and wiring | The consuming package declares an interface with only the methods it calls; `main` wires; the `go` command refuses import cycles, and a `go list` script finds one-way imports | The consuming crate declares a trait; the binary crate implements it on a local adapter type, which the orphan rule requires (`E0117`: a trait from another crate can be implemented only for a type of the current crate); Cargo refuses crate cycles | Go §2, §3, and `go/packages-modules/service-structure-deep-dive.md` §2.3 for the script; Rust §2 |
| 3. Shared kernel | A `kernel` package of value types that imports nothing from the module | A `kernel` crate of value types that every crate depends on | Go §4; Rust §4 |
| 4. DTO per direction | A request struct (`orders.CreateRequest`) and a response struct (`orders.Response`) apart from the domain type; the request is decoded with unknown fields rejected; a golden-file test pins the output | Serialisation derives only on the DTOs at the edge; `TryFrom` converts a request DTO into a validating domain input type; a test pins the JSON (JavaScript Object Notation) text | Go §5; Rust §5 |
| 5. Explicit transaction | An area method takes `*sql.Tx`, or an interface that both `*sql.DB` and `*sql.Tx` satisfy. The other way, a context value, compiled when a call was handed the wrong context | An area function takes a `&mut` connection; the coordinator calls `pool.begin()` and passes `&mut *tx` | Go §7; Rust §6 |
| 6. Read model | A package under `internal/queries/` with one `SELECT … JOIN` | A `queries` crate that depends only on the database library | Go §6; Rust §9 |

## Worked example
Placing an order that then fails, in pseudo-code that belongs to no language. The comments name the rule each line applies.
```text
function place_order(pool, stock: StockReserver, pay: PaymentGateway, request):
    input = NewOrder.from(request)             # rule 4: request DTO -> checked business input
    tx = pool.begin()                          # rule 5: the coordinator opens the transaction
    stock.take(tx, input.sku, input.quantity)  # rules 2 and 5: inventory, through orders' interface, in tx
    order = orders_store.insert(tx, input)     # rule 1: storage is private to orders
    if pay.authorize(order.total) is declined:
        tx.rollback()                          # both writes disappear together
        return Declined
    tx.commit()
    return OrderResponse.from(order)           # rule 4: response DTO
```
What the labs printed for this flow, with the write handed the transaction and with one write outside it:

| Step | Go lab (PostgreSQL 17.12) ✅[^go2] | Rust lab (sqlx 0.9.1, SQLite) ✅[^rs1] |
|---|---|---|
| Start | `orders=0 pen_in_stock=10` | `stock(A-1)=5, orders=0` |
| An accepted order of 2 | `orders=1 pen_in_stock=8` | `stock(A-1)=3, orders=1` |
| A failing order, transaction passed explicitly | Payment declined: `orders=1 pen_in_stock=8`, nothing changed | Duplicate order id: `stock(A-1)=3, orders=1`, nothing changed |
| A failing order with one write outside the transaction | From `orders=0 pen_in_stock=10`, an order of 7 declined: `orders=0 pen_in_stock=3` | The same call without a transaction: `stock(A-1)=1, orders=1` |

In the last row the stock left the warehouse for an order that does not exist. The code and the full output: Go doc, §7 and Worked example; Rust doc, §6 and Worked example.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Someone objects that "modular monolith" is not an architecture | The author of the pattern catalogue argues that the term describes the internal structure of one component, and that "domain-oriented component" may be the more accurate name ✅[^richardson7]; another practitioner notes that people interpret the term differently ✅[^grzybek] | None of the sources read defines the name as a standard (How it works §1). Argue about the properties (one deployable, business areas, checked boundaries), not the label |
| The areas are folders inside one compilation unit, and nothing checks them | Everything builds: in the Rust lab's one-crate variant, a call into another area's crate-private function and a cycle between two areas compiled and ran ✅[^rs1] | Visibility rules stop at the unit the compiler treats as closed. One practitioner's advice for this style is to let the compiler enforce the boundaries where it can, ahead of team discipline or tools that check after compilation ✅[^brown] |
| Two areas keep needing each other's private data | Interfaces multiply, or the kernel grows | The boundary is probably in the wrong place. Moving it inside one program is a refactoring; between services it is much harder, which is the argument for finding boundaries in one program first ✅[^monolithfirst] |
| A library whose public types are plain data, not a service's internals | Rule 4 does not apply as written: such types are expected to be serialisable | The rule keeps a service's business types apart from its wire format; for a data library the types are the format. The Rust doc, §5, has the case |
| An operation with one statement in one area | It needs no transaction handed in | Rule 5 is about writes in two areas that must succeed or fail together. Go §7 and Rust §6 show a parameter type that accepts either the pool or a transaction |
| The read model is moved to a data store of its own | Reads can lag behind writes, and the two stores must be kept in step ✅[^cqrs] | Rule 6 as written keeps one database, where a join is always current |
| An area is later extracted into its own service | The area's interfaces can become the contracts between the services ✅[^tw]. Rules 5 and 6 do not carry over: each service has its own database, so the shared transaction becomes an eventually consistent one ✅[^msmicro], and a query over two services' data has to call each service and join the results in memory, or use CQRS ✅[^apicomp] | A shared transaction and a shared database are what one program gives. Whether a carefully modular program is in fact easy to split later is not settled: the monolith-first page records the counter-argument that keeping one program modular enough takes a great deal of discipline, perhaps too much; its author says he has heard too few accounts of such a split working out, and calls all advice on the choice tentative ✅[^monolithfirst] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Folders by technical layer | Familiar: it is the typical layout of a Ruby on Rails application ✅[^shopify]; nothing to decide per feature | An area's code sits in every layer folder (4 folders held inventory files in the Rust lab; in the Go lab 4 non-test files, one per layer folder, mention `Order`), and nothing stops one area writing another's storage ✅[^go2][^rs2]. A field added to one area's type re-ran all 3 test packages in the Go layer-folder program ✅[^go2] |
| Modular monolith, boundaries kept by convention | One place per area; no build setup; cheap to start | A crate-private call across areas and a cycle compiled (Rust, one crate) ✅[^rs1]; a one-way import between areas built (Go) ✅[^go2]. Fowler's premium entry grants that nothing in theory stops one program from having well-defined module boundaries, and adds that in practice they seem too easy to breach ✅[^premium] |
| Modular monolith, boundaries a tool checks | A violation fails the build or the CI check, with a message that names it ✅[^go1][^rs1][^go2]; still one deploy, local calls and transactions across areas ✅[^msmono] | More packages or crates, and adapter code in the composition root; every change to the kernel reaches all areas ✅[^rs1]; rules beyond visibility and cycles need a script or lint that someone maintains ✅[^go2]; still one technology stack and one unit to scale ✅[^msmono] |
| Separate services | Independent deployment, a technology stack per service, separate scaling, availability and security ✅[^msmicro] | Distributed operations that are harder to understand and troubleshoot, eventually consistent transactions, runtime coupling between services ✅[^msmicro]; the microservice premium ✅[^premium]; boundaries that are much harder to move ✅[^monolithfirst] |

One codebase's route from the second row to the third: it first measured boundary violations with a tool run in CI, and planned to enforce the boundaries programmatically later ✅[^shopify].

## Takeaways
- One deployable program, divided by business area, with boundaries a tool checks. A boundary that nothing checks is a convention: it compiled when broken in both labs ✅[^go2][^rs1].
- Publish a small surface per area and keep storage, rules and wire shapes private. [rule-candidate]
- The area that needs help declares the interface; areas do not import each other; the entry point wires them. [rule-candidate]
- Keep the shared kernel to stable value types with no input or output. [rule-candidate]
- One DTO per direction at every boundary; never serialise a business type. [rule-candidate]
- The coordinating function opens the transaction and passes it as a parameter. [rule-candidate]
- A screen that reads across areas gets one read-only query of its own. [rule-candidate]
- Choose separate services for independent deployment, a technology stack per service or separate scaling ✅[^msmicro], and accept the distributed costs, the microservice premium ✅[^premium]. Modularity alone does not require them: both labs got boundaries that a tool checks inside one program ✅[^go1][^rs1].

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/go/go-project-init-2026-12-15/` — Go lab of 2026-12-15, Go 1.27.4 on linux/amd64 in the `golang:1.27.4` image, one run per script: `out/run-service.txt` (B1 the import cycle; B2 the nested `internal/` package; B3 the pool passed where a transaction is required; B4 the packages that depend on the kernel; B5 the business type against the response DTO, before and after a field rename) and `out/rerun-b4.txt` (tests re-run after a kernel change, empty cache). [^go1]
- `research/go/go-service-structure-2026-12-15/` — Go lab of 2026-12-15, Go 1.27.4 on linux/amd64, PostgreSQL 17.12, one run per script: `out/run-structure.txt` (S0 the import listing; S1 what each binary links; S4 imports the compiler accepts and the `go list` script reports; S6 the layer-folder program; S7 what one change re-tests), `out/run-edges.txt` (E1 a request decoded into the business type and into the request DTO) and `out/run-db.txt` (D1 the transaction passed explicitly and carried in the context, and 6 queries against 1; D3 the dual write). [^go2]
- `research/rust/rust-project-init-2026-12-15/` — Rust lab of 2026-12-15, Rust and Cargo 1.100.1 on Windows 11 x64, one run per script: `out/e5_cycles.txt` (the crate cycle), `out/e7_shapes_compile.txt` (crates recompiled after a kernel edit), `out/e8_facade.txt` (the crate-private call across crates, and the same code as modules of one crate) and `out/e9_sqlx_checkout.txt` (sqlx 0.9.1 on SQLite: the checkout with and without a transaction; a migration folder per module). [^rs1]
- `research/rust/rust-service-structure-2026-12-15/` — Rust lab of 2026-12-15, the same toolchain, PostgreSQL 17.12, one run per scenario: `out/s1-structure.txt` (layer folders against area folders; each crate's dependencies; a serialisation derive on a business type; a pool-taking function inside its caller's transaction), `out/s2-http-dto.txt` (strict and lenient request DTOs), `out/s4-dual-write-and-outbox.txt`, `out/s7-read-model.txt` (6 statements against 1) and `out/s8-worker.txt` (what each program depends on). [^rs2]
- [On the Criteria To Be Used in Decomposing Systems into Modules](https://wstomv.win.tue.nl/edu/2ip30/references/criteria_for_modularization.pdf) — D. L. Parnas, Communications of the ACM, volume 15, number 12, December 1972 (a copy on a university course site). Rank 1. Backs: rule 1 (information hiding as the criterion; the expected benefits). [^parnas]
- [Domain-Driven Design Reference: Definitions and Pattern Summaries](https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf) — Eric Evans, Domain Language, Inc., 2015. Rank 1. Backs: rule 3 (the Shared Kernel pattern). [^evans]
- [Hexagonal architecture: the original 2005 article](https://alistair.cockburn.us/hexagonal-architecture/) — Alistair Cockburn, 2005. Rank 1. Backs: rule 2 and the transports edge (ports, adapters that convert). [^cockburn]
- [Composition Root](https://blog.ploeh.dk/2011/07/28/CompositionRoot/) — Mark Seemann, 2011 (the date in the URL is 2011-07-28). Rank 1. Backs: rule 2 (the definition of the composition root, by the author whose book describes the pattern). [^seemann]
- [Microservice Premium](https://martinfowler.com/bliki/MicroservicePremium.html) — Martin Fowler, 13 May 2015. Rank 1. Backs: Problem, How it works §2, Trade-offs, Takeaways (the entry that names the term: what the premium is and its author's guideline; his remark on module boundaries in one program, under Trade-offs only). [^premium]
- [The Twelve-Factor App: III. Config](https://12factor.net/config) — Adam Wiggins, last updated 2017. Rank 1. Backs: the configuration edge. [^12factor]
- [Command Query Responsibility Segregation (CQRS) pattern](https://learn.microsoft.com/en-us/azure/architecture/patterns/cqrs) — Microsoft, Azure Architecture Center, last updated 2025-02-21. Rank 1. Backs: rule 6 and Edge cases (read and write models on one data store; separate stores and consistency). [^cqrs]
- [Modular Monolith: Is This the Trend in Software Architecture?](https://arxiv.org/html/2401.11867v1) — Ruoyu Su and Xiaozhou Li, arXiv:2401.11867, submitted 22 January 2024. Rank 2. Backs: How it works §1 (the review's method, counts, definition, frameworks). [^su2024]
- [Data Transfer Object](https://martinfowler.com/eaaCatalog/dataTransferObject.html) — Martin Fowler (the pattern catalog of *Patterns of Enterprise Application Architecture*), 2003, with a note of 2013. Rank 3. Backs: rule 4. [^dto]
- [Service Layer](https://martinfowler.com/eaaCatalog/serviceLayer.html) — Randy Stafford (the pattern catalog of *Patterns of Enterprise Application Architecture*), 2003. Rank 3. Backs: rule 5. [^servicelayer]
- [Pattern: Monolithic Architecture](https://microservices.io/patterns/monolithic.html) — Chris Richardson, microservices.io, living (read 2026-12-16). Rank 3. Backs: How it works §1 and §2, Trade-offs (benefits, drawbacks, modularising the monolith). [^msmono]
- [Pattern: Microservice Architecture](https://microservices.io/patterns/microservices.html) — Chris Richardson, microservices.io, living (read 2026-12-16). Rank 3. Backs: How it works §2, Edge cases, Trade-offs, Takeaways (benefits and drawbacks of separate services). [^msmicro]
- [Pattern: Transactional outbox](https://microservices.io/patterns/data/transactional-outbox.html) — Chris Richardson, microservices.io, living (read 2026-12-16). Rank 3. Backs: the events edge (the outbox, the relay, repeated sends). [^outbox]
- [Pattern: Idempotent Consumer](https://microservices.io/patterns/communication-style/idempotent-consumer.html) — Chris Richardson, microservices.io, living (read 2026-12-16). Rank 3. Backs: the events edge (what idempotent means). [^idempotent]
- [Pattern: API Composition](https://microservices.io/patterns/data/api-composition.html) — Chris Richardson, microservices.io, living (read 2026-12-16). Rank 3. Backs: Edge cases (queries that join data from several services). [^apicomp]
- [Deconstructing the Monolith: Designing Software that Maximizes Developer Productivity](https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity) — Kirsten Westeinde, Shopify Engineering, 21 February 2019. Rank 4. Backs: Problem, How it works §1, Trade-offs (the definition, the layer-organised codebase, the violation-tracking tool). [^shopify]
- [When (modular) monolith is the better way to build software](https://www.thoughtworks.com/en-us/insights/blog/microservices/modular-monolith-better-way-build-software) — Rahul Garg, Thoughtworks, 3 June 2023. Rank 4. Backs: How it works §1, Edge cases (the term's use; interfaces as later contracts). [^tw]
- [How modular can your monolith go? Part 7 - no such thing as a modular monolith?](https://microservices.io/post/architecture/2024/05/13/how-modular-can-your-monolith-go-part-7-no-such-thing-as-a-modular-monolith.html) — Chris Richardson, a post on microservices.io, 2024 (the date in the URL is 2024-05-13). Rank 6. Backs: Edge cases (the objection to the name). [^richardson7]
- [Monolith First](https://martinfowler.com/bliki/MonolithFirst.html) — Martin Fowler, personal site, 3 June 2015. Rank 6. Backs: Edge cases, Trade-offs (the monolith-first argument, which the page credits to the author's colleagues: boundaries are hard to get right early and harder to move between services; the counter-argument and the author's own reservations). [^monolithfirst]
- [Modular monolith and "package by component"](https://simonbrown.je/modular-monolith) — Simon Brown, personal site, a republish of a 2016 blog post (read 2026-12-16). Rank 6. Backs: Edge cases (compiler-enforced boundaries preferred). [^brown]
- [Modular Monolith: A Primer](https://www.kamilgrzybek.com/blog/posts/modular-monolith-primer) — Kamil Grzybek, personal blog, 2 December 2019. Rank 6. Backs: Edge cases (the term is interpreted differently). [^grzybek]

## Related
- `go/packages-modules/service-with-internal-modules.md` — the six rules in Go, with the lab runs.
- `rust/project-structure/structuring-a-service-with-many-modules.md` — the six rules in Rust, with the lab runs.
- `nodejs/express-service/service-with-business-areas.md` — the six rules in Node.js with TypeScript and Express, with the lab runs.
- `nestjs/project-structure/service-with-business-area-modules.md` — the same rules in NestJS, with the lab runs and what a Nest module's `exports` does and does not enforce.
- `go/packages-modules/service-structure-deep-dive.md` and `rust/project-structure/service-structure-deep-dive.md` — every option each lab tried, and one request followed through the folders.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters, the shape rule 2 applies between areas.
- `software-design/architecture-styles/vertical-slice-architecture.md` — the slice rule and a tested boundaries lint.
- `software-design/architecture-styles/use-case-folders.md` — folders inside one area, including commands and queries.
- `software-design/architecture-styles/combining-styles.md` — which style each import rule comes from.
- `software-design/architecture-styles/screaming-architecture-deep-dive.md` — packaging by layer, by feature and by component.
- `software-design/ddd/bounded-contexts.md` — finding the areas; the shared kernel among the context relationships.
- `software-design/oop/dependency-injection.md` — composition-root shapes W1 to W3 for a modular monolith.
- `software-design/design-principles/dependency-inversion.md` and `software-design/design-principles/interface-segregation.md` — why the consumer owns a small interface.
- `software-design/design-principles/cohesion-and-coupling.md` and `software-design/design-principles/separation-of-concerns.md` — the measures behind "boundary".
- `operations/config-at-startup.md` — configuration declared per owner and checked once at startup.
- `performance/database-query-performance.md` — the N+1 query pattern.
- `postgresql/queues-and-events.md` — the outbox and the idempotent consumer on PostgreSQL.
