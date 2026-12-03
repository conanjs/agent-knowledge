# ASP.NET Core authentication and authorization lab

The lab behind `knowledge/dotnet/app-model/authentication-and-authorization.md` (tracker item T-106). `authlab.cs` is one file-based program: it starts small ASP.NET Core apps on `http://127.0.0.1:0` and calls each one in-process with `HttpClient`, which follows no redirects and keeps no cookies. It prints one line per request: id, method, path, credentials sent, status, then `WWW-Authenticate`, `Location`, `Access-Control-Allow-Origin` (ACAO), `Access-Control-Allow-Headers` (ACAH), `X-Trace` (the authorization handlers that ran), `X-Endpoint` (the endpoint routing selected), content type, body (trailing spaces counted, not printed) and any exception the app logged. `types.cs` lists which cookie-redirect metadata and authentication or authorization metrics types the installed `Microsoft.AspNetCore.App` contains.

## Versions and machine

| Item | Value |
|---|---|
| Native run | Windows 11 x64 native (Smart App Control off): Windows 11 Pro 10.0.26300, Intel Core i7-10750H. .NET SDK 10.0.401 installed per user in `%LOCALAPPDATA%\Microsoft\dotnet`, runtime and `Microsoft.AspNetCore.App` 10.0.12, PowerShell 7.6.9. 2026-12-03 01:37:42–01:37:53 UTC |
| Container run | `mcr.microsoft.com/dotnet/sdk:11.0` pinned as `mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112` (created 2026-12-02), linux/amd64 on Docker Desktop 29.9.2: .NET SDK 11.0.100, runtime and `Microsoft.AspNetCore.App` 11.0.0, Ubuntu 26.04.1 LTS, `--network none`. 2026-12-03 01:38:00–01:38:33 UTC |
| NuGet packages | `Microsoft.AspNetCore.Authentication.JwtBearer` 10.0.12 and what it pulls in, from nuget.org: `Microsoft.IdentityModel.Abstractions`, `.JsonWebTokens`, `.Logging`, `.Protocols`, `.Protocols.OpenIdConnect` and `.Tokens` 8.19.2, `System.IdentityModel.Tokens.Jwt` 8.19.2, `Microsoft.Bcl.Cryptography` 10.0.2. All MIT-licensed; `dotnet nuget verify --all` exited 0 for all nine (author and nuget.org repository signatures). The container run used the same 10.0.12 package on the 11.0.0 shared framework; no 11.x package was downloaded |
| Keys and tokens | Two random 256-bit HMAC-SHA256 keys per run (`RandomNumberGenerator`), issuer `lab-issuer`, audience `lab-api`, tokens built with `JsonWebTokenHandler`; nothing leaves the process |

## How to run

Native, in PowerShell 7 from this folder (the first run needs nuget.org for the packages above; give an empty folder so they land there):

```powershell
pwsh -File run-native.ps1 -Packages <empty folder for NuGet packages>
```

It writes `out/authlab-windows-native.txt` and `out/types-windows-native.txt`, each with a header line (OS, SDK, PowerShell, UTC start and end, exit code).

Container, with no network: mount this folder read-only at `/lab` and the packages folder of the native run as a local feed at `/feed`. `run-container.sh` copies the two programs to `/work`, writes a `nuget.config` that lists only `/feed`, and never writes to either mount.

```sh
docker run --rm --name r1203-r1-t106-net11 --network none -v "<this folder>:/lab:ro" -v "<packages folder>:/feed:ro" mcr.microsoft.com/dotnet/sdk@sha256:df45bb838cf806ad4436aac1bf2246187824dd6b87c7c6d08b35238a33a57112 sh /lab/run-container.sh > out/sdk11-linux-amd64.txt
```

## Layout

| Path | What it is |
|---|---|
| `authlab.cs` | The lab: sections 0 (versions and option defaults), A (cookie and JWT bearer, `AddAuthentication("Cookies")`, metrics), B (401 and 403 bodies with and without problem details), P (policies, requirements, handlers, groups, default and fallback policies), S (scheme selection, policy scheme, claims mapping), O (middleware order against routing and CORS) |
| `types.cs` | Reflection over `Microsoft.AspNetCore*.dll` in the shared framework folder |
| `run-native.ps1`, `run-container.sh` | The two runners above |
| `out/authlab-windows-native.txt`, `out/types-windows-native.txt` | Native run on .NET 10.0.12 |
| `out/sdk11-linux-amd64.txt` | Container run on .NET 11.0.0: `authlab.cs`, then `types.cs` |

## Difference between the two runs

With ports, token expiry times and trace IDs replaced, the outputs differ only in the version lines and in O2 (`app.UseRouting()` called, `UseAuthentication`/`UseAuthorization` left to `WebApplication`): 10.0.12 answered `500` with `InvalidOperationException: Endpoint HTTP: GET /secure contains authorization metadata, but a middleware was not found that supports authorization.`, 11.0.0 answered `401` without a token and `200` with one. `types.cs` printed the same six types on both.
