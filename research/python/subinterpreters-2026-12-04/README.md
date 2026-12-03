# Subinterpreters lab, 2026-12-04 (tracker item T-113)

Probes behind `knowledge/python/concurrency/subinterpreters.md` and `knowledge/python/concurrency/subinterpreters-deep-dive.md`. Behaviour only: what crosses between interpreters, which errors come back, and which extension modules load. Nothing is timed (the tracker item's timing comparison with `ProcessPoolExecutor` and `python3.15t` threads was left out of this run on purpose).

## Versions and download

| What | Value |
|---|---|
| Image | `python:3.15` (Debian 13 "trixie", amd64), digest `sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028`, 1.63 GB unpacked (`docker image inspect` Size 1628778019 bytes); pulled 2026-12-04, the newest 3.15 tag on Docker Hub that day (3.15.2) |
| `python -VV` | `Python 3.15.2 (main, Nov 24 2026, 07:44:16) [GCC 14.2.0]` (first line of `out/run1.txt`) |
| Compiler | `gcc (Debian 14.2.0-19) 14.2.0`, in the image |
| Host | Windows 11 Pro 10.0.26300, Docker Engine 29.9.2 (Linux engine) |
| Free-threaded build | not run: Docker Hub listed no free-threaded (`3.15t`) tag of the official `python` image on 2026-12-04 |

No PyPI package was installed.

## Files

| File | What it is |
|---|---|
| `probe_interp.py` | Probes I00 to I12; each output line starts with its id |
| `legacyext.c` | A single-phase-init extension module (`m_size = -1`, no `Py_mod_*` slots), compiled in the container for probe I12 |
| `run.sh` | Runs inside the container: compiles `legacyext` into `/tmp/build` (not committed), prints `python -VV`, runs the probe, then I13: two one-line programs that exit with an interpreter still open, one with the handle dropped (I13a) and one with it kept in a name (I13b) |
| `out/run1.txt`, `out/run2.txt` | Raw outputs of two runs |
| `out/source-futures-interpreter-80-140.txt` | Lines 80 to 140 of `/usr/local/lib/python3.15/concurrent/futures/interpreter.py` in the image: `WorkerContext.run()`, which re-raises the original exception `from` the `ExecutionFailed` |

## Commands

From Git Bash on the host, in this folder:

```sh
for n in 1 2; do
  MSYS_NO_PATHCONV=1 timeout 120 docker run --rm --name c4-interp \
    -v "D:/Company/ak-wt/docs-c4/research/python/subinterpreters-2026-12-04:/lab:ro" \
    python:3.15 sh /lab/run.sh > out/run$n.txt 2>&1
done
diff out/run1.txt out/run2.txt
MSYS_NO_PATHCONV=1 docker run --rm --name c4-src python:3.15 \
  sh -c 'sed -n 80,140p /usr/local/lib/python3.15/concurrent/futures/interpreter.py' \
  > out/source-futures-interpreter-80-140.txt
```

## Run 1 against run 2

The runs match line for line except the object addresses in the three I07 `NotShareableError` messages.

## Findings that differ from a first reading of the docs

| Probe | Docs | Lab |
|---|---|---|
| I03 | `prepare_main()`: values are "shared or copied" like other cross-interpreter data | `prepare_main(data=[1, 2, 3])` raised `NotShareableError: [1, 2, 3] does not support cross-interpreter data`; a tuple of `int`, `str` and `None` went through |
| I07, I11 | `InterpreterPoolExecutor` "serializes the callable and arguments using `pickle`" | A `lambda` (which `pickle` cannot serialize by reference) went through a `Queue` and through the executor and returned `1`; a closure raised `NotShareableError` |
| I08 | `Interpreter.call()` returns the result | An uncaught exception in `call()` surfaced as `ExecutionFailed` with no `__cause__`; the executor instead re-raised the original `ValueError` with `__cause__` set to `ExecutionFailed` |
