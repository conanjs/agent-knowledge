---
schema: deep-dive/v1
topic: dotnet/app-model
status: draft
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12)", "Grpc.AspNetCore and Grpc.Net.Client 2.85.0, Google.Protobuf 3.36.2, Grpc.Tools 2.86.0", "SignalR server from Microsoft.AspNetCore.App 10.0.12; Microsoft.AspNetCore.SignalR.Client 10.0.12", "lab: Windows 11 x64 native, h2c and plain HTTP on 127.0.0.1, no TLS"]
last-updated: 2026-12-04
last-verified: 2026-12-04
synthesized-into:
  - { path: dotnet/app-model/grpc-and-signalr.md, on: 2026-12-04 }
tags: [dotnet, aspnet-core, grpc, protobuf, h2c, http2, deadlines, cancellation, signalr, hubs, groups, websockets, reconnect]
ranked-sources: true
---

# gRPC services and clients, and SignalR hubs, in ASP.NET Core: deep dive

## Summary
**TL;DR:** gRPC (gRPC Remote Procedure Calls) in ASP.NET Core is a contract-first RPC (remote procedure call) system over HTTP/2: a `.proto` file generates a service base class and a client class, the server maps the service with `MapGrpcService`, and the client calls it through a reusable `GrpcChannel` ✅[^grpcsvc] ✅[^grpcclient]. A call has no deadline unless the client sets one; when it passes, the client gets `DeadlineExceeded` at once while the server method keeps running until it observes `ServerCallContext.CancellationToken` ✅[^deadline] ✅[^lab]. SignalR is a push channel: clients call hub methods and the hub calls client handlers by name, to all clients, one client or a named group ✅[^hubs]. A new hub instance serves every call, groups live in server memory, and after an automatic reconnect a client has a new connection ID and no group memberships until it joins again ✅[^hubs] ✅[^sigclient] ✅[^groups] ✅[^lab].
**Use this when:** adding a gRPC service or client or a SignalR hub to a .NET app; a gRPC call fails with `DeadlineExceeded`, `Cancelled`, `Unknown` or `HTTP_1_1_REQUIRED`; SignalR messages stop reaching a group after a reconnect; or a client method named `…Async` never runs.
**Depth:** gRPC unary and server-streaming calls, h2c (HTTP/2 over cleartext TCP, without TLS) endpoints, deadlines (honoured, ignored, in the past, local time), cancellation by token and by `Dispose`, error statuses, channel reuse; SignalR hub lifetime, `Clients` targets, groups, strongly typed hubs and the `Async` suffix, error messages, automatic reconnect after a server restart and after a dropped TCP connection, `Context.Abort()`, running out of retries, and a failed first start. All on .NET 10.0.12 in the lab (`research/dotnet/grpc-signalr-2026-12-04/`). Not covered: TLS, client and bidirectional streaming, gRPC-Web, retries, SignalR scale-out.

## 1. Mental model

**Analogy:** gRPC is a **phone call with a printed script**: both sides hold the same script (`.proto`), the caller can say "hang up if this takes longer than 5 seconds" (deadline) or hang up at any moment (cancellation), and every call ends with a status code. SignalR is a **radio studio with walkie-talkies**: listeners keep a line open, the studio can speak to everyone, to one listener, or to a "room" (group) it keeps on a whiteboard. If a listener's line drops and comes back, the listener gets a new badge number (connection ID), and the whiteboard no longer lists them in any room.

