---
schema: knowledge-doc/v1
type: concept
topic: fastapi/async-and-lifecycle
status: verified
applies-to: ["FastAPI 0.168.1", "Starlette 1.10.0", "Uvicorn 0.57.0 (lab)", "Python 3.15.3 (lab)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [fastapi, starlette, websockets, streaming, streamingresponse, fileresponse, sse, eventsourceresponse, disconnect, nginx, buffering]
derived-from: [fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md]
ranked-sources: true
---

# FastAPI WebSockets and streaming responses

## Summary
**TL;DR:** A FastAPI WebSocket endpoint must be `async def`: FastAPI solves its dependencies with the WebSocket in place of the request and awaits the endpoint directly ✅[^routing], and the connection's end arrives as `WebSocketDisconnect` from a receive call ✅[^ws]. For HTTP streaming, a generator with `response_class=StreamingResponse` sends its chunks as they are ✅[^stream], and a generator with `response_class=EventSourceResponse` (from `fastapi.sse`, since FastAPI 0.135.0) sends server-sent events (SSE) ✅[^sse] with keep-alive pings and anti-buffering headers that a plain `StreamingResponse` does not send ✅[^sse][^lab]. In the lab under Uvicorn, a client that closed mid-stream made the generator's `finally` block run ✅[^lab].
**Use this when:** writing a WebSocket endpoint or its dependencies, broadcasting to WebSocket clients across worker processes, streaming text, bytes or files, building an SSE endpoint, or a stream arrives all at once behind a proxy.
**Not this doc:** where sync generators and `def` functions run → `fastapi/async-and-lifecycle/async-def-vs-def.md`; middleware around these endpoints → `fastapi/async-and-lifecycle/middleware.md`; proxies and workers in deployment → `fastapi/deployment-and-upgrades/`.

## Problem
Long-lived responses break assumptions that hold for one request and one response. A WebSocket endpoint written like a normal path operation fails at connect time; a dependency that raises `HTTPException` makes no sense on a WebSocket ✅[^ws]; an in-memory list of connections works only within one process ✅[^ws]. Proxies such as Nginx can buffer a stream, which is why FastAPI's SSE response tells them not to ✅[^sse], and cleanup code in a generator must still run when the client goes away mid-stream.

## Mental model
**Analogy:** a normal response is a letter: written, sealed, sent. A streaming response is a dictated telegram, sent line by line while the writer is still thinking; SSE is the same telegram in a fixed format that browsers understand. A WebSocket is a phone call: both sides talk whenever they want until one hangs up. Any switchboard in between (a proxy) that collects whole letters before forwarding them turns a telegram back into a letter.

**Artifact:**
```python
from fastapi.sse import EventSourceResponse

@app.websocket("/ws")
async def chat(websocket: WebSocket):            # must be async def
    await websocket.accept()
    try:
        while True:
            await websocket.send_text(await websocket.receive_text())
    except WebSocketDisconnect:
        ...                                       # the client hung up

@app.get("/events", response_class=EventSourceResponse)
async def events():
    yield {"n": 1}                                # sent as: data: {"n": 1}
```

## How it works
**WebSockets**
1. **The endpoint.** An `@app.websocket()` endpoint accepts the connection with `await websocket.accept()` and then awaits messages and sends messages; it can receive and send binary, text and JSON data ✅[^ws]. `WebSocket` comes directly from Starlette ✅[^ws].
2. **Dependencies.** `Depends`, `Security`, `Cookie`, `Header`, `Path` and `Query` work in WebSocket endpoints the same way as in other path operations ✅[^ws]. FastAPI solves them with the WebSocket in place of the request, raises `WebSocketRequestValidationError` when they fail validation, and then awaits the endpoint directly ✅[^routing]. The endpoint call sits inside the same request and function exit stacks as an HTTP route, so both close when the endpoint returns ✅[^routing].
3. **Rejecting a connection.** In a WebSocket dependency, raise `WebSocketException` rather than `HTTPException`, with a closing code from the valid codes of the specification; the docs' example uses `status.WS_1008_POLICY_VIOLATION` ✅[^ws].
4. **Disconnects.** When the connection closes, `await websocket.receive_text()` raises `WebSocketDisconnect`, which the endpoint can catch ✅[^ws].

**Streaming**
1. **`StreamingResponse` with `yield`.** A path operation declared with `response_class=StreamingResponse` can `yield` chunks; FastAPI gives each chunk to the response as it is, without converting it to JSON (added in FastAPI 0.134.0) ✅[^stream]. Uses include text straight from an LLM (large language model) service and large binary files streamed chunk by chunk instead of read into memory ✅[^stream].
2. **Sync and async iterators.** `StreamingResponse` uses an async iterable as it is and wraps a sync iterable with `iterate_in_threadpool` ✅[^responses]; `def` generators are allowed ✅[^stream].
3. **Disconnects.** On a server speaking ASGI (Asynchronous Server Gateway Interface) spec version 2.4 or later, an `OSError` while streaming becomes `ClientDisconnect`; on older versions the response also listens for `http.disconnect` in a task group and cancels the streaming ✅[^responses]. A background task attached to the response runs after streaming ends ✅[^responses].
4. **`yield` resources during the stream.** The request exit stack closes only after the response has been sent ✅[^routing]: in the lab, default-scope and `scope="request"` `yield` resources were still open inside the generator, while a `scope="function"` resource was already closed ✅[^lab].
5. **`FileResponse`.** It reads the file in 64 KiB chunks and accepts at most 100 ranges ✅[^responses]; it guesses the media type from the file name, falling back to `application/octet-stream`, and sets `accept-ranges: bytes`, `content-length`, `last-modified` and an `etag` built from the file's modification time and size ✅[^responses]. Starlette lists `FileResponse` among the users of the thread pool ✅[^st-pool].

**Server-sent events**
1. **The endpoint.** `yield` from a path operation with `response_class=EventSourceResponse`, imported from `fastapi.sse`; each yielded item is encoded as JSON in the `data:` field, and a return type such as `AsyncIterable[Item]` makes FastAPI validate, document and serialize the items with Pydantic ✅[^sse].
2. **Fields.** Yield `ServerSentEvent` objects to set `event`, `id`, `retry` or `comment`; `raw_data` sends text without JSON encoding and cannot be combined with `data` ✅[^sse]. A browser that reconnects sends the last received `id` in the `Last-Event-ID` header, which the endpoint can read as a header parameter ✅[^sse]. SSE works with any HTTP method, not just GET ✅[^sse].
3. **Built-in best practices.** FastAPI sends a keep-alive ping comment every 15 seconds without a message, sets `Cache-Control: no-cache`, and sets `X-Accel-Buffering: no` to prevent buffering in proxies such as Nginx ✅[^sse]. The response is a `StreamingResponse` with media type `text/event-stream` ✅[^routing].
4. **Sync generators.** `def` generators work too ✅[^sse]: FastAPI iterates an async generator directly and wraps a sync one with `iterate_in_threadpool` ✅[^routing].

## Worked example
Lab probe `p16`, a real Uvicorn 0.57.0 server ✅[^lab]:

| Request | Endpoint | Observed |
|---|---|---|
| `GET /stream`, client stops after 3 lines | `StreamingResponse(gen(), media_type="text/plain")` over an endless async generator that yields a line every 0.1 s and prints in `finally` | Headers `content-type: text/plain; charset=utf-8` and `transfer-encoding: chunked` only; server log: `generator finally ran after 3 chunks` |
| `GET /sse` | `response_class=EventSourceResponse`, `yield {"n": 1}` | Headers `content-type: text/event-stream; charset=utf-8`, `cache-control: no-cache`, `x-accel-buffering: no`, `transfer-encoding: chunked`; body `data: {"n": 1}` followed by a blank line |

So with Uvicorn 0.57.0 and Starlette 1.10.0, a client disconnect ends the generator and runs its cleanup, and only `EventSourceResponse` tells Nginx not to buffer.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| A plain `def` WebSocket endpoint | `TypeError: 'NoneType' object can't be awaited` in the lab ✅[^lab] | The WebSocket path awaits the endpoint and has no thread-pool branch ✅[^routing] |
| `HTTPException` in a WebSocket dependency | Use `WebSocketException` instead ✅[^ws] | An HTTP error makes no sense on a WebSocket ✅[^ws] |
| The docs' in-memory `ConnectionManager` | Works only while the process runs, and only in a single process; `encode/broadcaster` offers a sturdier broadcast backed by Redis, PostgreSQL or others ✅[^ws] | Connections live in one list in memory ✅[^ws] |
| Broadcast with several Gunicorn workers | A 2019 report: a push reached only the WebSocket clients of the worker that handled it; the user fixed it with Redis pub/sub telling every worker to broadcast ✅[^disc8312]; another user adapted the example to a RabbitMQ broker ✅[^disc8312] | Each worker is a separate process ✅[^disc8312] |
| ⚖️ open conflict (both Rank 6, one 2019 thread, no Rank 1 source settles it): a multi-worker broadcast without an external service | One answer doubts it can be done without an external service, since workers run in different processes ✅[^disc8312]; the user who hit the problem suggests that without Redis, a bit more code might achieve the same ✅[^disc8312] | — |
| Streamed bytes without a media type | The docs' streaming examples sent no `Content-Type`; a subclass such as `class PNGStreamingResponse(StreamingResponse): media_type = "image/png"` sets it ✅[^stream] | `StreamingResponse` sends what it is given ✅[^stream] |
| Blocking file reads in an `async def` stream | Would block the event loop; declare the path operation with plain `def` so it runs on a thread pool worker ✅[^stream] | Most file-like objects are not async ✅[^stream] |
| Closing a file after the stream | A `with` block in the generator closes the file once the generator finishes sending ✅[^stream] | — |
| Client disconnects mid-stream | Cleanup in the generator's `try`/`finally` runs ✅[^devto][^lab]; if the server crashes mid-stream, `finally` never runs, so one author adds a 5-minute TTL (time to live) to the Redis counter it guards ✅[^devto] | — |
| SSE behind Nginx with default settings | Events pile up in Nginx's buffer and reach the browser all at once at the end; the post's configuration lists `proxy_buffering off` as the most important of its settings ✅[^devto] | By default Nginx buffers the complete upstream response ✅[^devto]; `EventSourceResponse` already sends `X-Accel-Buffering: no` ✅[^sse][^lab]. nginx's own docs: with buffering on (the default), nginx receives the upstream response as soon as possible into its buffers; with it off, it passes the response to the client synchronously as it is received ✅[^nginx]; an `X-Accel-Buffering: yes` or `no` response header turns buffering on or off for that response ✅[^nginx]. In the lab, nginx 1.29.8 with default proxy settings passed every chunk of a `StreamingResponse` and of an `EventSourceResponse`, sent one second apart, to a client reading at once with no delay, header or not (`p27`) ✅[^lab]; a slow client, gzip and caching were not tested |
| A long stream behind Nginx | Cut mid-response after `proxy_read_timeout`, 60 seconds by default, unless raised ✅[^devto] | The post raised it to 300 s for 2–3-minute LLM responses ✅[^devto] |
| A plain `StreamingResponse` behind Nginx | No `X-Accel-Buffering` header in the lab ✅[^lab] | Only `EventSourceResponse` sets it ✅[^routing]; nginx does not pass `X-Accel-...` header fields on to the client by default ✅[^nginx], and in the lab the header did not reach the client through nginx ✅[^lab] |
| "FastAPI has no native SSE support" | A practitioner post says so and uses `sse_starlette` ✅[^devto]; out of date since FastAPI 0.135.0 ✅[^sse] | `fastapi.sse` ships `EventSourceResponse` and `ServerSentEvent` ✅[^sse] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| WebSocket | Both sides send at any time; dependencies work as usual ✅[^ws] | Broadcasting across processes needs a shared broker ✅[^ws] |
| `EventSourceResponse` | Browser-native format, JSON encoding, keep-alive pings, anti-buffering headers built in ✅[^sse] | Server to client only, text format ✅[^sse] |
| `StreamingResponse` | Any bytes or text, as is ✅[^stream] | You set the media type ✅[^stream] and any proxy headers yourself ✅[^lab] |
| `FileResponse` | Ranges, `etag` and `last-modified` handled ✅[^responses] | Uses the thread pool ✅[^st-pool] |

## Takeaways
- Declare every WebSocket endpoint `async def`, and reject connections in dependencies with `WebSocketException`. [rule-candidate]
- Catch `WebSocketDisconnect` around the receive loop and remove the connection from any registry. [rule-candidate]
- Broadcast through a shared broker (Redis pub/sub, a message queue, `encode/broadcaster`) as soon as there is more than one worker process. [rule-candidate]
- Use `EventSourceResponse` for SSE instead of a third-party package or a hand-rolled `StreamingResponse`.
- Put per-stream cleanup in `try`/`finally` inside the generator, and keep a time-based safety net for state that must survive a crash.
- Behind Nginx, send `X-Accel-Buffering: no` (or set `proxy_buffering off`) on streams and raise `proxy_read_timeout` for long ones; the lab saw no delay with defaults and a fast client, so test with your real proxy settings.

## Verification status
- Verified: 78 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- [Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) — nginx, living (read 2026-12-16). Rank 1. Backs: `proxy_buffering` on and off, the `X-Accel-Buffering` header, hidden `X-Accel-...` fields. [^nginx]
- [WebSockets](https://fastapi.tiangolo.com/advanced/websockets/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: the endpoint, data types, dependencies, `WebSocketException` and close codes, `WebSocketDisconnect`, the in-memory manager and `encode/broadcaster`. [^ws]
- [Stream Data](https://fastapi.tiangolo.com/advanced/stream-data/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: `StreamingResponse` with `yield`, 0.134.0, use cases, `def` generators, no `Content-Type`, the `with` block, blocking file reads. [^stream]
- [Server-Sent Events (SSE)](https://fastapi.tiangolo.com/tutorial/server-sent-events/) — FastAPI, living (read 2026-12-16). Rank 1. Backs: 0.135.0, `fastapi.sse`, JSON `data:`, `ServerSentEvent`, `raw_data`, `Last-Event-ID`, any method, keep-alive and headers. [^sse]
- [fastapi/routing.py at 0.168.1](https://github.com/fastapi/fastapi/blob/0.168.1/fastapi/routing.py) — FastAPI, 2026. Rank 1. Backs: the WebSocket handler and its exit stacks, the request exit stack after the response, the SSE response and its iteration. [^routing]
- [Thread Pool](https://starlette.dev/threadpool/) — Starlette, living (read 2026-12-16). Rank 1. Backs: `FileResponse` uses the thread pool. [^st-pool]
- [starlette/responses.py at 1.10.0](https://github.com/Kludex/starlette/blob/1.10.0/starlette/responses.py) — Starlette, 2026. Rank 1. Backs: iterators, disconnect handling, background after streaming, `FileResponse` chunks, ranges and headers. [^responses]
- [Websocket Broadcast (Discussion #8312)](https://github.com/fastapi/fastapi/discussions/8312) — FastAPI users, 2019. Rank 6. Backs: the multi-worker report, its fixes and the open conflict. [^disc8312]
- [How I Implemented End-to-End SSE Streaming: From LLM to Browser Through Nginx](https://dev.to/martin_palopoli/how-i-implemented-end-to-end-sse-streaming-from-llm-to-browser-through-nginx-4bjo) — Martin Palopoli, DEV Community, undated (Apr 7). Rank 6. Backs: Nginx buffering and timeout, `try`/`finally` cleanup and the TTL, the "no native SSE" claim. [^devto]
- `research/fastapi/lab-2026-12-16/README.md` — the FastAPI lab of 2026-12-16 (Python 3.15.3, FastAPI 0.168.1, Starlette 1.10.0, Pydantic 2.14.4, AnyIO 4.16.0, Uvicorn 0.57.0, in Docker on Windows 11); probes `p13`, `p15`, `p16`. [^lab]
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the deep dive this doc was synthesized from.

## Related
- `fastapi/async-and-lifecycle/async-and-lifecycle-deep-dive.md` — the full investigation.
- `fastapi/async-and-lifecycle/async-def-vs-def.md` — why sync generators and `FileResponse` draw on the thread pool.
- `fastapi/async-and-lifecycle/lifespan-and-background-tasks.md` — background tasks attached to a streaming response.
- `fastapi/dependencies/` — `yield` dependency scopes and what stays open during a stream.
- `fastapi/deployment-and-upgrades/` — workers and proxies in deployment.
- `deno/web/websockets-sse-and-routing.md` — WebSockets and the SSE wire format in another runtime.
- `concurrency/structured-concurrency.md` — task groups and cancellation, as used for disconnect handling.
