---
schema: knowledge-doc/v1
type: concept
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Standard, Server-sent events (living, read 2026-12-16)", "RFC 9112, RFC 9113, RFC 9114", "Chrome 156.0.8078.129 (lab)", "Node.js 24.22.1 with --experimental-eventsource (probe)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, sse, eventsource, text-event-stream, last-event-id, reconnection, readystate, retry]
derived-from: [web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md, web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md]
ranked-sources: true
---

# How Server-Sent Events work

## Summary
**TL;DR:** Server-Sent Events (SSE) is one HTTP response that does not end: the server writes `text/event-stream` text into it, a blank line dispatches each event, and the browser's `EventSource` reconnects by itself when the body ends, sending the last event id it saw in a `Last-Event-ID` header ✅[^html-sse]. A status other than 200 or a `Content-Type` other than `text/event-stream` stops it for good ✅[^html-sse]. Everything a production stream needs (ids, a replay history, keep-alive comments, unbuffered hops) follows from these three rules.
**Use this when:** you need to know what `EventSource` and the server each do during connect, events, a drop and a reconnect, or why a stream stopped reconnecting.
**Not this doc:** every field and parser rule → `event-stream-format-and-eventsource.md`; the steps to build a stream → `serve-a-resumable-sse-stream.md`; choosing SSE or something else → `choosing-a-push-transport.md`.

