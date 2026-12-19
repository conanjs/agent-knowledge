---
schema: deep-dive/v1
topic: web-apis/server-sent-events
status: verified
applies-to: ["HTML Standard (living, server-sent events)", "Streams Standard (living, 2026-10-25)", "NestJS 11.1.6", "FastAPI ≥ 0.135.0", "sse-starlette (main branch README, 2026-12)", "Go 1.27.5 net/http", "ASP.NET Core 10", "System.Net.ServerSentEvents 11.0.0 (prerelease)", "Kubernetes 1.37", "Node.js 24.22.1 (probes)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: web-apis/server-sent-events/how-server-sent-events-work.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/serve-a-resumable-sse-stream.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/sse-server-frameworks.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/choosing-a-push-transport.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/best-practices.md, on: 2026-12-16 }
tags: [server-sent-events, sse, eventsource, last-event-id, fan-out, backpressure, graceful-shutdown, reconnect-storm, bearer-token, websocket, webtransport, long-polling, fetch-streaming, llm-streaming]
ranked-sources: true
---

# Serving Server-Sent Events in production, and choosing a push transport

## Summary

**TL;DR:** A Server-Sent Events (SSE) server keeps one HTTP response open per client and must plan for the moment it closes: browsers reconnect on their own and send the last event ID they saw in a `Last-Event-ID` header ✅[^html-sse]. So the server needs a bounded history to replay from, a per-connection queue that cannot grow without limit, and a shutdown that spreads reconnections out over time (§3). Authentication does not need the URL: `EventSource` can send cookies: `withCredentials` sets the credentials mode of its requests to "include", and credentials are HTTP cookies, TLS client certificates and HTTP authentication entries ✅[^html-sse][^fetch], and a `fetch` client can send an `Authorization` header and a POST body to the same kind of endpoint (§6.1).

**Use this when:** you build or review an SSE endpoint in NestJS, FastAPI / Starlette, Go `net/http` or ASP.NET Core; you need resume after reconnect, fan-out across replicas, slow-client protection, or a deploy that does not cause a reconnect storm; you stream LLM (large language model) tokens to a browser; or you must choose between SSE, WebSocket, long polling, `fetch` streaming and WebTransport.

**Depth:** the resume, fan-out, backpressure, disconnect and drain mechanisms; the SSE APIs of four frameworks with their defaults; how LLM APIs stream over SSE; Kubernetes pod termination as it hits long-lived connections; bearer-token rules from RFC 6750; two Node.js probes; the misconceptions and failure modes with their harm. The `text/event-stream` wire format, proxy buffering and the browser's per-host connection limit belong to the companion doc on the SSE standard and transport (Related), and appear here only as inputs to the choice of transport.

## 1. Mental model

### 1.1 The problem

HTML's server-sent events let servers push data to web pages over HTTP through the `EventSource` interface ✅[^html-sse]. Underneath, this is what RFC 6202 calls HTTP streaming: the server keeps a request open indefinitely and never closes it, even after it pushes data ✅[^rfc6202].

A request that never ends turns ordinary server concerns into hard ones:

- **The connection will break.** Clients reconnect when the connection closes; a server can tell them to stop with HTTP 204 No Content, and any response whose status is not 200 or whose `Content-Type` is not `text/event-stream` also fails the connection, after which the client does not reconnect ✅[^html-sse]. Every deploy, crash and network blip becomes a reconnection the server must answer correctly.
- **Memory is held for the life of the stream**, per client, while each client reads at its own pace.
- **Graceful shutdown waits on streams that do not end** unless the server ends them (§3.5).

### 1.2 The thesis

The work of an SSE server lies mostly *between* connections. Analogy: a radio station that also keeps a tape of the last hour. A listener whose radio cut out tells the station the last song they heard, and the station plays the tape from there before going back to live; the tape has a fixed length, so a listener gone too long must start over from a fresh snapshot. The tape is the server's bounded event history, the last song is the `Last-Event-ID` header, and the fresh snapshot is the application's own state (§3.1, §6.3).

### 1.3 Scope

In scope: the server side of SSE (resume, fan-out, per-client memory, slow clients, shutdown and redeploy, authentication), the SSE APIs of NestJS, FastAPI / Starlette / sse-starlette, Go `net/http` and ASP.NET Core, `fetch` streaming as the client for POST bodies and custom headers, and choosing a push transport. Out of scope: the `text/event-stream` parsing rules, proxy buffering and the HTTP/1.1 per-host connection limit (the companion doc), WebSocket and WebTransport beyond the choice, and message brokers beyond their role behind a stream.

## 2. Concept architecture

| Part | What it is | Relates to |
|---|---|---|
| Last event ID string | Each `EventSource` keeps one, initially empty, and the `Last-Event-ID` request header reports it to the server when the user agent re-establishes the connection ✅[^html-sse] | The cursor into the event log |
| Event log or bounded replay buffer | Not a spec term: the server-side history a resume replays from. Mercure's BoltDB transport keeps the last 10,000 updates by default, and its `local` transport keeps no replay history ✅[^mercure-hist] | Read on reconnect; fed by the fan-out channel |
| Fan-out channel | A publish/subscribe channel that delivers each event to every replica holding subscribers; in Redis, messages sent to a channel are pushed to all subscribed clients, in publish order ✅[^redis] | Feeds every replica's open streams |
| Per-connection queue and its desired size | The chunks made for one client but not yet sent. In the Streams Standard a readable stream's internal queue holds chunks enqueued but not yet read, and a queuing strategy compares their total size with the high water mark; high water mark minus total size is the desired size to fill the queue ✅[^streams] | The backpressure signal (§3.3); the source of slow-client memory growth |
| Drain controller | Whatever closes open streams on shutdown, spread over time | Kubernetes grace period (§3.5) |

The fan-out channel and the event log are separate concerns: Redis Pub/Sub is at-most-once, so a message a subscriber fails to handle (for example during a network disconnect) is lost forever, and Redis points to Redis Streams, whose messages are persisted and support at-least-once delivery, for stronger guarantees ✅[^redis]. Pub/Sub alone can drive live fan-out but cannot be the history a resume replays from.

The other push transports, as their specs define them:

- **WebSocket**: a protocol for two-way communication between a client running untrusted code and a remote host that opted in, made of an opening handshake followed by message framing over TCP ✅[^rfc6455].
- **HTTP long polling**: the server attempts to hold each request open and defers its response until an update is available or until a particular status or timeout has occurred ✅[^rfc6202].
- **`fetch` streaming**: a request's or response's `body` returns it as a `ReadableStream`, and `textStream()` returns the body as a `ReadableStream` of string chunks ✅[^fetch].
- **WebTransport**: usable like WebSockets but with multiple streams, unidirectional streams, out-of-order delivery, and reliable as well as unreliable transport; the spec calls its API a preliminary proposal whose protocol and API are likely to change significantly ✅[^webtransport].

## 3. How it works

### 3.1 Resume after a reconnect

1. **The server tags events, the client remembers.** An `id:` field sets the last event ID buffer unless its value contains U+0000 NULL (then the field is ignored), and on dispatch the last event ID string takes the buffer's value and keeps it until the server sets a new one, because the buffer is not reset ✅[^html-sse].
2. **The connection drops; the client waits.** The user agent waits the reconnection time (which a `retry:` field of ASCII digits sets), and may wait more: after a failed attempt it might add an exponential backoff to avoid overloading the server ✅[^html-sse].
3. **The client reconnects with its cursor.** If the last event ID string is not empty, the user agent sets `Last-Event-ID` to it; otherwise it deletes the header from the request ✅[^html-sse].
4. **The server replays, then goes live.** The Mercure hub uses the header to find the place in its history and replays everything after that ID before resuming the live stream ✅[^mercure-hist].

A cursor for the *first* connection cannot travel in the header: browsers cannot set HTTP headers on the first `EventSource` request, so Mercure takes the initial cursor in a `last_event_id` query parameter and uses the header on automatic reconnects ✅[^mercure-hist]. To detect a gap, the hub sets a `Mercure-Last-Event-ID` response header to the ID of the event before the first one it actually sent, so the client can compare what it asked for with what it got ✅[^mercure-hist].

### 3.2 Fan-out across replicas

A client stays attached to one replica for the life of its connection. A shared transport (Mercure lists Redis/Valkey, PostgreSQL, Kafka and Pulsar) lets a reconnecting client resume on another replica, but clients attached to a restarting replica still reconnect, because a load balancer cannot migrate an established SSE connection ✅[^mercure-roll].

### 3.3 Backpressure: one slow client must not grow the server

In the Streams Standard, when a step in a pipe chain cannot accept chunks yet, a signal propagates backwards until the original source is told to slow down (backpressure), and an underlying source can use the desired size as that signal, slowing chunk generation to keep it at or above zero ✅[^streams]. The frameworks apply the idea to the socket: NestJS waits for the Node.js stream's `'drain'` event (§5.1), and in Go, `ResponseController.SetWriteDeadline` sets the deadline for writing the response, after which writes do not block but may still succeed if the data has been buffered ✅[^go-http].

### 3.4 Detecting that the client left

- **Go:** for incoming server requests, `Request.Context()` is canceled when the client's connection closes, when the request is canceled (with HTTP/2), or when `ServeHTTP` returns ✅[^go-http].
- **NestJS 11.1.6:** on the request's `'close'` event it unsubscribes from the handler's `Observable` and ends the stream ✅[^nest-rrc].
- **sse-starlette:** when `http.disconnect` arrives, the stream is cancelled and the close handler starts, in that order and without delay ✅[^sse-starlette].

### 3.5 Shutdown and redeploy without a reconnect storm

**What Kubernetes does (1.37 docs).** The kubelet runs a container's `preStop` hook if one is defined and `terminationGracePeriodSeconds` is not 0 (default 30 seconds), the runtime then sends TERM to the main process of each container (many runtimes send the image's `STOPSIGNAL` instead if it differs), and when the grace period expires any process still running gets SIGKILL ✅[^k8s-term]. At the same time as the kubelet starts graceful shutdown, the control plane evaluates removing the Pod from EndpointSlices, and terminating endpoints report `ready` as false so load balancers do not use them for regular traffic ✅[^k8s-term].

