---
schema: knowledge-doc/v1
type: reference
topic: go/best-practices
status: verified
applies-to: ["Go 1.27 (go1.27.4, go line 1.27.4), lab of 2026-12-01, linux/arm64 in the golang:1.27.4 image", "VCS (version control system) version stamping in go build: Go ≥ 1.24; container-aware GOMAXPROCS: Go ≥ 1.25 with go line ≥ 1.25; client drain of unread HTTP/1 response bodies on Close: Go ≥ 1.27", "Docker CPU and memory limits through cgroup v2", "review re-run 2026-12-02: golang:1.27.4, linux/amd64 container on an Intel i7-10750H, shared host; goroutine counts and shutdown order only"]
last-verified: 2026-12-02
last-updated: 2026-12-02
tags: [go, golang, best-practices, services, net-http, http-client, transport, connection-reuse, pprof, expvar, readiness, graceful-shutdown, retries, backoff, buildinfo, gomemlimit, gomaxprocs, responsecontroller, timeouts]
ranked-sources: true
---

# Go best practices: services and operations

## Summary
**TL;DR:** Twelve practices for Go programs that run as long-lived network services, each run in Go 1.27.4. A new `http.Transport` per request opened 100 connections and left 300 goroutines behind for 100 requests (200 in the client, 100 in the in-process test server), where one shared client used 1 connection ✅[^lab] ✅[^rerun]; importing `net/http/pprof` and `expvar` on the public `DefaultServeMux` served the process's command line, secret included, to anyone ✅[^lab]; and closing the database before `Server.Shutdown` turned an in-flight request into a 500 ✅[^lab].
**Use this when:** you write or review an HTTP service or client in Go: connection reuse, debug endpoints, health checks, shutdown, retries, version reporting, container limits, middleware and handler time limits.
**Not this doc:** server timeouts, `http.DefaultClient`, closing bodies, request contexts and the `Shutdown` API → `go/standard-library/net-http.md`; signals and `NotifyContext` → `go/standard-library/command-line-programs.md`; logging → `go/standard-library/log-and-slog.md`; container-aware `GOMAXPROCS` and `GOMEMLIMIT` measured → `go/runtime/scheduler-and-goroutine-stacks.md` and `go/runtime/memory-allocation-and-gc.md`; probe semantics → `kubernetes/workloads/pod-lifecycle-and-probes.md`; request-size limits and cross-origin protection → `go/best-practices/security.md`.

## Scope
The catalog covers twelve practices, `GB-O1` to `GB-O12`. Each lab ran on 2026-12-01 in the `golang:1.27.4` image (Go 1.27.4, linux/arm64, `go 1.27.4` in `go.mod`), most of them three times with the same result; a client and an `httptest` or real server ran in the same container and counted connections, reused connections (`httptrace`), goroutines and response codes ✅[^lab]. Timings in the timelines are wall-clock milliseconds from one busy machine; the order of events is the result.

How to read the **Applies** column: `always` (the better form is as clear as the other: use it by default), `service` (only in long-running programs), `hot path` (only for code that runs per request at high rates), `check version` (the answer depends on the Go version or the `go` line).

| Term | Plain meaning | Everyday comparison |
|---|---|---|
| Transport | The part of `net/http` that opens, caches and reuses TCP and TLS connections | A taxi company keeping cars waiting at the rank |
| Keep-alive connection | A TCP connection reused for several HTTP requests | Keeping the phone line open for the next question |
| Idle connection pool | Connections the Transport keeps open for later requests, limited per host | Cars parked at the rank between fares |
| TIME-WAIT | The state a closed TCP connection stays in for a while on the side that closed it | A hotel room being cleaned before the next guest |
| Readiness | "Send me traffic", as opposed to liveness, "I am not stuck" | The shop's open sign, as opposed to the lights being on |
| Idempotent | Repeating the request has the same effect as sending it once | Pressing a lift button twice |
| Jitter | A random part of a retry wait, so clients do not retry in lockstep | Customers arriving at random rather than all at the bell |

**Already covered elsewhere** (not repeated as rows):

