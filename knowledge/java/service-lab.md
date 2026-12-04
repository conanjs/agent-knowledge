---
schema: knowledge-doc/v1
type: how-to
topic: java
status: verified
applies-to: ["Temurin 21.0.13+9 (linux/arm64) and 21.0.13.1+2 (linux/amd64), one pinned image", "pgJDBC 42.7.8", "PostgreSQL 18.7", "JMH 1.37", "Docker Linux containers, Bash on the host or in a container", "Windows 11 x64 native (Smart App Control off, 2026-12-02): Temurin 21.0.13.1+2 Windows x64 zip, PostgreSQL 18.7 EDB Windows x64 zip, Git for Windows 2.56.0", "Git Bash on Windows 11 x64 (2026-12-03): Git for Windows 2.56.0, bash 5.3.15, curl 8.23.0 (mingw-w64), Docker Desktop 29.9.2"]
last-updated: 2026-12-03
last-verified: 2026-12-03
tags: [lab, reproducibility, java, jdbc, jfr, jmh]
---

# Run the Java and JDBC labs without touching an application database

## Summary
**TL;DR:** One command compiles real Java 21 code, forces thread interleavings, reads back a JFR recording and runs JDBC against two independent connections to a throwaway PostgreSQL. A second command runs the JMH timing. Nothing reads a database address from the environment. ✅[^run][^core][^jdbc][^benchr]

**Use this when:** you want to re-check a claim in the Java docs, or try a counter-example before applying a performance or concurrency change.

## Goal & prerequisites
Work from the repository root that contains `research/java/service-practices/`. You need Bash, a **local** Docker engine, and `curl` on the host for the JDBC and JMH steps. On Windows, Git Bash works: when `cygpath` is on the `PATH`, both scripts hand `docker` and `curl` Windows paths and turn Git Bash's path conversion off (Troubleshooting). ✅[^run][^benchr][^gitbash] No JDK or PostgreSQL install on the host. The first run may need network access to pull images; the JDBC step downloads the pgJDBC 42.7.8 JAR to a temporary folder and checks its SHA-256 before use. Versions are pinned for reproducibility, not as an upgrade recommendation. ✅[^run][^docker][^release]

## Steps
1. Run the plain-Java labs (no database):
   ```sh
   bash research/java/service-practices/run.sh core
   ```
   The runner compiles with `javac --release 21`, runs `LanguageLab`, `PagingLab`, `AsyncLab` and `PracticesLab`, then reads the recording with `jfr summary`. No preview flags. ✅[^javac][^jfr][^run]
2. Run the JDBC lab:
   ```sh
   bash research/java/service-practices/run.sh jdbc
   ```
   PostgreSQL listens only on `127.0.0.1` inside an isolated network namespace; the JDK container joins that namespace. The runner creates a non-superuser role for the test and publishes no host port. ✅[^run][^docker]
3. To get one pass/fail for both, use `all` instead of `core` or `jdbc`. Read the exit code and the version lines before comparing numbers; any failed assertion fails the command. ✅[^run][^core][^jdbc]
4. To **time** lookups after correctness passes:
   ```sh
   bash research/java/service-practices/bench.sh
   ```
   It downloads four JARs with pinned checksums, then runs JMH in a container with no network. The results table and its limits are in [measuring Java work](measuring-java-work.md). `all` does not run this benchmark. ✅[^benchr][^run]

## Verify
Run on **2026-12-01**, Linux arm64: Temurin **21.0.13+9**, pgJDBC **42.7.8**, PostgreSQL **18.7**. `core` printed **36** lines starting with `PASS`, two `OBSERVED` lines, and one `jfr summary` line showing `lab.LookupWork` with **1** event; `jdbc` printed **9** `PASS` lines. A line count does not replace reading what each line checks. ✅[^core][^jdbc][^run]

Run again on **2026-12-02**, Linux x86-64 (Windows 11 x64 host, Docker Desktop linux/amd64 engine): the same image digests gave Temurin **21.0.13.1+2**, not 21.0.13+9, because the pinned digest is a multi-platform index whose amd64 and arm64 entries hold different builds (their `org.opencontainers.image.version` labels are `21.0.13.1_2-jdk-resolute` and `21.0.13_9-jdk-resolute`). `core` printed **36** `PASS` lines, two `OBSERVED` lines (the first exactly as in the table below) and one `lab.LookupWork` event; `jdbc` printed **9** `PASS` lines in each of two runs, with PostgreSQL **18.7**. Every line in the table below matched. ✅[^x64run]

