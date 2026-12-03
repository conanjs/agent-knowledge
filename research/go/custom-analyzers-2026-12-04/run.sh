#!/bin/sh
# Run inside golang:1.27.4 with this folder mounted read-only at /lab and the
# module cache volume c2-gomodcache at /go/pkg/mod. Needs the module proxy.
cp -r /lab /tmp/work
echo "== go version"; go version
echo "== analyzer module: go mod tidy, go.sum, go vet, go test"
cd /tmp/work/analyzer
go mod tidy && echo "tidy ok"; echo "-- go.sum"; cat go.sum
go vet ./... && echo "vet ok"
go test -v ./nosleep 2>&1 | tail -5
echo "-- analysistest with the fact expectation removed from testdata/src/a/a.go"
sed -i 's#{ // want Wait:"sleeps"#{#' nosleep/testdata/src/a/a.go
go test ./nosleep 2>&1 | grep -v '^\s*$' | head -4
cp /lab/analyzer/nosleep/testdata/src/a/a.go nosleep/testdata/src/a/a.go
echo "== install the drivers"
GOBIN=/tmp/bin go install ./cmd/nosleep ./cmd/multi && ls /tmp/bin
echo "== nosleep -help (first lines)"; /tmp/bin/nosleep -help 2>&1 | head -12
cd /tmp/work/sample
echo "== STEP A: standalone singlechecker"; /tmp/bin/nosleep ./...; echo "exit=$?"
echo "== STEP B: -json"; /tmp/bin/nosleep -json ./... ; echo "exit=$?"
echo "== STEP C: multichecker (nosleep + nilness)"; /tmp/bin/multi ./...; echo "exit=$?"
vetrun() { # $1 = label
  go vet -x -vettool=/tmp/bin/nosleep ./... > /tmp/$1.txt 2>&1; echo "exit=$?"
  echo "tool invocations: $(grep -c "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt) (GOROOT packages: $(grep -B2 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | grep -c '^cd /usr/local/go/src'), module packages: $(grep -B2 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | grep -c '^cd /tmp/work/sample'))"
  echo "module packages analyzed:"; grep -B2 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | grep '^cd /tmp/work/sample' | sed 's/^/  /'
  echo "first tool line:"; grep -m1 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | sed 's/^/  /'
  echo "diagnostics:"; grep '\.go:[0-9]*:[0-9]*: ' /tmp/$1.txt | sed 's/^/  /'
}
export GOCACHE=/tmp/gocache; rm -rf $GOCACHE
echo "== STEP D: go vet -x -vettool, run 1 (empty GOCACHE)"; vetrun vet1
echo "== STEP E: run 2, nothing changed"; vetrun vet2
echo "== STEP F: run 3, a comment appended to lib/lib.go"; echo "// touched" >> lib/lib.go; vetrun vet3
echo "== STEP G: run 4, lib.Backoff no longer sleeps (its fact changes)"; sed -i 's#func Backoff() { time.Sleep(10 \* time.Millisecond) }#func Backoff() {}#' lib/lib.go; grep -n Backoff lib/lib.go; vetrun vet4
echo "== go env (full)"; go env
