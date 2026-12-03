# C extensions and ctypes lab, 2026-12-04 (tracker item T-85)

Probes behind `knowledge/python/extending/c-extensions-and-ctypes.md` and `knowledge/python/extending/c-extensions-and-ctypes-deep-dive.md`. Three small C extension modules and one plain C library, compiled with gcc inside the container and probed from Python. Nothing is timed.

## Versions

| What | Value |
|---|---|
| Image | `python:3.15` (Debian 13, amd64), digest `sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028`, already pulled for T-113 (see `../subinterpreters-2026-12-04/README.md`) |
| `python -VV` | `Python 3.15.2 (main, Nov 24 2026, 07:44:16) [GCC 14.2.0]` |
| Compiler | `gcc (Debian 14.2.0-19) 14.2.0`, flags `-shared -fPIC -Wall -Werror` plus `python3-config --includes` |
| Free-threaded build (`3.15t`) | **not run**: Docker Hub listed no free-threaded tag of the official `python` image on 2026-12-04 |

No download beyond the image; setuptools was not needed (the modules are compiled with gcc directly) and was not installed.

## Files

| File | What it is |
|---|---|
| `spam.c` | Multi-phase init (`PyInit_spam` → `PyModuleDef_Init`), per-module state holding its own exception, slots `Py_mod_exec`, `Py_mod_multiple_interpreters` = `Py_MOD_PER_INTERPRETER_GIL_SUPPORTED`, `Py_mod_gil` = `Py_MOD_GIL_NOT_USED`. Compiled twice: version-specific, and with `-DPy_LIMITED_API=0x030F0000` as `spam.abi3.so` |
| `spam315.c` | The same idea with the 3.15 export hook: `PyModExport_spam315()` returns a static `PySlot` array (`Py_mod_abi`, `Py_mod_name`, `Py_mod_doc`, `Py_mod_methods`, `Py_mod_exec`, …); no `PyInit_` and no `PyModuleDef` |
| `demo.c` | A plain C library for ctypes: `half(double)`, `big()` returning `int64_t`, `greet()` returning `const char *`, a struct, a buffer filler, a callback taker and a function that sets `errno` |
| `probe_ext.py` | Probes E00 to E06; each output line starts with its id |
| `run.sh` | Runs inside the container: compiles into `/tmp/build` (not committed), lists the exported and imported symbols with `nm -D`, runs the probes |
| `out/run1.txt`, `out/run2.txt` | Raw outputs of two runs (identical) |

## Commands

```sh
for n in 1 2; do
  MSYS_NO_PATHCONV=1 timeout 120 docker run --rm --name c4-ext \
    -v "D:/Company/ak-wt/docs-c4/research/python/c-extensions-2026-12-04:/lab:ro" \
    python:3.15 sh /lab/run.sh > out/run$n.txt 2>&1
done
diff out/run1.txt out/run2.txt
```

## Run 1 against run 2

Identical, including the wrong integer (`1`) that `half(3.0)` returned while `restype` was still the default `c_int`.

## Related lab

`../subinterpreters-2026-12-04/` compiled a single-phase module (`legacyext.c`, `m_size = -1`) and showed that it refuses to load in a subinterpreter; E02 here shows that the multi-phase `spam` and the export-hook `spam315` load there.
