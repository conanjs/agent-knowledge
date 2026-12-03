# Lab folder `m2-timing-2026-12-03`: the .NET timing pass on a quiet Apple M2 (T-91)

The macOS counterpart of the Windows native pass in `../windows-lab-2026-12-02/dotnet-timing/`. It runs the same
sources (that folder's `bdn-native/` and `probes/`), so the M2 values here compare like with like with the Windows
columns. The M2 values of 2026-12-01 in the docs came from the original macOS probes, which were not kept, on a
shared machine (load averages 4–10); this pass uses the rebuilt probes on the same M2 with every run started at a
one-minute load average below 2.

## Machine and toolchain

- Apple M2 (8 cores), 16 GiB, macOS 26.1 (25B78), on AC power, battery 100%.
- .NET SDK 10.0.404, runtime 10.0.15 (Homebrew `dotnet@10`), Arm64; BenchmarkDotNet 0.15.8 from the local NuGet
  cache; `System.Numerics.Tensors` 10.0.12 from nuget.org (approved by V on 2026-12-03) into a lab package folder.
- 2026-12-03, 21:18–22:40 UTC+7. OrbStack and every container stopped before the pass.

## What ran

| Run | Command (via `quiet.sh`) | Backs |
|---|---|---|
| `pingpong-1`, `pingpong-2` | `dotnet out/pingpong/pingpong.dll` | `concurrency/signaling-and-coordination.md` |
| `expr-1`, `expr-2` | `dotnet out/expr/expr.dll` | `metaprogramming/expression-trees-and-dynamic.md` |
| `count-default-{1,2}`, `count-readytorun0-{1,2}`, `count-hwintrinsic0-{1,2}`, `simd-{1,2}` | `dotnet out/count/count.dll` with `DOTNET_ReadyToRun=0` or `DOTNET_EnableHWIntrinsic=0`; `dotnet out/simd/simd.dll` | `performance/simd-and-vectorization.md` |
| `bdn-<Class>-{1,2}` for `Strings`, `Concat`, `Lookups`, `Sequences` | `dotnet bin/Release/net10.0/Bench.dll --filter *<Class>* --artifacts <run>` in `bdn-native/` | `best-practices/performance-strings-and-collections.md` |

`DOTNET_EnableAVX2` does not apply on Arm64, so the Windows `count-avx2-0` case has no M2 counterpart.

Every run went through `quiet.sh` (copied from `research/javascript/event-loop-blocking/tools/`): the machine-wide
lab lock, then a wait until the one-minute load average is below `LOAD_LIMIT=2.0` (up to `LOAD_WAIT`), then `uptime`
before and after. Each `<run>.load` file records the gate. All gates were reached (start loads 1.71–1.98) except
`count-readytorun0-2`, which waited 1,800 s and ran at 3.33; it was repeated as `count-readytorun0-2-retry`
(gate reached after 150 s, load 1.91). Use the retry, not the first attempt. BenchmarkDotNet itself raised the load to
2.1–3.0 while it ran.

## Files

- `run-mac.sh` (the driver), `quiet.sh`, `build-tensors.sh` (builds `simd` and `count`), `nuget.config` (no package
  sources: the other probes and the BenchmarkDotNet project build offline), `nuget-tensors.config` (nuget.org, for
  `build-tensors.sh` only).
- `out.tar.gz`: `20261203-211804/` with `environment.txt` (host name replaced by `<host>`), every run's `.out`, `.err`,
  `.rc` and `.load`, and the BenchmarkDotNet artifacts (`bdn-<Class>-<n>/results/*-report-github.md` and logs).

## How to re-run

1. Copy `../windows-lab-2026-12-02/dotnet-timing/bdn-native` and `../windows-lab-2026-12-02/dotnet-timing/probes`
   into a scratch folder together with this folder's files (`run-mac.sh` expects `bdn-native/`, `out/` and
   `quiet.sh` next to it).
2. Build: `dotnet build -c Release probes/<p>/<p>.cs -o out/<p>` for `expr`, `pingpong` and `pnse`, and
   `dotnet build -c Release bdn-native/Bench.csproj` (offline, with `nuget.config`); then put `build-tensors.sh` and
   `nuget-tensors.config` (renamed `nuget.config`) with copies of `probes/simd` and `probes/count` in a subfolder and
   run it.
3. Run alone on the machine: `sh run-mac.sh probes`, `sh run-mac.sh tensors`, `sh run-mac.sh bdn` (set the same
   `STAMP` to collect them in one results folder).
