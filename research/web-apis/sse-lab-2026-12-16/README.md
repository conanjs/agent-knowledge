# Lab: Server-Sent Events behaviour the standard leaves to implementations (2026-12-16)

One run per claim, on one machine; nothing here is a benchmark. Each `out/` file says what ran and what was seen.

## Environment and versions

| Part | Version |
|---|---|
| Host | Windows 11 Pro x64 (10.0.26300), Git Bash |
| Node.js | 24.22.1 (server and `client-timing.mjs`, plain `node:http`) |
| Express, compression | `express` 5.3.0, `compression` 1.8.2 (`package.json`) |
| Browser | The Claude desktop app's built-in browser: Chrome/156.0.8078.129 (`navigator.userAgent` in `out/e1-reconnect-delay.txt`) |
| NestJS | `@nestjs/core`, `@nestjs/common`, `@nestjs/platform-express` 12.6.3, `rxjs` 7.8.2, `reflect-metadata` 0.2.2 (E7 only) |
| Docker Engine | 29.9.2 (Docker Desktop) |
| nginx | 1.29.8, image `nginx:1.29` (`nginx@sha256:1881968aff6f7cdcc4b888c00a11f4ce241ad7ec957e0cb4a9e19e93a3ff87ea`), config `nginx.conf` |

## Runs

| Id | Claim checked | File |
|---|---|---|
| E1 | Default reconnection delay, and `retry:` changing it; `Last-Event-ID` on each reconnect | `out/e1-reconnect-delay.txt` |
| E2 | Per-host connection limit on HTTP/1.1 (a 7th stream and a `fetch` wait); another host name is a separate pool | `out/e2-connection-limit.txt` |
| E3 | nginx defaults (`proxy_buffering on`), `X-Accel-Buffering: no`, `proxy_buffering off`: when events reach the client | `out/e3-nginx-buffering.txt` |
| E3b | nginx `gzip on` for `text/event-stream`, with buffering off and with the default buffering | `out/e3b-nginx-gzip.txt` |
| E4 | Express `compression` middleware with and without `res.flush()` | `out/e4-compression-middleware.txt` |
| E5 | Which responses end reconnection for good (204, 500, 503, wrong content type); an unterminated last event | `out/e5-ending-a-stream.txt` |
| E6 | A proxy read timeout cutting a silent stream; a heartbeat comment keeping it; headers not sent before the first write | `out/e6-proxy-idle-timeout.txt` |

| E7 | NestJS `@Sse()`: headers, automatic ids, a custom id, what an `Observable` error sends, unsubscribe on disconnect | `out/e7-nestjs-sse.txt` (`nest-sse.cjs`) |
| E7b | NestJS `@Sse({ maxPendingDataLength })` dropping a client that stops reading | `out/e7b-nestjs-slow-client.txt` (`nest-sse-slow.cjs`) |
| E8 | The how-to example server: headers and keep-alive comment, replay from `Last-Event-ID`, the `last_event_id` query cursor, `resync` when the gap is older than the history, randomized drain on SIGTERM, a new connection during the drain | `out/e8-resumable-server.txt` (`resumable-server.mjs`, run by `bash run-e8.sh` in `node:24.22.1-alpine`; rerun on 2026-12-16 after the review removed a 503 answer during the drain) |

`out/server-log.jsonl` is the server's own record of every stream request (time, path, `Last-Event-ID`, `Accept`, open count).

## How to rerun

```bash
npm install                     # express 5.3.0, compression 1.8.2
node server.mjs &               # 8790 plain node:http, 8791 Express + compression
docker run -d --name sse-lab-nginx -p 8792:80 --add-host host.docker.internal:host-gateway \
  -v "$PWD/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.29
node client-timing.mjs "http://localhost:8792/a/sse/tick"          # E3; see each out/ file for its URLs
node client-timing.mjs "http://localhost:8791/sse/tick" gzip       # E4
node nest-sse.cjs; node nest-sse-slow.cjs                          # E7, E7b
bash run-e8.sh                                                     # E8, needs Docker
```

E1, E2 and E5 run in a browser page at `http://localhost:8790/page`, with the blocks of `browser-runs.js` pasted into its console. Afterwards: `docker rm -f sse-lab-nginx`, `docker rmi nginx:1.29`, delete `node_modules/`.
