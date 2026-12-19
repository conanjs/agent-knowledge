---
schema: knowledge-doc/v1
type: how-to
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Standard, Server-sent events (living, read 2026-12-16)", "RFC 6750", "nginx 1.29.8, express 5.3.0, compression 1.8.2 (lab)", "Node.js 24.22.1 (example server, Windows host and node:24.22.1-alpine)", "Kubernetes 1.37 docs", "Mercure docs (read 2026-12-16)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, sse, last-event-id, replay, heartbeat, keep-alive, proxy-buffering, compression, graceful-shutdown, drain, authentication]
derived-from: [web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md, web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md]
ranked-sources: true
---

# Serve a resumable SSE stream in production

## Summary
**TL;DR:** A production Server-Sent Events (SSE) endpoint sends its headers at once, tags every event with an `id` from a bounded, shared history, replays from `Last-Event-ID` on reconnect (or tells the client to resynchronize when the gap is too old), writes a comment line before any hop's idle timeout, flushes every event through every hop, bounds what one slow client can hold, authenticates without putting tokens in the URL, and closes streams spread over time on shutdown. The example server below does each of these; its headers, replay, query cursor, resync, keep-alive comment and drain ran once in a Linux container, and the proxy and compression steps ran against the lab's other servers ✅[^lab].
**Use this when:** you build or review an SSE endpoint that must survive reconnects, proxies, slow clients and deploys.
**Not this doc:** the protocol rules behind each step → `how-server-sent-events-work.md`; the API of your framework → `sse-server-frameworks.md`; whether SSE is the right transport → `choosing-a-push-transport.md`.

## Goal & prerequisites
**End state:** a client that reconnects with `Last-Event-ID: 3` gets events 4 onward, then live events; a client whose last id has left the history gets an `event: resync`; a deploy ends streams over a window, not all at once.

**Needs:**
- An event source that can give each event an increasing id and keep the last N events where every replica can read them. Redis Pub/Sub alone is not enough: it is at-most-once, so a message a subscriber misses during a disconnect is lost, and Redis points to Redis Streams for persisted, at-least-once delivery ✅[^redis].
- Your framework's SSE API (`sse-server-frameworks.md`). The example uses plain Node.js `node:http` (Node.js 24.22.1) so that every header and write is visible; the steps show fragments of it, and the whole file, with the `history`, `nextId`, `clients` and `HISTORY_MAX` the fragments use, is `research/web-apis/sse-lab-2026-12-16/resumable-server.mjs` ✅[^lab].

## Steps
1. **Answer with 200, the event-stream type, no caching, and the nginx buffering switch, and send a first line at once.** The client fails the connection on any other status or `Content-Type` ✅[^html-sse]. `X-Accel-Buffering: no` turns nginx's buffering off for this response ✅[^nginx]. Write something right away: Node.js sent no headers before the first write, and nginx answered `504` "while reading response header" when the handler then stayed silent for its `proxy_read_timeout` ✅[^lab].
   ```js
   res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' });
   res.write(`retry: ${2000 + Math.floor(Math.random() * 3000)}\n: connected\n\n`);
   ```
   The `retry:` line sets the client's reconnection time in milliseconds ✅[^html-sse]; a random value per connection spreads the reconnects of one restart (step 8).
2. **Give every event an `id` and keep a bounded history.** The client sends back the last id it saw only if one was set, and an event without an `id` leaves the previous one in place ✅[^html-sse]. Keep the history bounded and shared; Mercure's BoltDB transport, for one, keeps the last 10,000 updates by default, while its `local` transport keeps no history ✅[^mercure-hist].
   ```js
   const frame = (e) => `id: ${e.id}\ndata: ${JSON.stringify(e.data)}\n\n`;   // blank line ends the event
   history.push(e); if (history.length > HISTORY_MAX) history.shift();
   ```