## Problem
A server wants to push updates (a notification, a job's progress, model tokens) to a browser as they happen, over plain HTTP. Without a model of how SSE behaves, three symptoms look random: events that arrive late or all at once, a stream that goes quiet and never comes back, and events lost across a reconnect. Each has a cause in the mechanism below: a hop on the path that buffers or times out, a response that "fails" the connection instead of ending it, and events sent without an `id`.

## Mental model
**Analogy:** a news ticker printer on a phone line. Characters arrive one line at a time; each empty line makes the printer cut the strip and hand the item to the reader. When the line goes dead, the printer redials by itself and says "the last item I got was number 41". If the exchange answers anything but "connected, ticker service" (a status other than 200, or another content type), the printer hangs up for good.

**Artifact:** one reconnect, as the server sees it ✅[^lab]:

```text
GET /sse/once HTTP/1.1                      first connection
Accept: text/event-stream                   (no Last-Event-ID header)

HTTP/1.1 200 OK
Content-Type: text/event-stream

id: 1
data: event 1
                                            ← blank line: the event is dispatched
(the server ends the response; about 3 s later)

GET /sse/once HTTP/1.1                      the reconnect
Accept: text/event-stream
Last-Event-ID: 1                            ← the id of the last event received
```

## How it works
Three actors:
- **The client (`EventSource`)** — its job: open the stream and turn each event into a DOM event, via a `GET` request it builds itself.
- **The server** — its job: write events into one long response, via the `text/event-stream` format.
- **The path (proxies, load balancers, CDNs)** — its job: carry the response, via HTTP/1.1, HTTP/2 or HTTP/3 connections that it may buffer or close.

```
[EventSource — browser]          [path — proxy / LB / CDN]          [server]
new EventSource(url)
  │ GET, Accept: text/event-stream,
  │ cache mode no-store, no custom headers
  └──────════ network ═══════════▶ may buffer, may time out ═══════▶ 200 text/event-stream
                                                                       │ id: 41 / data: … / (blank)
  ◀════════════════════════════════════════════════════════════════════┘
  open → message events; keeps "last event ID" = 41
  body ends or network error
  │ readyState 0, error event, wait reconnection time (retry:)
  └──────════ network ═══════════════════════════════════════════════▶ Last-Event-ID: 41
                                                                       replays from its history
  status ≠ 200 or wrong Content-Type (e.g. 204, 503) → readyState 2, never retries
```

1. **Client (local): construct.** `new EventSource(url, { withCredentials })` starts with `readyState` `CONNECTING` (0); the options dictionary has only `withCredentials`, so there is no way to add request headers ✅[^html-sse].
2. **Client → server (network): request.** The request is a CORS request whose credentials mode is `include` when `withCredentials` is `true` ✅[^html-sse][^html-fetch]; user agents may send `Accept: text/event-stream`, and the cache mode is `no-store` ✅[^html-sse].
3. **Client (local): classify the response.** A status other than 200, or a `Content-Type` other than `text/event-stream`, **fails** the connection; a network error that was not an abort **reestablishes** it; otherwise the client **announces** it (`readyState` `OPEN` (1), `open` event) and parses the body ✅[^html-sse].
4. **Server → client (network): events.** The body is UTF-8 text; a line ends with CRLF, LF or CR; `data:` lines accumulate, `id:` sets the last event ID, `retry:` (ASCII digits only) sets the reconnection time in milliseconds, a line starting with `:` is a comment, and a blank line dispatches the event ✅[^html-sse].
5. **Client (local): the body ends or the network drops.** The client sets `readyState` to 0, fires `error`, and waits the reconnection time; that time starts at an implementation-defined value, "probably a few seconds", and the client may wait longer, for example with an exponential backoff ✅[^html-sse].
6. **Client → server (network): reconnect.** The new request carries `Last-Event-ID` set to the last event ID string when it is not empty ✅[^html-sse]. The server decides what to replay; the protocol carries only this cursor, and replay comes from the server's own history ✅[^mercure-hist].
7. **Client (local): fail or close.** After a failure, or `close()`, `readyState` is `CLOSED` (2) and the client never reconnects; HTTP 204 is the standard's way to tell a client to stop ✅[^html-sse].
8. **Path (network, all along):** over HTTP/1.1 the stream holds one connection for its whole life, and browsers cap SSE connections at 6 per browser and domain when not on HTTP/2 ✅[^mdn-using]; over HTTP/2 it is one stream among many, counted against `SETTINGS_MAX_CONCURRENT_STREAMS` ✅[^rfc9113]. Each hop can close a connection that stays silent: nginx's `proxy_read_timeout` defaults to 60 s between two reads ✅[^nginx].

## Worked example
One run in Chrome 156.0.8078.129 against a server that sends one event with an id, then ends the response after 50 ms ✅[^lab]:

| Time since `new EventSource` | Page saw | Server saw |
|---|---|---|
| 39 ms | `open`, `message` `event 1`, `lastEventId` `1` | request 1, no `Last-Event-ID` |
| 83 ms | `error`, `readyState` 0 | response ended |
| 3,104 ms | `open`, `message` `event 2`, `lastEventId` `2` | request 2, `Last-Event-ID: 1` |
| 6,166 ms | `open`, `message` `event 3` | request 3, `Last-Event-ID: 2` |

The server logged reconnects 3,063 to 3,074 ms apart: Chrome's default reconnection time was about 3 s. With `retry: 500` in the stream the gaps fell to 561 to 609 ms ✅[^lab]. The same client pointed at a URL answering 204, 500 or 503, or 200 with `Content-Type: text/plain`, fired one `error` with `readyState` 2 and sent no second request in 7 s ✅[^lab].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| The last event has no blank line before the body ends | It is never dispatched | Pending data is discarded at the end of the stream ✅[^html-sse]; seen in Chrome 156 ✅[^lab] |
| A 5xx during an outage | The client stops for good | Any status but 200 fails the connection; a 503 stopped Node.js 24.22.1's `EventSource` ✅[^probe-a] and Chrome 156's ✅[^lab] |
| An `id:` line with no value | The last event ID becomes empty, so the next reconnect sends no `Last-Event-ID` | `id` sets the buffer to the value, and an empty string removes the header ✅[^html-sse] |
| Events without any `id:` | The server gets no cursor back on reconnect | The header is sent only when the last event ID string is not empty ✅[^html-sse] |
| A seventh stream to one HTTP/1.1 origin | It stays `CONNECTING` until a stream closes, and a same-origin `fetch` waited too | Chrome 156 opened the 7th only 1 ms after the 1st closed ✅[^lab]; MDN's cap of 6 ✅[^mdn-using] |
| A cross-origin `EventSource` without `Access-Control-Allow-Origin` | Fails at once, `readyState` 2 | The request is a CORS request ✅[^html-sse]; seen in Chrome 156 ✅[^lab] |
| `error` event | Fires both on a reconnect (`readyState` 0) and on a failure (`readyState` 2) | Reestablish and fail both fire `error` ✅[^html-sse] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| Let the stream end and the client reconnect (as in the worked example) | Each response is short; proxies never see a long silence | One reconnect per cycle, each with the reconnection delay ✅[^lab] |
| Hold one response open with keep-alive comments | Events arrive at once, no reconnect delay | Every hop must pass bytes unbuffered and keep the connection past its idle timeout ✅[^nginx] |
| `EventSource` client | Reconnect and `Last-Event-ID` built in ✅[^html-sse] | No request headers, `GET` only ✅[^html-sse] |
| `fetch` client reading the body as a stream | Any method, headers and body; the body is a `ReadableStream` ✅[^fetch] | Parsing, reconnect and resume are yours to write |

## Takeaways
- Give every event an `id:` and end every event with a blank line. [rule-candidate]
- Answer 204 to stop a client; never answer a transient failure with a 5xx if the client should come back. [rule-candidate]
- Read `readyState` in the `error` handler: 0 means it will retry, 2 means it never will.

## Verification status
- Verified: 34 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: request, response classification, parsing, reconnection, `Last-Event-ID`, 204, end of stream. [^html-sse]
- [HTML Standard: 2.5 URLs and fetching (potential-CORS request)](https://html.spec.whatwg.org/multipage/urls-and-fetching.html) — WHATWG, living. Rank 1. Backs: credentials mode `include`. [^html-fetch]
- [Fetch Standard](https://fetch.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: a body as a `ReadableStream`. [^fetch]
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: `SETTINGS_MAX_CONCURRENT_STREAMS`. [^rfc9113]
- [nginx: Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) — nginx, living. Rank 1. Backs: `proxy_read_timeout` 60 s between two reads. [^nginx]
- [Mercure reconnection and history](https://mercure.rocks/docs/concepts/reconnection-and-history) — Mercure.rocks, living. Rank 1. Backs: replay from `Last-Event-ID` is the server's job. [^mercure-hist]
- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — MDN, living. Rank 3. Backs: 6 connections per browser and domain without HTTP/2. [^mdn-using]
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16 (Chrome 156.0.8078.129, Node.js 24.22.1): runs E1 reconnection delay, E2 connection limit, E5 responses that end a stream (`out/`). [^lab]
- The `probe-01` block of `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` §4.2 — verify, Node.js 24.22.1 (`node:24.22.1-alpine`) with `--experimental-eventsource`: a 204, a 503 and a 200 `text/html` each left `readyState` 2 after one request. [^probe-a]
- `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` and `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` — the deep dives this doc was synthesized from.

## Related
- [eventsource-reconnection.md](eventsource-reconnection.md) — what the page should do in `onerror`, first connection included; [sse-on-the-wire.md](sse-on-the-wire.md) — the bytes of one SSE response on HTTP/1.1 and HTTP/2; [sse-proxy-timeouts.md](sse-proxy-timeouts.md) — Cloudflare and Google Cloud load balancer timeouts.
- `web-apis/server-sent-events/event-stream-format-and-eventsource.md` — the full field and parser reference.
- `web-apis/server-sent-events/serve-a-resumable-sse-stream.md` — building a stream on these rules.
- `javascript/browser/network-requests-in-depth.md` — `EventSource` next to `fetch`, XHR and WebSocket in the browser.
