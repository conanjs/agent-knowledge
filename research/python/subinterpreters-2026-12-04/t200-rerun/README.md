# T-200 lab L3 P1: a multi-phase module without `Py_mod_multiple_interpreters` in an own-GIL interpreter (2026-12-04)

**What.** One case, P1 of lab row L3 in `research/_audit/t200-plan-2026-12-04/README.md` §3. A multi-phase-init C extension module with no `Py_mod_multiple_interpreters` slot is imported in the main interpreter, then in an interpreter made by `concurrent.interpreters.create()`. Two control modules carry the slot explicitly: one with `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED`, one with `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED`. As a contrast, all three are also imported in subinterpreters that share the main GIL, made with the private `_interpreters` module.

**Why.** T-200 item 4. `knowledge/python/concurrency/subinterpreters-deep-dive.md` §4.5 said that whether such a module fails to import in an own-GIL interpreter "was not run ⚠️ unverified (inference from the two pages)".

**How.** The same image and the same way of building C code as the original lab (`../README.md`, `../run.sh`): `gcc -shared -fPIC $(python3-config --includes)` inside the container, output in `/tmp/build` (not committed), `PYTHONPATH=/tmp/build`. Nothing is timed. Run-time estimate written before the run: smoke under 1 min, the two main runs about 1 min.

## Versions

| What | Value |
|---|---|
| Image | `python:3.15`, digest `sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028` (`docker images --digests`, 2026-12-04), the same as the original lab; `docker image inspect` Size 1628778019 bytes |
| `python -VV` | `Python 3.15.2 (main, Nov 24 2026, 07:44:16) [GCC 14.2.0]` (`out/smoke.txt:1`, `out/run1.txt:4`) |
| Compiler | `gcc (Debian 14.2.0-19) 14.2.0`, in the image (`out/smoke.txt:2`) |
| Extension suffix | `.cpython-315-x86_64-linux-gnu.so` (`out/smoke.txt:3`) |
| Host | Windows 11 Pro 10.0.26300, Docker Desktop (WSL 2), Docker Engine 29.9.2 |
| Network | `--network none`; no download, nothing installed |

## Commands

From Git Bash on the host, in this folder (`D:\Company\ak-wt\t200-l3\research\python\subinterpreters-2026-12-04\t200-rerun`):

```sh
MSYS_NO_PATHCONV=1 timeout 120 docker run --rm --network none --name t200-l3-smoke python:3.15 \
  sh -c 'python -VV; gcc --version | head -1; python3-config --extension-suffix' > out/smoke.txt 2>&1
for n in 1 2; do
  MSYS_NO_PATHCONV=1 timeout 120 docker run --rm --network none --name t200-l3-p1-run$n \
    -v "$(pwd -W):/lab:ro" python:3.15 sh /lab/run.sh > out/run$n.txt 2>&1
done
diff out/run1.txt out/run2.txt     # no output: identical
```

## Files

| File | What it is |
|---|---|
| `multiphase.c` | The module: `PyModuleDef_Init()`, a `Py_mod_exec` slot, `m_size = 0`. `run.sh` compiles it three times: `mp_noslot` (no `Py_mod_multiple_interpreters` slot), `mp_supported` (`Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED`), `mp_pergil` (`Py_MOD_PER_INTERPRETER_GIL_SUPPORTED`) |
| `probe_p1.py` | Imports each module in main, prints the config of a `concurrent.interpreters.create()` interpreter, imports each module in a fresh one, then in three shared-GIL configs from `_interpreters.new_config()` |
| `run.sh` | Runs inside the container: builds, prints `python -VV`, runs the probe |
| `out/smoke.txt` | Smoke step: `python -VV`, `gcc --version`, extension suffix |
| `out/run1.txt`, `out/run2.txt` | Raw outputs of the two runs; byte-identical |

## Results (`out/run1.txt`)

| Line | Case | Result |
|---|---|---|
| 6–8 | Import in the main interpreter | All three import |
| 9 | Config of `concurrent.interpreters.create()` | `check_multi_interp_extensions=True, gil='own'` |
| 10 | `mp_noslot` in that interpreter (T-200 item 4) | `ImportError` `module mp_noslot does not support loading in subinterpreters` |
| 11 | `mp_supported` (explicit `Py_MOD_MULTIPLE_INTERPRETERS_SUPPORTED`) | The same `ImportError`, so the missing slot behaves as this value |
| 12 | `mp_pergil` (`Py_MOD_PER_INTERPRETER_GIL_SUPPORTED`) | Imports |
| 13–16 | Config `isolated` with `gil='shared'` (`check_multi_interp_extensions=True`) | All three import, `mp_noslot` included |
| 17–20 | The same with `use_main_obmalloc=True` | All three import |
| 21–24 | Config `legacy` (`check_multi_interp_extensions=False`, `gil='shared'`) | All three import |

The `slot =` value on lines 7 and 8 is the module constant set from the `MULTI_LABEL` macro; the preprocessor expanded the slot names there to their values, `((void *)1)` and `((void *)2)`. It does not affect the import.

**Limits.** One module shape (no state, one function). The shared-GIL contrast uses the private `_interpreters` module, whose API may change. Default (GIL) build only; the free-threaded build was not run (no `3.15t` image tag, see `../README.md`).
