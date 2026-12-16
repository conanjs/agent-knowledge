---
schema: deep-dive/v1
topic: web-apis/server-sent-events
status: verified
applies-to: ["WHATWG HTML Standard, Server-sent events (living, read 2026-12-16)", "RFC 9112, RFC 9113, RFC 9114, RFC 9000", "nginx proxy module docs (1.29.7 and later)", "AWS Application Load Balancer docs, Cloudflare docs (read 2026-12-16)", "Node.js v26.15.0 docs; Node.js 24.22.1 (probes)", "Bun docs (site showing Bun v1.4.5)"]
last-updated: 2026-12-16
last-verified: 2026-12-16
synthesized-into:
  - { path: web-apis/server-sent-events/how-server-sent-events-work.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/event-stream-format-and-eventsource.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/serve-a-resumable-sse-stream.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/choosing-a-push-transport.md, on: 2026-12-16 }
  - { path: web-apis/server-sent-events/best-practices.md, on: 2026-12-16 }
tags: [server-sent-events, sse, eventsource, text-event-stream, last-event-id, reconnection, http2, http3, proxy-buffering, idle-timeout, nginx, load-balancer]
ranked-sources: true
---

# Server-Sent Events: the protocol and the transport

## Summary
**TL;DR:** Server-Sent Events (SSE) is one long HTTP response of type `text/event-stream`, made of UTF-8 text lines, in which a blank line dispatches an event. The browser's `EventSource` reconnects by itself when the body ends, sending `Last-Event-ID` when the server has set an event ID, but stops for good on a status other than 200 or a `Content-Type` other than `text/event-stream` ✅[^html-sse]. On the path, the stream meets buffering proxies, idle timeouts (nginx `proxy_read_timeout` 60 s, AWS Application Load Balancer 60 s), Cloudflare's 125 s Proxy Read Timeout (Error 524: no HTTP response from the origin in time) and, without HTTP/2, a cap of 6 connections per browser and domain (§3.5, §5.2, §6).
**Use this when:** you write or debug an SSE endpoint or client; events arrive late, all at once or never; a stream drops after a fixed time; `EventSource` stops reconnecting; more tabs stop connecting; or you need the exact parsing and reconnection rules.
**Depth:** the `text/event-stream` format and its parser, the `EventSource` request, response checks, `readyState` and reconnection, `Last-Event-ID`; HTTP/1.1 connections, HTTP/2 and HTTP/3 stream limits, idle timeouts in the RFCs, nginx, one load balancer (AWS) and one CDN (Cloudflare); browser, Node.js and Bun support; the pitfalls and misconceptions each causes. Server-side resume buffers, fan-out, framework APIs, authentication, streaming over `fetch` and choosing a push transport are run B's subject.

## 1. Mental model

