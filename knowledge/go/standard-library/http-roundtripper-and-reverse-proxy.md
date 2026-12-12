---
schema: knowledge-doc/v1
type: concept
topic: go/standard-library
status: verified
applies-to: ["Go 1.20–1.27 (ReverseProxy.Rewrite: Go ≥ 1.20; ReverseProxy.Director deprecated: Go ≥ 1.26; automatic protocol upgrade proxying: Go ≥ 1.12)"]
last-verified: 2026-12-12
last-updated: 2026-12-12
tags: [go, golang, net-http, roundtripper, httptrace, httputil, reverse-proxy, middleware, sse, websocket, security]
ranked-sources: true
---

# HTTP client middleware (RoundTripper), httptrace, and ReverseProxy

## Summary
**TL;DR:** Outbound HTTP middleware in Go wraps `http.RoundTripper` rather than `http.Handler`, following a strict contract: never mutate the incoming `*http.Request` without `req.Clone(req.Context())`, never turn HTTP error status codes into Go errors, and always close `req.Body` on every path. For request-level connection timing, `net/http/httptrace.WithClientTrace` composes lifecycle hooks on `context.Context`. For reverse proxying, `net/http/httputil.ReverseProxy` should use `Rewrite` (Go 1.20+) instead of `Director` (deprecated in Go 1.26) because `Rewrite` strips hop-by-hop and inbound `X-Forwarded-*` headers *before* user code runs, preventing header-smuggling and IP-spoofing vulnerabilities.
**Use this when:** adding auth, logging, metrics, or tracing middleware to an `http.Client`, instrumenting DNS/TLS/TTFB timings with `httptrace`, or building an HTTP/SSE/WebSocket reverse proxy with `httputil.ReverseProxy`.
**Not this doc:** server handlers, `ServeMux`, timeouts, `http.Client.Timeout`, and graceful `Shutdown` → `go/standard-library/net-http.md`; shared `http.Transport`, `DefaultTransport.Clone()`, connection draining, and retries → `go/best-practices/services-and-operations.md` (`GB-O1`–`GB-O4`, `GB-O8`).

## Problem
Developers familiar with server-side `func(http.Handler) http.Handler` middleware frequently break `net/http` invariants when writing client middleware or reverse proxies: mutating `req.Header` in place triggers data races during retries or transport reads; converting HTTP 500 into a non-nil `RoundTrip` error breaks callers expecting a response; and using legacy `ReverseProxy.Director` lets an untrusted client inject `X-Forwarded-For` headers or abuse the `Connection` header to strip proxy-added headers before they reach the backend.

## Mental model
**Analogy:** On the client side, `http.Client` is the travel coordinator (handling redirects, cookies, and overall timeouts), while `http.RoundTripper` is the courier executing one single trip without judging what is inside the reply envelope; wrapping a `RoundTripper` puts a customs desk in front of the courier that must photocopy the manifest (`req.Clone`) before stamping it. `httptrace` attaches a stopwatch to each leg of the courier's trip (DNS, connect, TLS, first byte). `ReverseProxy` is a border gateway standing between inbound clients and internal backends: `Rewrite` cleans untrusted stamps off the envelope *before* the gateway writes trusted routing stamps onto the outbound copy.

**Artifact:** Composing a `RoundTripper` wrapper, `httptrace`, and a `Rewrite`-based `ReverseProxy` ✅[^rt-pkg] ✅[^trace-pkg] ✅[^rp-pkg]:
```go
// 1. Safe client middleware: clone before mutating headers.
type authTransport struct {
	base  http.RoundTripper
	token string
}

func (t *authTransport) RoundTrip(req *http.Request) (*http.Response, error) {
	clone := req.Clone(req.Context())
	clone.Header.Set("Authorization", "Bearer "+t.token)
	base := t.base
	if base == nil {
		base = http.DefaultTransport
	}
	return base.RoundTrip(clone)
}

// 2. Safe ReverseProxy using Rewrite (Go 1.20+; Director deprecated in Go 1.26).
proxy := &httputil.ReverseProxy{
	Rewrite: func(r *httputil.ProxyRequest) {
		r.SetURL(backendURL)  // sets scheme/host/path and clears Out.Host
		r.SetXForwarded()     // sets X-Forwarded-{For,Host,Proto} safely
	},
	// -1 flushes after every write for ordinary responses. SSE (text/event-stream)
	// and ContentLength == -1 responses are flushed immediately whatever this says.
	FlushInterval: -1,
}
```