3. **On connect, replay after `Last-Event-ID`, or ask for a resync.** On a reconnect the header carries the last id ✅[^html-sse]. The first `EventSource` request cannot carry a custom header, so take an initial cursor from a query parameter, as Mercure does with `last_event_id` ✅[^mercure-hist]. When the history no longer covers the gap, the application must resynchronize from its own state ✅[^mercure-roll]:
   ```js
   const last = Number(req.headers['last-event-id'] ?? new URL(req.url, 'http://x').searchParams.get('last_event_id') ?? NaN);
   if (Number.isFinite(last)) {
     const oldest = history[0]?.id ?? nextId;
     if (last + 1 < oldest) res.write('event: resync\ndata: {}\n\n');   // client reloads a snapshot
     else for (const e of history) if (e.id > last) res.write(frame(e));
   }
   ```
4. **Write a comment line before the shortest idle timeout on the path.** A comment line is ignored by the parser, and the standard suggests one about every 15 seconds ✅[^html-sse]. The idle timeouts it must beat: nginx `proxy_read_timeout` 60 s between two reads ✅[^nginx], an AWS Application Load Balancer 60 s ✅[^aws-alb], Bun's server 10 s ✅[^bun-sse]. Cloudflare's 125 s Proxy Read Timeout is a different limit: Error 524 means the origin sent no HTTP response before it ✅[^cf-524], which step 1's first line already answers; its page does not say whether it also applies between bytes of a started stream. AWS's own advice is to send at least 1 byte before each idle timeout elapses ✅[^aws-alb].
   ```js
   const heartbeat = setInterval(() => res.write(': hb\n\n'), 15000);
   req.on('close', () => { clearInterval(heartbeat); clients.delete(res); });
   ```
