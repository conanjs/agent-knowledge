# V8 and Node.js labs on Windows x64 (T-53, T-55, T-151, T-152, T-188; 2026-12-02 and 2026-12-03)

Copied on 2026-12-03 from `D:\Company\labs-windows\js\` (and `round-1203\w3-js-portable\` into `t151-portable/`), byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine; the docs' footnotes said "outputs and run log kept with the lab, outside this repository".

The machine: the Windows 11 Pro 10.0.26300 x64 laptop (ASUS ROG Strix G512LI, Intel Core i7-10750H, 31.8 GB, AC power, power plan "Performance"); the Linux x64 runs used WSL 2 (Ubuntu 24.04) on it.

The lab ran the scripts printed in six docs: `knowledge/js-runtime/v8-compiler-pipeline-deep-dive.md`, `v8-object-and-value-representation-deep-dive.md`, `v8-memory-and-startup-deep-dive.md`, and `knowledge/performance/code-review/problem-classes-javascript-engine.md`, `problem-classes-javascript-language.md`, `problem-classes-nodejs-runtime.md` (the folder names `compiler`, `object`, `memory`, `engine`, `language`, `nodejs` below).

| Folder | What ran | Tracker item | Backs (footnote in the six docs and in `knowledge/javascript/best-practices/`) |
|---|---|---|---|
| `matrix-w/` | The matrix on Windows (column W: Node.js 22.23.4, 24.22.1, 25.7.0) and the timing scripts on native Linux x64, 2026-12-02 | T-53 (Node.js part), T-55 | `[^lab-windows]`, `[^lab-windows-catalog]` |
| `electron-runs/` | The pointer-compression check in GitHub Desktop's signed Electron 44.9.1 (2026-12-02), and the npm Electron 45.6.0 run as Node (E7w, 2026-12-03) | T-53 (Electron part) | `[^lab-windows]` (the Electron 44.9.1 lines of the compiler doc §6.5), `[^lab-windows-electron]`, `[^lab-windows-electron-catalog]` |
| `t152/` | Why pointer compression slows the `odd squares` loops and `__proto__` literals: E9c against E9n in WSL 2, 2026-12-03 | T-152 | `[^lab-t152]` |
| `t188/` | Linux `perf` on three of T-152's C++-runtime cases (cycle samples with call chains, LBR branch stacks, counters), E9c against E9n in WSL 2, 2026-12-03 evening; copied from `D:\Company\labs-windows\round-1203\w9-t188\` (its own README lists the files) | T-188 | `[^lab-t188]` |
| `t55-wsl/` | The default tier flags of each Linux x64 build | T-55 step 1 | `[^lab-windows]` (TurboFan on by default on native x64) |
| `t151-portable/` | The printed scripts made portable to Windows, run as printed, 2026-12-03 | T-151 | `[^lab-t151]` |

Not here: the Chrome runs of T-53 and T-153 (`[^lab-windows-chrome]`, `[^lab-windows-chrome-1203]`) are in `../v8-chrome-background-tabs-windows/`.

## Shared files (plain, at the lab's own paths)

| Path | What it is |
|---|---|
| `run-matrix.ps1` | The runner: runs each entry of `runs.json` on each build, logs the machine state (CPU load, AC power, power plan, busy processes) into each output and into `out\runs.csv`; its header lists the switches (`-Phase behavior`/`timing`, `-Wsl`, `-AsWritten`, `-Norm`, `-Electron`) |
| `runs.json` | The run list (doc, entry, script, flags, repeat count, whether the 14.1-mask copy and WSL also run), built by `tools/gen-runs.mjs` |
| `scripts/<doc>/` | Every lab script as the six docs printed it on 2026-12-02, written by `tools/extract.mjs`, with `scripts/manifest.json` (per script: doc line and every command the doc gives) |
| `scripts-win/<doc>/` | The Windows copies (`tools/make-win.mjs`: path changes for Windows); the outputs marked `aswritten` ran `scripts/` instead |
| `scripts-b14/` | The 14.1-mask copies of compiler and engine scripts, for builds with V8 14.1 or later (25.7.0, Electron) |
| `tools/` | `extract.mjs`, `gen-runs.mjs`, `make-win.mjs`, `win-shim.mjs` (the `--import` preload of the `norm` runs), `compare.mjs`, `summarize.mjs`, `ratios.mjs`, `survey.mjs`, `add-column.mjs` and `frontmatter.mjs` (write the W column and front matter into the docs), `col-<doc>.json` (the W column values), `fuses.mjs` (reads Electron's fuse wire), `get-electron.mjs`, `wsl-get-node.sh`, `wsl-tierflags.sh` |
| `electron/package.json`, `electron/package-lock.json` | The npm project that installed `electron@45.6.0` (E7w) |
| `ts-pkg/package.json`, `ts-pkg/package-lock.json` | The npm project that installed TypeScript 5.9.3 for `scripts-win/language/ts.mjs` |

Each subfolder's `out.tar.gz` holds paths relative to this folder (`out/...`, `out-smoke/...`), except `t152/` and `t151-portable/`, whose archives hold paths relative to their own folder. Unpack with `tar -xzf <sub>/out.tar.gz` here (or in the subfolder for those two).

## Left out

| What | Why | How to regenerate |
|---|---|---|
| `electron/node_modules/` (565 files, 388.9 MB): the `electron` package with its `dist/` (Electron 45.6.0 for win32-x64: `electron.exe`, Chromium `.pak` and `.dll` files) and its dependencies | Package cache and licensed third-party binaries | `npm ci` in `electron/` (the package's `install.js` downloads `electron-v45.6.0-win32-x64.zip` and checks it against its `checksums.json`), or `node tools/get-electron.mjs` |
| `ts-pkg/node_modules/` (139 files, 23.6 MB): TypeScript 5.9.3 | Package cache | `npm ci` in `ts-pkg/` |
| `tmp/` | Empty | — |
| The Node.js builds: the official Windows zips (22.23.4, 24.22.1, 25.7.0) and, in the WSL home, `~/node-lab/` and `~/node-pc/` (Linux x64 24.22.1, 24.22.3, 24.22.3 with pointer compression) | Downloaded runtimes, outside the lab folder | From nodejs.org/dist and unofficial-builds.nodejs.org; `tools/wsl-get-node.sh` downloads and checks the Linux ones against `SHASUMS256.txt` |
