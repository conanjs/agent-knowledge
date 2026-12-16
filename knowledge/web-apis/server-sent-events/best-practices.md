---
schema: knowledge-doc/v1
type: reference
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Standard, Server-sent events (living, read 2026-12-16)", "RFC 6750, RFC 9113", "nginx 1.29.8, express 5.3.0, compression 1.8.2, NestJS 12.6.3, Node.js 24.22.1, Chrome 156.0.8078.129 (lab, 2026-12-16)", "FastAPI ≥ 0.135.0, sse-starlette, Go 1.27.5, ASP.NET Core 10 (docs read 2026-12-16)", "Kubernetes 1.37 docs"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, sse, best-practices, catalog, eventsource, last-event-id, heartbeat, proxy-buffering, compression, graceful-shutdown, authentication]
derived-from: [web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md, web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md]
ranked-sources: true
---

# Server-Sent Events best practices

## Summary
**TL;DR:** Twenty practices (`SSE-1` to `SSE-20`) for Server-Sent Events (SSE), each with the situation it applies to, what to do, when it matters, and its evidence: a rule of a standard or an official doc, or a run of this knowledge base's lab ✅[^lab]. They come down to four ideas: the client resumes only from an `id` you sent and stops for good on any status but 200 ✅[^html-sse]; every hop on the path must pass each event at once and must hear from the stream before its idle timeout; the server, not the protocol, keeps the history to replay; and streams end spread over time, never all at once.
**Use this when:** you write or review an SSE endpoint or client, or need one line to justify a review comment.
**Not this doc:** the explanations → the doc in each practice's Evidence column; the steps in order → `serve-a-resumable-sse-stream.md`.

## Scope
Practices `SSE-1` to `SSE-20`, grouped by area. **Applies:** `always`; `proxy` (a reverse proxy, load balancer or CDN sits in front); `replicas` (more than one server process serves streams); `HTTP/1.1` (some clients reach the server without HTTP/2); or a framework name. Paths in the Evidence column are relative to `knowledge/web-apis/server-sent-events/`. "Lab" means one run of `lab-setup.md` on 2026-12-16.

## Catalog
### Events and the client

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| SSE-1 | Writing an event | Give it an `id:` and end it with a blank line | always | The client sends `Last-Event-ID` only when an id was set; an event without its blank line is discarded at the end of the stream ✅[^html-sse]; the unterminated event never fired in Chrome 156 ✅[^lab]; `how-server-sent-events-work.md` |
| SSE-2 | Telling a client to stop, or to come back later | Stop with 204; for a transient failure, answer 200 `text/event-stream` with a `retry:` line and end the body; never a 5xx or 429 to a client that should return | always | Any status other than 200 fails the connection for good, and 204 is the standard's stop signal ✅[^html-sse]; 204, 500 and 503 each stopped Chrome 156 after one request, while an ended 200 reconnected ✅[^lab]; `event-stream-format-and-eventsource.md` |
| SSE-3 | Handling `error` in the browser | Read `readyState`: 0 means a reconnect is coming, 2 means none will | always | `error` fires on reestablish and on fail ✅[^html-sse]; `how-server-sent-events-work.md` |

### The path between server and client

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| SSE-4 | Opening the response | Send the headers and one comment line at once | always | Node.js sent no headers before the first write, and nginx returned 504 "while reading response header" ✅[^lab]; `serve-a-resumable-sse-stream.md` step 1 |
| SSE-5 | A stream that may stay quiet | Write a comment line about every 15 s, shorter than the shortest idle timeout on the path | proxy, or a server with its own idle timeout (Bun) | The standard's 15-second advice ✅[^html-sse]; idle timeouts of nginx 60 s ✅[^nginx], AWS ALB 60 s ✅[^aws-alb], Bun 10 s ✅[^bun-sse]; a 5 s nginx timeout cut a silent stream and a 2 s comment kept it ✅[^lab]. Cloudflare's 125 s limit is on the time to the first response, which SSE-4 answers ✅[^cf-524] |
| SSE-6 | Compression in front of a stream | Exclude `text/event-stream` from compression, or flush after every event | proxy | Express `compression` 1.8.2 held five events to the end without `res.flush()`; nginx `gzip on` with its default buffering did too ✅[^lab]; `serve-a-resumable-sse-stream.md` step 5 |
| SSE-7 | nginx in front | Send `X-Accel-Buffering: no` from the upstream, or set `proxy_buffering off` for the location | proxy | The header switches nginx buffering per response ✅[^nginx]; it restored streaming under `gzip on` ✅[^lab]; nginx's default buffering alone did not delay events in the lab ✅[^lab] |
| SSE-8 | Pages that may open several streams | Serve over HTTP/2 or HTTP/3; on HTTP/1.1 share one `EventSource` through a shared worker | HTTP/1.1 | 6 connections per browser and domain without HTTP/2 ✅[^mdn-using]; a 7th stream and a `fetch` waited in Chrome 156 ✅[^lab]; HTTP/2 shares one connection up to `SETTINGS_MAX_CONCURRENT_STREAMS` ✅[^rfc9113]; the shared-worker workaround ✅[^html-sse] |

