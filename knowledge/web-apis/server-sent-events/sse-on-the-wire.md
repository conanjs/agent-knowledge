---
schema: knowledge-doc/v1
type: concept
topic: web-apis/server-sent-events
status: verified
applies-to: ["Server-Sent Events over HTTP/1.1 (RFC 9112) and HTTP/2 (RFC 9113), HTML Standard (living, read 2026-12-19)", "Node.js 24.22.1 HTTP server; curl 8.7.1"]
last-verified: 2026-12-19
last-updated: 2026-12-19
tags: [sse, server-sent-events, eventsource, http1-1, http2, chunked, transfer-encoding, websocket, upgrade, protocol]
---

# Server-Sent Events on the wire: one ordinary HTTP response, no protocol switch

## Summary
**TL;DR:** Server-Sent Events (SSE) is not a protocol of its own, and nothing switches protocol. The browser sends an ordinary HTTP `GET`; the server answers with an ordinary HTTP response, status `200` and `Content-Type: text/event-stream`, whose body simply does not end until one side closes it. The event lines (`event:`, `id:`, `retry:`, `data:`, an empty line to end each event) are only the text inside that body. Every HTTP version sends the header section before any body byte: in HTTP/1.1 the headers are text lines ended by an empty line and the endless body travels in chunks (`Transfer-Encoding: chunked`); in HTTP/2 the headers are one `HEADERS` frame and the body is `DATA` frames. WebSocket is the protocol that does switch: `101 Switching Protocols`, after which the bytes are no longer HTTP.
**Use this when:** you wonder when an SSE response "becomes a stream", read SSE in curl, DevTools or a packet capture, see `Transfer-Encoding: chunked` and want to know who adds or drops it, or choose between SSE and WebSocket.
**Not this doc:** when `EventSource` reconnects → [eventsource-reconnection.md](eventsource-reconnection.md); proxies cutting idle streams → [sse-proxy-timeouts.md](sse-proxy-timeouts.md); when a NestJS server writes the headers → [nestjs/request-pipeline/sse-handler-lifecycle.md](../../nestjs/request-pipeline/sse-handler-lifecycle.md).

## Problem
SSE is often described as "HTTP first, then the stream". That picture suggests a handshake followed by a second protocol, like WebSocket. It leads to wrong questions: "after which header does it switch?", "can the server send the body first and the headers later?", "why does the proxy show HTTP/2 when the server speaks HTTP/1.1?". The answers come from three layers that are easy to mix up: TCP (the byte pipe), HTTP (how one response is framed), and the event stream format (the text in the body).

## Mental model
**Analogy:** a phone call where someone reads you a letter. TCP is the phone line. HTTP is the letter's layout: first the envelope details (status and headers), then the content. SSE is a letter whose content is a diary, read out one entry at a time and never finished until someone hangs up. `EventSource` is the listener who writes down each entry when its reader pauses (the empty line). WebSocket is different: after the greeting, both people agree to switch to another language for the rest of the call.

**Artifact:** the layers of one SSE response.

```
EventSource (JS)      onmessage / addEventListener('payment', …)   ← one call per event
event stream format   event: payment\n id: 2\n data: {…}\n \n         ← text in the body (HTML Standard)
HTTP message          status + headers, then body                   ← HTTP/1.1: text + chunks
                                                                       HTTP/2:  HEADERS frame + DATA frames
TLS (https)           encrypted records
TCP                   ordered bytes
```