| Practice | Where it is explained |
|---|---|
| Set `ReadHeaderTimeout`, `IdleTimeout` and a fitting `WriteTimeout` | `go/standard-library/net-http.md` |
| Never call other services with `http.DefaultClient` or `http.Get`; set a client `Timeout` or a request deadline | `go/standard-library/net-http.md` |
| `defer resp.Body.Close()` and read the body to the end | `go/standard-library/net-http.md` (`GB-O2` adds when reuse fails) |
| `srv.Shutdown(ctx)` with a deadline; `http.ErrServerClosed` is normal | `go/standard-library/net-http.md` |
| Pass `r.Context()` to downstream calls | `go/standard-library/net-http.md` |
| Start `main` with `signal.NotifyContext(…, SIGTERM)`; `os.Exit` only in `main` | `go/standard-library/command-line-programs.md` |
| One slog logger with `SetDefault`, request loggers built with `With` | `go/standard-library/log-and-slog.md` |
| One `*sql.DB` per database, `db.Stats()` as metrics | `go/standard-library/database-sql.md` |
| Stamp versions with `-ldflags "-X main.version=…"` | `go/tooling/go-command-and-build-reference.md` |

## Catalog
| Id | Situation in the code | Practice | Applies | Evidence |
|---|---|---|---|---|
| `GB-O1` | `&http.Transport{}` or `DefaultTransport.Clone()` created inside a request function | One `http.Client` with one `Transport` per process (or per upstream), shared by all goroutines | always | 100 requests: 1 connection with a shared client; 100 connections and 300 extra goroutines (200 client, 100 in-process test server) with a Transport per request ✅[^lab] ✅[^rerun] |
| `GB-O2` | `resp.Body.Close()` without reading, or a capped drain, on large or streamed responses | Read to EOF (or `io.Copy(io.Discard, …)`) before `Close` when you want the connection back | check version | 1 MiB body closed unread or drained to 64 KiB: 20 new connections in 20 requests; fully drained: 1 ✅[^lab] |
| `GB-O3` | A custom transport written as `&http.Transport{…}` | Start from `http.DefaultTransport.(*http.Transport).Clone()` and change fields | always | `&http.Transport{}` had no proxy, no dial or TLS timeouts and no HTTP/2 attempt; the clone kept all of them and reached a host only the proxy could ✅[^lab] |
| `GB-O4` | Fan-out of many concurrent requests to one host with the default Transport | Raise `MaxIdleConnsPerHost` to the expected concurrency | service | 50 concurrent requests × 5 rounds: 242 connections and 240 TIME-WAIT sockets with the default of 2; 50 and 0 with 50 ✅[^lab] |
| `GB-O5` | `import _ "net/http/pprof"` or `_ "expvar"` in a server that listens on `DefaultServeMux` | Serve the public API on your own `ServeMux`; mount pprof and expvar on a separate listener bound to `127.0.0.1` | always | On `DefaultServeMux`, `/debug/pprof/cmdline` and `/debug/vars` returned the command line with its secret; on an own mux both returned 404 ✅[^lab] |
| `GB-O6` | One `/health` endpoint, and shutdown that stops listening at once on `SIGTERM` | Separate liveness and readiness; on `SIGTERM` turn readiness to 503, keep serving for a grace period, then `Shutdown` | service | Readiness answered 503 from the first probe after `SIGTERM` while liveness stayed 200; the in-flight request finished with 200 and new ones were refused after `Shutdown` ✅[^lab] |
| `GB-O7` | Deferred `db.Close()` that runs before the server has drained | Shut down in reverse order of start-up: server first, then its dependencies | service | Closing the database first: the in-flight request failed with `sql: database is closed` and a 500; server first: 200 ✅[^lab] |
| `GB-O8` | A retry loop around any request, with fixed sleeps | Retry only idempotent requests or requests the server can deduplicate, with capped exponential backoff and full jitter, inside the caller's deadline | service | A `POST` without a deduplication key was sent once; `GET`, `PUT` and a keyed `POST` succeeded on the third attempt; a retry that would pass the deadline was not started ✅[^lab] |
| `GB-O9` | A hand-maintained version string, or none, in logs and `/version` | Read `runtime/debug.ReadBuildInfo()` at start-up and log the module version, `vcs.revision` and `vcs.modified` | check version | `go build` at tag `v1.2.3` reported `v1.2.3`, an edit `v1.2.3+dirty`, one commit later a pseudo-version; `go run` reported `(devel)` ✅[^lab] |
| `GB-O10` | A Go service in a container with a memory limit and no `GOMEMLIMIT` | Set `GOMEMLIMIT` (about 90% of the container limit) and log the effective `GOMAXPROCS` and memory limit at start-up | service | Under `--cpus=2 --memory=256m`, `GOMAXPROCS` was 2 but the memory limit stayed unlimited until `GOMEMLIMIT` was set or derived ✅[^lab] |
| `GB-O11` | Middleware that wraps `http.ResponseWriter` (status recording, metrics) | Give the wrapper an `Unwrap() http.ResponseWriter` method, and flush through `http.NewResponseController` | always | Without `Unwrap`, `Flush` returned `feature not supported` and the first streamed event arrived after 400 ms instead of at once ✅[^lab] |
| `GB-O12` | `Server.WriteTimeout` relied on to stop slow handlers | Bound handler work with a request-context deadline (`http.TimeoutHandler` or middleware), and keep `WriteTimeout` as the outer limit | service | With `WriteTimeout` = 100 ms, a 500 ms handler ran to the end and the client got `EOF`; with a 100 ms context deadline the handler stopped at 100 ms and the client got a 503 ✅[^lab] |

