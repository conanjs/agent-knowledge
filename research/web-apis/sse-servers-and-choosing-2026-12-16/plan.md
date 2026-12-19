# Plan: SSE on the server, and choosing a push transport (run B of 2)

Requested by V on 2026-12-16. Run folder: `research/web-apis/sse-servers-and-choosing-2026-12-16/`.

## Question

How should a production server deliver Server-Sent Events (SSE): resume after a reconnect, fan out across replicas, bound memory per client, handle slow clients, shut down and redeploy without a reconnect storm, and authenticate; how do the main frameworks expose SSE; when is streaming over `fetch` with a `ReadableStream` the better client (POST bodies, custom headers, LLM token streams); and when does SSE win over WebSocket, long polling, `fetch` streaming and WebTransport?

## Sub-questions per profile

- **taxonomy** — the names and boundaries of the parts, from the specs: `Last-Event-ID` and the `retry:` field (the reconnection time) as the standard names them; event log versus bounded replay buffer; fan-out and pub/sub channel; backpressure and the stream queue (`ReadableStream`, `highWaterMark`, `desiredSize` in the Streams Standard); WebSocket (RFC 6455 and the WHATWG WebSockets Standard, including `WebSocketStream`), WebTransport (W3C), long polling, HTTP streaming with `fetch`. Must find: one authoritative definition per term, so later workers search with the right words.
- **ground-truth** — what the official docs and specs say, with the version each page describes: NestJS `@Sse()` (returns an `Observable` of `MessageEvent`); FastAPI / Starlette `StreamingResponse` and `sse-starlette` `EventSourceResponse` (ping, disconnect, shutdown handling); Go `net/http` `http.Flusher`, `http.ResponseController` (`Flush`, `SetWriteDeadline`), `Request.Context()` on client disconnect, `Server.Shutdown` and how it treats long-lived connections; ASP.NET Core `TypedResults.ServerSentEvents` and `System.Net.ServerSentEvents` (`SseItem<T>`, `SseFormatter`, `SseParser`); the Streams Standard on `ReadableStream` and backpressure; RFC 6750 on bearer tokens (header, form body, URI query and its security notes); the Kubernetes pod termination sequence (SIGTERM, `terminationGracePeriodSeconds`, `preStop`) as it bears on long-lived connections. Must find: exact APIs, defaults, limits and MUST/SHOULD rules.
- **practitioner** — how teams run SSE in production: resuming from `Last-Event-ID` with an event log or a ring buffer; fan-out through Redis Pub/Sub, Redis Streams or NATS behind the stream (and the delivery guarantee each gives); connection counts and memory per open stream; heartbeats; jittered `retry:` and staggered drain on deploy; how LLM APIs (OpenAI, Anthropic and similar) stream tokens over SSE to a `fetch` client with a POST body. Must find: concrete numbers, configurations and worked examples from vendor docs or named engineering posts.
- **pitfall** — what goes wrong and why: reconnect storms after a deploy (and jitter / backoff as the fix); lost or duplicated events when events carry no `id:`; memory growth from unbounded replay buffers; tokens in URLs leaking into server, proxy and browser logs and `Referer` (RFC 6750 §2.3 / §5.3, OWASP); slow clients growing server memory when writes are not bounded; the misconception "SSE cannot authenticate because `EventSource` cannot send headers" (cookies with `withCredentials`, `fetch`-based clients). Must find: each false belief or failure, its harm, and what to do instead, from a ranked source.

## Out of scope

- The `text/event-stream` wire format and `EventSource` parsing details, proxy buffering, HTTP/1.1 per-host connection limits: run A covers them. This doc links to run A's doc once it lands, under `## Related`.
- WebSocket and WebTransport in depth: only as far as choosing between transports needs.
- Message brokers beyond their role behind a stream.

Already in `knowledge/` (link, do not repeat):
- `knowledge/javascript/browser/network-requests-in-depth.md` — `EventSource` basics in the browser.
- `knowledge/deno/web/websockets-sse-and-routing.md` — SSE and WebSocket in Deno, `Last-Event-ID` resume lab.
- `knowledge/go/best-practices/services-and-operations.md` and `knowledge/go/standard-library/net-http.md` — Go HTTP server and graceful shutdown.
- `knowledge/go/standard-library/http-roundtripper-and-reverse-proxy.md` — `ReverseProxy` flushing of `text/event-stream`.
- `knowledge/ai-agents/model-context-protocol.md` — MCP's Streamable HTTP transport over SSE and its resumability.
- `knowledge/grpc/` — server streaming as an alternative transport.
- `knowledge/kubernetes/workloads/pod-lifecycle-and-probes.md` and `knowledge/kubernetes/workloads/deployments-and-rollouts.md` — termination and rollouts.
- `knowledge/nestjs/fundamentals/lifecycle-events.md` — NestJS shutdown hooks.
- `knowledge/security/jwt-storage-and-revocation-deep-dive.md` — token storage, cookies, backend-for-frontend.
- `knowledge/bun/http-and-networking/websockets-and-pubsub.md` — WebSocket pub/sub and backpressure in Bun.
- `knowledge/javascript/best-practices/nodejs-streams-buffers-and-io.md` — Node.js stream backpressure.

## Settings

- `topic:` `web-apis/server-sent-events` (the folder exists).
- `MODE`: `full-verified`.
- `CAP`: 4 per profile, as given. **One decision for V:** the ground-truth profile has at least 7 official pages to cover (NestJS, sse-starlette, Go `net/http`, ASP.NET Core responses, `System.Net.ServerSentEvents`, Streams Standard, Kubernetes pod lifecycle). At CAP 4 some framework sections will rest on one page or be dropped. Recommended: ground-truth CAP 7, the others 4 (about +100k tokens).
- Doc: one deep dive, at most 80 ✅ claims, written to `doc.md`.

## Seeds per profile (each confirmed by the worker before use)

- taxonomy: https://www.rfc-editor.org/rfc/rfc6455, https://websockets.spec.whatwg.org/, https://www.w3.org/TR/webtransport/, https://streams.spec.whatwg.org/
- ground-truth: https://docs.nestjs.com/techniques/server-sent-events, https://github.com/sysid/sse-starlette, https://fastapi.tiangolo.com/ (the worker looks for its SSE or streaming page, not the home page), https://pkg.go.dev/net/http, https://learn.microsoft.com/en-us/aspnet/core/fundamentals/minimal-apis/responses, https://learn.microsoft.com/en-us/dotnet/api/system.net.serversentevents
- practitioner: none (the worker searches: LLM API streaming docs, Redis / NATS fan-out, production SSE posts)
- pitfall: https://www.rfc-editor.org/rfc/rfc6750, https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/

All workers are told that nine other sessions fetch at the same time and to back off on rate limits.

## Token estimate

| Item | Estimate |
|---|---|
| 4 workers at CAP 4 (about 135k each) | about 540k |
| ground-truth at CAP 7 instead of 4, if approved | about +100k |
| Judge, one round at 80 claims (about 2,600 per claim) | about 210k |
| Up to 2 patch rounds, each a new judge | up to +420k |
| Orchestrator (reading passages, writing, scripts) | about 200k |
| **Total** | **about 0.95M with one judge round; up to 1.45M with two patch rounds** |
