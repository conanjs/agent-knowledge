---
schema: knowledge-doc/v1
type: concept
topic: go/ecosystem
status: verified
applies-to: ["Go 1.27.4", "google.golang.org/grpc v1.86.0", "google.golang.org/protobuf v1.36.12 (protoc-gen-go v1.36.12)", "google.golang.org/grpc/cmd/protoc-gen-go-grpc v1.6.2", "buf v1.76.0 (local plugins only)", "google.golang.org/genproto/googleapis/rpc v0.0.0-20261208174415-ec42e8b014cb", "keepalive: golang.org/x/net v0.63.0, real TCP on 127.0.0.1 inside one golang:1.27.4 container (--network none, Docker Engine 29.9.2, linux/amd64), one run per scenario, 2026-12-13"]
last-verified: 2026-12-13
last-updated: 2026-12-13
tags: [go, golang, grpc, grpc-go, protobuf, protoc-gen-go, protoc-gen-go-grpc, buf, codegen, interceptors, streaming, status, error-details, metadata, health, graceful-stop, bufconn, keepalive]
ranked-sources: true
---

# gRPC and Protocol Buffers services in Go

## Summary
**TL;DR:** A `.proto` file is the contract; `buf generate` (or `protoc`) runs two plugins, `protoc-gen-go` for the message types and `protoc-gen-go-grpc` for a client interface, a server interface and a `Register…Server` function. A server type embeds `Unimplemented…Server` by value and overrides the methods it serves; the client is a `grpc.NewClient` connection that connects lazily. Cross-cutting work goes into chained interceptors (the first is the outermost), errors travel as a `status` code plus message plus optional typed details, metadata travels in headers and trailers, the client's deadline or cancel reaches the handler's `ctx`, and `GracefulStop` lets in-flight calls finish while `Stop` cancels them. `bufconn` runs all of this in memory for tests.
**Use this when:** you add a gRPC service to a Go program, set up code generation, write an interceptor, return or read a gRPC error, test a service without opening ports, wire health checks and shutdown, or set keepalive and connection-age options.
**Not this doc:** deadline propagation across hops, retry policy, wait-for-ready and the status-code table → `grpc/reliability/deadlines-cancellation-retries.md`; spreading calls across pods → `grpc/operations/load-balancing-on-kubernetes.md`; keepalive and stale connections in depth → `grpc/stale-connection-keepalive.md`; which `.proto` changes break clients (`buf breaking`) → `documentation/interface-description-standards.md`; tracing gRPC calls → `go/ecosystem/opentelemetry-tracing.md`.

## Problem
A gRPC service in Go is generated code plus hand-written code plus runtime options, and each layer has a trap: a server that embeds `Unimplemented…Server` by pointer panics on unimplemented methods, a plain `errors.New` from a handler reaches the client as `Unknown`, a handler that ignores `ctx` keeps working after the client gave up, a test that dials `bufnet` with the default resolver gets `Unavailable`, and `Stop` on shutdown fails calls that `GracefulStop` would have finished. Copying a generated message by value is also a bug that only `go vet` reports.

## Mental model
**Analogy:** a printed order form shared by a restaurant and its suppliers. The `.proto` file is the form's template; the code generator prints matching pads for both sides (typed messages, a client stub, a server interface). Interceptors are the clerks every order passes through, outermost first; metadata is the note clipped to the form; the deadline is "deliver by 12:00" written on it; the status is the stamped reply ("rejected: field 3 missing", with the rejected field attached).

**Artifact:** the lab's contract (abridged) and generator config (`research/go/go-ecosystem-2026-12-12/`):
```proto
syntax = "proto3";
package greet.v1;
option go_package = "lab/gen/greet/v1;greetv1";

service GreeterService {
  rpc SayHello(SayHelloRequest) returns (SayHelloResponse);           // unary
  rpc CountDown(CountDownRequest) returns (stream CountDownResponse); // server streaming
  rpc Sum(stream SumRequest) returns (SumResponse);                   // client streaming
  rpc Chat(stream ChatRequest) returns (stream ChatResponse);         // bidirectional
  rpc Unused(UnusedRequest) returns (UnusedResponse);                 // left unimplemented
}
message SayHelloRequest { string name = 1; int32 delay_ms = 2; }
// … one request and one response message per RPC
```
```yaml
# buf.gen.yaml
version: v2
plugins:
  - local: protoc-gen-go
    out: gen
    opt: paths=source_relative
  - local: protoc-gen-go-grpc
    out: gen
    opt: paths=source_relative
```