**What the server does in that window.** Go's `Server.Shutdown` closes all listeners, then idle connections, then waits indefinitely for connections to return to idle; if its context expires first, it returns the context's error ✅[^go-http]. sse-starlette cancels generators immediately on shutdown by default; with cooperative shutdown it sets a `shutdown_event`, the generator can send farewell events, and a generator that exits within `shutdown_grace_period` ends cleanly while one that does not is force-cancelled ✅[^sse-starlette].

**Spreading the reconnections.** On a shutdown signal the Mercure hub keeps subscriber handlers running until the client disconnects or the per-connection write deadline fires, and it randomizes those deadlines between 80% and 100% of `write_timeout` (480 to 600 seconds by default) to spread reconnections ✅[^mercure-roll]. A `drain_timeout` bounds the drain: on termination the hub moves each subscriber's close to a random time within it ✅[^mercure-roll].

### 3.6 LLM token streams: SSE to a `fetch` client

An SSE client need not be `EventSource`: the Fetch Standard's own example reads a body progressively with `res.body.getReader()` without holding the whole body in memory ✅[^fetch]. LLM APIs answer with SSE; Anthropic's documented request carries a JSON body (§4.1):

- **Anthropic Messages API:** with `"stream": true`, a stream runs `message_start`, then per content block `content_block_start`, any number of `content_block_delta` and `content_block_stop`, then one or more `message_delta`, and a final `message_stop` ✅[^anthropic].
- **OpenAI:** Chat Completions and the legacy Completions endpoints stream data-only server-sent events, while the Responses API's common text events are `response.created`, `response.output_text.delta`, `response.completed` and `error` ✅[^openai].

