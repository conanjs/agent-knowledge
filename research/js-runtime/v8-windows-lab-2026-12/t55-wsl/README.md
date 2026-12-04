# Tier flags of the Linux x64 builds in WSL 2 (T-55 step 1; 2026-12-02)

From `D:\Company\labs-windows\js\out\t55-wsl\`, copied byte for byte on 2026-12-03 (see `../README.md`).

| File | What it is |
|---|---|
| `tierflags.txt` | The output of `../tools/wsl-tierflags.sh`, 2026-12-02 08:14 UTC (15:14 UTC+7): for the Linux x64 Node.js 24.22.1, 24.22.3 and 24.22.3 with pointer compression in WSL 2, the version, V8 version, pointer-compression setting and the `default:` line of `--maglev`, `--sparkplug`, `--turbofan` and `--turboshaft` from `--v8-options`; then the CPU model and flags (AVX2, SSE4.2, no AVX-512), kernel, CPU count, memory and OS |

Backs: `[^lab-windows]` in the six docs listed in `../README.md`, for T-55 step 1 (TurboFan is on by default on native x64, so the `--no-turbofan` of the emulated E2 and E9 runs came from the emulation).

How to re-run: in WSL, after `../tools/wsl-get-node.sh`: `bash ../tools/wsl-tierflags.sh`.

Left out: nothing.
