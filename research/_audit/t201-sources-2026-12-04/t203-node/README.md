# T-203 (Node.js group): source excerpts (2026-12-04)

**What.** The Node.js sources read to settle the claims that the coordinator added to T-203 on 2026-12-04, so that the four Node.js docs below can return to `status: verified`. Each `.txt` file holds one or more sources at a pinned tag, with the URL, the date read, the lines quoted and the exact lines, numbered as in the fetched file. The lab claims of T-203 are not here: they are in `research/js-runtime/node-permission-model-2026-12-04/t203-rerun/` and `research/js-runtime/require-esm-2026-12-04/t203-rerun/`.

**Who and where.** A Claude Code subagent (Opus 5.5) on Windows 11 Pro 10.0.26300, worktree `kb/t203-node`, 2026-12-04.

**How.**
- Node.js at tag `v24.22.1` (tag object `d01285110044365f0ad4fec24482a585646640e2`, commit `ce7aaf1cee78b8cf0ce17364260535c418d3ed26`, from `gh api repos/nodejs/node/git/refs/tags/v24.22.1` and `.../git/tags/<object>`), the version the docs and labs are about.
- Files fetched raw with `curl` from `https://raw.githubusercontent.com/nodejs/node/v24.22.1/<path>`, each HTTP 200: `lib/internal/modules/esm/module_job.js`, `lib/internal/modules/esm/loader.js`, `lib/internal/modules/cjs/loader.js`, `src/module_wrap.cc`, `doc/api/permissions.md`, `doc/api/errors.md`, `SECURITY.md`. The fetched files are not committed (whole Node.js source files); `make-excerpts.py` writes the excerpts from them: `python -I make-excerpts.py <folder of fetched files> <this folder>`, each file saved with `/` replaced by `_`.
- The absence of "container" was checked with `grep -c -i container` on the whole fetched `doc/api/permissions.md` and `SECURITY.md`: 0 matches in each.
- No lab was run for these items.

## Claims and results

| # | Doc and claim (before) | Result | Excerpt |
|---|---|---|---|
| N1 | `knowledge/js-runtime/require-esm-and-cjs-interop.md` Edge cases row 1 (`:59` at 7d42aa0), "The graph is checked, not its state (analysis, ours) ⚠️"; deep dive §3 Top-level `await` item 4 (`:89`), the same, "from the stack frame `ModuleJobSync.throwIfAsyncGraph`" | ✅ Settled. `importSyncForRequire` finds the job that `import()` cached; when its status is at least `kInstantiated` it calls `throwIfAsyncGraph` (esm `loader.js` 288–293) before the `kEvaluated` return (294). `throwIfAsyncGraph` is on `ModuleJobBase` (`module_job.js` 243) and tests only `this.module.hasAsyncGraph` (307–313), which `ModuleWrap::HasAsyncGraph` computes once from V8's `IsGraphAsync()` (`module_wrap.cc` 270–278); the getter only requires instantiation (984–997). Nothing reads the evaluation result | `node-require-async-graph.txt` |
| N2 | `require-esm-and-cjs-interop.md` Edge cases row 2 (`:60`), "A cycle cannot be loaded synchronously (analysis, ours) ⚠️" | Corrected (narrowed). The docs: an edge between CommonJS and ESM in an immediate cycle is refused "because ES Modules cannot be evaluated while they are already being evaluated", and a lazy `require()` in an inner function avoids it (`errors.md` 2860–2871). The source throws when the required ES module's status is not `kEvaluated` (cjs `loader.js` 1080–1089) or is `kEvaluating` (esm `loader.js` 318–334, 361–371). The old sentence spoke of any cycle and gave no source | `node-require-cycle.txt` |
| N3 | `node-permission-model-deep-dive.md` §6 first item (`:168`), "containers are one form of that isolation (analysis, ours) ⚠️"; `node-permission-model.md` Trade-offs row 3 (`:75`), "that it contains untrusted code in general, and containers as one form of it, is our analysis ⚠️" | Corrected (narrowed to what the sources name). `permissions.md` names OS-level process isolation, separate OS users per process and seccomp/AppArmor (lines 370–373), and for sandboxing untrusted code, different OS users or "OS-level isolation mechanisms outside of Node.js" (375–381). `SECURITY.md`: the model is not a security boundary against intentional misuse (475–481, 486–496). Neither file contains "container" | `node-permission-isolation.txt` |

Note on N2: the lab's r15 message, `Cannot require() ES Module …/a.mjs in a cycle. (from …/main.cjs)`, ends where the CommonJS loader's message ends (cjs `loader.js` 1083–1087); the ESM loader's message adds "A cycle involving require(esm) is not allowed …" (esm `loader.js` 331–333). So r15 most likely came from the CommonJS loader's check (analysis, ours, from the message text; the stack was not printed). The doc's corrected sentence covers both checks.

## Files

| File | Content |
|---|---|
| `make-excerpts.py` | Writes the three excerpt files from the fetched sources |
| `node-require-async-graph.txt` | esm `loader.js` 260–294, `module_job.js` 243 and 300–314, `src/module_wrap.cc` 270–278 and 984–997 |
| `node-require-cycle.txt` | cjs `loader.js` 1074–1089, esm `loader.js` 318–334 and 361–371, `doc/api/errors.md` 2860–2871 |
| `node-permission-isolation.txt` | `doc/api/permissions.md` 360–381, `SECURITY.md` 475–481 and 486–496 |

## Checks

`pnpm run validate-docs-urls` after the doc changes: `out-validate-docs-urls.txt`, exit 1 from 72 FAILs, none in the changed docs (70 × HTTP 503 from `ar5iv.labs.arxiv.org` in `machine-learning/`, the known `bun.report` placeholder (404) and metacpan.org HTTP 402). No FAIL or warning names `node-permission-model*.md`, `require-esm-and-cjs-interop*.md` or `js-runtime/index.md`. The four new reference URLs (`SECURITY.md`, esm and cjs `loader.js`, `errors.md` at v24.22.1) also gave HTTP 200 with `curl -L`.