## How it works
**5 actors:**
- **buf** — its job: compile and lint the `.proto` files and run the plugins, via `buf generate` and `buf lint`.
- **The plugins** — their job: write Go source, via `protoc-gen-go` (messages) and `protoc-gen-go-grpc` (service API).
- **Your server code** — its job: implement the generated server interface, via a struct registered with `Register…Server`.
- **grpc-go** — its job: carry calls over HTTP/2, run interceptors, propagate deadlines and statuses, via `grpc.Server` and `grpc.ClientConn`.
- **Your client code** — its job: call the generated stub, via a context and call options.

```
 .proto ──buf generate──► greet.pb.go (messages)            [build time, local]
                     └──► greet_grpc.pb.go (client, server, Register…)
client stub ─► client interceptors ─► ClientConn ═══ HTTP/2 (or bufconn) ═══►
   grpc.Server ─► server interceptors A ─► B ─► handler(ctx, req)
   ◄═══ headers · response · trailers (status code, message, details) ═══
```

1. **Code generation (buf, local).**
   - `buf.gen.yaml` v2 lists plugins; each has one of `remote`, `protoc_builtin` or `local`, where `local` names a plugin binary on `PATH` or a path; `out` and `opt` set the output folder and options ✅[^bufgen]. With only `local` plugins and no dependencies, `buf generate` ran with no network ✅[^lab].
   - `go_package` gives the Go import path, optionally `;name` for the package name (a form the guide discourages; the lab uses it); `paths=source_relative` puts output next to the input's relative path ✅[^gogen]. Lab: `gen/greet/v1/greet.pb.go` and `gen/greet/v1/greet_grpc.pb.go`, headed `protoc-gen-go v1.36.12` and `protoc-gen-go-grpc v1.6.2` ✅[^lab].
   - `buf lint` uses the `STANDARD` category when `buf.yaml` has no `lint` section; it adds versioned package names, a `Service` suffix and per-RPC request/response names ✅[^buflint]. Lab: the lab contract passed (exit 0); a copy with package `greet`, service `Greeter` and a shared `HelloRequest` produced 10 findings and exit 100 ✅[^lab].
   - grpc.io's quickstart installs both plugins with `go install …@latest` ✅[^quickstart]; pin versions instead, as the lab did with `@v1.36.12` and `@v1.6.2` ✅[^lab].
2. **The generated API (plugins → your code).**
   - Messages are structs with getters; the guide says a message-field getter returns `nil` when the receiver is nil ✅[^gogen], and in the lab the scalar getters `GetName()` and `GetDelayMs()` on a nil `*SayHelloRequest` returned `""` and `0` without a panic ✅[^lab], so get calls chain without nil checks.
   - Each message holds a `protoimpl.MessageState`, which contains a `sync.Mutex`: `go vet` reported `return copies lock value` for `return *m` ✅[^lab]. Compare with `proto.Equal`, which compares fields recursively ✅[^proto-pkg]; `a == b` compares pointers (lab: `false` versus `proto.Equal` `true`) ✅[^lab].
   - `greet_grpc.pb.go` declares `GreeterServiceClient`, `NewGreeterServiceClient`, `GreeterServiceServer`, `UnimplementedGreeterServiceServer`, `UnsafeGreeterServiceServer`, `RegisterGreeterServiceServer` and stream aliases on generic types such as `grpc.ServerStreamingServer[CountDownResponse]` and `grpc.BidiStreamingServer[ChatRequest, ChatResponse]`, and asserts `grpc.SupportPackageIsVersion9` ✅[^lab].
   - The server interface has an unexported `mustEmbedUnimplementedGreeterServiceServer()` method ✅[^lab], so a server type must embed `Unimplemented…Server`; embed it by value, because a nil pointer embedding panics on unimplemented methods and `Register…Server` checks for it ✅[^gen-readme]. `require_unimplemented_servers=false` turns the requirement off and is not recommended ✅[^gen-readme]. Lab: the unimplemented `Unused` returned `Unimplemented` with `method Unused not implemented` ✅[^lab].
