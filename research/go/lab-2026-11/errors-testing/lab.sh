#!/bin/sh
# Host-side runner: lab.sh <folder> [net]
# Runs <folder>/run.sh inside golang:1.27.4 and writes <folder>/out.txt.
set -u
dir=$1
mode=${2:-offline}
cd "$(dirname "$0")/$dir" || exit 1
{
  echo "## host: Apple M2, 8 cores, macOS host, Linux arm64 container (OrbStack); image golang:1.27.4 ($(docker image inspect golang:1.27.4 --format '{{index .RepoDigests 0}}'))"
  echo "## date: $(date -u +%Y-%m-%dT%H:%M:%SZ)  load: $(uptime | sed 's/.*load averages*: //')"
  echo "## mode: $mode"
} > out.txt
if [ "$mode" = net ]; then
  docker run --rm -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod -v gobin-bp:/go/bin \
    -v "$PWD":/src -w /src golang:1.27.4 sh run.sh >> out.txt 2>&1
else
  docker run --rm --network none -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod -v gobin-bp:/go/bin:ro \
    -v "$PWD":/src -w /src golang:1.27.4 sh run.sh >> out.txt 2>&1
fi
echo "## docker exit: $?" >> out.txt
