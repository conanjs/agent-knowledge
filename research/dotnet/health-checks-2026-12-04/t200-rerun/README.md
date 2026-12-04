# T-200 re-run L8 N1: the host SDK's app host packs, 2026-12-04

**What and why.** T-200 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L8 .NET 10, local", case N1).
`knowledge/dotnet/app-model/health-checks-deep-dive.md` §3.8 step 2 said "The Windows SDK carries only the `win-x64` app
host pack ⚠️ unverified (seen in the SDK's `packs` folder, not saved in the lab output)". The T-108 lab (`../`) saw the
folder but saved no listing. This re-run saves it.

**How.** `run-t200.ps1` (PowerShell 7) runs `dotnet --info` and compares it with the T-108 `../dotnet-info-windows.txt`
(the smoke step: it stops if any line differs), then lists the `packs` folder of the `dotnet` on `PATH`, every
`Microsoft.NETCore.App.Host.*` folder anywhere under the dotnet root, the `apphost*` files in those packs, and the NuGet
global packages folder. Read-only: nothing is built, restored or downloaded.

**Machine and versions.** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401 (commit e34a38d2ae), host
and runtimes 10.0.12, a per-user install at `C:\Users\doqua\AppData\Local\Microsoft\dotnet` (`out/dotnet-info-windows.txt`,
identical to the T-108 file: `out/dotnet-info-diff.txt`). No container image is involved.

**Run-time estimate** (written before the run): under 10 s; read-only listing, no build.

## Run

```powershell
pwsh -NoProfile -File run-t200.ps1     # stops if an output file exists already
```

Run once on 2026-12-04, exit 0. The outputs were written with CRLF line endings and converted to LF before the commit,
as the T-108 lab's outputs were; the text is unchanged.

## Result

- The dotnet root is `%LOCALAPPDATA%\Microsoft\dotnet`, so its `packs` folder is the one the plan names
  (`out/n1-packs.txt:1–4`).
- `packs` holds four packs, each at version 10.0.12: `Microsoft.AspNetCore.App.Ref`, `Microsoft.NETCore.App.Host.win-x64`,
  `Microsoft.NETCore.App.Ref`, `Microsoft.WindowsDesktop.App.Ref` (`out/n1-packs.txt:6–10`).
- Exactly one app host pack: `Microsoft.NETCore.App.Host.win-x64`, holding
  `runtimes\win-x64\native\apphost.exe` (160,768 bytes) (`out/n1-packs.txt:12–15`). No other
  `Microsoft.NETCore.App.Host.*` folder exists anywhere under the dotnet root (`out/n1-packs.txt:17–18`).
- The NuGet global packages folder `C:\Users\doqua\.nuget\packages\` does not exist (`out/n1-packs.txt:20–22`), so an
  offline restore has nowhere to find `Microsoft.NETCore.App.Host.linux-x64`, which fits the T-108 `NU1100` error.

## Files

| File | What it is |
|---|---|
| `run-t200.ps1` | The script |
| `out/dotnet-info-windows.txt` | `dotnet --info` on 2026-12-04 |
| `out/dotnet-info-diff.txt` | The smoke check: identical to `../dotnet-info-windows.txt` |
| `out/n1-packs.txt` | The `packs` listing, the app host search and the global packages folder |

## Not run

- Another SDK install (a machine-wide `C:\Program Files\dotnet`, Linux or macOS): only this per-user Windows x64 install
  was listed. The finding is what this SDK 10.0.401 install carries.
