# Go custom analyzer lab: go/analysis, analysistest, singlechecker, multichecker and go vet -vettool

Correctness checks for tracker item T-146 (`knowledge/go/tooling/custom-analyzers-with-go-analysis.md` and
`knowledge/go/tooling/custom-analyzers-with-go-analysis-deep-dive.md`). The analyzer `nosleep` reports `time.Sleep` in
non-test code and, through an object fact, calls to functions of other packages that call `time.Sleep`. It is tested
with `analysistest`, run standalone (`singlechecker`), together with `nilness` (`multichecker`), and through
`go vet -vettool` four times to show the build cache. No check measures time.

## Versions and machine

| Item | Value |
|---|---|
| Go | 1.27.4, official image `golang:1.27.4`, index digest `sha256:6c84d962396dfb090cedb41e7ec9e9f979888641bb159a317a2bcb11c4f99bd5` (`go version go1.27.4 linux/amd64`) |
| Analyzer module | `example.com/nosleep`, `go 1.27.4`, `golang.org/x/tools v0.53.0` (newest version on proxy.golang.org on 2026-12-04, published 2026-11-17); `go.sum` committed |
| Sample module | `sample` (`sample/lib`, `sample/app`), standard library only |
| Machine | Windows 11 Pro 10.0.26300 x64, Docker 29.9.2 (linux/amd64 engine) |
| Run | 2026-12-04, with network (module proxy) and the module cache volume `c2-gomodcache` at `/go/pkg/mod` |

## Downloads

All inside the container, from proxy.golang.org, into the named volume `c2-gomodcache` (kept; total `du -sh` 20M after
the download):

| Module | Version | Zip size (bytes) |
|---|---|---|
| `golang.org/x/tools` | v0.53.0 | 2,922,439 |
| `golang.org/x/mod` | v0.43.0 | 185,160 |
| `golang.org/x/sync` | v0.25.0 | 26,257 |
| `github.com/google/go-cmp` | v0.6.0 | 129,773 (test dependency of x/tools, fetched by `go mod tidy`) |

The `golang` image itself was already pulled for the T-145 lab on 2026-12-04 (1,301,271,807 bytes unpacked).

## How to run

From this folder, in Git Bash on Windows (PowerShell: drop `MSYS_NO_PATHCONV=1`):

```sh
MSYS_NO_PATHCONV=1 docker run --rm --name c2-analysis -v c2-gomodcache:/go/pkg/mod -v "$PWD:/lab:ro" golang:1.27.4 sh /lab/run.sh > out/run.txt 2>&1
```

`godoc/analysis.txt` came from a second run (`c2-analysis-doc`, `--network none`, `GOPROXY=off`) of `go doc` for
`go/analysis`, `analysistest` (and `Run`), `singlechecker`, `multichecker`, `unitchecker`, `analysis.Pass`, `cmd/vet`
and `go help vet` at v0.53.0 and go1.27.4; its `go: module lookup disabled by GOPROXY=off` lines are noise. `go.mod`
lists the indirect requirements that `go mod tidy` added (the run's own `tidy` started from the same `go.mod` without
them, and printed the `go.sum` committed here).

## Layout

| Path | What it holds |
|---|---|
| `analyzer/nosleep/nosleep.go` | The analyzer: `Requires` the `inspect` pass, declares the `sleeps` fact, resolves callees with `typeutil.StaticCallee`, skips `_test.go` files |
| `analyzer/nosleep/nosleep_test.go`, `testdata/src/a`, `testdata/src/b` | `analysistest.Run` on GOPATH-style test data: `a` sleeps (diagnostic and fact `Wait:"sleeps"`), `a_test.go` sleeps (no diagnostic), `b` calls `a.Wait` (cross-package diagnostic) |
| `analyzer/cmd/nosleep`, `analyzer/cmd/multi` | `singlechecker.Main(nosleep.Analyzer)`; `multichecker.Main(nosleep.Analyzer, nilness.Analyzer)` |
| `sample/` | `lib.Backoff` sleeps; `app/main.go` calls it, sleeps itself and dereferences a nil pointer; `app/main_test.go` sleeps |
| `run.sh` | `go mod tidy`, `go vet`, `go test` (also with the fact expectation removed), install, `-help`, Steps A to G |
| `out/run.txt` | Raw output, ending with the full `go env` |

## Results in short

| Check | Result |
|---|---|
| `analysistest` | PASS; with the `Wait:"sleeps"` expectation removed: FAIL `unexpected fact: sleeps` |
| `nosleep ./...` | 3 diagnostics (`lib.go:7`, `main.go:11` via the fact, `main.go:17`), none for test files, exit 3 |
| `nosleep -json ./...` | the same diagnostics as JSON keyed by package (`sample/app`, `sample/app [sample/app.test]`, `sample/lib`), exit 0 |
| `multi ./...` | the 3 plus 2 from `nilness`, exit 3 |
| `go vet -vettool`, run 1 (empty `GOCACHE`) | 74 tool runs (67 in `GOROOT` package directories, 2 in the module), each `TERM='dumb' /tmp/bin/nosleep -json $WORK/bNNN/vet.cfg`; exit 1, 3 diagnostics |
| run 2, nothing changed | 0 tool runs, the same 3 diagnostics, exit 1 |
| run 3, comment appended to `lib.go` | 1 tool run (`lib`); `app` not re-analyzed |
| run 4, `lib.Backoff` no longer sleeps | 2 tool runs (`lib`, `app`); only `main.go:17` left |
