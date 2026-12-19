---
schema: knowledge-doc/v1
type: concept
topic: web-apis/server-sent-events
status: draft
applies-to: ["Server-Sent Events behind Cloudflare proxy and Google Cloud external Application Load Balancer, checked 2026-12-17"]
last-verified: 2026-12-17
last-updated: 2026-12-17
tags: [sse, eventsource, cloudflare, load-balancer, timeout, heartbeat, gcp]
---

# Server-Sent Events behind Cloudflare and a Google Cloud load balancer

## Summary
**TL;DR:** An SSE stream crosses several proxies, and each has its own clock. Cloudflare's documented proxy read timeout is 125 s; a Google Cloud external Application Load Balancer cuts a response at its backend service timeout (default 30 s), measured over the whole response. Send a heartbeat often, and close the stream yourself before the shortest total timeout.
**Use this when:** an SSE or other long-lived HTTP response is cut after a fixed time, or when choosing a heartbeat interval and a maximum stream duration.
**Not this doc:** WebSockets, HTTP/2 head-of-line blocking (see [http2-http3-head-of-line-blocking-deep-dive.md](http2-http3-head-of-line-blocking-deep-dive.md)).

## Problem
A server sends an SSE stream that works on a laptop, but in production every stream ends after almost exactly the same number of seconds, and the browser reconnects in a loop. Nothing in the application closed it: a proxy on the way did.

## Mental model
**Analogy:** a phone call routed through two operators. One operator hangs up if nobody speaks for a while; the other hangs up after a fixed call length, whether people speak or not. Talking regularly beats the first operator; only ending the call yourself beats the second.
**Artifact:**
```text
browser ──► Cloudflare (proxy read timeout 125 s) ──► GCP Application LB (backend service timeout, e.g. 600 s) ──► app
server:  event: ping every 25 s;  closes itself at 540 s;  "retry: 1000" so the browser reconnects after 1 s
```

## How it works
1. Cloudflare documents a Proxy Read Timeout of 125 s, changeable only on the Enterprise plan ✅[^1]
2. The page does not say whether those 125 s are counted between two reads or over the whole response; observed traffic shows they are not a cap on the whole response: Cloudflare-routed SSE responses lived 126–600 s while silent ones ended at 125 s ✅[^3]
3. For a Google Cloud external Application Load Balancer, the backend service timeout covers the whole request and response, and its default is 30 s ⚠️ unverified (read from a page summary, not the full text)[^2]
4. A stream that sends nothing ends at the first idle timeout; one that sends data still ends at the first total timeout. Observed: a silent stream behind Cloudflare ended at 125 s, and a stream behind a 600 s load balancer ended at 600 s with the load balancer reporting an internal error ✅[^3]
5. Without Cloudflare in the path, a stream with a 25 s heartbeat stayed open until a 3,600 s load-balancer timeout ✅[^3]
6. An `EventSource` reconnects after a dropped stream, waiting the time set by the last `retry:` field ✅[^4]

## Worked example
A service streams events for up to 9 minutes. The path is browser → Cloudflare → load balancer (backend service timeout 600 s) → service.

| Time | Without heartbeat | With a 25 s heartbeat and a self-close at 540 s |
|---|---|---|
| 0 s | stream opens | stream opens, `retry: 1000` sent |
| 25 s, 50 s, … | nothing sent | `event: ping` |
| 125 s | Cloudflare closes it; browser reconnects | still open (Cloudflare-routed streams that keep sending data are seen past 125 s) |
| 540 s | — | the server sends a closing event and ends the stream; the browser reconnects after 1 s |
| 600 s | — | (not reached; the load balancer would have cut it here) |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A second load balancer with a shorter timeout serves the same host | Streams are cut earlier than planned | The shortest total timeout on the path wins |
| A load balancer created by a newer controller with no timeout policy | Streams are cut at 30 s | The backend service default is 30 s |
| The heartbeat is a comment line only | Some proxies may still count the stream as idle | Not tested here; a named `event:` with data is the safer heartbeat |

## Takeaways
- Measure the stream end time per hop from load-balancer logs before trusting a heartbeat. [rule-candidate]
- Close the stream yourself before the shortest total timeout on the path, and set `retry:` so the reconnect is quick.
- A heartbeat only helps against idle timeouts, never against total timeouts.

## Verification status
- Verified: 5 claims (✅) · Unverified: 1 claim (⚠️) · Last verified: 2026-12-17

## References
- [Cloudflare connection limits](https://developers.cloudflare.com/fundamentals/reference/connection-limits/) — Cloudflare, living, checked 2026-12-17. Backs: Proxy Read Timeout 125 s, changeable on Enterprise only. [^1]
- [Backend services overview](https://cloud.google.com/load-balancing/docs/backend-service) — Google Cloud, living, checked 2026-12-17 from a page summary. Backs: backend service timeout as request and response time, default 30 s. [^2]
- Live observation, 2026-12-17: load-balancer request logs of one Cloudflare-fronted production setup (131 silent SSE requests, p50 125.0 s; Cloudflare-sourced SSE responses of 126–600 s on another environment, source IPs checked against Cloudflare's published ranges) and of non-Cloudflare test environments (SSE requests ending at exactly 600 s with an internal error; a heartbeat stream reaching 3,600 s). Project and host names omitted. [^3]
- [HTML Standard, server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Backs: reconnection after a dropped stream and the `retry` field. [^4]

[^1]: https://developers.cloudflare.com/fundamentals/reference/connection-limits/
[^2]: https://cloud.google.com/load-balancing/docs/backend-service
[^3]: Live observation described in References.
[^4]: https://html.spec.whatwg.org/multipage/server-sent-events.html

## Related
- [event-stream-format-and-eventsource.md](event-stream-format-and-eventsource.md) — the catalog of limits and idle timeouts on the path (nginx, AWS ALB, Cloudflare); this doc adds the Google Cloud load balancer and the heartbeat-versus-self-close choice.
- [sse-on-the-wire.md](sse-on-the-wire.md) — SSE as one long HTTP response; HTTP/1.1 chunks versus HTTP/2 frames on each hop
- [http-error-mapping.md](http-error-mapping.md) — returning errors before a stream starts
