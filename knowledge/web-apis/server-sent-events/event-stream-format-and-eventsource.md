---
schema: knowledge-doc/v1
type: reference
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Standard, Server-sent events (living, read 2026-12-16)", "RFC 9112, RFC 9113, RFC 9114, RFC 9000", "nginx proxy module docs (1.29.7 and later)", "AWS Application Load Balancer and Cloudflare docs (read 2026-12-16)", "Node.js v26.15.0 docs", "Bun docs (site showing v1.4.5)", "Chrome 156.0.8078.129 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, sse, eventsource, text-event-stream, fields, parser, readystate, last-event-id, retry, http2, idle-timeout, browser-support]
derived-from: [web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md]
ranked-sources: true
---

# The `text/event-stream` format and `EventSource`: reference

## Summary
**TL;DR:** The exact rules of the Server-Sent Events (SSE) wire format and of the browser's `EventSource`, from the WHATWG HTML Standard: four fields (`data`, `event`, `id`, `retry`), comment lines, three line endings, UTF-8 only, three `readyState` values, and three outcomes for a response (announce, reestablish, fail) ✅[^html-sse]. Then the limits and timeouts the stream meets on the path, and which clients support `EventSource` today.
**Use this when:** you write a parser or a server and need a field's exact effect, a client stopped reconnecting and you need to know why, or you need a default timeout or limit on the path.
**Not this doc:** the walk-through of one connection and reconnect → `how-server-sent-events-work.md`; server-side steps → `serve-a-resumable-sse-stream.md`.

## Scope
The event stream format and the `EventSource` interface of the HTML Standard (§9.2, read 2026-12-16); connection and stream limits in RFC 9112 (HTTP/1.1), RFC 9113 (HTTP/2), RFC 9114 (HTTP/3) and RFC 9000 (QUIC); the defaults of nginx, the AWS Application Load Balancer (ALB) and Cloudflare as their docs state them on 2026-12-16; client support in browsers, Node.js and Bun. Chrome values come from one lab run of `lab-setup.md`.

## Catalog
### Fields and lines

| Line | Effect | Source |
|---|---|---|
| `data: <value>` | Appends the value and one LF to the data buffer; at dispatch one trailing LF is removed, so `data: YHOO`, `data: +2`, `data: 10` give `"YHOO\n+2\n10"` | ✅[^html-sse] |
| `event: <type>` | Sets the event type buffer; an empty buffer at dispatch means type `message` | ✅[^html-sse] |
| `id: <value>` | Sets the last event ID buffer, unless the value contains U+0000 NULL (then the field is ignored); an `id` with no value empties it | ✅[^html-sse] |
| `retry: <ms>` | Sets the reconnection time, read as a base-ten integer, only if the value is ASCII digits only | ✅[^html-sse] |
| `: <text>` | Comment; ignored | ✅[^html-sse] |
| a name with no colon | The whole line is the field name and the value is empty | ✅[^html-sse] |
| any other field name | Ignored; names are compared literally, with no case folding | ✅[^html-sse] |
| blank line | Dispatch: copy the last event ID buffer to the last event ID string (the buffer is not reset); if the data buffer is empty, fire nothing | ✅[^html-sse] |
| end of the stream | Pending data is discarded: an event without its final blank line is never dispatched | ✅[^html-sse] |

| Format rule | Value | Source |
|---|---|---|
| MIME type | `text/event-stream` | ✅[^html-sse] |
| Encoding | Must always be UTF-8; decoded with UTF-8 decode, which strips one leading byte order mark (BOM) | ✅[^html-sse] |
| Line endings | Must be CRLF, a single LF or a single CR | ✅[^html-sse] |
| Space after the colon | One leading space is removed: `data:test` and `data: test` are identical | ✅[^html-sse] |
| `Last-Event-ID` value | Essentially any UTF-8 string without U+0000 NULL, LF or CR | ✅[^html-sse] |

### The `EventSource` object

