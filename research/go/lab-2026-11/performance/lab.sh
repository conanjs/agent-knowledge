#!/bin/sh
# usage: ./lab.sh <example-dir> '<command run inside golang:1.27.4>' [outfile]
# Appends the command and its output to <example-dir>/<outfile> (default out.txt).
dir=$1; cmd=$2; out=${3:-out.txt}
cd "$dir" || exit 1
{
  echo "\$ $cmd"
  docker run --rm --network none -v gocache:/root/.cache/go-build -v "$PWD":/src -w /src golang:1.27.4 \
    sh -c "test -f go.mod || go mod init lab >/dev/null 2>&1; $cmd" 2>&1
  echo
} >> "$out"
