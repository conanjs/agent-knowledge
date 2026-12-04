# T-200 re-run, lab L9 case G4: which `go vet -vettool` units re-run, and why (Go 1.27.4, x/tools v0.53.0, 2026-12-04)

## What and why

T-200 lab L9 (plan: `research/_audit/t200-plan-2026-12-04/README.md` §3, row "L9 Go 1.27.4", case G4). `knowledge/go/tooling/custom-analyzers-with-go-analysis-deep-dive.md` §3.4 explained the original lab's runs 3 and 4 (`../out/run.txt` STEP F and G) by inference: "In run 3 `lib`'s summary came out unchanged, so `app` was served from the cache; in run 4 `lib`'s fact disappeared, so `app` was analyzed again … ⚠️ unverified (analysis, ours: inferred from which units re-ran; the cache keys were not inspected)".

This re-run repeats the original lab's four `go vet -x -vettool` runs with two extra recorders, so the cache keys are inspected:

- `GODEBUG=gocachehash=1`: `cmd/go` prints every input of every cache key it computes, as `HASH[<key name>]: <input>` lines, then the key itself;
- `-debug-actiongraph=<file>`: `cmd/go` writes its action graph as JSON; an action that ran a command has a non-null `Cmd`.

## Environment

| Item | Value |
|---|---|
| Host | Windows 11 Pro 10.0.26300 x64, Docker Desktop, Docker Engine 29.9.2 (linux/amd64) |
| Image | `golang:1.27.4`, `golang@sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (the original lab's digest), `--network none` (`out/host-docker-main.txt`) |
| Go | `go version go1.27.4 linux/amd64` (`out/main.txt` line 2) |
| Analyzer | the original lab's `../analyzer` (`nosleep`, `go.mod` and `go.sum` unchanged), `golang.org/x/tools v0.53.0` (`out/main.txt` line 8) |
| Module cache | Docker volume `c2-gomodcache` mounted read-only at `/go/pkg/mod`, `GOPROXY=off`, `GOFLAGS=-mod=readonly` |
| Sample | the original lab's `../sample` (`sample/lib`, `sample/app`) |
| Downloads | None (no network; the driver was installed from the cache) |

## Run-time estimate (written before the main run)

About 2 minutes: one offline `go install` of the analyzer and four `go vet -x` runs on the two-package sample module, the first with an empty build cache. Durations are not findings here.

## How to run

From this folder, in Git Bash:

```bash
bash run.sh smoke   # out/host-docker-smoke.txt, out/smoke.txt, out/docker-run-smoke.txt
bash run.sh main    # out/host-docker-main.txt, out/main.txt, out/docker-run-main.txt, out/vet/*
bash run.sh src     # out/exec-go-vet-src.txt: the vet action in the image's cmd/go source
```

`run.sh` runs `docker run --rm --name t200-l9-vet-<stage> --network none -v c2-gomodcache:/go/pkg/mod:ro -v "<lab>:/lab:ro" -v "<this folder>/out/vet:/vetout" golang:1.27.4 sh /lab/t200-rerun/run-g4.sh <stage>` (with `MSYS_NO_PATHCONV=1`). `run-g4.sh` copies the lab to `/tmp/work`, installs `nosleep` into `/tmp/bin`, builds `agsum` (this folder's action-graph summarizer, standard library only), empties `GOCACHE=/tmp/gocache`, and then runs the original lab's steps D to G. Each run is `GODEBUG=gocachehash=1 go vet -x -debug-actiongraph=/tmp/<run>.actiongraph.json -vettool=/tmp/bin/nosleep ./...`. After each run it prints the original lab's counting lines, every `-vettool` command line, the diagnostics, the `HASH[vet sample/lib]` and `HASH[vet sample/app]` lines, and `agsum`'s view of the action graph, and it copies the raw output and the graph to `out/vet/`.

The smoke stage ran run 1 and run 2 only, and printed parts of the action graph and of the hash lines to pick the fields to record. Its `go list -m all` printed `go: module lookup disabled by GOPROXY=off` five times: offline, the full module graph could not be listed. The main stage asks only for `golang.org/x/tools`, which resolved to v0.53.0.

## How the vet key is built (go1.27.4 source)

`out/exec-go-vet-src.txt` holds `src/cmd/go/internal/work/exec.go` lines 1327–1475 from the image. The vet action's cache key hashes the vet tool's ID and `vetxonly` (lines 1357–1358), the vet flags (line 1412), then:

- `pkg <action ID of the package's build action>` (line 1414, `a.Deps[0].actionID`);
- for each dependency's vet action that produced output, `vetout <import path> <hash of that output file>` (line 1417). That file is the dependency's facts ("vetx") file.

A key found in the cache is a hit: the cached facts file and stdout are reused and the function returns without running the tool (lines 1422–1472).

## Results (`out/main.txt`; raw files `out/vet/vet1.txt` … `vet4.txt` and `vet1.actiongraph.json` … `vet4.actiongraph.json`)

