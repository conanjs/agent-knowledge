---
schema: knowledge-doc/v1
type: concept
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express, Node.js 24.22.1, TypeScript 6.0.3 compiled to CommonJS, lab of 2026-12-16, one run per probe", "PostgreSQL 17.12 through @nestjs/typeorm 12.0.3, TypeORM 1.1.4 and pg 8.23.1", "eslint 10.17.0 with typescript-eslint 8.76.0 and eslint-plugin-boundaries 7.4.5, dependency-cruiser 18.9.1, pnpm 12.21.0, Vitest 5.1.2", "one service with three business areas, one of them with rings; Robert C. Martin's 2012 article and docs.nestjs.com read 2026-12-16"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, project-structure, clean-architecture, dependency-rule, use-case, ports, useFactory, domain-model, repository, mapper, unit-of-work, eslint-boundaries, dependency-cruiser, no-restricted-imports, public-surface, modular-monolith]
ranked-sources: true
---

# Clean Architecture rings inside one business area of a NestJS service

## Summary
**TL;DR:** A business area that has real rules gets three folders, `domain/`, `application/` and `adapters/`, and the dependency rule of Clean Architecture between them: `domain/` imports only itself and `kernel/`, `application/` (the use cases) only `domain/`, its own ports and `kernel/`, and neither imports a package. In the lab the use cases are plain classes with no decorator that the area's Nest module builds with `useFactory`; the service built, passed 10 unit tests, started on PostgreSQL and answered `POST /orders` with 201 ✅[^lab]. `tsc` accepted 13 of the 14 forbidden imports that were tried (the fourteenth failed for a missing type declaration, not for a ring), and two ESLint rule sets and dependency-cruiser each refused all 14 ✅[^lab]. The area's public files are marked by place, with no `index.ts` and no list: a file directly in the area folder is public, every subfolder is private. That marker fails open: a helper saved in the area folder was importable from outside at once, and no tool objected ✅[^lab]. The price for the one area was 21 files where the flat version had 13 ✅[^lab], so the two flat areas of the same service stayed flat under the same rule files.
**Use this when:** an area of a NestJS service has rules worth testing without Nest and a database; you decide whether a use case may carry `@Injectable()`; you write lint rules for `domain/` and `application/`; or you decide how an area marks its public files without an `index.ts` or a list.
**Not this doc:** the area layout itself, ports between areas and the five ways to mark public files → `nestjs/project-structure/service-with-business-area-modules.md`; the rings, the dependency rule and the port kinds in any language → `software-design/architecture-styles/clean-architecture.md`; transactions with TypeORM → `nestjs/concurrency/transactions-and-unit-of-work.md`.

## Problem
In the flat area layout, the class that holds the rules of an order is `OrdersService`: it carries `@Injectable()`, takes TypeORM's `DataSource` in its constructor, returns the TypeORM entity, and its unit test builds it with `Test.createTestingModule()` ✅[^lab-surface]. That is fine for an area with little logic. For an area whose rules grow, it means that the rules cannot be read or tested without the framework and the ORM (object-relational mapper: the library that maps classes to tables), and that nothing stops a rule from reaching for a repository or a decorator. Martin's article names the goal: business rules that "can be tested without the UI, Database, Web Server, or any other external element" ✅[^martin]. NestJS pulls the other way: a provider class is normally marked with `@Injectable()`, which "attaches metadata to the class" so that the container can manage it ✅[^docs-components].

## Mental model
**Analogy:** a workshop with three rooms, one inside the other. The inner room holds the rule book (the domain). The middle room holds the foremen, who follow written procedures (the use cases) and hand job slips through a hatch (a port); they never see who takes the slip. The outer room holds the machines and the loading dock (adapters, the framework, the database). People may walk inward; nobody in an inner room knows the names of the machines. The shop's front office (the area's Nest module) is in the outer room, and it is the only one who knows which machine answers which hatch.

Terms: a **ring** is one layer of Clean Architecture; the **dependency rule** says an import points only from an outer ring to an inner one; a **use case** is one class that carries out one request; a **port** is an interface an inner ring declares and an outer ring implements; an **adapter** is an outer class that converts between the use cases and something outside (HTTP, a table); a **business area** is a part of the service that owns its rules and tables; a **module** is a Nest module (a class with `@Module()`).

**Artifact:** the lab's whole project. Every entry under `shop/` is a file or folder of the lab, and the three rings are marked ✅[^lab]:

