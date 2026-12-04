# T-200 re-run, lab L9 case G3: resident memory of the FIPS 140-3 entropy buffer on Linux (Go 1.27.4, 2026-12-04)

## What and why

T-200 lab L9 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L9 Go 1.27.4", case G3). `knowledge/go/standard-library/fips-140-3-mode-deep-dive.md` §6, row "Memory", said: "A v1.26.0 build reserves 32 MiB of BSS for the entropy source; whether the pages are touched before use depends on the OS ⚠️ unverified (analysis, ours: resident memory was not measured)". The original lab (`../out/run.txt` line 66) found the 33,554,432-byte BSS symbol `crypto/internal/fips140/v1.26.0/drbg.memory` in the v1.26.0 binary but measured no memory.

This re-run measures, on Linux only, when those pages become resident. The "depends on the OS" part stays open for other systems (macOS, Windows, the BSDs were not run).

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop, Docker Engine 29.9.2 (linux/amd64) |
| Kernel | `6.18.58.1-microsoft-standard-WSL2` (the Docker Desktop VM), page size 4,096 bytes (`out/main.txt` lines 3–6) |
| Image | `golang:1.27.4`, `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (the original lab's digest), `--network none` (`out/host-docker-main.txt`) |
| Go | `go version go1.27.4 linux/amd64`; module snapshots `v1.0.0-c2097c7c.zip` and `v1.26.0.zip` in `GOROOT/lib/fips140` (`out/main.txt` lines 1–15) |
| Program | `fipsmem/` (module `fipsmem`, standard library only), default `go build` (non-PIE, so the `go tool nm` address is the run-time address) |
| Downloads | None |

## Run-time estimate (written before the main run)

About 1 minute: four builds (`GOFIPS140` = `off`, `latest`, `v1.0.0`, `v1.26.0`, offline from the zips in `GOROOT`) and twelve short runs. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh smoke   # out/host-docker-smoke.txt, out/smoke.txt, out/docker-run-smoke.txt
bash run.sh main    # out/host-docker-main.txt, out/main.txt, out/docker-run-main.txt
```

`run.sh` runs `docker run --rm --name t200-l9-fips-<stage> --network none -v "<this folder>:/rerun:ro" golang:1.27.4 sh /rerun/run-g3.sh <stage>` (with `MSYS_NO_PATHCONV=1`).

## Method

`fipsmem` prints three readings: at the start of `main` (after package initialization, which includes the FIPS self-checks when the mode is on), after one `crypto/rand.Read` of 32 bytes, and after one TLS handshake over loopback with default client and server settings. Each reading has:

- `VmRSS`, `VmHWM` (peak), `RssAnon`, `RssFile` and `VmData` from `/proc/self/status`;
- for builds that have the symbol, the number of resident pages of `drbg.memory`, read from `/proc/self/pagemap` (one 8-byte entry per page, bit 63 = page present) over the address and size that `go tool nm -size` printed. The buffer is not page-aligned, so its 33,554,432 bytes span 8,193 pages.

`run-g3.sh` builds the four `GOFIPS140` values, prints each build's `drbg.memory` symbol, and runs each binary with `GODEBUG` unset, `fips140=off` and `fips140=on`.

## Results (one run each, `out/main.txt`)

These memory values are counts from a single run per case on a machine where other agents' labs were running at the same time, per the T-200 run rules (`docker ps` listed no other container when each stage started). Treat the kilobyte figures as approximate; the page counts and the on/off pattern are the result.

`drbg.memory` symbol per build (lines 18–38):

| `GOFIPS140` | Symbol | Size |
|---|---|---|
| `off` | `crypto/internal/fips140/drbg.memory` | 33,554,432 B (BSS) |
| `latest` | `crypto/internal/fips140/drbg.memory` | 33,554,432 B (BSS) |
| `v1.0.0` | none | — |
| `v1.26.0` | `crypto/internal/fips140/v1.26.0/drbg.memory` | 33,554,432 B (BSS) |

Readings (resident `drbg.memory` pages of 8,193, and `VmRSS`):

