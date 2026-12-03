# Dynamic PGO gain and MemoryDiagnoser accuracy on Windows (T-24)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w4-t24\`, the lab folder of tracker item T-24 (measure Microsoft's headline performance figures), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine.

Backs the note `[^lab-win]` of `knowledge/dotnet/runtime/jit-tiering-and-aot.md` and of `knowledge/dotnet/performance/measuring-and-reducing-allocations.md`, and `[^winbench]` and Step 23 of `knowledge/dotnet/lab-setup.md`. Runs: 2026-12-03, 17:04 to 17:48 (UTC+7), Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H, AC power, power plan `Performance`; .NET SDK 10.0.401, runtime 10.0.12; BenchmarkDotNet 0.15.8. The versions and the machine are in the docs' lab notes.

## Files

| Path | What it is |
|---|---|
| `T24.csproj`, `Program.cs` | The BenchmarkDotNet project (`net10.0`, Release, NuGet audit off) and its entry point: modes `pgo`, `alloc`, `probe`, `probe-loh`, `jitcheck`, `jitcheck2` (comment at the top of `Program.cs`) |
| `PgoBenchmarks.cs`, `AllocBenchmarks.cs`, `Probe.cs` | The Dynamic PGO benchmarks (default job against `DOTNET_TieredPGO=0`), the `[MemoryDiagnoser]` benchmarks (Default, ShortRun and Dry jobs) and the probes outside BenchmarkDotNet |
| `nuget.config` | Restores only from the lab package folder `D:\Company\labs-windows\dotnet-timing\nuget-packages-win` |
| `run.ps1` | The runner: waits until processor use averaged over 2 seconds is below 20%, runs one command, appends to `runlog.txt` and writes `logs\<name>.console.txt` |
| `analyze.ps1` | Reads the `*-report-full.json` files and prints the tables the docs quote (`-Mode pgo` or `-Mode alloc`) |
| `deps/T24.deps.json` | The dependency file of the build of 17:04 (`bin/Release/net10.0/T24.deps.json`, written 17:04:31 and not rewritten by the rebuild of 17:47); it lists BenchmarkDotNet's `lib/net8.0/BenchmarkDotNet.dll`. Copied on 2026-12-04 from the lab folder, byte for byte |
| `out.tar.gz` (46 files, 5.2 MB unpacked) | `runlog.txt` (every start, quiet check and exit), `logs/` (console outputs, the two build logs, the JIT logs `jit-*.txt` and `jit2-*.txt` written through `DOTNET_JitStdOutFile`), `artifacts/{pgo,alloc}-run{1,2}/` (BenchmarkDotNet's logs and its reports as JSON, CSV, HTML and GitHub Markdown) |

`Program.cs` and `Probe.cs` are the versions after the rebuild of 17:47 (`logs/build2.txt`), which added the `probe-loh` and `jitcheck2` modes; the benchmark runs of 17:06 to 17:46 used the build of 17:04 (`logs/build.txt`). `PgoBenchmarks.cs` and `AllocBenchmarks.cs` were not changed after 17:04.

## How to re-run

Set `NUGET_PACKAGES` and `nuget.config` to a folder that holds BenchmarkDotNet 0.15.8 and its 24 dependencies, then, alone on the machine:

```powershell
dotnet build -c Release
pwsh -NoProfile -File run.ps1 -Name pgo-run1 -Command 'dotnet run -c Release --no-build -- pgo --artifacts <lab>\artifacts\pgo-run1'
pwsh -NoProfile -File run.ps1 -Name alloc-run1 -Command 'dotnet run -c Release --no-build -- alloc --artifacts <lab>\artifacts\alloc-run1'
pwsh -NoProfile -File run.ps1 -Name probe-run1 -Command 'dotnet bin\Release\net10.0\T24.dll probe'
pwsh -NoProfile -File analyze.ps1 -Mode pgo
```

`runlog.txt` holds every command the lab ran, with the environment variables of the JIT-log runs.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `bin/` (38 files, 32 MB) apart from `T24.deps.json` (in `deps/`), `obj/` (21 files, 439 KB) | Build output | `dotnet build -c Release` |
| The package folder `D:\Company\labs-windows\dotnet-timing\nuget-packages-win` (25 package folders), outside this lab folder | NuGet package cache | `dotnet restore` with `NUGET_PACKAGES` set to an empty folder and nuget.org as the source; BenchmarkDotNet 0.15.8 brings the other 24 |
