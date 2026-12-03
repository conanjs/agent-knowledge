# .NET labs on the Windows x64 laptop (2026-12-02 and 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\dotnet-timing\` and `D:\Company\labs-windows\dotnet-native\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine; the docs describe the runs (in `knowledge/dotnet/lab-setup.md`, Windows section, Steps 14–22, and in each doc's References) but did not say where the files were.

The machine: ASUS ROG Strix G512LI laptop, Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB; .NET SDK 10.0.401, runtime 10.0.12. Smart App Control was on until the afternoon of 2026-12-02 and off after that.

| Folder | What ran | Backs (note in the docs) | Tracker |
|---|---|---|---|
| `dotnet-timing/` | The timing probes (`count`, `pingpong`, `expr`, `simd`, `pnse`) and the BenchmarkDotNet suite (`bdn/`): phase 1 and the quiet timing pass in the `mcr.microsoft.com/dotnet/sdk:10.0.401` linux/amd64 container (2026-12-02), then the same pass natively on Windows (2026-12-03) | `[^x64]` timing rows of `performance/simd-and-vectorization.md`, `metaprogramming/expression-trees-and-dynamic.md`, `concurrency/signaling-and-coordination.md`, `best-practices/performance-strings-and-collections.md`; `[^winnative-timed]` of the first three; `[^winnative]` of `performance-strings-and-collections.md` | T-90; T-91 (its Windows rows) |
| `dotnet-native/` | The probes and test projects of the Windows checks (2026-12-02, Smart App Control on) and their native rerun (2026-12-02 23:28 to 2026-12-03 00:01, Smart App Control off) | `[^winlab]` and `[^winnative]` of `lab-setup.md`, `tooling/testing.md`, `best-practices/testing.md`, `app-model/caching.md`, `app-model/tracing-metrics-and-diagnostic-tools.md`, `delegates-and-events/events.md`, `fundamentals/dates-times-and-time-zones.md`, `generics/generic-math.md`, `platform/csharp-and-dotnet-versions.md`, `runtime/garbage-collection.md`, `performance/simd-and-vectorization.md` | T-148, T-19, T-20, T-22, T-96 |

The doc paths are under `knowledge/dotnet/`. Each folder's README lists its files, how to re-run it and what was left out.

Other Windows .NET lab folders of 2026-12-03 sit next to the research they back: `../efcore-lab/windows-lab-*`, `../aspnet-auth-lab/windows-lab-r1-t106/`, `../httpclient-dns-lab/windows-lab-*`, `../chutzpah-jsdom-vstest-lab/windows-lab-w1-chutzpah/` and `../pgo-memorydiagnoser-lab/`.
