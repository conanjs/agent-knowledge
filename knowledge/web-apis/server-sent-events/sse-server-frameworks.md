---
schema: knowledge-doc/v1
type: reference
topic: web-apis/server-sent-events
status: verified
applies-to: ["NestJS 12.6.3 on @nestjs/platform-express (lab and source); NestJS 11.1.6 source for the comparison", "FastAPI ≥ 0.135.0", "Starlette (docs read 2026-12-16)", "sse-starlette (main branch README, 2026-12)", "Go 1.27.5 net/http", "ASP.NET Core 10", "System.Net.ServerSentEvents 11.0.0 (prerelease)", "Node.js 24.22.1"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, sse, nestjs, fastapi, starlette, sse-starlette, go, net-http, aspnet-core, dotnet, framework-api]
derived-from: [web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md]
ranked-sources: true
---

# SSE APIs of NestJS, FastAPI / Starlette, Go and ASP.NET Core

## Summary
**TL;DR:** Each of the four stacks has a first-class way to serve Server-Sent Events (SSE), and they differ in what they do for you: NestJS 12 and FastAPI set the anti-buffering headers and ids or keep-alive pings themselves, sse-starlette adds pings and shutdown handling to Starlette, Go gives you only `Flusher` and `ResponseController`, and ASP.NET Core formats `SseItem<T>` values but serializes a bare `IAsyncEnumerable` as JSON ✅[^nest-stream][^fastapi][^sse-starlette][^go-http][^aspnet]. The catalog lists, per stack, the API, the headers and defaults it sets, how it notices a client leaving, and how it bounds a slow client.
**Use this when:** you write an SSE endpoint in one of these stacks and need its exact API, defaults or limits, or you review one and want to know what the framework already does.
**Not this doc:** why these defaults matter (resume, fan-out, drain) → `sse-servers-and-choosing-deep-dive.md`; the steps for a production stream → `serve-a-resumable-sse-stream.md`; Deno → `deno/web/websockets-sse-and-routing.md`; Bun's idle timeout → `bun/http-and-networking/bun-serve.md`.

## Scope
The server-side SSE API of NestJS 12.6.3 on Express (from its source at that tag and one lab run), FastAPI 0.135.0 and later, Starlette and the third-party sse-starlette package, Go 1.27.5 `net/http`, and ASP.NET Core 10 with `System.Net.ServerSentEvents`. Versions are those the cited pages describe on 2026-12-16. "Lab" means one run of `web-apis/server-sent-events/lab-setup.md` (runs E7 and E7b).

## Catalog
### API and what it writes

| Stack | API | Headers and framing it sets | Ids, pings, retry |
|---|---|---|---|
| NestJS 12.6.3 | `@Sse(path?, options?)` on a handler that returns an `Observable` of message objects (`data`, `type`, `id`, `retry`, `comment`); `options.method` sets the HTTP method, `GET` by default ✅[^nest-dec] | `Content-Type: text/event-stream`, `Cache-Control: private, no-cache, no-store, must-revalidate, max-age=0, no-transform`, `Connection: keep-alive`, `X-Accel-Buffering: no`; non-string `data` is sent as JSON ✅[^lab]. The source also sets `Pragma: no-cache` and `Expires: 0`, and leaves out `Connection` on HTTP/2 ✅[^nest-stream] | A message without `id` gets the next number of a counter that starts at 1 on each connection; a message with its own `id` keeps it and does not move the counter (`id: custom-7`, then `id: 1`) ✅[^lab]. The counter never reads `Last-Event-ID`, and a comment-only message gets no id ✅[^nest-stream] |
| FastAPI ≥ 0.135.0 | Path operation that `yield`s, with `response_class=EventSourceResponse` from `fastapi.sse`; yield `ServerSentEvent` to set `event`, `id`, `retry` or `comment` ✅[^fastapi] | `Cache-Control: no-cache`, `X-Accel-Buffering: no`; `data` is always JSON-encoded, `raw_data` is sent as is, and the two are mutually exclusive ✅[^fastapi] | A keep-alive ping comment every 15 seconds without messages ✅[^fastapi]; resume is the handler's job: the docs' example reads `Last-Event-ID` as a `Header()` parameter ✅[^fastapi] |
| Starlette | `StreamingResponse` over an async generator or a normal generator or iterator ✅[^starlette] | Nothing SSE-specific; the docs list `EventSourceResponse` only as a third-party response class ✅[^starlette] | — |
| sse-starlette | `EventSourceResponse` | — | `ping` 15 seconds (0 disables keep-alive pings), `send_timeout` `None` (no limit) ✅[^sse-starlette] |
| Go 1.27.5 `net/http` | Write the event text, then flush through `http.Flusher` or `http.ResponseController` (Go 1.20) ✅[^go-http] | Nothing: the handler sets `Content-Type` itself. The default HTTP/1.x and HTTP/2 writers support `Flusher`, wrappers may not, and handlers should test for it at runtime ✅[^go-http] | — |
| ASP.NET Core 10 | `TypedResults.ServerSentEvents` over an `IAsyncEnumerable<SseItem<T>>`; an `SseItem<T>` may carry an event type, an ID and a data payload of type `T` ✅[^aspnet] | — | The docs' example sets `ReconnectionInterval = TimeSpan.FromMinutes(1)` on each item ✅[^aspnet] |
| .NET `System.Net.ServerSentEvents` 11.0.0 | `SseFormatter`, `SseParser`, `SseItem<T>`, under a prerelease notice; `SseFormatter.WriteAsync` writes an `IAsyncEnumerable` of `SseItem` to a `Stream` with a `CancellationToken` ✅[^dotnet-sse][^sseformatter] | — | — |

