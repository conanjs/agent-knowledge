---
schema: knowledge-doc/v1
type: concept
topic: nodejs/express-service
status: verified
applies-to: ["Node.js 24.22.1 on Windows 11 x64 (built-in `fetch`, `WebSocket` client, `AbortSignal.timeout`), lab of 2026-12-16", "Express 5.3.0 (body-parser 2.x through `express.json`), ws 8.23.2, zod 4.6.7, pg 8.23.1, node-pg-migrate 9.0.1", "TypeScript 7.0.2", "PostgreSQL 17.12"]
derived-from: [nodejs/express-service/service-structure-deep-dive.md]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [nodejs, typescript, express, express-5, application-factory, router, dto, zod, validation, express-json, body-limit, error-middleware, async-handler, websocket, ws, backpressure, graceful-shutdown, external-api, idempotency-key, timeout, retry, worker, migrations]
ranked-sources: true
---

# The edges of an Express service: HTTP, WebSocket, an external API, a worker and migrations

## Summary
**TL;DR:** Everything that touches the outside world is an adapter: a thin file that translates between a wire format and one call on a business area. The Express app is built by `createApp(deps)` and connects to nothing; each area keeps its router and its request and response DTOs (data transfer objects) in its own `http.ts`; one error middleware turns every failure into a status code; the WebSocket hub drops a client that stops reading; shutdown closes WebSocket connections itself, because `server.close()` does not finish while one is open; the provider's JSON (JavaScript Object Notation) stays inside one private file. Each rule below is paired with the run in which its alternative failed.
**Use this when:** you add an HTTP (Hypertext Transfer Protocol) endpoint, a WebSocket feed, a call to another company's API (application programming interface) or a second program to an Express service, or you review one and want to know which failure each convention prevents.
**Not this doc:** the folder layout and its checks → `nodejs/express-service/service-with-business-areas.md`; events, the outbox and consumers → `nodejs/express-service/service-messaging-and-outbox.md`; environment variables → `nodejs/express-service/service-configuration.md`; ports and adapters as an idea → `software-design/architecture-styles/hexagonal-architecture.md`.

## Problem
Express gives a handler `req.body` as whatever the client sent, lets a module start listening the moment it is imported, and by default answers an error with the stack trace. A WebSocket library queues every message for a client that has stopped reading. A payment provider answers slowly, or charges the card and loses the answer. Each of these is harmless in a demo and expensive in production, and each is decided by where a few lines of code sit. This doc gives the place and the reason, for an Express 5 service with several business areas.

## Mental model
**Analogy:** the service desks of a bank. A teller (adapter) takes a paper form (wire format), checks that it is filled in, and passes a clean instruction to the back office (business area). The back office never reads customer handwriting, and its ledgers are never handed over the counter.

**Artifact:** where each piece lives in the lab's service.

| Piece | File | Reason |
|---|---|---|
| The Express app | `programs/api/app.ts`: `createApp(deps)` | Built from what it is given, so a test passes stubs |
| Listening, signals, wiring | `programs/api/main.ts` | The only file that reads the environment and knows every area |
| Router, request DTO, response DTO of orders | `orders/http.ts` | They change with the orders use cases; one folder per change |
| JSON body parsing, DTO parsing, the error middleware | `platform/http/http.ts` | Shared plumbing with no business rule |
| Business error → status code | `statusOf` in `programs/api/app.ts` | Only the composition root may know the error classes of every area |
| Open WebSocket connections | `platform/ws/hub.ts` | It sends strings; it does not know what an order is |
| The provider's HTTP calls and JSON shapes | `payments/internal/provider-client.ts` | Private: the boundary checks refuse an import of it from outside payments |
| Worker roles | `programs/worker/main.ts` | A second composition root, without Express |

## How it works
1. **The app is made by a function.** `createApp({ orders, ordersConfig, db, maxBodyBytes, log })` returns an Express application and opens nothing. A test file builds it with a stub `orders` object and no database: 3 tests pass with no `DATABASE_URL` set ✅[^lab]. The alternative, a module that creates the pool, runs a query and calls `app.listen` while it is being imported, failed in two ways: with the database down, the test file failed at import with `connect ECONNREFUSED`, before any test ran; with two test files importing it, both tests passed and the runner still reported the second file as failed, with `listen EADDRINUSE: address already in use` ✅[^lab].

