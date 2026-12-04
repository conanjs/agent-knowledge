# T-200 re-run L8 N3: SignalR groups after a reconnect, then a rejoin, 2026-12-04

**What and why.** T-200 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L8 .NET 10, local", case N3).
`knowledge/dotnet/app-model/grpc-and-signalr-deep-dive.md` §4.2 ended: "The fix is to rejoin groups in the client's
`Reconnected` handler, or in `OnConnectedAsync` from state the server can look up (analysis, ours) ⚠️ unverified." The
T-93 lab (`../`) showed that a reconnected client is in no group until it calls `Join` again (S6, S7), but never tried
either fix. This re-run tries both, after a dropped TCP connection on the same server and after a server restart.

**How.** `GsLab/` is a copy of the T-93 project (`../GsLab/`) with two changes, shown in `Program.diff`
(`git diff --no-index` of the two `Program.cs` files; `GsLab.csproj` and `Protos/lab.proto` are identical):
1. a mode `rejoin` (class `RejoinCases`);
2. `ChatHub.OnConnectedAsync` adds the connection to the group named by a `room` query value, if the URL has one; the
   original modes never send one.

`GsLab rejoin` hosts Kestrel in-process on `127.0.0.1` (free ports, no TLS) and connects four .NET clients, all with
`WithAutomaticReconnect` and the T-93 custom delays (0, 0.5, 1, 1, 2 s):

| Client | URL | Group membership |
|---|---|---|
| A | `/chat` | calls `Join("room1")` once, never again |
| B | `/chat` | calls `Join("room1")`, and again in its `Reconnected` handler |
| Q | `/chat?room=room1` | added by `OnConnectedAsync` from the query string (state the server can look up); never calls `Join` |
| S | `/chat` | sender, never in `room1` |

Cases: R1 S sends to `room1` before any reconnect; R2 the server drops the TCP connection of A, B and Q
(`HttpContext.Abort()`, the T-93 S7 method), all reconnect to the same server, S sends; R3 the server stops and a new one
starts on the same port (the T-93 S6 method), all reconnect, S sends.

**Packages, offline.** `nuget.config` here clears every package source (the T-93 one lists nuget.org).
`run-t200.ps1` sets `NUGET_PACKAGES` and `NUGET_HTTP_CACHE_PATH` to the T-93 folders
`D:\Company\labs-windows\round-1204\docs-d2\nuget` and `…\nuget-http`, as `../run-windows.ps1` does, so restore takes the
same 12 packages (Grpc.AspNetCore 2.85.0 and its dependencies, Google.Protobuf 3.36.2, Grpc.Tools 2.86.0,
Microsoft.AspNetCore.SignalR.Client 10.0.12 and its two dependencies) from there. Both folders had the same file count,
byte total and newest write time before and after the restore and build (`out/nuget-folder.txt`): nothing was downloaded
or changed. Build output goes to `D:\Company\labs-windows\round-1204\t200-l8\gs\`, outside the repo; the build adds
`--disable-build-servers`.

**Machine and versions.** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime 10.0.12, SignalR
server and client 10.0.12, Grpc.* 2.85.0, Google.Protobuf 3.36.2 (the first line of `out/n3-rejoin.txt` prints the
loaded versions). `out/dotnet-info-windows.txt` matches the T-93 `../dotnet-info-windows.txt` apart from the two
variables the script sets (`out/dotnet-info-diff.txt`; see smoke 1 below).

**Run-time estimate** (written before the run): about 1 minute (offline restore and build about 30 s, then about 10 s of cases).

## Run

```powershell
pwsh -NoProfile -File run-t200.ps1     # D:\Company\labs-windows\round-1204\t200-l8\gs must not exist yet
```

- **Smoke 1 (superseded, kept in `out/superseded/smoke-1-envvars/`):** the `dotnet --info` comparison stopped the script
  before any build. The only differing lines were `DOTNET_CLI_TELEMETRY_OPTOUT [1]` and `DOTNET_NOLOGO [1]` under
  "Environment variables": `run-t200.ps1` sets them (as `../run-windows.ps1` does), but the T-93 `dotnet-info-windows.txt`
  was captured without them. The script now leaves those two lines out of the comparison; the SDK, runtimes, host and
  paths are identical.
- **Run 2 (the result):** build exit 0 (`out/out-build.txt`), `GsLab rejoin` exit 0, no `GsLab` process left running
  (`out/n3-rejoin.txt:115–116`).

The outputs were written with CRLF line endings and converted to LF before the commit, as the T-93 lab's outputs were.

## Result

| Case | A (no rejoin) | B (rejoin in `Reconnected`) | Q (rejoin in `OnConnectedAsync` from the query) | Lines in `out/n3-rejoin.txt` |
|---|---|---|---|---|
| R1 before any reconnect | received | received | received | 12, 14–16 |
| R2 dropped TCP connection, same server: new connection IDs for A, B, Q | **not received** | received | received | 28, 30–36, 43, 45–46 |
| R3 server restart: new connection IDs for all four | **not received** | received | received | 63, 64–85, 91, 103–105 |

- In R2, B's handler `InvokeAsync("Join", "room1")` completed after `Reconnected` (line 34), and the server added Q's new
  connection to `room1` in `OnConnectedAsync` (line 43). A, with a new connection ID and no rejoin, got nothing (lines
  45–46 list only B and Q).
- In R3 every client went through two reconnects: first to the server that was shutting down (`WebSocketException`),
  then, after `Server timeout (30000.00ms) elapsed without receiving a message from the server` (`TimeoutException`,
  lines 57–60), to the new server (lines 64–85). B's handler rejoined after each `Reconnected` (lines 71, 75; 3 rejoins
  in all, line 63), and `OnConnectedAsync` re-added Q each time (lines 91, 103). The double reconnect matches the T-93 S8b
  case, where B "first reconnected once while the server was shutting down".
- Every client closed with `Closed error=null` when disposed, and the server saw `OnDisconnectedAsync … exception=null`
  for every close (lines 106–113).

## Files

| File | What it is |
|---|---|
| `run-t200.ps1` | The script |
| `nuget.config` | No package source (offline) |
| `GsLab/` | The T-93 project with the `rejoin` mode and the query-string join in `OnConnectedAsync` |
| `Program.diff` | `git diff --no-index ../GsLab/Program.cs GsLab/Program.cs` |
| `out/dotnet-info-windows.txt`, `out/dotnet-info-diff.txt` | `dotnet --info` and the smoke comparison |
| `out/nuget-folder.txt` | The two NuGet folders before and after the restore, and the 12 package folders |
| `out/out-build.txt` | SDK version, restore and build (exit 0) |
| `out/n3-rejoin.txt` | R1–R3; `server:` lines are what the hub recorded, `client:` lines are client events grouped by client |
| `out/superseded/smoke-1-envvars/` | Smoke 1, stopped on the two environment-variable lines (see Run) |

## Not run

- A client-side network failure (only server-caused drops and a restart were tried), transports other than WebSockets,
  stateful reconnect, and a scale-out backplane.
- Group state kept in a database or another store: the "state the server can look up" here is the connection's query
  string, which the client sends again on every reconnect.
- Messages sent while a client is reconnecting: S sent only after every client was `Connected` again and B's rejoin had
  completed.