Run again on **2026-12-02**, **Windows 11 x64 native** (Smart App Control off), with no container: the Java classes compiled and ran on the Temurin **21.0.13.1+2** Windows x64 zip, and `JdbcBoundaryLab` connected to PostgreSQL **18.7** from EDB's Windows x64 zip on `127.0.0.1:5432` (commands under Troubleshooting). `core` printed the same **42** lines as the x86-64 container run, character for character: **36** `PASS`, the two `OBSERVED` lines and one `lab.LookupWork` event. `jdbc` printed **9** `PASS` lines in each of two runs; its version line read `PostgreSQL 18.7`, without the container's `(Debian 18.7-1.pgdg13+5)` suffix. ✅[^winrun]

Run again on **2026-12-03** under **Git Bash** on the same Windows 11 x64 machine (Git for Windows 2.56.0), with the scripts' Git Bash handling, as a functional check: `bash research/java/service-practices/run.sh all` exited 0; its `core` part printed the same **42** lines as the x86-64 container run of 2026-12-02, and `jdbc` printed `/deps/driver.jar: OK`, `pgJDBC 42.7.8; PostgreSQL 18.7 (Debian 18.7-1.pgdg13+5)` and **9** `PASS` lines. `bash research/java/service-practices/bench.sh -f 1 -wi 0 -i 1 -r 100ms` printed `OK` for the four JAR checksums and 12 result rows (3 benchmarks × 2 sizes × 2 miss rates), then exited 0; its scores were not read. Both runs left no temporary folder in `%TEMP%`. ✅[^gitbash]

| Line to look for | What it actually checks |
|---|---|
| `OBSERVED get() calls: stream skip/limit=990010, subList copy=10` | Work done for one offset page in memory; the first number is JDK behaviour, not an API promise |
| `keyset page [12,11] keeps the timestamp tie` and `token still works after its anchor row is deleted` | In-memory keyset paging over a total order |
| `cancel(true): CompletableFuture task not interrupted, executor Future task interrupted` | The two cancellation behaviours |
| `removing b during for-each: no CME and c is silently skipped` | Fail-fast iteration is best effort |
| `forced interleaving: volatile=1 atomic=2` | Both threads read before either wrote; not a race probability |
| `fetchSize=7 autoCommit=false named portals=1` / `autoCommit=true named portals=0` | Same fetch size and sum (325); only the server-side cursor differs |
| `two empty pre-checks, one database claim` and `23505 then rollback undoes first insert as well` | The constraint decides the race; rollback leaves no partial insert |

