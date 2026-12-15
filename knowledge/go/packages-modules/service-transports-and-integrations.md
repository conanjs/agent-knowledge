---
schema: knowledge-doc/v1
type: concept
topic: go/packages-modules
status: verified
applies-to: ["Go 1.27 (go1.27.4, linux/amd64, golang:1.27.4 image), lab of 2026-12-15", "github.com/coder/websocket v1.8.16", "PostgreSQL 17.12 through github.com/lib/pq v1.12.3 and Redis 8.12.0 through github.com/redis/go-redis/v9 v9.24.1, for the WebSocket, pool and end-to-end runs"]
derived-from: [go/packages-modules/service-structure-deep-dive.md]
last-verified: 2026-12-15
last-updated: 2026-12-15
tags: [go, golang, project-layout, adapters, http-handler, request-dto, response-dto, validation, encoding-json, json-v2, websocket, graceful-shutdown, external-api, idempotency-key, retries, scheduled-jobs, worker-binary, composition-root]
ranked-sources: true
---

# Where transports and integrations go in a Go service: HTTP, WebSocket, external APIs, jobs

## Summary
**TL;DR:** Every way into a service (an HTTP request, a WebSocket connection, a timer) is an *inbound adapter*: it decodes a struct made for that wire format, validates it and calls an exported function of one business area. Every way out (a push to connected clients, a call to another company's API) is an *outbound adapter*: the business area declares a one-method interface, a technical package or a nested `internal/` package implements it with the library, and only `main` connects them. In the lab this kept a forged `"ID"` out of an order, kept one stalled WebSocket client from delaying `PlaceOrder` (2 ms against more than 2 s), and made a retried payment charge once instead of twice.
**Use this when:** you add an endpoint and ask where the handler, the request struct and the response struct go; you add WebSocket push, a call to an external API, a scheduled job or a second binary; or you review code where a handler decodes JSON straight into a domain struct.
**Not this doc:** the inner structure (facades, cycles, transactions, tests) → `go/packages-modules/service-with-internal-modules.md`; publishing and consuming events through Redis, Kafka or RabbitMQ → `go/packages-modules/service-messaging-and-outbox.md`; environment variables → `go/packages-modules/service-configuration.md`; why this layout and not another → `go/packages-modules/service-structure-deep-dive.md`; `net/http` itself → `go/standard-library/net-http.md`; gRPC → `go/ecosystem/grpc-and-protobuf-services.md`.

## Problem
A service that already has one package per business area (orders, inventory, payments: called *business areas* here, because in Go "module" means the whole `go.mod` unit) still has to meet the outside world, and each meeting point invites a shortcut. The handler decodes the request body into the domain struct, and a client sets a field it should never control. The WebSocket code is written inside the orders package, and now orders imports a WebSocket library and one slow browser tab delays every order. The payment provider's JSON field names appear in orders, and a provider change becomes an orders change. A timer is started in an `init` function and runs in every binary, including the command-line tools. Each shortcut works on the first day; the question is where each piece goes so that it keeps working.

Abbreviations: HTTP (Hypertext Transfer Protocol), JSON (JavaScript Object Notation), API (application programming interface), gRPC (a remote-procedure-call framework over HTTP/2), KiB (kibibyte, 1,024 bytes).

## Mental model
**Analogy:** a department store with several doors. The customers' entrance, the public-address system and the phone line to the bank are *doors*; the departments are behind counters. A door never decides anything about the business: a receptionist (inbound adapter) turns what arrives into a request at one counter, on that counter's own form; a courier (outbound adapter) carries out what a department asks for, on the outside party's form. The department never fills in the outside party's form itself.

Terms: a **DTO** (data transfer object) is an object that carries data between processes ✅[^dto]; here, a struct that exists only to define one wire format. A **domain type** is the struct the business rules work on. An **adapter** is the technology-specific piece that converts between an outside conversation and a call the application understands; adapters for actors that drive the application are called primary or driving, those for actors the application drives secondary or driven ✅[^hex]. This doc says inbound and outbound.

**Artifact:** the inbound HTTP adapter of "place an order" in the lab, `internal/orders/http.go` ✅[^lab]:
```go
func CreateHandler(svc Placer, c Config, maxBody int, statusOf func(error) (int, string)) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var req CreateRequest                                  // request DTO
		if !httpapi.DecodeJSON(w, r, maxBody, &req) {          // size limit, strict decoding: 413 or 400
			return
		}
		if problems := req.Validate(c); len(problems) > 0 {    // every problem at once: 422
			httpapi.WriteError(w, http.StatusUnprocessableEntity, "validation_failed", problems...)
			return
		}
		o, err := svc.PlaceOrder(r.Context(), req.Input())     // domain input → facade → domain type
		if err != nil {
			status, code := statusOf(err)                      // main knows every area's errors
			httpapi.WriteError(w, status, code)
			return
		}
		httpapi.WriteJSON(w, http.StatusCreated, NewResponse(o)) // response DTO
	})
}
```

## How it works

### 1. One question places every piece: who starts the conversation?

| Kind | Started by | What it does | Which interface, declared where |
|---|---|---|---|
| Inbound adapter | The outside (a client, a broker, a clock) | Decodes its DTO, validates, calls a facade | The adapter declares what it needs from the facade (`orders.Placer`), or calls the facade directly |
| Outbound adapter | A business area | Implements what the area asked for, with a library | The *calling* area declares it (`orders.Broadcaster`, `orders.Authorizer`) |

WebSocket is the case that looks like both: the client opens the connection (inbound: an HTTP handler that `main` registers at `GET /ws`), and every message after that is started by the service (outbound: `orders.Broadcaster`). It is placed as two pieces, one of each kind.

Go's convention is that an interface belongs to the package that uses it, not the one that implements it ✅[^crc]. In this structure that convention is what lets `orders` push to WebSocket clients and charge a card without importing a WebSocket library, the payments package or an HTTP client: in the lab `internal/orders` depends on no third-party package ✅[^lab].

Where each piece of the lab lives ✅[^lab]:

| Piece | Package | Transport or third-party packages its file imports |
|---|---|---|
| `CreateRequest`, `Response`, `CreateHandler` (HTTP, orders) | `internal/orders` (`http.go`) | `net/http` |
| `DecodeJSON`, `WriteJSON`, `WriteError`, the error body | `internal/platform/httpapi` | `net/http`, `encoding/json` |
| The hub: connections, buffers, close | `internal/platform/ws` | `github.com/coder/websocket`, `net/http` |
| `Broadcaster` interface, the live-message DTO | `internal/orders` (`live.go`) | `encoding/json`; no WebSocket library |
| `Gateway`: provider → payments' own errors | `internal/payments` (`gateway.go`) | `net/http`, for the `*http.Client` it is given and one status constant; no provider JSON |
| Provider client and provider DTOs | `internal/payments/internal/provider` | `net/http`, `encoding/json` |
| Ticker for a scheduled job | `cmd/worker` | none (`time` only) |
| Error → HTTP status for errors of *several* areas | `cmd/api` (`statusOf`) | `net/http`, for the status constants |

### 2. HTTP in and out: four structs

Five actors, all in one process except the client:

- **Client** — its job: sends JSON and reads the answer, via `POST /orders`.
- **`httpapi.DecodeJSON`** — its job: bounds and decodes the body, via `http.MaxBytesReader` and a `json.Decoder`.
- **`orders.CreateRequest`** — its job: lists what a client may send, and validates it, via `Validate` and `Input`.
- **`orders.Service`** (the facade) — its job: applies the business rules in one transaction, via `PlaceOrder`.
- **`statusOf` in `cmd/api`** — its job: turns any area's error into a status and a stable code.

```text
JSON ─▶ CreateRequest ─▶ PlaceInput ─▶ PlaceOrder ─▶ Order ─▶ Response ─▶ JSON
        request DTO      domain input   facade        domain   response DTO
```

1. **`DecodeJSON` limits the body first.** `http.MaxBytesReader` returns an error of type `*http.MaxBytesError` (Go ≥ 1.19) for a read beyond the limit ✅[^http]. Offered 1,048,586 bytes with a limit of 256, the handler read 257 and answered `413 {"error":"body_too_large"}` ✅[^lab].
2. **`DecodeJSON` decodes strictly.** By default `encoding/json` ignores object keys with no matching struct field; `Decoder.DisallowUnknownFields` (Go ≥ 1.10) makes them an error ✅[^json]. A `Decoder` also stops after one value, so the helper asks for one more token and refuses anything but end of input ✅[^lab].
3. **`CreateRequest.Validate` checks the request on its own**, without the database, and returns every problem: three bad fields gave one `422` with three entries ✅[^lab].
4. **`Input()` maps to the domain input**, the facade runs, and `NewResponse` maps the resulting `Order` to the response DTO: `201 {"id":7,"sku":"pen","qty":2,"total_cents":300}` in the handler test, where a stub stands in for the facade and returns an `Order` whose payment token does not appear in the response ✅[^lab].
5. **Errors are mapped once, in `main`.** `orders` does not import `inventory`, so it cannot name `inventory.ErrOutOfStock`; `cmd/api` passes `statusOf` in; in the end-to-end run it returned 402 and 409. In the handler test, where a stand-in of the same shape is passed, an error it does not know became `500 {"error":"internal_error"}`, never the error's text ✅[^lab].

Why the request needs its own struct: binding request data straight onto an internal object lets a caller set fields the developer never meant to expose (mass assignment), and a dedicated input object with only the editable fields is the first listed defence ✅[^owasp]. In the lab, `{"SKU":"pen","Qty":1,"ID":999,"Total":1,"PaymentToken":"forged"}` decoded into the domain type `orders.Order` without error and set all five fields; decoded into `CreateRequest` it failed with `json: unknown field "ID"` ✅[^lab].

The status codes follow their definitions: 400 for a request the server will not process because of a client error such as malformed syntax, 413 for content larger than the server is willing to process, 422 for content that is well-formed but whose instructions cannot be processed ✅[^rfc9110].

**Go 1.27 and `encoding/json/v2`.** From Go 1.27, `encoding/json/v2` is a regular package and `encoding/json` runs on its implementation with its marshaling and unmarshaling behaviour preserved ✅[^go127]; the text of error messages may differ, and a build-time opt-out exists for now (`go/standard-library/io-and-encoding-json.md` has both, with the wider list of differences). The lab's scripts set no `GOEXPERIMENT`. v2 matches member names case-sensitively and rejects duplicate names by default; like v1 it ignores unknown members unless told otherwise (`RejectUnknownMembers`) ✅[^jsonv2]. Run on the same bodies ✅[^lab]: for `{"SKU":"pen","QTY":2,"Unit_Cents":150}` v1 filled the struct and plain v2 `Unmarshal` returned no error and a zero struct; for `"qty"` given twice v1 kept the last value (50) and v2 returned `duplicate object member name "qty"`. A handler that moves to v2 therefore needs `RejectUnknownMembers(true)`, or a wrongly-cased field arrives as zero.

### 3. WebSocket: plumbing in a technical package, the message in the area

The standard library has no WebSocket server, so a library is needed. The lab uses `github.com/coder/websocket` v1.8.16: zero dependencies, `context.Context` in its API, concurrent writes, maintained by Coder ✅[^ws-repo]; `github.com/gorilla/websocket`, whose README calls its API stable ✅[^gorilla], is the other common choice.

- **`platform/ws.Hub`** owns the connections. Its `ServeHTTP` upgrades the request with `websocket.Accept`, calls `CloseRead` (the server only sends; that call starts a goroutine that reads until the connection closes, which is how a close from the client is noticed ✅[^ws]) and then stays in a loop, in the handler's own goroutine, that drains the client's buffered channel and writes each message with a write timeout.
- **`orders`** declares `type Broadcaster interface { Broadcast(msg []byte) }`, builds its own DTO `{"type":"order_placed","order_id":…,"sku":…,"qty":…}` and calls `Broadcast` *after* the transaction has committed.
- **`Broadcast` never waits for a client** ✅[^lab]:

```go
for c := range h.clients {
	select {
	case c.send <- msg:          // room in this client's buffer
	default:                     // buffer full: this client is too slow
		delete(h.clients, c)
		c.kick()                 // cancels its context; its goroutine closes the connection
		h.dropped.Add(1)
	}
}
```

Measured with 2 reading clients and 1 that never reads, 64 KiB messages (one run) ✅[^lab]:

| Hub | Broadcasts | `PlaceOrder` |
|---|---|---|
| Naive: writes to each connection in turn under one lock, with no deadline on a write | Number 41 did not return within 1 s | Did not return within 2 s, although its transaction was committed |
| Bounded: 8 messages per client, full buffer disconnects | 300 of 300; slowest call 90 µs; the silent client was dropped at broadcast 51 | Returned in 2 ms |

**Shutdown.** `http.Server.Shutdown` does not close and does not wait for hijacked connections such as WebSockets ✅[^http]. In the lab it returned nil after 20 µs with 2 WebSocket clients still connected, and each received a message sent afterwards; `hub.Shutdown`, called next, closed them with status 1001 ("going away" ✅[^rfc6455]) ✅[^lab]. The order in `cmd/api` is: `srv.Shutdown`, then `hub.Shutdown`, then the deferred `db.Close`.

**More than one replica.** A hub in memory knows only its own process's clients: a client connected to replica 2 received 0 messages for an order placed on replica 1, and 1 once the announcement went through a Redis Pub/Sub channel that both replicas subscribe to ✅[^lab]. The adapter for that (`redisbus.Fanout`) satisfies the same `Broadcaster` interface, so `orders` did not change.

### 4. An external API: a nested client, the area's own errors

Three actors: **`orders`** (asks for a payment through `orders.Authorizer`), **`payments.Gateway`** (decides what a provider answer means for the business), **`payments/internal/provider`** (speaks the provider's HTTP and JSON).

```go
func (g *Gateway) Authorize(ctx context.Context, amount kernel.Cents) error {
	ctx, cancel := context.WithTimeout(ctx, g.timeout)   // one limit for the call, retries included
	defer cancel()
	key := rand.Text()                                   // idempotency key: the same for every attempt
	_, err := g.client.CreateCharge(ctx, key, int64(amount))
	if err == nil {
		return nil
	}
	var perr *provider.Error
	if errors.As(err, &perr) && perr.Status == http.StatusPaymentRequired {
		return ErrDeclined                               // the area's own error, without provider text
	}
	return fmt.Errorf("%w: %v", ErrUnavailable, err)
}
```
(The lab's function also has a switch for the "no key" variant below.)

Run against the lab's fake provider, served by an `httptest` server; it counts calls and charges, and it is written to recognise a repeated `Idempotency-Key` and answer with the first charge ✅[^lab]:

| Case | Calls to the provider | Charges made | Caller sees |
|---|---|---|---|
| Approved | 1 | 1 | nil; an `Idempotency-Key` of 26 characters was sent |
| Declined (402) | 1 (not retried) | 0 | `payments.ErrDeclined` |
| Provider answers after 300 ms, timeout 100 ms | — | — | After 100 ms, an error that `errors.Is` matches to `payments.ErrUnavailable`; its text ends with `context deadline exceeded` |
| Response lost once (charge made, then 503), retry **with** key | 2 | 1 | nil |
| Same, retry **without** key | 2 | **2** | nil: the customer paid twice |
| Same, no key and no retry | 1 | 1 | `payments.ErrUnavailable`: charged, and reported as failed |

One payment provider's API reference defines an idempotency key as a unique value generated by the client that the server uses to recognise retries of the same request ✅[^stripe]; an IETF (Internet Engineering Task Force) Internet-Draft specifies an `Idempotency-Key` request header for making `POST` and `PATCH` fault-tolerant ✅[^idem-draft]. Without one, a retry of a non-idempotent call is a second request; with one, the single charge in the table depends on the provider honouring the key, as the fake one does. The last row shows what a retry cannot fix: the caller still does not know the outcome and needs a way to ask the provider later.

The provider's structs (`amount_minor`, `card_declined`) cannot leak: an import of `payments/internal/provider` from `orders` fails with `use of internal package … not allowed` ✅[^lab].

### 5. Jobs, and what each binary wires

A scheduled job is a ticker that calls a facade. It belongs to a program that has no HTTP port to answer, so the lab has a second `main` package that imports the same `internal/` tree ✅[^lab]:

| | `cmd/api` | `cmd/worker` |
|---|---|---|
| Inbound adapters started | `POST /orders`, `GET /ws`, `GET /healthz` | Message consumer, ticker (`WORKER_ROLES=relay,consumer,jobs`) |
| Outbound adapters built | WebSocket hub, payments gateway, outbox recorder | Broker client (Redis, Kafka or RabbitMQ), outbox relay |
| Third-party modules linked | `coder/websocket`, `lib/pq` | `lib/pq`, `go-redis`, `franz-go`, `amqp091-go` and their dependencies; no WebSocket library |
| Stops on `SIGTERM` | exit status 0 | exit status 0 |

The job itself: `inventory.LowStock` called every 200 ms ran 5 times, then the process stopped on the signal ✅[^lab].

## Worked example
One run of both binaries with PostgreSQL 17.12, Redis 8.12.0 and a fake provider that declines amounts above 1,000; stock is 10 pens. Four requests, and the layer that answered each ✅[^lab]:

| Request body | Answered by | Response | State afterwards |
|---|---|---|---|
| `{"sku":"pen","qty":2,"unit_cents":150}` | every layer ran | `201 {"id":1,"sku":"pen","qty":2,"total_cents":300}`; the WebSocket client received `{"type":"order_placed","order_id":1,"sku":"pen","qty":2}` | `orders=1`, 1 event sent, `units_sold(pen)=2` |
| `{"sku":"pen","qty":7,"unit_cents":150}` (1,050) | the provider, through `payments`; the transaction rolled back | `402 {"error":"payment_declined"}` | unchanged |
| `{"sku":"pen","qty":20,"unit_cents":10}` | `inventory`'s rule inside the transaction | `409 {"error":"out_of_stock"}` | unchanged |
| `{"sku":"pen","qty":0,"unit_cents":150}` | `CreateRequest.Validate`; the facade was never called | `422 {"error":"validation_failed","fields":[{"field":"qty","problem":"must be between 1 and the configured maximum"}]}` | unchanged |

Both processes then received `SIGTERM` and exited with status 0; the API printed `api stopped` after closing its listener and its WebSocket connections ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Data after the first JSON value (`{…} {…}`, `{…} trailing`) | A `Decoder` with `DisallowUnknownFields` accepted `{…} trailing`; the lab's helper answered 400 to a second value | A `Decoder` reads one value and stops ✅[^lab] |
| A client sends a data message to the send-only endpoint | `CloseRead` closes the connection with a policy-violation status ✅[^ws] | The endpoint was declared write-only. Where a server does read, the library limits one message to 32,768 bytes by default ✅[^ws] |
| A WebSocket page on another origin connects | `Accept` verifies the origin unless `InsecureSkipVerify` is set; `OriginPatterns` widens it and its documentation warns about cross-site request forgery ✅[^ws] | The handshake is an HTTP request that carries cookies |
| A client is offline when the order is placed | It never gets the live message | The hub keeps no history (read from its code; no run tested it): a live notice, not a record ✅[^lab] |
| The provider call runs inside the order's transaction | 6 orders for one product, pool of 2, provider 200 ms: 1.22 s, with 2.04 s of waiting for a connection; with the call made before the transaction, 210 ms and 20 ms (one run) ✅[^lab] | A transaction is bound to one connection ✅[^sql]. From the code, not from a separate measurement: the stock row is updated before the provider is called, so its lock is also held during the call |
| The same job on two replicas | Both tickers fire | Each process has its own clock; a job that must run once needs a lock (`postgresql/advisory-locks.md`) |
| A handler needs an error of another area | It gets a function from `main` | The area may not import the other area; `main` imports both ✅[^lab] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Handler and DTOs inside the area package (the lab's choice) | "Place an order" reads in one folder; fewer exported names | The area imports `net/http` ✅[^lab] |
| Handlers in a sub-package (`orders/ordershttp`) or one `internal/httpapi` for all areas | The area has no transport code | More exported facade surface; one shared handler package imports every area and grows with each |
| Disconnect a slow WebSocket client (the lab's choice) | `Broadcast` cost stays bounded | The client must reconnect and re-fetch state |
| Drop messages for a slow client instead | The connection survives | The client silently misses messages and cannot tell |
| Call the provider inside the transaction | A declined payment rolls the order back with no extra code | Connections and row locks are held for the provider's latency |
| Call the provider before the transaction | Short transactions | A failed transaction after an approved charge needs a refund |

## Takeaways
- Decode request bodies into a struct made for that request, with unknown fields rejected and the body size limited; never into a domain type. [rule-candidate]
- A business area declares the interface for anything it sends outward; the library stays in a technical package or in the area's nested `internal/`. [rule-candidate]
- A WebSocket hub needs a bounded buffer per client and a rule for a full buffer, and its own shutdown step after `http.Server.Shutdown`. [rule-candidate]
- Retry a non-idempotent call to another service only with an idempotency key, inside one deadline. [rule-candidate]
- Work that no HTTP request owns (relay, consumer, timer) goes into a second `main` package that shares `internal/`.

## Verification status
- Verified: 45 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-15

## References
- `research/go/go-service-structure-2026-12-15/` — lab run of 2026-12-15 in `golang:1.27.4` (Go 1.27.4, linux/amd64): `out/run-edges.txt` (E1 handler and DTOs, E2 JSON v1 and v2, E3 provider client), `out/run-db.txt` (D2 WebSocket, D7 the end-to-end run, D8 job, D9 pool; PostgreSQL 17.12, Redis 8.12.0), `out/run-structure.txt` (S0 imports, S1 what each binary links, S3 nested `internal/`). [^lab]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `encoding/json/v2` available, `encoding/json` backed by it. [^go127]
- [Package encoding/json](https://pkg.go.dev/encoding/json) — Go team, Go 1.27. Rank 1. Backs: unknown keys ignored by default, `DisallowUnknownFields`. [^json]
- [Package encoding/json/v2](https://pkg.go.dev/encoding/json/v2) — Go team, Go 1.27. Rank 1. Backs: case-sensitive matching, `RejectUnknownMembers`, duplicate names. [^jsonv2]
- [Package net/http](https://pkg.go.dev/net/http) — Go team, Go 1.27. Rank 1. Backs: `MaxBytesReader`, `MaxBytesError`, `Server.Shutdown` and hijacked connections. [^http]
- [Package database/sql](https://pkg.go.dev/database/sql) — Go team, Go 1.27. Rank 1. Backs: a `Tx` is bound to a single connection. [^sql]
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110) — IETF, 2022. Rank 1. Backs: §15.5.1 (400), §15.5.14 (413), §15.5.21 (422). [^rfc9110]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — IETF, 2011. Rank 1. Backs: §7.4.1, status code 1001. [^rfc6455]
- [Package websocket](https://pkg.go.dev/github.com/coder/websocket) — Coder, v1.8.16. Rank 1. Backs: `Accept`, `CloseRead`, the read limit, origin verification. [^ws]
- [coder/websocket](https://github.com/coder/websocket) — Coder, living. Rank 1. Backs: the library's features and maintainer. [^ws-repo]
- [gorilla/websocket](https://github.com/gorilla/websocket) — Gorilla project, living. Rank 1. Backs: its README's status statement. [^gorilla]
- [Hexagonal Architecture](https://alistair.cockburn.us/hexagonal-architecture/) — Alistair Cockburn, 2005. Rank 1. Backs: adapters, primary and secondary actors. [^hex]
- [Idempotent requests](https://docs.stripe.com/api/idempotent_requests) — Stripe API reference, living. Rank 1. Backs: what an idempotency key is, as one provider defines it. [^stripe]
- [The Idempotency-Key HTTP Header Field](https://datatracker.ietf.org/doc/draft-ietf-httpapi-idempotency-key-header/) — IETF HTTPAPI working group, Internet-Draft 09, 2026 (not an RFC). Rank 2. Backs: purpose of the header. [^idem-draft]
- [Go Code Review Comments](https://go.dev/wiki/CodeReviewComments) — Go Wiki, living. Rank 3. Backs: §Interfaces. [^crc]
- [Data Transfer Object](https://martinfowler.com/eaaCatalog/dataTransferObject.html) — Martin Fowler (the pattern catalog of *Patterns of Enterprise Application Architecture*), living. Rank 3. Backs: the definition of a DTO. [^dto]
- [Mass Assignment Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Mass_Assignment_Cheat_Sheet.html) — OWASP (Open Worldwide Application Security Project), living. Rank 3. Backs: the weakness and DTOs as a defence. [^owasp]
- `knowledge/go/packages-modules/service-structure-deep-dive.md` — the decision notebook this doc was distilled from.

## Related
- `go/packages-modules/service-structure-deep-dive.md` — why each piece is placed this way, with every rejected option.
- `go/packages-modules/service-with-internal-modules.md` — the structure behind the facades these adapters call.
- `go/packages-modules/service-messaging-and-outbox.md` — the other inbound and outbound pair: events.
- `go/packages-modules/service-configuration.md` — where `orders.Config` and `payments.Config` come from.
- `go/standard-library/net-http.md` and `go/standard-library/io-and-encoding-json.md` — the packages used here.
- `go/best-practices/security.md` (`GB-X7`, body limits) and `go/best-practices/services-and-operations.md` (`GB-O6` to `GB-O8`: health, shutdown order, retries).
- `go/ecosystem/grpc-and-protobuf-services.md` — a gRPC server as another inbound adapter.
- `software-design/architecture-styles/hexagonal-architecture.md` — ports and adapters without Go.