3. **Four kinds of method (your code ↔ grpc-go).** `stream` before the response type makes server streaming, before the request type client streaming, before both bidirectional ✅[^basics]. The server sends with `Send`, ends client streaming with `SendAndClose`, and reads until `io.EOF`; the client ends its stream with `CloseAndRecv` (client streaming) or `CloseSend` (bidirectional) ✅[^basics]. Lab: `CountDown(3)` gave `[3 2 1]` then `io.EOF`; `Sum(1,2,3)` gave `total=6`; `Chat` echoed `hi` and `bye`, and `Recv` after `CloseSend` returned `EOF` ✅[^lab].
4. **Interceptors (grpc-go).** Server options `ChainUnaryInterceptor` and `ChainStreamInterceptor` take several interceptors; the first is the outermost ✅[^grpc-pkg]. The order is significant, and interceptors suit logic that is not specific to one method, such as logging, metrics and server-side authentication ✅[^icpt-guide]. Lab order for one unary call: `client interceptor` → `A before` → `B before` → `handler` → `B after code=OK` → `A after code=OK`; the stream interceptor saw `client=false server=true` for `CountDown`, `true false` for `Sum` and `true true` for `Chat` ✅[^lab].
5. **Deadlines and cancellation (client → network → handler).** The client's context deadline is sent with the call and appears as the handler's `ctx` deadline, and cancelling the client context cancels the handler's `ctx` ✅[^lab]. Lab, six runs: a 50 ms client timeout against 200 ms of work gave the client `DeadlineExceeded` after 50 ms, and the handler, which saw 50 ms left at start, stopped with `ctx.Err()` = `context canceled` (not `deadline exceeded`) over `bufconn`; a client cancel after 30 ms gave `Canceled` after 30 ms ✅[^lab]. Propagation through further hops and retries → `grpc/reliability/deadlines-cancellation-retries.md`.
6. **Errors (handler → client).** A call fails with a status code and an optional message ✅[^error-guide]; the richer model adds typed protobuf details, sent as trailing metadata, so large details can hit header size limits ✅[^error-guide]. `status.Convert` saves the boolean of `FromError`, and for a wrapped error `FromError` keeps the whole `err.Error()` text as the message ✅[^status-pkg]. Lab, with the handler code condensed from `cmd/grpclab/main.go` ✅[^lab], as follows:
   ```go
   st, _ := status.New(codes.InvalidArgument, "name is required").
       WithDetails(&errdetails.BadRequest{FieldViolations: []*errdetails.BadRequest_FieldViolation{
           {Field: "name", Description: "must not be empty"}}})
   return nil, st.Err()
   ```
   | Handler returns | Client sees |
   |---|---|
   | the status above | `InvalidArgument`, `name is required`, one `*errdetails.BadRequest` detail with `field=name` |
   | `errors.New("database is down")` | `Unknown`, `database is down` |
   | `fmt.Errorf("lookup user: %w", status.Error(codes.NotFound, "no such user"))` | `NotFound`, `lookup user: rpc error: code = NotFound desc = no such user` |
