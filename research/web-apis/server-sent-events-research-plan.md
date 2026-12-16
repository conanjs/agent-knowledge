# Research plan: Server-Sent Events (SSE) in the knowledge base

Status: **done 2026-12-16** (outcome in section 9) · approved 2026-12-16 · V asked on 2026-12-16 for Server-Sent Events to be researched end to end ("Server-side events"); that request is the approval for each run's `plan.md` that stays inside this plan (section 5).

## 1. Goal

Compile how Server-Sent Events work, from the standard to production, and the practices that keep a stream correct and cheap:

- the standard: the `text/event-stream` format and the `EventSource` API of the WHATWG HTML Standard;
- the transport: one long-lived HTTP response through browsers, proxies, load balancers and HTTP/1.1, HTTP/2 and HTTP/3;
- the server: resume, fan-out, cost per client, shutdown, authentication, the main frameworks, and streaming over `fetch` when `EventSource` is too limited;
- choosing between SSE, WebSocket, long polling, HTTP streaming with `fetch` and WebTransport;
- the common failures, each with its cause and fix.

| In scope | Out of scope |
|---|---|
| What the WHATWG HTML Standard, the Fetch Standard and the HTTP RFCs (requests for comments) say | One company's push service (KB-2: company-neutral) |
| Browser and runtime behaviour, from official pages read on 2026-12-16 and one lab run per unsettled claim | Benchmarks of throughput or connections per server (one run per claim, no load tests) |
| Server patterns: replay buffer, pub/sub fan-out, heartbeats, graceful shutdown, auth | WebSocket and WebTransport in depth (only as far as the comparison needs) |
| One short section per framework: Node.js/NestJS `@Sse()`, FastAPI/Starlette, Go `net/http`, ASP.NET Core | Message brokers in depth (Redis, NATS, Kafka): only their role behind a stream |

## 2. Placement (decided 2026-12-16)

`knowledge/web-apis/index.md` scopes the topic to "HTTP-facing contracts and interface-layer behavior" and already holds the HTTP/2 and HTTP/3 head-of-line blocking deep dive. SSE is an HTTP protocol topic with several typed docs, so it gets a **subtopic `knowledge/web-apis/server-sent-events/`** (one level deep, as `frameworks/knowledge/index.md` §3 allows). The research runs go to `research/web-apis/`.

Already in the knowledge base, linked rather than repeated:

| Doc | What it already holds |
|---|---|
| `web-apis/http2-http3-head-of-line-blocking-deep-dive.md` | Head-of-line blocking on HTTP/2 and HTTP/3; the SSE docs link it for multiplexing |
| `javascript/browser/network-requests-in-depth.md` | Browser-side `EventSource` basics with a Chrome 152 lab; polling vs SSE vs WebSocket in one table |
| `deno/web/websockets-sse-and-routing.md` | SSE on `Deno.serve`, with a reconnect run |
| `go/standard-library/http-roundtripper-and-reverse-proxy.md` | `httputil.ReverseProxy` flushes `text/event-stream` at once |
| `go/best-practices/services-and-operations.md` | `http.ResponseController` and `Unwrap` for flushing through middleware |
| `ai-agents/model-context-protocol.md` | MCP's move from HTTP+SSE to Streamable HTTP |
| `nestjs/` | No doc covers `@Sse()` yet (`nestjs/learning-path.md` lists Server-Sent Events as not covered) |
| `grpc/`, `kubernetes/`, `security/` | Server streaming (contrast), pod termination, token storage |

## 3. Target layout

```
knowledge/web-apis/server-sent-events/
├── index.md                                   subtopic index
├── sse-protocol-and-transport-deep-dive.md    run A (deep-dive/v1, ranked-sources)
├── sse-servers-and-choosing-deep-dive.md      run B (deep-dive/v1, ranked-sources)
├── how-server-sent-events-work.md             concept: one response, events, reconnect and resume
├── event-stream-format-and-eventsource.md     reference: fields, parsing, readyState, what ends a stream for good
├── serve-a-resumable-sse-stream.md            how-to: ids, replay, heartbeats, proxy headers, shutdown
├── sse-server-frameworks.md                   reference: NestJS, FastAPI/Starlette, Go, ASP.NET Core
├── choosing-a-push-transport.md               concept: SSE vs WebSocket vs long polling vs fetch streaming vs WebTransport
├── lab-setup.md                               how-to: the lab behind the behaviour claims
└── best-practices.md                          reference: SSE-1 … SSE-n, each with its evidence
```

The common failures live in the pitfall sections of these docs (Edge cases, Troubleshooting, Lookup notes), as the section map requires, and each one maps to a numbered practice.

## 4. Runs