## Lookup notes

### `GB-O1` One client and one Transport per process
**Prefer:**
```go
var api = &http.Client{
	Timeout:   5 * time.Second,
	Transport: newTransport(), // built once at start-up
}
```
**Avoid:** `client := &http.Client{Transport: &http.Transport{}}` inside a handler or a call helper.
**Why:** the Transport caches connections, so Transports and Clients should be reused instead of created as needed; both are safe for concurrent use ✅[^http-pkg].
**Evidence:** 100 sequential GETs, three runs each: a shared client opened 1 connection; a new `http.Client{}` per request also 1, because a nil `Transport` means the shared `DefaultTransport`; a new `&http.Transport{}` or `DefaultTransport.Clone()` per request opened 100 connections, all still open after the loop, and added 300 goroutines ✅[^lab]: 200 of them in the client, a read and a write goroutine per open connection ✅[^transport-src], and 100 in the `httptest` server running in the same process; a client-only process added 200 ✅[^rerun].
**Exceptions:** a few calls in a short-lived command; clients for different upstreams with different settings (one each, still created once).
**Check it:** `runtime.NumGoroutine()` or the goroutine profile grows with request count; search for `http.Transport{` and `.Clone()` outside initialization code.
**Mechanism:** `go/standard-library/net-http.md`.

### `GB-O2` Drain a body you want the connection back from
**Prefer:**
```go
defer func() {
	io.Copy(io.Discard, io.LimitReader(resp.Body, maxDrain)) // maxDrain ≥ the bodies you expect
	resp.Body.Close()
}()
```
**Why:** if the body is not both read to EOF and closed, the Transport may not be able to reuse the connection; since Go 1.27, closing an HTTP/1 body makes the Transport read the rest itself, asynchronously, up to a conservative limit ✅[^http-pkg] ✅[^go127]. In the go1.27.4 source that limit is 256 KiB read within 50 ms, and a body whose `Content-Length` is above 256 KiB is not drained at all ✅[^transport-src]; the Go 1.27 release notes list the drain as new, so before Go 1.27 `Close` did not drain ✅[^go127]; in the go1.26.11 source a body closed before `EOF` takes its connection out of reuse, so only a body read to EOF gave its connection back ✅[^transport-src-126]. The table below ran on Go 1.27.4.
**Evidence:** 20 sequential GETs per row, three runs ✅[^lab]:

| Body | Close unread | Drain to EOF | Drain at most 64 KiB |
|---|---|---|---|
| 10 KiB, `Content-Length` | 1 to 2 new connections | 1 | 1 |
| 10 KiB, chunked | 1 to 2 | 1 | 1 |
| 1 MiB | 20 | 1 | 20 |
| 2 KiB, second half 200 ms late | 20 | 1 | 1 |

