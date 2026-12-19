# Plan: SSE protocol and transport (run A of 2)

- Requested: 2026-12-16
- Doc: `RUN/doc.md`, `schema: deep-dive/v1`, `topic: web-apis/server-sent-events`
- MODE: `full-verified`; CAP: 4 sources per profile

## Question

How does Server-Sent Events (SSE) work on the wire and in the browser, and what does the path between server and client (HTTP version, proxies, load balancers, CDNs, compression) do to a stream? Concretely: the `text/event-stream` format, the `EventSource` API as the WHATWG HTML Standard defines it, browser and runtime support as of 2026-12-16, the per-host connection limit on HTTP/1.1 against stream multiplexing on HTTP/2 and HTTP/3, buffering and idle timeouts on the path, heartbeat comments, compression and flushing, and the pitfalls each causes.

## Sub-questions per profile

- **taxonomy:** the names the standard and MDN use for each part, so later workers search the right words: event stream, `text/event-stream`, fields (`data`, `event`, `id`, `retry`), comment line, dispatch, last event ID buffer, reconnection time, `readyState` values (`CONNECTING`/`OPEN`/`CLOSED`), "fail the connection" against "reestablish the connection", `withCredentials`, `Last-Event-ID`; and the names for the transport parts: SETTINGS_MAX_CONCURRENT_STREAMS, proxy buffering, `X-Accel-Buffering`, idle timeout, heartbeat or keep-alive comment. Must find: the defining source for each term, and where MDN's wording differs from the standard's.
- **ground-truth:** the normative rules with their exact modal verbs and numbers: the parsing algorithm (line endings CRLF/LF/CR, UTF-8 decode and BOM, field name/value split, `id` with NULL ignored, `retry` digits only, dispatch on a blank line, an unterminated last event discarded at end of stream); the `EventSource` constructor (CORS request, credentials mode from `withCredentials`, `Accept: text/event-stream`, cache mode `no-store`, no way to set request headers); which responses announce the connection, which reestablish it and which fail it for good (status other than 200, content type other than `text/event-stream`, network error); the reconnection time and `Last-Event-ID`; HTTP/1.1 connection management (RFC 9112), SETTINGS_MAX_CONCURRENT_STREAMS and its initial value (RFC 9113), and the equivalent in HTTP/3 (RFC 9114). Must find: each rule's text in a Rank 1 source.
- **practitioner:** how the path behaves in practice, from official vendor docs: nginx `proxy_buffering`, `X-Accel-Buffering`, `proxy_read_timeout` and their defaults; one cloud load balancer's idle timeout and its default (for example AWS Application Load Balancer or Google Cloud load balancing); one CDN's behaviour on long-lived or streamed responses (for example Cloudflare); browser support for `EventSource` from MDN's compatibility data, and runtime support where official pages state it (Node.js, Bun; Deno is already covered, see below). Must find: exact defaults, header names and versions.
- **pitfall:** what goes wrong and the false beliefs behind it, each with its harm: a buffered response that arrives all at once (proxy buffering, compression middleware, no flush); a silent disconnect with no heartbeat; the six-connection limit shared across tabs on HTTP/1.1 ("SSE is limited to 6 connections" as a misconception once HTTP/2 is in use); a last event without its blank line; a wrong content type or a 204 that stops reconnection for good (and a 5xx that does too, if the standard says so); `EventSource` cannot send custom headers. Must find: the source that states each harm, and what to do instead.

## Out of scope

- Run B covers: server-side resume buffers, fan-out, framework APIs, authentication, streaming over `fetch`, choosing a push transport (SSE against WebSocket and others).
- Not covered at all: WebSocket and WebTransport in depth; message brokers.
- Already in `knowledge/`, linked from `## Related` instead of repeated:
  - `knowledge/web-apis/http2-http3-head-of-line-blocking-deep-dive.md`: HTTP/2 and HTTP/3 multiplexing and head-of-line blocking (this doc states only the stream limit as it bears on SSE).
  - `knowledge/javascript/browser/network-requests-in-depth.md`: `EventSource` basics in Chrome 152 (lab run).
  - `knowledge/deno/web/websockets-sse-and-routing.md`: SSE server and client in Deno 2.9.8, the Deno runtime support.
  - `knowledge/go/standard-library/http-roundtripper-and-reverse-proxy.md`: Go `ReverseProxy` flushing `text/event-stream` at once.
  - Also linked: `knowledge/bun/http-and-networking/bun-serve.md` (Bun's `idleTimeout` and `server.timeout(req, 0)` for SSE) and `knowledge/go/best-practices/services-and-operations.md` (a middleware that hides `Flush` from an SSE handler).

## Seeds per profile (each to be confirmed by its worker)

- taxonomy: https://html.spec.whatwg.org/multipage/server-sent-events.html, https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events
- ground-truth: https://html.spec.whatwg.org/multipage/server-sent-events.html, https://www.rfc-editor.org/rfc/rfc9112, https://www.rfc-editor.org/rfc/rfc9113, https://www.rfc-editor.org/rfc/rfc9114
- practitioner: https://nginx.org/en/docs/http/ngx_http_proxy_module.html, https://developer.mozilla.org/en-US/docs/Web/API/EventSource
- pitfall: none seeded (search); https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events may be reused.
- Not seeded: https://fetch.spec.whatwg.org/. The HTML Standard's `EventSource` constructor already states the request's mode and credentials; the Fetch Standard is fetched only if a ledger fact needs it, as a fifth ground-truth source would exceed CAP 4.

## Token estimate

- 4 workers × about 135k = about 540k.
- Judge: up to 80 claims × about 2,600 = about 210k per round; 1 to 3 rounds = 210k to 630k.
- Orchestrator (reading passages, writing, patching): about 250k.
- Total: about 1.0M (one judge round) to 1.4M (two patch rounds).

## Risk

- CAP 4 is tight for the practitioner profile (nginx, a load balancer, a CDN, browser and runtime support). If the Node.js and Bun runtime support matters, raise its CAP to 5 (about +35k tokens); otherwise the doc states browser support and links the Deno and Bun docs.
