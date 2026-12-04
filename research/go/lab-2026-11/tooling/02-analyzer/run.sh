#!/bin/sh
# Runs the isnotexist analyzer four ways, with no network (needs setup.sh once). Output: out.txt
L=$(cd "$(dirname "$0")" && pwd)
{
echo "## host: $(uptime)"
docker run --rm --network none -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod -v "$L":/src -w /src golang:1.27.4 sh -c '
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit status $?]"; }
go version
cd /src/isnotexist
echo "### analyzer module (go.mod)"; cat go.mod
echo "### 1. analysistest"
run "go test ./..."
run "go test -count=1 -v -run TestAnalyzer ./... | head -5"
run "go build -o /src/bin/isnotexist ./cmd/isnotexist"
run "/src/bin/isnotexist -h 2>&1 | head -40"
cd /src/sample
echo "### sample module (go.mod)"; cat go.mod
run "go run ."
run "go vet ./..."
echo "### 2. singlechecker, whole-program mode"
run "/src/bin/isnotexist ./..."
run "/src/bin/isnotexist -test=false ./..."
run "GOOS=windows /src/bin/isnotexist ./..."
run "/src/bin/isnotexist -diff ./..."
run "/src/bin/isnotexist -fix -diff ./... | grep -E \"^(---|\\+\\+\\+) \""
echo "### 3. through go vet (package-at-a-time, unitchecker protocol)"
run "go vet -vettool=/src/bin/isnotexist ./..."
run "GOOS=windows go vet -vettool=/src/bin/isnotexist ./..."
run "go vet -vettool=/src/bin/isnotexist -json ./... 2>&1 | head -30"
echo "### 4. through go fix (same binary as -fixtool)"
run "go fix -fixtool=/src/bin/isnotexist -diff ./..."
run "go vet -vettool=/src/bin/isnotexist -fix -diff ./..."
'
echo "## host: $(uptime)"
} > "$L/out.txt" 2>&1
