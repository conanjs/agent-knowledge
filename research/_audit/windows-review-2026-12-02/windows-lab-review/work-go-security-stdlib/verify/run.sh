#!/bin/sh
set -e
export GOTOOLCHAIN=local GOFLAGS=-mod=mod CGO_ENABLED=0
cd /w
go version
go vet ./...
go build -o /tmp/v .
echo "== tls (default)"; /tmp/v tls
echo "== tls (fips140=on)"; GODEBUG=fips140=on /tmp/v tls
echo "== httpsec"; /tmp/v httpsec
echo "== zip"; /tmp/v zip
echo "== o1 (run 1)"; /tmp/v o1
echo "== o1 (run 2)"; /tmp/v o1
echo "== o1cli (run 1)"; /tmp/v o1cli
echo "== o1cli (run 2)"; /tmp/v o1cli
echo "== o7 (run 1)"; /tmp/v o7
echo "== o7 (run 2)"; /tmp/v o7
echo "== regexp"; /tmp/v regexp
echo "== sources"
go doc net/http.Server.Shutdown | sed -n '1,40p' | grep -n -i -E 'immediately return|waits instead|exit' || true
go doc net/http.MaxBytesReader
go doc net/http.Response | grep -n -i -E 'drain|conservative|read to completion|reuse|keep-alive' || true
go doc crypto/cipher.NewGCMWithRandomNonce
go doc crypto/cipher | grep -n '2^32' || true
go doc os.Root.MkdirAll
grep -n -E 'maxPostCloseRead(Bytes|Time) *=|tryDrain :=|go pconn.readLoop\(\)|go pconn.writeLoop\(\)|DefaultMaxIdleConnsPerHost = ' /usr/local/go/src/net/http/transport.go
grep -n -E 'maxFormSize = int64|POST too large' /usr/local/go/src/net/http/request.go
grep -n 'Root) MkdirAll' /usr/local/go/api/go1.25.txt || true
grep -n -E 'DefaultMaxHeaderValueCount|MaxHeaderValueCount' /usr/local/go/api/go1.27.txt || true
grep -n -E 'maxHeight *=|ErrNestingDepth|ErrMissingParen' /usr/local/go/src/regexp/syntax/parse.go | head
