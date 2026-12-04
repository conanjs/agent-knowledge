#!/bin/sh
# Runs inside golang:1.27.4, --network none, with this folder mounted read-only
# at /rerun. $1 = smoke | main.
cp -r /rerun/fipsmem /tmp/work && cd /tmp/work
echo "== go version"; go version
echo "== uname -r (kernel of the Docker VM)"; uname -r
echo "== page size"; getconf PAGESIZE
echo "== GOROOT/lib/fips140"; ls "$(go env GOROOT)/lib/fips140"
echo "== go vet"; go vet ./... && echo "vet ok"
[ "$1" = smoke ] && { echo "== smoke: GOFIPS140=off build and one run"; go build -o /tmp/fm-off . && /tmp/fm-off; exit 0; }
for v in off latest v1.0.0 v1.26.0; do
  echo "== build GOFIPS140=$v"
  GOFIPS140=$v go build -o /tmp/fm-$v . && echo "  build ok"
  go version -m /tmp/fm-$v | grep -E 'GOFIPS140|DefaultGODEBUG' | sed 's/^/  go version -m: /'
  echo "  drbg.memory symbol (go tool nm -size):"; go tool nm -size /tmp/fm-$v | grep 'drbg\.memory' | sed 's/^/  /' || echo "  (none)"
done
for v in off latest v1.0.0 v1.26.0; do
  line=$(go tool nm -size /tmp/fm-$v | grep ' drbg\.memory$\|/drbg\.memory$' | head -1)
  A=$(echo "$line" | awk '{print $1}'); S=$(echo "$line" | awk '{print $2}')
  for g in "" fips140=off fips140=on; do
    echo "== RUN GOFIPS140=$v GODEBUG=$g DRBG_ADDR=$A DRBG_SIZE=$S"
    GODEBUG=$g DRBG_ADDR=$A DRBG_SIZE=$S /tmp/fm-$v; echo "  exit=$?"
  done
done
echo "== done"