7. **Metadata (both sides).** Keys are case-insensitive, must not start with the reserved `grpc-` prefix, headers go before the first message and trailers are sent only by the server ✅[^md-guide]. In Go, `metadata` lowercases keys, `AppendToOutgoingContext` merges pairs into the outgoing context and `FromIncomingContext` reads them ✅[^md-pkg]; the server sets them with `grpc.SetHeader` and `grpc.SetTrailer`, and on unary calls the client reads them with the `grpc.Header` and `grpc.Trailer` call options ✅[^grpc-pkg]. Lab: a client interceptor sent `X-Request-ID: req-42`, the handler read it as `x-request-id`, and the client received header `x-server=[lab]` and trailer `x-elapsed=[1ms]` ✅[^lab].
8. **Health and shutdown (server).**
   - The standard health service answers `Check` (unary) and `Watch` (stream), and the empty service name stands for the whole server ✅[^health-guide]. `health.Server.Shutdown` sets every status to `NOT_SERVING` and ignores later changes ✅[^health-pkg]. Lab: at start `""` was `SERVING` and the service name was unknown (`NotFound`); after `SetServingStatus` it was `SERVING`; after `Shutdown` both were `NOT_SERVING` ✅[^lab].
   - `GracefulStop` stops accepting new connections and RPCs and blocks until pending RPCs finish; `Stop` closes connections and listeners at once and cancels active RPCs ✅[^grpc-pkg]. grpc.io advises a timeout followed by a forceful stop ✅[^stop-guide]. Lab, six runs with a 300 ms call in flight: `GracefulStop` returned after 250 ms and the call finished `OK`; `Stop` returned at once and the call failed `Unavailable` after 50 ms; later calls got `Unavailable` in both cases ✅[^lab].
