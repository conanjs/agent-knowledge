# Ticks lab on Windows (2026-12-20)

The same lab as `../README.md`, run once on Windows, so the deep dive
`knowledge/js-runtime/event-loop-ticks-nexttick-and-timers-deep-dive.md` can say which results hold there.
Raw output only; nothing here is interpreted.

## Versions
- Node.js v24.22.1 (`node -v`), libuv 1.52.1, V8 13.6.233.17-node.58
  (`node -p "process.versions.uv + ' ' + process.versions.v8"`): the same versions as the macOS run.
- Windows 11 Pro, `ver`: `Microsoft Windows [Version 10.0.26300.10251]`, 64-bit.
- CPU: x64, Intel Core i7-10750H @ 2.60 GHz, 12 logical processors (`process.arch`, `os.cpus()`).
- Run 2026-12-20 by a Claude Code agent, from Git Bash, in `research/js-runtime/ticks-lab/`, each script once.

## Commands
```bash
mkdir -p windows
node order.cjs        > windows/order-cjs-output.txt 2>&1
node order.mjs        > windows/order-mjs-output.txt 2>&1
node operations.cjs   > windows/operations-output.txt 2>&1
node main-script.cjs  > windows/main-script-output.txt 2>&1
NODE_DEBUG=timer node timers-one-handle.cjs > windows/timers-one-handle-output.txt 2>&1
node loop-count.cjs   > windows/loop-count-output.txt 2>&1
node econnrefused.cjs > windows/econnrefused-output.txt 2>&1
```
PowerShell equivalent for the timer trace: `$env:NODE_DEBUG='timer'; node timers-one-handle.cjs; Remove-Item Env:NODE_DEBUG`.

Every run exited with code 0. Before `econnrefused.cjs`, `netstat -ano` showed nothing listening on port 9.
`econnrefused.cjs`'s whole process took 437 ms of wall time (Git Bash `date +%s%N` before and after; includes Node.js start-up).

## New scripts
`timers-one-handle.cjs`, `loop-count.cjs` and `econnrefused.cjs` (next to the existing scripts) were added for this run,
with the code the macOS session specified. The existing scripts and outputs are unchanged.

## Output files
| File | Script |
|---|---|
| `order-cjs-output.txt` | `order.cjs` (cases A–I) |
| `order-mjs-output.txt` | `order.mjs` (case J) |
| `operations-output.txt` | `operations.cjs` |
| `main-script-output.txt` | `main-script.cjs` |
| `timers-one-handle-output.txt` | `timers-one-handle.cjs` with `NODE_DEBUG=timer` |
| `loop-count-output.txt` | `loop-count.cjs` |
| `econnrefused-output.txt` | `econnrefused.cjs` |
