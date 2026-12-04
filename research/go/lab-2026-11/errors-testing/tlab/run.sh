#!/bin/sh
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
run go version
run go get github.com/google/go-cmp@v0.7.0
run go mod tidy
run "go vet ./..."
echo "===== T1 helper"
run "go test -count=1 ./helper"
echo "===== T2 go-cmp"
run "go test -count=1 -v ./deq"
echo "===== T3 golden"
run "go list ./..."
run "go test -count=1 ./golden"
run "go test -count=1 ./golden -update && cat golden/testdata/TestRender.golden"
run "go test -count=1 ./golden"
run "sed -i 's/%-8s %3d/%-8s %4d/' golden/render.go && go test -count=1 ./golden; sed -i 's/%-8s %4d/%-8s %3d/' golden/render.go"
echo "===== T4 shuffle"
run "go test -count=1 -v ./shuffle 2>&1 | grep -E '^(---|ok|FAIL|PASS)'"
for s in 1 2 3 4 5 6; do run "go test -count=1 -shuffle=$s ./shuffle 2>&1 | grep -E '^(-test.shuffle|ok|FAIL)|want 1'"; done
echo "===== T5 integration coverage"
run "go build -cover -o /tmp/app ./cover && rm -rf /tmp/cov && mkdir /tmp/cov && GOCOVERDIR=/tmp/cov /tmp/app 5 -3 && ls /tmp/cov | wc -l && go tool covdata percent -i=/tmp/cov && go tool covdata func -i=/tmp/cov"
run "GOCOVERDIR=/tmp/cov /tmp/app 0 >/dev/null && go tool covdata percent -i=/tmp/cov"
run "/tmp/app 1"
echo "===== T6 iotest"
run "go test -count=1 -v ./iotestlab 2>&1 | grep -v '^=== RUN'"
echo "===== T7 short"
run "go test -count=1 -short -v ./short 2>&1 | grep -E -- '--- |SKIP|ok'"
run "go test -count=1 -v ./short 2>&1 | grep -E -- '--- |ok'"
