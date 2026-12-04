---
schema: knowledge-doc/v1
type: concept
topic: dotnet/app-model
status: draft
applies-to: [".NET 10 (SDK 10.0.401, runtime 10.0.12)", "Grpc.AspNetCore and Grpc.Net.Client 2.85.0, Google.Protobuf 3.36.2, Grpc.Tools 2.86.0", "SignalR server from Microsoft.AspNetCore.App 10.0.12; Microsoft.AspNetCore.SignalR.Client 10.0.12", "lab: Windows 11 x64 native, h2c and plain HTTP on 127.0.0.1, no TLS"]
last-verified: 2026-12-04
last-updated: 2026-12-04
derived-from: [dotnet/app-model/grpc-and-signalr-deep-dive.md]
tags: [dotnet, aspnet-core, grpc, protobuf, h2c, deadlines, cancellation, signalr, hubs, groups, reconnect]
ranked-sources: true
---

# gRPC services and clients, and SignalR hubs, in ASP.NET Core

## Summary
**TL;DR:** gRPC (gRPC Remote Procedure Calls) is request-and-reply between services over HTTP/2, from a `.proto` contract: the client holds a reusable `GrpcChannel`, sets a deadline on each call, and gets a status code back ✅[^grpcsvc] ✅[^grpcclient]. There is no default deadline, and a passed deadline stops only the client: the server method runs on unless it uses `ServerCallContext.CancellationToken` ✅[^deadline] ✅[^lab]. SignalR is server push over a long-lived connection: a hub, created anew for every call, sends to all clients, one client or a group ✅[^hubs] ✅[^lab]. Groups live in server memory and are not restored after a reconnect, which also brings a new connection ID ✅[^groups] ✅[^sigclient] ✅[^lab].
**Use this when:** choosing between gRPC and SignalR, adding either to an ASP.NET Core app, or debugging `DeadlineExceeded`, `Cancelled`, `Unknown` or `HTTP_1_1_REQUIRED` from gRPC, or SignalR messages lost after a reconnect.
**Not this doc:** every lab case (G1–G11, S1–S9) → `dotnet/app-model/grpc-and-signalr-deep-dive.md`; Kestrel, routing and middleware → `dotnet/app-model/aspnet-core-pipeline.md`; `HttpClient` and its factory → `dotnet/app-model/httpclient-and-ihttpclientfactory.md`.

## Problem
- A gRPC call from a service hangs for minutes: nobody set a deadline.
- After adding a deadline, clients see `DeadlineExceeded`, yet the server's CPU (central processing unit) and database load stay the same.
- A gRPC client on plain `http://` gets `StatusCode=Internal … HTTP_1_1_REQUIRED` from a Kestrel endpoint that serves HTTP/2 to browsers.
- A gRPC client sees only "Exception was thrown by handler." where the server threw a detailed error.
- In SignalR, a chat room goes quiet for a user after their Wi-Fi blips, though the client shows `Connected`.
- A strongly typed hub calls `ReceiveAsync`, and the client's `Receive` handler never runs.

## Mental model
**Analogy:** gRPC is a phone call with a printed script: both sides read from the same script (`.proto`), the caller can say "hang up after 5 seconds" (deadline) or hang up any time (cancellation), and the line closes with a status. SignalR is a radio studio with walkie-talkies: listeners keep a line open; the studio talks to everyone, to one listener, or to a "room" written on its whiteboard (a group). A listener whose line drops comes back with a new badge number and is on no room list.

**Artifact** (lab, .NET 10.0.12 ✅[^lab]):
```text
gRPC   SayHello over h2c, no deadline        → "Hello World", OK; server: protocol=HTTP/2, deadline=DateTime.MaxValue
gRPC   Slow(1000 ms, token ignored), 300 ms deadline → client DeadlineExceeded; server ran to its end, IsCancellationRequested=True
gRPC   Count(10), client cancels after 3     → Cancelled "Call canceled by the client."; server stopped after 3
SignalR server restart with WithAutomaticReconnect → Reconnecting → Reconnected (new ConnectionId); room1 silent until Join
```

## How it works
Actors: the `.proto` contract and `Grpc.Tools`, the gRPC client (`GrpcChannel` plus generated client), Kestrel and the gRPC service; the SignalR client (`HubConnection`), the hub, and the in-memory group store.

