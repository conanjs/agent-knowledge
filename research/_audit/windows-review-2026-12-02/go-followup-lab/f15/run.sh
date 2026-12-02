set -e
go version
go mod init f15lab >/dev/null 2>&1 || true
echo "CGO_ENABLED=$(go env CGO_ENABLED)"
go build -o /tmp/plain . && echo "plain:" && (ldd /tmp/plain || true)
go build -tags netgo -o /tmp/netgo . && echo "netgo only:" && (ldd /tmp/netgo || true)
go build -tags netgo,osusergo -o /tmp/both . && echo "netgo,osusergo:" && (ldd /tmp/both || true)
CGO_ENABLED=0 go build -o /tmp/nocgo . && echo "CGO_ENABLED=0:" && (ldd /tmp/nocgo || true)
echo "run both:"; /tmp/both
go version -m /tmp/both | grep -E 'tags|CGO'