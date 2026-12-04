#!/bin/sh
# One-time setup WITH network: create both modules and download golang.org/x/tools v0.53.0
# into the gomodcache volume. Output: setup.txt
L=$(cd "$(dirname "$0")" && pwd)
docker run --rm -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod -v "$L":/src -w /src golang:1.27.4 sh -c '
set -x
cd /src/isnotexist
test -f go.mod || go mod init lab.example/isnotexist
go get golang.org/x/tools@v0.53.0
go mod tidy
cd /src/sample
test -f go.mod || go mod init lab.example/sample
' > "$L/setup.txt" 2>&1
echo "setup exit=$?" >> "$L/setup.txt"
