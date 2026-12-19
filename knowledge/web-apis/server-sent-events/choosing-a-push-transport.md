---
schema: knowledge-doc/v1
type: concept
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Standard (server-sent events), Fetch Standard, Streams Standard, WebSockets Standard (living, read 2026-12-16)", "RFC 6202, RFC 6455, RFC 9113", "W3C WebTransport (2026 draft)", "Anthropic and OpenAI streaming docs (read 2026-12-16)", "Chrome 156.0.8078.129 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, sse, websocket, long-polling, fetch-streaming, webtransport, push, real-time, llm-streaming, comparison]
derived-from: [web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md, web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md]
ranked-sources: true
---

# Choosing a push transport: SSE, WebSocket, long polling, fetch streaming or WebTransport

## Summary
**TL;DR:** Pick by direction, by what the request must carry, and by what the path allows. Server-to-client events that must survive reconnects: Server-Sent Events (SSE) with `EventSource`, which reconnects by itself and sends the last event id it saw, so a server that keeps a history can replay ✅[^html-sse]. A stream that answers a POST body or needs custom headers (LLM token streams): the same SSE format read by a `fetch` client ✅[^fetch][^anthropic]. Frequent messages in both directions: WebSocket ✅[^rfc6455]. Several independent or unreliable streams: WebTransport, whose API is still a preliminary proposal ✅[^webtransport]. Rare events, or a path that buffers or compresses streamed responses: long polling, whose responses are each complete ✅[^rfc6202].
**Use this when:** you design a feature that pushes data from server to browser (notifications, progress, dashboards, chat, model output) and must choose how.
**Not this doc:** how SSE works → `how-server-sent-events-work.md`; WebSocket in the browser → `javascript/browser/network-requests-in-depth.md`; gRPC server streaming between services → `grpc/`.

## Problem
HTTP is request and response: the client asks, the server answers once. Pushing data the other way needs one of five techniques, and each fails differently: an SSE client cannot send headers, a WebSocket needs its own framing and backpressure, long polling adds a round trip per message, a `fetch` stream has no built-in reconnect, and WebTransport is not stable yet. Picking by habit ("real-time means WebSocket") buys two-way complexity for one-way data, or loses events on reconnect.

## Mental model
**Analogy:** five ways to get news from a newsroom. Long polling: you phone and wait on the line until there is news, then hang up and call again. SSE: a ticker line from the newsroom to your desk that redials itself and asks for "everything after item 41". `fetch` streaming: you send a written question and the answer is read to you as it is written, but if the line drops you must call back yourself. WebSocket: an open intercom, both sides talk at any time. WebTransport: several intercoms in one cable, some allowed to drop words.

**Artifact:** the same update as each technique carries it:

```text
long polling   GET /updates?after=41          → held until news → 200 {"id":42,"price":10}   (then a new GET)
SSE            GET /stream  Last-Event-ID: 41 → 200 text/event-stream … id: 42\ndata: {"price":10}\n\n …
fetch stream   POST /stream {"prompt":"hi"}   → 200 text/event-stream … event: content_block_delta …
WebSocket      GET /ws  Upgrade: websocket    → 101, then frames both ways: {"id":42,"price":10}
WebTransport   one session, many streams; datagrams may be lost
```

## How it works
1. **Long polling.** The server holds each request open and defers its answer until an update is available, or until a status or timeout occurs ✅[^rfc6202]. Each response ends the request, so the average latency is close to one network transit but the maximum is over three: the response, the next request, the next response ✅[^rfc6202].
2. **SSE with `EventSource`.** One response that does not end, of type `text/event-stream`; the browser reconnects by itself and sends `Last-Event-ID` ✅[^html-sse]. The request is a `GET` built by the browser: the options dictionary has only `withCredentials`, so no custom headers ✅[^html-sse]. Credentials still work: `withCredentials: true` sends cookies ✅[^html-sse][^fetch].
3. **SSE read by `fetch`.** The server side is the same; the client reads the response body, a `ReadableStream`, progressively without holding the whole body in memory ✅[^fetch]. Any method, headers and body are allowed; FastAPI's SSE, for one, works with any HTTP method, not just `GET` ✅[^fastapi]. This is how LLM APIs stream: Anthropic's documented request is a POST with a JSON body and `"stream": true` whose answer is a sequence of named server-sent events ✅[^anthropic], and OpenAI's Chat Completions stream data-only server-sent events ✅[^openai]. Reconnect and resume are the application's job; with Anthropic, recovery is a new continuation request built from the partial response ✅[^anthropic].
4. **WebSocket.** An opening handshake, then message framing over TCP, for two-way communication with a host that opted in ✅[^rfc6455]. Flow control is yours: the browser API's `bufferedAmount` reports bytes queued by `send()` but not yet transmitted, which the standard's example uses to send only as fast as the network can handle ✅[^websockets].
5. **WebTransport.** Usable like WebSockets but with multiple streams, unidirectional streams, out-of-order delivery, and reliable as well as unreliable transport; the spec calls its API a preliminary proposal likely to change significantly ✅[^webtransport].
6. **The connection budget.** Over HTTP/1.1, browsers cap SSE at 6 connections per browser and domain, across tabs ✅[^mdn-using]; in Chrome 156 a 7th stream waited until one closed, and a same-origin `fetch` also waited ✅[^lab]. Over HTTP/2 the streams share one connection, limited by `SETTINGS_MAX_CONCURRENT_STREAMS`, recommended no smaller than 100 ✅[^rfc9113].

