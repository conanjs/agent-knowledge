#!/bin/sh
# Part C: is a pure-Go build byte-for-byte the same from two directories? Offline.
set -u
. /lab/scripts/lib.sh
W=/tmp/work/repro
for d in a b; do
	mkdir -p $W/$d && cd $W/$d || exit 1
	printf 'module lab.example/repro\n\ngo 1.27.4\n' > go.mod
	printf 'package main\n\nimport "fmt"\n\nfunc main() { fmt.Println("same source, two folders") }\n' > main.go
done
section "versions"
go version
section "reproducible builds: the same module in two folders"
cd $W/a && run 'go build -o ../a-plain . && CGO_ENABLED=0 go build -trimpath -o ../a-trim .'
cd $W/b && run 'go build -o ../b-plain . && CGO_ENABLED=0 go build -trimpath -o ../b-trim .'
cd $W && run 'sha256sum a-plain b-plain a-trim b-trim | sed "s/  / /"'
run 'grep -c "/tmp/work/repro/a" a-plain a-trim'
run 'go version -m a-trim | grep -E "build\s+(-trimpath|CGO_ENABLED)"'