2. **Each area owns its HTTP adapter.** `orders/http.ts` exports `ordersRouter({ orders, config })`, an Express `Router`; `createApp` mounts it under `/orders`. The router depends on a one-method interface (`Placer`), not on the orders object, which is what lets the test pass a stub ✅[^lab]. A top-level `http/` folder holding every router would be a layer folder again: each new endpoint would touch it and the area. The worker never imports `orders/http.ts`, so Express is absent from its module graph (step 9).

3. **A request DTO and a response DTO, never the business type.** When the body was spread into the business object, a client that sent `id`, `totalCents` and `paymentToken` got all three saved, with a total of 1 cent, and every response carried the payment token ✅[^lab]. OWASP (the Open Worldwide Application Security Project) calls this mass assignment and names DTOs as the first defence ✅[^owasp]. In the service, `CreateOrderRequest` is `z.strictObject({ sku, qty, unit_cents })` and the response is built field by field by `toResponse`, which has no token to copy ✅[^lab]. Zod's `z.object` strips unrecognized keys by default, while `z.strictObject` reports them ✅[^zod]. In the lab the same body with one extra key parsed successfully with the key gone under `z.object`, and failed with `unrecognized_keys` under `z.strictObject` ✅[^lab]. `safeParse` reported every issue of a body in one result, so one 422 answer names all wrong fields ✅[^lab].

4. **`express.json` has a limit, and its errors carry a `type`.** The default limit is `'100kb'` ✅[^body-parser]. With `limit: 1000`, a 1998-byte body produced an error with `type: 'entity.too.large'`, `status: 413`, `limit: 1000`, `length: 1998`; a truncated body produced `type: 'entity.parse.failed'`, `status: 400`; so did the valid JSON text `"pen"`, because strict mode accepts only objects and arrays ✅[^body-parser][^lab]. The parser looks only at requests whose `Content-Type` matches, and in Express 5 `req.body` is `undefined` when nothing parsed it ✅[^body-parser][^express-5]. In the lab a `text/plain` request reached the handler and failed with `TypeError: Cannot read properties of undefined` ✅[^lab]. The service therefore answers 415 before parsing when a POST is not `application/json` ✅[^lab].

5. **One error middleware, registered last.** In Express 5 a handler that returns a rejected promise has the rejection forwarded to the error-handling middleware ✅[^express-5], so handlers are plain `async` functions with no wrapper. The middleware has four arguments and comes after every route ✅[^express-errors]. The service's `problemHandler` maps, in order: its own `HttpProblem` (415, 422), body-parser's `err.type` (400, 413), then `statusOf(err)` from the composition root (409 out of stock, 402 payment declined, 503 provider unavailable); anything else is logged and answered with `{"error":"internal_error"}` ✅[^lab]. The lab's runs produced each of these answers except 503, which is in the code and was not exercised over HTTP. It delegates to `next(err)` when `res.headersSent`, as the guide requires ✅[^express-errors]. Without a middleware of your own, the default handler sent the message and stack trace of `Error: connect to db-primary failed for user shop_rw` to the client; with `NODE_ENV=production` it sent `Internal Server Error` ✅[^express-errors][^lab].

6. **Status codes say whose fault it is.** From the lab's run: 201 created; 400 the body is not JSON; 413 the body is too large; 415 the media type is not JSON; 422 the JSON is well formed and a field is wrong; 409 the request conflicts with the current stock; 402 the provider declined (the service's choice of code); 404 no such route ✅[^lab]. The meanings of 400, 409, 413, 415 and 422 are those of RFC (Request for Comments) 9110, the standard for HTTP semantics ✅[^rfc9110].

