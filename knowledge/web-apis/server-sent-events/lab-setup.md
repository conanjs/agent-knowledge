---
schema: knowledge-doc/v1
type: how-to
topic: web-apis/server-sent-events
status: verified
applies-to: ["Node.js 24.22.1", "express 5.3.0, compression 1.8.2", "NestJS 12.6.3 (@nestjs/core, common, platform-express), rxjs 7.8.2", "node:24.22.1-alpine image (E8)", "nginx 1.29.8 (image nginx:1.29)", "Docker Engine 29.9.2 (Docker Desktop on Windows 11 x64)", "Chrome 156.0.8078.129 (the Claude desktop app's built-in browser)"]
last-verified: 2026-12-16
last-updated: 2026-12-16
tags: [server-sent-events, eventsource, lab, nginx, compression, reconnection, connection-limit, docker]
ranked-sources: true
---

# Run the Server-Sent Events lab

## Summary
**TL;DR:** One Node.js file serves the event streams, nginx in Docker sits in front of it with one `location` per configuration under test, a small Node.js client prints when each chunk arrives, and a browser page runs `EventSource` against the same server. Two more scripts run NestJS 12.6.3's `@Sse()`, and a third runs the how-to's example server in a Linux container. Together they reproduce every behaviour the SSE docs quote as "lab" (runs E1 to E8): reconnection delay, the per-host connection limit, proxy buffering, gzip in nginx, a compression middleware, the responses that end reconnection, a proxy idle timeout, NestJS's headers, ids, errors and slow-client drop, and resume, resync and drain in the example server ✅[^lab].
**Use this when:** you want to rerun a lab result quoted in `web-apis/server-sent-events/`, or check one in a newer browser, nginx or middleware version.
**Not this doc:** what the results mean → `how-server-sent-events-work.md` and `best-practices.md`; a general two-origin browser lab → `javascript/browser/browser-lab-setup.md`.

## Goal & prerequisites
**End state:** `node client-timing.mjs "http://localhost:8790/sse/tick"` prints five chunks about one second apart, and the same URL through nginx (`http://localhost:8792/a/sse/tick`) does too.

**Needs:**
- Node.js 24 and npm; the lab's `package.json` pins seven packages: `express` 5.3.0 and `compression` 1.8.2, and for E7 `@nestjs/core`, `@nestjs/common` and `@nestjs/platform-express` 12.6.3 with `rxjs` and `reflect-metadata`.
- Docker, for nginx (image `nginx:1.29`, nginx 1.29.8 when the lab ran) and for E8 (image `node:24.22.1-alpine`).
- A Chromium-based browser for the `EventSource` runs; the lab used the Claude desktop app's built-in browser, which reported `Chrome/156.0.8078.129`.
- Free TCP ports 8790 (plain `node:http`), 8791 (Express with `compression`) and 8792 (nginx).

The lab's files are in `research/web-apis/sse-lab-2026-12-16/` of the knowledge-base repository: `server.mjs`, `client-timing.mjs`, `nginx.conf`, `browser-runs.js`, `nest-sse.cjs`, `nest-sse-slow.cjs`, `resumable-server.mjs`, `run-e8.sh`, and the outputs in `out/` ✅[^lab].

## Steps
1. **Install** the packages: `npm install` in the lab folder.
2. **Start the server:** `node server.mjs`. It prints `plain on 8790` and `express+compression on 8791`, and appends one JSON line per stream request to `out/server-log.jsonl` (time, path, `Last-Event-ID`, `Accept`, open-stream count).
3. **Start nginx** in front of it:
   ```bash
   docker run -d --name sse-lab-nginx -p 8792:80 --add-host host.docker.internal:host-gateway \
     -v "$PWD/nginx.conf:/etc/nginx/nginx.conf:ro" nginx:1.29
   ```
   On Git Bash for Windows, prefix `MSYS_NO_PATHCONV=1` and use `$(pwd -W)` instead of `$PWD`, or the volume path is rewritten.
4. **Run the timing client** against each configuration. Each `location` in `nginx.conf` differs only in the directives under test:

   | URL prefix on 8792 | nginx configuration |
   |---|---|
   | `/a/` | defaults (`proxy_buffering on`, `proxy_read_timeout 60s`) |
   | `/b/` | `proxy_buffering off` |
   | `/c/` | `proxy_buffering off; proxy_read_timeout 5s` |
   | `/d/` | `proxy_buffering off; gzip on; gzip_types text/event-stream` |
   | `/e/` | defaults plus `gzip on; gzip_types text/event-stream` |

   ```bash
   node client-timing.mjs "http://localhost:8792/e/sse/tick" gzip            # all at the end
   node client-timing.mjs "http://localhost:8792/e/sse/tick?accel=no" gzip   # streamed
   node client-timing.mjs "http://localhost:8791/sse/tick" gzip              # compression, no flush
   node client-timing.mjs "http://localhost:8791/sse/tick?flush=1" gzip      # compression with res.flush()
   node client-timing.mjs "http://localhost:8792/c/sse/tick?silent=8000&prime=1"              # cut at 5 s
   node client-timing.mjs "http://localhost:8792/c/sse/tick?silent=8000&heartbeat=2000"         # kept
   ```
   The second argument sets `Accept-Encoding`; without it the client prints each chunk's text.
