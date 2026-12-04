# T-200 re-run L8 N2: antiforgery after the key ring is replaced, 2026-12-04

**What and why.** T-200 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L8 .NET 10, local", case N2).
Two doc lines said antiforgery tokens depend on the Data Protection key ring without a test:
`knowledge/dotnet/app-model/web-security-deep-dive.md` §6 ("antiforgery tokens likely too (not tested) ⚠️ unverified")
and `knowledge/dotnet/app-model/web-security-middleware.md` How it works 5 ("antiforgery tokens use the same key ring
(not tested here) ⚠️ unverified"). This re-run posts an antiforgery cookie and token from one process to a restarted one,
with the key folder kept and with it replaced.

**How.** `SecLab/` is a copy of the T-109 project (`../SecLab/`) with one added mode, `afdp`; nothing else changed
(`Program.diff` is `git diff --no-index` of the two `Program.cs` files; the other project files are identical).
`run-t200.ps1` follows `../run-windows.ps1`: `nuget.config` clears every package source and `NuGetAudit=false`, so
nothing is restored or downloaded (`SecLab` uses only the shared framework); build output and key folders go to
`D:\Company\labs-windows\round-1204\t200-l8\sec\`, outside the repo; Kestrel listens on `127.0.0.1` on a free port.
The build adds `--disable-build-servers`, so no MSBuild, compiler or Razor server stays running.

`afdp <1|2> <keysDir> <contentRoot> <stateFile>`, Production environment, `AddDataProtection().PersistKeysToFileSystem(keysDir)`,
`AddAntiforgery()`, `UseAntiforgery()`, content root `…\dp\rootA` in both runs:
- run 1: `GET /token` (cookie + request token from `GetAndStoreTokens`), `POST /todo` (`[FromForm] string name`) with both,
  then the pair is saved to the state file (outside the repo);
- run 2, a new process: `POST /todo` with the pair from run 1; `POST /manual` (antiforgery metadata, no form binding) with
  the same pair, which prints the `IAntiforgeryValidationFeature` error and its inner exception; then a fresh pair from
  run 2 posted to `/todo` as a control.

| Case | Key folder in run 1 | Key folder in run 2 |
|---|---|---|
| A1 control (volume) | `k-af-vol` | `k-af-vol` (kept) |
| A2 replaced (container without a volume) | `k-af-run1` | `k-af-run2` (new, empty) |

Cookie and token values are printed as lengths only; key material is never printed.

**Machine and versions.** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime 10.0.12
(`Microsoft.AspNetCore.App` 10.0.12): `out/dotnet-info-windows.txt`, identical to the T-109 `../dotnet-info-windows.txt`
(`out/dotnet-info-diff.txt`).

**Run-time estimate** (written before the run): about 30 s (build about 15 s, four short processes).

## Run

```powershell
pwsh -NoProfile -File run-t200.ps1     # D:\Company\labs-windows\round-1204\t200-l8\sec must not exist yet
```

Run once on 2026-12-04: the build exited 0 (`out/out-build.txt`), every `SecLab.exe` process exited 0, and none was left
running (`out/n2-afdp.txt:71`). The outputs were written with CRLF line endings and converted to LF before the commit,
as the T-109 lab's outputs were.

## Result

- The antiforgery cookie name was the same in both runs and both cases, `.AspNetCore.Antiforgery.-NRvgWD13bI`, since the
  content root (the application discriminator) did not change (`out/n2-afdp.txt:9, 19, 28, 43, 56, 64`). So a failure
  in run 2 is not a missing cookie.
- **A1, key folder kept:** run 2 found run 1's key (`8a449a7c-…`) and accepted run 1's pair: `200 saved milk`, and the
  metadata-only endpoint saw `IsValid=True` (`out/n2-afdp.txt:18, 22, 24`).
- **A2, key folder replaced:** run 2 started with no key file and created a new key (`6f7c001d-…`; run 1's key was
  `bd529555-…`) (`out/n2-afdp.txt:39, 52–53`). Run 1's cookie + token posted to `/todo` got `400` with an empty body; the
  Debug log said `Invalid anti-forgery token found when reading parameter "string name" from the request body as form.`
  with `AntiforgeryValidationException: The antiforgery token could not be decrypted.` (`out/n2-afdp.txt:57, 59`). The
  metadata-only endpoint saw `IsValid=False`, error `AntiforgeryValidationException: The antiforgery token could not be
  decrypted.`, inner `CryptographicException: The key {bd529555-20d4-4d19-92f0-bc5e0d457d20} was not found in the key
  ring.` (`out/n2-afdp.txt:60`). A fresh pair from run 2 was accepted (`200 saved milk`, `out/n2-afdp.txt:67`).

## Files

| File | What it is |
|---|---|
| `run-t200.ps1` | The script |
| `nuget.config` | Copy of `../nuget.config`: no package source |
| `SecLab/` | The T-109 project with the `afdp` mode added |
| `Program.diff` | `git diff --no-index ../SecLab/Program.cs SecLab/Program.cs` |
| `out/dotnet-info-windows.txt`, `out/dotnet-info-diff.txt` | `dotnet --info` and the smoke comparison |
| `out/out-build.txt` | The build (exit 0) |
| `out/n2-afdp.txt` | A1 and A2, both runs each |

Not committed (outside the repo): the build output, the key files (master keys in plain XML, as in T-109) and the state
files (cookie and token values).

## Not run

- A real container or volume: a "restart" is a second process, and a new, empty key folder stands for a container
  without a volume, as in the T-109 D1 case.
- Razor Pages or MVC forms, `[ValidateAntiForgeryToken]` and the header-only token path: only the minimal API form path and
  the metadata-only endpoint were posted.
- Keys kept but the content root changed (the antiforgery cookie name would change too); `SetApplicationName`.
