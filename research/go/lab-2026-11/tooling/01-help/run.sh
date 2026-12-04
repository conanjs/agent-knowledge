#!/bin/sh
# Captures the go command's own help texts in the Go 1.27.4 lab (no network).
# Usage: sh run.sh   (from any directory)
L=$(cd "$(dirname "$0")" && pwd)
docker run --rm --network none -v gocache:/root/.cache/go-build -v "$L":/src -w /src golang:1.27.4 sh -c '
go version > go-version.txt
go help vet > go-help-vet.txt 2>&1
go tool vet help > go-tool-vet-help.txt 2>&1
go help test > go-help-test.txt 2>&1
go help build > go-help-build.txt 2>&1
go help mod > go-help-mod.txt 2>&1
go help mod tidy > go-help-mod-tidy.txt 2>&1
go help mod verify > go-help-mod-verify.txt 2>&1
go help generate > go-help-generate.txt 2>&1
go help buildconstraint > go-help-buildconstraint.txt 2>&1
go help fix > go-help-fix.txt 2>&1
go tool fix help > go-tool-fix-help.txt 2>&1
go help get > go-help-get.txt 2>&1
go help tool > go-help-tool.txt 2>&1
go help version > go-help-version.txt 2>&1
go help environment > go-help-environment.txt 2>&1
go help testflag > go-help-testflag.txt 2>&1
go env GOTOOLCHAIN GOFLAGS CGO_ENABLED GOOS GOARCH GOVCS > go-env.txt
for t in git file ldd readelf strings objdump nm; do printf "%s: " "$t"; command -v "$t" || echo "(not installed)"; done > which.txt
git --version >> which.txt 2>&1
'
