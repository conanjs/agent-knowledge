# T-200 re-run, lab L9 cases G1 and G2: a missing `GOCOVERDIR` and a caught `SIGTERM` (Go 1.27.4, 2026-12-04)

## What and why

T-200 lab L9 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L9 Go 1.27.4"). Two claims in `knowledge/go/tooling/integration-test-coverage-deep-dive.md` were marked ⚠️ unverified because the original lab (`../run.sh`, `../out/run.txt`) never tried them:

- **G1**, §5 "Run" row: whether a `-cover` binary creates a missing `GOCOVERDIR` directory itself.
- **G2**, §3.2 step 3: that a program that should keep its coverage on `SIGTERM` must catch the signal and return from `main` or call `os.Exit` (the original lab ran only the default handling, exit 143, `covmeta` only).

The typed doc `knowledge/go/tooling/integration-test-coverage.md` repeats both (Steps 2 and 7, Troubleshooting).

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop, Docker Engine 29.9.2 (linux/amd64) |
| Image | `golang:1.27.4`, `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (the original lab's digest), 1,301,271,807 bytes, `--network none` (`out/host-docker-main.txt`) |
| Go | `go version go1.27.4 linux/amd64`, `GOTOOLCHAIN=local` (`out/main.txt` lines 1–9) |
| Module | the original lab's `covlab` (`../go.mod`, `../greet/greet.go`), standard library only |
| Downloads | None |

## Run-time estimate (written before the main run)

About 1 minute: one build and six short runs of the `covlab` binary in the container. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh smoke   # out/host-docker-smoke.txt, out/smoke.txt, out/docker-run-smoke.txt
bash run.sh main    # out/host-docker-main.txt, out/main.txt, out/docker-run-main.txt
```

`run.sh` mounts the original lab folder read-only at `/lab` and runs `docker run --rm --name t200-l9-cov-<stage> --network none -v "<lab>:/lab:ro" golang:1.27.4 sh /lab/t200-rerun/run-g12.sh <stage>` (with `MSYS_NO_PATHCONV=1`). `run-g12.sh` copies the lab to `/tmp/work`, replaces `main.go` with this folder's `main.go`, and prints the `diff` against the original first (`out/main.txt` lines 10–42): the only change is two new modes, `notify-return` and `notify-exit`.

## Cases

| Case | What runs |
|---|---|
| smoke | `go version`, `go env`, the `diff`, `go vet` |
| build | `go build -cover -coverpkg=covlab/... -o /tmp/app .`, as the original lab's STEP 1 |
| G1 | `ls -ld /tmp/missing` (absent), `GOCOVERDIR=/tmp/missing /tmp/app -mode a`, stdout and stderr apart, `ls -ld` again, a search for `covmeta`/`covcounters` files under `/tmp`; the same with the relative `GOCOVERDIR=missing-rel`; control: `mkdir /tmp/missing`, same run |
| G2 control | mode `sleep`, `kill -TERM` after 1 s (default handling), as the original lab's STEP 5 |
| G2a | mode `notify-return`: `signal.NotifyContext(context.Background(), syscall.SIGTERM)`, prints `ready`, waits for the context, calls `stop()`, returns from `main`; the script waits for `ready`, sends `SIGTERM`, then lists the files and runs `covdata percent` and `textfmt` |
| G2b | mode `notify-exit`: the same, then `os.Exit(3)` instead of returning |

## Results (one run each, `out/main.txt`)

| Case | Exit | Files in `GOCOVERDIR` | Lines |
|---|---|---|---|
| G1 `GOCOVERDIR=/tmp/missing` | 0, program output `hello, world` | none; the directory still did not exist afterwards; no `covmeta`/`covcounters` file anywhere under `/tmp` | 46–59 |
| G1 `GOCOVERDIR=missing-rel` | 0 | none; `missing-rel` not created | 60–69 |
| G1 control, after `mkdir /tmp/missing` | 0 | `covcounters.…` + `covmeta.…` | 70–72 |
| G2 control, default `SIGTERM` | 143 (`Terminated`) | `covmeta` only (0 counter files) | 73–78 |
| G2a `NotifyContext`, then return | 0; output `caught: terminated signal received`, `returning from main` | `covmeta` + 1 `covcounters`; `covlab` 35.3%, `covlab/greet` 71.4% | 79–100 |
| G2b `NotifyContext`, then `os.Exit(3)` | 3; output `caught: …`, `calling os.Exit(3)` | `covmeta` + 1 `covcounters`; `covlab` 38.2%, `covlab/greet` 71.4% | 101–122 |

G1 stderr (lines 53–54; the relative case, lines 65–66, is the same with `missing-rel`):

```
error: coverage meta-data emit failed: output directory "/tmp/missing" inaccessible (err: stat /tmp/missing: no such file or directory); no coverage data written
error: coverage counter data emit failed: output directory "/tmp/missing" inaccessible (err: stat /tmp/missing: no such file or directory); no coverage data written
```

**Reading.**

- **G1:** the go1.27.4 coverage runtime does not create a missing `GOCOVERDIR`. It prints two `error:` lines on stderr (meta-data, then counter data), writes nothing, and the program's own exit status (0 here) is unchanged, so a test that checks only the exit status does not notice. This matches the 2026-12-02 re-run with a relative `covdata` directory recorded in `knowledge/go/best-practices/testing.md` (`GB-T5`).
- **G2:** with the signal caught by `signal.NotifyContext`, both ways out kept the run's counters: returning from `main` (exit 0) and `os.Exit(3)`. The `textfmt` profile shows the notify branch counted: `main.go:59.3,62.10` (the `NotifyContext` call, the `ready` print and the `select`), `64.4,64.46` (the `caught:` print) and `68.3,69.29` (`stop()` and the `if`) are 1 in both, `73.3,73.37` (the "returning" print) is 1 only in G2a, `70.4,72.1` (the `os.Exit(3)` branch) is 1 only in G2b (lines 94–99, 116–121; line numbers refer to this folder's `main.go`). The default-handling control again left `covmeta` only, as in the original lab.

**Not shown.** Other signals (`SIGINT` is ignored by background jobs of a non-interactive POSIX shell, as the original lab notes), a signal arriving while `main` is still busy, or a program that catches the signal but then panics. One run per case; Linux container only.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper: records Docker and the image digest, runs one stage |
| `run-g12.sh` | The commands inside the container |
| `main.go` | The original lab's `main.go` plus the modes `notify-return` and `notify-exit` |
| `out/host-docker-smoke.txt`, `out/host-docker-main.txt` | Date, Docker server version, image ID, digest, platform and size |
| `out/smoke.txt` | Smoke stage output |
| `out/main.txt` | Main stage output: build, G1, G2 |
| `out/docker-run-smoke.txt`, `out/docker-run-main.txt` | `docker run` exit status (0 for both) |
