# Lab folder `round-1203\w1-python`: the T-160 probe and the T-159 follow-up files (T-159, T-160)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w1-python\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. The quiet pass of T-159 itself (`run_t159_quiet.ps1`, `t159_quiet.py`, `out-t159/`) is already in `..`, byte for byte; its console log `run_t159_quiet.console.txt` was not, and is in the archive here.

Backs, in `knowledge/python/best-practices/python-best-practices-lab-deep-dive.md`: `[^lab-affinity]` (§4.13, also `threads-processes-and-the-gil.md`; T-160) and `[^lab-t159]` (the source and build follow-up of §4.14; T-159). Runs: 2026-12-03, 01:30 to 01:41 UTC (08:30 to 08:41 local time), Windows 11 x64 native with both python.org CPython 3.15.2 builds, and the `python:3.15.2-slim` container for the Linux lines.

| Path | What it is |
|---|---|
| `affinity_probe.py`, `run_affinity.ps1` | T-160: does `os.process_cpu_count()` follow the CPU affinity on Windows (five cases per build) |
| `t159_dis.py` | T-159, no timing: the specialized instructions each loop of `bench_builtins.py` and `bench_perf.py` runs |
| `codegen/count_char.c` | T-159: the two `str.count` loops of CPython 3.15.2 `Objects/stringlib/fastsearch.h`, compiled on their own to see whether the compiler vectorizes them |
| `out.tar.gz` (21 files, 42 KB unpacked) | `affinity_probe.out` (Windows), `affinity_linux.out` (the container with `--cpuset-cpus`), `t159_dis.out`, `linux_sysconfig.out`, `codegen/` (MSVC and GCC assembly listings and vectorizer reports), `smoke_*.txt` and `out-t159-smoke/` (the smoke runs of the quiet runner, not evidence), `run_t159_quiet.console.txt` (the console log of the quiet pass in `../out-t159/`); paths as in the lab folder |

How to re-run: `pwsh -NoProfile -File run_affinity.ps1`; `python -I t159_dis.py` and `python3.15t -I t159_dis.py`; the compiler commands are in the deep dive's follow-up note (`[^lab-t159]`).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `dl/Python-3.15.2.tar.xz` (28 MB) and `src/Python-3.15.2/` (the same tarball unpacked, 5,455 files, 130 MB) | Third-party download and source tree, read for `[^lab-t159]` | Download `Python-3.15.2.tar.xz` from python.org, check its SHA-256, unpack it |
| `codegen/count_char.obj` (847 bytes) | Build output of `count_char.c` | `cl /nologo /c /O2 /Qvec-report:2 /FAs /Facount_char_msvc_O2.asm count_char.c` (MSVC 19.52, the deep dive's command) |