9. **Connections and keepalive (client ↔ server transport).**
   - `grpc.NewClient` performs no I/O; the connection is made on first use, and its default resolver is `dns` ✅[^grpc-pkg]; `Dial` and `DialContext` are deprecated in favour of `NewClient` ✅[^grpc-pkg].
   - Keepalive pings are HTTP/2 PINGs that keep an idle connection alive ✅[^ka-guide]. In grpc-go a client `Time` below 10 s is raised to 10 s; with the client's `PermitWithoutStream: false` no pings are sent while no RPC is active; the server's `EnforcementPolicy.MinTime` defaults to 5 minutes; with the server's `PermitWithoutStream: false` a ping on a connection with no active stream leads to a `GOAWAY` (in the transport, only on the third strike: next point); and the client's `Time` doubles when the server closes the connection for its policy ✅[^ka-pkg].
   - In the v1.86.0 server transport a ping is a strike when it comes sooner than `MinTime` after the previous one, or sooner than 2 hours when no stream is active and the policy forbids pings without streams; the first ping after the server has sent data or header frames resets the count instead, and the third strike (more than `maxPingStrikes = 2`) sends `GOAWAY` with code `ENHANCE_YOUR_CALM` and debug data `too_many_pings` ✅[^transport-src]. grpc.io describes the client's view: the first few pings are ignored, then the server sends that `GOAWAY` ✅[^ka-guide].
   - `ServerParameters.MaxConnectionIdle` and `MaxConnectionAge` close a connection by sending a `GOAWAY`, the age gets ±10% random jitter, and `MaxConnectionAgeGrace` is the extra time after which the connection is closed by force ✅[^ka-pkg]; the transport sends debug data `max_idle` or `max_age`, first as a `GOAWAY` with the highest stream ID plus a PING, then a second `GOAWAY` ✅[^transport-src].

   Lab: each scenario in its own process, server and client on real TCP over 127.0.0.1 (keepalive lives in the HTTP/2 transport, which `bufconn` skips), a wrapper around the server's `net.Conn` printing every PING and `GOAWAY` frame, `conn.GetState()`/`WaitForStateChange` printing the client's states; one run each, Go 1.27.4, grpc v1.86.0, 2026-12-13; times in seconds since start ✅[^lab], as follows:

   | Server option | Client `ClientParameters` | What happened |
   |---|---|---|
   | `EnforcementPolicy{MinTime: 1m, PermitWithoutStream: false}` | `{Time: 1s, Timeout: 2s, PermitWithoutStream: true}`, idle after one RPC | log `Adjusting keepalive ping interval to minimum period of 10s`; pings at 10.0, 20.0 and 30.0; right after the third, `GOAWAY` `ENHANCE_YOUR_CALM` `too_many_pings`; client `READY` → `IDLE` at 30.0 and log `ERROR: [transport] Client received GoAway with error code ENHANCE_YOUR_CALM and debug data equal to ASCII "too_many_pings".`; the next RPC at 30.5 opened a new connection and succeeded, and on it pings came at 50.6 and 70.6, 20 s apart |
   | `EnforcementPolicy{MinTime: 15s, PermitWithoutStream: true}` | `{Time: 10s, Timeout: 2s, PermitWithoutStream: true}` | pings at 10.0, 20.0 and 30.0, `GOAWAY` `too_many_pings` at 30.0, client `IDLE` until the end at 60.0 |
   | `EnforcementPolicy{MinTime: 5s, PermitWithoutStream: true}` | `{Time: 10s, Timeout: 2s, PermitWithoutStream: true}` | a ping every 10.0 s (five in 60 s), each acknowledged; no `GOAWAY`; `READY` throughout |
   | none (defaults) | `{Time: 10s, Timeout: 2s, PermitWithoutStream: false}` | no keepalive ping in 60 s idle, no `GOAWAY`, `READY` at the end |
   | `ServerParameters{MaxConnectionIdle: 5s}` | no keepalive | at 5.0 `GOAWAY` `NO_ERROR` `max_idle` (last stream 2147483647) and a PING; client `IDLE` and connection closed at 5.0 |
   | `ServerParameters{MaxConnectionAge: 5s, MaxConnectionAgeGrace: 3s}` | a health `Watch` stream held open | at 5.5 `GOAWAY` `NO_ERROR` `max_age` (last stream 2147483647), PING, ACK, then a second `GOAWAY` with last stream 1; client `IDLE` at 5.5 with the stream still open; a new RPC at 6.5 opened connection 2 and succeeded; at 9.5 connection 1 closed and the `Watch` stream ended `Unavailable` with `… received prior goaway: code: NO_ERROR, debug data: "max_age"`; connection 2 got its own `max_age` `GOAWAY` 4.6 s after it opened |

   Reading the table:
   - Both enforcing servers sent `GOAWAY` on the third keepalive ping, 30 s after the last RPC ✅[^lab]; pings 10 s apart are strikes under `MinTime: 15s` (second row) and under both `MinTime: 1m` and the 2-hour no-stream rule (first row) ✅[^transport-src]. At connection start each side also sent one PING (data `02041010090e0707`) and got its ACK, before the first keepalive ping ✅[^lab]; the strike rule gives `GOAWAY` on the third keepalive ping if the client's start-up PING came after the RPC's response and so took the reset, which the frame log does not show in order.
   - After the `GOAWAY` the client's pings came 20 s apart instead of 10 s ✅[^lab], the doubling the keepalive docs describe ✅[^ka-pkg].
   - After every `GOAWAY` in these runs the client went to `IDLE`, not `TRANSIENT_FAILURE`, and reconnected only for the next RPC ✅[^lab].
   - The age `GOAWAY`s came at 5.5 s and 4.6 s for a 5 s setting, inside the ±10% jitter ✅[^lab] ✅[^ka-pkg]. The stream died 4.0 s after the first `GOAWAY`, the 3 s grace plus 1 s ✅[^lab]; the extra second matches the transport's wait of up to 1 s for its reader before it closes the socket, which it makes so that unread data does not turn the close into a TCP reset ✅[^transport-src].
10. **Testing with `bufconn` (in memory).** `bufconn.Listen` returns a listener that only its own dialers can reach, with buffered in-memory connections ✅[^bufconn-pkg]. Pass `lis.DialContext` through `grpc.WithContextDialer`, and use a `passthrough:///` target rather than the default `dns` resolver. Lab: target `bufnet` (default `dns` resolver, no network) failed with `Unavailable`; `passthrough:///bufnet` worked ✅[^lab].