**Exceptions:** a body you abandon on purpose because it is huge or the server is misbehaving: closing it unread is right, and costs one connection.
**Check it:** `httptrace.ClientTrace{GotConn: …}` reports `Reused`; a rising connection count on the server.
**Mechanism:** `go/standard-library/net-http.md`.

### `GB-O3` Build custom transports from `DefaultTransport.Clone()`
**Prefer:**
```go
func newTransport() *http.Transport {
	t := http.DefaultTransport.(*http.Transport).Clone()
	t.MaxIdleConnsPerHost = 32
	return t
}
```
**Why:** `DefaultTransport` uses the proxies named by `HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY` and sets dial, TLS-handshake and expect-continue timeouts ✅[^http-pkg]; a zero `Transport` sets none of them.
**Evidence:** with `HTTP_PROXY` set: `&http.Transport{}` had `Proxy` and `DialContext` unset, `MaxIdleConns` 0, every timeout 0 and `ForceAttemptHTTP2` false, and its GET failed on DNS (`lookup inventory.internal … network is unreachable`); the clone had the proxy, a dialer, `MaxIdleConns` 100, `IdleConnTimeout` 1m30s, `TLSHandshakeTimeout` 10s, `ExpectContinueTimeout` 1s, `ForceAttemptHTTP2` true, and got `200 "answered by the proxy"` ✅[^lab].
**Exceptions:** a transport that must ignore the environment's proxy settings: clone, then set `Proxy` to `nil` on purpose.
**Check it:** search for `&http.Transport{` and list which fields it leaves at zero.
**Mechanism:** `go/standard-library/net-http.md`.

### `GB-O4` Size the idle pool for fan-out to one host
**Why:** `MaxIdleConnsPerHost` of zero means `DefaultMaxIdleConnsPerHost` ✅[^http-pkg], which is 2 in the Go 1.27.4 source ✅[^transport-src]; with more concurrent requests than that, the extra connections are closed after each round and new ones are dialled next time.
**Evidence:** 50 concurrent requests to one host, 5 rounds, three runs: default — connections per round 50, 48, 48, 48, 48 (242 in total) and 240 sockets left in TIME-WAIT; `MaxIdleConnsPerHost = 50` — 50, then 0 per round, and no TIME-WAIT sockets ✅[^lab].
**Exceptions:** many hosts with low traffic each; a server that limits connections per client (then set `MaxConnsPerHost` too).
**Check it:** connection counts on the server, or `ss -tan state time-wait` on the client.
**Mechanism:** `go/standard-library/net-http.md` (connection reuse by the Transport); `linux/networking/tcp-connection-lifecycle.md` (`TIME-WAIT`).

### `GB-O5` Keep debug handlers off the public listener
**Prefer:**
```go
public := http.NewServeMux()
public.HandleFunc("GET /orders/{id}", getOrder)
go http.ListenAndServe(":8080", public)

admin := http.NewServeMux()
admin.HandleFunc("/debug/pprof/", pprof.Index) // plus Cmdline, Profile, Symbol, Trace
admin.Handle("/debug/vars", expvar.Handler())
go http.ListenAndServe("127.0.0.1:6060", admin)
```
**Avoid:** `import _ "net/http/pprof"` together with `http.ListenAndServe(":8080", nil)`.
**Why:** `net/http/pprof` is typically imported for the side effect of registering its handlers, under `/debug/pprof/` ✅[^pprof-pkg]; `expvar` registers `/debug/vars` with `cmdline` (`os.Args`) and `memstats` ✅[^expvar-pkg]; `DefaultServeMux` is the mux a nil handler serves ✅[^http-pkg].
**Evidence:** with a secret on the command line: on `DefaultServeMux`, `/debug/pprof/cmdline` and `/debug/vars` both returned it and `/debug/pprof/goroutine?debug=1` returned a goroutine dump; on an own `ServeMux` all four debug paths returned 404; the admin listener on `127.0.0.1` served them and returned 404 for `/hello` ✅[^lab].
**Exceptions:** none for internet-facing listeners; never put secrets in command-line arguments either.
**Check it:** `curl -s localhost:8080/debug/vars` and `/debug/pprof/` against the public port must return 404.
**Mechanism:** `go/runtime/profiling-and-diagnostics.md`.

