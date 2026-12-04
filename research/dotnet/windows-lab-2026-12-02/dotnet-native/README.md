# Lab folder `dotnet-native`: the Windows .NET checks and their native rerun (T-148, T-19, T-20, T-22, T-96)

Copied on 2026-12-03 from `D:\Company\labs-windows\dotnet-native\`, byte for byte (see `../README.md`).

## What ran, and what it backs

| Folder | What ran | When (UTC+7) | Backs |
|---|---|---|---|
| `src/info/`, `src/ver/`, `src/named/`, `src/trace/`, `src/wpf/`, `src/jsvstest/` | The Windows checks with Smart App Control on, which blocked locally built code: named `EventWaitHandle`, `Semaphore` and `Mutex` shared by two PowerShell processes, the PowerShell trace target, the WPF weak-event check in PowerShell, the JavaScript VSTest project, and the probes that showed the block | 2026-12-02, 14:59 to 15:15 | `[^winlab]` of `lab-setup.md`, `concurrency/signaling-and-coordination.md`, `delegates-and-events/events.md`, `app-model/tracing-metrics-and-diagnostic-tools.md`, `tooling/testing.md` (T-96, T-19) |
| `out/t148-*.txt`, `out/xunit-win.xml`, `probes/` (written on 2026-12-02 afternoon, `gcwin/` at the rerun), `xunit/`, `t20win/`, `t22/`, `src/fxmtp/`, `src/wpfcs/`, `src/chutzpah*/`, `out/t19-*.txt`, `out/t20-*.txt`, `out/t22-*.txt`, `out/fxmtp-trx/`, `out/chutzpah-jsdom-diag/` | The native rerun after Smart App Control was turned off: the xUnit lab and probes, HybridCache, `simd.cs`, FakeTimeProvider, GC DATAS, `dotnet test` and `dotnet watch test` in MTP mode (`t20win/watch.ps1`), Native AOT test executables (`t20win/MsAot`, `t20win/TUnitAot`), the `netstandard2.0` C# 15 statics on .NET Framework 4.8.1 (`t22/`), the `net48` MTP app (`src/fxmtp/`), the C# WPF probe (`src/wpfcs/`), Chutzpah under VSTest (`src/chutzpah*/`) | 2026-12-02 23:28 to 2026-12-03 00:01 | `[^winnative]` of `lab-setup.md`, `tooling/testing.md`, `best-practices/testing.md`, `app-model/caching.md`, `fundamentals/dates-times-and-time-zones.md`, `runtime/garbage-collection.md`, `performance/simd-and-vectorization.md`, `generics/generic-math.md`, `platform/csharp-and-dotnet-versions.md`, `delegates-and-events/events.md` (T-148, T-19, T-20, T-22) |
| `etw/` | `elevated.ps1`, the T-96 administrator steps (token groups, a `logman` ETW session and the NT Kernel Logger, `PerfView collect`), with `target.cs` allocating for 40 s | 2026-12-02 23:56 | `[^winnative]` of `app-model/tracing-metrics-and-diagnostic-tools.md` |
| `out/wave-b-rerun.txt` | The console log of the second native timing pass, `../dotnet-timing/results/phase2-native-20261203-022036/` | 2026-12-03 02:20 to 02:50 | `[^winnative-timed]` (see `../dotnet-timing/README.md`) |

The doc paths are under `knowledge/dotnet/`. The outputs of the Smart App Control-on checks (`[^winlab]`) were written to a lab folder under `%TEMP%` and are quoted in `lab-setup.md` Steps 14–19; they are not in this lab folder. The elevated run's transcript and `.etl` files (`etw/out/`, the path in `elevated.ps1`) are not on the lab machine any more; the doc quotes them.

## Files

- Sources and scripts, as plain files (38): every `.cs`, `.csproj`, `.ps1`, `.runsettings` and `.js` source listed above.
- `out.tar.gz` (26 files, 936 KB unpacked): `out/` (every output above, the TRX report of `src/fxmtp`, the xUnit XML report, the Chutzpah JsDom `/Diag` log), the `global.json` files of `src/fxmtp/`, `t20win/` and `t20win/watchwork/`, the TUnit reports in `t20win/TestResults/` and `t20win/native/TUnitAot/TestResults/`, `t20win/watchwork/watch.out` and `watch.err`, and `src/chutzpah/chutzpah.log`; paths as in the lab folder.

Already in the repository, so not copied again: the Chutzpah specs and configs `src/chutzpah*/chutzpah.json` and `math.spec.js` are the files in `../../chutzpah-jsdom-vstest-lab/src/`.

## How to re-run

The commands are in `knowledge/dotnet/lab-setup.md`, Windows section (Steps 14–22): restore with `NUGET_PACKAGES` set to an empty lab folder, then `dotnet run -c Release <probe>.cs` for each file-based app, `dotnet test` in `xunit/Tests` and `src/fxmtp`, `pwsh -NoProfile -File t20win/watch.ps1`, `dotnet publish -c Release -r win-x64 -p:PublishAot=true` in `t20win/MsAot` and `t20win/TUnitAot` (needs Visual Studio Build Tools with the C++ workload), and `Start-Process pwsh -Verb RunAs -Wait -ArgumentList '-File etw/elevated.ps1'` for the administrator steps.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `np/` (3,773 files, 1.0 GB) | NuGet package cache (MSTest, TUnit, xunit.v3, Microsoft.Testing.Platform, the win-x64 runtime and Native AOT packs, .NET Framework 4.8 reference assemblies) | `dotnet restore` with `NUGET_PACKAGES=<lab>\np` |
| `dl/testplatform/` (557 files, 172 MB), `dl/chutzpah/` (3,087 files, 128 MB), `dl/perfview/` (`PerfView.exe` 4.0.2, 23 MB), `dl/fakes/` (1.6 MB), `dl/jsunit/` (21 files, 219 KB): each a downloaded `p.nupkg` and its unpacked copy `x/` | Downloaded third-party packages and tools | From nuget.org: Microsoft.TestPlatform 18.12.0, Chutzpah 4.4.13, Microsoft.Testing.Extensions.Fakes 18.10.0, Microsoft.JavaScript.UnitTest 1.5.30526.3-beta; PerfView 4.0.2 from its GitHub release |
| `t20win/MsAot/`, `t20win/TUnitAot/`, `t20win/watchwork/` build folders (1,336 files, 818 MB), `t20win/native/` (the published Native AOT test executables and their `.pdb` files, 53 files, 237 MB) | Build output | `dotnet publish -c Release -r win-x64 -p:PublishAot=true` in each project; `t20win/watch.ps1` |
| `src/fxmtp/` `bin` and `obj` (208 files, 23 MB), `xunit/` `bin` and `obj` (107 files, 6.9 MB), `t22/out/` (18 files, 61 KB), `probes/gcwin/` `bin` (4 files), `etw/bin/` (5 files, 180 KB) | Build output | `dotnet build -c Release` (or `dotnet test`) in each folder |
