#!/bin/bash
# Run one lab example in the Go 1.27.4 container, the way go/lab-setup.md describes.
# usage: ./run.sh <example-dir> [command] [docker-args...]
#   command defaults to 'go run .'; the output (with a header) goes to <example-dir>/out.txt
#   set APPEND=1 to append to out.txt instead of replacing it.
set -u
dir=$1
cmd=${2:-go run .}
shift; [ $# -gt 0 ] && shift
lab=$(cd "$(dirname "$0")" && pwd)
cd "$lab/$dir" || exit 1
out=out.txt
[ "${APPEND:-0}" = 1 ] || : > "$out"
{
  echo "### $(date -u +%Y-%m-%dT%H:%M:%SZ) host uptime:$(uptime | sed 's/.*load average[s]*://')"
  echo "### cmd: $cmd   extra docker args: $*"
} >> "$out"
docker run --rm --network none \
  -v gocache:/root/.cache/go-build -v gomodcache:/go/pkg/mod \
  -v "$lab/proxy":/proxy:ro -v "$PWD":/src -w /src \
  -e GOPROXY=file:///proxy -e GOSUMDB=off -e GOFLAGS=-mod=mod \
  "$@" golang:1.27.4 \
  sh -c "test -f go.mod || go mod init lab >/dev/null 2>&1; echo \"### \$(go version); go line: \$(grep '^go ' go.mod)\"; $cmd" >> "$out" 2>&1
echo "### exit status: $?" >> "$out"
cat "$out"
