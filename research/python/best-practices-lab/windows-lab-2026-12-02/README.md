# Python best-practices lab on the Windows x64 laptop, native waves A and B (2026-12-02 and 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\python\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine; the docs print the outputs they quote but did not say where the files were.

Machine: Windows 11 Pro 10.0.26300 x64, Intel Core i7-10750H (6 cores, 12 threads), 31.8 GB, AC power, power plan "Performance", Smart App Control off. Interpreters: the python.org CPython 3.15.2 default build (`python -I`) and free-threaded build (`python3.15t.exe -I`) from the `python` and `python-freethreaded` NuGet packages, under `%LOCALAPPDATA%\Programs\python-lab\`.

## What ran, and what it backs

| Folder | What ran | When (local time, UTC+7) | Backs |
|---|---|---|---|
| `native-wave-a/` | Wave A: every probe of the lab deep dive once per build (`run_native.ps1 r1`, then `r2`), one at a time, Windows CPU logged around each (`out/<run>/loadlog.txt`); `out/text/` holds extra runs of the text and `asyncio` probes; `tools/` extracted the probes from the deep dive (`extract*.py`), made their Windows copies (`make_win.py`) and diffed the outputs against the deep dive (`compare.py`, output `out/r2/compare.txt`) | 2026-12-02, 23:33 to 23:55 | `[^lab-win-native]` of `knowledge/python/best-practices/python-best-practices-lab-deep-dive.md` and of `concurrency-and-synchronization.md`, `errors-and-exceptions.md`, `functions-and-api-design.md`, `idioms-and-style.md`, `memory.md`, `modules-packaging-and-projects.md` (T-88) |
| `quiet/`, `smoke/`, `make_quiet.py`, `quiet_native.ps1`; `out-quiet/`, `out-smoke/` | Wave B: the timed scripts, alone on the machine, three runs per build with CPU affinity `0xFF` (8 logical CPUs); `make_quiet.py` built `quiet/` and `smoke/` (tiny counts, a test of the runner) from `native-wave-a/run/`; `out-quiet/sum_*.txt` are the summaries | 2026-12-03, 00:35:30 to 00:45:56 (smoke at 00:03) | `[^quiet-win]` of the deep dive and of `performance.md`, `classes-and-data-modeling.md`, `concurrency-and-synchronization.md`, `idioms-and-style.md` (T-88) |
| `recheck_races.ps1`, `out-recheck/` | The free-threaded race probes that wave A ran under load, run again one at a time after wave B | 2026-12-03, 01:25 to 01:27 | The deep dive's free-threaded race notes (`[^lab-win-native]`; T-88) |

The doc paths are under `knowledge/python/best-practices/`. The affinity probe of T-160 and the T-159 files are in `../t159-quiet-2026-12-03/` and its `windows-lab-w1-python/`.

## Files

- Scripts, as plain files (109): `native-wave-a/probes/` (the probes as extracted), `native-wave-a/run/` (the copies that ran, with the Windows changes), `native-wave-a/sync/`, `native-wave-a/tools/`, `native-wave-a/run_native.ps1`, `quiet/`, `make_quiet.py`, `quiet_native.ps1`, `recheck_races.ps1`. `bench_passwords.py` times password hashing on the textbook example passphrase `correct horse battery staple`; it holds no credential.
- `out.tar.gz` (259 files, 390 KB unpacked): `native-wave-a/out/`, `out-quiet/`, `out-smoke/`, `out-recheck/`, and `smoke/` (the smoke copies of the scripts); paths as in the lab folder.

## How to re-run

Wave A: `pwsh -File native-wave-a/run_native.ps1 <label>`. Wave B, alone on a quiet machine: `pwsh -NoProfile -File quiet_native.ps1` (`-Smoke -WaitSeconds 0` for the runner test). Re-check: `pwsh -NoProfile -File recheck_races.ps1`. Each script's header gives its usage; the paths in them point at `D:\Company\labs-windows\python`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `__pycache__/` (2 files, 1 KB) | Bytecode cache | Python writes it again on import |
| The interpreters under `%LOCALAPPDATA%\Programs\python-lab\` (outside the lab folder) | Third-party runtimes | The `python` and `python-freethreaded` 3.15.2 NuGet packages from nuget.org, as the deep dive's §2.2 says |
