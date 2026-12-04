# Lab folder `round-1203\r1-t112`: the log files the lab wrote (T-112)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\r1-t112\`, the lab folder of tracker item T-112 (logging configuration for applications), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included.

Backs: `knowledge/python/tooling/logging-configuration.md`. Runs: 2026-12-03, 01:28 to 01:48 UTC (file times), Windows 11 x64 native with both python.org CPython 3.15.2 builds (versions in `../README.md`).

`../out/` holds what the programs printed. This folder holds the log files they wrote, which `../README.md` says stay out of git (`work-<build>-run<N>` folders).

| Path | What it is |
|---|---|
| `out.tar.gz` (96 files, 401 KB unpacked): `lab/work-default-run1/`, `lab/work-default-run2/`, `lab/work-freethreaded-run1/`, `lab/work-freethreaded-run2/` | The log files of each native run: `orders.jsonl`, `stock.jsonl`, the size-rotated `pool.jsonl` and `pool.jsonl.1` to `.3` of the process pool, and the rotation folders `rot-a`, `rot-B`, `rot-C` of `../lab_rotation.py` |
| `work/` in the archive | The same files from a first trial run, before the two counted runs |
| `tools/line70.txt` in the archive | Line 71 of `../lab_rotation.py` (the regular expression that keeps only file names), saved while editing it |
| `tools/html2txt.py` | Turned saved docs.python.org pages into text for reading |

Already in the repository, byte for byte: the programs (`lab/*.py`, `run_native.ps1`, `run_container.sh` and the copies of the programs inside each `work-*` folder) as `../*.py`, and `lab/out/` as `../out/`.

How to re-run: `pwsh -NoProfile -File research/python/logging-lab/run_native.ps1` (see `../README.md`); it creates the `work-<build>-run<N>` folders next to the scripts.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `sources/` (41 files, 6.4 MB) | Saved third-party pages (docs.python.org) and CPython 3.15.2 source files (`logging/__init__.py`, `config.py`, `handlers.py`) with their text copies; the repository keeps no saved pages | The doc's References give each URL; `tools/html2txt.py` turns a saved page into text |
| `__pycache__/` folders (12 files, 66 KB) | Bytecode cache | Python writes them again on import |