### The server

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| SSE-9 | A client reconnects | Replay from a bounded history after `Last-Event-ID`; send a resync event when the gap is older than the history | always | Replay is the server's job and a gap needs resynchronization ✅[^mercure-hist][^mercure-roll]; replay and resync ran in the example server ✅[^lab]; `serve-a-resumable-sse-stream.md` steps 2–3 |
| SSE-10 | Fanning out across replicas | Keep the history in a store every replica reads; do not use Pub/Sub alone as the history | replicas | Redis Pub/Sub is at-most-once; Redis Streams persist messages ✅[^redis]; `sse-servers-and-choosing-deep-dive.md` §2 |
| SSE-11 | A client that reads slowly | Bound its queue and drop it past the bound; it reconnects with its cursor | always | NestJS 12.6.3 dropped a paused client past `maxPendingDataLength` ✅[^lab]; Go's `SetWriteDeadline` ✅[^go-http]; the desired size in the Streams Standard ✅[^streams]; `sse-server-frameworks.md` |
| SSE-12 | Shutdown and deploys | Close streams at random times inside a window that fits the grace period; roll one replica at a time and balance on least connections | replicas | Kubernetes SIGKILLs after the grace period ✅[^k8s-term]; Mercure randomizes deadlines ✅[^mercure-roll]; reconnect avalanches and their fixes ✅[^avalanche]; four streams ended 4.25 to 8.58 s after SIGTERM in the example ✅[^lab] |
| SSE-13 | Setting `retry:` | Randomize it per connection | replicas | `retry:` sets the reconnection time ✅[^html-sse]; random jitter spreads reconnecting clients ✅[^avalanche] |
| SSE-14 | Authenticating a stream | Use a cookie with `withCredentials`, or a `fetch` client with `Authorization`; do not put a token in the URL | always | Credentials mode `include` sends cookies ✅[^html-sse][^fetch]; bearer tokens SHOULD NOT be in page URLs, and the query method only when neither the header nor the body can carry the token ✅[^rfc6750], which a cookie or a `fetch` client rules out; `choosing-a-push-transport.md` |

### Frameworks

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| SSE-15 | NestJS 12 `@Sse()` with resume | Set `id` on each message from your own log | NestJS | The automatic id counter restarted at 1 on each connection ✅[^lab]; `sse-server-frameworks.md` |
| SSE-16 | ASP.NET Core minimal API | Return `TypedResults.ServerSentEvents(...)`, not the bare `IAsyncEnumerable<SseItem<T>>` | ASP.NET Core | The bare stream is serialized as JSON ✅[^aspnet] |
| SSE-17 | Go `net/http` | Check `Flush` support and errors; end SSE handlers yourself when shutdown starts | Go | Wrappers may not support `Flusher`; `Shutdown` waits indefinitely for active connections unless its context expires ✅[^go-http] |
| SSE-18 | sse-starlette | Keep `shutdown_grace_period` below the ASGI server's graceful shutdown timeout; hold concurrency permits in `__call__` | FastAPI / Starlette | Both from the project's README ✅[^sse-starlette] |

### Choosing

| Id | Situation | Practice | Applies | Evidence |
|---|---|---|---|---|
| SSE-19 | The request needs a body or headers (LLM tokens) | Keep the SSE format, read it with `fetch`; treat the end of the body as unconfirmed until the final event | always | A body is a `ReadableStream` ✅[^fetch]; Anthropic's stream ends with `message_stop` ✅[^anthropic]; OpenAI warns an iterator can end without an exception while unfinished ✅[^openai]; `choosing-a-push-transport.md` |
| SSE-20 | Choosing a transport | One-way push: SSE; both directions often: WebSocket; rare events or hostile hops: long polling | always | `choosing-a-push-transport.md` ✅[^rfc6455][^rfc6202] |

## Lookup notes
- **Rank 6 evidence behind SSE-2 and SSE-14, kept out of the table:** an issue on one project reports that a 503 on reconnect stops `EventSource` for good, that clients which recreate it without the old cursor lose events silently, and recommends 200 with `retry:` instead ✅[^nuts-105]; OWASP lists where a query string leaks (`Referer`, logs, history) ✅[^owasp].
- **Lab results hold for the versions in `applies-to`.** After upgrading a browser, nginx or a framework, rerun the matching lab run (`lab-setup.md`; NestJS runs E7 and E7b in `research/web-apis/sse-lab-2026-12-16/README.md`).
- **The nginx result is narrower than the common advice.** "nginx buffers SSE" held only with `gzip on` in the lab; buffering alone passed events at once to a client reading fast ✅[^lab]. `X-Accel-Buffering: no` is still cheap insurance (SSE-7).