| Term | Plain meaning | Example |
|---|---|---|
| Protocol Buffers (`.proto`) | The contract: messages and services, compiled into C# by `Grpc.Tools` ✅[^grpcsvc] | `rpc Count (CountRequest) returns (stream CountReply);` |
| Channel | A long-lived connection to one server that many clients share ✅[^grpcclient] | `GrpcChannel.ForAddress("http://127.0.0.1:5000")` |
| Deadline | The UTC (Coordinated Universal Time) moment after which the call is abandoned ✅[^deadline] | `deadline: DateTime.UtcNow.AddSeconds(5)` |
| h2c | HTTP/2 without TLS; needs an endpoint that speaks only HTTP/2 ✅[^grpcsvc] | `listenOptions.Protocols = HttpProtocols.Http2` |
| Hub | The SignalR server class whose public methods clients call ✅[^hubs] | `class ChatHub : Hub<IChatClient>` |
| Group | A named set of connection IDs, kept in server memory ✅[^groups] | `Groups.AddToGroupAsync(Context.ConnectionId, "room1")` |

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```text
gRPC  unary over h2c                         → "Hello World", status OK, server saw protocol=HTTP/2, deadline=DateTime.MaxValue
gRPC  deadline 300 ms, method waits 2000 ms  → client RpcException StatusCode=DeadlineExceeded; server token fired
gRPC  h2c call to an Http1AndHttp2 endpoint  → StatusCode=Internal … HTTP/2 error code 'HTTP_1_1_REQUIRED'
SignalR server restart, WithAutomaticReconnect → Reconnecting, Reconnected, new ConnectionId; room1 message not delivered until Join again
```

## 2. Concept architecture

```
 gRPC                                                   SignalR
 lab.proto ──Grpc.Tools (protoc)──► GreeterBase          ChatHub : Hub<IChatClient>   (server, shared framework)
                                └─► GreeterClient        HubConnection                (Microsoft.AspNetCore.SignalR.Client)
 client ──GrpcChannel (HTTP/2, h2c or TLS)──► Kestrel     client ──negotiate, then WebSockets──► Kestrel
   CallOptions: deadline, CancellationToken                 InvokeAsync / SendAsync ─► hub method (new hub instance per call)
 Kestrel ─► routing ─► MapGrpcService<GreeterService>     hub ─► Clients.All / Caller / Group(name) ─► client On("Name") handlers
   ServerCallContext: Deadline, CancellationToken         Groups: in-memory map group → connection IDs (per server)
```
The gRPC server needs the `Grpc.AspNetCore` package, `AddGrpc` and `MapGrpcService` ✅[^grpcsvc]; the client needs `Grpc.Net.Client` ✅[^grpcclient]. The SignalR server ships in the shared framework and needs `AddSignalR` and `MapHub` ✅[^hubs]; the .NET client needs `Microsoft.AspNetCore.SignalR.Client` ✅[^sigclient]. In the lab one process held both sides and called itself over 127.0.0.1 sockets, and the default SignalR transport was WebSockets ✅[^lab].

## 3. How it works

### 3.1 gRPC: endpoints, channels and calls
1. **Endpoint.** Kestrel gRPC endpoints need HTTP/2, and gRPC checks that `HttpRequest.Protocol` is `HTTP/2` ✅[^grpcsvc]. Without TLS there is no ALPN (Application-Layer Protocol Negotiation), so an `Http1AndHttp2` endpoint falls back to HTTP/1.1 and gRPC fails; an h2c endpoint must be `Http2` only ✅[^grpcsvc]. Kestrel logs this at start-up: "HTTP/2 is not enabled for 127.0.0.1:…", "Connections to this endpoint will use HTTP/1.1." ✅[^lab]
2. **Channel and client.** `GrpcChannel.ForAddress` creates the expensive, reusable, thread-safe part; generated clients on top of it are cheap ✅[^grpcclient]. An `http://` address means no TLS, and the security of channel and endpoint must match ✅[^grpcclient]. In the lab three clients on one channel made concurrent calls and all three answered ✅[^lab].
3. **Unary call.** The client sends one message and gets one reply; each unary method gets an `…Async` method and a blocking one, and the blocking one is not for async code ✅[^grpcclient] ✅[^lab].
4. **Server streaming.** The client reads with `ResponseStream.MoveNext()` or `ReadAllAsync()` until the stream ends, and must dispose the call ✅[^grpcclient]. In the lab `Count(5)` gave `[1,2,3,4,5]` and status `OK` ✅[^lab].
5. **Server side.** The service method gets the request and a `ServerCallContext`, which exposes `Deadline`, `CancellationToken` and, through `GetHttpContext()`, the HTTP/2 request ✅[^grpcsvc] ✅[^deadline]. With no deadline, `ServerCallContext.Deadline` was `DateTime.MaxValue` ✅[^lab].

