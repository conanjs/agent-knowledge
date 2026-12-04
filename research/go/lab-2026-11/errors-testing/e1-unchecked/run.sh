#!/bin/sh
# Runs inside golang:1.27.4 at /src (network on: installs pinned errcheck and staticcheck).
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
rm -f go.mod go.sum
go mod init lab >/dev/null 2>&1
run go version
run cat go.mod
run go run .
run go vet ./...
run go install github.com/kisielk/errcheck@v1.30.0
run go install honnef.co/go/tools/cmd/staticcheck@v0.8.2
run errcheck -version
run errcheck ./...
run errcheck -blank ./...
run staticcheck -version
run staticcheck ./...
