# gRPC and SignalR lab, 2026-12-04 (T-93)

Probes behind `[^lab]` in `knowledge/dotnet/app-model/grpc-and-signalr.md` and
`knowledge/dotnet/app-model/grpc-and-signalr-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, PowerShell 7, .NET SDK 10.0.401, runtime 10.0.12 (`Microsoft.AspNetCore.App`
10.0.12, which holds the SignalR server). `dotnet-info-windows.txt` has the full `dotnet --info`.

**Packages and downloads.** `nuget.config` lists nuget.org only. `run-windows.ps1` sets `NUGET_PACKAGES` and
`NUGET_HTTP_CACHE_PATH` to `D:\Company\labs-windows\round-1204\docs-d2\nuget` and `…\nuget-http`, outside the repo, so the
user's global NuGet cache is not used; build output goes to `…\docs-d2\gs`. Restored (`out-downloads.txt`, sizes of the
`.nupkg` files): Grpc.AspNetCore 2.85.0 (38,716 B) with Grpc.AspNetCore.Server 2.85.0 (365,632 B),
Grpc.AspNetCore.Server.ClientFactory 2.85.0 (136,827 B), Grpc.Core.Api 2.85.0 (237,551 B), Grpc.Net.Client 2.85.0
(1,043,278 B), Grpc.Net.ClientFactory 2.85.0 (261,469 B), Grpc.Net.Common 2.85.0 (149,962 B), Google.Protobuf 3.36.2
(727,637 B), Grpc.Tools 2.86.0 (27,186,485 B, holds `protoc` and the C# gRPC plugin, run at build time),
Microsoft.AspNetCore.SignalR.Client 10.0.12 (82,528 B), Microsoft.AspNetCore.SignalR.Client.Core 10.0.12 (402,973 B),
Microsoft.AspNetCore.Http.Connections.Client 10.0.12 (251,886 B): 12 packages, 30,884,944 bytes in all. The smoke run
restored the same set once before the final run; both folders were deleted and the final run restored them again.

**No certificate, nothing trusted.** gRPC runs over h2c (HTTP/2 over cleartext TCP) on a Kestrel endpoint with
`HttpProtocols.Http2`; SignalR uses a second endpoint with `Http1AndHttp2`, which without TLS (Transport Layer Security)
serves HTTP/1.1 only (Kestrel's warning is in both outputs). Both listen on 127.0.0.1 on free ports picked at start.

| File | What it is |
|---|---|
| `GsLab/GsLab.csproj` | `net10.0`, `Microsoft.NET.Sdk.Web`, the package references above, `<Protobuf … GrpcServices="Both" />` |
| `GsLab/Protos/lab.proto` | `Greeter`: `SayHello` (unary), `Slow` (unary that waits), `Count` (server streaming), `Fail` |
| `GsLab/Program.cs` | Starts Kestrel in-process, then mode `grpc` (G1–G11) or `signalr` (S1–S9) calls it over real sockets |
| `run-windows.ps1` | Restores, builds (Release) and runs both modes; lists the restored packages |

| Output | Cases |
|---|---|
| `out-build.txt` | SDK version, restore and build (exit 0) |
| `out-grpc.txt` | G1 unary; G2 server streaming; G3 deadline, server honours the token; G4 deadline, server ignores it; G5 deadline in the past; G6 local-time deadline; G7 cancel by token mid-stream; G8 cancel by `Dispose`; G9 `RpcException` versus another exception; G10 three clients on one channel; G11 h2c to an `Http1AndHttp2` endpoint |
| `out-signalr.txt` | S1 connect three clients; S2 groups; S3 strongly typed hub and the `Async` suffix; S4 hub instance per call; S5 errors; S6 server restart with automatic reconnect; S7 a dropped TCP connection on the same server; S8 `Context.Abort()`; S8b reconnect attempts run out; S9 a first start with no server |
| `out-downloads.txt` | Restored packages and sizes |

Lines starting `server:` are what the service or hub recorded; `client:` lines are SignalR client events, grouped by
client and in arrival order within a client. `warn:`/`fail:` lines are ASP.NET Core and SignalR client logs.

## Run

```powershell
pwsh -NoProfile -File run-windows.ps1     # about 1 minute; D:\Company\labs-windows\round-1204\docs-d2\gs must not exist yet
```

## Not run

- TLS with a certificate, ALPN (Application-Layer Protocol Negotiation), the development certificate, and gRPC-Web.
- Client streaming and bidirectional streaming calls; deadline propagation with `EnableCallContextPropagation`; retries.
- SignalR transports other than WebSockets, MessagePack, stateful reconnect, authentication, backplanes and Azure SignalR.
- The default reconnect delays (0, 2, 10, 30 s): the lab used a short custom list to stay fast.
- No timing was measured; elapsed times in client messages are printed as the library wrote them.
