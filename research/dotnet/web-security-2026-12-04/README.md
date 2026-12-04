# Web security middleware lab, 2026-12-04 (T-109)

Probes behind `[^lab]` in `knowledge/dotnet/app-model/web-security-middleware.md` and
`knowledge/dotnet/app-model/web-security-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime 10.0.12 (`Microsoft.AspNetCore.App`
10.0.12). `dotnet-info-windows.txt` has the full `dotnet --info`.

**No download, no system change.** `nuget.config` clears every package source and `NuGetAudit=false`; CORS,
antiforgery, HTTPS policy, Data Protection, cookie authentication and the user secrets configuration provider ship in the
shared framework, so nothing is restored. Build output and Data Protection key folders go to
`D:\Company\labs-windows\round-1204\docs-b1\sec\`, outside the repo. HTTPS uses a self-signed certificate made in memory
by the lab (its private key sits in a temporary, non-persisted user key container while the process runs); the lab's own
client accepts it; no certificate is trusted or stored, and the development certificate is not used. User secrets touch
only the lab's own `UserSecretsId` (`seclab-t109-2026-12-04`): the script deletes
`%APPDATA%\Microsoft\UserSecrets\seclab-t109-2026-12-04\` at the end, and the `UserSecrets` parent folder, which did
not exist before the run; `out-user-secrets.txt` ends with both checks (`exists=False`). Cookie and token values are
printed as lengths only; key material is never printed.

| File | What it is |
|---|---|
| `SecLab/SecLab.csproj` | `net10.0`, `Microsoft.NET.Sdk.Web`, `UserSecretsId` `seclab-t109-2026-12-04` |
| `SecLab/appsettings.json`, `appsettings.Development.json` | `Lab:Key` for the precedence check |
| `SecLab/Program.cs` | Modes `options` (defaults of `HstsOptions`, `HttpsRedirectionOptions`, `AntiforgeryOptions`, `CorsPolicy`), `cors` (21 requests with `Origin` and preflight headers set by `HttpClient`), `antiforgery <env> [nomw]` (9 posts per run), `https` (HTTP-only redirect, HTTP+HTTPS redirect and HSTS, explicit options), `dp` (two processes: run 1 signs in with a cookie and protects a payload, run 2 reads both), `config` (which provider supplies `Lab:Key`) |
| `run-windows.ps1` | Builds (Release) and runs every mode; 5 Data Protection restart cases; the user-secrets steps and cleanup |

| Output | From |
|---|---|
| `out-build.txt` | The build (exit 0) |
| `out-options.txt` | `SecLab.exe options` |
| `out-cors.txt` | `SecLab.exe cors` |
| `out-antiforgery.txt` | `antiforgery Production`, `antiforgery Development`, `antiforgery Production nomw` (no `UseAntiforgery`) |
| `out-https.txt` | `SecLab.exe https` |
| `out-dp.txt` | D1 new empty key folder on restart, D2 same folder, D3 same folder with another content root, D4 the same with `SetApplicationName`, D5 `ProtectKeysWithDpapi` |
| `out-user-secrets.txt` | `dotnet user-secrets list/set/list/clear`, `secrets.json`, 4 `config` runs (Production, Development, plus `Lab__Key`, plus `--Lab:Key=`), cleanup check |

## Run

```powershell
pwsh -NoProfile -File run-windows.ps1     # about 15 s; the artifacts folder must not exist yet
```

## Not run

- A browser: CORS was checked at the HTTP level; what the browser then allows or blocks comes from the docs.
- Containers: a "restart" is two processes; a new, empty key folder stands for a container without a volume.
- The default key location (`%LOCALAPPDATA%\ASP.NET\DataProtection-Keys`) and the in-memory fallback, to avoid writing
  keys into the user profile; IIS and Azure App Service locations.
- The .NET 11 cross-origin request protection middleware described on the antiforgery page.
- `dotnet dev-certs https --trust` (not allowed in this lab).
