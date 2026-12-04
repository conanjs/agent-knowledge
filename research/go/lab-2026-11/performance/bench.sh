#!/bin/sh
# usage: ./bench.sh <example-dir> <bench-regexp> <outfile> [extra go test flags]
# One timing run at a time: host uptime before and after, -count 10, output kept for benchstat.
dir=$1; re=$2; out=$3; shift 3
cd "$dir" || exit 1
{
  echo "# host uptime before: $(uptime)"
  docker run --rm --network none -v gocache:/root/.cache/go-build -v "$PWD":/src -w /src golang:1.27.4 \
    sh -c "test -f go.mod || go mod init lab >/dev/null 2>&1; go test -run '^\$' -bench '$re' -benchmem -count 10 $* ." 2>&1
  echo "# host uptime after: $(uptime)"
} > "$out"