## Worked example
One run of `go run ./cmd/grpclab` (Go 1.27.4, grpc v1.86.0, `--network none`, 2026-12-12), output in `out/grpc.txt` ✅[^lab], as follows:
1. `buf lint` exit 0, `buf generate` wrote two files; `go vet` flagged the message copy in `vetcheck/`.
2. Server: `grpc.NewServer(grpc.ChainUnaryInterceptor(A, B), grpc.ChainStreamInterceptor(S))`, `RegisterGreeterServiceServer`, health server, `Serve(bufconn.Listen(1 << 20))`.
3. Client: `grpc.NewClient("passthrough:///bufnet", WithContextDialer, insecure credentials, WithChainUnaryInterceptor(clientRequestID))`.
4. `SayHello{name:"ana"}` → `hello ana (x-request-id=req-42)`, header `x-server=[lab]`, trailer `x-elapsed=[1ms]`, interceptor order client → A → B → handler → B → A.
5. `SayHello{delay_ms:200}` with a 50 ms timeout → client `DeadlineExceeded` after 50 ms; handler `context canceled` with 50 ms left at start.
6. `SayHello{name:""}` → `InvalidArgument` with a `BadRequest` detail on `name`.
7. Streams: `[3 2 1]`, `total=6`, two echoes, then `EOF`.
8. Health `SERVING` → `NOT_SERVING` after `health.Shutdown()`; then `GracefulStop` waited 250 ms for the in-flight call, which ended `OK`.
9. `protojson.Marshal` gave `{"name":"ana","delayMs":5}`, and `protojson.Unmarshal` accepted the proto name `delay_ms`; JSON keys are lowerCamelCase and parsers accept both names ✅[^json].

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Handler checks `ctx.Err() == context.DeadlineExceeded` | Never true in the lab over `bufconn`: the handler saw `context canceled` when the client's deadline passed (six runs) ✅[^lab]; the server also arms its own timer from the received timeout (`context.WithTimeout`) ✅[^transport-src], so on a real network either error can come first | Test `ctx.Err() != nil` or `ctx.Done()`, not the specific error |
| `Unimplemented…Server` embedded as a nil pointer | Panic when an unimplemented method is called, and `Register…Server` checks for it ✅[^gen-readme] | Embed by value |
| Plain Go error from a handler | Client gets `Unknown` with the error text ✅[^lab] | Return `status.Error` or `status.New(…).Err()` |
| A status wrapped with `%w` | Code kept (`NotFound`), message becomes the whole wrapped text ✅[^lab] ✅[^status-pkg] | Wrap for logs, but return the bare status if clients show the message |
| Metadata key starting with `grpc-` | Reserved; may cause errors ✅[^md-pkg] | Use your own prefix |
| `grpc.NewClient("bufnet", …)` in a test | `Unavailable` ✅[^lab] | The default resolver is `dns` ✅[^grpc-pkg]; use `passthrough:///bufnet` |
| `Stop` during a call | In-flight call fails `Unavailable` ✅[^lab] | `Stop` cancels active RPCs ✅[^grpc-pkg]; use `GracefulStop` with a timer that falls back to `Stop` ✅[^stop-guide] |
| Copying a message (`*m`) | `go vet`: `copies lock value` ✅[^lab] | Use pointers and `proto.Clone` for a deep copy ✅[^proto-pkg] |
| Client keepalive `Time` below 10 s | Raised to 10 s ✅[^ka-pkg]; the lab's `Time: 1s` logged a warning and pinged every 10 s ✅[^lab]. Below the server's 5-minute default `MinTime`, the server may close the connection ✅[^ka-pkg]; with `MinTime: 15s` the lab's third ping got `GOAWAY` `too_many_pings` 30 s after the last RPC ✅[^lab] | Raise the server's `MinTime` to match, or ping less often; grpc.io advises not much below one minute ✅[^ka-guide] |
| Client pings an idle connection (`PermitWithoutStream: true`) and the server's policy has `PermitWithoutStream: false` | `GOAWAY` `too_many_pings` on the third ping, 30 s after the last RPC ✅[^lab]; that server also had `MinTime: 1m`, which alone makes 10 s pings strikes, so the lab does not separate the two rules | Without an active stream and with `PermitWithoutStream: false`, the server counts a strike for any ping within 2 hours of the previous one, whatever `MinTime` says ✅[^transport-src]; set the server's `PermitWithoutStream: true` when clients probe idle connections |
| `MaxConnectionAge` with a long stream open | The client goes `IDLE` at the `GOAWAY` but the stream runs on until the grace ends, then fails `Unavailable` (lab: 4.0 s after the `GOAWAY` with a 3 s grace) ✅[^lab] | The grace is a hard limit ✅[^ka-pkg]; make `MaxConnectionAgeGrace` longer than the longest stream, or let clients reopen streams |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| `buf generate` with `local:` plugins | Lint and generate from one config, no `protoc` install, offline ✅[^bufgen] ✅[^lab] | Plugin versions are pinned by `go install`, outside `buf.gen.yaml` |
| `remote:` plugins in `buf.gen.yaml` | No local plugin installs ✅[^bufgen] | Needs the network at generate time |
| Rich error details | Machine-readable field violations ✅[^error-guide] | Sent in trailers, subject to header limits, not consistent across languages ✅[^error-guide] |
| `bufconn` in tests | No ports, no network ✅[^bufconn-pkg] ✅[^lab] | Skips TLS, DNS and real transport behaviour |