### Client disconnect, slow clients and shutdown

| Stack | Client left | Slow client | Shutdown |
|---|---|---|---|
| NestJS 12.6.3 | The handler's `Observable` is unsubscribed (its `finalize` ran after the client destroyed the socket) ✅[^lab] | Events wait in memory while the client does not read; past `maxPendingDataLength` characters of event data (default 4 × 1024 × 1024; an event counts for at least 16; 0 or `Infinity` disables) the connection is dropped as if the client had disconnected and a warning is logged ✅[^nest-dec]. With a limit of 262,144, a client that read one chunk and paused was dropped after 524 events of 1,024 characters ✅[^lab] | `app.enableShutdownHooks()` → `nestjs/fundamentals/lifecycle-events.md` |
| FastAPI / sse-starlette | sse-starlette: on `http.disconnect` the stream is cancelled and the close handler starts, in that order and without delay ✅[^sse-starlette] | sse-starlette: `send_timeout` bounds a send, `None` by default ✅[^sse-starlette] | sse-starlette cancels generators at once by default; with cooperative shutdown it sets `shutdown_event`, and a generator that exits within `shutdown_grace_period` (default 0) ends cleanly, one that does not is force-cancelled ✅[^sse-starlette] |
| Go `net/http` | `Request.Context()` is canceled when the client's connection closes, when the request is canceled (with HTTP/2), or when `ServeHTTP` returns ✅[^go-http] | `ResponseController.SetWriteDeadline`: after the deadline writes do not block, but may still succeed if the data was buffered ✅[^go-http]; `Server.WriteTimeout` resets when a new request's header is read and cannot be set per request ✅[^go-http] | `Server.Shutdown` closes listeners, then idle connections, then waits indefinitely for connections to return to idle, unless its context expires ✅[^go-http] |
| ASP.NET Core 10 | The docs' example loops until its `CancellationToken` is cancelled ✅[^aspnet] | — | — |

### Rules with their modal verbs

| Stack | Rule | Source |
|---|---|---|
| sse-starlette | `shutdown_grace_period` should be less than the ASGI server's graceful shutdown timeout (for example uvicorn's `--timeout-graceful-shutdown`), otherwise the process is killed before the grace period expires | should ✅[^sse-starlette] |
| sse-starlette | Hold a concurrency permit in the response's `__call__`, not in the endpoint: the endpoint returns before the stream starts | ✅[^sse-starlette] |
| Go | After `Shutdown` is called, wait for it to return instead of exiting; `Shutdown` does not close or wait for hijacked connections, which the caller should notify separately (for example from `RegisterOnShutdown`) | "Make sure", should ✅[^go-http] |
| Go | A `ResponseController` may not be used after `ServeHTTP` returns | may not ✅[^go-http] |
| ASP.NET Core | Return the stream through `TypedResults.ServerSentEvents`: an `IAsyncEnumerable<SseItem<T>>` returned directly is serialized as JSON | always ✅[^aspnet] |

