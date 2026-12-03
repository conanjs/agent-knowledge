#!/bin/sh
# Run inside golang:1.27.4 with this folder mounted read-only at /lab, --network none.
cd /tmp && cp -r /lab work && cd work
echo "== go version"; go version
echo "== GOROOT/lib/fips140"; ls -l "$(go env GOROOT)/lib/fips140"; for f in certified inprocess v1.0.0; do printf '%s.txt: ' $f; cat "$(go env GOROOT)/lib/fips140/$f.txt"; done
echo "== go vet"; go vet ./... && echo "vet ok"
for v in off latest v1.0.0 v1.26.0 inprocess certified v9.9.9; do
  echo "== build GOFIPS140=$v"
  if GOFIPS140=$v go build -o /tmp/fips-$v . ; then
    echo "  build ok"; go version -m /tmp/fips-$v | grep -E 'GOFIPS140|DefaultGODEBUG' | sed 's/^/  go version -m: /'
    /tmp/fips-$v short
  else echo "  build FAILED (exit $?)"; fi
done
echo "== BSS and the largest symbols: v1.0.0 vs v1.26.0"
for v in v1.0.0 v1.26.0; do echo "-- $v"; go tool nm -size -sort size /tmp/fips-$v | head -3; done
for v in off latest; do
  for g in "" fips140=on fips140=only; do
    echo "== RUN build GOFIPS140=$v GODEBUG=$g"; GODEBUG=$g /tmp/fips-$v
  done
done
echo "== RUN build GOFIPS140=v1.26.0 GODEBUG=fips140=only"; GODEBUG=fips140=only /tmp/fips-v1.26.0
echo "== RUN build GOFIPS140=latest GODEBUG=fips140=off (explicit)"; GODEBUG=fips140=off /tmp/fips-latest short
echo "== go test with GOFIPS140=latest (a tiny test)"; GOFIPS140=latest go test -run TestMode -v . 2>&1 | tail -4
echo "== unsupported platforms"
for p in windows/386 openbsd/amd64 js/wasm wasip1/wasm aix/ppc64 windows/amd64; do
  echo "-- GOOS/GOARCH=$p GOFIPS140=latest go build"; GOOS=${p%/*} GOARCH=${p#*/} GOFIPS140=latest go build -o /dev/null . 2>&1 | head -3; echo "   exit=$?"
done
echo "== GOEXPERIMENT=boringcrypto with GOFIPS140=latest"; GOEXPERIMENT=boringcrypto GOFIPS140=latest go build -o /tmp/boring . > /tmp/o 2>&1; rc=$?; head -5 /tmp/o; echo "exit=$rc"
echo "== GOEXPERIMENT=boringcrypto, GOFIPS140 unset, run with GODEBUG=fips140=on"; GOEXPERIMENT=boringcrypto go build -o /tmp/boring2 . && GODEBUG=fips140=on /tmp/boring2 short 2>&1 | head -5
echo "== go env (full)"; go env
