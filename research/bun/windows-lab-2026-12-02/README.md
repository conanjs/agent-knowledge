# Lab folder `bun`: the native Windows rerun with Smart App Control off (T-27, T-34, 2026-12-02)

Copied on 2026-12-03 from `D:\Company\labs-windows\bun\`, byte for byte, after V decided on 2026-12-03 that lab evidence is committed in full, local paths included. Until now these files were only on the lab machine.

Runs: 2026-12-02, 16:27 to 17:01 UTC (23:27 to 00:01 UTC+7, file times), natively on the Windows 11 x64 laptop (build 26300, Intel Core i7-10750H) after Smart App Control was turned off, Bun 1.4.5 (`1.4.5+a7733435c`) from Scoop. It is the rerun of the two Windows checks tracker item T-27 left blocked (an elevated `Bun.cron` task, and running the `bun build --compile` `.exe` files), plus the Windows crash-report checks of T-34.

Backs the `[^winnative]` footnote ("Windows 11 x64 native (Smart App Control off), 2026-12-02, evening") of, under `knowledge/bun/`:

- `bundler/single-file-executables.md`: the compiled `.exe` files (`src/`)
- `system-apis/builtin-utilities-reference.md`: `Bun.cron` from an elevated shell (`cron/`)
- `fundamentals/configuration-and-environment.md`: when a crash report is uploaded (`crash/`)

| Path | What it is |
|---|---|
| `src/hello.ts`, `src/info.ts` | The programs compiled with `bun build --compile`, natively and cross-compiled, then run from PowerShell |
| `cron/job.ts`, `cron/job2.ts` | The job scripts: each run appends one JSON line (process start, handler time, `controller` fields, integrity level, `Administrators` attributes) |
| `cron/elevated.ts`, `cron/elevated2.ts` | The driver scripts started with `Start-Process -Verb RunAs`: they register the tasks, read them back with `schtasks`, poll the task state and remove every task they made |
| `cron/nonelev.ts` | The same registration from a non-elevated shell |
| `cron/kbnative.xml` | The task definition `schtasks /query /xml` returned for the registered `Bun.cron` task (S4U logon) |
| `crash/crash.ts`, `crash/envprobe.ts` | The crashing program and an environment probe |
| `crash/server.ts` | The stand-in report server, a `Bun.serve` script on 127.0.0.1 that logs each upload to `hits.log` |
| `crash/run-case.ps1`, `crash/JobRun.cs` | The runner: each case starts suspended through `CreateProcessW` with its own environment block, inside a job object with `ActiveProcessLimit` 1, then resumes |
| `crash/wd-tel/bunfig.toml` | The `telemetry = false` case |
| `out.tar.gz` (8 files, 50 KB unpacked) | The outputs: `cron/elevated.log`, `cron/elevated2.log`, `cron/runs.jsonl`, `cron/runs2.jsonl` (one line per scheduled run), `crash/hits.log` (the uploads the stand-in server received), `src/data.json` (the file `info.ts` embeds into the `.exe`) and `src/lab.ico` (the icon file of the compile checks), and `temp-before.txt` (a listing of `%TEMP%` before the runs) |

How to re-run: on Windows 11 with Smart App Control off and Bun 1.4.5, `bun build --compile` each program in `src/` and run it; run `cron/elevated.ts` with `Start-Process -Verb RunAs` and approve the User Account Control prompt; start `crash/server.ts`, then run `crash/run-case.ps1` once per case.

Not here: the files of the earlier Windows lab of the same day with Smart App Control on (the `[^winlab]` footnote of these docs); they are not in this folder or elsewhere on the lab machine.

Left out: nothing. The compiled `.exe` files were already deleted before the copy (`bun build --compile` rebuilds them).