7. **The WebSocket hub never waits for a client.** `ws` runs in `noServer` mode and the hub handles the HTTP server's `upgrade` event for `/ws`. `broadcast` calls `send` for each client and returns. `bufferedAmount` is "the number of bytes of data that have been queued using calls to `send()` but not yet transmitted to the network" ✅[^ws]. With no bound, a client that stopped reading had 24.8 MiB queued (mebibytes; 1 MiB is 1,048,576 bytes) after 400 broadcasts of 64 KiB; with a bound of 1 MiB the hub called `terminate()` on it at broadcast 21, and the reading client received all 400 in both runs (one run each) ✅[^lab]. Orders calls `live.broadcast(text)` after its transaction committed; a notice may be missed, which is acceptable for a live feed and not for an event (see the messaging doc). Incoming messages are limited with `maxPayload`, whose default is 100 MiB ✅[^ws].

8. **Shutdown closes what `server.close()` leaves open.** `server.close()` of a Node.js HTTP server stops the server from accepting new connections and closes the connections that are not sending a request or waiting for a response ✅[^node-http]; like every `net.Server`, it is finally closed only when all connections have ended ✅[^node-net]. In the run: a new request was refused at once; the request in flight was answered 200; then the close callback still had not run 300 ms later (one run), because the connection of that request stayed open as keep-alive and a WebSocket was open; `closeIdleConnections()` removed the first, `closeAllConnections()` left the WebSocket open, and the callback ran only after the hub closed the WebSocket with code 1001 ✅[^lab]. The documentation of `closeAllConnections()` agrees: it "does not destroy sockets upgraded to a different protocol, such as WebSocket or HTTP/2" ✅[^node-http]. 1001 means the endpoint is "going away" ✅[^rfc6455]; `ws` does not close existing connections when its server closes ✅[^ws]. The order in `main.ts`: `server.close()`, a repeating `closeIdleConnections()`, `hub.shutdown()`, wait for the callback, `pool.end()`, with a timer that exits with code 1 if all this takes longer than `HTTP_SHUTDOWN_TIMEOUT_MS` ✅[^lab]. Express's own guide lists the same duties: stop accepting, finish ongoing requests, release resources, exit ✅[^express-shutdown].

9. **A second program is a second composition root.** `programs/worker/main.ts` composes the inventory area, the outbox relay and the Redis consumer. Its import graph reaches 13 local modules and the npm packages `pg`, `redis` and `zod`; `express` and `ws` are not in it, while the api's graph has `express`, `pg`, `ws` and `zod` ✅[^lab]. A dependency-cruiser rule keeps it that way (`worker-reaches-no-http-library`) ✅[^lab]. This works because Express is imported only by `http.ts` files and `programs/api/`, never by a business file.

10. **The provider's client hides the provider.** `payments.authorize(amount)` returns `{ token }` or throws `PaymentDeclined` or `PaymentUnavailable`; inside `src/`, the provider's path, header names and field names (`amount_minor`, `charge_id`) appear only in `internal/provider-client.ts`, which parses the answer with Zod; a provider error such as `{"error":{"code":"card_declined"}}` stops there too, and `payments.ts` turns the 402 status into `PaymentDeclined` ✅[^lab]. One `AbortSignal.timeout(TIMEOUT_MS)` covers all attempts ✅[^node-globals], and one idempotency key, a value the server uses "to recognize subsequent retries of the same request" ✅[^stripe], is sent with every attempt in the `Idempotency-Key` header ✅[^idem-draft]. Runs against the lab's fake provider, which records a charge when the request arrives and answers a repeated key with the first charge: a 402 answer became `PaymentDeclined` after 1 call; with the provider answering after 300 ms and a deadline of 100 ms, the call ended with `PaymentUnavailable` after 109 ms (one run), and the provider had still made the charge; a charge whose answer was lost and retried with the key was 2 calls and 1 charge, without the key 2 calls and 2 charges ✅[^lab].

11. **One migration history for the one database.** `migrations/` holds every table of every area, applied by node-pg-migrate into the table `schema_migrations`; a second run applied nothing ✅[^lab]. A history per area failed in both shapes tried: with a table per area, running orders first failed with `relation "products" does not exist`, because nothing records the order between histories; with one shared table, the library's order check refused the second folder ✅[^lab][^pg-migrate]. Two migrators started together: lock mode `fail` made one throw "Another migration is already running", and mode `wait` let both finish ✅[^lab]; `fail` is the default of the library's `advisory-lock-mode` option ✅[^pg-migrate].