## How it works
1. **An HTTP message is headers, then body.** HTTP/1.1 defines a message as a start line, header lines, an empty line, then an optional body (`HTTP-message = start-line CRLF *( field-line CRLF ) CRLF [ message-body ]`) ✅[^1]. Body bytes cannot come before the headers; a server can only delay the headers by sending nothing.
2. **An endless body is sent in chunks.** When the length is not known in advance, HTTP/1.1 uses the chunked transfer coding: each chunk carries its own size (in hexadecimal), and a last chunk of size `0` ends the body ✅[^1]. Node.js uses chunked encoding by default; setting `Content-Length` turns it off ✅[^6].
3. **Chunks are transport framing, not events.** Transfer codings are applied to the content to form the message body, and the receiver removes them ✅[^1]. The event parser only sees the content, so one chunk may hold half an event or several events.
4. **The body format is the event stream.** The HTML Standard defines it, with MIME type `text/event-stream`, decoded as UTF-8 ✅[^2]. Each line is a field (`event`, `data`, `id`, `retry`) or a comment (a line starting with `:` is ignored); an empty line dispatches the event, and if no `data` was collected, nothing is dispatched ✅[^2].
5. **`EventSource` only accepts a matching response.** Status `200` with `Content-Type: text/event-stream` opens the stream; anything else fails the connection without retry ✅[^2] (details in [eventsource-reconnection.md](eventsource-reconnection.md)).
6. **The end of the body is the end of the stream.** In HTTP/1.1, the `0` chunk; in HTTP/2, a frame carrying the `END_STREAM` flag ✅[^1][^3]. `EventSource` then reconnects after its retry delay ([eventsource-reconnection.md](eventsource-reconnection.md)).
7. **HTTP/2 frames the same response differently.** One `HEADERS` frame (plus optional `CONTINUATION` frames) holds the headers; zero or more `DATA` frames hold the content ✅[^3]. Chunked encoding cannot be used in HTTP/2, and connection-specific headers (`Connection`, `Keep-Alive`, `Transfer-Encoding`, `Upgrade`) must not be sent ✅[^3]. Many SSE responses can share one HTTP/2 connection, each on its own stream ✅[^3].
8. **Each hop has its own HTTP version.** A proxy or CDN that receives HTTP/1.1 chunks from the server and serves the browser over HTTP/2 must drop `Transfer-Encoding` and `Connection` and carry the body as `DATA` frames (point 7). The event text is unchanged. For example, curl 8.7.1 negotiated HTTP/2 with a CDN-fronted site on 2026-12-19 while a local Node.js server answered the same kind of request in HTTP/1.1 ✅[^5]. A Google Cloud Application Load Balancer is one such hop: a backend service with protocol `HTTP` "uses HTTP/1.1 and no TLS" to the backends, and "clients can send requests to the load balancer using HTTP/2" ✅[^8].
9. **WebSocket switches; SSE does not.** A WebSocket client sends `Upgrade: websocket`; the server answers `101 Switching Protocols`, which means "a change in the application protocol being used on this connection" ✅[^4]. After that, the bytes are WebSocket frames, in both directions ✅[^7]. An SSE response never uses `101` or `Upgrade`: it is a `200` HTTP response until its body ends.

## Worked example
A Node.js 24.22.1 server (NestJS 11.2.4 on Fastify 5.12.5) answers an SSE request on `127.0.0.1`; a raw TCP client prints every byte with its arrival time ✅[^5]. The first bytes, 59 ms after the request, split into its parts (a client in another process received them as two reads: the headers alone, then the chunk; how many reads a client gets depends on timing, not on HTTP):

| Bytes | Layer | Meaning |
|---|---|---|
| `HTTP/1.1 200 OK\r\n` | HTTP | Status line |
| `Content-Type: text/event-stream\r\n` … `Transfer-Encoding: chunked\r\n` | HTTP | Header lines |
| `\r\n` | HTTP | Empty line: headers end, body starts |
| `37\r\n` | HTTP/1.1 chunk | Chunk size: hexadecimal 37 = 55 bytes |
| `\n` | Event stream | An empty line with no data: nothing dispatched (the server framework writes it first) |
| `event: connected\nid: 1\nretry: 1000\ndata: {"ok":true}\n\n` | Event stream | One event; the empty line at the end dispatches it |
| `\r\n` | HTTP/1.1 chunk | End of this chunk |

200 ms later a second read brings `2d\r\nevent: payment\nid: 2\ndata: {"blNos":["B1"]}\n\n\r\n` (one more chunk, 0x2d = 45 bytes). When the server completes, the last read is `0\r\n\r\n`: the body ends, so the browser would reconnect.

A refused request on the same server is just another HTTP response: `HTTP/1.1 429 Too Many Requests`, `content-type: application/json`, `content-length: 65`, a JSON body, and no chunks ✅[^5].

## Edge cases
| Case | What happens | Notes |
|---|---|---|
| Server sends headers but no event yet | `EventSource` is open (`readyState` OPEN) but receives nothing | Fine; send a comment line (`: ping`) to keep proxies from timing out ([sse-proxy-timeouts.md](sse-proxy-timeouts.md)) |
| Response has `Content-Length` | The body ends after that many bytes, so the stream ends | Never set a length on an SSE response; Node.js then drops chunked encoding ✅[^6] |
| Several tabs of one site, each with an `EventSource`, over HTTP/1.1 | Clients with a per-server connection limit "might run into trouble" ✅[^2] | Over HTTP/2 the streams share one connection (point 7) |
| A chunk ends in the middle of an event | The parser waits for the rest; nothing is dispatched until the empty line | Point 3 |
| Binary data needed | Not possible as such: the body is decoded as UTF-8 text ✅[^2] | Encode (for example Base64) or use WebSocket |

## Trade-offs
| | SSE | WebSocket |
|---|---|---|
| Protocol on the wire | Ordinary HTTP response, `200`, never switches | `101 Switching Protocols`, then WebSocket frames ✅[^4] |
| Direction | Server to client; the client sends a new HTTP request to talk back | Both directions on one connection ✅[^7] |
| Data | UTF-8 text events ✅[^2] | Text or binary frames |
| Reconnect | Built into `EventSource` | Write it yourself |
| Proxies and CDNs | Treated as a long HTTP response; idle timeouts apply ([sse-proxy-timeouts.md](sse-proxy-timeouts.md)) | Need WebSocket support on every hop |