### `GB-O6` Separate readiness from liveness, and fail readiness first on shutdown
**Prefer:**
```go
var ready atomic.Bool
mux.HandleFunc("GET /livez", func(w http.ResponseWriter, r *http.Request) { w.WriteHeader(200) })
mux.HandleFunc("GET /readyz", func(w http.ResponseWriter, r *http.Request) {
	if !ready.Load() { http.Error(w, "shutting down", 503); return }
	w.WriteHeader(200)
})
// on SIGTERM: ready.Store(false); time.Sleep(grace); srv.Shutdown(ctx)
```
**Why:** a failing readiness probe removes the pod from load balancing without a restart, while a failing liveness probe restarts it (`kubernetes/workloads/pod-lifecycle-and-probes.md`): the EndpointSlice controller removes a pod that fails readiness from the EndpointSlices of its Services, and the kubelet restarts a container that fails liveness more times than the configured tolerance ✅[^k8s-probes]; `Shutdown` closes the listeners first, then idle connections, then waits for active ones ✅[^http-pkg].
**Evidence:** one run of three: 120 ms both probes 200; 410 ms a slow request starts; 490 ms `SIGTERM`; 530 ms readiness false; 570 ms probes `livez=200 readyz=503`; 930 ms `Shutdown` called; 1,020 ms the slow request gets 200; 1,030 ms probes refused; 1,090 ms `Shutdown` returns `nil` and a new request is refused. The other two runs had the same order ✅[^lab].
**Exceptions:** programs not behind a load balancer that reads readiness: skip the grace period.
**Check it:** send `SIGTERM` during a slow request in a test; readiness must turn 503 before the listener closes, and the request must complete.
**Mechanism:** `go/standard-library/net-http.md`; `kubernetes/workloads/pod-lifecycle-and-probes.md`.

### `GB-O7` Shut down in reverse order of start-up
**Prefer:**
```go
db := openDB()
srv := newServer(db)
<-ctx.Done()
srv.Shutdown(shutdownCtx) // 1. stop taking work, drain requests
db.Close()                // 2. then close what requests used
```
**Avoid:** returning from `main` when `ListenAndServe` returns, or closing pools from a signal handler: `ListenAndServe` returns `ErrServerClosed` as soon as `Shutdown` starts, so a deferred `db.Close()` then runs while requests are still in flight ✅[^http-pkg]. In a re-run on a shared machine, `Serve` returned `http: Server closed` before the in-flight request got its 200, and `Shutdown` returned only after that ✅[^rerun].
**Why:** `Shutdown` waits for active connections to return to idle ✅[^http-pkg], so handlers still use the database until it returns; a dependency closed earlier fails those requests.
**Evidence:** with a request in flight: database closed first — at 60 ms `db.Close: <nil>`, at 210 ms the handler logged `query failed: sql: database is closed` and the client got `500 "internal error"`; server first — `Shutdown` returned after the request, then `db.Close`, and the client got `200 "order total 42"`. Three runs, same results ✅[^lab].
**Exceptions:** none.
**Check it:** read `main`: it must block until `Shutdown` has returned (call it synchronously, or wait on a channel the shutdown goroutine closes) before any `db.Close()`, deferred or not, can run; deferred calls run in reverse order of their `defer` lines, so when that wait is itself deferred, `defer db.Close()` must come before (above) it.
**Mechanism:** `go/fundamentals/control-flow-and-functions.md` (`defer` order).

