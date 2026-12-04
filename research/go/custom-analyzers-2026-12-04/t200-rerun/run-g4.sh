#!/bin/sh
# Runs inside golang:1.27.4, --network none, GOPROXY=off, with the original lab
# folder mounted read-only at /lab (so /lab/t200-rerun is this folder) and the
# module cache volume c2-gomodcache read-only at /go/pkg/mod. $1 = smoke | main.
export GOPROXY=off GOFLAGS=-mod=readonly
cp -r /lab /tmp/work && rm -rf /tmp/work/t200-rerun
echo "== go version"; go version
echo "== go env GOPROXY GOFLAGS GOMODCACHE"; go env GOPROXY GOFLAGS GOMODCACHE
cd /tmp/work/analyzer
echo "== go list -m golang.org/x/tools (analyzer module, offline)"; go list -m golang.org/x/tools
echo "== install the driver (offline, from c2-gomodcache)"
GOBIN=/tmp/bin go install ./cmd/nosleep && ls /tmp/bin
cd /tmp/work/sample
export GOCACHE=/tmp/gocache; rm -rf $GOCACHE
# vetrun <label> [gocachehash]: go vet -x with an action graph; the original lab's counting lines, then
# the vet actions of the module's packages from the action graph.
vetrun() {
  if [ "$2" = hash ]; then
    GODEBUG=gocachehash=1 go vet -x -debug-actiongraph=/tmp/$1.actiongraph.json -vettool=/tmp/bin/nosleep ./... > /tmp/$1.txt 2>&1; echo "exit=$?"
  else
    go vet -x -debug-actiongraph=/tmp/$1.actiongraph.json -vettool=/tmp/bin/nosleep ./... > /tmp/$1.txt 2>&1; echo "exit=$?"
  fi
  echo "tool invocations: $(grep -c "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt) (GOROOT packages: $(grep -B2 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | grep -c '^cd /usr/local/go/src'), module packages: $(grep -B2 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | grep -c '^cd /tmp/work/sample'))"
  echo "module packages analyzed:"; grep -B2 "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | grep '^cd /tmp/work/sample' | sed 's/^/  /'
  echo "tool lines (all):"; grep "/tmp/bin/nosleep.*vet.cfg" /tmp/$1.txt | sed 's/^/  /' | head -100
  echo "diagnostics:"; grep '\.go:[0-9]*:[0-9]*: ' /tmp/$1.txt | sed 's/^/  /'
  echo "size of -x output: $(wc -l < /tmp/$1.txt) lines; action graph: $(wc -c < /tmp/$1.actiongraph.json) bytes"
}
if [ "$1" = smoke ]; then
  echo "== smoke: run 1 with an action graph"; vetrun smoke1
  echo "-- action graph: the first vet action of sample/lib, raw JSON"
  tr -d '\n' < /tmp/smoke1.actiongraph.json | sed 's/},{/},\n{/g' | grep '"Mode": *"vet"' | grep 'sample/lib' | head -2
  echo "-- action graph: keys of one action"; tr -d '\n' < /tmp/smoke1.actiongraph.json | sed 's/},{/},\n{/g' | sed -n 2p
  echo "== smoke: run 2 with GODEBUG=gocachehash=1 (lines that mention vet)"; vetrun smoke2 hash
  grep -n -i 'vet' /tmp/smoke2.txt | grep -i 'hash' | head -40
  exit 0
fi
[ "$1" = main ] || { echo "unknown stage: $1"; exit 2; }
mkdir -p /tmp/agsum && cp /lab/t200-rerun/agsum/* /tmp/agsum/ && (cd /tmp/agsum && go build -o /tmp/bin/agsum .) && echo "agsum built"
# after <label>: copy the raw files out, then print the vet hash inputs and actions of the module's packages.
after() {
  cp /tmp/$1.txt /tmp/$1.actiongraph.json /vetout/
  echo "-- GODEBUG=gocachehash=1 lines of the vet actions of sample/lib and sample/app (raw: out/vet/$1.txt):"
  grep -n 'HASH\[vet sample/' /tmp/$1.txt | sed 's/^/  /'
  echo "-- action graph, vet actions of sample/* (raw: out/vet/$1.actiongraph.json):"; /tmp/bin/agsum /tmp/$1.actiongraph.json sample/
}
echo "== STEP D: go vet -x -vettool, run 1 (empty GOCACHE)"; vetrun vet1 hash; after vet1
echo "== STEP E: run 2, nothing changed"; vetrun vet2 hash; after vet2
echo "== STEP F: run 3, a comment appended to lib/lib.go"; echo "// touched" >> lib/lib.go; tail -2 lib/lib.go; vetrun vet3 hash; after vet3
echo "== STEP G: run 4, lib.Backoff no longer sleeps (its fact changes)"; sed -i 's#func Backoff() { time.Sleep(10 \* time.Millisecond) }#func Backoff() {}#' lib/lib.go; grep -n Backoff lib/lib.go; vetrun vet4 hash; after vet4
echo "== done"
