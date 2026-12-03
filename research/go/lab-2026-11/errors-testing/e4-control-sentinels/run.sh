#!/bin/sh
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
rm -f go.mod go.sum
go mod init lab >/dev/null 2>&1
run go version
run cat go.mod
run go run .
run go vet ./...
# Where the Go 1.27.4 standard library compares these sentinels with ==
run "grep -n 'err == EOF\|er != EOF\|err == io.EOF\|s.err == io.EOF' /usr/local/go/src/io/io.go /usr/local/go/src/bufio/scan.go | head -20"
run "grep -n 'SkipDir\|SkipAll' /usr/local/go/src/io/fs/walk.go"
run "grep -n 'ErrAbortHandler' /usr/local/go/src/net/http/server.go"