5. **Run the browser blocks:** open `http://localhost:8790/page` and paste the blocks of `browser-runs.js` into the console one at a time (E1 reconnection, E2 connection limit, E5 responses that end a stream). Read the server's view of each run from `out/server-log.jsonl`.
6. **Run the NestJS scripts:** `node nest-sse.cjs` (E7: headers, ids, an `Observable` error, unsubscribe on disconnect) and `node nest-sse-slow.cjs` (E7b: a client that reads one chunk and pauses, against `maxPendingDataLength: 262144`). Each starts its own Nest application on a random port and exits.
7. **Run the example server's checks:** `bash run-e8.sh` (E8). It starts `resumable-server.mjs` twice in `node:24.22.1-alpine` on port 8794, first with `HEARTBEAT_MS=1000`, then with `HISTORY_MAX=3`, sends the `curl` checks, stops the second with `docker kill --signal=SIGTERM`, and writes `out/e8-resumable-server.txt`. A Linux container is used because Windows has no real SIGTERM.

## Verify
- Step 4, `/a/sse/tick` without gzip: five 20-byte chunks about 1 s apart, then `end` ✅[^lab].
- Step 4, `/e/sse/tick` with gzip: a single 65-byte chunk and `end` together, after the server finished, about 5 s or more ✅[^lab].
- Step 4, `8791/sse/tick` with gzip and no flush: a 10-byte chunk at once, then one 57-byte chunk at +5212 ms and `end` at +5214 ms ✅[^lab].
- Step 5, E1: with no `retry:` field, the server log shows reconnects about 3,070 ms apart, each with `Last-Event-ID` set to the previous event's id ✅[^lab].
- Step 6, E7: the first line is `nestjs/core 12.6.3 node v24.22.1`, `failing body` ends with `event: error` and `data: Internal server error`, and the last line says the `Observable` was unsubscribed `= true` ✅[^lab]. E7b prints a `WARN` that 263168 characters exceed the maximum 262144, and `"emitted":524` ✅[^lab].
- Step 7, E8: `event: resync` after `Last-Event-ID: 1`, four `stream N ended … s after SIGTERM` lines between 0 and 10 s, and `container exit code 0` ✅[^lab].

## Troubleshooting
| Symptom | Cause | Fix |
|---|---|---|
| nginx answers `404` for a new `location` | nginx still runs the old configuration | `docker restart sse-lab-nginx` after editing `nginx.conf` |
| The time to the first byte through nginx varies from under 1 s to about 7 s between identical runs | Docker Desktop port forwarding on a loaded host; seen in the lab run ✅[^lab] | Compare the spacing between chunks, not the first-byte time |
| `504 Gateway Time-out` from `/c/` before any event | The server sent no byte, so Node.js had not sent the response headers either, and nginx timed out "while reading response header" ✅[^lab] | Add `prime=1`: the server writes a comment at once |
| `EPIPE` from `client-timing.mjs` piped into `head` | `head` closed the pipe while the stream was still printing | Do not pipe it, or ignore the error |
| `run-e8.sh` hangs at its start | Port 8794 is taken, or a container named `e8a` or `e8b` is left from an aborted run | `docker rm -f e8a e8b`, free the port, run again |
| A cross-origin `EventSource` to `127.0.0.1:8790` ends at once with `readyState` 2 | The server sends no `Access-Control-Allow-Origin`, so the CORS check fails ✅[^lab] | Expected; E2 uses that origin only to show that another host name gets its own connections |

## Rollback
`docker rm -f sse-lab-nginx`, `docker rmi nginx:1.29`, stop `node server.mjs`, and delete the lab folder's `node_modules/`.

## Takeaways
- Measure streaming through every hop with a client that prints chunk arrival times; a browser's `EventSource` hides when bytes arrived.
- Read reconnects and open-connection counts from the server's log, not only from page events.

## Verification status
- Verified: 12 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-16

## References
- `research/web-apis/sse-lab-2026-12-16/` — the lab of 2026-12-16: Node.js 24.22.1, express 5.3.0, compression 1.8.2, NestJS 12.6.3, nginx 1.29.8 and `node:24.22.1-alpine` in Docker 29.9.2 on Windows 11 x64, Chrome 156.0.8078.129; `README.md` lists every run (E1 to E8) and its output file. [^lab]

## Related
- `web-apis/server-sent-events/best-practices.md` — the practices these runs back.
- `javascript/browser/browser-lab-setup.md` — a broader browser lab with an `/sse` endpoint.