### 3.2 gRPC: deadlines and cancellation
1. **No default.** A call is not time-limited unless the client sets `deadline`; the value is a UTC time, and a past time fails at once ✅[^deadline]. A deadline in `DateTimeKind.Local` threw `InvalidOperationException` ("Deadline must have a kind DateTimeKind.Utc or be equal to DateTime.MaxValue or DateTime.MinValue.") before any request left the client ✅[^lab].
2. **Client side.** When the deadline passes the client aborts the HTTP request and throws `RpcException` with `StatusCode.DeadlineExceeded` ✅[^deadline] ✅[^lab]. A deadline already in the past also gave `DeadlineExceeded`, and the service method never ran ✅[^lab].
3. **Server side.** The server aborts the request and raises `ServerCallContext.CancellationToken`, but the method runs on until it returns ✅[^deadline]. In the lab a method that passed the token to `Task.Delay` was cancelled; one that ignored it ran to its end and then saw `IsCancellationRequested=True` ✅[^lab].
4. **Cancellation.** The client cancels with `CallOptions.CancellationToken` or by disposing the call ✅[^deadline]. Cancelling the token after 3 streamed messages gave `RpcException` `StatusCode=Cancelled`, `Detail="Call canceled by the client."`, and the server's token fired after it had sent 3 ✅[^lab]. Disposing after 2 messages stopped the server after 2; a later `MoveNext()` threw `ObjectDisposedException`, not `RpcException` ✅[^lab].
5. **Propagation.** A service that calls another service should pass `context.Deadline` on, or use the client factory's `EnableCallContextPropagation`, which takes the smallest deadline ✅[^deadline] (not run here).

### 3.3 gRPC: errors
- A service that throws `RpcException(new Status(StatusCode.NotFound, "no such item"), trailers)` sends that status, detail and trailer to the client ✅[^lab]; trailers are readable from `RpcException.Trailers` ✅[^grpcclient].
- Any other exception reached the client as `StatusCode.Unknown`, `Detail="Exception was thrown by handler."`, without the exception's message; the server logged the full exception ✅[^lab].

### 3.4 SignalR: hubs, clients and groups
1. **Hub lifetime.** SignalR creates the hub for each invocation, so hub properties cannot hold state; scoped services live as long as one invocation ✅[^hubs]. Two calls on one connection got two hub instances ✅[^lab].
2. **Targets.** `Clients.All`, `Caller`, `Others`, `Client(id)`, `Group(name)`, `User(id)` and their variants each send to a set of connections ✅[^hubs]. In the lab a message to `room1` reached A and B, not C; one to `All` reached all three ✅[^lab].
3. **Strongly typed hubs.** `Hub<IChatClient>` replaces `SendAsync("Name", …)` with interface calls checked at compile time ✅[^hubs]. The method name sent is the interface method's name, `Async` suffix included ✅[^hubs]: `ReceiveAsync(...)` reached only the client that had registered `On("ReceiveAsync")`; the other, which had registered only `On("Receive")`, logged the warning "Failed to find handler for 'ReceiveAsync' method." and a `fail` line "Failed to bind arguments received in invocation '(null)' of 'ReceiveAsync'. System.IO.InvalidDataException: Invocation provides 1 argument(s) but target expects 0.", dropped the message and stayed connected ✅[^lab]. Corrected on 2026-12-04: this sentence said "and nothing else happened"; `out-signalr.txt` S3 also shows the `fail` line. The .NET client still registers handlers by name with `On` ✅[^sigclient].
4. **Groups.** `Groups.AddToGroupAsync` adds a connection ID to a group; adding twice is safe ✅[^groups] ✅[^lab]. Groups are kept in memory, are lost on a server restart, cannot be counted, and are not a security feature ✅[^groups].
5. **Invoke versus send.** `InvokeAsync` completes when the hub method returns and faults if it throws; `SendAsync` completes when the message is sent ✅[^sigclient]. `SendAsync("Fail", …)` to a throwing method completed without an exception ✅[^lab].
6. **Errors.** A hub exception does not close the connection, and clients get a generic message unless the hub throws `HubException` ✅[^hubs]. In 10.0.12 the client message was "An unexpected error occurred invoking 'Fail' on the server." for an `InvalidOperationException`, and the same text followed by "HubException: quota exceeded for room1" for a `HubException`; an unknown method gave "Failed to invoke 'NoSuchMethod' due to an error on the server. HubException: Method does not exist."; the connection stayed `Connected` ✅[^lab].

