#!/bin/sh
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
run "go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 2>&1 | tail -2"
run "golangci-lint version"
run "golangci-lint linters 2>&1 | sed -n '1,12p'"
cd /src/sample
run "go vet ./..."
run "golangci-lint run ./..."
printf 'version: "2"\nlinters:\n  enable:\n    - errorlint\n' > .golangci.yml
run "cat .golangci.yml && golangci-lint run ./..."