1. **Contract and packages.** `Grpc.Tools` compiles `<Protobuf Include="…" GrpcServices="Server|Client|Both" />` into a service base class and a client class ✅[^grpcsvc]. The server needs `Grpc.AspNetCore`, `AddGrpc` and `MapGrpcService<T>` ✅[^grpcsvc]; the client `Grpc.Net.Client` ✅[^grpcclient]. The SignalR server is in the shared framework (`AddSignalR`, `MapHub<T>`) ✅[^hubs]; the .NET client is `Microsoft.AspNetCore.SignalR.Client` ✅[^sigclient].
2. **Transport.** gRPC needs HTTP/2. Without TLS (Transport Layer Security) there is no protocol negotiation, so an h2c endpoint must allow only `HttpProtocols.Http2`; an `Http1AndHttp2` endpoint serves HTTP/1.1 and gRPC fails ✅[^grpcsvc], with `HTTP_1_1_REQUIRED` in 10.0.12 ✅[^lab]. SignalR negotiated WebSockets over plain HTTP/1.1 ✅[^lab].
3. **gRPC calls.** The client reuses one channel (expensive, thread-safe) and creates clients freely ✅[^grpcclient]. A unary call returns one reply; a server-streaming call is read with `ReadAllAsync()` and must be disposed ✅[^grpcclient] ✅[^lab].
4. **Deadline.** The client sends a UTC deadline with the call; there is none by default ✅[^deadline]. A `DateTime.Now`-based deadline threw `InvalidOperationException` before sending ✅[^lab]. When it passes, the client throws `DeadlineExceeded` at once; the server cancels `ServerCallContext.CancellationToken`, and the method stops only if it passes that token on ✅[^deadline] ✅[^lab].
5. **Cancellation and errors.** Cancelling the call's token or disposing the call cancels the server's token ✅[^deadline] ✅[^lab]. A thrown `RpcException` reaches the client with its status, detail and trailers; any other exception arrives as `Unknown`, "Exception was thrown by handler." ✅[^lab]
6. **Hub call.** A client's `InvokeAsync("Method", …)` creates a hub instance, runs the method and returns its result or a `HubException`; `SendAsync` only waits for the send ✅[^hubs] ✅[^sigclient] ✅[^lab]. The hub sends with `Clients.All`, `Caller`, `Group(name)` and others; with `Hub<T>` the client method name is the interface method's name, `Async` suffix kept ✅[^hubs] ✅[^lab].
7. **Groups.** `Groups.AddToGroupAsync(connectionId, name)` records the connection ID in the server's memory ✅[^groups].
8. **Reconnect.** With `WithAutomaticReconnect()` the client waits 0, 2, 10 and 30 s between attempts ✅[^sigclient], raising `Reconnecting`, then `Reconnected` with a new connection ID, or `Closed` when the attempts run out ✅[^sigclient] ✅[^lab]. The lab used a custom list (0, 0.5, 1, 1, 2 s), so the default waits are documented, not measured ✅[^lab]. The new connection is in no group ✅[^groups] ✅[^lab]. Calling `Join` again in the client's `Reconnected` handler, or adding the connection in `OnConnectedAsync` from its query string (`?room=room1`), restored group messages after both a dropped connection and a server restart, while a client that did neither got nothing ✅[^rerun] (`t200-rerun/out/n3-rejoin.txt:45–46, 104–105`). A failed first `StartAsync` is not retried ✅[^sigclient] ✅[^lab].

## Worked example
A dashboard service calls an inventory service over gRPC and pushes stock changes to browsers through a SignalR group per warehouse. Each step ran in the lab ✅[^lab]:

| Step | Action | Result |
|---|---|---|
| 1 | `SayHello` on an `Http2` endpoint at `http://127.0.0.1:…` | `"Hello World"`, `OK` |
| 2 | `Count(5)` streamed | `[1,2,3,4,5]`, `OK` |
| 3 | `Slow(2000 ms)` with a 300 ms deadline, token passed to `Task.Delay` | Client `DeadlineExceeded`; server delay cancelled |
| 4 | `Fail` throws `InvalidOperationException("db-host=…")` | Client `Unknown`, "Exception was thrown by handler."; host name not leaked |
| 5 | Clients A, B `Join("room1")`, A sends to `room1` | A and B get it, C does not |
| 6 | Server restarts | A, B reconnect with new IDs; a `room1` message reaches nobody |
| 7 | A, B `Join("room1")` again | Both receive again |

