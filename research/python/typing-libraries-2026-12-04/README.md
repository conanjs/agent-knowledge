# Shipping types from a library: lab, 2026-12-04 (tracker item T-114)

Probes behind `knowledge/python/typing/typing-libraries-and-stubs.md` and `knowledge/python/typing/typing-libraries-and-stubs-deep-dive.md`. Four tiny wheels, one consumer file and one annotation-test file, checked with mypy and pyright. Nothing is timed (pyright prints its own run time, which differs between runs).

## Versions and downloads

| What | Value |
|---|---|
| Image | `python:3.15` (Debian 13, amd64), digest `sha256:9a432b7f5e2d651c668113227e93fac71728470ccc792061e903c2f074741028`, already pulled for T-113 (see `../subinterpreters-2026-12-04/README.md`) |
| `python -VV` | `Python 3.15.2 (main, Nov 24 2026, 07:44:16) [GCC 14.2.0]` |
| mypy | `mypy 2.4.1 (compiled: yes)` |
| pyright | `pyright 1.1.414` (the PyPI package with the `nodejs` extra, which bundles Node.js; pyright ran with the container's network disconnected, so it fetched nothing at run time) |

PyPI downloads, installed only into `/tmp/venv` inside container `c4-typing` with `pip install mypy "pyright[nodejs]"` on 2026-12-04. Sizes are the wheel files, measured with `pip download --no-deps` of the same versions:

| Wheel | Bytes |
|---|---|
| `mypy-2.4.1-cp315-cp315-manylinux2014_x86_64…whl` | 15,445,573 |
| `pyright-1.1.414-py3-none-any.whl` | 6,225,049 |
| `nodejs_wheel_binaries-24.19.0-py2.py3-none-manylinux_2_28_x86_64.whl` | 61,123,607 |
| `ast_serialize-0.13.1-cp315-abi3.abi3t-manylinux_2_17_x86_64…whl` | 1,303,466 |
| `librt-0.17.0-cp315-cp315-manylinux2014_x86_64…whl` | 614,977 |
| `pathspec-1.1.1-py3-none-any.whl` | 57,328 |
| `typing_extensions-4.16.0-py3-none-any.whl` | 45,571 |
| `nodeenv-1.12.0-py3-none-any.whl` | 39,442 |
| `mypy_extensions-1.2.0-py3-none-any.whl` | 5,114 |

The container was removed at the end. Nothing was installed on the host.

## Files

| File | What it is |
|---|---|
| `src/typedlib/` | Inline annotations, an `@overload`ed `parse()`, one unannotated public function and one un-declared attribute, **with** `py.typed` |
| `src/nomarker/` | The same code **without** `py.typed` |
| `src/plainlib/` | No annotations, no `py.typed` |
| `src/plainlib-stubs/` | A stub-only package (`plainlib-stubs/__init__.pyi`) for `plainlib`, with one deliberate mistake: `area(w, h)` where the runtime has `area(width, height)` |
| `mkwheel.py` | Builds a pure-Python wheel with the standard library only (no setuptools), so each wheel holds exactly the files listed in T01 |
| `consumer/consumer.py` | `reveal_type()` of each library's calls, plus two calls that should fail |
| `consumer/typing_tests/test_parse.py` | `assert_type()` checks and `# type: ignore` lines, one of them deliberately unnecessary |
| `run.sh` | Scenarios T01 to T13, run inside the container on a copy of this folder |
| `out/run1.txt`, `out/run2.txt` | Raw outputs of two runs |

## Commands

From Git Bash on the host:

```sh
MSYS_NO_PATHCONV=1 docker run -d --name c4-typing \
  -v "D:/Company/ak-wt/docs-c4/research/python/typing-libraries-2026-12-04:/lab:ro" python:3.15 sleep 3600
MSYS_NO_PATHCONV=1 docker exec c4-typing sh -c 'python -m venv /tmp/venv && /tmp/venv/bin/pip install -q mypy "pyright[nodejs]"'
docker network disconnect bridge c4-typing
MSYS_NO_PATHCONV=1 docker exec c4-typing sh /lab/run.sh > out/run1.txt 2>&1
MSYS_NO_PATHCONV=1 docker exec c4-typing sh /lab/run.sh > out/run2.txt 2>&1
diff out/run1.txt out/run2.txt
docker rm -f c4-typing
```

## Run 1 against run 2

Identical except pyright's "Completed in …sec" lines in T09 and T10.

## Results in one table

| Library (installed wheel) | mypy 2.4.1 | pyright 1.1.414 |
|---|---|---|
| `typedlib` (inline + `py.typed`) | Types used: `parse("1")` is `int`, `parse(b"1")` is `str`; unannotated `untyped_helper()` is `Any` (T03) | Same; `untyped_helper()` is `Unknown` (T04) |
| `nomarker` (inline, no `py.typed`) | `error: Skipping analyzing "nomarker": module is installed, but missing library stubs or py.typed marker [import-untyped]`; calls are `Any` (T03) | Annotations read anyway: `nomarker.parse("1")` is `int` (T04) |
| `plainlib` (no types) | `import-untyped`; `area()` is `Any` (T03) | Inferred from the source: `plainlib.area(2, 3)` is `Literal[6]` (T04) |
| `plainlib` + `plainlib-stubs` | `area()` is `int`; `area("a", 3)` is an `arg-type` error (T06) | `area()` is `int`; `area("a", 3)` is a `reportArgumentType` error naming stub parameter `w` (T07) |
