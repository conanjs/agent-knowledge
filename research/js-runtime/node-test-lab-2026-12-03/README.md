# node:test lab (2026-12-03)

Fixtures, driver and raw outputs behind `knowledge/js-runtime/node-test-runner.md` (`[^lab]` and `[^alpine]`). Correctness only: no case is timed, and durations in the outputs are replaced by `<ms>`.

## Versions and environments

| Label | Where | Node.js | Shells used by the `discovery` case |
|---|---|---|---|
| `win-22.23.4`, `win-24.22.1`, `win-25.7.0` | Windows 11 Pro 10.0.26300 x64 native (Smart App Control off), Intel Core i7-10750H | Official Windows x64 builds in `%LOCALAPPDATA%\Programs\node-lab\<version>\node.exe`, with their bundled npm 10.9.9, 11.19.1 and 11.10.1 | `cmd.exe`, PowerShell 7.6.9, Git for Windows 2.56.0 Bash (GNU bash 5.3.15) |
| `alpine-24.22.1` | `node:24.22.1-alpine` (sha256:06d7adf3e0ef61a13f1d28682726366f97a15aa1888c934d3ecec86c33918b53), linux/amd64, Docker Desktop 29.9.2 on the same machine, `--network none` | 24.22.1 and npm 11.19.1 from the image | `/bin/sh` (BusyBox) |

## How to run

From this folder, with any Node.js 18 or later running the driver; the first argument is the Node.js binary under test, the second the output label:

```powershell
node run-lab.mjs "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe" win-24.22.1
node run-lab.mjs "$env:LOCALAPPDATA\Programs\node-lab\24.22.1\node.exe" win-24.22.1 --only snapshots,coverage
docker run --rm --name r1203-r1-t125-alpine --network none -v "${PWD}:/lab" -w /lab node:24.22.1-alpine node run-lab.mjs /usr/local/bin/node alpine-24.22.1 --work /tmp/work
```

- Each case copies its fixture folder into `work/<label>/<case>/` (or `--work <dir>`), adds `reporters/lines.mjs` as `lines-reporter.mjs`, runs the commands and writes `out/<label>/<case>.txt`. `work/` is ignored by git.
- Every command is spawned without a shell (arguments passed as an array) except in the shell rows of `discovery`. Each output block shows `$ node <args>` (arguments containing spaces or glob characters shown in `'...'`), the exit code, stdout and stderr.
- Outputs are made comparable and private: the work folder, the lab folder, the Node.js binary and the home folder are replaced by `<WORK>`, `<LAB>`, `<node>` and `%USERPROFILE%` in native, forward-slash, `file://`, doubled-backslash and Git Bash `/c/...` spellings (and with a lower-case drive letter on Windows); durations become `<ms>`, `(node:1234)` becomes `(node:<pid>)`, the cases that log process IDs rename them `P1`, `P2`; junit `time`, `timestamp` and `hostname` become `<s>`, `<t>` and `<host>`.
- The Git Bash path is the constant `GIT_BASH` near the top of `run-lab.mjs` (`D:\win11-software\Git\bin\bash.exe` on the lab machine); change it for another machine.
- The `watch` case starts `node --test --watch`, edits files after each drained run and stops the process; on Windows the exit shows `signal SIGTERM`.

## Cases

| Case | What it checks | Doc section |
|---|---|---|
| `basics` | Hook order in nested suites, a failing test with hooks, `t.before`/`t.after` on subtests, not-awaited subtests, callback plus promise | Runner behaviour; Feature status |
| `only` | `skip`/`todo` at run time, `only` with and without `--test-only`, with isolation `none` and run directly, `expectFailure` option and method | Runner behaviour; Feature status |
| `concurrency` | Subtest `concurrency` values in `test()` and `describe()`, a test waiting on its own timeout only, file concurrency with `--test-concurrency=1`, `2`, default and isolation `none` | Runner behaviour |
| `isolation` | Process IDs, `NODE_TEST_CONTEXT`, a shared global and `context.workerId` per isolation mode and flag name | Runner behaviour; Feature status |
| `mocking` | `mock.fn`, `mock.method`, `mock.getter`, `mock.property`, `mock.timers` (which `setTimeout` imports get mocked) | Mocking |
| `mockmodule` | `mock.module` without and with the flag: ESM, CommonJS, builtin, JSON, `exports` option, relative, `file://` and absolute specifiers | Mocking; Feature status |
| `snapshots` | Missing file, `--test-update-snapshots`, changed value, CRLF `.snapshot` and `fileSnapshot` files, run from the parent folder | Snapshots |
| `coverage` | Coverage report, thresholds, lcov paths, include and exclude globs with `/` and `\` | Coverage |
| `reporters` | Default reporter on a pipe, built-in reporters, two reporters, custom reporter by relative path, absolute path and `file://` URL | Reporters |
| `discovery` | Default patterns, `node_modules`, type stripping off, globs, missing file, folder argument, backslash and absolute paths, and the same glob through `cmd.exe`, PowerShell, Git Bash and `/bin/sh` | Test file discovery, globs and shells |
| `npmscript` | The same glob unquoted, in `\"...\"` and in `'...'` as `package.json` scripts, run with the npm bundled with the binary under test (`npm run`, with the binary's folder first on `PATH`) | Test file discovery, globs and shells; Lookup notes |
| `watch` | Which files rerun after an edit, watch events, `--watch` with `--test-randomize` | Watch mode and `run()` |
| `runapi` | `run()` summaries, isolation `none`, name patterns, coverage thresholds and reported files, `globPatterns` with `files`, and the CLI on the same file | Watch mode and `run()`; Coverage |
| `flags` | Every `--test-*` flag on each version (exit 9 = bad option), randomize seeds, tag filters, `--test-forbid-only`, global setup process IDs, rerun of failed tests | Feature status; Command-line flags |

## Stability matrices

`out/doc-matrix-test.txt` and `out/doc-matrix-cli.txt` list, per heading of the `test.md` and `cli.md` docs pages (the `cli.md` rows limited to headings with `test` or `watch`), the `Stability` marker of each version: `·` means the heading exists with no marker, `—` that the heading is absent. To rebuild them, save the Markdown sources into `cache/` (ignored by git) and run the tool:

```bash
mkdir -p cache
for v in v22.23.4 v24.22.1 v25.7.0; do
  for k in test cli; do curl -fsSL "https://nodejs.org/docs/$v/api/$k.md" -o "cache/$k-$v.md"; done
done
node tools/doc-matrix.mjs test v22.23.4 v24.22.1 v25.7.0 > out/doc-matrix-test.txt
node tools/doc-matrix.mjs cli v22.23.4 v24.22.1 v25.7.0 > out/doc-matrix-cli.txt
```

## Layout

- `run-lab.mjs`: the driver.
- `reporters/lines.mjs`: a custom reporter that prints one stable line per event (`pass`/`FAIL`, `skip=`, `todo=`, `failureType=`, diagnostics, stdout and stderr of the test, watch events, coverage totals).
- `fixtures/<case>/`: the test files of each case; the `discovery` case also creates `node_modules/pkg/k.test.mjs` at run time, because `node_modules/` is ignored by git.
- `tools/doc-matrix.mjs`: the Stability matrix builder.
- `out/<label>/<case>.txt`: the outputs the doc cites.
