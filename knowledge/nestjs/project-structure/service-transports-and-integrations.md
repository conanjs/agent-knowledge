---
schema: knowledge-doc/v1
type: concept
topic: nestjs/project-structure
status: verified
applies-to: ["NestJS 12.6.3 on Express (@nestjs/platform-express), @nestjs/websockets and @nestjs/platform-ws 12.6.3 with ws 8.23.2, lab of 2026-12-16", "class-validator 0.15.1, class-transformer 0.5.1", "Node.js 24.22.1 on Windows 11 x64, TypeScript 6.0.3 compiled to CommonJS", "PostgreSQL 17.12 through TypeORM 1.1.4", "docs.nestjs.com read 2026-12-16"]
derived-from: [nestjs/project-structure/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nestjs, project-structure, dto, validation-pipe, app-pipe, exception-filter, websocket, gateway, ws-adapter, external-api, idempotency-key, standalone-application, worker, shutdown]
ranked-sources: true
---

# The edges of a NestJS service: HTTP, WebSocket, an external API and a worker

## Summary
**TL;DR:** Every way in or out of a business area is an adapter that lives in the area's folder and has shapes of its own: a request class for the body, a response class for the answer, a message for the WebSocket, and the provider's JSON kept private behind a port. Register the global `ValidationPipe` and the error filter as `APP_PIPE` and `APP_FILTER` providers, put the settings that are calls on the application object and that tests need too (the body limit, the WebSocket adapter) in one `setUpApi(app)` function that `main.ts` and the tests both call, and give the worker its own root module started with `NestFactory.createApplicationContext()`. In the lab, a body bound to the entity let a client set the total and the payment token; an application that a test built from a module, without running `main.ts`, had no pipe when the pipe was set only in `main.ts`; in one run, one client that stopped reading left 19,410,200 bytes queued in the server after 300 broadcasts of about 64 KiB (kibibytes; 1 KiB = 1,024 bytes) each; and a lost provider answer retried without an idempotency key charged twice ✅[^lab].
**Use this when:** you add a controller, a gateway, a client for another company's API or a second program to a service with several business areas, and decide where each file goes and what crosses the boundary.
**Not this doc:** the order of guards, pipes, interceptors and filters → `nestjs/request-pipeline/request-lifecycle.md`; `ValidationPipe` and error responses in depth → `nestjs/request-pipeline/validation-and-errors.md`; serialization with interceptors → `nestjs/request-pipeline/interceptors-and-serialization.md`; `@nestjs/axios` → `nestjs/application/http-client-files-mail-and-i18n.md`; Socket.IO gateways → `nestjs/testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md`; events and the outbox → `nestjs/project-structure/service-messaging-and-outbox.md`.

## Problem
A Nest controller can take the entity class as its `@Body()` type and return what the repository gave it. That works on the first day and couples three things that change for different reasons: the table, the business rule and the public contract. In the lab, such a controller with no pipe accepted `{"sku":"pen","qty":1,"id":999,"totalCents":1,"paymentToken":"forged"}`, stored a total of 1 cent and the forged token, answered a wrong type with a 500, and returned the payment token to the caller ✅[^lab]. The same coupling appears at every other edge: a gateway that sends entities, a service that passes the payment provider's JSON on, a worker that starts an HTTP server it does not need.

## Mental model
Think of a shop with a counter, a notice board, a card terminal and a back office. Customers fill in an order form at the counter (not the ledger); the notice board shows a short line per sale; the terminal speaks the bank's language, and the staff only hear "approved" or "declined"; the back office works with the shutters down. Each of the four has its own paperwork, and the ledger stays behind the counter.

Two terms first. A **DTO** (data transfer object) is a class that describes the data crossing one edge in one direction, such as the body of one request; it has fields and validation decorators and no behaviour. An **adapter** is a class that translates between one transport and the area's own functions; it holds no business rule.

```
src/areas/orders/
  orders.controller.ts        HTTP in and out: request DTO -> use case -> response DTO
  orders.gateway.ts           WebSocket out: one small message per committed order
  orders.ports.ts             what orders needs from outside: StockReserver, PaymentGateway
  dto/create-order.request.ts the body of POST /orders, with validation decorators
  dto/order.response.ts       the answer: id, sku, qty, total_cents
  dto/order-placed.event.ts   the event other programs receive
src/areas/payments/
  payments.service.ts         the facade: a token or a DomainError
  provider/provider.client.ts private: fetch, timeout, idempotency key
  provider/provider.dto.ts    private: the provider's JSON shapes
```