### `GB-O8` Retry only what is safe to repeat, with jitter, within the deadline
**Prefer:**
```go
func backoff(attempt int) time.Duration { // "full jitter"
	return rand.N(min(maxDelay, baseDelay<<attempt))
}
// retry only if idempotent(req) || req.Header.Get(dedupKey) != ""
// stop when ctx's deadline is closer than the next wait
// build a new request, with a new body, for every attempt
```
**Why:** PUT, DELETE and the safe methods are idempotent, and idempotent requests can be repeated automatically after a communication failure ✅[^rfc9110]. A random wait between zero and a capped exponential bound ("full jitter") spreads clients out ✅[^aws-jitter].
**Evidence:** a server that answers 503 twice, then 200; up to 4 attempts, 20 ms base, 200 ms cap; three runs: `GET` and `PUT` (with a body) 3 attempts, waits such as `[1ms 27ms]`, then 200; `POST` without a key 1 attempt and the 503 returned; `POST` with a key 3 attempts, then 200; with the server down and a 60 ms deadline, the loop stopped after 3 attempts with `next wait … passes the deadline: context deadline exceeded` ✅[^lab].
**Exceptions:** non-idempotent operations without server-side deduplication; errors that will not change (400, 401, 404).
**Check it:** a test server that fails N times; assert attempt counts per method and that no retry outlives the context.
**Mechanism:** `go/concurrency/context-and-cancellation.md`.

### `GB-O9` Report the build from `debug.ReadBuildInfo`
**Prefer:**
```go
if bi, ok := debug.ReadBuildInfo(); ok {
	settings := map[string]string{}
	for _, s := range bi.Settings { settings[s.Key] = s.Value }
	logger.Info("build", "version", bi.Main.Version, "go", bi.GoVersion,
		"revision", settings["vcs.revision"], "modified", settings["vcs.modified"])
}
```
**Why:** `ReadBuildInfo` returns the build information embedded in the running binary ✅[^debug-pkg]; since Go 1.24, `go build` sets the main module's version from the VCS tag or commit, appends `+dirty` for uncommitted changes, and `-buildvcs=false` omits the VCS information ✅[^go124].
**Evidence:** module `example.com/orders` in a Git checkout: at tag `v1.2.3`, clean — `version=v1.2.3 revision=79509e6fe605 modified=false`; an untracked file or an uncommitted edit — `v1.2.3+dirty`, `modified=true`; one commit after the tag — `v1.2.4-0.20261130183239-bc18eb84dbd6`; `go run` — `(devel)` and no VCS fields; `-buildvcs=false` — `(devel)`; `go version -m` printed the same `vcs.*` lines; building in a checkout owned by another user failed with `error obtaining VCS status: exit status 128` and the hint `Use -buildvcs=false` ✅[^lab].
**Exceptions:** builds from a source archive without `.git` get no VCS fields; keep `-ldflags -X` for a version the release system assigns.
**Check it:** `go version -m ./app`; the start-up log line.
**Mechanism:** `go/tooling/go-command-and-build-reference.md`.

### `GB-O10` Set `GOMEMLIMIT` under a container memory limit, and log the effective limits
**Prefer:** `GOMEMLIMIT` set in the deployment to about 90% of the memory limit, or derived at start-up from `/sys/fs/cgroup/memory.max` when it is not set; one log line with `GOMAXPROCS` and `debug.SetMemoryLimit(-1)`.
**Why:** a negative input to `SetMemoryLimit` changes nothing and returns the current limit ✅[^debug-pkg]; the memory limit is soft and makes the collector run more often as the heap nears it ✅[^debug-pkg].
**Evidence:** `docker run --cpus=2 --memory=256m`: `cpu.max="200000 100000"`, `memory.max=268435456`, `NumCPU=8`, `GOMAXPROCS=2`, memory limit `MaxInt64 (no limit)`; with `-e GOMEMLIMIT=230MiB` the limit was 241,172,480 bytes; deriving 90% of `memory.max` at start-up gave 241,591,905 bytes (230.4 MiB); with `--cpus=1.5`, `GOMAXPROCS` was 2; without limits, `GOMAXPROCS=8` and no memory limit ✅[^lab]. How `GOMAXPROCS` follows the CPU limit, and what `GOMEMLIMIT` does under load, are measured in `go/runtime/scheduler-and-goroutine-stacks.md` and `go/runtime/memory-allocation-and-gc.md`.
**Exceptions:** a memory limit far above the heap the program needs; services that share the container with other large processes (leave more headroom).
**Check it:** the start-up log line in each environment.
**Mechanism:** `go/runtime/memory-allocation-and-gc.md`.

