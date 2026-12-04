set -u
cp -r /src /w && cd /w
export GOPROXY=off GOFLAGS=-mod=mod
echo "### go version"; go version
echo "### tls"; go run ./cmd/tls 2>&1
echo "### tls fips140=on"; GODEBUG=fips140=on go run ./cmd/tls 2>&1 | sed -n '1,12p'
echo "### regexp"; go run ./cmd/regexp 2>&1 | sed -n '1,12p'
echo "### httpsec"; go run ./cmd/httpsec 2>&1 | sed -n '1,14p'
echo "### zipint"; go run ./cmd/zipint 2>&1
go build -o /tmp/svc ./cmd/svc
echo "### svc o1"; /tmp/svc o1
(/tmp/svc o1srv &) ; sleep 1
echo "### svc o1cli"; /tmp/svc o1cli
echo "### svc o2 run1"; /tmp/svc o2
echo "### svc o2 run2"; /tmp/svc o2
echo "### svc o6"; /tmp/svc o6
echo "### svc o7"; /tmp/svc o7
echo "### transport.go drain consts"; grep -n "maxPostCloseRead" /usr/local/go/src/net/http/transport.go | head
echo "### api go1.27"; grep -nE "MaxHeaderValueCount|MLKEM1024|pkg crypto/mldsa, func" /usr/local/go/api/go1.27.txt | head -8
echo "### api go1.25 MkdirAll"; grep -n "Root) MkdirAll" /usr/local/go/api/go1.25.txt
echo "### maxFormSize"; grep -n "maxFormSize = " /usr/local/go/src/net/http/request.go
echo "### go doc Response Body"; go doc net/http.Response | grep -n -A6 "The response body is streamed"
echo "### go doc Shutdown"; go doc net/http.Server.Shutdown
echo "### go doc MaxBytesReader"; go doc net/http.MaxBytesReader