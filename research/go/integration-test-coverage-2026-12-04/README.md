# Go integration-test coverage lab: go build -cover, GOCOVERDIR and go tool covdata

Correctness checks for tracker item T-147 (`knowledge/go/tooling/integration-test-coverage.md` and
`knowledge/go/tooling/integration-test-coverage-deep-dive.md`). A two-package CLI (`covlab`, which imports
`covlab/greet`) is built with `-cover`, run in several modes, and the data is read with `go tool covdata` and
`go tool cover`. No check measures time.

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4, official image `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`) |
| Module | `covlab`, `go 1.27.4`, standard library only: no module downloads, so no `go.sum` is created |
| Machine | Windows 11 Pro 10.0.26300 x64, Docker 29.9.2 (linux/amd64 engine) |
| Run | 2026-12-04, `--network none` |

## Downloads

| Name | Version | Size |
|---|---|---|
| `golang` image (Docker Hub, official) | `1.27.4`, digest above | already pulled for the T-145 lab on 2026-12-04 (1,301,271,807 bytes unpacked); nothing new |

Module cache volume: `c2-gomodcache` (this lab needs no modules).

## How to run

From this folder, in Git Bash on Windows (PowerShell: drop `MSYS_NO_PATHCONV=1`):

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c2-cover --network none -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run.txt 2>&1
```

`godoc/coverage.txt` was written by a second `docker run` (`c2-cover-doc`) with `go doc -all runtime/coverage`, the
cover flags of `go help build` and `go help testflag`, `go tool covdata merge -help` and `percent -help`, and lines
3560-3635 of `cmd/go/internal/load/pkg.go` (`SelectCoverPackages`) from the image's go1.27.4 source.

Coverage data directories are created under `/tmp/cov` inside the container and are not kept; `out/run.txt` lists
their file names and the `covdata` outputs. File names hold a hash, a process ID and a timestamp, so they differ
between runs.

## Layout

| Path | What it holds |
|---|---|
| `main.go` | Package `main`; `-mode` `a`, `b`, `c` call different `greet` functions; `panic`, `exit1` (`os.Exit(1)`), `fatal` (`log.Fatal`), `sleep` (30 s, for a signal), `snapshot` (`runtime/coverage.WriteMetaDir` and `WriteCountersDir` to `$SNAPDIR`, then `panic`) |
| `greet/greet.go` | Package `covlab/greet`: `Hello` (two branches) and `Bye` |
| `run.sh` | Steps 1 to 9: build with `-cover -coverpkg=covlab/...`; three runs into one `GOCOVERDIR`; `covdata percent`, `func`, `textfmt`, `go tool cover -func`, `-pkg`; a second directory, `merge`, `-i=d1,d2`, `subtract`, `intersect`; endings (panic, `os.Exit(1)`, `log.Fatal`, `SIGTERM`, snapshot in set and atomic mode); `GOCOVERDIR` unset; package selection (none, `covlab/greet` only, `covlab` only, `main`, plus `strings`); cover modes and a set-plus-count merge; the `covdata` mode list |
| `out/run.txt` | Raw output of `run.sh`, ending with the full `go env` |
| `godoc/coverage.txt` | The doc and help text listed above |

## Results in short

| Check | Result |
|---|---|
| Three runs, one `GOCOVERDIR` | 1 `covmeta.<hash>` and 3 `covcounters.<hash>.<pid>.<time>` files |
| `covdata percent` | `covlab` 26.1%, `covlab/greet` 85.7%; `textfmt` + `go tool cover -func` total 40.0% |
| `merge` of d1 and d2 | 1 meta and 1 counter file (pid `0`); same percentages as `percent -i=d1,d2` (30.4%, 100.0%) |
| `panic`, `SIGTERM` | exit 2 / 143, only `covmeta` written: counters lost |
| `os.Exit(1)`, `log.Fatal` | exit 1, counters written |
| `WriteCountersDir` in a `-covermode=set` build | error `WriteCountersDir invoked for program built with -covermode=set (please use -covermode=atomic)`; with `atomic` the snapshot survived the panic |
| `GOCOVERDIR` unset | `warning: GOCOVERDIR not set, no coverage data emitted`, exit 0 |
| `-coverpkg=covlab/greet` (main package not listed) | no files, no warning even without `GOCOVERDIR`; `-coverpkg=covlab` (main only) writes data |
| Set-mode and count-mode directories merged | `merge` exit 0, then `textfmt` on the result: `counter mode clash … previous file had set, new file has count` |
