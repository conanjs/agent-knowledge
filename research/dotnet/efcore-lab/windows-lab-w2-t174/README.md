# Lab folder `round-1203\w2-t174`: the quiet-wave runner (T-174)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w2-t174\`, the lab folder of tracker item T-174 (EF Core tracking against no-tracking timing and allocations, quiet wave), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full.

Backs: `knowledge/ef-core/dbcontext-and-change-tracking.md`, How it works 5. Run: 2026-12-03, alone on the machine, Windows 11 x64 native.

| File | What it is |
|---|---|
| `run.ps1` | The PowerShell runner of the quiet wave: one warm-up and three `bench` runs of `../src/efprobe.cs` |

Every other file of the lab folder is already in `../out/bench-quiet/`, byte for byte: `out/bench-run1..3.txt` as `run1..3.txt`, `out/warmup.txt`, and `out/runlog.txt` (`run.console.txt` is the same text) as `runlog.txt`.

How to re-run: set `$lab` in `run.ps1` (it points at the T-107 lab folder, `D:\Company\labs-windows\round-1203\b2-t107`, a copy of `..` with its NuGet folder) and run `pwsh -NoProfile -File run.ps1` alone on the machine. It runs a warm-up `dotnet run src/efprobe.cs -c Release -- bench <lab>\work 5`, then three runs with 50 iterations, each started only when CPU use is below 20 % (or after 120 s, marked BUSY).

Left out: nothing.
