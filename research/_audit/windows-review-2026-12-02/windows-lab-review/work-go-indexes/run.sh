#!/bin/sh
# Lab for the go-indexes review (learning-path stage 1, 9, 10, 14 claims). Runs in golang:1.27.4.
set -u
cd /work
go version

echo "== T1 gofmt gate on a file with a parse error (stage 14 self-check)"
rm -rf /tmp/t1 && mkdir -p /tmp/t1 && cd /tmp/t1
printf 'package p\n\nfunc f( {\n}\n' > bad.go
gofmt -l . ; echo "gofmt -l exit=$?"
test -z "$(gofmt -l .)"; echo "test -z \"\$(gofmt -l .)\" exit=$?"
out=$(gofmt -l . 2>&1) && test -z "$out"; echo "fixed gate exit=$?"
cd /work

echo "== T2 wrapped io.EOF and io.ReadAll (stage 14 self-check)"
cd /work/t2 && go run . ; cd /work

echo "== T3 gzip Close error deferred away (stage 14 exercise)"
cd /work/t3 && go run . ; cd /work

echo "== T5 1 MiB response closed unread (stage 14 exercise)"
cd /work/t5 && go run . ; cd /work

echo "== T7 GOTOOLCHAIN=local with go 1.28 (stage 1 self-check)"
rm -rf /tmp/t7 && mkdir -p /tmp/t7 && cd /tmp/t7
printf 'module m\n\ngo 1.28\n' > go.mod
printf 'package main\nfunc main(){}\n' > main.go
GOTOOLCHAIN=local go build . ; echo "exit=$?"
cd /work

echo "== T8 regexp \$1x versus \${1}x (stage 10 suggestion)"
cd /work/t8 && go run . ; cd /work

echo "== T4 shared counter, -cpu 1,8 (stage 14 exercise; timing not compared)"
nproc
cd /work/t4 && go test -run '^$' -bench . -cpu 1,8 -count 3 -benchtime 200ms ; cd /work