## Edge cases
| Case | What happens | Why |
|---|---|---|
| Deadline in the past | `DeadlineExceeded`; service method never runs ✅[^lab] | A past time exceeds immediately ✅[^deadline] |
| Deadline with `DateTimeKind.Local` | `InvalidOperationException` on the client ✅[^lab] | Deadlines are UTC ✅[^deadline] |
| `MoveNext()` after `Dispose()` | `ObjectDisposedException` ✅[^lab] | The call object is gone (analysis, ours) ⚠️ unverified |
| `RpcException` with trailers | Status, detail and trailer reach the client ✅[^lab] | Trailers are on `RpcException.Trailers` ✅[^grpcclient] |
| `HubException("quota exceeded…")` | Client text: "An unexpected error occurred invoking 'Fail' on the server. HubException: quota exceeded for room1" ✅[^lab] | Only `HubException` messages are sent ✅[^hubs] |
| Unknown hub method | "Failed to invoke 'NoSuchMethod' … Method does not exist."; still `Connected` ✅[^lab] | Hub errors do not close the connection ✅[^hubs] |
| Server drops one TCP connection | In-flight `InvokeAsync` fails with `WebSocketException`; client reconnects, out of its groups ✅[^lab] | Membership is per connection ✅[^groups] |
| `Context.Abort()` | Client `Closed` with no error, no reconnect ✅[^lab] | `Abort()` sets the connection's `AllowReconnect` to `false`, the server's close message carries it ✅[^sigctx] ✅[^sigconn] ✅[^sighandler], and the .NET client then stops instead of reconnecting ✅[^sigcli]. (Settled on 2026-12-04 by T-201 from the ASP.NET Core v10.0.12 source; this cell read "Not explained on the pages read", marked unverified.) |
| Client without `WithAutomaticReconnect` | `Closed`, stays `Disconnected` ✅[^lab] | Off by default ✅[^sigclient] |
| `OnDisconnectedAsync` on server-caused closes | `exception=null` for shutdown and both aborts ✅[^lab] | `null` means an intentional close ✅[^hubs] |

## Trade-offs
| Option | Gains | Costs |
|---|---|---|
| gRPC | Typed contract, streaming, deadlines and status codes between services ✅[^grpcclient] ✅[^deadline] | HTTP/2 end to end; no group fan-out (analysis, ours) ⚠️ unverified |
| SignalR | Push to all, one user or a group; JS (JavaScript) and .NET clients ✅[^hubs] ✅[^sigclient] | Groups in memory, lost on restart and reconnect ✅[^groups] |
| `Hub<T>` | Compile-time checked client calls ✅[^hubs] | No `SendAsync`; client names must match exactly, `Async` included ✅[^hubs] ✅[^lab] |
| `WithAutomaticReconnect()` | Survives short outages ✅[^sigclient] ✅[^lab] | New connection ID, groups to rejoin, first start not covered ✅[^sigclient] ✅[^lab] |
| h2c inside a trusted network | No certificates to manage ✅[^grpcsvc] | `Http2`-only endpoint; traffic unencrypted; TLS recommended ✅[^grpcsvc] |

## Takeaways
- Set a deadline on every gRPC call, built from `DateTime.UtcNow`. [rule-candidate]
- Pass `ServerCallContext.CancellationToken` to every awaited call in a gRPC service. [rule-candidate]
- Create one `GrpcChannel` per server address and reuse it; dispose streaming calls. [rule-candidate]
- Throw `RpcException` with a status for errors a gRPC client must see; let other exceptions become `Unknown`.
- Rejoin SignalR groups after every `Reconnected` event, and handle a failed first `StartAsync` yourself. [rule-candidate]
- Keep no state in hub fields, and keep `Hub<T>` interface method names identical to the client's `On` names.

## Verification status
- Verified: 80 claims (✅) · Unverified: 2 claims (⚠️) · Last verified: 2026-12-04