| Item | Value | Source |
|---|---|---|
| Constructor options | One member, `withCredentials`, default `false` | ✅[^html-sse] |
| Request | Potential-CORS request; mode `cors`; credentials mode `same-origin`, or `include` with `withCredentials: true` | ✅[^html-sse][^html-fetch] |
| Request headers | `Accept: text/event-stream` (may); cache mode `no-store`; `Last-Event-ID` on a reconnect when the last event ID string is not empty | ✅[^html-sse] |
| `readyState` | `CONNECTING` (0): not yet connected, or reconnecting; `OPEN` (1): dispatching events; `CLOSED` (2): not trying to reconnect | ✅[^html-sse] |
| Reconnection time | Starts at an implementation-defined value, "probably a few seconds"; the user agent may wait longer (for example exponential backoff) | ✅[^html-sse] |
| Chrome 156 default | About 3 s: reconnects 3,063 to 3,074 ms apart; `retry: 500` gave 561 to 609 ms | ✅[^lab] |
| Redirects | Followed for HTTP 301 and 307 | ✅[^html-sse] |
| `close()` | Aborts the fetch, sets `readyState` to `CLOSED` | ✅[^html-sse] |

### What a response does

| Response | Outcome | `readyState` after | Source |
|---|---|---|---|
| 200, `Content-Type: text/event-stream` | Announce: `open`, then events | 1 | ✅[^html-sse] |
| That body ends normally, or a network error that is not an abort | Reestablish: `error`, wait, reconnect with `Last-Event-ID`; on a network error the user agent may fail the connection instead when it knows reconnecting to be futile | 0 | ✅[^html-sse] |
| Any status other than 200 (204, 3xx other than the followed redirects, 4xx, 5xx) | Fail: `error`, never retried | 2 | ✅[^html-sse] |
| 200 with another `Content-Type` | Fail | 2 | ✅[^html-sse] |
| An aborted network error | Fail | 2 | ✅[^html-sse] |
| Observed: 204, 500, 503, and 200 `text/plain` in Chrome 156 | One request each, `readyState` 2, no retry in 7 s | 2 | ✅[^lab] |

### Limits and timeouts on the path

| Item | Value | Source |
|---|---|---|
| HTTP/1.1 connections per server | A client ought to limit them; RFC 9112 sets no number | ✅[^rfc9112] |
| Browsers without HTTP/2 | 6 SSE connections per browser and domain, across all tabs | ✅[^mdn-using] |
| Chrome 156 on HTTP/1.1 | 6 streams open, the 7th and a same-origin `fetch` wait; another host name gets its own connections | ✅[^lab] |
| HTTP/2 `SETTINGS_MAX_CONCURRENT_STREAMS` | No initial limit; recommended no smaller than 100; clients SHOULD NOT open more than one connection per host and port | ✅[^rfc9113] |
| HTTP/3 request streams | A server SHOULD permit at least 100 at a time; QUIC raises the limit with `MAX_STREAMS` | ✅[^rfc9114][^rfc9000] |
| QUIC `max_idle_timeout` | Idle longer than the effective value closes the connection silently; PING frames defer it | ✅[^rfc9000] |
| nginx `proxy_read_timeout` | Default `60s`, between two successive reads from the upstream | ✅[^nginx] |
| nginx `proxy_buffering` | Default `on`; `X-Accel-Buffering: yes` or `no` from the upstream switches it per response, unless `proxy_ignore_headers` lists it | ✅[^nginx] |
| nginx `proxy_http_version` | Default `1.1` since 1.29.7, `1.0` before | ✅[^nginx] |
| AWS ALB idle timeout | Default 60 s, range 1 to 4000 s; HTTP/2 PING frames do not reset it | ✅[^aws-alb] |
| Cloudflare Proxy Read Timeout (Error 524) | Default 125 s; Enterprise customers can raise it up to 6,000 s | ✅[^cf-524] |
| Bun `Bun.serve` idle timeout | 10 s by default; a quiet SSE stream counts as idle; `server.timeout(req, 0)` disables it for one request | ✅[^bun-sse] |

### Client support (2026-12-16)

| Client | Support | Source |
|---|---|---|
| Browsers | Baseline Widely available, across browsers since January 2020; also in Web Workers | ✅[^mdn-es] |
| Node.js | Global `EventSource` added in v22.3.0 and v20.18.0, Stability 1 (Experimental), behind `--experimental-eventsource` | ✅[^node-globals] |
| Bun | Has an `EventSource` class; `withCredentials` is "Not supported in Bun"; adds `ref()` / `unref()` | ✅[^bun-es] |
| Deno | `deno/web/websockets-sse-and-routing.md` | — |