## Takeaways
- Review an SSE endpoint against `SSE-1`, `SSE-2`, `SSE-5`, `SSE-6` and `SSE-9` first: in the lab and the sources, missing ids lost events, a 5xx stopped clients for good, silence cut streams at a proxy, compression held every event to the end, and Pub/Sub alone kept no history.

## Verification status
- Verified: 47 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: SSE-1, 2, 3, 5, 8, 13, 14. [^html-sse]
- [Fetch Standard](https://fetch.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: SSE-14, 19. [^fetch]
- [Streams Standard](https://streams.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: SSE-11. [^streams]
- [RFC 6202: Known Issues and Best Practices for the Use of Long Polling and Streaming in Bidirectional HTTP](https://www.rfc-editor.org/rfc/rfc6202) — IETF, 2011. Rank 1. Backs: SSE-20. [^rfc6202]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455) — IETF, 2011. Rank 1. Backs: SSE-20. [^rfc6455]
- [RFC 6750: Bearer Token Usage](https://www.rfc-editor.org/rfc/rfc6750) — IETF, 2012. Rank 1. Backs: SSE-14. [^rfc6750]
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: SSE-8. [^rfc9113]
- [nginx: Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) — nginx, living. Rank 1. Backs: SSE-5, 7. [^nginx]
- [Edit attributes for your Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html) — AWS, living. Rank 1. Backs: SSE-5. [^aws-alb]
- [Error 524: a timeout occurred](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/) — Cloudflare, living. Rank 1. Backs: SSE-5 (time to the first response). [^cf-524]
- [Server-Sent Events (SSE) with Bun](https://bun.com/guides/http/sse) — Bun, living (site showing v1.4.5). Rank 1. Backs: SSE-5. [^bun-sse]
- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: SSE-10. [^redis]
- [http package - net/http](https://pkg.go.dev/net/http) — The Go Authors, go1.27.5. Rank 1. Backs: SSE-11, 17. [^go-http]
- [Create responses in Minimal API applications](https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/responses) — Microsoft, living. Rank 1. Backs: SSE-16. [^aspnet]
- [sysid/sse-starlette](https://github.com/sysid/sse-starlette) — sse-starlette project, living. Rank 1. Backs: SSE-18. [^sse-starlette]
- [Pod Termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/) — Kubernetes, 1.37. Rank 1. Backs: SSE-12. [^k8s-term]
- [Mercure reconnection and history](https://mercure.rocks/docs/concepts/reconnection-and-history) — Mercure.rocks, living. Rank 1. Backs: SSE-9. [^mercure-hist]
- [Mercure rolling updates and graceful shutdown](https://mercure.rocks/docs/production/rolling-updates) — Mercure.rocks, living. Rank 1. Backs: SSE-9, 12. [^mercure-roll]
- [Streaming Messages](https://platform.claude.com/docs/en/build-with-claude/streaming) — Anthropic, living. Rank 1. Backs: SSE-19. [^anthropic]
- [Streaming API responses](https://developers.openai.com/api/docs/guides/streaming-responses) — OpenAI, living. Rank 1. Backs: SSE-19. [^openai]
- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — MDN, living. Rank 3. Backs: SSE-8. [^mdn-using]
- [Connection avalanche safety tips and prepping for real-time applications](https://evilmartians.com/chronicles/connection-avalanche-safety-tips-and-prepping-for-realtime-applications) — Evil Martians, 2024. Rank 4. Backs: SSE-12, 13. [^avalanche]
- [ideaconnect/nuts issue 105: Transient 503/429 on reconnect permanently stops native EventSource](https://github.com/ideaconnect/nuts/issues/105) — GitHub issue, 2026. Rank 6. Backs: Lookup notes (SSE-2). [^nuts-105]
- [Information exposure through query strings in URL](https://owasp.org/www-community/vulnerabilities/Information_exposure_through_query_strings_in_url) — OWASP community wiki, living. Rank 6. Backs: Lookup notes (SSE-14). [^owasp]
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16: runs E1 to E8 (`README.md` lists each with its output file). [^lab]
- `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` and `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` — the deep dives this doc was synthesized from.

## Related
- `web-apis/server-sent-events/serve-a-resumable-sse-stream.md` — the practices as steps.
- `javascript/best-practices/browser-network-requests.md` — browser-side network practices.
- `nestjs/best-practices.md` — NestJS practices.