## Worked example
**A chat assistant that streams model output.** The client sends a prompt as a JSON body with a bearer token; the answer is a stream of text events, server to client only. The choice, question by question:

| Question | Answer | Leads to |
|---|---|---|
| Must the request carry a body or an `Authorization` header? | Yes | Not `EventSource`: it sends a `GET` with no custom headers ✅[^html-sse] |
| Is the stream one-way? | Yes, once the prompt is sent | SSE format over `fetch` rather than WebSocket |
| What does the provider send? | Anthropic: `message_start`, then per block `content_block_start`, `content_block_delta` events and `content_block_stop`, then `message_delta` and `message_stop` ✅[^anthropic] | Parse named events from `response.body` |
| What if the stream breaks? | No `Last-Event-ID` replay; Anthropic recovers with a continuation request from the partial response ✅[^anthropic] | Keep the partial text; retry with a new request |

**The run.** The probe in the server deep dive (§4.5) plays both sides on Node.js 24.22.1, in these steps ✅[^probe-b].

1. The client sends `POST /stream` with `Authorization: Bearer t0k3n`, `Content-Type: application/json` and the body `{"prompt":"hi"}`.
2. The server checks the header, parses the body, and answers `200` with `Content-Type: text/event-stream` and two events: `id: 1`, `event: token`, `data: auth-ok`, then `id: 2`, `event: token`, `data: echo:hi`, then ends the response.
3. The client reads `res.body` through a `TextDecoderStream`, keeps the `data:` lines, and prints `text/event-stream auth-ok,echo:hi`: the header and the body reached the SSE handler, which `EventSource` could not have sent.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| "SSE cannot authenticate because `EventSource` cannot send headers" | Wrong: cookies travel with `withCredentials`, and a `fetch` client can send `Authorization` | `withCredentials` sets credentials mode `include` ✅[^html-sse][^fetch]; a WHATWG member advised writing the client with `fetch()` ✅[^html-2177] |
| A token put in the SSE URL to work around missing headers | It leaks into `Referer`, logs and browser history | RFC 6750: bearer tokens SHOULD NOT be passed in page URLs ✅[^rfc6750]; OWASP lists where query strings leak ✅[^owasp] |
| Many tabs each open an `EventSource` on HTTP/1.1 | The 7th tab, and other requests, stall | The per-browser cap ✅[^mdn-using]; seen in Chrome 156 ✅[^lab] |
| A `fetch` stream ends without an error | Not proof the answer is complete | OpenAI warns its stream iterator can return without an exception while the response is unfinished ✅[^openai] |
| A proxy that compresses without flushing | SSE and `fetch` streams arrive at the end; long polling is unaffected | Each long-poll response is complete; nginx with `gzip on` held all SSE events in the lab, while its default buffering alone did not ✅[^lab] |
| A long-poll hold longer than a hop's idle timeout | The proxy answers with an error before the server does | Long polling also holds the request open until news or a timeout ✅[^rfc6202]; a 5 s nginx read timeout returned 504 on a silent request in the lab ✅[^lab] |
| WebTransport in production | API may still change | "Preliminary proposal" ✅[^webtransport] |