### 3.5 SignalR: connection loss and reconnect
1. **Default: no reconnect.** Without `WithAutomaticReconnect` the client does not reconnect ✅[^sigclient]; client C went to `Disconnected` and raised `Closed` with the `WebSocketException` when the server stopped ✅[^lab].
2. **With `WithAutomaticReconnect`.** The client moves to `Reconnecting` and raises `Reconnecting`, then on success `Reconnected` with a new connection ID; after the last failed attempt it raises `Closed` ✅[^sigclient]. The default waits are 0, 2, 10 and 30 seconds; a custom list or `IRetryPolicy` changes them ✅[^sigclient].
3. **Server restart** (S6). A and B went `Reconnecting` → `Reconnected` with new connection IDs; the new server ran `OnConnectedAsync` for each; a message to `room1` reached nobody until both called `Join` again ✅[^lab], as the groups page says for restarts and reconnects ✅[^groups].
4. **Dropped TCP connection, same server** (S7). The in-flight `InvokeAsync` failed with `WebSocketException`; B reconnected with a new connection ID and no longer received `room1` messages, while A, which had not dropped, still did ✅[^lab].
5. **`Context.Abort()`** (S8). The client raised `Closed` with no error and stayed `Disconnected`: automatic reconnect did not start, and the pending `InvokeAsync` ended with `TaskCanceledException` ✅[^lab]. The source explains why the abort is final. `Context.Abort()` calls the connection's `Abort()` ✅[^sigctx], which sets the connection's `AllowReconnect` flag to `false` before aborting ✅[^sigconn]; on disconnect the server sends a close message built from that flag, here with no error and `allowReconnect` false ✅[^sighandler]; the .NET client, on a close message whose `AllowReconnect` is false, marks the connection as stopping, then goes to `Disconnected` and raises `Closed` instead of starting `ReconnectAsync`, whatever its retry policy ✅[^sigcli]. The docs pages read (the .NET client's "Handle lost connection" section, and the hubs page, which lists `Abort` only as "Aborts the connection.") do not explain it. `Abort()` also turns off stateful reconnect when that is in use ✅[^sigconn]; the lab did not use it. (Settled on 2026-12-04 by T-201 from the ASP.NET Core v10.0.12 source, excerpts `research/_audit/t201-sources-2026-12-04/dotnet/signalr-01` to `signalr-08`: this sentence read "Why the server-side abort is treated as a final close is not explained on the pages read.", marked unverified.)
6. **Retries exhausted** (S8b). With a custom policy of 0, 0.5, 1, 1 and 2 s, B first reconnected once while the server was shutting down (`Reconnecting`, `Reconnected`, server `OnConnectedAsync`), lost that connection too, then, with the server gone, ran its five attempts and raised `Closed` with `OperationCanceledException: Reconnect retries have been exhausted after 5 failed attempts and 00:00:14.7505938 elapsed. Disconnecting.` ✅[^lab] Corrected on 2026-12-04: the elapsed time read `00:00:14.7389760`, which is not in `out-signalr.txt`; the raw line says `00:00:14.7505938`. The brief first reconnect was added from the same output.
7. **First start.** `WithAutomaticReconnect` does not retry a failed `StartAsync` ✅[^sigclient]; it threw `HttpRequestException` and the state stayed `Disconnected` ✅[^lab].
8. **Server view.** `OnDisconnectedAsync` gets `null` for an intentional disconnect and an exception for an error such as a network failure ✅[^hubs]. In the lab every disconnect the server caused (shutdown, `HttpContext.Abort()`, `Context.Abort()`) arrived with `exception=null` ✅[^lab]; a client-side network failure was not tried.

## 4. Worked examples

### 4.1 A stuck backend call with and without the token (lab `out-grpc.txt`, G3 and G4 ✅[^lab])
| Step | Client | Server |
|---|---|---|
| 1 | `SlowAsync(delay 2000, honour)` with `deadline: UtcNow + 300 ms` | `Slow start … deadline=set (Utc)` |
| 2 | `RpcException StatusCode=DeadlineExceeded` | `CancellationToken fired; the delay was cancelled` |
| 3 | Same with `delay 1000`, token ignored | — |
| 4 | `DeadlineExceeded` again | `the method ran to its end; IsCancellationRequested=True` |
The client's view is identical; only the server shows the wasted second in step 4.

### 4.2 A chat room across a server restart (lab `out-signalr.txt`, S2 and S6 ✅[^lab])
| Step | Action | Result |
|---|---|---|
| 1 | A, B `Join("room1")`; A `SendToGroup("room1")` | A and B receive, C does not |
| 2 | Server stops and a new one starts on the same port | A, B: `Reconnecting` → `Reconnected`, new connection IDs; C (no automatic reconnect): `Closed` |
| 3 | B `SendToGroup("room1")` | Nobody receives |
| 4 | A, B `Join("room1")`, B sends again | A and B receive |
The fix is to rejoin groups in the client's `Reconnected` handler, or in `OnConnectedAsync` from state the server can look up. Both worked in the T-200 re-run, after a dropped TCP connection on the same server and after a server restart: client A, which joined `room1` once, got nothing after either reconnect; client B, which called `Join("room1")` again in its `Reconnected` handler, and client Q, whose URL carried `?room=room1` and whom `OnConnectedAsync` added to the group on every connect, both received ✅[^rerun] (`t200-rerun/out/n3-rejoin.txt:28–46, 63–105`). In the restart case each client reconnected twice (first to the server that was shutting down, then, after a `TimeoutException` "Server timeout … elapsed", to the new one), and both fixes ran again on each reconnect ✅[^rerun] (`t200-rerun/out/n3-rejoin.txt:57–60, 71, 75, 91, 103`). Not tried: group state kept in a database, and messages sent while a client is still reconnecting. (Settled on 2026-12-04 by the T-200 re-run: this sentence was marked "(analysis, ours)" and unverified.)

## 5. Reference & invariants

| Fact | Value | Source |
|---|---|---|
| Default gRPC deadline | none (`ServerCallContext.Deadline` = `DateTime.MaxValue`) | ✅[^deadline] ✅[^lab] |
| Deadline kind | UTC; `Local` throws `InvalidOperationException` | ✅[^deadline] ✅[^lab] |
| Deadline passed | client `DeadlineExceeded`; server token raised, method keeps running | ✅[^deadline] ✅[^lab] |
| Client cancel | `Cancelled`, "Call canceled by the client." | ✅[^lab] |
| Unhandled service exception | `Unknown`, "Exception was thrown by handler." | ✅[^lab] |
| h2c endpoint | `HttpProtocols.Http2`; `Http1AndHttp2` without TLS → `HTTP_1_1_REQUIRED` | ✅[^grpcsvc] ✅[^lab] |
| Hub instance | one per invocation | ✅[^hubs] ✅[^lab] |
| Default reconnect | off; `WithAutomaticReconnect()` = 0, 2, 10, 30 s, then `Closed` | ✅[^sigclient] |
| After reconnect | new `ConnectionId`, no group membership | ✅[^sigclient] ✅[^groups] ✅[^lab] |
| Client method name of `Hub<T>` | interface method name, `Async` kept | ✅[^hubs] ✅[^lab] |
| Packages | `Grpc.AspNetCore` (server), `Grpc.Net.Client` (client), `Microsoft.AspNetCore.SignalR.Client` (.NET client); SignalR server in the shared framework | ✅[^grpcsvc] ✅[^grpcclient] ✅[^sigclient] ✅[^hubs] |

## 6. Trade-offs, pitfalls & misconceptions

| Pitfall or belief | What is true |
|---|---|
| "gRPC calls time out by default" | No default deadline; set one on every call ✅[^deadline] |
| Deadline from `DateTime.Now` | Throws `InvalidOperationException` before sending ✅[^lab] |
| Service code ignores `context.CancellationToken` | The client gives up, the server keeps working ✅[^deadline] ✅[^lab] |
| Plain-HTTP gRPC on a default Kestrel endpoint | Falls back to HTTP/1.1, call fails with `HTTP_1_1_REQUIRED` ✅[^grpcsvc] ✅[^lab] |
| A new `GrpcChannel` per call | Channels are expensive; reuse one, create clients freely ✅[^grpcclient] |
| Reading a disposed streaming call | `ObjectDisposedException`, not `RpcException` ✅[^lab] |
| Exception messages reach gRPC clients | Only `RpcException` status and detail do; others become `Unknown` ✅[^lab] |
| State in hub fields | Lost: a new hub per call ✅[^hubs] ✅[^lab] |
| `IChatClient.ReceiveAsync` handled by `On("Receive")` | Name mismatch; message dropped with a client warning ✅[^hubs] ✅[^lab] |
| "Reconnect restores groups" | It does not, on a restart or on the same server ✅[^groups] ✅[^lab] |
| `HubException` text reaches the client "unmodified" | In 10.0.12 it arrives after the generic prefix ✅[^lab]; the hubs page says the whole message is sent ✅[^hubs] |
| `WithAutomaticReconnect` covers start-up | It does not retry the first `StartAsync` ✅[^sigclient] ✅[^lab] |
| `Context.Abort()` to make a client reconnect | The client closes for good ✅[^lab] |
| Groups as access control | Not a security feature; remove members explicitly when rights change ✅[^groups] |

## References
- `research/dotnet/grpc-signalr-2026-12-04/` ([README](../../../research/dotnet/grpc-signalr-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, Grpc.AspNetCore and Grpc.Net.Client 2.85.0, Google.Protobuf 3.36.2, Grpc.Tools 2.86.0, Microsoft.AspNetCore.SignalR.Client 10.0.12; project `GsLab`, `run-windows.ps1`; outputs `out-build.txt`, `out-grpc.txt` (G1–G11), `out-signalr.txt` (S1–S9), `out-downloads.txt`. [^lab]
- `research/dotnet/grpc-signalr-2026-12-04/t200-rerun/` ([README](../../../research/dotnet/grpc-signalr-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04 on the same machine, SDK, runtime and packages (restored offline from the lab's NuGet folder): `GsLab` with an added `rejoin` mode (no rejoin, rejoin in `Reconnected`, join in `OnConnectedAsync` from the query string; a dropped connection, then a server restart), `run-t200.ps1`; output `out/n3-rejoin.txt`. Backs: §4.2. [^rerun]
- [gRPC services with ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/grpc/aspnetcore?view=aspnetcore-10.0) — Microsoft, 2023-09-21 (updated 2026-12-02). Rank 1. Backs: Summary, §1, §2, §3.1, §5, §6. [^grpcsvc]
- [Call gRPC services with the .NET client](https://learn.microsoft.com/en-us/aspnet/core/grpc/client?view=aspnetcore-10.0) — Microsoft, 2025-03-06 (updated 2026-12-02). Rank 1. Backs: Summary, §1, §2, §3.1, §3.3, §5, §6. [^grpcclient]
- [Reliable gRPC services with deadlines and cancellation](https://learn.microsoft.com/en-us/aspnet/core/grpc/deadlines-cancellation?view=aspnetcore-10.0) — Microsoft, 2020-09-07 (updated 2026-12-02). Rank 1. Backs: Summary, §1, §3.1, §3.2, §5, §6. [^deadline]
- [Use hubs in ASP.NET Core SignalR](https://learn.microsoft.com/en-us/aspnet/core/signalr/hubs?view=aspnetcore-10.0) — Microsoft, 2026-09-24 (updated 2026-12-02). Rank 1. Backs: Summary, §1, §2, §3.4, §3.5, §5, §6. [^hubs]
- [ASP.NET Core SignalR .NET client](https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client?view=aspnetcore-10.0) — Microsoft, 2026-10-27 (updated 2026-12-02). Rank 1. Backs: Summary, §2, §3.4, §3.5, §5, §6. [^sigclient]
- [Manage users and groups in SignalR](https://learn.microsoft.com/en-us/aspnet/core/signalr/groups?view=aspnetcore-10.0) — Microsoft, 2024-04-04 (updated 2026-12-02). Rank 1. Backs: Summary, §1, §3.4, §3.5, §5, §6. [^groups]
- [DefaultHubCallerContext.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/server/Core/src/Internal/DefaultHubCallerContext.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: §3.5 item 5 (`Context.Abort()` calls the connection's `Abort()`, line 40); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/signalr-01-DefaultHubCallerContext.txt`. [^sigctx]
- [HubConnectionContext.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/server/Core/src/HubConnectionContext.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: §3.5 item 5 (`Abort()` disables stateful reconnect and sets `_allowReconnect = false`, lines 497–508; the flag starts `true`, line 46); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/signalr-02-HubConnectionContext.txt`. [^sigconn]
- [HubConnectionHandler.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/server/Core/src/HubConnectionHandler.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: §3.5 item 5 (the close message sent on disconnect carries `connection.AllowReconnect`, lines 216–217 and 239–256; `CloseMessage.Empty` has `AllowReconnect` false, `CloseMessage.cs` lines 14–27; the hub protocol's `allowReconnect` field, `HubProtocol.md` lines 485–487); excerpts `research/_audit/t201-sources-2026-12-04/dotnet/signalr-03-HubConnectionHandler.txt`, `signalr-04-CloseMessage.txt`, `signalr-05-HubProtocol-spec.txt`. [^sighandler]
- [HubConnection.cs (.NET client), v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/clients/csharp/Client.Core/src/HubConnection.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: §3.5 item 5 (a close message with `AllowReconnect` false sets `Stopping`, lines 1669–1673; `Stopping` skips `ReconnectAsync`, lines 1750–1767); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/signalr-06-HubConnection-client.txt`. [^sigcli]

## Related
- `dotnet/app-model/grpc-and-signalr.md` — the concept doc distilled from this deep dive.
- `dotnet/app-model/aspnet-core-pipeline.md` — Kestrel, routing and endpoints that both features plug into.
- `dotnet/app-model/httpclient-and-ihttpclientfactory.md` — the `HttpClient` under `GrpcChannel` and the client factory.
- `dotnet/app-model/dependency-injection.md` — service lifetimes inside gRPC services and hubs.
- `dotnet/async/tasks-and-async-await.md` — cancellation tokens and async streams.