Two runs, `full-verified`, CAP 4, started in parallel (no run needs the other's result). After reading the two run plans (2026-12-16), two profiles get a higher cap, as their orchestrators recommended: run A `practitioner` CAP 5 (nginx, a load balancer, a CDN, browser and runtime support do not fit in 4; about +35k tokens) and run B `ground-truth` CAP 7 (seven official pages for four frameworks, the Streams Standard and pod termination; about +100k tokens). Both stay inside the total estimate of section 6.

| Run | Folder | Covers |
|---|---|---|
| A | `research/web-apis/sse-protocol-and-transport-2026-12-16/` | Wire format (`data`, `event`, `id`, `retry`, comments, line endings, UTF-8 only), the `EventSource` API (states, reconnection, `Last-Event-ID`, failing for good on status or content type, CORS and `withCredentials`, no custom headers), browser and runtime support today, the per-host connection limit on HTTP/1.1 against HTTP/2 and HTTP/3, proxy and load-balancer buffering and idle timeouts, heartbeat comments, compression and flushing |
| B | `research/web-apis/sse-servers-and-choosing-2026-12-16/` | Resume from `Last-Event-ID` (event log, replay buffer), fan-out across replicas with pub/sub, cost per connection, backpressure and slow clients, graceful shutdown and reconnect storms, authentication (cookies, tokens in the URL and their risks), the four framework APIs, streaming over `fetch` with a `ReadableStream` (how LLM APIs stream tokens), and choosing among SSE, WebSocket, long polling, `fetch` streaming and WebTransport |

### Sub-questions per profile

| Profile | Run A | Run B |
|---|---|---|
| `taxonomy` | The standard's own terms: event stream, `EventSource`, `readyState` values, reconnection time, last event ID buffer, "fail the connection" vs "reestablish the connection", the MIME type | Terms for the server side and the alternatives: replay buffer, heartbeat, fan-out, backpressure, `ReadableStream`, Streamable HTTP, WebTransport sessions and streams |
| `ground-truth` | The WHATWG HTML Standard section on server-sent events (parsing, dispatch, reconnection, `Last-Event-ID`, which responses fail for good), the Fetch Standard (CORS mode, credentials), RFC 9112 / 9113 / 9114 on connections and concurrent streams, browser compatibility data | Official framework docs and source (NestJS `@Sse()`, FastAPI / Starlette / `sse-starlette`, Go `http.Flusher` and `http.ResponseController`, ASP.NET Core `TypedResults.ServerSentEvents` and `System.Net.ServerSentEvents`), WHATWG Streams and Fetch for `ReadableStream`, RFC 6455 and the WebSockets Standard, the W3C WebTransport draft, RFC 6750 on bearer tokens in a URI, LLM API streaming docs |
| `practitioner` | Proxy and load-balancer docs on buffering and idle timeouts (nginx `proxy_buffering` and `X-Accel-Buffering`, cloud load balancers, CDNs), heartbeat intervals, compression middleware that holds bytes | Engineering posts and docs with a reported outcome: replay with an event log, Redis or NATS pub/sub behind a stream, connection counts and memory, drain on deploy, jittered reconnects |
| `pitfall` | Buffered responses that arrive all at once, silent disconnects without heartbeats, the six-connection limit across tabs, a last event without its blank line, a wrong content type that ends reconnection | Reconnect storms after a deploy, lost events without ids, unbounded replay buffers, tokens in URLs leaking to logs, slow clients that grow server memory, "SSE cannot send headers so it cannot authenticate" |

### Seed candidates (from general knowledge, not yet fetched; the workers confirm URL, edition and rank)

| Run | Rank 1 | Rank 3–4 |
|---|---|---|
| A | html.spec.whatwg.org (server-sent events section), fetch.spec.whatwg.org, RFC 9110, RFC 9112, RFC 9113, RFC 9114, nginx.org docs (`ngx_http_proxy_module`), cloud load-balancer docs (idle timeout), Chromium source for the socket-pool limit | MDN "Using server-sent events" and `EventSource`, MDN browser compatibility data, web.dev |
| B | docs.nestjs.com (server-sent events), fastapi.tiangolo.com, starlette.io, `sse-starlette` repository, pkg.go.dev `net/http`, learn.microsoft.com (ASP.NET Core SSE, `System.Net.ServerSentEvents`), streams.spec.whatwg.org, websockets.spec.whatwg.org, RFC 6455, w3.org WebTransport, RFC 6750, LLM providers' streaming docs, kubernetes.io pod termination, Redis pub/sub docs | MDN Streams API and WebSocket pages, engineering blogs with measured outcomes |

## 5. Process

1. Scaffold `knowledge/web-apis/server-sent-events/index.md` and its row in `knowledge/web-apis/index.md` (the orchestrator's `topic:` must name an existing folder).
2. Start one `research-orchestrator` per run with `REQUEST`, `RUN`, `REPO` = this worktree, `MODE: full-verified`, `CAP: 4`. It writes `RUN/plan.md` and stops; check that the plan stays inside section 4, then restart it with `APPROVED: yes`. Save each orchestrator's final reply as `RUN/report.md`.
3. Promote each judged `doc.md` to its deep-dive path, then synthesize it into the typed docs of section 3 (`deep-dive.schema.md` §Synthesis).
4. Lab (`research/web-apis/sse-lab-2026-12-16/`): one run for each behaviour the standard leaves to implementations, with versions recorded:
   - the default reconnection delay and the effect of `retry:` in the desktop app's Chromium;
   - the per-host limit: a 7th `EventSource` to one HTTP/1.1 origin;
   - a reverse proxy (nginx in Docker) with its default buffering against `X-Accel-Buffering: no` and `proxy_buffering off`;
   - a compression middleware in front of a stream, with and without a flush;
   - a server-sent `204` and a wrong content type: does the client stop reconnecting.
   Remove the lab's images, containers and build output afterwards.
5. `best-practices.md`, the indexes, the `review-knowledge-doc` skill, `pnpm run verify-before-commit`, a local commit. No push, no pull request: V decides.

## 6. Cost estimate

From the orchestrator's measured figures: a worker ≈ 135k tokens at CAP 4; a judge round ≈ 2,600 tokens per claim, at most 80 claims. The software-roles runs measured 0.64M to 1.06M tokens per run.

| Part | Arithmetic | Tokens |
|---|---|---|
| Workers per run | 4 profiles × 135k | 540k |
| Judge per round | 80 claims × 2,600 | 208k |
| Orchestrator writing + 1 patch round | measured range above | ~250k |
| **One run** | 540k + 208k + 250k | **~1.0M** |
| Two runs | 2 × 1.0M | ~2.0M |
| Synthesis (8 typed docs + best practices) and lab | assumed | ~0.4M |
| **Total** | | **~2.4M** |

## 7. Risks

| Risk | Effect | Mitigation |
|---|---|---|
| Behaviour the standard leaves to the browser (reconnection delay, connection limit) | Sources disagree or are old | One lab run per claim, the browser version recorded |
| Cloud load-balancer and CDN docs change often | Timeouts go stale | `applies-to` gives the date read; values are quoted with their page |
| Nine other sessions fetch at the same time | Rate limits | Workers back off; a source refused twice is replaced, not retried |
| Framework APIs are new (ASP.NET Core 10, FastAPI's SSE support) | A version mismatch | Record the version each page describes; the reference doc lists it per framework |

## 8. Done means

- Both deep dives `status: verified` (judge PASS), or `draft` with a **Known issues:** line.
- The typed docs of section 3 exist, each `derived-from` a deep dive; `best-practices.md` numbers every practice with its evidence.
- Every lab claim names its file in the lab folder and its versions.
- `pnpm run verify-before-commit` passes; the work is committed locally.

## 9. Outcome (2026-12-16)

Both runs finished `full-verified`, each FAIL then PASS 4.5 in round 2; each run's `report.md` holds its verdicts, tokens, tier B sources and what it left out.

| Run | Judge rounds | Final score | Agent tokens (workers + judges, without the orchestrator) |
|---|---|---|---|
| sse-protocol-and-transport | FAIL 4.0, PASS 4.5 | 4.5 | 668,908 |
| sse-servers-and-choosing | FAIL 4.25, PASS 4.5 | 4.5 | 772,752 |

The orchestrators themselves used about 240k (run A) and 253k (run B) tokens, so the runs took about 1.93M in all (estimate ~2.0M).

**Docs in `knowledge/web-apis/server-sent-events/`** (all `verified`): the two deep dives; `how-server-sent-events-work.md` (concept), `event-stream-format-and-eventsource.md` (reference), `serve-a-resumable-sse-stream.md` (how-to), `sse-server-frameworks.md` (reference), `choosing-a-push-transport.md` (concept), `best-practices.md` (`SSE-1` to `SSE-20`), `lab-setup.md` (how-to).

**Lab** (`sse-lab-2026-12-16/`, runs E1 to E8): Chrome 156's default reconnection delay (about 3 s) and `retry:`; the 6-connection cap on HTTP/1.1; nginx 1.29.8 buffering, gzip and idle timeout; Express `compression` holding events without `res.flush()`; the responses that stop `EventSource` for good; NestJS 12.6.3 `@Sse()` (headers, per-connection ids, error text, slow-client drop), which the run B sources described only at 11.1.6; and the how-to's example server (replay, resync, randomized drain on SIGTERM). The nginx image, container and servers were removed afterwards.

**Findings the sources did not have:** nginx's default `proxy_buffering on` alone did not delay events; `gzip on` for `text/event-stream` did, until `X-Accel-Buffering: no`. NestJS 12's automatic ids restart at 1 per connection, so they do not resume.

**Left open** (tracker items): the proposed `source-ranks.json` rules; the HTTP/2 case of the connection cap (needs TLS in the lab); sources for Cloudflare's buffering, a Google Cloud load balancer, the ASP.NET Core keep-alive default and NATS JetStream; the `nestjs/learning-path.md` row for Server-Sent Events.
