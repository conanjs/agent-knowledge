# require(esm) and CommonJS/ESM interop lab (2026-12-04)

Fixtures, driver and raw outputs behind `knowledge/js-runtime/require-esm-and-cjs-interop-deep-dive.md` and `knowledge/js-runtime/require-esm-and-cjs-interop.md` (`[^lab]`). Behaviour checks only: nothing is timed.

## Versions and environments

| Label | Where | Node.js |
|---|---|---|
| `win-24.22.1` | Windows 11 Pro 10.0.26300 x64, native | v24.22.1 (V8 13.6.233.17-node.58) |
| `linux-24.22.1` | `node:24.22.1-bookworm-slim` (`node@sha256:be8204d4bd327363357f532187b752ff62759c31bedf98e9e18fc08c9cbd605c`, linux/amd64), Docker Desktop 29.9.2 on WSL2, `--network none` | v24.22.1 from the image |

Both outputs are identical apart from path separators. Not run: Node.js 20.19, 22.x, 25.x and 26.x (no binaries or images for them were used, by instruction); version claims for them come from the docs' history blocks.

The `run at` line in each output is UTC (`new Date().toISOString()`): 2026-12-03 18:08 UTC is 2026-12-04 01:08 on the lab machine (SE Asia Standard Time, UTC+7).

## How to run

```bash
node run-lab.mjs win-24.22.1
docker run --rm --network none -v "$(pwd -W):/lab" -w /lab node:24.22.1-bookworm-slim node run-lab.mjs linux-24.22.1 --work /tmp/work   # Git Bash; use $(pwd) elsewhere
```

`run-lab.mjs` copies `fixtures/` to a work folder (default `<os tmp>/require-esm-lab-<label>`), renames `dual/packages` to `dual/node_modules` (a folder named `node_modules` is ignored by git), runs each case with the binary that runs the driver, and writes `out/<label>/results.txt`; the work folder becomes `<WORK>`.

## Cases

| Case | Fixture | Checks |
|---|---|---|
| r01 | `ns/` | Namespace returned by `require()` of an `.mjs` with a default and a named export, one with only a named export, one that exports its own `__esModule`; identity against `import()` |
| r02–r05 | `tla/` | `a.mjs → b.mjs → c.mjs`, top-level `await` in `c.mjs`: caught and uncaught `ERR_REQUIRE_ASYNC_MODULE`, `--experimental-print-required-tla`, and `require()` after `import()` finished the same graph |
| r06–r07 | `mexp/` | `export { Point as 'module.exports' }` with and without a static property; what `import *` sees |
| r08 | `dual/` | Dual package (`"import"` → ESM file, `"require"` → CommonJS file) against an ESM-only package, loaded through both `import()` and `require()` in one process |
| r09–r12 | `flag/` | `process.features.require_module`, `--no-require-module`, the old name `--no-experimental-require-module`, `--trace-require-module=all` |
| r13 | `cjsimport/` | `import *` of CommonJS with detectable and run-time-built exports, and a named import that cannot be detected |
| r14 | `detect/` | ESM syntax in a `.js` file without a `"type"` field and with `"type": "commonjs"` |
| r15 | `cycle/` | ESM → CommonJS → the same ESM: `ERR_REQUIRE_CYCLE_MODULE` |
