# Windows lab evidence of 2026-12-02 and 2026-12-03: index

On 2026-12-03 V decided that everything the labs, research and important evidence produced is committed to this repository: raw outputs, run logs, runner and analysis scripts, local paths, URLs and window titles included. This index maps every lab folder of the Windows lab machine (`D:\Company\labs-windows\`, 17 GB) to the place its evidence now lives. Each place has a README that says what ran, when, which doc or tracker item it backs, how to re-run it, and what was left out and how to regenerate it.

The machine: Windows 11 Pro 10.0.26300 x64, ASUS ROG Strix G512LI, Intel Core i7-10750H (6 cores, 12 threads, AVX2, no AVX-512), 31.8 GB, AC power, power plan "Performance"; Docker Desktop 29.9.2 (linux/amd64) and WSL 2 (Ubuntu 24.04). Smart App Control was on during the first lab of 2026-12-02 and off from that evening.

Conventions: runner and scripts are plain files; raw outputs are one `out.tar.gz` per area (GNU tar, sorted, owner 0, original modification times, `gzip -9 -n`), or plain files when there are six or fewer small ones; files are copied byte for byte (line endings kept); every file is under 50 MB. A file already in the repository byte for byte (or differing only in CR-LF line endings) is not copied again; the README names where it is. Left out everywhere: credentials, licensed third-party binaries and package caches, build output, database data directories, downloaded runtimes and installers, saved third-party pages and sources (the repository keeps those under ignored `cache/` folders), `.git` folders and GnuPG home folders.

## This folder

| Subfolder | What it is |
|---|---|
| `briefs/` | The three briefs the lab agents worked from: `windows-lab-brief.md` (2026-12-02, first lab), `NATIVE-BRIEF.md` (2026-12-02 evening, native rerun), `ROUND-1203-BRIEF.md` (2026-12-03 round) |
| `wave-b/` | `wave-b.ps1`, its log and the console outputs of the quiet-machine timing wave of 2026-12-02 evening |
| `jvm-go/` | Lab folder `jvm-go`: x86-64 container re-runs of the Java, Go and PostgreSQL labs (T-99, T-98, T-64, T-82), kept whole because it serves four topics |
| `native-java/` | Lab folder `native-java`: the same Java and PostgreSQL labs natively on Windows (T-99, T-98, T-64; nine PostgreSQL servers) |
| `w5-webkit/` | The npm project of the WebKit-on-Windows runs (`main`'s T-168); the outputs are on `main` |

## Inventory: every lab folder and where its evidence is

Paths in the "Committed to" column are under `research/`. "In repo" means files already in the repository before this commit series, byte for byte. Tracker items T-190 to T-193 ran as T-168 to T-171 before the round's renumbering; lab folder names keep the old numbers.

### `round-1203\` (the round of 2026-12-03)

| Lab folder | Size | What it holds | Backs | In repo | Committed to | Left out (why) |
|---|---|---|---|---|---|---|
| `b2-t107` | 845 MB | EF Core lab on SQLite | T-107, `knowledge/ef-core/` | 30 files | `dotnet/efcore-lab/windows-lab-b2-t107/` | NuGet packages, `bin/`/`obj/`, published apps, database files, saved pages |
| `b2-t111` | 266 KB | Python packaging lab | T-111 | all 28 files (`python/packaging-lab/`) | — | — |
| `b2-t115` | 1.2 GB | JDK 21 against 25 upgrade lab | T-115, `knowledge/java/upgrading-21-to-25.md` | 214 files | `java/upgrade-21-to-25/windows-lab-b2-t115/` | JDK 25 unpacked, jlink images, CDS and AOT caches, classes, jars, downloads |
| `b2-t120` | 251 MB | Rust fuzzing and sanitizers | T-120 | 56 files | `rust/fuzz-sanitizer-lab/windows-lab-b2-t120/` | `target/` build output, saved pages |
| `b2-t121` | 1.3 GB | Rust async HTTP service | T-121 | 14 files | `rust/async-http-service-lab/windows-lab-b2-t121/` | `target/` build output |
| `b3-ef-pg` | 779 MB | EF Core on PostgreSQL | T-107 | 40 files | `dotnet/efcore-lab/windows-lab-b3-ef-pg/` | NuGet packages, PostgreSQL data directory, build output, saved pages |
| `b3-t179` | 22 KB | ThreadSanitizer without the ASLR workaround | T-179 | — | `rust/fuzz-sanitizer-lab/windows-lab-b3-t179/` | — |
| `b4-t181` | 110 MB | EF Core npgsql#4162 recheck, Npgsql 11 | T-181 | 24 files | `dotnet/efcore-lab/windows-lab-b4-t181/` | NuGet packages, PostgreSQL data directory, build output |
| `b4-t182` | 673 MB | EF Core on SQL Server: rowversion, migration lock | T-182 | 34 files | `dotnet/efcore-lab/windows-lab-b4-t182/` | `mssql-sa.txt` (credential), NuGet packages, build output, saved pages |
| `b5-t159` | 8 KB | `summarize_t159.py` and its output `sum_t159.txt` | T-159 | all 2 files (`python/best-practices-lab/t159-quiet-2026-12-03/`) | — | — |
| `r1-t106` | 23 MB | ASP.NET Core authentication | T-106 | 7 files | `dotnet/aspnet-auth-lab/windows-lab-r1-t106/` | NuGet packages |
| `r1-t112` | 7.3 MB | Python logging configuration | T-112, `knowledge/python/logging-configuration.md` | 96 files | `python/logging-lab/windows-lab-r1-t112/` | `__pycache__`, saved pages and sources |
| `r1-t116` | 19 MB | Java leaks and hangs | T-116, `troubleshooting-leaks-and-hangs.md` | 4 files | `java/troubleshooting/windows-lab-r1-t116/` | classes, saved pages |
| `r1-t125` | 8.9 MB | node:test lab, Node.js 22, 24, 25 | T-125, `knowledge/js-runtime/node-test-runner.md` | 334 files | `js-runtime/node-test-lab-2026-12-03/windows-lab-r1-t125/` | saved Node.js docs pages and sources |
| `r1-t143` | 8.0 MB | Go cryptography and TLS | T-143, `cryptography-and-tls.md` | 63 files | `go/crypto-tls-lab/windows-lab-r1-t143/` | `cryptolab.exe` |
| `w1-chutzpah` | 208 MB | Chutzpah JsDom under VSTest | T-162, `knowledge/dotnet/tooling/testing.md` | 23 files | `dotnet/chutzpah-jsdom-vstest-lab/windows-lab-w1-chutzpah/` | Chutzpah and TestPlatform copies (the patch is committed), NuGet packages, binaries, symbols |
| `w1-java-pg` | 238 MB | Java Git Bash scripts; PostgreSQL ECONNRESET | T-156, T-157 | 25 files | `java/service-practices/windows-lab-w1-t156/`, `postgresql/concurrency-lab/windows-reset/windows-lab-w1-t157/` | PostgreSQL clusters, `node_modules` |
| `w1-python` | 163 MB | Python affinity and T-159 quiet runs | T-160, T-159 | 21 files | `python/best-practices-lab/t159-quiet-2026-12-03/windows-lab-w1-python/` | CPython 3.15.2 source tree, its tarball, an object file |
| `w1-small` | 102 KB | Go `fix`/ldflags; PostgreSQL queued lock | T-166, T-68 | 17 files (`go/fix-and-ldflags-windows/`, `postgresql/concurrency-lab/`) | — | `pg/sources/lmgr-README-REL_19_0.txt` (saved PostgreSQL source README, 41 KB; the doc's References give its URL) |
| `w2-t173` | 5 KB | Rust sqlx pool matrix | T-173 | all 2 files (`rust/async-http-service-lab/out/`) | — | — |
| `w2-t174` | 28 KB | EF Core tracking timing | T-174 | 6 files | `dotnet/efcore-lab/windows-lab-w2-t174/` | — |
| `w2-t177` | 14 MB | JDK 21 against 25 startup timing | T-177 | 7 files | `java/upgrade-21-to-25/windows-lab-w2-t177/` | classes, jar, AOT cache |
| `w2-t31` | 85 KB | `Bun.serve` with oha | T-31, `bun-serve.md` | 18 files | `bun/windows-serve-oha-2026-12-03/windows-lab-w2-t31/` | — |
| `w3-bun` | 174 KB | Bun version history; canary DOM | T-30, T-32 | — | `bun/windows-lab-w3-bun/` | saved Bun docs pages |
| `w3-js-portable` | 2.0 MB | Portable V8 lab scripts | T-151 | — (221 files are byte-identical to files of the `js` folder, committed once in `js-runtime/v8-windows-lab-2026-12/`) | `js-runtime/v8-windows-lab-2026-12/t151-portable/` | — |
| `w3-t170` | 40 MB | Node.js 26.14.0 download | T-192 | — | `js-runtime/node-test-lab-2026-12-03/windows-lab-w3-t170/` | `node-v26.14.0-win-x64.zip` |
| `w3-t171` | 1.6 MB | HttpClient slow DNS on Windows | T-193 | 20 files | `dotnet/httpclient-dns-lab/windows-lab-w3-t171/` | build output |
| `w3-t21` | 14 MB | HttpClient slow DNS, rate limiter | T-21 | 9 files | `dotnet/httpclient-dns-lab/windows-lab-w3-t21/` | NuGet packages, build output, saved pages |
| `w3-t73` | 96 MB | `@nestjs/locks`, idempotency, outbox | T-73 | 37 files | `nestjs/reliability-lab-2026-12-03/windows-lab-w3-t73/` | `node_modules`, `dist/`, saved docs pages |
| `w4-t24` | 37 MB | .NET PGO and MemoryDiagnoser | T-24 | — | `dotnet/pgo-memorydiagnoser-lab/` | build output |
| `w5-webkit` | 183 MB | playwright-core and WebKit build 2311 | `main`'s T-168 | — | `windows-lab-2026-12/w5-webkit/` | `ms-playwright/` (browsers), `node_modules` |
| `w6-t168`, `w6-t189` | 24 MB, 72 KB | Created 2026-12-03 13:01 to 13:26 UTC, after this inventory, by work still running on other branches (`kb/windows-t168-rest`, `kb/windows-t189`) | `main`'s T-168, T-189 | — | not committed (in progress; their own branches commit them) | — |

### Other folders

| Lab folder | Size | What it holds | Backs | In repo | Committed to | Left out (why) |
|---|---|---|---|---|---|---|
| `js` | 475 MB | V8 and Node.js matrix, Electron, T-152 profiles | T-53, T-55, T-152 | — | `js-runtime/v8-windows-lab-2026-12/` | Electron and TypeScript `node_modules` |
| `chrome` | 2.1 MB | Chrome background-tab runs | T-53 (Chrome part), T-153 | — | not here: branch `kb/windows-t189` (commit 866912c) put them in `js-runtime/v8-chrome-background-tabs-windows/` | — |
| `dotnet-timing` | 506 MB | .NET timing probes and BenchmarkDotNet | T-90, T-91 | — | `dotnet/windows-lab-2026-12-02/dotnet-timing/` | NuGet packages, build output |
| `dotnet-native` | 2.3 GB | .NET native rerun (Smart App Control on and off) | `[^winnative]`, `[^winlab]` | 6 files | `dotnet/windows-lab-2026-12-02/dotnet-native/` | NuGet packages, downloads, build output, binaries, symbols |
| `bun` | 114 KB | Bun native rerun | T-27, T-34 | — | `bun/windows-lab-2026-12-02/` | — |
| `python` | 1.3 MB | Python best-practices native and quiet runs | T-88, T-159, T-160 | — | `python/best-practices-lab/windows-lab-2026-12-02/` | `__pycache__` |
| `rust` | 392 MB | Rust best-practices native runs and wave B | T-76, T-77, T-78, T-79, T-102 | — | `rust/windows-lab-2026-12-02/` | `target/`, an ELF binary, the WSL root file system export (81 MB) |
| `go-tools` | 26 MB | `bin/apidiff.exe`, `bin/staticcheck.exe` (Go 1.27.4 builds) | T-82 native run (`go/api-compat-lab/out/run-windows-native.txt`) | — | nothing (binaries only) | both binaries: `go install golang.org/x/exp/cmd/apidiff@v0.0.0-20261201173642-769317750722` and `go install honnef.co/go/tools/cmd/staticcheck@v0.8.2` with Go 1.27.4 |
| `jvm-go` | 39 MB | Java, Go, PostgreSQL in x86-64 containers | T-99, T-98, T-64, T-82 | 65 files | `windows-lab-2026-12/jvm-go/` | `node_modules`, a download, build output |
| `native-java` | 6.3 GB | Java and PostgreSQL natively | T-99, T-98, T-64 | 63 files | `windows-lab-2026-12/native-java/` | PostgreSQL clusters, PostgreSQL and JDK unpacked and their zips, classes, `node_modules`, GnuPG home |
| `nest-timing` | 186 MB | NestJS timing copy | NestJS review lab timing | 173 files | `nestjs/review-lab-2026-12-02/windows-lab-nest-timing/` | `node_modules`, `dist/` |
| `review` | 652 MB | Go and NestJS review labs | the 2026-12-02 review | 348 files | `_audit/windows-review-2026-12-02/windows-lab-review/` | `node_modules`, `.git` folders, binaries, saved pages and sources, build output |
| Top-level files | 61 KB | `NATIVE-BRIEF.md`, `ROUND-1203-BRIEF.md`, `wave-b.ps1`, `wave-b.log`, `wave-b-*.txt` | all of the above | 3 `wave-b-*.txt` files | `windows-lab-2026-12/briefs/`, `windows-lab-2026-12/wave-b/` | — |

Not on the lab machine, so not committed: the outputs of the first .NET lab of 2026-12-02 (`[^winlab]` of the .NET docs; they were in `%TEMP%`), the `etw/out` folder of the elevated `dotnet-native` run, the files of the first Python and Bun labs of 2026-12-02 with Smart App Control on (`[^lab-windows]` of the Python deep dive, `[^winlab]` of the Bun docs), and the `nm` symbol dumps of T-152 (they stayed in WSL). The 2026-12-02 brief `briefs/windows-lab-brief.md` was not under `D:\Company\labs-windows\` either; it came from the coordinating session's scratchpad.
