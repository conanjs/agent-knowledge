# Sources for T-93 (retrieved 2026-12-04)

Dates are each page's `ms.date` / `updated_at` (all six pages: `updated_at` 2026-12-02, AspNetCore.Docs commit
`45d10a96`). The aspnetcore-10.0 view was read. Quotes are short excerpts.

1. **gRPC services with ASP.NET Core** — https://learn.microsoft.com/en-us/aspnet/core/grpc/aspnetcore?view=aspnetcore-10.0 (ms.date 2023-09-21)
   - Needs the `Grpc.AspNetCore` package; `AddGrpc`, `MapGrpcService`; `<Protobuf Include=… GrpcServices="Server" />`.
   - Kestrel gRPC endpoints "Require HTTP/2" and "Should be secured with" TLS; gRPC validates `HttpRequest.Protocol` is `HTTP/2`.
   - Without TLS, `ListenOptions.Protocols` "must be set to `HttpProtocols.Http2`"; `Http1AndHttp2` without TLS: "All connections to the unsecured endpoint default to HTTP/1.1, and gRPC calls fail."
   - Services can use DI services of any lifetime; `ServerCallContext`, `GetHttpContext()`.
2. **Call gRPC services with the .NET client** — https://learn.microsoft.com/en-us/aspnet/core/grpc/client?view=aspnetcore-10.0 (ms.date 2025-03-06)
   - `GrpcChannel.ForAddress`; "Creating a channel can be an expensive operation"; clients are lightweight; channel and clients thread-safe; channel reconnects on the next call.
   - `http` address = unsecured; client and service security must match.
   - Unary: `…Async` and a blocking method; server streaming: `ResponseStream.MoveNext()` / `ReadAllAsync()`; "Always dispose a streaming call".
   - Headers (`ResponseHeadersAsync`), trailers (`GetTrailers()`, `RpcException.Trailers`).
3. **Reliable gRPC services with deadlines and cancellation** — https://learn.microsoft.com/en-us/aspnet/core/grpc/deadlines-cancellation?view=aspnetcore-10.0 (ms.date 2020-09-07)
   - "There is no default deadline value"; deadline is a UTC time; a past time exceeds immediately; tracked by client and service.
   - Client throws `DeadlineExceeded`; server: request aborted, `ServerCallContext.CancellationToken` raised, but "the gRPC call continues to run on the server until the method completes".
   - Propagation: `ServerCallContext.Deadline`, `EnableCallContextPropagation` (smallest deadline wins).
   - Cancel with `CallOptions.CancellationToken` or `Dispose` on the call.
4. **Use hubs in ASP.NET Core SignalR** — https://learn.microsoft.com/en-us/aspnet/core/signalr/hubs?view=aspnetcore-10.0 (ms.date 2026-09-24)
   - `AddSignalR`, `MapHub<T>`; server assemblies ship with the SDK (shared framework).
   - `Clients.All/Caller/Others/Group/Client/User…`; `Hub<T>` gives compile-time checks and disables `SendAsync`; "The `Async` suffix isn't stripped from method names."
   - A hub instance per invocation: "don't store state in a property of the hub class"; scoped = transient lifetime in a hub.
   - `OnConnectedAsync` / `OnDisconnectedAsync(exception)`; `RemoveFromGroupAsync` not needed on disconnect.
   - Errors: connection not closed; generic message by default; `HubException` message sent to the client; only `Message`.
5. **ASP.NET Core SignalR .NET client** — https://learn.microsoft.com/en-us/aspnet/core/signalr/dotnet-client?view=aspnetcore-10.0 (ms.date 2026-10-27)
   - `Microsoft.AspNetCore.SignalR.Client`; `HubConnectionBuilder().WithUrl(…).Build()`, `StartAsync`.
   - No automatic reconnect by default; `WithAutomaticReconnect()` waits 0, 2, 10, 30 s then stops; `Reconnecting`, `Reconnected` (new `ConnectionId`), `Closed`; initial start failures are not retried; custom delays or `IRetryPolicy`.
   - `InvokeAsync` waits for the hub method (faulted `Task` on server exceptions); `SendAsync` completes when sent.
   - The client registers handlers with `On` and the method name even when the hub is strongly typed.
6. **Manage users and groups in SignalR** — https://learn.microsoft.com/en-us/aspnet/core/signalr/groups?view=aspnetcore-10.0 (ms.date 2024-04-04)
   - `AddToGroupAsync` / `RemoveFromGroupAsync`; adding twice is safe.
   - "Group membership isn't preserved when a connection reconnects"; groups are in memory and lost on a server restart; members cannot be counted; groups are not a security feature; names are case-sensitive.
