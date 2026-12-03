# Linux perf on the pointer-compression gap (T-188; 2026-12-03)

From `D:\Company\labs-windows\round-1203\w9-t188\`, copied byte for byte on 2026-12-03 (see `../README.md`). T-188 follows T-152 (`../t152/`), which measured the cage-base share with V8 `--prof` ticks because Linux `perf` was not installed; this lab installs `perf` and measures three of T-152's C++-runtime cases again with it.

Runs: 2026-12-03, 16:09 to 16:34 UTC (23:09 to 23:34 UTC+7; `run-log.csv` gives both), natively on Linux x64 in WSL 2 (Ubuntu 24.04, kernel 6.18.58.1-microsoft-standard-WSL2) on the Windows laptop (Intel Core i7-10750H, `pmu_name` skylake), driven from Windows by `t188-run.ps1`. The probes `probe.sh` and `probe2.sh` ran before, from 16:02 UTC (23:02 UTC+7); `probe3-fe-check.log` at 16:29 UTC, just before the front-end jobs; `probe4-evlist.log` at 16:43 UTC reads the finished files only. Smoke jobs 16:09:48 to 16:09:57 UTC; the 108 main jobs 16:10:15 to 16:16:36 UTC; the 72 front-end counter jobs 16:29:39 to 16:33:34 UTC.

Builds: E9c, the official `node-v24.22.3-linux-x64` (pointer compression off, GCC 12.2.1), and E9n, the unofficial `node-v24.22.3-linux-x64-pointer-compression` (pointer compression on, GCC 15.1.0), both V8 13.6.233.17-node.63, the same files as T-152 (the compilers are from `../t152/`'s `build-facts.txt`). Tools: `perf` 6.8.12 (Ubuntu's `linux-tools-6.8.0-151-generic`, installed at V's request in chat: `perf-install.log`), Node.js 24.23.0 in WSL for the analysis scripts, Node.js 24.22.1 on Windows for `summary.mjs`. Kernel settings as found and left unchanged: `perf_event_paranoid` 2, `kptr_restrict` 0; the processor's `max_precise` is 0 and its LBR (last branch record) holds 32 entries (`probe.log`).

Quiet gate: before every job the runner reads Windows' total CPU load twice, one second apart (`Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 2`), and starts the job when the mean is below 20 %. All 180 jobs passed on the first try, with means of 4.6 to 19.3 % (median 8.2 %) and single samples of 3.6 to 23.9 % (`summary.txt` section 1).

Backs: `[^lab-t188]` in `knowledge/performance/code-review/problem-classes-javascript-engine.md` and the `knowledge/javascript/best-practices/` note `objects-and-shapes.md`.

## What ran

| Step | Command (from this folder on Windows, or in `~/t188` in WSL) | Output |
|---|---|---|
| Probe | `wsl -d Ubuntu-24.04 --exec bash <lab>/scripts/probe.sh`, then `probe2.sh`: each event and sampling mode once on E9n (`proto-one.mjs literal 1`) | `probe/probe.log`, `probe/probe2.log`, `probe/data/*.data` |
| Smoke | `.\t188-run.ps1 -Jobs jobs-smoke.txt -Sync -OutDir smoke` | `smoke/`, `run-log.csv` |
| Main | `.\t188-run.ps1 -Jobs jobs-main.txt -Sync`: 3 rounds; per round and case, E9c then E9n: `rec.sh cyc` (`perf record -e cycles:u -c 500009 -g --user-callchains`), `rec.sh lbr` (`perf record -e cycles:u -c 2000003 -j any,u`), `cnt.sh a` and `cnt.sh b` (`perf stat -x,`) on the short and the long run | `runs/`, `run-log.csv`, `main-console.log`, `data/*.data` in WSL |
| Front end | `.\t188-run.ps1 -Jobs jobs-fe.txt -Sync`: counter sets c and d, the same structure, added after sets a and b put the extra cycles in "retiring" and "frontend" (`probe/probe3-fe-check.log` checked first that each set fits the counters without multiplexing) | `runs/`, `run-log.csv`, `fe-console.log` |
| Export | `wsl -d Ubuntu-24.04 --cd ~/t188 --exec bash export.sh` | `perf/`, `nm-c.txt`, `nm-n.txt`, `export.log` |
| Analysis | `wsl -d Ubuntu-24.04 --cd ~/t188 --exec bash analyze.sh` (`annotate-perf.mjs`, `compare-perf.mjs`) | `ann/`, `analyze.log` |
| Summary | `node scripts/summary.mjs . <T-152 folder> > summary.txt` | `summary.txt` |

The cases are T-152's single-case scripts: `proto-one.mjs literal` (the `__proto__` literal), `proto-one.mjs spo` (`Object.setPrototypeOf`), each 1,000,000 objects per round, and `protect-one.mjs elements slice 10000 smi 300 <n>` (`a.slice()` on a 10,000-element array with `Object.prototype[0]` set). The counters use T-152's method: the long run minus the short run (8 and 1 rounds, or 101 and 1), divided by 7,000,000 objects or elements, median of 3 rounds.

## Stub fix of 2026-12-04

T-152's classifier, which `annotate-perf.mjs` reuses, marks a stub's jump back as `cage-stub` only when the stub follows an unconditional jump and holds only TLS reads, adds and spills. A check of the first results from the raw files (by the main session, 2026-12-04) found stub jumps classed `rest`: 25 of the 88 `jmp`s after a cage-base instruction in E9n's literal listing (25 of 88 for `setPrototypeOf`, 22 of 61 for the slice; `audit-v1.txt`). Three shapes were missed: a stub after a call that does not return, the fall-through stub of a `jne` check, and a stub that starts with the offset setup. `annotate-perf.mjs` now has one added rule, marked "T-188 fix": a block reached from an init check's conditional jump (taken side or fall-through), made only of cage-base instructions and ending in a `jmp`, is a stub. After it, 3, 3 and 1 such `jmp`s stay unmarked (`audit-v2.txt`): the ends of the never-taken call path (0 samples), and in `TransitionsAccessor::GetPrototypeTransitions` a main-path jump to the function's return after a TLS read, a `mov` and an `add`, which is not a stub. `analyze.sh` and `summary.mjs` ran again on the same exports: `ann/` in `out.tar.gz` and `summary.txt` are the new outputs, `summary-v1.txt` the old one. T-152's annotator has the same rule, so `t152-recheck/` re-derives T-152's shares with the fix.

## Files (plain, in this folder)

| Path | What it is |
|---|---|
| `summary-v1.txt` | `summary.txt` as first committed (commit `0e1d810`), before the stub fix; kept so every changed number can be traced |
| `audit-v1.txt`, `audit-v2.txt` | `scripts/audit-stubs.mjs` on E9n's six full listings (`ann/*-n.dump.txt`), before the fix (the first `ann/`) and after it: every `jmp` after a cage-base instruction that is not classed `cage-stub`, with its sample count |
| `t152-recheck/` | T-152's annotator re-run on T-152's raw `--prof` logs by `recheck.sh` (`recheck.log`). Unchanged (`annotate.mjs`, a copy of `../t152/perf/annotate.mjs`) it reproduced T-152's `perf/ann/` byte for byte, so those outputs are not kept again; with the stub fix (`annotate-fixed.mjs`) its outputs are in `fixed.tar.gz` (27 files; unpack in `t152-recheck/`). `summary.txt` section 4 sets them beside T-152's published shares |
| `t188-run.ps1` | The runner, a copy of `../t152/t152-run.ps1` with the two-sample gate; its header lists the changes |
| `jobs-smoke.txt`, `jobs-main.txt`, `jobs-fe.txt` | The jobs files: 4, 108 and 72 jobs, `label|build|arguments` |
| `run-log.csv` | One line per job: local and UTC start, label, build, gate mean and both samples, quiet, tries, waited, exit code, wall time, command |
| `main-console.log`, `fe-console.log` | The runner's console lines (CRLF, written on Windows) |
| `perf-install.log` | The `apt` install of `linux-tools-generic` in WSL, with the kernel and tool versions |
| `probe/probe.log`, `probe/probe2.log` | Every probe command with perf's messages and exit codes: what works user-only and what is refused |
| `probe/probe3-fe-check.log` | Counter sets c and d once per build, to check that every counter counted the whole run (`100.00`) |
| `probe/probe4-evlist.log` | `perf evlist -v` on four probe files and two main files: the events got no `precise_ip` (0, not precise) |
| `export.log`, `analyze.log` | The console of `export.sh` (with the `md5sum` showing `nm-*.txt` match `~/t152`'s) and of `analyze.sh` |
| `summary.txt` | Every number the docs quote, re-derived from the raw files by `scripts/summary.mjs`; sections 1 runs, 2 sample counts, 3 counters, 4 cycle-sample cage shares (and T-152's re-derived), 5 LBR |
| `scripts/probe.sh`, `scripts/probe2.sh` | The probes |
| `scripts/rec.sh`, `scripts/cnt.sh` | One `perf record` job (kinds `cyc`, `lbr`) and one `perf stat` job (sets a to d); headers list the events |
| `scripts/export.sh`, `scripts/analyze.sh` | Text exports of every `perf.data` file; the analysis runs |
| `scripts/annotate-perf.mjs` | T-152's `annotate.mjs` (classification unchanged) with a `perf script` reader and the LBR block attribution; its header explains both modes |
| `scripts/compare-perf.mjs` | T-152's `compare.mjs` for one pair of results |
| `scripts/summary.mjs` | Re-derives every quoted number; with T-152's folder as second argument it also re-derives T-152's shares and counters |
| `scripts/audit-stubs.mjs` | Lists the `jmp`s after cage-base instructions that are not classed `cage-stub` in annotate's full listings (`audit-v1.txt`, `audit-v2.txt`) |
| `scripts/proto-one.mjs`, `scripts/protect-one.mjs` | The case scripts, copied unchanged from `../t152/scripts/` |

## Archives (unpack in this folder: `tar -xzf <archive>`; paths are relative to this folder)

| Archive | Files | What it holds |
|---|---|---|
| `out.tar.gz` (6.8 MB; 83.5 MB unpacked) | 532 | `runs/` (180 job outputs), `smoke/` (4), `ann/` (168: `annotate-perf.mjs` text, JSON, excerpts and full classified listings `*.dump.txt` per case and build, pooled and per round; `compare-perf.mjs` outputs), `perf/` without the two large kinds (178: `header-*.txt`, and per job `*.ip.txt` sample addresses, `*.self.txt`, `*.children.txt`, `*.callers.txt` reports, `*.stats.txt`, `*.script.err`, `rec-<case>-<build>-r1.annotate.txt`), `nm-c.txt`, `nm-n.txt` (symbol dumps of the two node binaries) |
| `perf-chains.tar.gz` (2.8 MB; 138.0 MB unpacked) | 19 | `perf/*.chains.txt`: `perf script -F ip` of the `cyc` runs, every sample with its call chain |
| `perf-brstack.tar.gz` (2.4 MB; 54.2 MB unpacked) | 19 | `perf/*.brstack.txt`: `perf script -F brstack` of the `lbr` runs, the input of `annotate-perf.mjs lbr` |
| `perf-data.tar.gz` (8.6 MB; 154.1 MB unpacked) | 58 | `data/*.data` (38: the 36 main `perf record` files and 2 smoke files, all under 6 MB) and `probe/data/*.data` (20 probe files, all under 11 MB) |

How to re-run: install the two Linux x64 builds in WSL with `../tools/wsl-get-node.sh` and `perf` with `sudo apt install linux-tools-generic`; from this folder run the jobs files with `.\t188-run.ps1 -Jobs <file> -Sync`, then `export.sh` and `analyze.sh` in `~/t188`, and copy `ann/` back. For `summary.mjs`, unpack `../t152/out.tar.gz` into a folder (the lab used `t152-out\`) and pass that folder.

## Left out

| What | Why | How to regenerate |
|---|---|---|
| The two node builds (`~/node-lab/`, `~/node-pc/` in WSL) | Downloaded runtimes | `../tools/wsl-get-node.sh` |
| `t152-out\` in the lab folder: `../t152/out.tar.gz` unpacked, read by `summary.mjs` | Already committed, as `../t152/out.tar.gz` | `tar -xzf ../t152/out.tar.gz -C <folder>` |