```
shop/
  package.json                    # the one package: dependencies and scripts
  tsconfig.json                   # type-check only (noEmit) of src/ and test/
  tsconfig.build.json             # the build: rootDir src, outDir dist, *.spec.ts excluded
  vitest.config.mts               # unit tests: src/**/*.spec.ts
  eslint.config.mjs               # boundary and ring rules, eslint-plugin-boundaries
  eslint.core.config.mjs          # the same rules with ESLint's built-in no-restricted-imports
  .dependency-cruiser.cjs         # the same rules on the import graph, plus "no import cycles"
  src/
    main.ts                       # program 1, the API: reads process.env, creates the app, listens
    api.module.ts                 # composition root of the API: binds orders' ports to inventory and payments
    api.setup.ts                  # setUpApi(app): body limit, WebSocket adapter, shutdown hooks
    worker.ts                     # program 2, the worker: an application context, no HTTP
    worker.module.ts              # composition root of the worker: outbox relay, inventory consumer
    migrate.ts                    # program 3, an admin command: applies the migrations
    areas/
      orders/                     # AN AREA WITH RINGS. public: the 3 files in this folder; every subfolder is private
        orders.module.ts          # public. OUTER ring: the wiring; builds each use case with useFactory
        orders.ports.ts           # public. APPLICATION ring: StockReserver, PaymentGateway, the ports to other areas
        orders.config.ts          # public. OUTER ring: the ORDERS_ settings (zod, platform/config)
        domain/                   # DOMAIN ring (Martin: entities). imports itself and kernel/ only
          order.ts                # class Order, assertQuantity(), priceOrder(): the rules, no decorator
          order.spec.ts           # unit test of the rules; imports vitest, kernel and ./order
        application/              # APPLICATION ring (Martin: use cases). imports domain/, *.ports.ts, kernel/
          place-order.ts          # use case PlaceOrder: a plain class, every dependency a port
          list-recent-orders.ts   # use case ListRecentOrders
          ports.ts                # interfaces UnitOfWork, OrderRepository, OrderEventPublisher, OrderNotifier
          order-view.ts           # the output model a use case returns, and toOrderView()
          place-order.spec.ts     # unit test: new PlaceOrder(...) with a fake behind every port
        adapters/                 # OUTER ring (Martin: interface adapters, and here also frameworks). may import all
          http/
            orders.controller.ts      # @Controller: request DTO in, use case, response DTO out
            create-order.request.ts, order.response.ts   # request DTO (data transfer object) with class-validator rules; response DTO built from an OrderView
          ws/
            orders.gateway.ts         # @WebSocketGateway: tells clients about each committed order
            orders.feed.ts            # implements OrderNotifier; the gateway subscribes to it
          persistence/
            order.row.ts              # the TypeORM entity of the orders table, class OrderRow
            order.mapper.ts           # toOrder(row), toNewRow(order): between OrderRow and the domain's Order
            typeorm-order.repository.ts   # implements OrderRepository
            typeorm-unit-of-work.ts       # implements UnitOfWork with a TypeORM transaction
          outbox/
            outbox-order-events.ts    # implements OrderEventPublisher: a row of the outbox table
            order-placed.event.ts     # the wire contract of "orders.order-placed.v1"
      inventory/                  # A FLAT AREA, no rings. public: the 3 files in this folder
        inventory.module.ts       # public. exports InventoryService and OrderPlacedHandler
        inventory.service.ts      # public. the facade: take(tx, sku, qty), product(sku)
        sales.handler.ts          # public. inbound adapter for the order-placed event
        internal/                 # private
          inventory.store.ts      # the area's only code for the stock table (the read model under queries/ reads that table too)
          stock-rules.ts, stock-rules.spec.ts   # a private rule and its unit test
          stock.entity.ts, sales.entity.ts   # TypeORM entities: StockEntity; UnitsSoldEntity, ProcessedEventEntity
          dto/order-placed.message.ts   # inventory's own view of the order-placed event
      payments/                   # A FLAT AREA, no rings. public: the 3 files in this folder
        payments.module.ts, payments.config.ts   # public. the module; the PAYMENTS_ settings
        payments.service.ts       # public. authorize(amount, idempotencyKey), with the retry rule
        payments.service.spec.ts  # unit test of the retry rule
        internal/provider/        # private: provider.client.ts, provider.dto.ts, the external API
    kernel/                       # the few types every area shares; imports nothing
      sku.ts, money.ts, domain-error.ts   # Sku, Cents, DomainError
      transaction.ts              # TransactionHandle: an open transaction as code without a database sees it
      index.ts                    # re-exports the four files
    platform/                     # technical parts with no business rule; an index.ts in each folder
      config/                     # index.ts, section.ts, settings.module.ts, secret.ts
      database/                   # index.ts, database.module.ts, database.config.ts, statement-counter.ts, tx.ts (Tx, inTransaction, asTx)
      di/                         # index.ts, bind-port.ts
      http/                       # index.ts, http-edge.module.ts, http.config.ts, domain-error.filter.ts
      outbox/                     # index.ts, outbox.ts, outbox.entity.ts, outbox.module.ts, outbox.relay.ts
      redis/                      # index.ts, redis.module.ts, redis.config.ts, redis.streams.ts
      ws/                         # index.ts, bounded-broadcast.ts
    queries/order-summaries/      # a read model over two areas' tables: index.ts, order-summaries.module.ts, .controller.ts, .query.ts
    migrations/                   # one history: index.ts and four files, 1765756800001-inventory-stock.ts to ...004-inventory-sales.ts
  test/
    orders.e2e-spec.ts, order-summaries.e2e-spec.ts   # end-to-end (e2e) tests of the API program; type-checked and linted, not run in this lab
    support/test-app.ts           # starts the program for one test file, in a schema of its own
    fakes/fake-provider.ts, fixtures/products.ts      # a stand-in payment provider; the rows every e2e test starts from
```

