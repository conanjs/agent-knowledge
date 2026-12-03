# T-159 quiet pass: absolute times of `max()`, `str.count` and `s += p`, 2026-12-03

Programs and outputs behind `[^quiet-t159]` in `knowledge/python/best-practices/python-best-practices-lab-deep-dive.md` (§4.14) and `knowledge/python/best-practices/performance.md` (`PY-P4`, `PY-P6`). The rest of the Python best-practices lab is printed in that deep dive; this folder holds only this pass.

## Versions

| Item | Value |
|---|---|
| Machine | Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, AC power; Windows 11 x64 native (Smart App Control off) |
| Windows builds | python.org CPython 3.15.2: `3.15.2 (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:27:03) [MSC v.1951 64 bit (AMD64)]` (default build) and `3.15.2 free-threading build (tags/v3.15.2:5e58eaa, Oct 25 2026, 17:19:11) [MSC v.1951 64 bit (AMD64)]`, under `%LOCALAPPDATA%\Programs\python-lab\` |
| Container | `python@sha256:63bb298d2b7b88f176f51b5189f54ce6535c997682ea70885d2132f5d473a8a5` (the `python:3.15.2-slim` image, linux/amd64, `3.15.2 (main, Nov 24 2026, 04:57:38) [GCC 14.2.0]`), Docker Desktop 29.9.2 with its WSL 2 virtual machine (12 virtual CPUs), `--network none --cpuset-cpus=0-7` |
| Date | 2026-12-03, 13:26:44 to 13:31:11 local time (UTC+7), run alone on the machine; 3 runs of each of 6 variants |

## Files

| File | What it is |
|---|---|
| `t159_quiet.py` | The benchmark: `max()` against a loop, `str.count` against a loop, `''.join` against `s += p` at 1,000 and 10,000 parts; prints ns per item |
| `run_t159_quiet.ps1` | The runner: 3 runs, the 6 variants interleaved within each run, each run its own process, started when the Windows CPU use (2 s average) is below 15% |
| `out-t159/<variant>_run<n>.out` | The 18 outputs, as the runner wrote them (CRLF line endings) |
| `out-t159/loadlog.txt` | The Windows CPU use at each run's start and end, and each run's duration |
| `summarize_t159.py` | Medians, ranges and ratios of the 18 outputs (no timing) |
| `sum_t159.txt` | Its output |

## Run

```console
PS> pwsh -NoProfile -File run_t159_quiet.ps1            # 3 runs per variant; -Smoke for tiny counts
PS> python -I summarize_t159.py out-t159 > sum_t159.txt
```

The runner's comments name the folder it ran from, `D:\Company\labs-windows\round-1203\w1-python\`; it writes `out-t159\` next to itself wherever it is. The two `PYTHONMALLOC` variants run with `-P -s` instead of `-I`, because `-I` implies `-E`, which ignores every `PYTHON*` variable.