5. **Make every hop pass each event at once.** In the lab, nginx 1.29.8 with its default `proxy_buffering on` passed events 1 s apart as they came, but the same location with `gzip on` for `text/event-stream` held all five events until the response ended; `X-Accel-Buffering: no` made it stream again ✅[^lab]. Express's `compression` 1.8.2 middleware held all events until the end unless the handler called `res.flush()` after each one ✅[^lab]. Exclude `text/event-stream` from compression, or flush after every event.
6. **Bound what one slow client can hold.** Writes to a client that does not read pile up in server memory; drop that client and let it reconnect with its cursor. The example destroys a response whose unsent bytes pass 64 KiB (this branch was not exercised in the lab); NestJS 12.6.3 drops a client past `maxPendingDataLength`, 4M characters by default ✅[^nest-dec], and did so in the lab with a limit of 262,144 ✅[^lab]; in Go, `ResponseController.SetWriteDeadline` makes later writes stop blocking ✅[^go-http].
7. **Authenticate with a cookie or a header, not the URL.** `withCredentials: true` sends credentials, which in the Fetch Standard are cookies, TLS client certificates and HTTP authentication entries ✅[^html-sse][^fetch]; a `fetch` client can send `Authorization` to the same endpoint. RFC 6750 says bearer tokens SHOULD NOT be passed in page URLs, and the URI query method SHOULD NOT be used unless the token cannot travel in the `Authorization` header or the body; tokens MUST NOT be kept in cookies that can be sent in the clear, and cookie use MUST guard against cross-site request forgery ✅[^rfc6750]. With a cookie or a `fetch` client available, that exception does not apply.
8. **Drain on shutdown, spread over time.** Kubernetes runs the `preStop` hook if there is one, then sends TERM (or the image's `STOPSIGNAL`), and SIGKILLs what still runs when `terminationGracePeriodSeconds` (30 s by default) expires; the hook's time counts against the same period ✅[^k8s-term]. Close each stream at a random moment inside a window that fits in the grace period minus any `preStop` time; Mercure randomizes its per-connection deadlines between 80% and 100% of `write_timeout` for the same reason ✅[^mercure-roll]. The client reconnects to another replica with its `Last-Event-ID` (step 3). Do not answer new requests during the drain with a 503: any status but 200 stops `EventSource` for good ✅[^html-sse]. In the lab, a new connection 1 s after SIGTERM got no answer at all (curl exit 52, empty reply), so a browser would retry ✅[^lab].
   ```js
   const drain = () => {
     server.close();                        // stop accepting new streams; no 503, which would stop EventSource for good
     for (const res of clients) setTimeout(() => res.end(), Math.random() * 10000);
     setTimeout(() => process.exit(0), 10500);
   };
   process.on('SIGTERM', drain);
   ```
9. **Stop a client for good with 204.** A 204 No Content is the standard's way to stop reconnection ✅[^html-sse].

## Verify
`bash run-e8.sh` in the lab folder runs the example in `node:24.22.1-alpine` on port 8794 (Linux, so SIGTERM is real) and records each check below in `out/e8-resumable-server.txt` ✅[^lab]:
- **Headers and live events** (`curl -sN -D - http://localhost:8794/events`, with `HEARTBEAT_MS=1000`): `HTTP/1.1 200 OK`, `Content-Type: text/event-stream`, `Cache-Control: no-store`, `X-Accel-Buffering: no`, then `retry: 4075`, `: connected`, one `id:`/`data:` event per second and a `: hb` comment between them ✅[^lab].
- **Replay** (`curl -sN -H "Last-Event-ID: 3" http://localhost:8794/events`): ids 4 to 9 at once, then ids 10 and 11 live ✅[^lab].
- **Query cursor** (`?last_event_id=2` on a first request): ids 3, 4, 5 first ✅[^lab].
- **Resync** (`-e HISTORY_MAX=3`, about 13 events published, then `Last-Event-ID: 1`): `event: resync`, then the next live id, 14 ✅[^lab].
- **Drain** (4 open streams, then `docker kill --signal=SIGTERM`): the streams ended 4.25, 5.79, 8.04 and 8.58 s after the signal, a new connection 1 s after it got an empty reply, and the process exited with code 0 ✅[^lab].
- **Through your proxy:** `node client-timing.mjs <url> gzip` from `lab-setup.md` prints when each chunk arrives; events must arrive about as far apart as they were sent.

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| All events arrive together when the response ends | A compressing hop without flushes: Express `compression`, or nginx `gzip` with buffering on ✅[^lab] | Exclude `text/event-stream` from compression, call `res.flush()`, or send `X-Accel-Buffering: no` to nginx ✅[^lab] |
| `504` from the proxy before the first event | No byte, so no headers, sent before the proxy's read timeout ✅[^lab] | Write a comment line right after the headers (step 1) |
| Error 524 from Cloudflare | No HTTP response from the origin before its Proxy Read Timeout, 125 s by default ✅[^cf-524] | Step 1: send the headers and a first line at once |
| The stream closes after exactly 60 s or 10 s of quiet | A hop's idle timeout (nginx, ALB, Bun) ✅[^nginx][^aws-alb][^bun-sse] | A comment line every 15 s (step 4); a stream cut mid-way showed as `aborted` in the lab ✅[^lab] |
| Clients stop reconnecting after an outage | They got a 5xx or 429: any status but 200 fails the connection for good ✅[^html-sse]; an issue on one project reports that a 503 on reconnect stops `EventSource` for good, and that clients which recreate it without the old cursor lose events silently ✅[^nuts-105] | For a transient failure answer 200 `text/event-stream` with `retry:` and close, as that issue recommends ✅[^nuts-105]; keep 204 for "stop" |
| Clients miss events after a reconnect | Events without `id`, or Pub/Sub with no history behind it ✅[^html-sse][^redis] | Steps 2 and 3 |
| Every client reconnects at the same moment after a deploy | All streams closed at once; a reconnect avalanche can overload the server and repeat ✅[^avalanche] | Step 8; roll one replica at a time and balance on least connections ✅[^avalanche] |
| New tabs hang, other requests to the site stall | More than 6 streams on HTTP/1.1 to one origin ✅[^mdn-using]; reproduced in Chrome 156 ✅[^lab] | Serve over HTTP/2 or HTTP/3; or share one `EventSource` between tabs through a shared worker ✅[^html-sse] |

## Rollback
Each step is independent: remove the heartbeat or the drain handler to return to the previous behaviour. A history store added in step 2 can stay; without step 3 nothing reads it.

## Takeaways
- Send headers and one comment line as soon as the request arrives. [rule-candidate]
- Every event gets an `id` from a bounded history shared by all replicas; replay after `Last-Event-ID`, resync beyond it. [rule-candidate]
- A comment line every 15 s; no compression on `text/event-stream` unless each event is flushed. [rule-candidate]
- Drain streams over a random window inside the grace period, never all at once. [rule-candidate]

## Verification status
- Verified: 51 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: status and type rules, `retry`, `id`, `Last-Event-ID`, comment lines and the 15-second advice, 204, shared-worker workaround, `withCredentials`. [^html-sse]
- [Fetch Standard](https://fetch.spec.whatwg.org/) — WHATWG, living. Rank 1. Backs: what credentials are. [^fetch]
- [RFC 6750: Bearer Token Usage](https://www.rfc-editor.org/rfc/rfc6750) — IETF, 2012. Rank 1. Backs: tokens in URLs and cookies. [^rfc6750]
- [nginx: Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) — nginx, living. Rank 1. Backs: `X-Accel-Buffering`, `proxy_read_timeout`. [^nginx]
- [Edit attributes for your Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html) — AWS, living. Rank 1. Backs: ALB idle timeout, 1 byte before it elapses. [^aws-alb]
- [Error 524: a timeout occurred](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/) — Cloudflare, living. Rank 1. Backs: Proxy Read Timeout 125 s, the meaning of Error 524. [^cf-524]
- [Server-Sent Events (SSE) with Bun](https://bun.com/guides/http/sse) — Bun, living (site showing v1.4.5). Rank 1. Backs: Bun's 10 s idle timeout. [^bun-sse]
- [Redis Pub/Sub](https://redis.io/docs/latest/develop/pubsub/) — Redis, living. Rank 1. Backs: at-most-once delivery, Redis Streams. [^redis]
- [http package - net/http](https://pkg.go.dev/net/http) — The Go Authors, go1.27.5. Rank 1. Backs: `SetWriteDeadline`. [^go-http]
- [nest/packages/common/decorators/http/sse.decorator.ts at v12.6.3](https://github.com/nestjs/nest/blob/v12.6.3/packages/common/decorators/http/sse.decorator.ts) — NestJS, v12.6.3. Rank 1. Backs: `maxPendingDataLength` and its default. [^nest-dec]
- [Pod Termination](https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/) — Kubernetes, 1.37. Rank 1. Backs: TERM, grace period, SIGKILL. [^k8s-term]
- [Mercure reconnection and history](https://mercure.rocks/docs/concepts/reconnection-and-history) — Mercure.rocks, living. Rank 1. Backs: history size, the initial `last_event_id` cursor. [^mercure-hist]
- [Mercure rolling updates and graceful shutdown](https://mercure.rocks/docs/production/rolling-updates) — Mercure.rocks, living. Rank 1. Backs: resynchronization, randomized deadlines. [^mercure-roll]
- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — MDN, living. Rank 3. Backs: 6 connections per browser and domain. [^mdn-using]
- [Connection avalanche safety tips and prepping for real-time applications](https://evilmartians.com/chronicles/connection-avalanche-safety-tips-and-prepping-for-realtime-applications) — Evil Martians, 2024. Rank 4. Backs: reconnect avalanche, one replica at a time, least connections. [^avalanche]
- [ideaconnect/nuts issue 105: Transient 503/429 on reconnect permanently stops native EventSource](https://github.com/ideaconnect/nuts/issues/105) — GitHub issue, 2026. Rank 6. Backs: the 503 report and its fix. [^nuts-105]
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16: runs E3, E3b, E4, E6 (proxy, gzip, compression, idle timeout), E2 (connection limit), E7b (NestJS slow client) and E8 (`resumable-server.mjs`, the example above, run by `run-e8.sh` in `node:24.22.1-alpine`). [^lab]
- `web-apis/server-sent-events/sse-protocol-and-transport-deep-dive.md` and `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` — the deep dives this doc was synthesized from.

## Related
- `web-apis/server-sent-events/lab-setup.md` — rerun the proxy and compression checks.
- `web-apis/server-sent-events/best-practices.md` — the same steps as numbered practices.
- `kubernetes/workloads/pod-lifecycle-and-probes.md` — pod termination in depth.
- `security/jwt-storage-and-revocation-deep-dive.md` — where to keep tokens.
