# Electron runs on Windows x64 (T-53 Electron part; 2026-12-02 and 2026-12-03)

From `D:\Company\labs-windows\js\out\electron\`, `out\electron-45.6.0\` and `out\electron-45.6.0-timing\`, copied byte for byte on 2026-12-03 (see `../README.md`).

| Path in `out.tar.gz` (247 files, 702 KB unpacked) | What it is |
|---|---|
| `out/electron/` (4 files) | 2026-12-02, 08:20 UTC: `buildfacts`, `values`, `smi-compiler`, `smi-object` in GitHub Desktop 3.6.10's signed Electron 44.9.1 (Node.js 24.22.0, V8 15.2.124.43-electron.0, pointer compression on), run as Node with `ELECTRON_RUN_AS_NODE=1` (`.\run-matrix.ps1 -Electron`). Smart App Control was still on and blocked the unsigned npm Electron that day |
| `out/electron-45.6.0/<doc>/` | E7w, 2026-12-03, 01:02 to 01:07 UTC: every entry that prints no timing, in the npm Electron 45.6.0 (`electron.exe` `NotSigned`; Node.js 24.23.0 API, V8 15.6.75.63) run as Node, with the 14.1-mask copies as on 25.7.0, natively with Smart App Control off |
| `out/electron-45.6.0/electron/` | The E7w probes: `buildfacts`, `values`, `smi-compiler`, `smi-object`, `smi30`, `abprobe`, `litprobe`, `heap8192`, `heap16384` |
| `out/electron-45.6.0/phase1-behavior.log`, `electron-probes.log`, `flags-norm.log` | The console logs of the behavior pass, the probes and `flags.mjs` with the output preload |
| `out/electron-45.6.0/phase2-timing.log` and the `timing` rows of `out/electron-45.6.0/runs.csv` | 2026-12-03, 08:41 to 08:50 UTC: 87 timing runs on E7w. The docs do not cite them yet (their footnote says "no timing script"; the T-53 closing note moves E7w timing to the quiet wave) |
| `out/electron-45.6.0/runs.csv` | One line per E7w run (224: 9 probes, 128 behavior, 87 timing) |
| `out/electron-45.6.0-timing/runs.csv` | Only the header line: a timing run pointed at this folder at 08:41 UTC recorded no run here |

Backs: `[^lab-windows-electron]` in the six docs listed in `../README.md` and in the `knowledge/javascript/best-practices/` notes, `[^lab-windows-electron-catalog]` in `functions-and-optimization.md` and `measuring-performance.md`; `out/electron/` backs the Electron 44.9.1 lines under `[^lab-windows]` of the compiler doc §6.5.

The npm project that installed Electron 45.6.0 is `../electron/` (its `package-lock.json` pins `electron-45.6.0.tgz` with its `sha512` integrity value); the footnote gives the zip's SHA-256.

How to re-run: `npm ci` in `../electron/`, then from `..`: `.\run-matrix.ps1 -Phase behavior -Versions electron -ElectronExe electron\node_modules\electron\dist\electron.exe -OutRoot out\electron-45.6.0` (example in the header of `run-matrix.ps1`).

Left out: nothing from these folders; `../electron/node_modules/` is listed in `../README.md`.