## 4. Worked examples

### 4.1 An LLM token stream over POST (Anthropic)

The documented request is a `curl` call to `https://api.anthropic.com/v1/messages` with a JSON body (`-d`) holding `"max_tokens": 256` and `"stream": true`, and the documented response ends with a `message_delta` carrying `stop_reason` `end_turn` and the output token count, followed by `message_stop` ✅[^anthropic]. Abridged to event names:

```text
event: message_start
event: content_block_start
event: ping
event: content_block_delta   (text_delta "Hello")
event: content_block_delta   (text_delta "!")
event: content_block_stop
event: message_delta         (stop_reason "end_turn", usage output_tokens 15)
event: message_stop
```

### 4.2 Resume in FastAPI

FastAPI's resume example reads `Last-Event-ID` as a header parameter (`last_event_id: Annotated[int | None, Header()] = None`), starts at `last_event_id + 1`, and yields `ServerSentEvent(data=item, id=str(i))` for each item from there ✅[^fastapi]. Illustration of the handler's arithmetic (not a recorded run): a client that received ids 0 and 1 and reconnects with `Last-Event-ID: 1` gets `start = 2`, so the handler skips items 0 and 1 and sends id 2 onward. The example's list is in memory; a production history must survive restarts and be shared by replicas (§3.2).

### 4.3 Drain sizing in Mercure

The rolling-update guide's example sets `write_timeout 1200s` and `drain_timeout 300s` with the rule *stop timeout ≥ `shutdown_delay` + `drain_timeout` + small margin*, and its Helm chart sets `terminationGracePeriodSeconds: 660` (the 600 s default `write_timeout` plus 60 s), `maxSurge: 1`, `maxUnavailable: 0` and `minReadySeconds: 30` ✅[^mercure-roll]. With the example's values and a `shutdown_delay` of 0, the grace period must be at least 300 s plus a margin, not 1200 s.

### 4.4 Probe: the default queue holds one chunk

Without a strategy argument, a `ReadableStream` behaves like a `CountQueuingStrategy` with a high water mark of 1 ✅[^streams], so three unread chunks should put its desired size at −2:

```js verify id=probe-01 runtime=node24 expect=stdout:before=1,after=-2
let before;
let after;
new ReadableStream({
  start(controller) {
    before = controller.desiredSize;
    controller.enqueue('a');
    controller.enqueue('b');
    controller.enqueue('c');
    after = controller.desiredSize;
  },
});
console.log(`before=${before},after=${after}`);
```

On Node.js 24.22.1 (image `node:24.22.1-alpine`, Linux kernel 6.18.58.1-microsoft-standard-WSL2) the probe printed `before=1,after=-2` ✅[^harness][^probe-01]. By the spec's arithmetic (high water mark minus total size), the first queued chunk brings the desired size to 0 and each further chunk takes it below zero ✅[^streams]; a source that watches `desiredSize` would stop producing at 0.