## Worked example
Both programs from source, PostgreSQL and Redis in containers, a fake provider that declines above 1000 (lab of 2026-12-16, shortened):

```text
POST /orders {"sku":"pen","qty":3,"unit_cents":150}   -> 201 {"id":1,"sku":"pen","qty":3,"total_cents":450}
POST /orders {"sku":"pen","qty":7,"unit_cents":150}   -> 402 {"error":"payment_declined"}
POST /orders {"sku":"cup","qty":6,"unit_cents":1}     -> 409 {"error":"out_of_stock"}
POST /orders {"sku":"pen"}                            -> 422 {"error":"validation_failed","fields":[{"field":"qty",...},{"field":"unit_cents",...}]}
WebSocket client received: {"type":"order_placed","order_id":1,"sku":"pen","qty":3}
orders=1 | outbox rows=1 unsent=0 | stream entries=1 pending=0 | pen: in_stock=7 units_sold=3

stop the api: exit code 0; WebSocket close code 1001
stop the worker: exit code 0
```

One accepted order produced one row, one WebSocket notice and one event that the worker relayed and applied; the declined and the out-of-stock orders left nothing behind; both programs stopped cleanly ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A promise the handler neither returns nor awaits | The client got 200, then the process exited with code 1 ✅[^lab] | Express sees only the returned promise ✅[^express-errors]; the default mode of `--unhandled-rejections` is `throw`, which raises the rejection as an uncaught exception ✅[^node-cli] |
| An error thrown inside a timer callback in a handler | Not caught by Express; catch it and call `next(err)` ✅[^express-errors] | The guide covers returned promises and synchronous throws |
| `SIGTERM` on Windows | A handler can be registered, but another process cannot deliver the signal to it ✅[^node-process] | The lab's programs also accept the IPC (inter-process communication) message `"shutdown"`; on Linux the handler receives the signal |
| The deadline fires while the provider is working | The caller sees `PaymentUnavailable`, and the charge exists ✅[^lab] | A timeout says nothing about the other side; only the idempotency key makes the retry safe |
| The transaction stays open during the provider call | In the lab's `orders.place` the provider call is inside `inTx`, so a pooled connection and the stock row lock are held for up to `PAYMENTS_TIMEOUT_MS` ✅[^lab] | The alternative, charging before the transaction, needs a refund path when the stock check then fails |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Router and DTOs in the area's folder (chosen) | An endpoint and its use case change in one folder; the area's tests cover the wire format | The area folder imports `express`; only `http.ts` may |
| One top-level `http/` folder | All routes in one place | A second folder to edit for every change; it must import every area's types |
| `z.strictObject` for requests (chosen) | A client learns at once that a field is not accepted | Adding an optional field is a change clients must wait for |
| `z.object` for requests | Old servers tolerate new clients | A misspelt or forged field disappears without a trace |