A project of its own would also have `nest-cli.json` and an e2e test configuration; the lab has neither, because it ran neither `nest build` nor the e2e tests. The lab's `pnpm-lock.yaml`, `pnpm-workspace.yaml` and a second `package.json` lie one folder above `shop/`.

## How it works

### 1. Three rings, and where each lives
Martin's figure has four rings: entities, use cases, interface adapters, frameworks and drivers. "source code dependencies can only point inwards", and the name of anything declared in an outer ring "must not be mentioned by the code in the an inner circle" ✅[^martin]. Four is not fixed: "the circles are schematic", but "The Dependency Rule always applies" ✅[^martin]. The lab checks three:

| Ring (Martin's name) | Place in the area | Holds | May import |
|---|---|---|---|
| Domain (entities) | `domain/` | The `Order` class and the rule functions | `domain/`, `kernel/` |
| Application (use cases) | `application/`, and the area's `*.ports.ts` | Use cases, their ports, the output model | `domain/`, `application/`, the area's `*.ports.ts`, `kernel/` |
| Outer (interface adapters, frameworks and drivers) | `adapters/`, `orders.module.ts`, `orders.config.ts` | Controller, gateway, repository, mapper, TypeORM entity, the module | All of the above, `platform/`, packages |

The two outer rings of the figure are one ring here. A Nest controller is a class with `@Controller()`, and the repository adapter carries `@Injectable()` and names TypeORM, so the lab's `adapters/` folder is both "interface adapters" and the place where the framework is named; no rule separates the two ✅[^lab]. Martin puts SQL in the adapters ring ("all the SQL should be restricted to this layer") and expects little code in the outermost one, "glue code" ✅[^martin]; in the lab that glue is `orders.module.ts`.

### 2. The allowed imports, and which tool checks each
Each row was one probe: one file with the import was added, four tools ran, the file was removed. `tsc` is the TypeScript compiler; the plugin is eslint-plugin-boundaries; ESLint core is the built-in rule `no-restricted-imports`. 0 means the tool accepted the import ✅[^lab].

| From | To | Rule | `tsc` | Plugin | ESLint core | dependency-cruiser |
|---|---|---|---|---|---|---|
| `domain/` | `application/`; `adapters/` (two probes) | forbidden | 0 | 1 | 1 | 1 |
| `domain/` | `@nestjs/common`; `typeorm`; `node:crypto` (three probes) | forbidden | 0 | 1 | 1 | 1 |
| `application/` | `adapters/` (also as a type-only import) | forbidden | 0 | 1 | 1 | 1 |
| `application/` | `@nestjs/common`; `typeorm` (two probes) | forbidden | 0 | 1 | 1 | 1 |
| `application/` | `platform/database` (type-only) | forbidden | 0 | 1 | 1 | 1 |
| `application/` | the area's `orders.config.ts` | forbidden | 0 | 1 | 1 | 1 |
| a `*.ports.ts` file in the area folder | `typeorm` | forbidden | 0 | 1 | 1 | 1 |
| a unit test in `application/` | `@nestjs/testing` | forbidden | 0 | 1 | 1 | 1 |
| `application/` | `domain/`, `orders.ports.ts` | allowed | 0 | 0 | 0 | 0 |
| `domain/` | `kernel/` | allowed | 0 | 0 | 0 | 0 |
| `adapters/` | `application/`, `domain/`, `platform/`, `@nestjs/common`, `typeorm` | allowed | 0 | 0 | 0 | 0 |
| a private file of the flat area `inventory` | `typeorm`, `@nestjs/common` | allowed: no ring rule applies | 0 | 0 | 0 | 0 |
| another area | any file of `orders`, public or private | forbidden | 0 | 1 | 1 | 1 |
| a program root, or a file under `test/` | a file in a subfolder of an area (`domain/`, `application/`, `adapters/`, `internal/`, a new `rules/`) | forbidden | 0 | 1 | 1 | 1 |
| a program root | the three files directly in `areas/orders/` | allowed | 0 | 0 | 0 | 0 |

- **`tsc` checked none of this.** It accepted every forbidden import of the table. An eighth probe, `application/` importing `pg`, did fail in `tsc`, with TS7016: the lockfile has no type declarations for `pg`, which has nothing to do with rings ✅[^lab].
- **The inner rings import no package at all**, which is stricter than a list of forbidden names: the rule files allow relative paths to the listed folders and refuse everything else, so `@nestjs/*`, `typeorm`, `pg` and Node.js modules need no entry of their own. A unit test of an inner ring may add `vitest` ✅[^lab].
- **dependency-cruiser** needs three rules. A rule's `path` is a regular expression on the file a dependency resolves to, and a group captured in `from` can be used as `$1` in `to` ✅[^depcruise-rules], so "`domain/` of an area imports only that area's `domain/` and `kernel/`" is one rule for every area.
- **eslint-plugin-boundaries** needs two options that are off by default: `checkInternals`, because the rings lie inside one element (the area) and the rule skips a dependency that "is internal to the same element", and `checkAllOrigins`, because it otherwise checks local files only and not packages ✅[^boundaries-deps]. The ring policies then select files by `fileInternalPath` (`domain/**`) ✅[^lab].
- **ESLint core** compares the text of the import path: its `patterns` take a `regex`, and the rule "applies to static imports only" ✅[^eslint-nri]. The lab's pattern for `domain/` refuses every path that starts with `../` and does not lead to `kernel`, which is wrong for a nested folder: a file in `domain/pricing/` importing `../order` was refused by ESLint core and accepted by the plugin and dependency-cruiser. Its import of `kernel/` (accepted) and of `application/` (refused) got the same answer from all three ✅[^lab].

```js
// .dependency-cruiser.cjs: two of the three ring rules (the third is for the unit tests of the inner rings); severity and comment left out, the constant notSpec written out
{ name: 'ring-domain-imports-domain-and-kernel-only', from: { path: '^src/areas/([^/]+)/domain/', pathNot: '\\.spec\\.ts$' }, to: { pathNot: '^src/areas/$1/domain/|^src/kernel/' } },
{ name: 'ring-application-imports-inward-only', from: { path: '^src/areas/([^/]+)/(application/|[^/]+\\.ports\\.ts$)', pathNot: '\\.spec\\.ts$' },
  to: { pathNot: '^src/areas/$1/(domain|application)/|^src/areas/$1/[^/]+\\.ports\\.ts$|^src/kernel/' } },
```

### 3. The public surface: by place, with no `index.ts` and no list
`nestjs/project-structure/service-with-business-area-modules.md` (§5) compares five markers for an area's public files (A an `index.ts`, B a list, C a file-name suffix, D an `internal/` folder, E a workspace package). This layout uses D's idea, generalised: **a file directly in `src/areas/<area>/` is public; every subfolder is private, whatever its name.** One pattern in each rule file states it, and it reads no area name and no folder name; in `.dependency-cruiser.cjs` it is the rule `from: { pathNot: '^src/areas/' }, to: { path: '^src/areas/[^/]+/[^/]+/' }` ✅[^lab].

Why this one, from the probes ✅[^lab]:
- The same pattern covers a flat area (`internal/`) and an area with rings; a subfolder nobody had named, `orders/rules/`, was private with no edit.
- What outside code needs of `orders` is three files: the module, the settings section, and the two ports the root binds. All three already lie in the area folder; `api.module.ts` compiled unchanged.
- The ports to other areas are the one case of a file that is both public and of an inner ring. They stay in the area folder, and the ring rules count a file named `*.ports.ts` there as part of the application ring. The ports the area serves itself are private, in `application/ports.ts`.

**The known weakness: a place-based marker fails open.** A file is public because of where it was saved, not because of an edit somebody reviewed. Three cases were run ✅[^lab]:

| Slip | Result |
|---|---|
| A private helper `pricing.ts` saved directly in `areas/orders/`; a program root imports it | All four tools exit 0: public at once |
| That helper imports `typeorm` | All four exit 0: the area folder is outside the inner rings, so no ring rule looks at it. A use case that imports the helper is refused by three tools |
| A file `pricing.ports.ts` saved in the area folder | Public and part of the application ring by its name: a root and a use case both import it, all four exit 0 |

The guard is a habit and not a tool: a new file directly in an area folder is a change of the area's public surface and is reviewed as one. That is a judgement; the lab ran no check that counts those files.

**The alternative: option E, workspace packages (not run with rings).** In the earlier lab each area was a package whose `package.json` lists its public files under `exports`, and the compiler and Node.js refused an import by package name of anything else ✅[^lab-surface]. The rings would sit inside that package unchanged: `packages/orders/src/domain/`, `application/`, `adapters/`, with `exports` naming the module, the ports file and the config. `exports` says nothing about imports inside one package, so the three ring rules would still be lint rules. This combination was not built.

**`areas/` or `modules/`.** The folder that holds the areas is called `areas/` in the lab. `modules/` is in use as well (the stack reference of `software-design/architecture-styles/clean-architecture.md` uses `src/modules/<feature>/`). Nothing depends on the name: every rule is a pattern on the path, and the lab's rule files name the folder in one pattern each. `modules/` reads badly next to Nest's own use of "module"; that is a judgement, not a finding.

### 4. The domain ring: a plain class
```ts
// areas/orders/domain/order.ts (excerpt: NewOrder and priceOrder() are left out, and line breaks are removed)
import { type Cents, DomainError, type Sku, cents } from '../../../kernel';
export interface OrderLimits { readonly maxQty: number }
export function assertQuantity(qty: number, limits: OrderLimits): void {   // its first check, a whole number of at least 1, is left out here
  if (qty > limits.maxQty) throw new DomainError('invalid', 'qty_over_limit', `at most ${limits.maxQty} units per order`);
}
export class Order {
  private token: string | null;
  constructor(readonly id: number, readonly sku: Sku, readonly qty: number, readonly total: Cents, paymentToken: string | null = null) {
    this.token = paymentToken;
  }
  get paymentKey(): string { return `order-${this.id}`; }   // the getter paymentToken is left out here
  recordPayment(token: string): void {            // rule: an order is paid once
    if (this.token !== null) throw new DomainError('conflict', 'already_paid', `order ${this.id} already has a payment`);
    this.token = token;
  }
}
```
`Order` is not the TypeORM entity. The table is mapped by `OrderRow` in `adapters/persistence/`, and the limit comes in as a plain `OrderLimits` value, because a use case may not import the area's settings class ✅[^lab]. The domain needs no clock and no id generator in this service: the database gives the id; a search of the two inner rings found no `new Date`, `Date.now`, `Math.random`, `randomUUID`, `process.env` or decorator ✅[^lab].

### 5. The application ring: a use case and its ports
```ts
// areas/orders/application/ports.ts (excerpt): interfaces, private to the area
export interface UnitOfWork { run<T>(work: (tx: TransactionHandle) => Promise<T>): Promise<T> }
export interface OrderRepository {
  add(tx: TransactionHandle, order: NewOrder): Promise<Order>;
  savePayment(tx: TransactionHandle, order: Order): Promise<void>;
  recent(limit: number): Promise<Order[]>;
}
// areas/orders/application/place-order.ts (excerpt)
export class PlaceOrder {                          // no @Injectable()
  constructor(
    private readonly limits: OrderLimits, private readonly unitOfWork: UnitOfWork, private readonly orders: OrderRepository,
    private readonly stock: StockReserver, private readonly payments: PaymentGateway,
    private readonly events: OrderEventPublisher, private readonly notifier: OrderNotifier,
  ) {}
  async execute(input: PlaceOrderInput): Promise<OrderView> {
    assertQuantity(input.qty, this.limits);
    const placed = await this.unitOfWork.run(async (tx) => {
      const { unitPriceCents } = await this.stock.take(tx, input.sku, input.qty);
      const order = await this.orders.add(tx, priceOrder(input.sku, input.qty, unitPriceCents));
      const { token } = await this.payments.authorize(order.total, order.paymentKey);
      order.recordPayment(token);
      await this.orders.savePayment(tx, order);
      await this.events.orderPlaced(tx, order);
      return toOrderView(order);
    });
    this.notifier.committed(placed); // after the commit
    return placed;
  }
}
```
- **Every outside thing is a port**: the transaction (`UnitOfWork`), the table (`OrderRepository`), the two other areas (`StockReserver`, `PaymentGateway`), the event (`OrderEventPublisher`), the in-process notice (`OrderNotifier`). The compiled `place-order.js` has two `require()` calls, `../domain/order` and `./order-view`, and no decorator or metadata call ✅[^lab].
- **The use case returns** a plain `OrderView` (id, sku, qty, total), the "return" form of `software-design/architecture-styles/clean-architecture.md`; there is no presenter and no output port. Martin asks that "isolated, simple, data structures are passed across the boundaries" and not entities or database rows ✅[^martin].
- **Two kinds of port, for a NestJS reason.** The ports to other areas are abstract classes, because the program root binds them with a provider and "Abstract classes, unlike interfaces, exist at runtime" ✅[^docs-providers]. The area's own ports are interfaces: the factory of §7 names the adapter classes, so no token is needed for them ✅[^lab].
- **Its unit test uses `new`**: `new PlaceOrder({ maxQty: 5 }, …)` with an object literal behind each port. The two spec files of the inner rings import `vitest`, `kernel` and files of the two rings, and nothing of Nest; their 6 tests passed ✅[^lab].

### 6. The outer ring: repository with mapper, and the controller
```ts
// areas/orders/adapters/persistence/order.mapper.ts
export function toOrder(row: OrderRow): Order {
  return new Order(row.id, parseSku(row.sku), row.qty, cents(row.totalCents), row.paymentToken);
}
export function toNewRow(order: NewOrder): Omit<OrderRow, 'id'> {
  return { sku: order.sku, qty: order.qty, totalCents: order.total, paymentToken: null };
}
// areas/orders/adapters/persistence/typeorm-order.repository.ts (excerpt)
@Injectable()
export class TypeOrmOrderRepository implements OrderRepository {
  constructor(private readonly dataSource: DataSource) {}
  async add(tx: TransactionHandle, order: NewOrder): Promise<Order> {
    return toOrder(await asTx(tx).getRepository(OrderRow).save(toNewRow(order)));
  }
}
// areas/orders/adapters/http/orders.controller.ts (excerpt)
@Controller('orders')
export class OrdersController {
  constructor(private readonly placeOrder: PlaceOrder, private readonly listRecentOrders: ListRecentOrders) {}
  @Post() @HttpCode(201)                         // two lines in the file
  async create(@Body() body: CreateOrderRequest): Promise<OrderResponse> {
    const order = await this.placeOrder.execute({ sku: parseSku(body.sku), qty: body.qty });
    return OrderResponse.from(order);
  }
}
```
The controller injects the use case class itself: the input port is the public `execute()` method, and the class is the injection token. It does the presenter's job by building the response DTO from the `OrderView` ✅[^lab].

### 7. The wiring: `useFactory` keeps the decorator out of the use case
```ts
// areas/orders/orders.module.ts (excerpt)
providers: [
  TypeOrmUnitOfWork, TypeOrmOrderRepository, OutboxOrderEvents, OrdersFeed, OrdersGateway,
  {
    provide: PlaceOrder,
    inject: [OrdersConfig, TypeOrmUnitOfWork, TypeOrmOrderRepository, StockReserver, PaymentGateway, OutboxOrderEvents, OrdersFeed],
    useFactory: (config: OrdersConfig, unitOfWork: TypeOrmUnitOfWork, orders: TypeOrmOrderRepository, stock: StockReserver,
                 payments: PaymentGateway, events: OutboxOrderEvents, feed: OrdersFeed) =>
      new PlaceOrder({ maxQty: config.maxQty }, unitOfWork, orders, stock, payments, events, feed),
  },
],   // ListRecentOrders is registered the same way, with one port
```
With a factory provider, "The provider's value is whatever the factory function returns", and "Nest passes the instances from the `inject` list to the factory function as arguments, in the same order" ✅[^docs-providers]. What the lab found about this wiring ✅[^lab]:

| Probe | Result |
|---|---|
| The factory passes the feed where the repository belongs | TS2345: the factory's typed parameters are checked against the use case's constructor |
| Two entries of `inject` change places (`StockReserver`, `PaymentGateway`) | `tsc` exit 0: Nest types the factory as `(...args: any[]) => T \| Promise<T>`, so the two lists are not compared. Built and started that way, the program answered `GET /orders` with 200 and `POST /orders` with 500 (`TypeError: this.stock.take is not a function`); no row was written |
| A class with no decorator listed as a plain provider (`providers: [Repository, UseCase]`, plain JavaScript) | The context started, and the instance's constructor argument was `undefined` |
| The same class behind `useFactory` with `inject` | The argument was the `Repository` instance |
| The lab's `PlaceOrder` itself listed as a plain provider in `orders.module.ts`, no factory | `tsc` exit 0 and the program started; `POST /orders` gave 500 (`TypeError: Cannot read properties of undefined (reading 'maxQty')`) |

The third and fifth rows are why the factory is needed here and is not a matter of style: `@Injectable()` "attaches metadata to the class" ✅[^docs-components], and in both probes Nest built the class that has no decorator, its first constructor argument was `undefined`, and nothing was reported at start.

### 8. The transaction crosses the application ring as an opaque handle
The flat area passed `Tx`, a TypeORM `EntityManager` with a compile-time brand, from the use case to its store, to the outbox and to the inventory area. A use case that imports no package cannot name that type. The lab's answer ✅[^lab]:

1. `kernel/transaction.ts` declares `TransactionHandle`, an interface with one unexported symbol key and no other member: a value that can only be passed on.
2. `platform/database` declares `Tx = EntityManager & TransactionHandle`, so every `Tx` is a handle.
3. The use case gets a handle from `UnitOfWork.run()` and hands it to its ports. An object literal in its place was a compile error (TS2353), and a variable holding the same object was one too (TS2345).
4. An adapter of the outer ring calls `asTx(handle)` to get the `EntityManager` back.
5. `inventory` is unchanged: `InventoryService.take(tx: Tx, …)` still satisfies `StockReserver.take(tx: TransactionHandle, …)`, and `bindPort(StockReserver, InventoryService)` in the root compiled as before.

Step 5 works because TypeScript's strict comparison of parameter types applies "to functions written in function syntax, not to those in method syntax" ✅[^ts-strict-fn], and the port declares `take` as a method. Binding a class without the method was still refused (TS2345) ✅[^lab]. **Three compromises of this design.** The cast in `asTx()` is not checked, and the handle can be forged: a value behind `as unknown as TransactionHandle` passed `tsc`, both ESLint rule sets and dependency-cruiser, and the lab's own `place-order.spec.ts` makes its fake handle that way ✅[^lab]. `kernel/` now holds a type that is not a business value; keeping the handle in the area, with an adapter in the program root that turns it into a `Tx`, was not run. And the use case still knows that there is a transaction and which ports take part in it: the handle hides TypeORM's type, not the idea (a judgement, not a lab result).

### 9. Rings against the flat area: the cost, and when to pay it
| | Flat `orders` (earlier lab) | `orders` with rings |
|---|---|---|
| Files, lines | 13, 343 | 21, 553 |
| `orders.module.ts` | 26 lines, no factory | 59 lines, 2 factories |
| The rule class | `OrdersService` with `@Injectable()`, `DataSource` injected, returns the TypeORM entity | `PlaceOrder`, no decorator, ports only, returns `OrderView` |
| Its unit test | `Test.createTestingModule()`, imports `@nestjs/testing` and `typeorm` | `new PlaceOrder(...)`, imports `vitest` and the two inner rings |
| Rule files (dependency-cruiser, plugin, ESLint core) | 37, 47, 33 lines | 63, 65, 32 lines |
| Outside the area | | 1 new kernel file, 3 files of `kernel/` and `platform/database` changed |

All counts ✅[^lab]; lines include comments, and the lab's code has long lines. The flat version was not started again in this lab, so the two are compared by their files and not by their answers.

When the rings are worth it is a **judgement**, not a lab result: for an area whose rules will be changed and tested more often than its plumbing (pricing, limits, state changes of an order), and not for an area that mostly passes data between a table or an API and a caller. The lab's `inventory` (one rule function) and `payments` (a retry loop around a client) were left flat for that reason. The eight extra files are mostly small: ports, an output model, a mapper, two adapters that wrap a `platform/` call.

**Both kinds live in one service.** The ring rules match by folder name (`domain/`, `application/`, `*.ports.ts`), so an area without those folders is outside them and needs no entry in a rule file. `inventory` and `payments` differ in 0 files from the earlier lab; a private file of `inventory` importing `typeorm` was accepted by all four tools; on the clean tree `tsc`, both ESLint rule sets and dependency-cruiser (106 modules, 268 dependencies) exit 0 ✅[^lab]. The area boundary is the same for both kinds: no area imports another, and outside code imports only the files directly in an area folder.

## Worked example
One order of 2 pens through the rings, then two refusals. The API ran from `dist/main.js` on PostgreSQL 17.12 with `pen` seeded at 10 on hand and 150 cents, and a stand-in payment provider that declines amounts over 1,000 ✅[^lab]:

```
state                                 orders=0 pen_on_hand=10 outbox=0
POST /orders {"sku":"pen","qty":2}    -> 201 {"id":1,"sku":"pen","qty":2,"total_cents":300}
state                                 orders=1 pen_on_hand=8  outbox=1
POST /orders {"sku":"pen","qty":7}    -> 402 {"statusCode":402,"code":"payment_declined","message":"the payment was declined"}
POST /orders {"sku":"pen","qty":101}  -> 422 {"statusCode":422,"code":"qty_over_limit","message":"at most 100 units per order"}
state                                 orders=1 pen_on_hand=8  outbox=1
stored row    1|pen|2|300|ch_1
outbox row    orders.order-placed.v1|{"qty": 2, "sku": "pen", "orderId": 1, "totalCents": 300}
```

The path of the first request, by ring (a description of the code, not program output):

| Step | Ring | File | What happens |
|---|---|---|---|
| 1 | Outer | `adapters/http/orders.controller.ts` | The body is validated as `CreateOrderRequest`; `placeOrder.execute({ sku, qty: 2 })` |
| 2 | Application, domain | `application/place-order.ts`, `domain/order.ts` | `assertQuantity(2, { maxQty: 100 })` passes; `unitOfWork.run()` |
| 3 | Outer | `adapters/persistence/typeorm-unit-of-work.ts` | Opens the TypeORM transaction and passes it in as a handle |
| 4 | Another area | `inventory.service.ts`, bound to `StockReserver` in `api.module.ts` | Takes 2 pens: 10 to 8; returns 150 |
| 5 | Domain, outer | `priceOrder()`, `typeorm-order.repository.ts`, `order.mapper.ts` | Total 300; the row is inserted and comes back as `Order` 1 |
| 6 | Another area | `payments.service.ts`, bound to `PaymentGateway` | Authorizes 300 with key `order-1`: `ch_1` |
| 7 | Domain, outer | `order.recordPayment('ch_1')`, repository, `outbox-order-events.ts` | The token and the event row are written in the same transaction |
| 8 | Application, outer | `toOrderView()`, `orders.feed.ts`, the controller | Commit; the feed is told; `OrderResponse.from(view)` is the 201 body |

In the second request, step 6 throws a `DomainError`, the transaction rolls back and the stock is 8 again; in the third, step 2 throws before any port is called.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A use case listed as a plain provider, without a factory | In a plain-JavaScript probe the context started and the constructor argument was `undefined`; the lab's `PlaceOrder` listed that way started too, and the first `POST /orders` gave 500 ✅[^lab] | No decorator, so no metadata to resolve |
| The order of `inject` does not match the factory's parameters | `tsc` exit 0; the program starts, and the first `POST /orders` gives 500, `this.stock.take is not a function` ✅[^lab] | `useFactory` is typed `(...args: any[])` |
| A use case needs a setting | It takes a plain value (`OrderLimits`); the module's factory reads `OrdersConfig`. A use case importing `orders.config.ts` was refused by three tools ✅[^lab] | The settings class lies in the outer ring (it imports `zod` and `platform/config`) |
| The port to another area carries a transaction | An opaque `TransactionHandle` from `kernel/`; adapters cast it back with `asTx()` ✅[^lab] | The cast is unchecked: it is sound only while `inTransaction()` is the one maker of handles, and a double cast makes one that no tool refused (§8) |
| A helper saved directly in the area folder | Public at once, and free to import a framework; all four tools exit 0 ✅[^lab] | The marker is the place (§3) |
| A plugin pattern `!(domain\|application)/**` meant for "every other subfolder" | With that pattern put back, the plugin refused the clean tree at `place-order.ts`, for its import of `../orders.ports`. The lab's pattern is `!(domain\|application)/**/*` ✅[^lab] | One run on eslint-plugin-boundaries 7.4.5; why the glob matches a file directly in the area folder was not looked up |
| An adapter imports the area's module | A new adapter file doing so passed all four tools. The same import added to `orders.feed.ts`, which the module imports, was reported by dependency-cruiser alone, as a cycle ✅[^lab] | The two outer rings are one, so no ring rule stands between an adapter and the module |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Flat area (`OrdersService` with `@Injectable()`) | 13 files; one class to read ✅[^lab] | The rule class names Nest and TypeORM, and its test needs `Test.createTestingModule()` ✅[^lab-surface] |
| Rings, use cases built by `useFactory` (this doc) | Inner rings import no package; tests with `new`; three tools refuse every inward-rule break tried ✅[^lab] | 21 files; a module of 59 lines; `inject` order unchecked ✅[^lab] |
| Rings with `@Injectable()` on the use cases | No factory, shorter module | The application ring imports `@nestjs/common`: not run, and against the rule as stated in §1 |
| Use cases bound behind an input-port abstract class | A controller test can fake the use case | One more type per use case; not run: the lab injects the use case class |
| Public files by place (this doc) | No `index.ts`, no list, no rule edit for a new subfolder ✅[^lab]; a new area was not run, and ESLint core's rule between areas spells the three area names | Fails open for a file saved in the area folder ✅[^lab] |
| Workspace packages with `exports` (option E) | The compiler and Node.js refuse an import by package name outside `exports` ✅[^lab-surface] | A `package.json` and a `tsconfig.json` per area ✅[^lab-surface]; the rings stay lint rules (not run together) |

## Takeaways
- Give rings only to an area with rules worth testing alone; leave the others flat under the same rule files.
- In `domain/` and `application/` import relative files and `kernel/` only: no package, no `platform/`, no settings class. Let a lint rule or dependency-cruiser check it, because the compiler does not. [rule-candidate]
- Write a use case as a plain class and register it with `useFactory` and `inject`; type the factory's parameters, and review the order of `inject` by eye. [rule-candidate]
- Keep the TypeORM entity and the domain class apart, with a mapper in `adapters/`; return a plain output model from a use case.
- Declare ports to other areas as abstract classes in the area folder and the area's own ports as interfaces in `application/`; pass a transaction through a use case as an opaque handle, never as the ORM's type.
- Mark public files by place (files directly in the area folder), and review every new file there as a change of the area's surface. [rule-candidate]

## Verification status
- Verified: 57 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/area-clean-architecture-2026-12-16/`](../../../research/nestjs/area-clean-architecture-2026-12-16/README.md) — the lab of 2026-12-16, one run per probe; sources under `shop/`, raw outputs `out/p1-build-tests-start.txt` (build, unit tests, start, the HTTP requests, the inner rings' spec files), `out/p2-ring-rules.txt` (R1 to R14, A1 to A5), `out/p3-area-boundary.txt` (B1 to B7, C1, F1 to F4), `out/p5-inner-rings-imports.txt`, `out/p6-cost.txt`, `out/p7-mixed-service.txt`, `out/p8-wiring.txt` (W1 to W5); an independent reviewer's re-run of the same day in `out/review-rerun-*.txt`: install, clean tree, unit tests, `review-rerun-probes.txt` (the nested `domain/` folder, the adapter importing the module, the old glob, the forged handle) and `review-rerun-wiring-start.txt` (the swapped `inject` and `PlaceOrder` as a plain provider, each built and started). [^lab]
- [`research/nestjs/area-public-surface-2026-12-16/`](../../../research/nestjs/area-public-surface-2026-12-16/README.md) — the earlier lab of 2026-12-16, same versions: the flat `orders` area (`shop/d-internal/`) that the rings were built from, and option E (`shop/e-packages/`, `out/e-packages.txt`). [^lab-surface]
- [The Clean Architecture](https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html) — Robert C. Martin, 2012. Rank 1. Backs: the dependency rule, the four rings and "the circles are schematic", SQL in the adapters ring, glue code in the outermost ring, simple data structures across boundaries, testable without external elements. [^martin]
- [Custom providers](https://docs.nestjs.com/fundamentals/custom-providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: `useFactory` and `inject` in the same order, abstract classes as tokens. [^docs-providers]
- [Providers](https://docs.nestjs.com/providers) — NestJS, living (read 2026-12-16). Rank 1. Backs: `@Injectable()` attaches metadata so that the container can manage the class. [^docs-components]
- [Rule dependencies](https://www.jsboundaries.dev/docs/rules/dependencies/) — JS Boundaries (the documentation site of eslint-plugin-boundaries), living (read 2026-12-16, docs version 7.4.5). Rank 1. Backs: `checkInternals`, `checkAllOrigins`, `fileInternalPath`. [^boundaries-deps]
- [Dependency cruiser rules - reference](https://github.com/sverweij/dependency-cruiser/blob/main/doc/rules-reference.md) — dependency-cruiser, living (read 2026-12-16). Rank 1. Backs: `path` and `pathNot` as regular expressions on the resolved file, group matching with `$1`. [^depcruise-rules]
- [no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports) — ESLint, living (read 2026-12-16). Rank 1. Backs: `patterns` with `regex`; static imports only. [^eslint-nri]
- [TSConfig Option: strictFunctionTypes](https://www.typescriptlang.org/tsconfig/strictFunctionTypes.html) — TypeScript, living (read 2026-12-16). Rank 1. Backs: the stricter parameter check does not apply to method syntax. [^ts-strict-fn]

## Related
- `nestjs/project-structure/service-with-business-area-modules.md` — the area layout this doc builds on: ports between areas, `bindPort()`, the five markers for public files.
- `software-design/architecture-styles/clean-architecture.md` — the rings, the three kinds of port and the "return" form, without NestJS.
- `software-design/architecture-styles/combining-styles.md` — how clean, hexagonal and onion architecture fit together.
- `nestjs/fundamentals/modules-and-dependency-injection.md` and `nestjs/concurrency/transactions-and-unit-of-work.md` — providers and factories in general; explicit and implicit transactions with TypeORM.
