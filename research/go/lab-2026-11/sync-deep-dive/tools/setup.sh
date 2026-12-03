#!/usr/bin/env bash
# Module set-up and a compile check (go vet) of every example. Writes setup.txt in the lab root.
L=$(cd "$(dirname "$0")/.." && pwd)
OUT=$L/setup.txt
: > $OUT
for d in a-counter b-readmostly b2-rw-crossover c-config d-starvation e-hold-io e2-rlock-writer f-deadlock g-broadcast i-chan-buffer k-profile l-defer m-chan-race states atomics-asm syncmap-experiment; do
  echo "== $d" >> $OUT
  docker run --rm --network none -v gocache:/root/.cache/go-build -v $L/$d:/src -w /src golang:1.27.4 \
    sh -c 'test -f go.mod || go mod init lab >/dev/null 2>&1; grep "^go " go.mod; go vet ./... 2>&1' >> $OUT 2>&1
done
for d in h-tiny-tasks:golang.org/x/sync@v0.25.0 j-rate:golang.org/x/time@v0.16.0; do
  dir=${d%%:*}; mod=${d#*:}
  echo "== $dir ($mod)" >> $OUT
  docker run --rm -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod -v $L/$dir:/src -w /src golang:1.27.4 \
    sh -c "test -f go.mod || go mod init lab >/dev/null 2>&1; go get $mod 2>&1; grep '^go ' go.mod; go vet ./... 2>&1; cat go.mod" >> $OUT 2>&1
done
echo "== done" >> $OUT
