# T-200 re-run, lab L5 case D5: `--experimental-loader` and an async `register()` hook on Deno 2.9.8 (2026-12-04)

## What and why

T-200 item 9, the part that needs no download (plan `research/_audit/t200-plan-2026-12-04/README.md` §2 row 9, §3 row "L5 Deno 2.9.8, local", case D5). `knowledge/deno/advanced/loader-hooks-deep-dive.md` §3.5 step 4 (line 91 at main 3db1bd7) says the Deno 2.8.0 release notes list "run register() hooks in worker thread, add --experimental-loader flag" (#33906), and that "whether `--experimental-loader` still works in 2.9.8 was not tested". The other half of that sentence (async `register()` hooks in 2.8.x) needs a 2.8.x image, a download: plan case D7, out of scope here.

The pull request page (#33906, read 2026-12-04) describes the flag as a hidden Deno CLI flag with a `--loader` alias, passed through when a child process is spawned; so D5 tries the flag on `deno run`, its alias, `NODE_OPTIONS`, and a Node-style `child_process` spawn.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Git Bash, Docker Desktop, Docker Engine 29.9.2 |
| Image | `denoland/deno:alpine-2.9.8`, `sha256:75749604f68aea01d39bead15fd1c86343639e44eb8c58ab051da8a924799d01`, linux/amd64 (`out/smoke.txt:2`), the original lab's image |
| Deno | 2.9.8 (stable, release, x86_64-unknown-linux-gnu), V8 15.0.245.2-rusty, TypeScript 6.0.3 (`out/smoke.txt:6–8`, `out/d5.txt:1–3`) |
| Network | `--network none` |
| Downloads | None |

## Run-time estimate (written before the main run)

About 5 minutes for all of L5 (D1–D5); D5 itself is one container running six short Deno commands. Durations are not findings here.

## How to run

From this folder, in Git Bash: `sh run.sh smoke > out/smoke.txt 2>&1`, then `sh run.sh d5 > out/d5.txt 2>&1`. The smoke stage also greps `deno run --help` and `deno --help` for "loader" and runs `deno run --experimental-loader` with no value. The d5 stage mounts this folder at `/w` in a `t200-l5-d5` container (`--rm`) and runs `d5-steps.sh` in `d5/`.

`d5/hooks.mjs` is `../c6/hooks.mjs`: async `resolve` and `load` hooks that log `[async resolve hook] <specifier>` and serve `virtual:async` as `export default 'served by module.register hooks';`. `d5/main-import.mjs` only does `await import("virtual:async")` and prints the result or the error. `d5/main-register-works.mjs` is `../c6/main-register-works.mjs` (calls `register("./hooks.mjs", import.meta.url)` first). `d5/spawn.mjs` runs `spawnSync(process.execPath, ["--experimental-loader", "./hooks.mjs", "main-import.mjs"])` and prints the child's status, stdout and stderr.

| Case | Command |
|---|---|
| D5a | `deno run --allow-read main-register-works.mjs` (baseline, the original c6 case) |
| D5b | `deno run --allow-read --experimental-loader ./hooks.mjs main-import.mjs`, and the `--experimental-loader=./hooks.mjs` form |
| D5c | `deno run --allow-read --loader ./hooks.mjs main-import.mjs` |
| D5d | `NODE_OPTIONS="--experimental-loader ./hooks.mjs" deno run --allow-read --allow-env main-import.mjs` |
| D5e | `deno run -A spawn.mjs` |

## Results

| Case | Result | Raw output |
|---|---|---|
| Help text | Neither `deno run --help` nor `deno --help` mentions "loader" (grep exit 1) | `out/smoke.txt:11–15` |
| D5a | `import failed: TypeError - Unsupported scheme "virtual" for module "virtual:async".`, exit 0; no hook log line (same as the original) | `out/d5.txt:6–8` |
| D5b | `error: unexpected argument '--experimental-loader' found`, exit 1; the `=` form: `error: unexpected argument '--experimental-loader=./hooks.mjs' found`, exit 1 | `out/d5.txt:11–17` |
| D5c | `error: unexpected argument '--loader' found`, exit 1 | `out/d5.txt:20–22` |
| D5d | The program ran; `import failed: ... Unsupported scheme "virtual"`, exit 0; no hook log line | `out/d5.txt:25–27` |
| D5e | The child ran `main-import.mjs` with status 0 and printed `import failed: ... Unsupported scheme "virtual"`; empty stderr; no hook log line | `out/d5.txt:30–35` |

**Reading.**
- On 2.9.8, `deno run` rejects `--experimental-loader` (both forms) and `--loader` as unknown arguments, with exit 1.
- Given to the program in other ways (`NODE_OPTIONS`, or Node-style arguments to a spawned `deno`), the flag was dropped without a message: the program ran and the async hooks never ran.
- No route tried here made async `register()`-style hooks run on 2.9.8. Whether they ran on any 2.8.x release (where the release notes list the flag) is plan case D7, not run.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper, stages `smoke`, `d5` |
| `d5-steps.sh` | D5 commands, run inside the container |
| `d5/hooks.mjs`, `d5/main-register-works.mjs` | Copies of `../c6/` |
| `d5/main-import.mjs` | Dynamic `import("virtual:async")` with no `register()` call |
| `d5/spawn.mjs` | Spawns `process.execPath` with `--experimental-loader` |
| `out/smoke.txt` | Image ID, digest, platform; `deno --version`; help-text greps; `deno run --experimental-loader` with no value (its error line keeps the ANSI colour codes: `NO_COLOR` was not set in that call) |
| `out/d5.txt` | D5a–D5e output |