## Takeaways
- `createApp(deps)` returns an app; only `main.ts` connects and listens.
- Parse every body with a strict request DTO and build every response from a response DTO.
- Register one error middleware last; never let the default handler answer in production.
- Bound each WebSocket client's queue, and close WebSocket connections yourself at shutdown.
- Give every outbound call one deadline and one idempotency key across its retries.
- A worker is another `main.ts`; keep Express out of business files so it never loads there.

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/nodejs/express-service-structure-2026-12-16/` — lab run of 2026-12-16 on Node.js 24.22.1 (Windows 11 x64), one run per claim: `out/s3-express.txt` (module-level app, factory test, async errors, `express.json`, shutdown, slow WebSocket client), `out/s2-rules.txt` (bound body, DTOs, status codes), `out/s4-edges.txt` (provider client, migrations, both programs together), `out/s1-layout.txt` (S1.9, what each program reaches); the service source is under `shop/src/`. [^lab]
- [Error Handling](https://expressjs.com/en/guide/error-handling.html) — Express project, living. Rank 1. Backs: returned promises, four-argument middleware defined last, the default handler, `headersSent`. [^express-errors]
- [Upgrade to Express v5](https://expressjs.com/en/guide/migrating-5.html) — Express project, living. Rank 1. Backs: rejected promises forwarded; `req.body` undefined when unparsed. [^express-5]
- [Health Checks and Graceful Shutdown](https://expressjs.com/en/advanced/healthcheck-graceful-shutdown.html) — Express project, living. Rank 1. Backs: the duties at shutdown. [^express-shutdown]
- [body-parser](https://github.com/expressjs/body-parser) — Express project, living. Rank 1. Backs: `limit` default, strict mode, error types and statuses. [^body-parser]
- [Net](https://nodejs.org/docs/latest-v24.x/api/net.html) — Node.js project, v24. Rank 1. Backs: a server is finally closed when all connections have ended. [^node-net]
- [HTTP](https://nodejs.org/docs/latest-v24.x/api/http.html) — Node.js project, v24. Rank 1. Backs: `server.close()` of an HTTP server, `closeAllConnections()` and upgraded sockets. [^node-http]
- [Global objects](https://nodejs.org/docs/latest-v24.x/api/globals.html) — Node.js project, v24. Rank 1. Backs: `AbortSignal.timeout`. [^node-globals]
- [Command-line API](https://nodejs.org/docs/latest-v24.x/api/cli.html) — Node.js project, v24. Rank 1. Backs: `--unhandled-rejections`, default mode `throw`. [^node-cli]
- [Process](https://nodejs.org/docs/latest-v24.x/api/process.html) — Node.js project, v24. Rank 1. Backs: signal events on Windows. [^node-process]
- [ws API documentation](https://github.com/websockets/ws/blob/master/doc/ws.md) — ws authors, living. Rank 1. Backs: `bufferedAmount`, `maxPayload`, server close and existing connections. [^ws]
- [Defining schemas](https://zod.dev/api) — Zod project, Zod 4. Rank 1. Backs: unrecognized keys in `z.object` and `z.strictObject`. [^zod]
- [CLI Usage](https://salsita.github.io/node-pg-migrate/cli) — node-pg-migrate authors, living. Rank 1. Backs: the order check of migrations, the default advisory lock mode. [^pg-migrate]
- [Idempotent requests](https://docs.stripe.com/api/idempotent_requests) — Stripe API reference, living. Rank 1. Backs: what an idempotency key is, as one provider defines it. [^stripe]
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110) — IETF, 2022. Rank 1. Backs: §15.5.1 (400), §15.5.10 (409), §15.5.14 (413), §15.5.16 (415), §15.5.21 (422). [^rfc9110]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — IETF, 2011. Rank 1. Backs: §7.4.1, status code 1001. [^rfc6455]
- [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) — IETF HTTPAPI working group, Internet-Draft 09, 2026 (not an RFC). Rank 2. Backs: purpose of the header. [^idem-draft]
- [Mass Assignment Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html) — OWASP (Open Worldwide Application Security Project), living. Rank 3. Backs: the weakness and DTOs as a defence. [^owasp]
- `knowledge/nodejs/express-service/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `nodejs/express-service/service-with-business-areas.md` — the layout these adapters sit in.
- `nodejs/express-service/service-messaging-and-outbox.md` — the event that leaves with the order.
- `nodejs/express-service/service-configuration.md` — where `HTTP_PORT` and `PAYMENTS_TIMEOUT_MS` come from.
- `go/packages-modules/service-transports-and-integrations.md` and `rust/project-structure/service-transports-and-integrations.md` — the same edges in Go and Rust.
- `software-design/architecture-styles/hexagonal-architecture.md` — inbound and outbound adapters.
- `nestjs/request-pipeline/validation-and-errors.md` — the same rules where a framework provides pipes and filters.
- `nestjs/fundamentals/lifecycle-events.md` — shutdown hooks, and signals on Windows.
- `js-runtime/promise-rejections.md` — what Node.js does with an unhandled rejection.
- `js-runtime/abort-signal.md` — `AbortSignal.timeout` and cancelling `fetch`.
- `javascript/error-handling/errors-and-custom-errors.md` — error classes and `cause`.
- `javascript/best-practices/nodejs-startup.md` — what loading modules costs at startup.
- `postgresql/operations-and-migrations.md` — writing migrations that are safe to run.