| Build, `GODEBUG` | `Enabled()` | Start of `main` | After `rand.Read` | After TLS handshake | Lines |
|---|---|---|---|---|---|
| `off`, unset | false | 0, 5,832 kB | 0, 6,076 kB | 0, 8,016 kB | 39–45 |
| `off`, `fips140=off` | false | 0, 5,792 kB | 0, 6,056 kB | 0, 8,084 kB | 46–52 |
| `off`, `fips140=on` | true | 0, 6,224 kB | **8,189**, 39,300 kB | 8,189, 40,852 kB | 53–59 |
| `latest`, unset | true | 0, 6,216 kB | **8,190**, 39,284 kB | 8,190, 40,868 kB | 60–66 |
| `latest`, `fips140=off` | false | 0, 5,792 kB | 0, 6,036 kB | 0, 8,016 kB | 67–73 |
| `latest`, `fips140=on` | true | 0, 6,364 kB | **8,191**, 39,452 kB | 8,191, 40,988 kB | 74–80 |
| `v1.0.0`, unset | true | no symbol, 6,428 kB | 6,556 kB | 8,012 kB | 81–87 |
| `v1.0.0`, `fips140=off` | false | no symbol, 5,728 kB | 5,836 kB | 7,692 kB | 88–94 |
| `v1.0.0`, `fips140=on` | true | no symbol, 6,388 kB | 6,516 kB | 7,980 kB | 95–101 |
| `v1.26.0`, unset | true | 0, 6,396 kB | **8,191**, 39,484 kB | 8,191, 40,928 kB | 102–108 |
| `v1.26.0`, `fips140=off` | false | 0, 6,092 kB | 0, 6,356 kB | 0, 8,108 kB | 109–115 |
| `v1.26.0`, `fips140=on` | true | 0, 6,340 kB | **8,189**, 39,420 kB | 8,189, 40,840 kB | 116–122 |

Every handshake succeeded (TLS 1.3, `TLS_AES_128_GCM_SHA256`, `X25519MLKEM768`) and every run exited 0.

**Reading.**

- On this Linux kernel the 32 MiB buffer is reserved but not resident at the start of `main`, in FIPS mode too: 0 of 8,193 pages in all nine runs of the three builds that have it.
- In FIPS mode (`fips140=on`, or a non-`off` build with `GODEBUG` unset), the first 32-byte `crypto/rand.Read` made 8,189–8,191 of the 8,193 pages resident, and `VmRSS` rose by about 32 MiB (for example 6,396 → 39,484 kB, v1.26.0 build, `GODEBUG` unset; `/proc` counts these "kB" in KiB). The TLS handshake after it added 1,420–1,584 kB. In the runs where the buffer stayed untouched, `VmRSS` grew by 1,584–2,292 kB from the start of `main` to after the handshake.
- With the mode off, the pages stayed non-resident through the `rand.Read` and the handshake, in every build that has the symbol, and `VmRSS` stayed at or below 8,108 kB.
- In go1.27.4 the buffer is not specific to `GOFIPS140=v1.26.0`: the `off` and `latest` builds (the module source of the Go tree itself) carry the same 32 MiB BSS symbol. Only the v1.0.0 snapshot has none, and its runs stayed at or below 8,012 kB in FIPS mode too.

**Not shown.** Other operating systems (the "depends on the OS" part); a reading between package initialization and `main` (whether the self-tests alone, without a `crypto/rand` read, can touch the buffer: none did before `main` here); which goroutine or call path writes the buffer (the source was not read for this re-run); whether the memory is ever released. One run per case.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper: records Docker and the image digest, runs one stage |
| `run-g3.sh` | The commands inside the container |
| `fipsmem/main.go`, `fipsmem/go.mod` | The measuring program |
| `out/host-docker-smoke.txt`, `out/host-docker-main.txt` | Date, Docker server version, image ID, digest, platform, size, other containers running |
| `out/smoke.txt` | Smoke stage: versions, `go vet`, one `GOFIPS140=off` run without the symbol address |
| `out/main.txt` | Main stage: builds, symbols, the twelve runs |
| `out/docker-run-smoke.txt`, `out/docker-run-main.txt` | `docker run` exit status (0 for both) |
