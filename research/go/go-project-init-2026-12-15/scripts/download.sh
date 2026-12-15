#!/bin/sh
# Network step: fill the module cache (volume pgo-modcache) from proxy.golang.org only,
# and keep the checksum database's verified tree state (volume pgo-sumdb at
# /go/pkg/sumdb), so the offline parts can verify with the default GOSUMDB.
# GOPROXY has no ",direct" fallback; checksums are checked against the default
# checksum database (GOSUMDB unchanged). Toolchains are modules too
# (golang.org/toolchain), so GOTOOLCHAIN=<version> downloads them the same way.
set -eu
export GOPROXY=https://proxy.golang.org
go version
go env GOPROXY GOSUMDB GOTOOLCHAIN
echo "== lab module example.com/shop: go mod tidy (writes go.sum)"
cp -r /shop-src /tmp/shop && cd /tmp/shop && go mod tidy && cp go.sum /shop-src/go.sum && cat go.sum
echo "== tool for part A: stringer"
mkdir /tmp/t && cd /tmp/t && go mod init example.com/t && go get -tool golang.org/x/tools/cmd/stringer@v0.53.0
echo "== toolchains for part A"
cd /tmp && for v in go1.26.0 go1.26.12 go1.27.0; do GOTOOLCHAIN=$v go version; done
echo "== modules in the cache (path@version)"
cd /go/pkg/mod/cache/download && find . -name '*.zip' | sed 's|^\./||; s|/@v/|@|; s|\.zip$||' | sort
echo "== size of the module cache"
du -sh /go/pkg/mod
