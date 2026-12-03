#!/bin/sh
# Run inside golang:1.27.4 with this folder mounted read-only at /lab.
set -e
echo "== go version"; go version
echo "== go env (selected)"; go env GOVERSION GOOS GOARCH GOROOT GOFLAGS GOTOOLCHAIN CGO_ENABLED
cp -r /lab /tmp/work && cd /tmp/work
echo "== go vet"; go vet ./... && echo "vet ok"
echo "== go run ."; go run .
echo "== curl against server/ on 127.0.0.1:8080"
go build -o /tmp/server ./server && /tmp/server & 
for i in 1 2 3 4 5 6 7 8 9 10; do curl -s -o /dev/null http://127.0.0.1:8080/x && break; sleep 1; done
c() { printf '%s -> ' "$*"; curl -s -w ' [%{http_code}]\n' "$@" | tr -d '\n'; echo; }
c -X POST -H 'Sec-Fetch-Site: cross-site' http://127.0.0.1:8080/x
c -X POST -H 'Sec-Fetch-Site: same-origin' http://127.0.0.1:8080/x
c -X POST -H 'Origin: https://evil.example' http://127.0.0.1:8080/x
c -X POST -H 'Sec-Fetch-Site: cross-site' -H 'Origin: https://partner.example' http://127.0.0.1:8080/x
c -X POST -H 'Sec-Fetch-Site: cross-site' http://127.0.0.1:8080/hooks/42
c -X GET -H 'Sec-Fetch-Site: cross-site' http://127.0.0.1:8080/x
kill %1 2>/dev/null || true
echo "== go env (full)"; go env
