#!/bin/sh
# gofmt as a CI gate: exit statuses of gofmt -l / -d, the test -z gate, a parse error, and goimports v0.53.0.
# Works on a copy (/work) inside the container, so the files here stay unformatted. Output: out.txt
L=$(cd "$(dirname "$0")" && pwd)
{
echo "### part 1: no network"
docker run --rm --network none -v gocache:/root/.cache/go-build -v "$L":/src:ro golang:1.27.4 sh -c '
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit status $?]"; }
go version
mkdir -p /work && cp -r /src/mod /src/parseerr /work/ && cd /work/mod
go mod init lab.example/fmtlab >/dev/null 2>&1; cat go.mod
run "go build ./... && go vet ./..."
run "gofmt -l ."
run "test -z \"\$(gofmt -l .)\""
run "gofmt -d bad.go"
echo "### parse error (directory ../parseerr)"
run "gofmt -l ../parseerr"
run "test -z \"\$(gofmt -l ../parseerr)\""
run "out=\$(gofmt -l ../parseerr 2>&1) && test -z \"\$out\""
echo "### go fmt rewrites in place (on the copy)"
run "go fmt ./..."
run "gofmt -l . ; test -z \"\$(gofmt -l .)\""
'
echo "### part 2: goimports v0.53.0 (this run uses the module proxy)"
docker run --rm -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod -v "$L":/src:ro golang:1.27.4 sh -c '
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit status $?]"; }
mkdir -p /work && cp -r /src/mod /work/ && cd /work/mod && go mod init lab.example/fmtlab >/dev/null 2>&1
run "gofmt -l internal"
run "go run golang.org/x/tools/cmd/goimports@v0.53.0 -l ."
run "go run golang.org/x/tools/cmd/goimports@v0.53.0 -d internal/greet/greet.go"
'
} > "$L/out.txt" 2>&1