## References
- `research/dotnet/grpc-signalr-2026-12-04/` ([README](../../../research/dotnet/grpc-signalr-2026-12-04/README.md)) — lab of 2026-12-04, Windows 11 Pro 10.0.26300 x64, .NET SDK 10.0.401, runtime 10.0.12, Grpc.AspNetCore and Grpc.Net.Client 2.85.0, Google.Protobuf 3.36.2, Grpc.Tools 2.86.0, Microsoft.AspNetCore.SignalR.Client 10.0.12; project `GsLab`, `run-windows.ps1`; outputs `out-grpc.txt`, `out-signalr.txt`, `out-build.txt`, `out-downloads.txt`. [^lab]
- `research/dotnet/grpc-signalr-2026-12-04/t200-rerun/` ([README](../../../research/dotnet/grpc-signalr-2026-12-04/t200-rerun/README.md)) — T-200 re-run of 2026-12-04 on the same machine, SDK, runtime and packages (restored offline): SignalR groups after a dropped connection and after a server restart, with no rejoin, a rejoin in `Reconnected`, and a join in `OnConnectedAsync` from the query string; output `out/n3-rejoin.txt`. Backs: How it works 8. [^rerun]
- `dotnet/app-model/grpc-and-signalr-deep-dive.md` — the deep dive this doc was synthesized from (not a source of facts).
- [gRPC services with ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/grpc/aspnetcore?view=aspnetcore-10.0) — Microsoft, 2023-09-21 (updated 2026-12-02). Rank 1. Backs: Summary, How it works 1–2, Trade-offs. [^grpcsvc]
- [Call gRPC services with the .NET client](https://learn.microsoft.com/en-us/aspnet/core/grpc/client?view=aspnetcore-10.0) — Microsoft, 2025-03-06 (updated 2026-12-02). Rank 1. Backs: Summary, How it works 1, 3, Edge cases, Trade-offs. [^grpcclient]
- [Reliable gRPC services with deadlines and cancellation](https://learn.microsoft.com/en-us/aspnet/core/grpc/deadlines-cancellation?view=aspnetcore-10.0) — Microsoft, 2020-09-07 (updated 2026-12-02). Rank 1. Backs: Summary, How it works 4–5, Edge cases, Trade-offs. [^deadline]
- [Use hubs in ASP.NET Core SignalR](https://learn.microsoft.com/en-us/aspnet/core/signalr/hubs?view=aspnetcore-10.0) — Microsoft, 2026-09-24 (updated 2026-12-02). Rank 1. Backs: Summary, How it works 1, 6, Edge cases, Trade-offs. [^hubs]
- [ASP.NET Core SignalR .NET client](https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client?view=aspnetcore-10.0) — Microsoft, 2026-10-27 (updated 2026-12-02). Rank 1. Backs: Summary, How it works 1, 6, 8, Edge cases, Trade-offs. [^sigclient]
- [Manage users and groups in SignalR](https://learn.microsoft.com/en-us/aspnet/core/signalr/groups?view=aspnetcore-10.0) — Microsoft, 2024-04-04 (updated 2026-12-02). Rank 1. Backs: Summary, How it works 7–8, Edge cases, Trade-offs. [^groups]
- [DefaultHubCallerContext.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/server/Core/src/Internal/DefaultHubCallerContext.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: Edge cases (`Context.Abort()` calls the connection's `Abort()`, line 40); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/signalr-01-DefaultHubCallerContext.txt`. [^sigctx]
- [HubConnectionContext.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/server/Core/src/HubConnectionContext.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: Edge cases (`Abort()` sets `_allowReconnect = false`, lines 497–508); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/signalr-02-HubConnectionContext.txt`. [^sigconn]
- [HubConnectionHandler.cs, v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/server/Core/src/HubConnectionHandler.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: Edge cases (the close message sent on disconnect carries `connection.AllowReconnect`, lines 216–217 and 239–256); excerpts `research/_audit/t201-sources-2026-12-04/dotnet/signalr-03-HubConnectionHandler.txt`, `signalr-04-CloseMessage.txt`. [^sighandler]
- [HubConnection.cs (.NET client), v10.0.12](https://github.com/dotnet/aspnetcore/blob/v10.0.12/src/SignalR/clients/csharp/Client.Core/src/HubConnection.cs) — ASP.NET Core team, 2026 (tag v10.0.12, opened 2026-12-04). Rank 1. Backs: Edge cases (a close message with `AllowReconnect` false sets `Stopping`, which skips `ReconnectAsync`, lines 1669–1673 and 1750–1767); excerpt `research/_audit/t201-sources-2026-12-04/dotnet/signalr-06-HubConnection-client.txt`. [^sigcli]

## Related
- `dotnet/app-model/grpc-and-signalr-deep-dive.md` — all 21 lab cases, the reconnect sequences and the pitfalls table.
- `dotnet/app-model/aspnet-core-pipeline.md` — Kestrel endpoints, routing and middleware.
- `dotnet/app-model/httpclient-and-ihttpclientfactory.md` — the `HttpClient` under a `GrpcChannel`.
- `dotnet/app-model/dependency-injection.md` — lifetimes inside services and hubs.
