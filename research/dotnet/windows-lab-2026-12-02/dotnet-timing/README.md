# Lab folder `dotnet-timing`: the .NET timing passes, container and native (T-90, T-91)

Copied on 2026-12-03 from `D:\Company\labs-windows\dotnet-timing\`, byte for byte (see `../README.md`).

## What ran, and what it backs

| Run | Files | When (UTC+7) | Backs |
|---|---|---|---|
| Phase 1 in `mcr.microsoft.com/dotnet/sdk:10.0.401` (linux/amd64, `--network none`): SIMD capability flags, correctness of `simd` and `pnse` under each `DOTNET_*` setting, JIT disassembly of the sum loops, a BenchmarkDotNet dry run; `flags-windows.ps1` read the same flags natively through PowerShell 7 | `phase1.sh`, `build.sh`, `flags-windows.ps1`; `phase1/`, `phase1-build.log` | 2026-12-02 | `[^x64]` of `performance/simd-and-vectorization.md` |
| Quiet timing pass in the container: `count`, `pingpong`, `expr` and the BenchmarkDotNet classes `Concat`, `Lookups`, `Sequences`, `Strings`, each twice | `run-phase2.ps1`; `results/phase2-20261202-182817/`, `phase2-driver-console.log` | 2026-12-02 18:28 | `[^x64]` of `simd-and-vectorization.md`, `metaprogramming/expression-trees-and-dynamic.md`, `concurrency/signaling-and-coordination.md`, `best-practices/performance-strings-and-collections.md` |
| `expr` with W^X on and off in the container | `results/phase2-20261202-190530/`, `phase2-wxorx-console.log` | 2026-12-02 19:05 | `[^x64]` of `expression-trees-and-dynamic.md` |
| Native smoke run of `run-phase2-native.ps1` | `results/phase2-native-20261203-000304/` | 2026-12-03 00:03 | (a check of the driver, not cited) |
| Native timing pass 1 (the probes and the BenchmarkDotNet classes, each twice), alone on the machine | `build-native.ps1`, `run-phase2-native.ps1`, `bdn-native/`; `results/phase2-native-20261203-004557/` | 2026-12-03 00:45 to 01:23 | `[^winnative]` of `performance-strings-and-collections.md` (its BenchmarkDotNet rows) |
| Native timing pass 2 (the same runs again), alone on the machine | `results/phase2-native-20261203-022036/` (its console log is `../dotnet-native/out/wave-b-rerun.txt`) | 2026-12-03 02:20 to 02:50 | `[^winnative-timed]` of `simd-and-vectorization.md`, `expression-trees-and-dynamic.md`, `signaling-and-coordination.md` (their probe rows) |

The doc paths are under `knowledge/dotnet/`. `tools/seedfind*/` are the file-based apps that looked for the random seeds behind the macOS inputs of `simd.cs` and `count.cs`. `verify-before-commit.log` is the repository check (`pnpm run validate-docs && pnpm run test-tools`) run before the docs were committed.

## Files

- Sources and scripts, as plain files (27): `bdn/` and `bdn-native/` (`Bench.csproj` and the benchmark classes), `probes/<name>/<name>.cs`, `tools/seedfind*/`, `build.sh`, `phase1.sh`, `build-native.ps1`, `flags-windows.ps1`, `run-phase2.ps1`, `run-phase2-native.ps1`.
- `out.tar.gz` (211 files, 4.6 MB unpacked): `phase1/`, `results/` (every run's `environment.txt`, `quiet.csv`, `counters.csv`, the probe outputs and the BenchmarkDotNet logs and reports), `phase1-build.log`, `phase2-driver-console.log`, `phase2-wxorx-console.log`, `verify-before-commit.log`; paths as in the lab folder.

## How to re-run

Container pass: `docker run --rm -v "<lab>:/lab" -v "<lab>\nuget-packages:/root/.nuget/packages" mcr.microsoft.com/dotnet/sdk:10.0.401 sh /lab/build.sh` (the command is in `build.sh`), then `pwsh -NoProfile -File run-phase2.ps1` alone on the machine. Native pass (Smart App Control off): `pwsh -NoProfile -File build-native.ps1`, then `pwsh -NoProfile -File run-phase2-native.ps1` alone on the machine. Each driver waits for a quiet machine (criterion at the top of the script) and records every sample in `quiet.csv`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `nuget-packages/` (1,161 files, 199 MB), `nuget-packages-win/` (1,258 files, 250 MB) | NuGet package caches (BenchmarkDotNet 0.15.8 and its dependencies; `nuget-packages-win` is also the package folder of `../../pgo-memorydiagnoser-lab/`) | `build.sh` and `build-native.ps1` restore them from nuget.org |
| `bdn/bin`, `bdn/obj`, `bdn-native/bin`, `bdn-native/obj` (118 files, 67 MB); `out/` and `out-native/` (the probes built by `build.sh` and `build-native.ps1`, 54 files, 3.6 MB) | Build output | `build.sh` (container) and `build-native.ps1` (native) |