## How it works
### 1. HTTP in: a request class and a strict pipe
`dto/create-order.request.ts` is a class with `class-validator` decorators. It must be a class: TypeScript emits no metadata for interfaces, so `ValidationPipe` cannot validate them, and a type-only import of the DTO is erased at run time ✅[^docs-validation]. The pipe runs with three options: `whitelist` strips properties that have no validation decorator, `forbidNonWhitelisted` turns that stripping into an error, and `transform` enables conversion to the declared class ✅[^docs-validation]. With these, unknown fields, a wrong type and three problems at once each gave one 400 response that listed every problem, a body that was not JSON gave 400, and a 1,000-byte body over a 256-byte limit gave 413 ✅[^lab]. The controller then turns the request into the use case's command (`{ sku: parseSku(body.sku), qty: body.qty }`), so the service never sees the request class.

### 2. HTTP out: a response class, and one error filter
`OrderResponse.from(order)` copies four fields. The entity as JSON showed `paymentToken`; the response class did not ✅[^lab]. Business refusals are a `DomainError` with a kind, thrown by any area and mapped in one place, `platform/http/domain-error.filter.ts`: `invalid` 422, `not_found` 404, `conflict` 409, `declined` 402, `unavailable` 503. A database error that is no `DomainError` gave Nest's own `500 {"statusCode":500,"message":"Internal server error"}` with no detail, and after all six refusals the database still held the one accepted order ✅[^lab].

### 3. Global pipe and filter: providers, not lines in `main.ts`
`app.useGlobalPipes()` in `main.ts` registers the pipe outside any module, where it cannot inject dependencies; a provider under the `APP_PIPE` token is global too, whichever module registers it ✅[^docs-pipes]. The difference that matters for structure is who gets the pipe. A test builds the application from a module and does not run `main.ts`. The lab showed it with a small probe (one controller and two root modules, built with `Test.createTestingModule()`, not the service's own root module): the application built from the module that leaves the pipe to `main.ts` had no pipe and accepted `{"sku":"pen","qty":"many","isAdmin":true}` with 201, and the one whose module provides `APP_PIPE` (a `ValidationPipe` with `whitelist` and `forbidNonWhitelisted`) refused it with 400 ✅[^lab]. So `platform/http/http-edge.module.ts` provides `APP_PIPE` and `APP_FILTER`, the API's root module imports it, and the worker's root module does not.

Three settings of the lab's API are calls on the application object, not providers in a module: the JSON body limit (`app.useBodyParser('json', { limit })`; the Express default is `100kb` ✅[^docs-rawbody]), the WebSocket adapter, and `app.enableShutdownHooks()`. The lab puts all three in one function, `setUpApi(app)` in `src/api.setup.ts`, which `main.ts` and the end-to-end tests both call ✅[^lab]. For `enableShutdownHooks()` that is a shortcut you should not copy: `NB-14` in `nestjs/best-practices.md` says to call it once, in `main.ts`, and not in every test application, because each call adds listeners to the process. Keep the body limit and the WebSocket adapter in the shared function and move that one call to `main.ts`.

### 4. WebSocket: the gateway is the area's, the plumbing is the platform's
A gateway is a class with `@WebSocketGateway()`, listed in a module's `providers`; it can inject dependencies like any provider, and by default it listens on the HTTP server's port ✅[^docs-gateways]. `orders.gateway.ts` therefore sits beside the controller. It builds its own message (`{ event: 'order.placed', data: { id, sku, qty } }`) and hands the sending to `platform/ws/bounded-broadcast.ts`, which knows nothing of orders. The use case publishes to an in-process feed after the commit, and the gateway subscribes to that feed in `afterInit()`, the hook Nest calls with the server instance ✅[^docs-gateways].

- **A slow client.** One run: 300 broadcasts of a JSON text holding 65,536 characters (64 KiB), with a 1 ms pause between them, to two clients, one of which had stopped reading. Calling `send()` on every client of the `ws` server left 19,410,200 bytes queued in the server for that client, and its connection stayed open. The lab's helper `boundedBroadcast()` reads `client.bufferedAmount` before each send and closes a client that has more than a limit waiting. With a limit of 1 MiB (1,048,576 bytes) it closed the slow client with code 1013 at broadcast 21 and sent it nothing more; 300 ms after the last broadcast that client was still in the server's client list with 1,049,212 bytes queued, so the helper stops the growth and does not free what is already queued. The client that kept reading received all 300 in both runs ✅[^lab]. The check, the limit and the code are the helper's own choices, not Nest's; code 1013 means the server ends the connection because of a temporary condition such as overload ✅[^mdn-close].
- **The adapter's own cap.** `WsAdapter` has an option `maxSendBufferSize`: how many bytes may be queued for a client that does not read what it is sent before it is disconnected, 128 MiB by default ✅[^docs-adapter]. The lab's 19.4 MB stayed far below that default, and the lab sent through the `ws` server's client objects directly, so whether the cap also covers such a broadcast was not tested. Set it (or keep a check like the helper's) to a figure your process can afford per client.
- **Shutdown.** With `new WsAdapter(app)`, the two connected clients saw close code 1006 when `app.close()` ran; with `new WsAdapter(app, { gracefulShutdown: true, gracePeriod: 2000 })` they saw 1001 (one run each) ✅[^lab]. The adapter's documentation describes the same: without the option every client is disconnected at once, with it each client is closed with 1001 once the messages it sent are handled and answered, within `gracePeriod` (10,000 ms by default) ✅[^docs-adapter]. 1006 means no close frame was sent; 1001 means the endpoint is going away ✅[^mdn-close].
- **A program without a WebSocket adapter.** `NestFactory.create()` on the API's root module with no adapter set exited with code 1 at `init()`: `No driver (WebSockets) has been selected. In order to use the default driver, please, install the "@nestjs/platform-socket.io" package`. Nest fell back to its default driver, the Socket.IO one, and the lab's project does not install that package; with it installed the program would not stop here (not run). `createApplicationContext()` on the same module started, built the gateway and never called `afterInit()`, so nothing listened to the feed ✅[^lab].