| Run | Change before it | Diagnostics | vet actions that ran a command (action graph) | `sample/lib` key inputs | `sample/app` key inputs | Lines |
|---|---|---|---|---|---|---|
| 1 | none, empty cache | 3 | 74 of 75: `sample/app`, `sample/lib` and 72 standard-library packages; only `unsafe` ran none | key `80f637dd…` | `pkg (\xc2\v:…`, `vetout "sample/lib" SEEZcl4qRWaYhGUPBp0-`; key `bc2772f2…` | 12–124 |
| 2 | none | the same 3 | 0 of 75 | key `80f637dd…` (same) | same inputs; key `bc2772f2…` (same) | 125–161 |
| 3 | `// touched` appended to `lib/lib.go` | the same 3 | 1: `sample/lib` | `pkg` changed (`o{\xbb…`); key `9dbfd884…` (new) | `pkg (\xc2\v:…` (same), `vetout "sample/lib" SEEZcl4qRWaYhGUPBp0-` (same); key `bc2772f2…` (same) | 162–202 |
| 4 | `Backoff` body emptied | 1 (`app/main.go:17:2`) | 2: `sample/app`, `sample/lib` | `pkg` changed (`\xa2\xf8S…`); key `5b286eda…` (new) | `pkg` changed (`\x14K\xab…`), `vetout "sample/lib" LCK_Wrersgb8p9Wkv1QZ` (changed); key `06dabfd6…` (new) | 203–243 |

The `vetout "sample/lib"` value that `app`'s key used in runs 3 and 4 is the hash of the facts file `lib`'s vet action wrote in that same run: in `out/vet/vet3.txt` the `lib` tool command (line 7218) comes after `HASH[vet sample/lib]` (line 7133) and before `HASH[vet sample/app]` (line 7283); in `vet4.txt` the order is 6906, 6988, 7282, then `app`'s own command at 7359. In run 1 the one vet action without a command was the one for `unsafe` (why was not looked into).

**Reading.**

- **Run 3 is settled:** `lib` re-ran because its build action ID changed with the edited source. The facts file it wrote had the same content hash as before (`SEEZcl4qRWaYhGUPBp0-` in runs 1, 2 and 3), and `app`'s `pkg` input did not change either, so `app`'s vet key stayed `bc2772f2…`, a cache hit: no command, and its diagnostics came from the cached stdout.
- **Run 4 is settled only in part:** `lib`'s facts file did change (`SEEZ…` → `LCK_…`), and `app` re-ran with a new key. But `app`'s `pkg` input (the action ID of `app`'s own build action) changed in the same run, so the key had two changed inputs. The run does not show that the fact change alone would have made `app` re-run; why `app`'s build action ID changed (presumably `lib`'s compiled export data changed with the new body) was not traced.
- **Counting from `-x` output is unstable:** the original lab's `grep -B2 'cd …'` attribution gave "GOROOT packages" 67, 71 and 71 in the three passes of run 1 (`out/main-run1.txt` line 14, `out/main-run2.txt` line 14, `out/main.txt` line 14), and in run 4 it attributed one module package in the first pass and two in the others (line 204 of the two earlier files, line 207 of `out/main.txt`), while the total of 74 tool lines and every hash value were the same in every pass. The action graph is the reliable count: 72 standard-library packages plus 2 module packages in run 1 (`out/main.txt` lines 123–124).

**Not shown.** A run where only `lib`'s facts change while `app`'s build action ID stays the same (needed to isolate the fact input); the content of the facts files (gob data, not decoded); other `go vet` versions.

## Earlier passes of the main stage

The main stage ran three times on 2026-12-04, between 06:14 and 06:16 UTC, each from an empty `GOCACHE`. The first pass is `out/main-run1.txt`. The second started by mistake through `run.sh src` before that stage existed in `run.sh`, and its summary is `out/main-run2.txt`. The third pass, after `agsum` gained its per-package count line, is `out/main.txt`. Each pass overwrote `out/vet/`, so the raw files there belong to `out/main.txt` only; the host details of the second pass were not kept. The three passes agree on exit status 1, the diagnostics, the tool-command totals (74, 0, 1, 2) and every `HASH[vet sample/…]` key and input; they differ only in the `grep -B2` attribution counts described above and in the timing fields.

## Files

| File | What |
|---|---|
| `run.sh` | Host wrapper: records Docker, the image digest and the volume, runs one stage |
| `run-g4.sh` | The commands inside the container |
| `agsum/main.go`, `agsum/go.mod` | Summarizes an action graph: the vet actions of the module's packages, and counts |
| `out/host-docker-smoke.txt`, `out/host-docker-main.txt`, `out/host-docker-main-run1.txt` | Date, Docker server version, image ID, digest, platform, size, volume |
| `out/smoke.txt` | Smoke stage: install, run 1 and run 2 with the first look at the graph and the hash lines |
| `out/main.txt` | Main stage, canonical pass: runs 1–4 summarized |
| `out/main-run1.txt`, `out/main-run2.txt` | Earlier passes of the main stage (summaries only) |
| `out/vet/vetN.txt` | Raw `go vet -x` output with `GODEBUG=gocachehash=1`, run N of the canonical pass |
| `out/vet/vetN.actiongraph.json` | The `-debug-actiongraph` file of run N |
| `out/exec-go-vet-src.txt` | `cmd/go/internal/work/exec.go` lines 1327–1475 of go1.27.4, with line numbers |
| `out/docker-run-*.txt` | `docker run` exit status of each stage and pass (0 for all) |
