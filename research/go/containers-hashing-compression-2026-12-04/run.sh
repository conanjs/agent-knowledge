#!/bin/sh
# Run inside golang:1.27.4 with this folder mounted read-only at /lab, --network none.
cp -r /lab /tmp/work && cd /tmp/work
echo "== go version"; go version
echo "== go vet"; go vet ./... && echo "vet ok"
go build -o /tmp/stdlab . || exit 1
echo "== RUN 1 (GODEBUG unset)"; /tmp/stdlab
echo; echo "== RUN 2 (GODEBUG=zipinsecurepath=0,tarinsecurepath=0): archive section only"; GODEBUG=zipinsecurepath=0,tarinsecurepath=0 /tmp/stdlab | sed -n '/== archive/,$p'
echo; echo "== RUN 3: maphash values differ between processes"; /tmp/stdlab | grep 'this run'
echo "== go env (full)"; go env