## How it works
1. **The `http.RoundTripper` contract.** Every `RoundTripper` implements `RoundTrip(*http.Request) (*http.Response, error)` and must obey five documented rules ✅[^rt-pkg]:
   - Safe for concurrent use by multiple goroutines.
   - **Never modify the input `*http.Request`** (other than consuming and closing `req.Body`), because the transport may read request fields concurrently and callers retain ownership until `resp.Body.Close()`. Always call `req.Clone(req.Context())` before adding or editing headers.
   - **Do not interpret HTTP status codes:** return `err == nil` whenever an HTTP response was obtained, even for `4xx`/`5xx`; reserve non-nil errors for transport failures to obtain a response.
   - **Always close `req.Body`** on every return path (including errors); if a middleware short-circuits without calling `base.RoundTrip`, close `req.Body` if non-nil.
   - Require `req.URL` and `req.Header` to be initialized before calling `RoundTrip`.
2. **Request lifecycle hooks with `net/http/httptrace`.** Attach a `*httptrace.ClientTrace` to a request's context with `httptrace.WithClientTrace(ctx, trace)` ✅[^trace-pkg]; a `nil` trace panics with `nil trace` ✅[^trace-src]. If `ctx` already carries a trace, `WithClientTrace` **composes** them rather than replacing — the new trace's hooks run first, followed by the parent's ✅[^trace-pkg]. Key hooks include `GetConn`, `GotConn` (exposing `Reused`, `WasIdle`, `IdleTime`), `DNSStart`/`DNSDone`, `ConnectStart`/`ConnectDone` (which may fire multiple times under dual-stack Happy Eyeballs), `TLSHandshakeStart`/`TLSHandshakeDone`, and `GotFirstResponseByte` (time to first byte) ✅[^trace-pkg]. Because hooks may run concurrently on multiple goroutines, protect shared state inside callbacks with atomics or a mutex ✅[^trace-pkg].
3. **Why `ReverseProxy.Rewrite` replaced `Director`.** Go 1.20 added `Rewrite func(*ProxyRequest)` ✅[^go120], and Go 1.26 deprecated `Director func(*http.Request)` ✅[^go126] because `Director` had two unfixable security flaws ✅[^rp-pkg]:
   - Under `Director`, `ReverseProxy` strips hop-by-hop headers (including any header named by the client's `Connection` header) *after* `Director` executes, allowing an attacker to delete headers that `Director` just added.
   - Under `Director`, inbound `X-Forwarded-For` headers were preserved and appended to by default, enabling client IP spoofing unless manually cleared.
4. **How `ProxyRequest` and `Rewrite` work.** `ProxyRequest` separates `In` (the unmodified inbound request) from `Out` (the outbound shallow clone) ✅[^pr-pkg]. **Before** `Rewrite` runs, `ReverseProxy` strips hop-by-hop headers (`Connection`, `Proxy-Connection`, `Keep-Alive`, `Proxy-Authenticate`, `Proxy-Authorization`, `Te`, `Trailer`, `Transfer-Encoding`, `Upgrade`, plus headers listed in `Connection`) and deletes inbound `Forwarded`, `X-Forwarded`, `X-Forwarded-For`, `X-Forwarded-Host`, and `X-Forwarded-Proto` from `Out` ✅[^rp-pkg] ✅[^pr-pkg]. Inside `Rewrite`:
   - `r.SetURL(target)` rewrites `Out.URL` (scheme, host, path, query) and sets `Out.Host = ""` so the backend receives the target host; to preserve the original client `Host`, explicitly set `r.Out.Host = r.In.Host` after `SetURL` ✅[^pr-pkg].
   - `r.SetXForwarded()` writes `X-Forwarded-For` (from `r.In.RemoteAddr`), `X-Forwarded-Host`, and `X-Forwarded-Proto` ✅[^pr-pkg]. Only when sitting behind a **trusted** upstream proxy should you preserve the prior chain by copying `r.Out.Header["X-Forwarded-For"] = r.In.Header["X-Forwarded-For"]` before calling `r.SetXForwarded()` ✅[^pr-pkg].
5. **Streaming, response modification, errors, and WebSockets.**
   - `FlushInterval`: `0` disables periodic flushing and a **negative value (`-1`)** flushes after every write ✅[^rp-pkg]. `FlushInterval` is **ignored** for responses `ReverseProxy` recognizes as streaming and for `ContentLength == -1`; those are flushed immediately anyway ✅[^rp-pkg]. In the Go 1.27.4 source, "streaming" means a `text/event-stream` Content-Type, so Server-Sent Events (SSE) stream without any `FlushInterval` setting ✅[^rp-src]. Set `FlushInterval` only for other responses that must reach the client before the body ends.
   - `ModifyResponse func(*http.Response) error`: inspects or rewrites backend responses (hop-by-hop headers already removed); returning a non-nil error delegates to `ErrorHandler` ✅[^rp-pkg].
   - `ErrorHandler`: handles backend round-trip and `ModifyResponse` errors; the default logs the error and writes `502 Bad Gateway` ✅[^rp-pkg].
   - **WebSockets / protocol upgrades (Go 1.12+):** when a client sends `Connection: Upgrade` + `Upgrade: <proto>` and the backend answers `101 Switching Protocols` with a matching protocol, `ReverseProxy` hijacks the client connection (`http.Hijacker`) and copies raw bytes bidirectionally ✅[^go112] ✅[^rp-pkg].

## Worked example
Tracing a single proxied request through a custom `RoundTripper` and `ReverseProxy`:
Steps 1–3 and the client-side trace in step 4 were run in the lab (values below); step 5 follows the documented contract and was not run.

1. Client sends `GET /` with a spoofed `X-Forwarded-For: 1.2.3.4` and `Connection: X-Internal-Auth` to the gateway.
2. `ReverseProxy` strips hop-by-hop headers (including `Connection` and `X-Internal-Auth`) and deletes inbound `X-Forwarded-For` from `r.Out` *before* calling `Rewrite` ✅[^rp-pkg].
3. `Rewrite` calls `r.SetURL(backendURL)`, `r.SetXForwarded()` (setting `X-Forwarded-For` strictly to the real `r.In.RemoteAddr`), and sets `r.Out.Header.Set("X-Internal-Auth", "trusted")` — which the client's `Connection` header can no longer strip ✅[^pr-pkg]. The backend saw `xff="127.0.0.1" auth="trusted"` ✅[^lab].
4. An outbound `RoundTripper` like the artifact's `authTransport` (wrapping `http.DefaultTransport.(*http.Transport).Clone()`) clones the request and sets its header only on the clone ✅[^rt-pkg]; it does not attach any `httptrace` hooks. Timing comes from the caller, which puts a `ClientTrace` on the request context with `WithClientTrace` ✅[^trace-pkg]. In the lab this ran on an `http.Client` (not behind the proxy) with a transport that set `X-Client-Auth: rt-ok`: two sequential requests saw `reused=[false true]` in `GotConn` ✅[^lab].
5. If the backend replies with `Content-Type: text/event-stream`, `ReverseProxy` flushes each write to the client immediately, whatever `FlushInterval` is ✅[^rp-pkg] ✅[^rp-src].

In the offline Go 1.27.4 lab (`research/go/go-expansion-2026-12-12/`) sending a hostile request with `X-Forwarded-For: 1.2.3.4` and `Connection: X-Internal-Auth` ✅[^lab] — observed outcomes:
- `ReverseProxy` with `Rewrite` (`SetURL` + `SetXForwarded` + setting `X-Internal-Auth: trusted`) delivered `xff="127.0.0.1" auth="trusted"` to the backend — stripping the spoofed IP and preserving the proxy-added header.
- Legacy `ReverseProxy` with `Director` delivered `xff="1.2.3.4, 127.0.0.1" auth=""` — leaking the spoofed IP and allowing the client's `Connection` header to delete `X-Internal-Auth`.
- Setting both `Rewrite` and `Director` did not panic; it logged `http: proxy error: ReverseProxy must have exactly one of Director or Rewrite set` and returned `502`.
- Composing a parent and child `httptrace.ClientTrace` across two requests on a `RoundTripper` that clones `req` left `req.Header.Get("X-Client-Auth")` empty on the caller's request while delivering `clientAuth="rt-ok"` to the backend, fired hooks in `[child parent child parent]` order with `reused=[false true]`, and `WithClientTrace(ctx, nil)` panicked with `nil trace`.

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Setting both `ReverseProxy.Director` and `ReverseProxy.Rewrite` | No panic: each request logs `http: proxy error: ReverseProxy must have exactly one of Director or Rewrite set` and gets `502` (Go 1.27.4 lab) ✅[^lab] | At most one of `Rewrite` or `Director` may be set ✅[^rp-pkg] |
| Middleware mutates `req.Header.Set(...)` without `req.Clone` | Data race under retries or concurrent transport reads | `RoundTrip` contract forbids modifying the incoming `*http.Request` ✅[^rt-pkg] |
| Short-circuiting `RoundTripper` returns a synthetic response without closing `req.Body` | Caller's body resource leaks | `RoundTrip` must always close `req.Body` on every path, including errors ✅[^rt-pkg] |
| `httptrace.WithClientTrace(ctx, nil)` | Runtime panic `nil trace` | `WithClientTrace` checks for a nil `*ClientTrace` and panics ✅[^trace-src] |
| Backend behind `ReverseProxy` expects the original client `Host` header | Receives the backend's own host instead | `ProxyRequest.SetURL` clears `Out.Host = ""`; explicitly set `r.Out.Host = r.In.Host` after `SetURL` if needed ✅[^pr-pkg] |
| Proxy sits behind a trusted CDN/LB and calls only `r.SetXForwarded()` | Upstream client IPs from the CDN are discarded | `ReverseProxy` strips inbound `X-Forwarded-For` before `Rewrite`; explicitly copy `r.In.Header["X-Forwarded-For"]` before `SetXForwarded()` only when the upstream proxy is trusted ✅[^pr-pkg] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `http.RoundTripper` middleware vs. helper wrapper around `http.Client.Do` | Works transparently with any code accepting `*http.Client` (SDKs, `ReverseProxy`, retries) ✅[^rt-pkg] | Must respect the strict `RoundTrip` contract (clone request, never interpret status codes as errors, always close body) |
| `ReverseProxy.Rewrite` vs. legacy `Director` | Closes hop-by-hop stripping and `X-Forwarded-*` spoofing holes by design ✅[^rp-pkg] ✅[^pr-pkg] | Requires Go ≥ 1.20 and explicitly preserving `Host` or trusted `X-Forwarded-For` chains when desired |
| `FlushInterval: -1` vs. positive interval (e.g., `100ms`) | Every write reaches the client at once, also for responses `ReverseProxy` does not treat as streaming (a known `Content-Length`, not `text/event-stream`) ✅[^rp-pkg] | More flushes for chatty responses if applied globally; it changes nothing for SSE or `ContentLength == -1` responses, which are flushed immediately anyway ✅[^rp-pkg] |

## Takeaways
- Always call `req.Clone(req.Context())` before mutating headers in an `http.RoundTripper`, return `err == nil` on HTTP error status codes, and close `req.Body` on short-circuit/error paths. [rule-candidate]
- Use `httputil.ReverseProxy.Rewrite` (`SetURL` + `SetXForwarded`), never deprecated `Director`, so hop-by-hop and spoofed `X-Forwarded-*` headers are stripped before your code runs. [rule-candidate]
- Copy `r.In.Header["X-Forwarded-For"]` before `r.SetXForwarded()` only when the immediate upstream proxy is trusted. [rule-candidate]
- Protect shared state inside `httptrace.ClientTrace` callbacks with synchronization because transport hooks can fire concurrently across goroutines.

## Verification status
- Verified: 46 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-12

## References
- `go/lab-setup.md` — offline Go 1.27.4 lab (`golang:1.27.4`, `linux/amd64`, `--network none`, 2026-12-12). Programs and captured output: `research/go/go-expansion-2026-12-12/out/run.txt`. [^lab]
- [Package net/http: RoundTripper](https://pkg.go.dev/net/http#RoundTripper) — Go team, Go 1.27. Rank 1. Backs: Mental model, How it works 1, Worked example, Edge cases, Trade-offs. [^rt-pkg]
- [Package net/http/httptrace](https://pkg.go.dev/net/http/httptrace) — Go team, Go 1.27. Rank 1. Backs: Mental model, How it works 2, Worked example, Edge cases. [^trace-pkg]
- [Package net/http/httputil: ReverseProxy](https://pkg.go.dev/net/http/httputil#ReverseProxy) — Go team, Go 1.27. Rank 1. Backs: Mental model, How it works 3–5, Worked example, Edge cases, Trade-offs. [^rp-pkg]
- [net/http/httputil/reverseproxy.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/net/http/httputil/reverseproxy.go) — Go team, 2026. Rank 1. Backs: How it works 5, Worked example (`flushInterval` treats `text/event-stream` as streaming). [^rp-src]
- [net/http/httptrace/trace.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/net/http/httptrace/trace.go) — Go team, 2026. Rank 1. Backs: How it works 2, Edge cases (`WithClientTrace` panics on `nil`). [^trace-src]
- [Package net/http/httputil: ProxyRequest](https://pkg.go.dev/net/http/httputil#ProxyRequest) — Go team, Go 1.27. Rank 1. Backs: How it works 4, Worked example, Edge cases, Trade-offs. [^pr-pkg]
- [Go 1.12 Release Notes](https://go.dev/doc/go1.12) — Go team, 2019. Rank 1. Backs: How it works 5 (automatic WebSocket / protocol upgrade proxying). [^go112]
- [Go 1.20 Release Notes](https://go.dev/doc/go1.20) — Go team, 2023. Rank 1. Backs: How it works 3 (`ReverseProxy.Rewrite`). [^go120]
- [Go 1.26 Release Notes](https://go.dev/doc/go1.26) — Go team, 2026. Rank 1. Backs: How it works 3 (`ReverseProxy.Director` deprecation). [^go126]

## Related
- `go/standard-library/net-http.md` — `http.Handler`, `ServeMux`, timeouts, and `Shutdown`.
- `go/best-practices/services-and-operations.md` — sharing one `Transport` (`GB-O1`), `DefaultTransport.Clone()` (`GB-O3`), and `ResponseWriter.Unwrap` (`GB-O11`).
- `go/best-practices/security.md` — `MaxBytesReader` (`GB-X7`) and `CrossOriginProtection` (`GB-X8`).