## Lookup notes
- **MDN rounds off several rules; the standard governs** (all in the protocol deep dive's §6.7): MDN says `retry` must be an integer ✅[^mdn-using], while the standard takes ASCII digits only, so `-5` is ignored; MDN says messages are separated by a pair of newlines ✅[^mdn-using], while any blank line after CRLF, LF or CR dispatches; MDN says the connection stays open until `close()` ✅[^mdn-es], while a failed connection also ends it for good.
- **"The HTTP/2 limit defaults to 100"** (MDN ✅[^mdn-using]) is wrong under RFC 9113: there is no initial limit, and 100 is the recommended minimum ✅[^rfc9113].
- **The 6-connection cap is HTTP/1.x's, not SSE's.** Chrome and Firefox closed their bugs on it as "Won't fix" ✅[^mdn-using], and the Firefox bug points to HTTP/2 instead ✅[^bz-906896].
- **`X-Accel-Buffering` is nginx's header**, not an HTTP standard ✅[^nginx]: other proxies may ignore it.
- **Keep-alive advice:** the standard suggests a comment line "every 15 seconds or so" against legacy proxy servers ✅[^html-sse]; the idle timeouts in the table (Bun 10 s, nginx and ALB 60 s) make the advice apply to current hops too.

## Takeaways
- A server controls reconnection with three levers: `id:` (what is resumed), `retry:` (when) and the response (whether: a 200 with `text/event-stream` resumes, a 301 or 307 is followed, anything else stops for good). [rule-candidate]
- Size keep-alive comments against the shortest idle timeout on the path, not only the 15 s the standard suggests.

## Verification status
- Verified: 53 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: fields, parser, format rules, `EventSource`, response outcomes, keep-alive advice. [^html-sse]
- [HTML Standard: 2.5 URLs and fetching (potential-CORS request)](https://html.spec.whatwg.org/multipage/urls-and-fetching.html) — WHATWG, living. Rank 1. Backs: request mode and credentials mode. [^html-fetch]
- [RFC 9112: HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112) — IETF, 2022. Rank 1. Backs: connections per server. [^rfc9112]
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: `SETTINGS_MAX_CONCURRENT_STREAMS`, one connection per host. [^rfc9113]
- [RFC 9114: HTTP/3](https://www.rfc-editor.org/rfc/rfc9114) — IETF, 2022. Rank 1. Backs: 100 request streams. [^rfc9114]
- [RFC 9000: QUIC](https://www.rfc-editor.org/rfc/rfc9000) — IETF, 2021. Rank 1. Backs: `MAX_STREAMS`, `max_idle_timeout`, PING. [^rfc9000]
- [nginx: Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) — nginx, living. Rank 1. Backs: `proxy_read_timeout`, `proxy_buffering`, `X-Accel-Buffering`, `proxy_http_version`. [^nginx]
- [Edit attributes for your Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html) — AWS, living. Rank 1. Backs: ALB idle timeout, PING. [^aws-alb]
- [Error 524: a timeout occurred](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/) — Cloudflare, living. Rank 1. Backs: Proxy Read Timeout. [^cf-524]
- [Node.js: Global objects, Class EventSource](https://nodejs.org/docs/latest-v26.x/api/globals.html) — Node.js project, v26.15.0. Rank 1. Backs: Node.js support. [^node-globals]
- [Bun EventSource class (API reference)](https://bun.com/reference/bun/EventSource) — Bun, living. Rank 1. Backs: Bun support. [^bun-es]
- [Server-Sent Events (SSE) with Bun](https://bun.com/guides/http/sse) — Bun, living (site showing v1.4.5). Rank 1. Backs: Bun idle timeout. [^bun-sse]
- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — MDN, living. Rank 3. Backs: the 6-connection cap, "Won't fix", MDN's wording. [^mdn-using]
- [EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource) — MDN, living. Rank 3. Backs: browser support, MDN's wording. [^mdn-es]
- [Bug 906896: Increase number of permitted EventSource connections](https://bugzilla.mozilla.org/show_bug.cgi?id=906896) — Mozilla Bugzilla, opened 2013. Rank 6. Backs: the WONTFIX pointing to HTTP/2. [^bz-906896]
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16, Chrome 156.0.8078.129: runs E1, E2, E5 (`out/`). [^lab]
- `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `web-apis/server-sent-events/how-server-sent-events-work.md` — the same rules as one connection's story.
- `web-apis/http2-http3-head-of-line-blocking-deep-dive.md` — what HTTP/2 and HTTP/3 multiplexing costs and saves.
- `deno/web/websockets-sse-and-routing.md` — `EventSource` in Deno.
