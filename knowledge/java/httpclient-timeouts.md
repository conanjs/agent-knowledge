---
schema: deep-dive/v1
topic: java
status: verified
applies-to: ["Eclipse Temurin 25.0.5.1+2 (eclipse-temurin:25-jdk pinned by digest) on Docker Desktop 29.9.2, linux/amd64", "java.net.http.HttpClient, JDK 11 to 25 API"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: java/decision-map.md, on: 2026-12-04 }
tags: [httpclient, timeouts, java.net.http, http, jdk-25]
---

# java.net.http.HttpClient timeouts: what each one bounds

## Summary
**TL;DR:** `HttpClient` has two timeouts and neither is set by default. `connectTimeout` (on the client) bounds only opening a new connection; `timeout` (on each request) bounded the wait for the response headers in the lab, not the body: a 1-second request timeout let a 3-second body finish with status 200. Neither stops the work on the server. ✅[^h1][^h4][^h3]

**Use this when:** adding timeouts to an outgoing HTTP call made with `java.net.http.HttpClient`, or when a call that "has a timeout" still takes far longer.

**Depth:** the defaults; connect timeout against an unreachable address; request timeout against a slow server, a slow body and no timeout; what the server did after the client gave up. One run each on Temurin 25 in a container.

**Abbreviations.** HTTP: Hypertext Transfer Protocol. API: application programming interface. JDK: Java Development Kit.

## 1. Mental model

**Analogy:** calling a restaurant. `connectTimeout` is how long you let the phone ring before someone picks up. The request `timeout` is how long you wait, once connected, for them to start answering. Neither limits how long they take to read out the full menu, and hanging up does not stop the kitchen.

| Timeout | Set on | Default | Bounds | Exception |
|---|---|---|---|---|
| `connectTimeout(Duration)` | `HttpClient.Builder` | none: `connectTimeout()` returned `Optional.empty` ✅[^h1] | establishing a **new** connection; no effect when a pooled connection is reused ✅[^cb] | `HttpConnectTimeoutException` ✅[^cb] |
| `timeout(Duration)` | `HttpRequest.Builder` | none: `timeout()` returned `Optional.empty`; not setting it is the same as an infinite duration ✅[^h1][^rb] | receiving the response ✅[^rb]; in the lab, the headers (§3) | `HttpTimeoutException` ✅[^rb] |

## 2. Connect timeout

`connectTimeout(500 ms)` to `10.255.255.1:80`, an address nothing answered on: `java.net.http.HttpConnectTimeoutException: HTTP connect timed out` after 552 ms. ✅[^h2] The lab did not measure a connect without `connectTimeout`.

## 3. Request timeout

| Server behaviour | Request timeout | Result | File |
|---|---|---|---|
| works 3 s, then sends headers and body | 500 ms | `HttpTimeoutException: request timed out` after 521 ms | ✅[^h3] |
| sends headers at once, then 10 body bytes 300 ms apart (about 3 s) | 1000 ms | `status=200 body=xxxxxxxxxx` after 3259 ms: **no timeout** | ✅[^h4] |
| works 3 s | none | `status=200` after 3228 ms | ✅[^h5] |

The API says the exception comes "if the response is not received within the specified timeout". ✅[^rb] The second row shows that, with `BodyHandlers.ofString()`, a response whose headers arrived in time was not cut off while its body trickled in. To bound the whole call, add a deadline around it, for example `sendAsync(...).orTimeout(...)` or `get(timeout)` on the future; what those do and do not stop is in [async timeouts and cancellation](async-timeouts-and-cancellation.md).

## 4. The server keeps working

In the first row of §3, the client gave up at 521 ms, yet the server's handler logged `handler finished its 3 s of work` at t=3306 ms and `response written` at t=3339 ms. ✅[^h3] A client timeout ends the client's wait only; a non-idempotent request (a POST that creates an order) may still have taken effect.

## 5. Review checklist

1. Is `connectTimeout` set on every shared `HttpClient`?
2. Does every request set `timeout`?
3. Can the body be large or slow? Then add an overall deadline as well (§3).
4. After a timeout, is the request safe to retry (§4)?

## References
- [HttpClient.Builder](https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpClient.Builder.html) — Oracle, Java SE 25 API. Backs: §1 `connectTimeout` scope and exception. [^cb]
- [HttpRequest.Builder](https://docs.oracle.com/en/java/javase/25/docs/api/java.net.http/java/net/http/HttpRequest.Builder.html) — Oracle, Java SE 25 API. Backs: §1 `timeout`, default infinite; §3. [^rb]
- [Lab README](../../research/java/lookup-branches-2026-12-04/README.md) — `research/java/lookup-branches-2026-12-04/`: `httpclient/HttpTimeouts.java`, `run.sh`, `sources.md`; `eclipse-temurin:25-jdk@sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` (Temurin 25.0.5.1+2), 2026-12-04.
- [out/h1-defaults.txt](../../research/java/lookup-branches-2026-12-04/out/h1-defaults.txt) — defaults. [^h1]
- [out/h2-connect-timeout.txt](../../research/java/lookup-branches-2026-12-04/out/h2-connect-timeout.txt) — connect timeout. [^h2]
- [out/h3-request-timeout.txt](../../research/java/lookup-branches-2026-12-04/out/h3-request-timeout.txt) — request timeout, slow server. [^h3]
- [out/h4-slow-body.txt](../../research/java/lookup-branches-2026-12-04/out/h4-slow-body.txt) — request timeout, slow body. [^h4]
- [out/h5-no-timeout.txt](../../research/java/lookup-branches-2026-12-04/out/h5-no-timeout.txt) — no timeout. [^h5]

## Related
- [Java decision map](decision-map.md): where this branch sits.
- [Async timeouts and cancellation](async-timeouts-and-cancellation.md): `orTimeout`, `get(timeout)` and what they stop.
- [TLS trust and handshakes](tls-trust-and-handshakes.md): handshake failures on the same client.
