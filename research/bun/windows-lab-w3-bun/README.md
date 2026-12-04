# Bun version-history checks in older Bun images, and the canary DOM test environment (T-30, T-32, 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\round-1203\w3-bun\`, the lab folder of tracker items T-30 (version-history checks that need more Bun images) and T-32 (canary DOM test environment with happy-dom and jsdom), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine.

Backs, under `knowledge/bun/`: the `[^vlab]` footnote of `package-manager/linkers-hoisted-and-isolated.md`, `package-manager/lifecycle-scripts-and-supply-chain.md`, `fundamentals/module-resolution-and-loaders.md` and `fundamentals/running-code-and-transpilation.md` (T-30), and the `[^canarylab]` footnote of `testing/bun-test-runner.md` and `testing/test-config-coverage-reporters.md` (T-32), as the closing notes in `TRACKER.done.md` list. Runs: 2026-12-03, 02:04 to 02:08 UTC (file times), linux/amd64 containers on the Windows 11 x64 laptop (Docker Desktop).

| Path | What it is |
|---|---|
| `probes/linker.sh` | The linker default by `configVersion` (1.3.0, 1.3.2, 1.3.11, 1.4.5) |
| `probes/trust.sh` | Which lifecycle scripts run by default (`trustedDependencies`, `ignoreScripts`) |
| `probes/yaml.sh` | YAML 1.1 against 1.2 booleans in Bun's YAML loader |
| `probes/deco.sh` | Standard against legacy decorators and `emitDecoratorMetadata` |
| `probes/dom.sh`, `dom2.sh`, `dom3.sh` | T-32: whether `[test] environment`, `--environment` and the `@vitest-environment` / `@jest-environment` comments give tests a `document` (`dom.sh`); follow-ups such as comment against flag, DOM state across tests and files, and a missing package (`dom2.sh`); comment placement rules (`dom3.sh`). Run in `oven/bun:canary` (1.4.6-canary.1+c24943ad0) and in 1.4.5 with happy-dom and jsdom installed |
| `out.tar.gz` (30 files, 52 KB unpacked) | `images.txt` (each `oven/bun` tag with its digest, platform and size), `revisions.txt` (`bun --revision` of each), and `out/<probe>-<version>.txt` with the lockfiles `out/lock-<version>.lock` that `linker.sh` wrote; for the DOM probes, `out/dom*-canary.txt` and `out/dom-1.4.5.txt` are the console output filtered to the result lines, `out/dom*-full.txt` the full output of every command, and `out/v145/dom-full.txt` the full output of `dom.sh` in 1.4.5 |

How to re-run: pull the images in `images.txt` by digest, then run each probe inside each image, for example `docker run --rm -v "$PWD/probes:/p:ro" oven/bun:1.3.2 sh /p/linker.sh > out/linker-1.3.2.txt`.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `docs/configuration.mdx`, `docs/dom.mdx` (28 KB) | Saved third-party pages (copies of Bun's docs sources) | The doc's References give each URL |