## Takeaways
- Generate with pinned `protoc-gen-go` and `protoc-gen-go-grpc` versions, lint with `buf lint` (`STANDARD`), and commit the generated code. [rule-candidate]
- Embed `Unimplemented<Service>Server` by value in every server type. [rule-candidate]
- Return `status` errors from handlers; a plain error reaches clients as `Unknown`. [rule-candidate]
- In handlers, stop on `ctx.Done()`; do not test for `context.DeadlineExceeded`.
- Shut down with health `Shutdown()`, then `GracefulStop` under a timer that calls `Stop`. [rule-candidate]
- Test services over `bufconn` with a `passthrough:///` target.
- Set keepalive on both sides together: a client `Time` at or above the server's `MinTime`, and the server's `PermitWithoutStream: true` whenever clients ping idle connections; test it over real TCP, not `bufconn`. [rule-candidate]

## Verification status
- Verified: 93 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-13

## References
- `go/lab-setup.md` — the Go 1.27.4 lab. This doc's runs: `research/go/go-ecosystem-2026-12-12/` (`run.sh`; outputs `out/codegen.txt`, `out/grpc.txt`, and `out/grpc-repeat.txt` with five more runs), `--network none`, linux/amd64, 2026-12-12; the keepalive follow-up `run-keepalive.sh` with `cmd/kalab` (outputs `out/keepalive.txt` and the full grpc-go log of one scenario in `out/keepalive-grpclog.txt`), same image and host, 2026-12-13. [^lab]
- [grpc package](https://pkg.go.dev/google.golang.org/grpc) — gRPC authors, v1.86.0 (shown on 2026-12-12). Rank 1. Backs: How it works 4, 7, 8, 9; Edge cases (`ChainUnaryInterceptor` order, `Header`/`Trailer`/`SetHeader`/`SetTrailer`, `GracefulStop` versus `Stop`, `NewClient` and the `dns` default, `Dial` deprecated). [^grpc-pkg]
- [status package](https://pkg.go.dev/google.golang.org/grpc/status) — gRPC authors, v1.86.0. Rank 1. Backs: How it works 6, Edge cases (`FromError` on wrapped errors, `Convert`). [^status-pkg]
- [metadata package](https://pkg.go.dev/google.golang.org/grpc/metadata) — gRPC authors, v1.86.0. Rank 1. Backs: How it works 7, Edge cases (lowercase keys, `AppendToOutgoingContext`, `FromIncomingContext`, `grpc-` reserved). [^md-pkg]
- [health package](https://pkg.go.dev/google.golang.org/grpc/health) — gRPC authors, v1.86.0. Rank 1. Backs: How it works 8 (`Shutdown` sets `NOT_SERVING`). [^health-pkg]
- [keepalive package](https://pkg.go.dev/google.golang.org/grpc/keepalive) — gRPC authors, v1.86.0. Rank 1. Backs: How it works 9, Edge cases (10 s minimum, `PermitWithoutStream` on both sides, `MinTime` 5 minutes, `Time` doubles, `MaxConnectionIdle`, `MaxConnectionAge` jitter and grace; read 2026-12-13). [^ka-pkg]
- [bufconn package](https://pkg.go.dev/google.golang.org/grpc/test/bufconn) — gRPC authors, v1.86.0. Rank 1. Backs: How it works 10, Trade-offs. [^bufconn-pkg]
- [proto package](https://pkg.go.dev/google.golang.org/protobuf/proto) — Go Protocol Buffers authors, v1.36.12. Rank 1. Backs: How it works 2, Edge cases (`Equal`, `Clone`). [^proto-pkg]
- [protoc-gen-go-grpc README](https://github.com/grpc/grpc-go/blob/master/cmd/protoc-gen-go-grpc/README.md) — gRPC authors, living (read 2026-12-12). Rank 1. Backs: How it works 2, Edge cases (embed by value, `require_unimplemented_servers`). [^gen-readme]
- [internal/transport/http2_server.go at v1.86.0](https://github.com/grpc/grpc-go/blob/v1.86.0/internal/transport/http2_server.go) — gRPC authors, 2026. Rank 1. Backs: How it works 9, Edge cases (the handler's context is `context.WithTimeout` when the call carries a timeout; `maxPingStrikes = 2`, the 2-hour no-stream rule and the strike reset in `handlePing`; `max_idle`/`max_age` drain with two `GOAWAY`s; the up-to-1 s wait before closing the socket; read 2026-12-13). [^transport-src]
- [Quick start (Go)](https://grpc.io/docs/languages/go/quickstart/) — gRPC project, living. Rank 1. Backs: How it works 1 (plugin install commands). [^quickstart]
- [Basics tutorial (Go)](https://grpc.io/docs/languages/go/basics/) — gRPC project, living. Rank 1. Backs: How it works 3. [^basics]
- [Interceptors](https://grpc.io/docs/guides/interceptors/) — gRPC project, living. Rank 1. Backs: How it works 4. [^icpt-guide]
- [Error handling](https://grpc.io/docs/guides/error/) — gRPC project, living. Rank 1. Backs: How it works 6, Trade-offs. [^error-guide]
- [Metadata](https://grpc.io/docs/guides/metadata/) — gRPC project, living. Rank 1. Backs: How it works 7. [^md-guide]
- [Health checking](https://grpc.io/docs/guides/health-checking/) — gRPC project, living. Rank 1. Backs: How it works 8. [^health-guide]
- [Graceful shutdown](https://grpc.io/docs/guides/server-graceful-stop/) — gRPC project, living. Rank 1. Backs: How it works 8, Edge cases. [^stop-guide]
- [Keepalive](https://grpc.io/docs/guides/keepalive/) — gRPC project, living. Rank 1. Backs: How it works 9, Edge cases (`too_many_pings`, about one minute). [^ka-guide]
- [Go generated code guide](https://protobuf.dev/reference/go/go-generated/) — Protocol Buffers project, living. Rank 1. Backs: How it works 1–2 (`go_package`, `paths=source_relative`, nil-safe getters). [^gogen]
- [ProtoJSON format](https://protobuf.dev/programming-guides/json/) — Protocol Buffers project, living. Rank 1. Backs: Worked example 9. [^json]
- [buf.gen.yaml v2](https://buf.build/docs/configuration/v2/buf-gen-yaml/) — Buf Technologies, living (buf v1.76.0 run). Rank 1. Backs: How it works 1, Trade-offs. [^bufgen]
- [Rules and categories (lint)](https://buf.build/docs/lint/rules/) — Buf Technologies, living. Rank 1. Backs: How it works 1 (`STANDARD` default and rules). [^buflint]

## Related
- `grpc/reliability/deadlines-cancellation-retries.md` — deadlines across hops, retries, status codes.
- `grpc/operations/load-balancing-on-kubernetes.md` — `dns:///`, `round_robin` and `MaxConnectionAge`.
- `go/ecosystem/opentelemetry-tracing.md` — `otelgrpc` stats handlers on the same service.
- `go/concurrency/context-and-cancellation.md` — the `ctx` a handler receives.
- `documentation/interface-description-standards.md` — `buf breaking` categories.