### 5. An external API: one private folder behind a port
`areas/payments/provider/` holds the client and the provider's JSON; neither is one of the area's public files (in the lab, the area's `index.ts` exported neither). The orders area declares what it needs as `PaymentGateway.authorize(amount, key)` and the root binds it to `PaymentsService` (see `nestjs/project-structure/service-with-business-area-modules.md`). The client does four things ✅[^lab]:

| Concern | Where | Lab result |
|---|---|---|
| Time limit | `AbortSignal.timeout(timeoutMs)` on `fetch` | Provider answered after 300 ms, limit 100 ms: error after about 100 ms (one run) |
| Idempotency key | Header `idempotency-key: order-<id>`, the same on every attempt | First answer lost, retry with the same key: 2 calls, 1 charge; without a key: 2 calls, 2 charges |
| Retry | `PaymentsService`, only when no answer came, up to `PAYMENTS_MAX_ATTEMPTS` | A refusal was not retried: 1 call |
| Error mapping | Provider's `402` and its JSON → `DomainError('declined')`; no answer → `DomainError('unavailable')` | Callers received `payment_declined` and `payment_unavailable`, never the provider's body |

The key only helps if the provider honours it. Stripe, for one, documents for its API v1 that it saves the status code and body of the first request made with a key and returns the saved response for retries with the same key ✅[^stripe-idem].

### 6. The worker: a second root module, no HTTP
A standalone application is a wrapper around the Nest container with no network listener; `NestFactory.createApplicationContext()` creates it, and `onModuleInit()` and `onApplicationBootstrap()` run in it ✅[^docs-standalone][^docs-lifecycle]. `src/worker.ts` creates one from `worker.module.ts`, which imports the database, Redis, the outbox relay and the inventory area, and no controller module. Started that way, the worker had loaded 39 packages against the API's 110, and none of `express`, `body-parser`, `ws`, `@nestjs/websockets` or `class-validator` ✅[^lab]. The count is the number of distinct package names among the file paths in Node.js's `require.cache` once each program had started (the API after `setUpApi()` and `init()`, the worker after `createApplicationContext()`), one run each. A file loaded only through `import` may be missing from that cache, so read the two numbers as one comparison made the same way on both programs, not as exact totals. Both programs come out of one build: `dist/main.js`, `dist/worker.js` and `dist/migrate.js` ✅[^lab].

### 7. Shutdown hooks
`close()` runs `onModuleDestroy()`, `beforeApplicationShutdown()` and `onApplicationShutdown()`; for a signal to do the same, the program must call `enableShutdownHooks()`, which is off by default ✅[^docs-lifecycle]. In the lab the worker's `close()` waited for the relay loop to finish its round (`relay loop stopped`) and the process then ended by itself, with no `process.exit()` ✅[^lab]. Shutdown by a signal was not run: the lab machine was Windows, where the docs say `SIGTERM` never works and `SIGINT` does ✅[^docs-lifecycle].

## Worked example
One valid order and one forged body against the API program, with the pipe and the body limit of the lab ✅[^lab]:

```
valid body      -> 201 {"id":1,"sku":"pen","qty":2,"total_cents":300}
unknown fields  -> 400 {"message":["property id should not exist","property totalCents should not exist",
                        "property paymentToken should not exist"],"error":"Bad Request","statusCode":400}
1,000-byte body -> 413 {"statusCode":413,"message":"request entity too large"}
payment declined (1,050) -> 402 {"statusCode":402,"code":"payment_declined","message":"the payment was declined"}
```

The same forged body against a controller bound to the entity, with no pipe ✅[^lab]:

```
forged fields -> 201 {"sku":"pen","qty":1,"id":1,"totalCents":1,"paymentToken":"forged"}
row in the database: [{"id":1,"sku":"pen","qty":1,"total_cents":1,"payment_token":"forged"}]
```

## Edge cases
| Case | What happens | Why |
|---|---|---|
| JSON sent as `text/plain` | 400 with every field reported as invalid ✅[^lab] | The JSON parser skips the body, so the pipe validates an empty object |
| A listener of the after-commit feed throws | `publish()` logged the error and returned; the order stayed committed ✅[^lab] | The feed catches listener errors; the transaction is already over |
| An area module with a gateway imported by the worker | Works under `createApplicationContext()`, but the gateway is built for nothing ✅[^lab] | Keep the worker's root to the modules it needs |
| `useGlobalPipes()` in a hybrid application | Does not set up pipes for connected microservices by default ✅[^docs-pipes] | Global registration on the application object is per transport |
| The payment call runs inside the order's database transaction | A slow provider holds a transaction and its row locks for up to the time limit times the attempts | The lab's use case is written that way to keep the example small. `nestjs/concurrency/transactions-and-unit-of-work.md` advises no network calls inside a transaction; see Trade-offs for the alternative |
| Shutdown hooks in many test applications in one process | Node.js may warn about too many listeners ✅[^docs-lifecycle] | `enableShutdownHooks()` starts listeners in each application; the lab's two end-to-end files each start one application through `setUpApi()`, and no warning was looked for |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Request, response, message and provider shapes as four separate types | A column or a provider field can change without changing the contract; forged fields are refused ✅[^lab] | Mapping code for every edge |
| Entity as the body and the answer | No mapping | Mass assignment, leaked fields, 500 for wrong types ✅[^lab] |
| `APP_PIPE`, `APP_FILTER` in a module | Tests and every program that imports the module get them ✅[^lab] | The module must stay out of programs that have no HTTP |
| Global registration in `main.ts` | One visible list | A test application built from the module has none of it ✅[^lab] |
| Paying inside the transaction | One unit: a declined payment leaves nothing | Locks held during a network call; a commit that fails after an approved payment leaves a charge without an order |
| Reserving, committing, then paying | Short transactions | Two more states and a compensation path to write |

## Takeaways
- Keep four shapes per area: request class, response class, WebSocket message, provider JSON; the entity crosses none of the edges. [rule-candidate]
- Register the global pipe and filter as `APP_PIPE` and `APP_FILTER` in a module of the HTTP edge, and put the body limit and the WebSocket adapter in one function that `main.ts` and the tests share; call `enableShutdownHooks()` in `main.ts` only. [rule-candidate]
- Bound what the server buffers per WebSocket client (the adapter's `maxSendBufferSize`, or a check before each broadcast), and turn on `gracefulShutdown` on the `WsAdapter`. [rule-candidate]
- Send the same idempotency key on every retry of a call that changes something at a provider. [rule-candidate]
- Start a worker with `createApplicationContext()` from a root module of its own.

## Verification status
- Verified: 39 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [`research/nestjs/service-structure-2026-12-16/`](../../../research/nestjs/service-structure-2026-12-16/README.md) — the lab of 2026-12-16, one run per scenario; raw outputs `out/rules.txt` (R4.1 to R4.4), `out/edges.txt` (E1 to E6), `out/messaging.txt` (M6, the worker stopping), `out/tests.txt` (B1); sources `shop/lab/global-pipe.ts` (the R4.4 probe), `shop/lab/edges.ts` and `shop/lab/child-loaded.ts` (how E1 and E5 were measured), `shop/src/areas/orders/`, `shop/src/areas/payments/`, `shop/src/platform/http/`, `shop/src/platform/ws/`, `shop/src/api.setup.ts`, `shop/src/worker.ts`. [^lab]
- [Validation](https://docs.nestjs.com/application/validation) — NestJS, living (read 2026-12-16). Rank 1. Backs: DTOs as classes, the type-only import warning, `whitelist`, `forbidNonWhitelisted`, `transform`. [^docs-validation]
- [Pipes](https://docs.nestjs.com/pipes) — NestJS, living (read 2026-12-16). Rank 1. Backs: global pipes registered outside a module cannot inject; `APP_PIPE` is global from any module; hybrid applications. [^docs-pipes]
- [Raw body](https://docs.nestjs.com/faq/raw-body) — NestJS, living (read 2026-12-16). Rank 1. Backs: `useBodyParser()` and the Express default limit of `100kb`. [^docs-rawbody]
- [Gateways](https://docs.nestjs.com/websockets/gateways) — NestJS, living (read 2026-12-16). Rank 1. Backs: gateways are providers, `afterInit()`, the shared port. [^docs-gateways]
- [Adapters](https://docs.nestjs.com/websockets/adapter) — NestJS, living (read 2026-12-16). Rank 1. Backs: `WsAdapter`, `gracefulShutdown`, `gracePeriod` and its default, close code 1001, `maxSendBufferSize` and its default. [^docs-adapter]
- [Standalone applications](https://docs.nestjs.com/standalone-applications) — NestJS, living (read 2026-12-16). Rank 1. Backs: `createApplicationContext()`, no network listeners. [^docs-standalone]
- [Lifecycle events](https://docs.nestjs.com/fundamentals/lifecycle-events) — NestJS, living (read 2026-12-16). Rank 1. Backs: the shutdown hooks, `enableShutdownHooks()` off by default, hooks in standalone applications, Windows signals, the listener warning. [^docs-lifecycle]
- [Idempotent requests](https://docs.stripe.com/api/idempotent_requests) — Stripe, living (read 2026-12-16). Rank 1. Backs: a provider that saves the first result for a key and returns it for retries. [^stripe-idem]
- [CloseEvent: code property](https://developer.mozilla.org/en-US/docs/Web/API/CloseEvent/code) — MDN, living (read 2026-12-16). Rank 3. Backs: the meanings of close codes 1001, 1006 and 1013. [^mdn-close]

## Related
- `nestjs/project-structure/service-structure-deep-dive.md` — why this structure, with every option considered.
- `nestjs/project-structure/service-with-business-area-modules.md` — the source tree and the ports these adapters plug into.
- `nestjs/project-structure/service-messaging-and-outbox.md` — events out through an outbox, events in through a consumer in the worker.
- `nestjs/request-pipeline/validation-and-errors.md` — `ValidationPipe` and exception filters in depth.
- `nestjs/fundamentals/lifecycle-events.md` — the hooks and their order.
- `nestjs/best-practices.md` — `NB-7`, `NB-10` and `NB-14`, the practices this doc applies to global pipes and shutdown hooks.
- `nestjs/testing-apis-and-tooling/api-styles-openapi-graphql-websockets.md` — gateways with Socket.IO.
- `go/packages-modules/service-transports-and-integrations.md` and `rust/project-structure/service-transports-and-integrations.md` — the same edges in Go and in Rust.
