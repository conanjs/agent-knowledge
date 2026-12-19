---
schema: topic-index/v1
kind: topic
topic: web-apis
last-updated: 2026-12-19
---

# Web APIs

Web APIs covers HTTP-facing contracts and interface-layer behavior for services, and how the HTTP version underneath (HTTP/2 over TCP, HTTP/3 over QUIC) changes what a lost packet delays. It does not cover internal domain modeling, runtime object shapes, or general logging setup.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [http2-http3-head-of-line-blocking-deep-dive.md](http2-http3-head-of-line-blocking-deep-dive.md) | deep-dive | Where head-of-line blocking happens in HTTP/2 and in HTTP/3, what QUIC removes and what it keeps (QPACK, flow control, UDP fallback), and when the difference matters | verified |
| [eventsource-reconnection.md](eventsource-reconnection.md) | concept | When EventSource retries by itself (network errors, no limit, retry: field) and when it stops for good (non-200 or wrong type), first connection included | verified |
| [sse-on-the-wire.md](sse-on-the-wire.md) | concept | SSE is one ordinary HTTP response (200, `text/event-stream`) whose body does not end; no protocol switch, unlike WebSocket's `101`; headers always before the body; HTTP/1.1 chunks versus HTTP/2 `HEADERS`/`DATA` frames, with bytes measured on a raw socket | verified |
| [sse-proxy-timeouts.md](sse-proxy-timeouts.md) | concept | How Cloudflare's 125 s read timeout and a Google Cloud load balancer's backend timeout cut SSE streams; heartbeat vs self-close | draft |
| [http-error-mapping.md](http-error-mapping.md) | concept | Central mapping from domain/application errors to HTTP status codes and RFC 9457 problem details | verified |
| [Node.js / nvm / corepack / pnpm / yarn Architecture](../nodejs/node-nvm-corepack-pnpm-yarn-architecture.md) | legacy | Windows Node.js toolchain dispatch, useful when debugging API service tooling | — |

## References
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) — IETF, 2022. Backs: topic scope.
- [RFC 9457: Problem Details for HTTP APIs](https://www.rfc-editor.org/rfc/rfc9457.html) — IETF, 2023. Backs: topic scope.

## Related
- `operations/structured-logging.md` — logs internal details that HTTP responses should not leak.
- `js-runtime/abort-signal.md` — cancellation and timeout behavior around outbound API calls.
- `nodejs/node-nvm-corepack-pnpm-yarn-architecture.md` — legacy Node.js service tooling context.
