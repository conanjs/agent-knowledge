---
schema: knowledge-doc/v1
type: concept
topic: nestjs/request-pipeline
status: verified
applies-to: ["NestJS 11.2.4 (@nestjs/core router, read 2026-12-18)", "Fastify and Express adapters (raw Node.js response)", "RxJS 7.8.2"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [nestjs, sse, server-sent-events, eventsource, async-handler, headers, exception-filter, abortsignal, backpressure, last-event-id]
---

# NestJS `@Sse()` handlers: when the response becomes an event stream

## Summary
**TL;DR:** An `@Sse()` handler may return an Observable or a Promise of one. Nest does not write anything while that Promise is pending. If the Promise rejects, the error goes through the exception filters like any HTTP error, so the client gets a normal status code and JSON body. When the Promise resolves, Nest's `RouterResponseController.sse()` pipes an `SseStream` into the response, subscribes to the Observable, and commits the `200 text/event-stream` headers when the first event is written (or on the next macrotask if none is). From then on the status cannot change: an Observable error after the headers becomes an `event: error` message.
**Use this when:** an SSE endpoint must refuse some requests with a real status (401, 403, 429, 503) before streaming, you need to know the exact moment the status and headers go out (there is no protocol switch: see [web-apis/sse-on-the-wire.md](../../web-apis/server-sent-events/sse-on-the-wire.md)), or a client disconnect during async setup leaks resources.
**Not this doc:** browser reconnection rules → [web-apis/eventsource-reconnection.md](../../web-apis/server-sent-events/eventsource-reconnection.md); proxy idle timeouts → [web-apis/sse-proxy-timeouts.md](../../web-apis/server-sent-events/sse-proxy-timeouts.md); who subscribes to a returned Observable in general → [rxjs/observable-observer-and-subscriber.md](../../rxjs/observable-observer-and-subscriber.md).

## Problem
An SSE endpoint opens an upstream stream (a gRPC call, a queue subscription) for each client. Some requests must be refused: a bad token, too many streams, the upstream is down. `EventSource` cannot read a response body, but logs, DevTools and `fetch`-based clients can, and the status decides whether the browser reconnects. If the handler returns the Observable at once and the refusal arrives later as an Observable error, the headers are already `200 text/event-stream` and the refusal can only be an event. The handler has to decide before it returns, and the reader has to know exactly where Nest draws that line.

## Mental model
**Analogy:** a phone receptionist. While you wait on hold (the handler's Promise is pending), the receptionist can still say "sorry, we are closed" in a normal voice (HTTP status and JSON). Once they say "connecting you now" (headers committed), you are on the live line: anything that goes wrong after that is said on the line itself (an `error` event), and hanging up is the only other signal.

**Artifact:** the two phases of one request.

```
phase 1: HTTP response, nothing sent yet
  guards ─► handler() returns Promise<Observable> ─► sse() waits on it
     │                                   │
     │ throw                             │ reject(err)
     ▼                                   ▼
  exception filter ─► status + JSON   exception filter ─► status + JSON

phase 2: event stream
  Promise resolves ─► stream.pipe(response) ─► observable.subscribe(...)
     ─► first message written ─► commitHeaders(): writeHead(200, text/event-stream)
                                     + flushHeaders() + write("\n"), then the event text
     ─► each next(v) ─► "event:/id:/retry:/data:" lines
     ─► error after headers ─► "event: error" + end    ─► complete ─► end
```

## How it works
Source: NestJS 11.2.4, `@nestjs/core/router/` ✅[^1].
1. **The handler's result is not awaited for SSE.** `router-execution-context` runs guards, sets the status, attaches a per-request `AbortController` (exposed through `@SseSignal()`), calls the handler, and passes the raw result (a Promise or an Observable) to `responseController.sse(...)`, which it awaits ✅[^1].
2. **`sse()` waits on the result.** It returns a Promise and runs `Promise.resolve(result).then(...)` ✅[^1]. Nothing is written while the handler's Promise is pending.
3. **A rejected handler Promise becomes a normal HTTP error.** The `.catch` calls `reject(err)`; the router proxy around every route catches it and hands it to the exception filters, which write status and body because no header was sent ✅[^1].
4. **On resolve, Nest checks, pipes, subscribes.** It throws a `ReferenceError` if the value is not an Observable, skips everything if the client already left (next point), then calls `stream.pipe(response, { additionalHeaders, statusCode })` and subscribes ✅[^1]. `pipe` itself writes no byte. Creating the `SseStream` before that tunes the request socket for streaming: `setKeepAlive(true)`, `setNoDelay(true)` (small writes go out at once, no Nagle delay) and `setTimeout(0)` (no Node.js idle timeout) ✅[^1].
5. **Headers are committed by the first event.** "Write" here means writing to the Node.js response object, which sends the bytes to the client's TCP connection. The first `next(v)` runs, in one synchronous call chain: `concatMap` → `stream.writeMessage(v)` → `stream.write(v)` → `SseStream._transform` → `commitHeaders()` → then `push(<event text>)` ✅[^1]. `commitHeaders()` does three things in this order ✅[^1]:
   - `writeHead(statusCode, …)` with `Content-Type: text/event-stream`, `Connection: keep-alive`, `Cache-Control: private, no-cache, no-store, must-revalidate, max-age=0, no-transform`, `Pragma: no-cache`, `Expire: 0` (sic: not the standard `Expires`), `X-Accel-Buffering: no`, plus the headers already set on the response (CORS, for example);
   - `flushHeaders()`, which sends the status line and headers at once instead of waiting for body bytes;
   - `write('\n')`: one empty line as the first body byte. The browser's parser treats an empty line with no data as "nothing to dispatch" ([web-apis/sse-on-the-wire.md](../../web-apis/server-sent-events/sse-on-the-wire.md)).

   So the headers always leave before the event: HTTP itself puts the header section before the body ([web-apis/sse-on-the-wire.md](../../web-apis/server-sent-events/sse-on-the-wire.md)). On the wire that makes two system writes ✅[^4]: `flushHeaders()` sends the headers at once (279 bytes); `write('\n')` corks the response until `process.nextTick`, the event's write joins it, and the uncork sends both as **one HTTP chunk** (`37` = 55 bytes) in one `writev`. A client in another process read them as two reads; a client in the same process read one, because it could only read after the server's JavaScript finished. Why Node joins the writes: [js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md](../../js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md) §4.2. If the Observable sends nothing, a `setTimeout(…, 0)` registered right after `subscribe` commits the headers on the next timer turn of the event loop ✅[^1]; Node.js turns a delay under 1 into 1 ms ✅[^5], and the lab saw the headers about 2 ms after subscribe ✅[^4].
6. **Each value becomes one event.** A non-object value is wrapped as `{ data: value }`. The message is written as `event: <type>`, `id: <id>`, `retry: <ms>`, `: <comment>` and one `data: ` line per line of data (objects are `JSON.stringify`-ed), then a blank line ✅[^1]. A message without `id` gets `1`, `2`, `3`… from a per-response counter, so the browser will send `Last-Event-ID` when it reconnects ✅[^1][^2].
7. **One event at a time.** Values go through `concatMap`: Nest writes a message and waits for the write callback, or for `drain` when the socket buffer is full, before the next one ✅[^1]. The source Observable is not paused; values wait in that queue.
8. **Errors after the headers become an event.** `catchError` rethrows while headers are not committed (back to point 3); after that it writes `{ type: 'error', data: err.message }` and completes the stream ✅[^1].
9. **Disconnect before subscribe.** `sse()` listens to `close` on the request socket. If the client leaves while the handler's Promise is pending, Nest aborts the `@SseSignal()` signal and, when the Promise resolves, ends the response **without subscribing** ✅[^1]. The Observable's teardown never runs, so resources opened during setup must be released from the signal.
10. **Disconnect after subscribe.** Nest unsubscribes (running the Observable's teardown), ends the stream and the response, and aborts the signal ✅[^1].

## Worked example
A gateway endpoint `GET /watches/events?token=…` opens a gRPC server stream to a backend and waits for its first frame (`connected`) before returning. A backend allows 3 open streams per token. Run with NestJS 11.2.4 on Fastify, in an HTTP test that starts a real server on a random port and reads it with `fetch` ✅[^3]:

| Time | Request 4 (refused) | Request 1 (accepted) |
|---|---|---|
| 0 ms | Guards pass; handler starts, returns a pending Promise | Same |
| ~5 ms | gRPC call errors (`UNKNOWN`, metadata `ERROR_CODE=ERR-429`); the handler's observer rejects the Promise | First frame `connected`; the handler resolves with an Observable |
| ~5 ms | `sse()` `.catch` → `reject(err)` → router proxy → exception filter | `sse()` pipes, subscribes; the Observable sends its `connected` event |
| ~5 ms | Filter maps the error code to **429**, writes `application/json` `{"status":429,"code":"ERR-429","message":"…"}` | First write commits `200 text/event-stream`, then `event: connected` / `id: 1` / `retry: 1000` / `data: {…}` |
| later | Response finished; `EventSource` would stop (`readyState` CLOSED) | `ping`, `payment`, `closing` events, each with the next `id` |

The moment the response is fixed as `200 text/event-stream` is inside Nest's `sse()` (point 5), not in the gRPC client: the gRPC client only decides whether the handler's Promise resolves or rejects. Nothing switches protocol: both answers are ordinary HTTP responses.

**The same three outcomes, read byte by byte** from a raw socket (HTTP/1.1, local, no proxy; this client ran in the server's process, so each server-side batch of writes shows as one read) ✅[^4]:

| Route | First read (abridged) | Later reads |
|---|---|---|
| Accepted, sends `connected` during subscribe | `HTTP/1.1 200 OK` · `Content-Type: text/event-stream` · … · `Transfer-Encoding: chunked` · blank line · `37` (chunk size, hex 55) · `\n` `event: connected` `id: 1` `retry: 1000` `data: {"ok":true}` blank line | at 200 ms chunk `2d`: `event: payment` `id: 2` `data: {…}`; at 400 ms `0` blank line (end of body) |
| Accepted, sends nothing for 300 ms | at ~3 ms: same headers, then chunk `1` = `\n` | at 300 ms chunk `1a`: `event: ping` `id: 1` `data: ` |
| Refused (handler throws 429) | `HTTP/1.1 429 Too Many Requests` · `content-type: application/json; charset=utf-8` · `content-length: 65` · blank line · `{"status":429,"code":"ERR-429",…}` | none |

## Edge cases
| Case | What happens | Notes |
|---|---|---|
| Handler resolves with a non-Observable | `ReferenceError: You must return an Observable stream to use Server-Sent Events (SSE).` → error response ✅[^1] | |
| Handler Promise rejects | Exception filters → normal status and body ✅[^1][^3] | The refusal path above |
| Observable errors before the first event (same tick) | Rethrown → error response ✅[^1] | Headers not committed yet |
| Observable errors after the first event | `event: error` with the message, then the stream ends ✅[^1] | `EventSource` dispatches it as an `error` event, the same type it uses for connection errors ([web-apis/eventsource-reconnection.md](../../web-apis/server-sent-events/eventsource-reconnection.md)); end such streams with a named event instead |
| Client leaves while the handler is awaiting | Signal aborted; Observable never subscribed ✅[^1][^3] | Cancel upstream work from `@SseSignal()` |
| Client leaves during the stream | Unsubscribe → teardown runs ✅[^1] | |
| No `id` on messages | Nest numbers them 1, 2, 3… ✅[^1] | The browser resends the last one as `Last-Event-ID`; ignore it or replay from it |
| Response already ended when `sse()` starts | Signal aborted, late rejection only logged ✅[^1] | |
| Observable sends nothing at first | Headers and a single `\n` go out about 1 ms after subscribe ✅[^1][^4] | The browser's `open` event fires then, before any message |

## Trade-offs
| Choice | Gain | Cost |
|---|---|---|
| Await the upstream's first frame before returning | Refusals keep their real status and JSON body | The client waits for the upstream before any byte; needs a timeout |
| Return the Observable at once | Headers go out immediately | Every refusal becomes an event; status is always 200 |
| Never let the SSE Observable error; send a named closing event and complete | The client can tell "server closed" from "network error" | The handler must catch upstream errors itself |

## Takeaways
- Decide accept or refuse before an `@Sse()` handler's Promise resolves; after that, the status is fixed at 200. [rule-candidate]
- Tie setup-time resources to `@SseSignal()`, because Nest skips the subscription (and its teardown) when the client left during setup. [rule-candidate]
- Do not let the SSE Observable error; send a named event and complete. [rule-candidate]

## Verification status
- Verified: 29 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19
- Source read 2026-12-18 and 2026-12-19 in NestJS 11.2.4; behaviour run in an HTTP test of a NestJS 11.2.4 + Fastify service on 2026-12-18 and on a raw socket on 2026-12-19.

## References
- NestJS 11.2.4 `@nestjs/core/router/router-execution-context.js` (SSE branch, `createHandleResponseFn`), `router-response-controller.js` (`sse()`), `sse-stream.js` (`commitHeaders`, `_transform`, `writeMessage`), `router-proxy.js` (`createProxy`), read in the installed package 2026-12-18. Same files on GitHub (default branch): [nestjs/nest `packages/core/router/router-response-controller.ts`](https://github.com/nestjs/nest/blob/master/packages/core/router/router-response-controller.ts). Backs: How it works §1–§10 (the router proxy's `catch` hands a rejected route to the exception handler), Edge cases. [^1]
- HTTP test of a NestJS 11.2.4 + Fastify gateway, 2026-12-18: real server on a random port, `fetch`; refusals answered 403, 429 and 503 as `application/json`, an accepted stream as `text/event-stream` with `connected`, `payment` and `closing` events, and a client that left after the upstream's `connected` but before Nest subscribed released the upstream. Backs: Worked example, Edge cases. [^3]
- [HTML Standard: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Backs: the `id` field sets the last event ID that a reconnect sends as `Last-Event-ID` (as summarized in [web-apis/eventsource-reconnection.md](../../web-apis/server-sent-events/eventsource-reconnection.md)). [^2]
- Raw-socket lab [`research/nestjs/sse-wire-lab/`](../../../research/nestjs/sse-wire-lab/README.md), 2026-12-19: Node.js 24.22.1, NestJS 11.2.4, Fastify 5.12.5; prints every byte of three `@Sse()` responses with its arrival time (`lab.cjs`), and traces every response and socket write with the client in a separate process (`trace.cjs`). Backs: How it works §5, the byte table in Worked example, Edge cases. [^4]
- [Node.js: Timers, `setTimeout(callback[, delay[, ...args]])`](https://nodejs.org/api/timers.html#settimeoutcallback-delay-args) — Node.js docs, current. Rank 1. Backs: "When delay is larger than 2147483647 or less than 1 or NaN, the delay will be set to 1." [^5]

## Related
- [rxjs/subject-and-replaysubject.md](../../rxjs/subject-and-replaysubject.md) — keeping upstream frames that arrive before Nest subscribes.
- [rxjs/observable-subject-and-teardown.md](../../rxjs/observable-subject-and-teardown.md) — teardown of a long-lived stream.
- [nestjs/microservices/grpc-stream-errors-and-metadata.md](../microservices/grpc-stream-errors-and-metadata.md) — how the upstream gRPC error is built and read.
- [request-lifecycle.md](request-lifecycle.md) — where exception filters sit in the request pipeline.
- [js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md](../../js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md) — `setTimeout(0)`, `process.nextTick` and the HTTP cork behind the write order above.
- [web-apis/sse-on-the-wire.md](../../web-apis/server-sent-events/sse-on-the-wire.md) — why SSE is an ordinary HTTP response (no protocol switch) and how its bytes are framed in HTTP/1.1 and HTTP/2.