## Troubleshooting
| Symptom | Likely cause | What to do |
|---|---|---|
| `core` or `all` printed no Java version (`jdbc` never prints one) | Docker not running, wrong (remote) context, or the pinned image cannot be pulled | Check `docker version` on a local context; never point the lab at a live database |
| Driver or JMH JAR checksum mismatch | Corrupt download or a different artifact | Stop, compare with the publisher's release, download again; do not remove the check |
| `BrokenBarrierException`, timeout, wrong portal count | A task never reached the barrier, the server did not answer, or a version or mode differs | Read the first error, the versions, and the auto-commit / result-set type / fetch-size settings; do not raise timeouts without limit or delete assertions |
| No usable Bash on a Windows host (while Smart App Control was on, earlier on 2026-12-02): Smart App Control blocked Git Bash (Code Integrity event 3077: `bash.exe` could not load `msys-2.0.dll`), and the WSL distro had no `docker` because Docker Desktop's WSL integration was off | The scripts need Bash, `curl` and a Docker CLI on one host | Run the script in a container that has all three (`docker:29-cli` plus `apk add bash curl coreutils`) with `-v /var/run/docker.sock:/var/run/docker.sock`. Mount the repository, and a writable folder that `TMPDIR` names, at the paths Docker Desktop's VM uses for them (`D:\x` → `/run/desktop/mnt/host/d/x`, checked on Docker Desktop 29.9.2 with the WSL 2 engine), because the script's own `docker run -v` mounts are resolved in that VM. ✅[^x64run] |
| Git Bash starts (Git for Windows 2.56.0, Smart App Control off), but `run.sh` from before 2026-12-03 fails: `core` prints `error: file not found: /src/PracticesLab.java`; `jdbc` prints `sha256sum: /deps/driver.jar: No such file or directory` and leaves a folder named `driver.jar;D` in `%TEMP%` | Git Bash turns arguments that look like POSIX paths into Windows paths before it starts a Windows program such as `docker.exe`. `"$here:/src:ro"` is read as a list of paths, so Docker gets a wrong mount. Turning that conversion off with `MSYS_NO_PATHCONV=1` alone was not enough: `core` then passed (Docker Desktop accepted the unconverted `/d/...` mounts), but Git Bash's `curl` is also a Windows program and could not write to the `/tmp/...` path that `mktemp -d` returns (`curl: (23) client returned ERROR on write`), and with `TMPDIR` set to a Windows path `mktemp` still returned a `/d/...` path ✅[^winrun][^msys][^gfw] | Use the current scripts. When `cygpath` is on the `PATH` (Git Bash, MSYS2), `run.sh` and `bench.sh` export `MSYS_NO_PATHCONV=1` (Git for Windows) and `MSYS2_ARG_CONV_EXCL='*'` (MSYS2), so no argument is rewritten, and pass every host path they give `docker -v` or `curl -o` through `cygpath -m`, which prints a drive-letter path with forward slashes such as `C:/Users/...`; elsewhere the paths are passed unchanged. Both scripts passed this way on 2026-12-03 (Verify) ✅[^run][^benchr][^gitbash][^msys][^gfw] |
| You need results from native Windows, not from Linux containers | `run.sh` always runs Java and PostgreSQL in Linux containers | Run the same steps by hand. Core: `javac --release 21 -d <dir>` on the four core sources, then `java -cp <dir>` for `LanguageLab`, `PagingLab`, `AsyncLab` and `PracticesLab <dir>\work.jfr`, then `jfr summary <dir>\work.jfr`. JDBC: a disposable PostgreSQL started as your user (`initdb -D <data> -U postgres -A trust -E UTF8`, then `pg_ctl -D <data> -l <log> -o "-c listen_addresses=127.0.0.1 -p 5432" -w start`), the `practices` database and `lab_app` role created with `psql` as in `run.sh`, then `javac` and `java -cp "<dir>;<driver.jar>" JdbcBoundaryLab` after checking the JAR's SHA-256. Port 5432 must be free: `JdbcBoundaryLab.java` has it fixed. Stop the server with `pg_ctl -D <data> -m fast stop` and delete `<data>`. Do not read `pg_ctl`'s output through a pipe (in PowerShell, start it with `Start-Process`, which worked): the server inherits `pg_ctl`'s handles, so a caller that reads `pg_ctl`'s output through a pipe waits until the server stops. ✅[^winrun][^pgctl] |

## Rollback
Each run removes its containers and their data, and deletes downloaded JARs. Pulled images stay in the Docker cache for later runs. If the host crashes before cleanup, remove only the lab containers you can identify; do not run a machine-wide prune. ✅[^run][^docker]

## Takeaways
- Check data and race outcomes before comparing speed. The labs do not measure production latency, network failover, or the defaults of other pools and ORMs.

## Verification status
- Verified: 16 claims (✅) · Unverified: 0 claims (⚠️) · Last verified: 2026-12-03