### `GB-O11` Wrapping `ResponseWriter`? Add `Unwrap`
**Prefer:**
```go
type statusRecorder struct {
	http.ResponseWriter
	status int
}
func (r *statusRecorder) WriteHeader(code int)           { r.status = code; r.ResponseWriter.WriteHeader(code) }
func (r *statusRecorder) Unwrap() http.ResponseWriter    { return r.ResponseWriter }

// in a streaming handler:
rc := http.NewResponseController(w)
if err := rc.Flush(); err != nil { … }
```
**Why:** `NewResponseController` needs the original `ResponseWriter` or one with an `Unwrap` method returning it ✅[^http-pkg]; an embedding wrapper hides `Flush`, `Hijack` and the deadline methods of the original.
**Evidence:** a server-sent-events handler behind a status-recording middleware: without `Unwrap`, `rc.Flush()` returned `feature not supported` (`errors.Is(err, http.ErrNotSupported)` true), `rc.SetWriteDeadline` failed the same way, and the client's first event arrived after 400 ms, when the handler returned; with `Unwrap`, both calls returned `nil` and the first event arrived after 0 ms. A type assertion `w.(http.Flusher)` was false in both cases ✅[^lab].
**Exceptions:** handlers that never stream, hijack or set deadlines.
**Check it:** a streaming test through the full middleware chain.
**Mechanism:** `go/standard-library/net-http.md` (middleware).

### `GB-O12` Bound handler work with a context deadline
**Prefer:** `http.TimeoutHandler(h, 2*time.Second, "timed out")`, or middleware that wraps `r.Context()` with `context.WithTimeout`, and handlers that stop when the context ends.
**Why:** `WriteTimeout` is the maximum duration before writes of the response time out, and like `ReadTimeout` it does not let handlers decide per request ✅[^http-pkg]; `TimeoutHandler` answers 503 when the handler runs past its limit, and later writes by the handler fail with `ErrHandlerTimeout` ✅[^http-pkg].
**Evidence:** a handler that does 500 ms of work unless its context ends, three runs: `WriteTimeout` = 100 ms — the handler finished at 510 to 520 ms and its `Write` returned no error, while the client got `EOF`; `TimeoutHandler` (100 ms) — the handler stopped at 100 to 110 ms with `context deadline exceeded` and the client got `503 "timed out"`; a 100 ms context-deadline middleware — the same, with `503 "deadline exceeded"` ✅[^lab].
**Exceptions:** `TimeoutHandler` does not support `Flusher` or `Hijacker` ✅[^http-pkg]: for streaming endpoints use the middleware form with `ResponseController` deadlines.
**Check it:** a test with a slow handler: the handler must observe `ctx.Err()` and the client must get a clear status, not `EOF`.
**Mechanism:** `go/standard-library/net-http.md`, `go/concurrency/context-and-cancellation.md`.

## Takeaways
- Create HTTP clients and transports once; build custom transports from `DefaultTransport.Clone()`. [rule-candidate]
- Drain response bodies you want to reuse the connection for, and size `MaxIdleConnsPerHost` for fan-out. [rule-candidate]
- Never expose pprof or expvar on the public mux; use an own `ServeMux` and a localhost admin listener. [rule-candidate]
- On `SIGTERM`: readiness false, grace period, `Shutdown`, then close dependencies. [rule-candidate]
- Retry only idempotent or deduplicated requests, with full jitter, inside the caller's deadline. [rule-candidate]
- Log build info and effective `GOMAXPROCS`/memory limit at start-up; set `GOMEMLIMIT` in containers.
- Give `ResponseWriter` wrappers an `Unwrap` method, and bound handler work with context deadlines, not `WriteTimeout` alone.

## Verification status
- Verified: 59 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-02

