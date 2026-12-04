---
schema: topic-index/v1
kind: subtopic
topic: deno/advanced
last-updated: 2026-12-04
---

# Deno advanced: native code, distribution and diagnostics

Using Deno 2.9.8 beyond ordinary scripts: calling C libraries through FFI (foreign function interface) and loading WebAssembly modules; turning a program into a standalone executable with `deno compile`, installing tools with `deno install -g`, and the experimental `deno desktop`; and finding out what a running program does with the inspector, V8 flags, CPU (central processing unit) profiles and built-in OpenTelemetry; intercepting module resolution and loading with `node:module` `registerHooks`; and packaging services as Docker images and checking them in CI (continuous integration) pipelines. Every behaviour was measured in the lab of `deno/deno-lab-setup.md` (the Docker builds on a Windows 11 host with the same image), except the part the Docker docs mark as not run: the GitHub Actions workflow. (Updated on 2026-12-04: the T-200 re-runs added the compiled-binary image, the Debian and distroless images, and the online `npm:` fix for hook-generated source, which this sentence listed as not run.) Not covered: the permission model itself (`deno/security/`), the HTTP server (`deno/web/`), tests and benchmarks (`deno/testing/`), and hosted services such as Deno Deploy.

## Docs
| Doc | Type | Summary | Status |
|---|---|---|---|
| [ffi-and-webassembly.md](ffi-and-webassembly.md) | concept | `Deno.dlopen`, native types, nonblocking calls, pointers and callbacks, why `--allow-ffi` voids the sandbox; `.wasm` imports, `instantiate`/`instantiateStreaming`, shared memory | verified |
| [compile-and-distribution.md](compile-and-distribution.md) | concept | `deno compile` (`denort`, embedded files, six targets, baked permissions and arguments, measured sizes), `deno install -g`/`deno uninstall -g`, `deno desktop` | verified |
| [debugging-profiling-and-telemetry.md](debugging-profiling-and-telemetry.md) | concept | `--inspect*` and the DevTools protocol, `SIGUSR1`, `--v8-flags`, `--cpu-prof*`, heap snapshots, timers, and OpenTelemetry export over OTLP | verified |
| [loader-hooks.md](loader-hooks.md) | how-to | Module loader hooks with `node:module` `registerHooks`: a loader file passed with `--import`/`--preload`, virtual modules, `.txt` as JSON, aliases, test mocks, LIFO order, and the `deno.json` and `module.register()` traps | draft |
| [loader-hooks-deep-dive.md](loader-hooks-deep-dive.md) | deep-dive | Loader hooks end to end: API and contracts, how Deno's ahead-of-time module graph limits hooks, version history 2.4.0 to 2.9.2, nine lab cases in 2.9.8 with raw output, failure matrix | draft |
| [docker-and-ci.md](docker-and-ci.md) | how-to | A production Dockerfile (manifests, `deno ci`, source, `deno cache`, `USER deno`, health check) and a GitHub Actions pipeline (`setup-deno` cache, `deno ci`, `fmt --check`, `lint`, `test --coverage`, `coverage --lcov`); entrypoint and non-root traps | draft |
| [docker-and-ci-deep-dive.md](docker-and-ci-deep-dive.md) | deep-dive | Deno images and CI end to end: what `denoland/deno` ships (user, `DENO_DIR`, entrypoint), Alpine versus scratch versus compiled styles with sizes (the compiled style built in a later re-run; as written it does not start without `LD_LIBRARY_PATH`), Debian and distroless images, layer-cache hits, CI steps and exit codes in 2.9.8, failure matrix | draft |

## References
- [Foreign Function Interface](https://docs.deno.com/runtime/fundamentals/ffi/) — Deno project, living. Backs: FFI scope.
- [deno compile](https://docs.deno.com/runtime/reference/cli/compile/) — Deno project, living. Backs: distribution scope.
- [Debugging](https://docs.deno.com/runtime/fundamentals/debugging/) — Deno project, living. Backs: diagnostics scope.

## Related
- `deno/deno-lab-setup.md` — the lab every output here came from.
- `deno/security/permission-model.md` — what `--allow-ffi` and baked permissions mean.
- `deno/internals/runtime-architecture.md` — ops, resources and the event loop underneath.
