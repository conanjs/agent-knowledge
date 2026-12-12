# Go 1.27.4 expansion lab (2026-12-12)

Offline verification lab (`--network none`) run in `golang:1.27.4` (`linux/amd64`) for the Go expansion docs added on 2026-12-12:

- `main.go` — nil vs empty slices & defensive copy, `slog.LevelVar`/`LogValuer`/`LogAttrs`/`NewMultiHandler`, `runtime/metrics`, `runtime/trace.FlightRecorder`, `ast.IsGenerated` & `go/format.Source`, `http.RoundTripper` + `httptrace` + `httputil.ReverseProxy` (`Rewrite` vs deprecated `Director` against header-stripping and XFF spoofing), and `//go:embed` vs `//go:embed all:`.
- `doclab/` — `gofmt -d` doc-comment normalization, `go doc -short` / `-u`, testable `Example` (`Output:`, `Unordered output:`, compile-only), `export_test.go`, `testing/synctest`, and `t.Setenv`/`t.Chdir` + `t.Parallel()` panic checks.
- `genlab/` — `go generate -x` variable expansion (`$GOPACKAGE`, `$GOFILE`, `$GOOS`, `$GOARCH`) and literal non-shell argument passing (`*.go > out.txt`).
- `run.sh` — runs all checks offline inside `golang:1.27.4` and writes `out/run.txt`.

Reproduce:
```console
docker run --rm --network none -v "$PWD":/src -w /src golang:1.27.4 sh run.sh
```
