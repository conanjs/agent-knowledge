# NestJS `@Sse()` response on the wire

Reads a NestJS `@Sse()` response from a raw TCP socket, so every byte the server sends (status line, headers, chunk
sizes, event text) is printed with the time it arrived.

## Versions
- Node.js 24.22.1, NestJS 11.2.4 (`@nestjs/core`, `@nestjs/platform-fastify`), Fastify 5.12.5, RxJS 7.8.2.
- Run on 2026-12-19, macOS, `127.0.0.1` (no proxy, HTTP/1.1).

## Run
```bash
NODE_PATH=<a project's node_modules with the packages above> node lab.cjs
```

## Routes
| Route | Handler | What it shows |
|---|---|---|
| `/lab/immediate` | waits 50 ms, resolves an Observable that sends `connected` during subscribe, `payment` at 200 ms, completes at 400 ms headers, then the first event; each later event is one HTTP chunk; `0\r\n\r\n` ends the body |
| `/lab/silent` | resolves at once; the Observable sends nothing for 300 ms | headers plus a one-byte chunk (`\n`) arrive about 1–2 ms after subscribe (`setTimeout(…, 0)`) |
| `/lab/refuse` | waits 50 ms, then throws `HttpException` 429 | an ordinary `application/json` response with `content-length`, no event stream |

## Result
See `output.txt`. Key lines:
- `/lab/immediate`, TCP read #1: `HTTP/1.1 200 OK` … `Transfer-Encoding: chunked` … blank line, then chunk `37`
  (55 bytes) = `\n` + `event: connected\nid: 1\nretry: 1000\ndata: {"ok":true}\n\n`.
- `/lab/silent`, TCP read #1 at ~3 ms: same headers, then chunk `1` = `\n`.
- `/lab/refuse`: `HTTP/1.1 429 Too Many Requests`, `content-length: 65`, JSON body.

`lab.cjs` runs the client in the server's process, so the client can only read after the server's JavaScript
returns: that is why headers and the first chunk show as one read there.

## Write trace (`trace.cjs` + `client.cjs`)
`trace.cjs` wraps `res.writeHead`, `res.flushHeaders`, `res.write`, `res.cork`, `res.uncork` and the socket's
`_writeGeneric` (one call per system write), and runs `client.cjs` as a separate process. Result (`trace-output.txt`):
- kernel write 1: the headers alone (279 bytes), from `flushHeaders()`;
- `res.write("\n")` corks the response and queues `connectionCorkNT` on `process.nextTick`; the event's `res.write`
  runs in the same synchronous chain and is buffered too; a `Promise.then` queued then runs before the uncork,
  because Nest subscribes inside a promise reaction;
- kernel write 2: one `writev` of 5 pieces, 61 bytes: `37\r\n` + `\n` + the event + `\r\n`;
- the separate client read 279 bytes, then 61 bytes.
Source of the cork: `lib/_http_outgoing.js` `write_()` and `uncork()` at Node.js v24.22.1. Explained in
`knowledge/js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md` §4.2.