## References
- `go/lab-setup.md` — the Go 1.27.4 lab (`golang:1.27.4`, digest `sha256:205c7636d74e…`) where every behaviour marked with this note ran on 2026-12-01, most programs three times; servers and clients ran in one container, with Docker `--cpus`/`--memory` for the container-limit runs. Programs, scripts and outputs: `research/go/lab-2026-11/services-stdlib/` (folders mapped in that lab's README.md). [^lab]
- Review re-run, 2026-12-02 — new programs (100 GETs with a new `&http.Transport{}` per request, once with the `httptest` server in the same process and once against a server in a separate process; `Server.Serve` with a 300 ms handler and `Shutdown` called after 50 ms) run in `golang:1.27.4` (digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5`, linux/amd64) on a Windows 11 x64 host, Docker linux/amd64, Intel i7-10750H, shared machine; order of events only, timings not compared. Result: server in-process `server conns=100 goroutines +299` and `+300` (two Transport kinds), client-only process `goroutines +200`; `Serve returned http: Server closed`, then `client got 200`, then `Shutdown returned <nil>`. A verification re-run the same day, same image and machine, gave `+300` for both Transport kinds in two runs, `+200` client-only, and the same shutdown order. Work folders and outputs: [`research/_audit/windows-review-2026-12-02/windows-lab-review/`](../../../research/_audit/windows-review-2026-12-02/windows-lab-review/README.md). [^rerun]
- [RFC 9110: HTTP Semantics](https://www.rfc-editor.org/rfc/rfc9110) — IETF, 2022. Rank 1. Backs: `GB-O8` (idempotent methods; automatic repetition after a communication failure). [^rfc9110]
- [Package net/http](https://pkg.go.dev/net/http) — Go team, Go 1.27. Rank 1. Backs: `GB-O1` to `GB-O7`, `GB-O11`, `GB-O12`. [^http-pkg]
- [net/http/transport.go at go1.27.4](https://github.com/golang/go/blob/go1.27.4/src/net/http/transport.go) — Go team, 2026. Rank 1. Backs: `GB-O1` (`go pconn.readLoop()` and `go pconn.writeLoop()` per connection); `GB-O2` (`maxPostCloseReadBytes = 256 << 10`, `maxPostCloseReadTime = 50 * time.Millisecond`, no drain when `ContentLength` is larger); `GB-O4` (`DefaultMaxIdleConnsPerHost = 2`). [^transport-src]
- [net/http/transport.go at go1.26.11](https://github.com/golang/go/blob/go1.26.11/src/net/http/transport.go) — Go team, 2026. Rank 1. Backs: `GB-O2` (before Go 1.27: `Close` before `EOF` calls `earlyCloseFn`, which sends `false` on `waitForBodyRead`, so `alive` becomes false and the connection is not put back as idle). [^transport-src-126]
- [Package net/http/pprof](https://pkg.go.dev/net/http/pprof) — Go team, Go 1.27. Rank 1. Backs: `GB-O5`. [^pprof-pkg]
- [Package expvar](https://pkg.go.dev/expvar) — Go team, Go 1.27. Rank 1. Backs: `GB-O5` (`cmdline`, `memstats`). [^expvar-pkg]
- [Package runtime/debug](https://pkg.go.dev/runtime/debug) — Go team, Go 1.27. Rank 1. Backs: `GB-O9`, `GB-O10`. [^debug-pkg]
- [Go 1.24 Release Notes](https://go.dev/doc/go1.24) — Go team, 2025. Rank 1. Backs: `GB-O9` (VCS version, `+dirty`, `-buildvcs=false`). [^go124]
- [Go 1.27 Release Notes](https://go.dev/doc/go1.27) — Go team, 2026. Rank 1. Backs: `GB-O2` (HTTP/1 `Response.Body` now drains unread content on close, up to a conservative limit). [^go127]
- [Liveness, Readiness, and Startup Probes](https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/) — Kubernetes project, living. Rank 1. Backs: `GB-O6` (a failed readiness probe removes the pod's IP address from the EndpointSlices; a failed liveness probe makes the kubelet restart the container). [^k8s-probes]
- [Exponential Backoff and Jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/) — Marc Brooker, AWS Architecture Blog, 2015. Rank 4. Backs: `GB-O8` ("full jitter"). [^aws-jitter]

## Related
- `go/standard-library/net-http.md` — handlers, timeouts, bodies and `Shutdown`.
- `go/best-practices/security.md` — request limits, cross-origin protection and TLS.
- `go/best-practices/tooling-and-ci.md` — build flags and container images.
- `kubernetes/workloads/pod-lifecycle-and-probes.md` — probes, `SIGTERM` and grace periods.
- `operations/structured-logging.md` — logging fields across languages.