## Lookup notes
- **NestJS versions differ on errors.** In NestJS 11.1.6 an error in the `Observable` is sent as an `error` event with the error's message ✅[^nest11-rrc]. In 12.6.3 a plain `Error('boom')` reached the client as `event: error` with `data: Internal server error`; only the message of an HTTP error is sent ✅[^lab][^nest-rrc].
- **NestJS ids do not resume.** The automatic counter starts at 1 for each connection's stream and never reads `Last-Event-ID` ✅[^nest-stream], so a client that reconnects with `Last-Event-ID: 3` gets ids numbered from 1 again (from the source; the lab did not send that header). To resume, set `id` on each message from your own event log and read `Last-Event-ID` from the request.
- **`@Sse()` options changed between 11.1.6 and 12.6.3:** in 11.1.6 the decorator takes only a path and always registers `GET` ✅[^nest11-dec]; in 12.6.3 it also takes the `maxPendingDataLength` drop and the `method` option ✅[^nest-dec]. Versions in between were not checked. A route that streams bulk data faster than clients read needs a higher limit (the docs' own example: `@Sse('logs', { maxPendingDataLength: 64 * 1024 * 1024 })`) ✅[^nest-dec].
- **Go middleware can hide `Flush`.** A wrapper `ResponseWriter` without `Unwrap` makes `ResponseController.Flush` return an error → `go/best-practices/services-and-operations.md`; `httputil.ReverseProxy` flushes `text/event-stream` at once → `go/standard-library/http-roundtripper-and-reverse-proxy.md`.
- **Node.js sends no headers before the first write.** A NestJS-free `node:http` handler that calls `writeHead()` and then waits sends nothing; a proxy in front can time out "while reading response header". Write a comment line at once → `serve-a-resumable-sse-stream.md`.

## Takeaways
- On NestJS 12, set `id` yourself on every event you want to resume from; the automatic ids are per connection. [rule-candidate]
- On ASP.NET Core, always return `TypedResults.ServerSentEvents(...)`, never the bare `IAsyncEnumerable`. [rule-candidate]
- On Go, check `Flush` errors and end SSE handlers yourself when shutdown starts; `Shutdown` waits for active connections indefinitely unless its context expires. [rule-candidate]
- On sse-starlette, keep `shutdown_grace_period` below the ASGI server's graceful shutdown timeout. [rule-candidate]

## Verification status
- Verified: 40 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [nest/packages/common/decorators/http/sse.decorator.ts at v12.6.3](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/decorators/http/sse.decorator.ts) — NestJS, v12.6.3. Rank 1. Backs: `@Sse()` options `method` and `maxPendingDataLength`, its default, the drop, the `logs` example. [^nest-dec]
- [nest/packages/core/router/sse-stream.ts at v12.6.3](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/router/sse-stream.ts) — NestJS, v12.6.3. Rank 1. Backs: the per-connection id counter, `Last-Event-ID` not read, comment-only messages, headers including `Pragma`, `Expires` and HTTP/2. [^nest-stream]
- [nest/packages/core/router/router-response-controller.ts at v12.6.3](https://github.com/nestjs/nest/blob/v12.6.3/packages/core/router/router-response-controller.ts) — NestJS, v12.6.3. Rank 1. Backs: which error message is sent after the headers. [^nest-rrc]
- [nest/packages/common/decorators/http/sse.decorator.ts at v11.1.6](https://github.com/nestjs/nest/blob/v11.1.6/packages/common/decorators/http/sse.decorator.ts) — NestJS, v11.1.6. Rank 1. Backs: `@Sse(path?)` with no options in 11.1.6; a copy read on 2026-12-16 is `research/web-apis/sse-lab-2026-12-16/out/nestjs-11.1.6-sse.decorator.ts`. [^nest11-dec]
- [nest/packages/core/router/router-response-controller.ts at v11.1.6](https://github.com/nestjs/nest/blob/v11.1.6/packages/core/router/router-response-controller.ts) — NestJS, v11.1.6. Rank 1. Backs: the 11.1.6 error event. [^nest11-rrc]
- [Server-Sent Events (SSE) - FastAPI](https://fastapi.tiangolo.com/tutorial/server-sent-events/) — FastAPI, living. Rank 1. Backs: `EventSourceResponse`, `ServerSentEvent`, JSON `data` and `raw_data`, ping, headers, resume example. [^fastapi]
- [Responses - Starlette](https://starlette.dev/responses/) — Starlette, living. Rank 1. Backs: `StreamingResponse`, third-party `EventSourceResponse`. [^starlette]
- [sysid/sse-starlette](https://github.com/sysid/sse-starlette) — sse-starlette project, living. Rank 1. Backs: options and defaults, disconnect order, cooperative shutdown, the grace-period rule, the concurrency-limit rule. [^sse-starlette]
- [http package - net/http](https://pkg.go.dev/net/http) — The Go Authors, go1.27.5. Rank 1. Backs: `Flusher`, `ResponseController`, `SetWriteDeadline`, `Request.Context`, `WriteTimeout`, `Shutdown`, `RegisterOnShutdown`. [^go-http]
- [Create responses in Minimal API applications](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/responses) — Microsoft, living. Rank 1. Backs: `TypedResults.ServerSentEvents`, `SseItem<T>`, the heart-rate example, the JSON pitfall. [^aspnet]
- [System.Net.ServerSentEvents Namespace](https://learn.microsoft.com/en-us/dotnet/api/system.net.serversentevents) — Microsoft, living. Rank 1. Backs: namespace contents, prerelease notice. [^dotnet-sse]
- [SseFormatter Class](https://learn.microsoft.com/en-us/dotnet/api/system.net.serversentevents.sseformatter) — Microsoft, living. Rank 1. Backs: `WriteAsync`. [^sseformatter]
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16, runs E7 (`out/e7-nestjs-sse.txt`) and E7b (`out/e7b-nestjs-slow-client.txt`): NestJS 12.6.3 on Express, Node.js 24.22.1. [^lab]
- `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `web-apis/server-sent-events/serve-a-resumable-sse-stream.md` — the steps these APIs plug into.
- `web-apis/server-sent-events/best-practices.md` — the numbered practices.
- `nestjs/fundamentals/lifecycle-events.md` — NestJS shutdown hooks.
- `go/standard-library/net-http.md` — the Go HTTP server.
