#!/bin/sh
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
rm -f go.mod go.sum
go mod init lab >/dev/null 2>&1
run go version
run cat go.mod
run go run .
run go vet .
run staticcheck .
run go vet ./ptr
run go test ./ptr
run go build ./astype
run "go tool vet help errorsas | head -12"
