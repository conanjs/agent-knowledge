# The matrix on Windows x64 and the timing scripts on native Linux x64 (T-53 Node.js part, T-55; 2026-12-02)

From `D:\Company\labs-windows\js\out\` and `out-smoke\`, copied byte for byte on 2026-12-03 (see `../README.md`).

Runs: 2026-12-02, 08:20 to 13:09 UTC (15:20 to 20:09 UTC+7; `out/runs.csv` gives local times), with `../run-matrix.ps1` and the shared scripts and tools in `..`.

Backs: `[^lab-windows]` in the six docs listed in `../README.md` (column W of each matrix, the Windows findings of each §6.5 or Lookup notes, and the T-55 timings on native x64) and `[^lab-windows]` / `[^lab-windows-catalog]` in the `knowledge/javascript/best-practices/` notes that cite them.

| Path in `out.tar.gz` (995 files, 7.3 MB unpacked) | What it is |
|---|---|
| `out/<doc>/<id>__<build>[__<variant>]__r<k>.txt` | One file per run: the command, the machine state before the run (CPU load, AC power, power plan, busy processes), exit code, wall time, then the output. Builds `22.23.4`, `24.22.1`, `25.7.0` (official Windows zips) and, for T-55, `lx-24.22.1`, `lx-24.22.3`, `lx-24.22.3-pc` (Linux x64 in WSL 2; `-pc` is the unofficial pointer-compression build). Variants: `b14` (the 14.1-mask copy), `aswritten` (the script exactly as printed, to record how it fails on Windows), `norm` (run with `../tools/win-shim.mjs` preloaded) |
| `out/runs.csv` | One line per run (952): time, phase, doc, entry, build, variant, repeat, exit code, wall time, CPU load, AC power, power plan, busy processes. Behavior runs: 160 on 22.23.4, 160 on 24.22.1, 178 on 25.7.0; timing runs: 87 per Windows build and 63 per Linux build; 4 Electron rows (see `../electron-runs/`) |
| `out/phase1-behavior.log`, `out/phase2-step1.log`, `phase2-step2.log`, `phase2-step3.log` | The runner's console log of phase 1 (everything that prints no time) and the three steps of phase 2 (timing, Windows and WSL; each run starts once the CPU load is low) |
| `out/superseded/` (24 files) | Earlier outputs of entries that were run again (`memory/code-cache` and `memory/compile-cache` `norm` runs r1 to r3, and `threadpool` runs r2 and r3, on each Windows build), moved aside |
| `out-smoke/` | The first smoke run of the WSL path (`engine/deopt-cost` on the three Linux builds) and its `runs.csv` |

How to re-run: from `..`, `.\run-matrix.ps1 -Phase behavior`, then `.\run-matrix.ps1 -Phase timing -Wsl -MaxCpu 15` (switches in the header of `run-matrix.ps1`); the Node.js builds are listed under Left out in `../README.md`.

Left out: nothing from these folders.
