# Lab: start-up time and heap footprint on Temurin 25 in a container (T-119)

Run on 2026-12-04 (local, UTC+7), 2026-12-03 20:57:02–20:57:21 UTC (`out/host-run-start-utc.txt`), on Windows 11 Pro with Docker Desktop (Linux engine 29.9.2, linux/amd64). The container had no CPU or memory limit: `nproc=12`, `cpu.max=max`, `memory.max=max`, 16,268,032 kB (`out/00-env.txt`).

## Quiet machine check

`out/host-docker-ps-before.txt`: one other agent's container, `c4-repl` (`python:3.15`), was running at `cpu=0.75%`, 18.48 MiB. `out/host-docker-ps-after.txt` is empty: no container ran after the lab. No other lab container was busy during the runs as far as these two snapshots show; the numbers below carry that caveat.

## Download

| Name | Version | Size | Note |
|---|---|---|---|
| `eclipse-temurin:25-jdk` | Temurin 25.0.5.1+2, digest `sha256:eb239215d8ac266fa3bee3a79b24274dcfb53ce7e762d24d2147685435b1aaec` | 587,433,082 bytes on disk | The same pull as the T-117 lab. Nothing else downloaded. |

## Files

- `StartupApp.java`: `serve-once` starts `com.sun.net.httpserver.HttpServer` on a free port, sends it one GET with `java.net.http.HttpClient`, prints the response and exits; `footprint <n>` keeps `n` instances of `record Point(int x, int y)` live, calls `System.gc()`, prints `READY` and waits.
- `run.sh`: builds `cache/build/app.jar` (git-ignored), trains the AOT cache in one step (`-XX:AOTCacheOutput`), logs class loading per configuration, then 3 interleaved start-up runs per configuration and 3 footprint runs per configuration, measured with `jcmd <pid> GC.heap_info`.
- `medians.mjs`: reads the two raw files and writes `out/07-medians.txt` (run on the host with Node.js: `node medians.mjs > out/07-medians.txt`).
- `sources.md`: the pages read.

## Commands

```sh
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' > out/host-docker-ps-before.txt
docker stats --no-stream --format '{{.Name}} cpu={{.CPUPerc}} mem={{.MemUsage}}' >> out/host-docker-ps-before.txt
MSYS_NO_PATHCONV=1 docker run --rm --name c3-startup -v "$(cygpath -w "$PWD"):/lab" eclipse-temurin:25-jdk sh /lab/run.sh
docker ps --format '{{.Names}} {{.Image}} {{.Status}}' > out/host-docker-ps-after.txt
node medians.mjs > out/07-medians.txt
```

A 1-minute smoke ran first (`java StartupApp.java serve-once` in container `c3-startup-smoke`); its output was not kept.

## Configurations

| Name | Options |
|---|---|
| `nocds` | `-Xshare:off` |
| `cds` | none: the JDK's default CDS archive |
| `aot` | `-XX:AOTCache=cache/build/app.aot`, made by `java -XX:AOTCacheOutput=cache/build/app.aot -cp cache/build/app.jar StartupApp serve-once` |
| `default` (footprint) | `-Xms512m -Xmx512m` |
| `coh` (footprint) | `-Xms512m -Xmx512m -XX:+UseCompactObjectHeaders` |

## Outputs (`out/`)

| File | Content |
|---|---|
| `00-env.txt` | `java -version`, CPUs, memory, cgroup limits |
| `01-build.txt` | `javac` and `jar` output (empty: no messages) |
| `02-aot-train.txt` | training run and child-process assembly; `AOTCache creation is complete: cache/build/app.aot 24342528 bytes` |
| `03-classload-{nocds,cds,aot}.txt` | `-version` line and class-load counts by source |
| `04-aot-log.txt` | `-Xlog:aot` with `-XX:AOTMode=on`: the cache maps and `Using AOT-linked classes: true` |
| `05-startup-raw.txt` | each start-up run: `wall_ms` (shell `date +%s%N` before and after `java`) |
| `06-footprint-raw.txt` | each footprint run: `used_after_gc` from `Runtime` and the full `jcmd GC.heap_info` output |
| `07-medians.txt` | medians and ranges computed from `05` and `06` |

The program's own `ms_since_process_start` (from `ProcessHandle.current().info().startInstant()`) was always larger than the shell's wall-clock time for the whole process, so it is not used (our guess, not checked: the start instant is derived from the boot time and clock ticks, which a Docker Desktop VM may skew). Only `wall_ms` is reported.

## Session B: re-run with no other container (`out-quiet/`)

The coordinator asked for the start-up and footprint runs to be the last lab, measured while no other lab container runs. After the other labs had finished, `run.sh` ran again with `OUT=out-quiet`:

```sh
{ date -u +%FT%TZ; docker ps --format '{{.Names}}'; } > out-quiet/host-docker-ps-before.txt
MSYS_NO_PATHCONV=1 docker run --rm --name c3-startup -e OUT=out-quiet -v "$(cygpath -w "$PWD"):/lab" eclipse-temurin:25-jdk sh /lab/run.sh
{ date -u +%FT%TZ; docker ps --format '{{.Names}}'; } > out-quiet/host-docker-ps-after.txt
node medians.mjs out-quiet > out-quiet/07-medians.txt
```

`docker ps` listed no container at 21:04:55 UTC (before) or 21:05:09 UTC (after). Medians (`out-quiet/07-medians.txt`): `-Xshare:off` 523 ms (509–598), default CDS 432 ms (431–465), AOT cache 389 ms (354–392); heap 58,249,664 bytes default and 42,145,000 bytes with compact headers, identical to session A. The AOT cache was 24,346,624 bytes. The docs take session B as the reference and show session A beside it; the session-A start-up medians were 666, 478 and 376 ms.