## Takeaways
- Treat SSE as one long HTTP response: refuse with a normal status before the headers, and expect the stream to end when the body ends.
- `Transfer-Encoding: chunked` and `Connection: keep-alive` belong to one HTTP/1.1 hop; do not expect to see them in the browser when the edge speaks HTTP/2.
- When you need two-way messages or binary data, that is the case for WebSocket; SSE plus normal HTTP requests covers server-to-client notifications.

## Verification status
- Verified: 23 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-19
- Specs read 2026-12-19 (RFC 9112, RFC 9113, RFC 9110, RFC 6455, HTML Standard, Node.js docs); bytes measured 2026-12-19 on a raw socket and with curl 8.7.1.

## References
- [RFC 9112: HTTP/1.1](https://www.rfc-editor.org/rfc/rfc9112.html) — IETF, 2022. Rank 1. Backs: §2.1 message format ("HTTP-message = start-line CRLF *( field-line CRLF ) CRLF [ message-body ]"); §6.1 transfer codings "applied to the content in order to form the message body"; §7.1 chunked transfer coding "enables content streams of unknown size to be transferred as a sequence of length-delimited buffers", `last-chunk = 1*("0")`. [^1]
- [HTML Standard: Server-sent events](https://html.spec.whatwg.org/multipage/server-sent-events.html) — WHATWG, living. Rank 1. Backs: §9.2.5 parsing (MIME type `text/event-stream`); §9.2.6 interpreting ("Streams must be decoded using the UTF-8 decode algorithm", an empty line dispatches, `:` lines are ignored, an empty data buffer dispatches nothing); §9.2.3 processing model (status not 200 or wrong `Content-Type` fails the connection); §9.2.7 authoring notes (clients with "HTTP's per-server connection limitation"). [^2]
- [RFC 9113: HTTP/2](https://www.rfc-editor.org/rfc/rfc9113.html) — IETF, 2022. Rank 1. Backs: §8.1 HEADERS frame then DATA frames, "The last frame in the sequence bears an END_STREAM flag", "The chunked transfer encoding … cannot be used in HTTP/2"; §8.2.2 connection-specific header fields (Connection, Keep-Alive, Transfer-Encoding, Upgrade) must not be generated; §5 streams multiplexed on one connection. [^3]
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110.html) — IETF, 2022. Rank 1. Backs: §15.2.2 "The 101 (Switching Protocols) status code indicates that the server understands and is willing to comply with the client's request, via the Upgrade header field (Section 7.8), for a change in the application protocol being used on this connection." [^4]
- Raw-socket lab [`research/nestjs/sse-wire-lab/`](../../../research/nestjs/sse-wire-lab/README.md), 2026-12-19, plus `curl -w '%{http_version}'` (curl 8.7.1) against a CDN-fronted site, which returned `2`. Backs: Worked example, point 8. [^5]
- [Node.js: HTTP](https://nodejs.org/api/http.html) — Node.js docs, current. Rank 1. Backs: "Sending a 'Content-Length' header will disable the default chunked encoding." [^6]
- [External Application Load Balancer overview: Protocol to the backends](https://cloud.google.com/load-balancing/docs/https) — Google Cloud, living. Rank 1. Backs: "HTTP, which uses HTTP/1.1 and no TLS"; "The backend service protocol doesn't need to match the protocol used by clients to communicate with the load balancer." [^8]
- [RFC 6455: The WebSocket Protocol](https://www.rfc-editor.org/rfc/rfc6455.html) — IETF, 2011. Rank 1. Backs: "The WebSocket Protocol enables two-way communication between a client …"; §1.3 handshake answered with `HTTP/1.1 101 Switching Protocols`. [^7]

## Related
- [sse-protocol-and-transport-deep-dive.md](sse-protocol-and-transport-deep-dive.md) — the format, parser and transport limits across HTTP versions; this doc shows the bytes of one response and why it is not a protocol switch.
- [eventsource-reconnection.md](eventsource-reconnection.md) — what the browser does when the body ends or the response is refused.
- [sse-proxy-timeouts.md](sse-proxy-timeouts.md) — why a proxy cuts an SSE response that stays silent.
- [nestjs/request-pipeline/sse-handler-lifecycle.md](../../nestjs/request-pipeline/sse-handler-lifecycle.md) — when a NestJS server writes the headers and the first event.
- [http2-http3-head-of-line-blocking-deep-dive.md](http2-http3-head-of-line-blocking-deep-dive.md) — how HTTP/2 streams share one TCP connection.
