#!/bin/sh
# Network step: fill the module cache (volume gsvc-modcache) from
# proxy.golang.org only, with no ",direct" fallback, and check every module
# against the default checksum database (GOSUMDB unchanged). It writes go.mod
# and go.sum of shop/ and of alt/configlibs/ back to the lab folder.
set -eu
export GOPROXY=https://proxy.golang.org
go version
go env GOPROXY GOSUMDB
for m in shop alt/configlibs; do
  echo "== go mod tidy in $m"
  rm -rf /tmp/m && cp -r "/lab/$m" /tmp/m && cd /tmp/m && go mod tidy
  cp go.mod go.sum "/lab/$m/"
  cat go.mod
done
echo "== modules in the cache (path@version)"
cd /go/pkg/mod/cache/download && find . -name '*.zip' | sed 's|^\./||; s|/@v/|@|; s|\.zip$||' | sort
echo "== size of the module cache"
du -sh /go/pkg/mod | cut -f1