## Trade-offs
| Option | Gains | Costs | Wins when |
|---|---|---|---|
| Long polling | Each response is complete, so buffering and compression cannot hold it back | Up to three transits of latency per message; a request per message ✅[^rfc6202]; the hold must stay shorter than every idle timeout | Rare events, or hops that buffer streams |
| SSE + `EventSource` | Reconnect and the `Last-Event-ID` cursor built in ✅[^html-sse]; replay from the server's history; plain HTTP | Server to client only; UTF-8 text only; `GET` without custom headers ✅[^html-sse] | Notifications, feeds, progress, dashboards |
| SSE read by `fetch` | Any method, headers and body ✅[^fetch] | Parsing, reconnect and resume are yours | LLM token streams, MCP's Streamable HTTP, authenticated streams |
| WebSocket | Both directions on one connection ✅[^rfc6455] | Own framing, flow control via `bufferedAmount` ✅[^websockets]; no built-in resume | Chat, collaborative editing, games |
| WebTransport | Many streams, unreliable delivery ✅[^webtransport] | Unstable API | Media and gaming experiments where loss is acceptable |

## Takeaways
- One-way server push: start with SSE; move to WebSocket only when the client must also stream messages. [rule-candidate]
- Need a POST body or `Authorization`: keep the SSE format on the server and read it with `fetch`. [rule-candidate]
- Do not put a bearer token in an SSE URL (RFC 6750: SHOULD NOT, unless neither the header nor the body can carry it); a cookie or a `fetch` client removes that exception. [rule-candidate]

## Verification status
- Verified: 43 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: `EventSource` reconnect and resume, `GET` without custom headers, `withCredentials`. [^html-sse]
- [Fetch Standard](https://fetch.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: body as a `ReadableStream`, progressive reading, credentials. [^fetch]
- [RFC 6202: Known Issues and Best Practices for the Use of Long Polling and Streaming in Bidirectional HTTP](https://www.rfc-editor.org/rfc/rfc6202) — IETF, 2011. Rank 1. Backs: long polling and its latency. [^rfc6202]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — IETF, 2011. Rank 1. Backs: WebSocket. [^rfc6455]
- [WebSockets Standard](https://websockets.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: `bufferedAmount`. [^websockets]
- [WebTransport](https://www.w3.org/TR/webtransport/) — W3C, 2026. Rank 1. Backs: capabilities and status. [^webtransport]
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: `SETTINGS_MAX_CONCURRENT_STREAMS`. [^rfc9113]
- [RFC 6750: Bearer Token Usage](https://www.rfc-editor.org/rfc/rfc6750) — IETF, 2012. Rank 1. Backs: tokens in URLs. [^rfc6750]
- [Server-Sent Events (SSE) - FastAPI](https://fastapi.tiangolo.com/tutorial/server-sent-events/) — FastAPI, living. Rank 1. Backs: SSE with any HTTP method. [^fastapi]
- [Streaming Messages](https://platform.claude.com/docs/en/build-with-claude/streaming) — Anthropic, living. Rank 1. Backs: POST with `stream: true`, the event flow, recovery. [^anthropic]
- [Streaming API responses](https://developers.openai.com/api/docs/guides/streaming-responses) — OpenAI, living. Rank 1. Backs: data-only SSE, the unfinished-iterator warning. [^openai]
- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — MDN, living. Rank 3. Backs: 6 connections per browser and domain. [^mdn-using]
- [Add Authorization header or any other headers for EventSource (whatwg/html#2177)](https://github.com/whatwg/html/issues/2177) — WHATWG issue tracker, 2016. Rank 6. Backs: the `fetch()` advice. [^html-2177]
- [Information exposure through query strings in URL](https://owasp.org/www-community/vulnerabilities/Information_exposure_through_query_strings_in_url) — OWASP community wiki, living. Rank 6. Backs: where query strings leak. [^owasp]
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16, Chrome 156.0.8078.129 and nginx 1.29.8: runs E2 (connection limit), E3 and E3b (nginx buffering and gzip), E6 (read timeout). [^lab]
- The `probe-02` block of `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` §4.5 — verify, Node.js 24.22.1 (`node:24.22.1-alpine`), prints `text/event-stream auth-ok,echo:hi`. [^probe-b]
- `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` and `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` — the deep dives this doc was synthesized from.

## Related
- `javascript/browser/network-requests-in-depth.md` — polling, SSE and WebSocket side by side in the browser.
- `ai-agents/model-context-protocol.md` — MCP's Streamable HTTP, an SSE-over-POST transport.
- `web-apis/http2-http3-head-of-line-blocking-deep-dive.md` — what multiplexing over HTTP/2 and HTTP/3 costs.
- `grpc/index.md` — server streaming between services.
