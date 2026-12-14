#!/bin/sh
# Network step: build the four lab tools from pinned module versions.
# Modules come from proxy.golang.org only (GOPROXY has no ",direct" fallback);
# checksums are checked against the default checksum database (GOSUMDB unchanged).
set -eu
export GOPROXY=https://proxy.golang.org
export GOBIN=/gobin
export GOFLAGS=-mod=mod
go version
go env GOPROXY GOSUMDB GOBIN
X=v0.0.0-20261201173642-769317750722
for t in \
  honnef.co/go/tools/cmd/staticcheck@2026.2.2 \
  github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 \
  golang.org/x/exp/cmd/gorelease@$X \
  golang.org/x/exp/cmd/apidiff@$X
do
  echo "== go install $t"
  go install "$t" 2>&1 | grep -v '^go: downloading' | sed 's/^/  /' || true
done
echo "== installed"
ls -1 /gobin
/gobin/staticcheck -version
/gobin/golangci-lint version
echo "== modules in the cache (path@version)"
cd /go/pkg/mod/cache/download && find . -name '*.zip' | sed 's|^\./||; s|/@v/|@|; s|\.zip$||' | sort