**The problem.** A server has updates (a notification, a price, a job's progress) and wants to push them to a browser as they happen, over plain HTTP.

**The thesis.** SSE answers with a response that does not end: the server keeps writing small text blocks into one HTTP response, and the browser turns each block into a DOM event. An `EventSource` instance opens a persistent connection to an HTTP server, which sends events in `text/event-stream` format, and unlike WebSockets the data goes one way only, from the server to the client ✅[^mdn-es]. Per the standard, the connection ends for good only when `close()` is called or the connection fails (a fatal error such as a status other than 200 or another `Content-Type`); when the body ends, `EventSource` reconnects; and event streams are always decoded as UTF-8, with no way to choose another encoding ✅[^html-sse].

**Analogy.** A news ticker printer: the wire delivers characters one line at a time, and each time an empty line comes through, the printer cuts the strip and hands the finished item to the reader. If the wire goes dead, the printer redials on its own and says "the last item I got was number 41" (the `Last-Event-ID` header), unless the exchange answered "no such number" (any status but 200), in which case it hangs up for good.

**Concrete artifact.** This response body carries one event, of type `message`, with the data `hello`:

```text
data: hello

```

**Scope.** The wire format and the browser's client (WHATWG HTML Standard), and what the path between server and client does to a long-lived response: HTTP/1.1, HTTP/2 and HTTP/3, a reverse proxy (nginx), a load balancer (AWS Application Load Balancer) and a CDN (content delivery network; Cloudflare).

## 2. Concept architecture

| Part | What it is | Named in |
|---|---|---|
| Event stream | The response body; its MIME type is `text/event-stream` | HTML §9.2.5 |
| Event | A run of field and comment lines ended by a blank line | HTML §9.2.5 ABNF |
| Field | `name: value`; the four names that do something are `event`, `data`, `id`, `retry` | HTML §9.2.6 |
| Comment line | A line that starts with `:`; the parser ignores it | HTML §9.2.6 |
| Data buffer, event type buffer, last event ID buffer | The parser's per-stream state while it reads one event | HTML §9.2.6 |
| Reconnection time, last event ID string | The `EventSource` object's state that outlives one connection | HTML §9.2.2 |
| `readyState` | `CONNECTING` (0), `OPEN` (1), `CLOSED` (2) | HTML §9.2.2 |
| Announce / reestablish / fail the connection | The three outcomes of a response | HTML §9.2.3 |
| `Last-Event-ID` | The request header that carries the last event ID string on a reconnect | HTML §9.2.4 |
| Concurrent stream limit | HTTP/2 `SETTINGS_MAX_CONCURRENT_STREAMS`; in HTTP/3, QUIC's stream limits (`MAX_STREAMS`) | RFC 9113, RFC 9114, RFC 9000 |
| Idle (inactive) connection timeout | The time after which a server, proxy, load balancer or CDN closes a connection that carries no data | RFC 9112 §9.5, vendor docs |
| Proxy buffering | A proxy reading the upstream response into buffers before passing it on (nginx `proxy_buffering`, `X-Accel-Buffering`) | nginx docs |

How they relate:

- The format's grammar: a stream is an optional byte order mark (BOM) then events; an event is comment and field lines followed by an end of line; a comment is a colon then any characters; a field is a name, then optionally a colon, an optional space and a value; a line ends with CRLF, CR or LF ✅[^html-sse].
- While it reads a stream, the parser keeps a data buffer, an event type buffer and a last event ID buffer, each starting as the empty string; across connections, each `EventSource` keeps a reconnection time in milliseconds and a last event ID string, which, apart from `url`, are not exposed on the object ✅[^html-sse].
- `readyState` is `CONNECTING` (0) when the connection is not yet established or the user agent is reconnecting, `OPEN` (1) while it is dispatching events, and `CLOSED` (2) when it is not trying to reconnect, after a fatal error or `close()` ✅[^html-sse].
- The `Last-Event-ID` request header carries the last event ID string back to the server on a reconnect (§3.4).
- Underneath, the stream is one HTTP response. On HTTP/1.1 it holds a connection; on HTTP/2 and HTTP/3 it is one stream among many on a shared connection, counted against the peer's concurrent stream limit (§3.5). Every hop on the path (reverse proxy, load balancer, CDN) may buffer it and may close it when it stays silent (§3.6).

## 3. How it works

### 3.1 Opening the connection

1. `new EventSource(url, { withCredentials })`: the options dictionary has one member, `withCredentials`, which defaults to `false`, and the new object's `readyState` is `CONNECTING` (0) ✅[^html-sse]. There is no member for request headers.
2. The constructor creates a potential-CORS request with the CORS state Anonymous, or Use Credentials when `withCredentials` is `true` ✅[^html-sse]. Such a request has mode `cors`, and credentials mode `same-origin` for Anonymous or `include` otherwise ✅[^html-fetch].
3. User agents may set `Accept: text/event-stream` (a may, not a must), and the request's cache mode is `no-store` ✅[^html-sse].

### 3.2 Classifying the response

The user agent checks the response in this order ✅[^html-sse]:

1. An aborted network error: **fail** the connection.
2. Another network error: **reestablish** the connection, unless the user agent knows that to be futile, in which case it may fail it.
3. A status other than 200, or a `Content-Type` other than `text/event-stream`: **fail** the connection.
4. Otherwise: **announce** the connection and interpret the body line by line.

When the body ends and the response is not a network error, the user agent reestablishes the connection. Requests follow HTTP 301 and 307 redirects, and a client can be told to stop reconnecting with HTTP 204 No Content ✅[^html-sse].

### 3.3 Parsing the stream

1. Decode the bytes with UTF-8 decode, which strips one leading byte order mark (BOM), if any ✅[^html-sse].
2. Split into lines: a line ends with CRLF, with an LF not preceded by CR, or with a CR not followed by LF ✅[^html-sse].
3. Process each line in order ✅[^html-sse]:
   - empty (a blank line): dispatch the event;
   - starts with `:`: ignore it (a comment);
   - contains `:`: the field name is the text before the first colon, the value the text after it, with one leading space removed if there is one;
   - no colon: the whole line is the field name, and the value is empty.
4. Field names are compared literally, with no case folding. `event` sets the event type buffer; `data` appends the value and then one LF to the data buffer. `id` sets the last event ID buffer, unless the value contains U+0000 NULL, in which case the field is ignored. `retry` sets the reconnection time to the value read as a base-ten integer, only if the value consists of ASCII digits only; any other field name is ignored ✅[^html-sse].
5. **Dispatch** (in a browser): copy the last event ID buffer into the last event ID string; the buffer is not reset, so the ID stays until the server sets it again. If the data buffer is empty, clear the data and event type buffers and fire nothing; otherwise drop one trailing LF from the data. The event's type is the event type buffer when it is not empty, and the default type is `message` ✅[^html-sse].
6. At the end of the file, pending data is discarded: an event that has no final blank line is not dispatched ✅[^html-sse].

### 3.4 Reconnecting and closing

- **Announce**: unless `readyState` is `CLOSED`, set it to `OPEN` and fire `open` ✅[^html-sse].
- **Reestablish**: unless `readyState` is `CLOSED`, set it to `CONNECTING`, fire `error`, and wait the reconnection time. The user agent may wait longer, for example with an exponential backoff after a failed attempt, or until the operating system reports that the network is back. The reconnection time starts at an implementation-defined value, probably a few seconds. The new request carries `Last-Event-ID` set to the last event ID string, encoded as UTF-8, when that string is not empty; otherwise the header is removed ✅[^html-sse].
- **Fail**: unless `readyState` is already `CLOSED`, set it to `CLOSED` and fire `error`; the user agent does not try to reconnect afterwards ✅[^html-sse].
- **`close()`** aborts the fetch and sets `readyState` to `CLOSED` ✅[^html-sse].

So `error` fires both on a reconnect (`readyState` 0 afterwards) and on a failure (`readyState` 2); reading `readyState` in the handler tells them apart.

### 3.5 The HTTP version underneath

- **HTTP/1.1.** Connections are persistent by default. A client ought to limit the simultaneous connections it keeps to one server; RFC 9112 no longer sets a number, though earlier revisions did ✅[^rfc9112]. When not used over HTTP/2, browsers cap SSE connections at 6 per browser and domain, across all tabs, per MDN ✅[^mdn-using].
- **HTTP/2.** `SETTINGS_MAX_CONCURRENT_STREAMS` (0x03) limits the streams the receiver may open; initially there is no limit, and a value no smaller than 100 is recommended. Open and half-closed streams count toward it, and a stream over the limit MUST be treated as a stream error of type `PROTOCOL_ERROR` or `REFUSED_STREAM`. Clients SHOULD NOT open more than one HTTP/2 connection per host and port ✅[^rfc9113], so every open SSE stream to a host shares that limit.
- **HTTP/3.** Stream concurrency is managed by QUIC, and sending setting 0x03 in an HTTP/3 SETTINGS frame is an error. A server SHOULD permit at least 100 request streams at a time ✅[^rfc9114]. QUIC sets the initial limit in transport parameters and raises it with `MAX_STREAMS` frames, separately for unidirectional and bidirectional streams ✅[^rfc9000].

### 3.6 Idle timeouts and buffering on the path

- **Idle timeouts in the RFCs.** Servers usually time out inactive connections, and persistent connections place no requirement on that timeout's length or existence. A client, server or proxy MAY close the transport connection at any time ✅[^rfc9112]. HTTP/2 servers may terminate idle connections and SHOULD first send GOAWAY ✅[^rfc9113]. In QUIC, if either endpoint sets `max_idle_timeout`, a connection idle for longer than the effective value (the smaller of the two advertised values, or the sole non-zero one) is closed silently; an endpoint can defer that by sending PING frames ✅[^rfc9000].
- **nginx.** `proxy_read_timeout` (default `60s`) runs between two successive reads from the upstream, not over the whole response, and nginx closes the connection when nothing arrives within it. With `proxy_buffering on` (the default), nginx reads the upstream response into buffers, and may spill part of it to a temporary file; with buffering off, it passes the response to the client synchronously, as it arrives. The upstream can switch buffering per response with `X-Accel-Buffering: yes` or `no`, unless `proxy_ignore_headers` disables that ✅[^nginx].
- **The standard's own notes.** User agents (UAs) should ensure appropriate buffering is used, since the connections are long-lived: block buffering, or line buffering that expects other line endings, can delay event dispatch. HTTP chunking done by a layer unaware of the timing needs can hurt reliability, and chunking can be disabled for event streams ✅[^html-sse].

## 4. Worked examples

### 4.1 The standard's own streams

The block `data: YHOO`, `data: +2`, `data: 10`, followed by a blank line, dispatches one `message` event whose `data` is `"YHOO\n+2\n10"` ✅[^html-sse].

```text
: test stream

data: first event
id: 1

data:second event
id

```

The comment block fires nothing; the second block fires "first event" and sets the last event ID to `1`; the third fires "second event", and its `id` line with no value resets the last event ID, so no `Last-Event-ID` is sent on a later reconnect. `data:test` and `data: test` give identical events, because one space after the colon is dropped ✅[^html-sse].

### 4.2 Parsing and reconnection, observed in Node.js 24.22.1

One probe serves five paths from a local server and opens an `EventSource` on each: `/parse` sends a stream that exercises the parser, `/204`, `/503` and `/html` answer with what the standard says fails the connection, and `/drop` ends a valid stream after one event and answers the reconnect with a 204.

```js verify id=probe-01 runtime=node24 expect="stdout:without flag: undefined | parse: events=[first event(id=1); second event(id=); a\nb(id=); ping:x], readyState after end of body 0 | 204: readyState 2, requests 1, Last-Event-ID - | 503: readyState 2, requests 1, Last-Event-ID - | html: readyState 2, requests 1, Last-Event-ID - | drop: readyState 0>2, requests 2, Last-Event-ID ->7"
const { spawnSync } = require('node:child_process');
if (!process.execArgv.includes('--experimental-eventsource')) {
  // Without the flag, Node.js 24 has no global EventSource: report it, then re-run this file with the flag.
  const r = spawnSync(process.execPath, ['--experimental-eventsource', '--no-warnings', __filename, typeof EventSource], { encoding: 'utf8' });
  process.stdout.write(r.stdout + r.stderr); process.exit(r.status);
}
const http = require('node:http');
const parseBody =
  ': test stream\n\n' +                    // comment only: fires nothing
  'data: first event\nid: 1\n\n' +         // dispatched, last event ID "1"
  'data:second event\nid\n\n' +            // dispatched; "id" with no value resets the ID
  'data: a\r\ndata: b\r\r' +               // CRLF and a lone CR end lines; two data lines join with LF
  'event: ping\ndata: x\n\n' +             // named event: goes to the "ping" listener, not onmessage
  'retry: 60000\n\n' +                     // no data: nothing fired; sets a long reconnection time
  'data: no blank line at the end\n';      // end of stream: discarded, never dispatched
const hits = {};
const server = http.createServer((req, res) => {
  const k = req.url.slice(1);
  (hits[k] ??= []).push(req.headers['last-event-id'] ?? '-');
  if (k === 'parse') { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); return res.end(parseBody); }
  if (k === '204') { res.writeHead(204); return res.end(); }
  if (k === '503') { res.writeHead(503, { 'Content-Type': 'text/event-stream' }); return res.end(); }
  if (k === 'html') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('data: x\n\n'); }
  // 'drop': the first response ends after one event; the reconnect is answered with 204
  if (hits[k].length === 1) { res.writeHead(200, { 'Content-Type': 'text/event-stream' }); return res.end('retry: 200\nid: 7\ndata: a\n\n'); }
  res.writeHead(204); res.end();
});
const url = (path) => `http://127.0.0.1:${server.address().port}/${path}`;
const parse = () => new Promise((resolve) => {
  const es = new EventSource(url('parse'));
  const seen = [];
  es.onmessage = (e) => seen.push(`${e.data.replace(/\n/g, '\\n')}(id=${e.lastEventId})`);
  es.addEventListener('ping', (e) => seen.push(`ping:${e.data}`));
  es.onerror = () => { resolve(`parse: events=[${seen.join('; ')}], readyState after end of body ${es.readyState}`); es.close(); };
});
const status = (path) => new Promise((resolve) => {
  const es = new EventSource(url(path));
  const states = [];
  es.onerror = () => {
    states.push(es.readyState);
    if (es.readyState === EventSource.CLOSED) setTimeout(() => {
      es.close(); resolve(`${path}: readyState ${states.join('>')}, requests ${hits[path].length}, Last-Event-ID ${hits[path].join('>')}`);
    }, 100); // a short wait shows that no retry follows
  };
});
server.listen(0, '127.0.0.1', async () => {
  const out = await Promise.all([parse(), ...['204', '503', 'html', 'drop'].map(status)]);
  console.log([`without flag: ${process.argv[2]}`, ...out].join(' | '));
  process.exit(0); // exit now: the server would otherwise wait for its open sockets
});
```

In Node.js 24.22.1 (image `node:24.22.1-alpine`, kernel 6.18.58.1-microsoft-standard-WSL2, run 2026-12-16), this printed the line in its `expect`:

- there is no global `EventSource` without `--experimental-eventsource`;
- `/parse`: the comment and the `retry`-only block fired nothing; a CRLF and a lone CR each ended a line; the named event reached only its own listener; the last line, with no blank line after it, was never dispatched; the end of the body left `readyState` at 0 (reconnecting);
- a 204, a 503 (even with `Content-Type: text/event-stream`) and a 200 with `Content-Type: text/html` each left `readyState` at 2 after one request, with no retry;
- `/drop` was retried once (`readyState` 0, then 2 when the retry got a 204), and the retry carried `Last-Event-ID: 7` ✅[^probe-01].

### 4.3 Configuration on the path

- MDN's PHP example sends `X-Accel-Buffering: no`, `Content-Type: text/event-stream` and `Cache-Control: no-cache` before the stream ✅[^mdn-using].
- Bun's guide returns a `Response` with `Content-Type: text/event-stream` and `Cache-Control: no-cache` whose async generator yields `data: tick <time>` and a blank line every 5 seconds; each `yield` flushes a chunk to the client ✅[^bun-sse].
- AWS raises an Application Load Balancer's idle timeout with `aws elbv2 modify-load-balancer-attributes --load-balancer-arn <arn> --attributes "Key=idle_timeout.timeout_seconds,Value=120"` ✅[^aws-alb].

## 5. Reference & invariants

### 5.1 Rules of the format and the client (HTML Standard)

| Rule | Modal verb | Source |
|---|---|---|
| Event streams in this format must always be encoded as UTF-8 | must | ✅[^html-sse] |
| Lines must be separated by CRLF, a single LF or a single CR | must | ✅[^html-sse] |
| The response status must be 200 and its `Content-Type` `text/event-stream`, or the connection fails and is not retried | (algorithm) | (§3.2) |
| The last event still has to end with a blank line: the end of the stream is not enough to dispatch it | (note) | ✅[^html-sse] |
| `retry` is read only when it is ASCII digits only, in milliseconds | (algorithm) | (§3.3) |
| The `Last-Event-ID` value is essentially any UTF-8 string without U+0000 NULL, LF or CR (whatwg/html issue 7363 is to define it better) | (note) | ✅[^html-sse] |
| To protect against legacy proxy servers that drop connections after a short timeout, authors can send a comment line every 15 seconds or so | can | ✅[^html-sse] |

### 5.2 Limits and defaults on the transport

| Item | Value | Source |
|---|---|---|
| HTTP/2 `SETTINGS_MAX_CONCURRENT_STREAMS` (0x03) | no initial limit; recommended no smaller than 100; a value of 0 SHOULD NOT be treated as special, and servers SHOULD set 0 only for short durations | ✅[^rfc9113] |
| HTTP/3 request streams | SHOULD permit at least 100 at a time | (§3.5) |
| QUIC `initial_max_streams_bidi` (0x08) and `max_idle_timeout` (0x01) | `initial_max_streams_bidi` absent or zero: the peer cannot open bidirectional streams until a `MAX_STREAMS` frame is sent; `max_idle_timeout` is in milliseconds, and idle timeout is disabled when both endpoints omit it or send 0 | ✅[^rfc9000] |
| nginx `proxy_buffering` | default `on` | (§3.6) |
| nginx `proxy_read_timeout` | default `60s`, between two successive reads | (§3.6) |
| nginx `X-Accel-Buffering` | `yes` / `no`; can be ignored with `proxy_ignore_headers` (listed there since 1.1.6) | ✅[^nginx] |
| nginx `proxy_http_version` | default `1.1` since 1.29.7, `1.0` before | ✅[^nginx] |
| AWS ALB connection idle timeout (`idle_timeout.timeout_seconds`) | default 60 s; valid range 1 to 4000 s | ✅[^aws-alb] |
| AWS ALB and HTTP/2 PING | not supported; PING frames do not reset the idle timeout | ✅[^aws-alb] |
| AWS ALB HTTP client keepalive duration | default 3600 s; minimum 60 s; maximum 604800 s (7 days); the period runs on when there is no traffic | ✅[^aws-alb] |
| Cloudflare Proxy Read Timeout (Error 524), Proxy Write Timeout | read: default 125 s, Enterprise customers can raise it up to 6,000 s; write: 30 s (6.5 s for Cloudflare Images), cannot be adjusted | ✅[^cf-524] |
| Bun `Bun.serve` idle timeout | closes idle connections after 10 s by default; a quiet SSE stream counts as idle; `server.timeout(req, 0)` disables it for one request | ✅[^bun-sse] |

### 5.3 Client support

| Client | Support | Source |
|---|---|---|
| Browsers | MDN: Baseline Widely available, across browsers since January 2020, some parts with varying support; also available in Web Workers | ✅[^mdn-es] |
| Node.js | Global `EventSource` added in v22.3.0 and v20.18.0; Stability 1 (Experimental); enabled with `--experimental-eventsource` (v26.15.0 docs) | ✅[^node-globals] |
| Bun | Documents an `EventSource` class; `withCredentials` is marked "Not supported in Bun"; adds `ref()` / `unref()`, which browsers do not have | ✅[^bun-es] |
| Deno | See `deno/web/websockets-sse-and-routing.md` (Related) | — |

## 6. Trade-offs, pitfalls & misconceptions

### 6.1 Events arrive late, all at once, or never: buffering on the path

- **What goes wrong.** A buffering hop holds the events; nginx, for one, buffers proxied responses by default (§3.6). In one reported incident, events were never delivered to a small number of clients; something between server and client held them, and they arrived only because the client reconnected every few minutes and replayed them ✅[^devto].
- **What to do.** Turn buffering off at the hops you control: `proxy_buffering off`, or `X-Accel-Buffering: no` from the upstream, which nginx honours unless `proxy_ignore_headers` lists it (§3.6, §5.2).
- **`X-Accel-Buffering` is an nginx header**, not an HTTP standard: the nginx docs define it as a switch for nginx's own buffering (§3.6). The incident's author states that no header disables buffering at an intermediate hop you do not control ✅[^devto].
- ⚖️ open conflict (both Rank 6, and no Rank 1 source in this run settles it): the incident's author concluded in 2020 that if you do not control the network infrastructure you cannot rely on SSE, and moved to long polling; in a 2025 update he uses SSE again, waits for a client acknowledgement at the start of a connection, and closes the stream after a debounced timeout when it does not arrive ✅[^devto]; reader comments propose closing the SSE response after every push on HTTP/1 so `EventSource` reconnects, and one reader reports that this made data arrive at once through old proxies ✅[^devto-comments].

### 6.2 The stream closes after a fixed silence: idle timeouts

- **What goes wrong.** Each hop closes a connection that carries no data for its idle timeout: nginx after `proxy_read_timeout` (60 s), an AWS Application Load Balancer after its idle timeout (60 s), Bun's server after 10 s (§5.2). On an ALB, HTTP/2 PING frames do not reset the idle timeout (§5.2).
- **What to do.** Send data before each timeout ends. AWS's advice for long operations is to send at least 1 byte before each idle timeout period elapses, and to set the application's idle timeout higher than the load balancer's, or an ungraceful close by the application can make the load balancer answer HTTP 502 Bad Gateway ✅[^aws-alb]. In SSE that byte is a comment line, which the parser ignores (§3.3); the standard suggests one every 15 seconds or so ✅[^html-sse].
- **Cloudflare.** Its 524 error means the origin did not provide an HTTP response before the Proxy Read Timeout (125 s by default); for requests that regularly take longer, Cloudflare suggests a subdomain that is not proxied (DNS-only) ✅[^cf-524].

### 6.3 The last event never fires

An event that ends without its blank line is discarded at the end of the stream (§3.3, step 6), as probe-01 shows in Node.js 24.22.1 (§4.2). A server that writes `data: …\n` and closes loses that event; end every event with an empty line.

### 6.4 Misconception: "EventSource always reconnects"

- **The belief.** A project README told users that "EventSource will auto-reconnect and send Last-Event-ID automatically" ✅[^nuts-105].
- **Why it is wrong.** `EventSource` reconnects only after a network error or the normal end of a 200 `text/event-stream` body. A status other than 200, or another `Content-Type`, fails the connection, and a failed connection is never retried (§3.2, §3.4). A 5xx is not an exception: the rule names no status but 200, and probe-01 saw a 503 stop Node.js 24.22.1's `EventSource` for good (§4.2).
- **The harm.** In that project, during an outage or a connection-cap spike, every reconnecting browser gets a terminal 503 or 429 and stops; its demo client recovers by creating a new `EventSource` without the previous cursor, so apps that copy it lose everything published since their last ID, and the loss is silent ✅[^nuts-105].
- **What to do instead.** For a transient failure, answer 200 `text/event-stream` with a `retry:` field and close, so `EventSource` retries and keeps its `Last-Event-ID`, and keep real HTTP errors for client errors (400, 401, 403) ✅[^nuts-105]. Use 204 when the client must stop: the standard names it as the way to stop reconnection (§3.2).

### 6.5 Misconception: "SSE is limited to 6 connections"

- **The belief, and where it holds.** MDN warns that, when not used over HTTP/2, SSE connections are capped at 6 per browser and domain, across all tabs, and that Chrome and Firefox marked the issue "Won't fix" ✅[^mdn-using]. The cap belongs to HTTP/1.x connections, not to SSE as such.
- **Why it is wrong in general.** Over HTTP/2 the streams share one connection, and the limit is the peer's `SETTINGS_MAX_CONCURRENT_STREAMS`, recommended to be no smaller than 100 (§3.5). In the Firefox bug, the developer who closed the matching Chromium bug as WontFix pointed to SPDY, then being standardized as HTTP/2, as the new protocol to use ✅[^bz-906896].
- **The harm.** Once 6 `EventSource` connections to a site are open, no more can be made, and the site does not connect in a new tab; the reporter's users who open the app in several tabs often cannot tell why it no longer responds, and a later comment reports that all following connections to the same host look put on hold, without any error message. Firefox closed the bug as WONTFIX on compatibility grounds, after the Chromium bug was closed the same way ✅[^bz-906896].
- **What to do instead.** Serve the stream over HTTP/2 or HTTP/3. For clients with a per-server connection limit (in practice HTTP/1.x), the standard's workarounds are a unique domain name per connection, a per-page switch to turn `EventSource` on or off, or one `EventSource` shared through a shared worker ✅[^html-sse].
- **"The HTTP specification requires low connection limits."** A comment by Patrick McManus in the bug gives this as the cause, and says a server upgraded to SPDY, which carries many parallel streams over one TCP connection, would solve it ✅[^bz-906896]. It held for earlier revisions of HTTP, which gave a specific ceiling; RFC 9112, the current one, mandates no particular maximum (§3.5). The HTML Standard's own note on "HTTP's per-server connection limitation" (§6.5 workarounds) describes clients that keep such a limit, which is a client choice under RFC 9112.
- **"The HTTP/2 stream limit defaults to 100."** MDN says the limit is negotiated and "defaults to 100" ✅[^mdn-using]. RFC 9113 governs: initially there is no limit, and 100 is only the recommended minimum value (§3.5).

### 6.6 Misconception: "EventSource can send an Authorization header"

- **The belief.** That a request header such as `Authorization` can be added to an `EventSource` request.
- **Why it is wrong.** The constructor's options dictionary has one member, `withCredentials` (§3.1); the WHATWG issue that asks for headers opens with "Seems like there is no way to add Authorization header or any other headers for EventSource" ✅[^whatwg-2177].
- **The harm.** A commenter in that issue calls `EventSource` useless for most practical use cases that need request headers; another describes putting the authorization token in the query string as the workaround ✅[^whatwg-2177].
- **What to do instead.** Keep SSE on the server and write the client with `fetch()` when more headers are needed, as annevk (marked Member of the whatwg organization) advises in the issue; or rely on credentials such as cookies: `withCredentials: true` sets the credentials mode to `include` (§3.1). A proposed `EventSource.fromReadableStream()` has WPT tests and a pull request against the standard (#12272) drafted, but no browser engine implementation yet ✅[^whatwg-2177].

### 6.7 Where MDN's wording differs from the standard

The standard (Rank 1) governs §1 to §5; MDN (Rank 3) says otherwise here:

- **`retry`.** MDN says the value must be an integer and a non-integer is ignored ✅[^mdn-using]; the standard accepts ASCII digits only (§3.3), so a sign such as `-5` is ignored too.
- **Event separator.** MDN says messages are separated by a pair of newline characters ✅[^mdn-using]; the standard dispatches on any blank line, and a line may end with CRLF, LF or CR (§3.3; probe-01 dispatched after `\r\r`).
- **When the connection ends.** MDN's reference says the connection remains open until `EventSource.close()` is called ✅[^mdn-es]; the standard also ends it for good when the connection fails, for example on a status other than 200 or another `Content-Type`, with no `close()` call (§3.2, §3.4).
- **The `error` event.** MDN's reference says it fires when a connection failed to open ✅[^mdn-es]; the standard fires it on every reconnect as well as on failure (§3.4).
- **`id`.** MDN says the field sets the "last event ID value", with no condition ✅[^mdn-using]; the standard ignores an `id` whose value contains U+0000 NULL (§3.3).
- **Keep-alive.** MDN says a comment sent periodically keeps the connection alive, in general terms ✅[^mdn-using]; the standard ties the advice to legacy proxy servers and an interval of about 15 seconds (§5.1). Both hold: the timeouts in §6.2 are not only legacy proxies'.

## References

- [HTML Standard: 9.2 Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: Summary, §1, §2, §3.1–§3.4, §3.6, §4.1, §5.1, §6.2, §6.5. [^html-sse]
- [HTML Standard: 2.5 URLs and fetching (potential-CORS request)](https://html.spec.whatwg.org/multipage/urls-and-fetching.html) — WHATWG, living. Rank 1. Backs: §3.1 request mode and credentials mode. [^html-fetch]
- [RFC 9112: HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112) — IETF, 2022. Rank 1. Backs: §3.5 persistence and concurrency, §3.6 idle timeouts. [^rfc9112]
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113) — IETF, 2022. Rank 1. Backs: §3.5 `SETTINGS_MAX_CONCURRENT_STREAMS`, one connection per host, §3.6 GOAWAY, §5.2. [^rfc9113]
- [RFC 9114: HTTP/3](https://www.rfc-editor.org/rfc/rfc9114) — IETF, 2022. Rank 1. Backs: §3.5 stream concurrency, at least 100 request streams. [^rfc9114]
- [RFC 9000: QUIC](https://www.rfc-editor.org/rfc/rfc9000) — IETF, 2021. Rank 1. Backs: §3.5 `MAX_STREAMS`, §3.6 idle timeout and PING, §5.2. [^rfc9000]
- [nginx: Module ngx_http_proxy_module](https://nginx.org/en/docs/http/ngx_http_proxy_module.html) — nginx, living. Rank 1. Backs: Summary, §3.6, §5.2, §6.1. [^nginx]
- [Edit attributes for your Application Load Balancer](https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html) — AWS, living. Rank 1. Backs: Summary, §4.3, §5.2, §6.2. [^aws-alb]
- [Error 524: a timeout occurred](https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-524/) — Cloudflare, living. Rank 1. Backs: Summary, §5.2, §6.2. [^cf-524]
- [Node.js: Global objects, Class EventSource](https://nodejs.org/docs/latest-v26.x/api/globals.html) — Node.js project, v26.15.0. Rank 1. Backs: §5.3. [^node-globals]
- [Bun EventSource class (API reference)](https://bun.com/reference/bun/EventSource) — Bun, living. Rank 1. Backs: §5.3. [^bun-es]
- [Server-Sent Events (SSE) with Bun](https://bun.com/guides/http/sse) — Bun, living (site showing v1.4.5). Rank 1. Backs: §4.3, §5.2. [^bun-sse]
- [Using server-sent events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) — MDN, living. Rank 3. Backs: Summary, §3.5, §4.3, §6.5, §6.7. [^mdn-using]
- [EventSource](https://developer.mozilla.org/en-US/docs/Web/API/EventSource) — MDN, living. Rank 3. Backs: §1, §5.3, §6.7. [^mdn-es]
- The `probe-01` block (`probes/probe-01.js` once `run-code-harness.mjs` extracts it) — verify, Node.js 24.22.1 (image `node:24.22.1-alpine`) on Linux 6.18.58.1-microsoft-standard-WSL2, prints `without flag: undefined | parse: events=[first event(id=1); second event(id=); a\nb(id=); ping:x], readyState after end of body 0 | 204: readyState 2, … | drop: readyState 0>2, requests 2, Last-Event-ID ->7`. [^probe-01]
- [Bug 906896: Increase number of permitted EventSource connections](https://bugzilla.mozilla.org/show_bug.cgi?id=906896) — Mozilla Bugzilla, opened 2013. Rank 6. Backs: §6.5 harm and WONTFIX. [^bz-906896]
- [Setting headers for EventSource · Issue #2177 · whatwg/html](https://github.com/whatwg/html/issues/2177) — WHATWG issue tracker, 2016–2026. Rank 6. Backs: §6.6. [^whatwg-2177]
- [Server Sent Events are still not production ready after a decade](https://dev.to/miketalbot/server-sent-events-are-still-not-production-ready-after-a-decade-a-lesson-for-me-a-warning-for-you-2gie) — Mike Talbot, DEV Community, 2020 (updated 2025). Rank 6. Backs: §6.1 incident. [^devto]
- [Reader comments on Server Sent Events are still not production ready after a decade](https://dev.to/miketalbot/server-sent-events-are-still-not-production-ready-after-a-decade-a-lesson-for-me-a-warning-for-you-2gie#comments) — readers, DEV Community. Rank 6. Backs: §6.1 open conflict. [^devto-comments]
- [ideaconnect/nuts issue 105: Transient 503/429 on reconnect permanently stops native EventSource](https://github.com/ideaconnect/nuts/issues/105) — GitHub issue, 2026. Rank 6. Backs: §6.4. [^nuts-105]

## Related

- `web-apis/server-sent-events/sse-servers-and-choosing-deep-dive.md` — the companion doc: resume, fan-out, framework APIs, authentication, `fetch` streaming and choosing a push transport.
- `web-apis/http2-http3-head-of-line-blocking-deep-dive.md` — HTTP/2 and HTTP/3 multiplexing and head-of-line blocking; this doc states only the stream limit as it bears on SSE.
- `javascript/browser/network-requests-in-depth.md` — `EventSource` basics, observed in Chrome 152.
- `deno/web/websockets-sse-and-routing.md` — SSE server and client in Deno 2.9.8, and Deno's runtime support.
- `bun/http-and-networking/bun-serve.md` — Bun's `idleTimeout` and `server.timeout(req, 0)` for SSE.
- `go/standard-library/http-roundtripper-and-reverse-proxy.md` — Go's `ReverseProxy` flushing `text/event-stream` at once.
- `go/best-practices/services-and-operations.md` — a middleware that hides `Flush` from an SSE handler.