### 4.5 Probe: a `fetch` client sends a header and a POST body to an SSE endpoint

```js verify id=probe-02 runtime=node24 expect=stdout:auth-ok,echo:hi
const http = require('node:http');

const server = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    const ok = req.headers['authorization'] === 'Bearer t0k3n';
    const { prompt } = JSON.parse(body);
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    res.write(`id: 1\nevent: token\ndata: ${ok ? 'auth-ok' : 'auth-missing'}\n\n`);
    res.write(`id: 2\nevent: token\ndata: echo:${prompt}\n\n`);
    res.end();
  });
});

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const res = await fetch(`http://127.0.0.1:${port}/stream`, {
    method: 'POST',
    headers: { Authorization: 'Bearer t0k3n', 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: 'hi' }),
  });
  let text = '';
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) text += chunk;
  const data = text.split('\n').filter((l) => l.startsWith('data: ')).map((l) => l.slice(6));
  console.log(res.headers.get('content-type'), data.join(','));
  server.close();
  server.closeAllConnections(); // drop fetch's idle keep-alive socket so the process exits at once
});
```

On Node.js 24.22.1 (image `node:24.22.1-alpine`, Linux kernel 6.18.58.1-microsoft-standard-WSL2) the probe printed `text/event-stream auth-ok,echo:hi` ✅[^harness][^probe-02] — the `Authorization` header and the JSON body reached the SSE handler, and the client read the events from `res.body`.

## 5. Reference & invariants

### 5.1 Framework APIs and defaults

| Framework | API | Defaults and behaviour |
|---|---|---|
| NestJS 11.1.6 | `@Sse()` handler returning an `Observable` | A handler that does not return an `Observable` throws a `ReferenceError`; messages are written one at a time, each waiting for the write callback; an error in the `Observable` is sent as an event of type `error` with the error's message and the stream ends; when the `Observable` completes, the response ends ✅[^nest-rrc]. The response carries `Content-Type: text/event-stream`, `Connection: keep-alive`, `Cache-Control: private, no-cache, no-store, must-revalidate, max-age=0, no-transform` and `X-Accel-Buffering: no`; a message with no `id` gets an incrementing numeric id; when `write()` returns false the next message waits for `'drain'` ✅[^nest-stream] |
| FastAPI ≥ 0.135.0 | `yield` plus `response_class=EventSourceResponse` from `fastapi.sse` | Added in 0.135.0; yield `ServerSentEvent` to set `event`, `id`, `retry` or `comment`; `data` is always JSON-encoded, `raw_data` is sent without encoding, and the two are mutually exclusive; a keep-alive ping comment every 15 seconds without messages, `Cache-Control: no-cache` and `X-Accel-Buffering: no` ✅[^fastapi] |
| Starlette | `StreamingResponse` | Streams the body from an async generator or a normal generator or iterator, and the docs list `EventSourceResponse` only as a third-party response class ✅[^starlette] |
| sse-starlette | `EventSourceResponse` | `ping` 15 seconds (0 disables keep-alive pings), `send_timeout` `None` (no limit), `shutdown_grace_period` 0, `cleanup_timeout` 30.0 s, `close_handler_timeout` 5.0 s ✅[^sse-starlette] |
| Go 1.27.5 `net/http` | `http.Flusher`, `http.ResponseController` (Go 1.20) | The default HTTP/1.x and HTTP/2 writers support `Flusher`, wrappers may not, and handlers should test for it at runtime; a `ResponseController` may not be used after `ServeHTTP` returns; `Server.WriteTimeout` bounds writes of the response, resets when a new request's header is read, and does not let handlers decide per request ✅[^go-http] |
| ASP.NET Core 10 | `TypedResults.ServerSentEvents` | Takes an `IAsyncEnumerable<SseItem<T>>`, where an `SseItem<T>` may carry an event type, an ID and a data payload of type `T` ✅[^aspnet]. The docs' example maps `GET sse-item` to an `IAsyncEnumerable<SseItem<int>>` that loops until its `CancellationToken` is cancelled, yields a heart rate with `eventType: "heartRate"` every 2 seconds, and sets `ReconnectionInterval = TimeSpan.FromMinutes(1)` on each item ✅[^aspnet] |
| .NET `System.Net.ServerSentEvents` 11.0.0 | `SseFormatter`, `SseParser`, `SseItem<T>` | The namespace provides classes for formatting, parsing and representing server-sent events, under a prerelease notice, and `SseFormatter.WriteAsync` writes an `IAsyncEnumerable` of `SseItem` to a `Stream` with a `CancellationToken` ✅[^dotnet-sse][^sseformatter] |

### 5.2 Rules a server must follow

| Rule | Modal verb and source |
|---|---|
| After `Shutdown` is called, a Go program must wait for `Shutdown` to return instead of exiting; `Shutdown` does not close or wait for hijacked connections such as WebSockets, and the caller should notify them separately, for example from a function registered with `RegisterOnShutdown` | "Make sure", "should" ✅[^go-http] |
| `shutdown_grace_period` in sse-starlette should be less than the ASGI server's graceful shutdown timeout (for example uvicorn's `--timeout-graceful-shutdown`), otherwise the process is killed before the grace period expires | should ✅[^sse-starlette] |
| If a `preStop` hook needs longer than the default grace period, `terminationGracePeriodSeconds` must be modified to suit | must ✅[^k8s-term] |
| Bearer tokens SHOULD NOT be passed in page URLs such as query strings and SHOULD be passed in HTTP message headers or message bodies for which confidentiality measures are taken; the URI query parameter method SHOULD NOT be used unless the token cannot travel in the `Authorization` header or the request body, and a client that uses it SHOULD send `Cache-Control: no-store` while the server's 2XX response SHOULD carry `Cache-Control: private` | SHOULD NOT / SHOULD (RFC 6750 §5.3, §2.3) ✅[^rfc6750] |
| Bearer tokens MUST NOT be stored in cookies that can be sent in the clear, implementations that keep them in cookies MUST guard against cross-site request forgery, and token servers SHOULD issue tokens that live one hour or less | MUST NOT / MUST / SHOULD (RFC 6750 §5.3) ✅[^rfc6750] |

### 5.3 Choosing a push transport

| Need | Transport | Why |
|---|---|---|
| Server-to-client events with built-in reconnect and resume in the browser | SSE with `EventSource` | Reconnect and `Last-Event-ID` are built in (§3.1) |
| A POST body or custom headers with a server-to-client stream (LLM tokens, MCP) | SSE read by a `fetch` client | The body is a `ReadableStream` (§2); FastAPI's SSE, for one, works with any HTTP method (§6.1) |
| Frequent messages in both directions on one connection | WebSocket | Two-way by design (§2); the browser API's `bufferedAmount` reports the bytes queued by `send()` but not yet transmitted, which the standard's example uses to send only as fast as the network can handle ✅[^websockets] |
| Several independent streams, or unreliable delivery | WebTransport | Multiple and unreliable streams (§2), but its API is still a preliminary proposal |
| Rare events, or infrastructure that cannot hold a response open | Long polling | Each response ends the request; the average latency is close to one network transit but the maximal latency is over three (response, next request, response) ✅[^rfc6202] |

Two more inputs to the choice, treated in the companion doc: proxies that buffer a streamed response, and the browser's per-server connection limit when several pages each open an `EventSource`.

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Misconception: "SSE cannot authenticate, because `EventSource` cannot send headers"

**The false belief.** It is true that `EventSource` offers no way to add an `Authorization` header or any other header, as the 2016 WHATWG issue reports (Rank 6) ✅[^html-2177]. The conclusion that SSE therefore cannot authenticate is wrong.

**What holds instead.** Passing `withCredentials: true` sets the credentials mode of the connection requests to "include", and in the Fetch Standard credentials are HTTP cookies, TLS client certificates and HTTP authentication entries ✅[^html-sse][^fetch]. And the client need not be `EventSource`: a WHATWG member answered on the issue that the server side can stay SSE while the client side is written with `fetch()` to send more headers ✅[^html-2177]. FastAPI states that its SSE works with any HTTP method, not just GET ✅[^fastapi], and probe-02 (§4.5) sent an `Authorization` header and a JSON body from `fetch` to an SSE handler.

**The harm of acting on it.** The workaround the belief invites moves the token into the URL: a commenter on the same issue works around the missing header by putting the authorization token in the query string ✅[^html-2177]. A query-string value is exposed, over HTTP or HTTPS, in the `Referer` header, web logs, shared systems, browser history and browser cache (OWASP, Rank 6) ✅[^owasp], and RFC 6750 warns that attackers might steal bearer tokens passed in page URLs from history data, logs or other unsecured places (§5.2).

**Do instead.** Use a cookie with `withCredentials` (never one sent in the clear, and with CSRF precautions; §5.2), or a `fetch`-based client that sends `Authorization`. The HTML Standard's suggestion to pass a unique identifier in the URL is about relating connections to documents, and it does not call that identifier a credential, so it does not contradict RFC 6750.

### 6.2 Misconception: "a short-lived token makes the URL safe"

RFC 6750 says short-lived tokens reduce the impact of a leak (§5.2), not that they remove it. In OWASP's real-world example a one-time code sent in a query string leaked into browser history, server logs and third-party monitoring tools, and OWASP states that even a short-lived OTP leaves an exposure window that creates a security risk ✅[^owasp]. Keep the token out of the URL whatever its lifetime.

### 6.3 Misconception: "SSE gives at-least-once delivery out of the box"

**The false belief.** A commenter on the WHATWG issue describes SSE as having at-least-once consumption semantics out of the box (Rank 6) ✅[^html-2177].

**What holds instead.** The protocol carries only a cursor (§3.1): a client sends `Last-Event-ID` only when its last event ID string is non-empty, and the string is not reset between events, so a server that never sends `id:` gets no cursor back, and one that tags only some events gets an older id back. Replay is the server's job, from its own history; Mercure states that if the history no longer covers the gap, the application must resynchronize ✅[^mercure-roll].

**The harm.** Events published while the client was away are gone unless the server kept them; with Redis Pub/Sub as the only channel, a message missed during a disconnect is lost forever (§2).

**Do instead.** Put an `id:` on every event, keep a bounded history in a store that survives restarts, keep authoritative state in the application database, and when replay cannot cover a gap fetch a fresh snapshot and resume from its cursor, setting retention for the expected disconnect duration and publish rate ✅[^mercure-hist].

### 6.4 Misconception: "a semaphore in the endpoint limits concurrent streams"

**What is wrong.** An endpoint only builds the response and the stream runs after it returns, so a semaphore held in the endpoint is released before the first event is sent and limits nothing; hold the permit in the response's `__call__` instead and reject over-limit clients with 503 rather than queueing them, because a permit frees up only when another stream ends, which for an endless stream may be never ✅[^sse-starlette]. **Harm:** the server runs with no stream limit while its code appears to have one.

### 6.5 Misconception: "returning `IAsyncEnumerable<SseItem<T>>` from a minimal API sends SSE"

A handler that returns `IAsyncEnumerable<SseItem<T>>` directly compiles and runs, but the result is serialized as JSON rather than sent as Server-Sent Events, so Microsoft says to always return the stream through `TypedResults.ServerSentEvents` ✅[^aspnet]. **Harm:** a client waiting for `text/event-stream` gets JSON instead.

### 6.6 Reconnect storms after a deploy

**What goes wrong.** Evil Martians (Rank 4) describe a server restart in which all clients reconnect at once: the server cannot process the connect and subscribe commands in time, clients that decide it is unresponsive start over in a secondary avalanche, and in the worst case the server crashes or fails its health checks and the cycle repeats ✅[^avalanche].

**Client side.** Add a backoff (for example exponential) to reconnection attempts and make it non-deterministic with random jitter, which spreads reconnecting clients much better ✅[^avalanche]. The HTML Standard makes the extra backoff optional for user agents and does not mention jitter (§3.1), so a plain `EventSource` gives no guarantee of it; the spread must come from the server or from a client that implements it.

**Server side.** Restart servers one at a time (a Kubernetes `RollingUpdate` with `maxSurge: 1` and `maxUnavailable: 0`) and use a least-connections load-balancing strategy, because round-robin is far from the best choice for persistent connections during rollouts ✅[^avalanche]. Even then, the instance being stopped sends 1/N of all clients back at once, a micro-avalanche that can hurt small clusters, and disconnecting clients gradually over a set period during restarts (slow drain) has proven, for the authors, one of the most efficient preventions for the refactoring it needs ✅[^avalanche]. Mercure's randomized deadlines and `drain_timeout` (§3.5) implement that idea.

### 6.7 Slow clients and unbounded queues

**What goes wrong.** A DEV Community post on streaming LLM tokens to 10,000 SSE users (Rank 6) reports that one slow client bloats the server's buffers and, without backpressure, risks an out-of-memory (OOM) kill, that the naive design (unbounded lists, no draining, fire-and-forget writes) collapses around 2,000 connections, and that a single stalled client accumulating 50,000 tokens of about 40 bytes uses about 2 MB, so a few hundred slow mobile clients can consume the whole heap ✅[^llm10k].

**What the post does instead.** A bounded channel per client (it recommends 32 to 128 slots), where a full buffer makes `trySend` fail at once instead of blocking the upstream ✅[^llm10k]. The numbers come from one Rank 6 post; the mechanism, a bounded queue watched through its desired size (§3.3, §4.4), is what the Streams Standard defines.

### 6.8 Bounded history is a trade-off

Mercure's BoltDB history keeps 10,000 updates by default and `size 0` removes the limit, so disk use must be monitored; subscription open and close events share that history, so subscriber churn can push published updates out unless subscribe requests are rate-limited at the reverse proxy ✅[^mercure-hist]. A larger history covers longer gaps at the cost of storage; a smaller one sends more clients to the snapshot path (§6.3).

### 6.9 Shutdown edge cases

- **Go's `Shutdown` and open streams.** `Shutdown` waits indefinitely for connections to return to idle unless its context expires (§3.5), while `RegisterOnShutdown` is documented for hijacked connections such as WebSockets (§5.2). An SSE handler that stops only when the client leaves keeps its connection active for the whole wait, so the handler itself has to end the stream when shutdown starts.
- **Draining without a plan.** The post of §6.7 drains in steps (leave the load balancer, send an `event: reconnect`, force-close what remains after a 30-second deadline) and reports that without draining, Kubernetes sends SIGTERM, the TCP connections reset, and users see a broken stream with no retry hint (Rank 6) ✅[^llm10k].

### 6.10 Resuming an LLM stream depends on the API

Anthropic recovers an interrupted stream by capturing the partial response and sending a new continuation request: for Claude 4.5 and earlier the partial response begins a new assistant message, and for Claude 4.6 and later it goes in a user message that instructs the model to continue from where it left off ✅[^anthropic]. For a response created with `background: true` and `stream: true`, OpenAI resumes the same response's stream from the last saved event cursor instead of creating a second response, and it warns that the iterator can return without an exception even when the response is unfinished ✅[^openai]. The two do not conflict; they describe different APIs. Either way, the end of the byte stream is not proof of success.

## References

- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: `EventSource`, last event ID string, reconnection time, `retry`, `id`, `Last-Event-ID`, reconnect and backoff steps, 204, `withCredentials` (Summary, §1.1, §2, §3.1, §6.1). [^html-sse]
- [RFC 6202: Known Issues and Best Practices for the Use of Long Polling and Streaming in Bidirectional HTTP](https://www.rfc-editor.org/rfc/rfc6202) — IETF, 2011. Rank 1. Backs: HTTP streaming and long polling definitions, long-polling latency (§1.1, §2, §5.3). [^rfc6202]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — IETF, 2011. Rank 1. Backs: WebSocket definition and purpose (§2). [^rfc6455]
- [WebSockets Standard](https://websockets.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: `bufferedAmount` (§5.3). [^websockets]
- [WebTransport](https://www.w3.org/TR/webtransport/) — W3C, 2026. Rank 1. Backs: WebTransport capabilities and status (§2). [^webtransport]
- [Streams Standard](https://streams.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: internal queue, queuing strategy, desired size, backpressure, default strategy (§2, §3.3, §4.4). [^streams]
- [Fetch Standard](https://fetch.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: body as `ReadableStream`, `textStream()`, progressive read example, credentials include cookies (Summary, §2, §3.6, §6.1). [^fetch]
- [RFC 6750: The OAuth 2.0 Authorization Framework: Bearer Token Usage](https://www.rfc-editor.org/rfc/rfc6750) — IETF, 2012. Rank 1. Backs: query-parameter method, tokens in URLs, cookies, token lifetime (§5.2). [^rfc6750]
- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: channel fan-out and ordering, at-most-once delivery, Redis Streams (§2). [^redis]
- [nest/packages/core/router/sse-stream.ts at v11.1.6](https://github.com/nestjs/nest/blob/v11.1.6/packages/core/router/sse-stream.ts) — NestJS, v11.1.6. Rank 1. Backs: SSE headers, automatic ids, drain wait (§5.1). [^nest-stream]
- [nest/packages/core/router/router-response-controller.ts at v11.1.6](https://github.com/nestjs/nest/blob/v11.1.6/packages/core/router/router-response-controller.ts) — NestJS, v11.1.6. Rank 1. Backs: `Observable` requirement, sequential writes, error event, completion, disconnect handling (§3.4, §5.1). [^nest-rrc]
- [Server-Sent Events (SSE) - FastAPI](https://fastapi.tiangolo.com/tutorial/server-sent-events/) — FastAPI, living. Rank 1. Backs: `EventSourceResponse`, `ServerSentEvent`, resume example, POST, ping and headers (§4.2, §5.1, §6.1). [^fastapi]
- [Responses - Starlette](https://starlette.dev/responses/) — Starlette, living. Rank 1. Backs: `StreamingResponse`, third-party `EventSourceResponse` (§5.1). [^starlette]
- [sysid/sse-starlette](https://github.com/sysid/sse-starlette) — sse-starlette project, living. Rank 1. Backs: options and defaults, disconnect handling, cooperative shutdown, concurrency limit (§3.4, §3.5, §5.1, §5.2, §6.4). [^sse-starlette]
- [http package - net/http](https://pkg.go.dev/net/http) — The Go Authors, go1.27.5. Rank 1. Backs: `Flusher`, `ResponseController`, `SetWriteDeadline`, `Request.Context`, `WriteTimeout`, `Shutdown`, `RegisterOnShutdown` (§3.3, §3.4, §3.5, §5.1, §5.2). [^go-http]
- [Create responses in Minimal API applications](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/responses) — Microsoft, living. Rank 1. Backs: `TypedResults.ServerSentEvents`, `SseItem<T>`, heart-rate example, JSON pitfall (§5.1, §6.5). [^aspnet]
- [System.Net.ServerSentEvents Namespace](https://learn.microsoft.com/en-us/dotnet/api/system.net.serversentevents) — Microsoft, living. Rank 1. Backs: namespace contents, prerelease notice (§5.1). [^dotnet-sse]
- [SseFormatter Class](https://learn.microsoft.com/en-us/dotnet/api/system.net.serversentevents.sseformatter) — Microsoft, living. Rank 1. Backs: `WriteAsync` overloads (§5.1). [^sseformatter]
- [Pod Termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/) — Kubernetes, 1.37. Rank 1. Backs: preStop, grace period, TERM and SIGKILL, EndpointSlice removal (§3.5, §5.2). [^k8s-term]
- [Streaming Messages](https://platform.claude.com/docs/en/build-with-claude/streaming) — Anthropic, living. Rank 1. Backs: event flow, raw example, recovery (§3.6, §4.1, §6.10). [^anthropic]
- [Streaming API responses](https://developers.openai.com/api/docs/guides/streaming-responses) — OpenAI, living. Rank 1. Backs: data-only Chat Completions events, Responses events, unfinished iterator, background resume (§3.6, §6.10). [^openai]
- [Mercure rolling updates and graceful shutdown](https://mercure.rocks/docs/production/rolling-updates) — Mercure.rocks, living. Rank 1. Backs: reconnect overload, drain, randomized deadlines, `drain_timeout`, stop-timeout rule, Helm values, shared transports, resynchronization (§3.2, §3.5, §4.3, §6.3). [^mercure-roll]
- [Mercure reconnection and history](https://mercure.rocks/docs/concepts/reconnection-and-history) — Mercure.rocks, living. Rank 1. Backs: replay from `Last-Event-ID`, initial cursor, gap detection, history size, churn, snapshot recovery (§2, §3.1, §6.3, §6.8). [^mercure-hist]
- [Connection avalanche safety tips and prepping for real-time applications](https://evilmartians.com/chronicles/connection-avalanche-safety-tips-and-prepping-for-realtime-applications) — Evil Martians, 2024. Rank 4. Backs: reconnect avalanche, backoff with jitter, slow rollouts, least connections, micro-avalanche, slow drain (§6.6). [^avalanche]
- [Add Authorization header or any other headers for EventSource (whatwg/html#2177)](https://github.com/whatwg/html/issues/2177) — WHATWG issue tracker, 2016. Rank 6. Backs: the header limitation, the `fetch()` answer, query-string workaround, at-least-once claim (§6.1, §6.3). [^html-2177]
- [Streaming LLM Tokens to 10K Concurrent Users](https://dev.to/software_mvp-factory/streaming-llm-tokens-to-10k-concurrent-users-3kj2) — DEV Community, 2026. Rank 6. Backs: slow-client memory, bounded channels, drain steps (§6.7, §6.9). [^llm10k]
- [Information exposure through query strings in URL](https://owasp.org/www-community/vulnerabilities/Information_exposure_through_query_strings_in_url) — OWASP community wiki, living. Rank 6. Backs: where query strings leak, the OTP example (§6.1, §6.2). [^owasp]
- `research/web-apis/sse-servers-and-choosing-2026-12-16/verdicts/round-<n>.harness.json` — the Stage 1.5 result of each round: every probe's exit code and stdout, run in the harness container. [^harness]
- The `probe-01` block in §4.4 (`probes/probe-01.js` once `run-code-harness.mjs` extracts it) — verify, Node.js 24.22.1 (image `node:24.22.1-alpine`) on Linux 6.18.58.1-microsoft-standard-WSL2, prints `before=1,after=-2`. [^probe-01]
- The `probe-02` block in §4.5 (`probes/probe-02.js` once `run-code-harness.mjs` extracts it) — verify, Node.js 24.22.1 (image `node:24.22.1-alpine`) on Linux 6.18.58.1-microsoft-standard-WSL2, prints `text/event-stream auth-ok,echo:hi`. [^probe-02]

## Related

- `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` — the companion doc: the standard, the `text/event-stream` format, proxy buffering and the per-host connection limit.
- `javascript/browser/network-requests-in-depth.md` — `EventSource` basics in the browser.
- `deno/web/websockets-sse-and-routing.md` — SSE and WebSocket in Deno, with a `Last-Event-ID` resume lab and `WebSocketStream`.
- `go/standard-library/net-http.md` and `go/best-practices/services-and-operations.md` — the Go HTTP server and graceful shutdown.
- `go/standard-library/http-roundtripper-and-reverse-proxy.md` — `ReverseProxy` flushing of `text/event-stream`.
- `ai-agents/model-context-protocol.md` — MCP's Streamable HTTP transport over SSE and its resumability.
- `grpc/index.md` — server streaming as an alternative transport.
- `kubernetes/workloads/pod-lifecycle-and-probes.md` and `kubernetes/workloads/deployments-and-rollouts.md` — termination and rollouts.
- `nestjs/fundamentals/lifecycle-events.md` — NestJS shutdown hooks.
- `security/jwt-storage-and-revocation-deep-dive.md` — token storage, cookies, backend-for-frontend.
- `bun/http-and-networking/websockets-and-pubsub.md` — WebSocket pub/sub and backpressure in Bun.
- `javascript/best-practices/nodejs-streams-buffers-and-io.md` — Node.js stream backpressure.
- `web-apis/http2-http3-head-of-line-blocking-deep-dive.md` — the multiplexing that lifts the per-host connection limit.
