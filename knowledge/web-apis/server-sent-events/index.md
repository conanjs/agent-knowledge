---
schema: topic-index/v1
kind: subtopic
topic: web-apis/server-sent-events
last-updated: 2026-12-19
---

# Server-Sent Events

Server-Sent Events (SSE): a server pushes text events to a client over one long-lived HTTP response, in the `text/event-stream` format, read in browsers by `EventSource`. Covers the standard, the transport through proxies and HTTP versions, the server side (resume, fan-out, shutdown, authentication, framework APIs), streaming over `fetch` as the alternative, and choosing a push transport. Not covered: WebSocket and WebTransport in depth, and message brokers beyond their role behind a stream.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [how-server-sent-events-work.md](how-server-sent-events-work.md) | concept | One response that does not end: connect, events, reconnect with `Last-Event-ID`, what stops a client for good, and the path's connection limits and idle timeouts; Chrome 156 reconnect delay measured | verified |
| [event-stream-format-and-eventsource.md](event-stream-format-and-eventsource.md) | reference | Fields, parser rules, `EventSource` request and `readyState`, what each response does, limits and timeouts on the path, client support | verified |
| [serve-a-resumable-sse-stream.md](serve-a-resumable-sse-stream.md) | how-to | Headers and a first line at once, ids from a bounded history, replay or resync, keep-alive comments, unbuffered hops, slow-client bound, auth without URL tokens, randomized drain; an example server run in the lab | verified |
| [sse-server-frameworks.md](sse-server-frameworks.md) | reference | SSE APIs of NestJS 12, FastAPI / Starlette / sse-starlette, Go `net/http` and ASP.NET Core: headers, ids, pings, disconnect, slow clients, shutdown | verified |
| [choosing-a-push-transport.md](choosing-a-push-transport.md) | concept | SSE, SSE read by `fetch` (LLM token streams), WebSocket, long polling and WebTransport, and when each wins | verified |
| [best-practices.md](best-practices.md) | reference | Twenty practices (`SSE-1` to `SSE-20`) for events, the path, the server, frameworks and choosing, each with its evidence | verified |
| [lab-setup.md](lab-setup.md) | how-to | The lab behind the behaviour claims: Node.js server, nginx in Docker, a chunk-timing client and `EventSource` in Chrome 156 | verified |
| [eventsource-reconnection.md](eventsource-reconnection.md) | concept | When EventSource retries by itself (network errors, no limit, retry: field) and when it stops for good (non-200 or wrong type), first connection included | verified |
| [sse-on-the-wire.md](sse-on-the-wire.md) | concept | SSE is one ordinary HTTP response (200, `text/event-stream`) whose body does not end; no protocol switch, unlike WebSocket's `101`; headers always before the body; HTTP/1.1 chunks versus HTTP/2 `HEADERS`/`DATA` frames, with bytes measured on a raw socket | verified |
| [sse-proxy-timeouts.md](sse-proxy-timeouts.md) | concept | How Cloudflare's 125 s read timeout and a Google Cloud load balancer's backend timeout cut SSE streams; heartbeat vs self-close | draft |
| [sse-protocol-and-transport-deep-dive.md](sse-protocol-and-transport-deep-dive.md) | deep-dive | The `text/event-stream` format and parser, `EventSource` reconnection, HTTP/1.1, HTTP/2 and HTTP/3 limits, idle timeouts and buffering in nginx, AWS ALB and Cloudflare, client support, misconceptions | verified |
| [sse-servers-and-choosing-deep-dive.md](sse-servers-and-choosing-deep-dive.md) | deep-dive | Resume, fan-out, backpressure, disconnect and drain; four framework APIs; LLM token streams; Kubernetes termination; bearer tokens; choosing a push transport | verified |

## References
- [HTML Standard: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Backs: topic scope.

## Related
- `web-apis/http2-http3-head-of-line-blocking-deep-dive.md` — the multiplexing that lifts the per-host connection limit.
- `javascript/browser/network-requests-in-depth.md` — `EventSource` basics in the browser.