## References
- [The javac Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/javac.html) — Oracle, JDK 21. Backs: `--release`. [^javac]
- [The jfr Command](https://docs.oracle.com/en/java/javase/21/docs/specs/man/jfr.html) — Oracle, JDK 21. Backs: reading recordings. [^jfr]
- [docker container run](https://docs.docker.com/reference/cli/docker/container/run/) — Docker, living. Backs: network, mounts, `--rm`. [^docker]
- [PostgreSQL JDBC Driver 42.7.8 Released](https://jdbc.postgresql.org/changelogs/2025-09-18-42.7.8-release/) — pgJDBC, 2025. Backs: pinned driver version. [^release]
- [run.sh](../../research/java/service-practices/run.sh) — commands, image digests, driver SHA-256, cleanup, Git Bash path handling. [^run]
- [bench.sh](../../research/java/service-practices/bench.sh) — JMH runner, separate from functional checks; the same Git Bash path handling. [^benchr]
- [PracticesLab.java](../../research/java/service-practices/PracticesLab.java), [LanguageLab.java](../../research/java/service-practices/LanguageLab.java), [PagingLab.java](../../research/java/service-practices/PagingLab.java), [AsyncLab.java](../../research/java/service-practices/AsyncLab.java) — plain-Java assertions. [^core]
- [JdbcBoundaryLab.java](../../research/java/service-practices/JdbcBoundaryLab.java) — SQL fixture, two connections, row counts. [^jdbc]
- Lab run, 2026-12-02, Linux x86-64 — Windows 11 Pro 10.0.26300 x64 (Intel Core i7-10750H), Docker Desktop 29.9.2 linux/amd64 engine, Smart App Control on. Bash 5.3.9 in a `docker:29-cli` container (Docker CLI 29.10.1) with `bash curl coreutils` added, mounted as in Troubleshooting. `run.sh jdbc` twice (08:05–08:07 UTC), `run.sh core` once (08:33 UTC); the outputs listed under Verify. The Temurin builds per platform were read from the pinned index with `docker buildx imagetools inspect` and from `java --version` in the amd64 container. Programs and outputs: [`research/windows-lab-2026-12/jvm-go/`](../../research/windows-lab-2026-12/jvm-go/README.md). [^x64run]
- Lab runs, 2026-12-02, Windows 11 x64 native (Smart App Control off), the same machine. Native: Temurin 21.0.13.1+2 Windows x64 zip (SHA-256 matched Adoptium's published value; GPG signature good from key `3B04D753C9050D9A5D343F39843C48A565F8F04B`, the key Adoptium's container Dockerfiles import; `java.exe` Authenticode-signed by the Eclipse Foundation) and PostgreSQL 18.7 from EDB's Windows x64 zip build 2 (SHA-256 matched EDB's `.sha256`; `postgres.exe` signed by EnterpriseDB). The core steps at 16:38 UTC: 42 lines identical to the x86-64 container's `core` output; the JDBC steps twice at 16:47 UTC: 9 `PASS` each. Git Bash: Git for Windows 2.56.0 (`bash` 5.3.15), Docker Desktop 29.9.2; `run.sh core` and `run.sh jdbc` as written at 16:59 UTC failed as described in Troubleshooting; with `MSYS_NO_PATHCONV=1`, `core` passed at 16:59–17:00 UTC with the same 42 lines and `jdbc` failed at `curl` (also with `TMPDIR=D:/...`). Also seen in this run: `pg_ctl`'s output piped to the caller made the caller wait until the server stopped; started through `Start-Process` (no pipe) it returned at once. Programs and outputs: [`research/windows-lab-2026-12/native-java/`](../../research/windows-lab-2026-12/native-java/README.md). Backs: the native and Git Bash rows. [^winrun]
- [pg_ctl.c, REL_18_STABLE](https://github.com/postgres/postgres/blob/REL_18_STABLE/src/bin/pg_ctl/pg_ctl.c) — PostgreSQL Global Development Group, living. Backs: on Windows, `pg_ctl` starts the server with `CreateProcessAsUser(..., TRUE, ...)`, so the server inherits `pg_ctl`'s inheritable handles. [^pgctl]
- [Filesystem Paths](https://www.msys2.org/docs/filesystem-paths/) — MSYS2, living. Backs: arguments that look like Unix paths are converted automatically to Windows paths for Windows programs, and a colon-separated list becomes a semicolon-separated one; `MSYS2_ARG_CONV_EXCL='*'` excludes every argument from that conversion; `cygpath -m` prints the mixed form, a drive letter with forward slashes. [^msys]
- [Git for Windows release notes](https://github.com/git-for-windows/build-extra/blob/main/ReleaseNotes.md) — Git for Windows, living. Backs: `MSYS_NO_PATHCONV` turns the POSIX-to-Windows path conversion off. [^gfw]
- Lab runs, 2026-12-03, Git Bash on the same Windows 11 x64 machine (Smart App Control off): Git for Windows 2.56.0 (`bash` 5.3.15, `cygpath` 3.6.10, `curl` 8.23.0 x86_64-w64-mingw32), Docker Desktop 29.9.2 linux/amd64, with the image digests the scripts pin. `bash research/java/service-practices/run.sh all` at 01:53 UTC (exit 0; 45 `PASS` lines, 36 of them from `core`; the 42 `core` lines compared with `diff` to the 2026-12-02 x86-64 container output) and `bash research/java/service-practices/bench.sh -f 1 -wi 0 -i 1 -r 100ms` at 01:54 UTC (exit 0), on a machine loaded by other jobs; `%TEMP%` checked for leftover `tmp.*` folders afterwards. Both scripts' path handling was also checked in a Linux `bash` 5.2.15 (`node:24.22.1-bookworm-slim`): `bash -n` passed, and with no `cygpath` the paths came back unchanged and `MSYS_NO_PATHCONV` stayed unset. Programs and outputs: [`research/java/service-practices/windows-lab-w1-t156/`](../../research/java/service-practices/windows-lab-w1-t156/README.md). Backs: the Git Bash prerequisite, Verify and Troubleshooting rows. [^gitbash]

## Related
- [Java decision map](decision-map.md)
- [PostgreSQL lab for plans, replication and recovery](../postgresql/reproduce-lab.md)
