set -u
cd /
echo "### Response doc"; go doc net/http.Response | sed -n '/Body io.ReadCloser/,/ContentLength/p' | grep -v '^\s*$' | head -40
echo "### NewGCMWithRandomNonce"; go doc crypto/cipher.NewGCMWithRandomNonce
echo "### syntax maxHeight"; grep -n "maxHeight\b\|maxHeight =" /usr/local/go/src/regexp/syntax/parse.go | head -5
echo "### transport readLoop/writeLoop"; grep -n "go pconn.readLoop()\|go pconn.writeLoop()" /usr/local/go/src/net/http/transport.go
echo "### extract"; mkdir -p /e && cp /fix/extract/main.go /e/ && cd /e && go mod init ex >/dev/null 2>&1 && go vet . && go run .
echo "### httpsec full"; cp -r /src /w && cd /w && GOPROXY=off GOFLAGS=-mod=mod go run ./cmd/httpsec 2>&1 | sed -n '1,20p'