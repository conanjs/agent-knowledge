# Localization and resources lab, 2026-12-04 (T-94)

Probes behind `[^lab]` in `knowledge/dotnet/app-model/localization-and-resources.md` and
`knowledge/dotnet/app-model/localization-deep-dive.md`.

**Machine:** Windows 11 Pro 10.0.26300 x64, PowerShell 7.6.9, .NET SDK 10.0.401, runtime 10.0.12, ICU globalization
(the default on Windows 10 1903 and later). `dotnet-info-windows.txt` has the full `dotnet --info`.

**No download.** `nuget.config` clears every package source and `NuGetAudit=false`. `Microsoft.Extensions.Localization`
and `Microsoft.AspNetCore.Localization` ship in the `Microsoft.AspNetCore.App` 10.0.12 shared framework, so the project
(`Microsoft.NET.Sdk.Web`) restores no package. Build output goes to `D:\Company\labs-windows\round-1204\docs-a3\loc\`,
outside the repo.

| File | What it is |
|---|---|
| `LocLab/LocLab.csproj` | `net10.0`, `RootNamespace` and `AssemblyName` `LocLab` |
| `LocLab/Resources/Messages.resx`, `.fr.resx`, `.fr-CA.resx` | Neutral (English) strings `Greeting`, `OnlyNeutral`, `Price` (`Total: {0:C}`), `Hello`; French overrides three; Canadian French overrides `Greeting` only |
| `LocLab/Resources/Shared.resx` | One string, `Key`, for the shared-resource case |
| `LocLab/Shared.cs` | Marker class `LocLab.Resources.Shared` (namespace inside `Resources`) |
| `LocLab/Program.cs` | `console` mode: lookup per UI culture, split UI and formatting cultures, `GetAllStrings`, the shared-resource base-name case, `ResourceManager` and `GetSatelliteAssembly`, culture flow into `Task.Run` and a new `Thread`. `web` mode: `UseRequestLocalization` with `en-US` and `fr`, 12 requests over a loopback Kestrel port (query string, cookie, `Accept-Language`). `invariant` mode: culture creation and lookup |
| `run-windows.ps1` | Builds (Release) and runs every mode; builds a second time with `-p:SatelliteResourceLanguages=fr` |

| Output | From |
|---|---|
| `out-build.txt`, `out-build-satlang.txt` | The two builds (both exit 0) |
| `out-satellites.txt` | `LocLab*` files in both build outputs: `fr\LocLab.resources.dll`, `fr-CA\LocLab.resources.dll` |
| `out-console.txt` | `LocLab.exe console` |
| `out-web.txt` | `LocLab.exe web` |
| `out-invariant.txt` | `LocLab.exe invariant` with `DOTNET_SYSTEM_GLOBALIZATION_INVARIANT=1` |
| `out-invariant-off.txt` | The same without the variable |

## Run

```powershell
pwsh -NoProfile -File run-windows.ps1     # about 30 s; the two artifacts folders must not exist yet
```

## Not run

- Linux or macOS (case-sensitive culture folder names, documented on the "Package and deploy resources" page).
- `IViewLocalizer`, `IHtmlLocalizer` and data-annotation localization (`AddDataAnnotationsLocalization`): MVC views
  and controllers were out of scope.
- `NeutralResourcesLanguage(..., UltimateResourceFallbackLocation.Satellite)`.
- A satellite from a NuGet package trimmed by `SatelliteResourceLanguages` (no package with satellites was cached).
