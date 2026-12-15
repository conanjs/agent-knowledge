#!/bin/sh
# Review re-run of section B4 (2026-12-15): which test results does a change to
# internal/kernel invalidate? Offline (--network none, GOPROXY=off). The module
# cache was deleted after the lab, so github.com/lib/pq is not available: each
# copy of shop/ drops its blank driver imports and its require line, which
# changes no package that B4 looks at. Execution 1 starts with an empty build
# and test cache; execution 2 copies shop/ again into the same container, as a
# second run of run-service.sh did with the shared pgo-cache volume.
export GOPROXY=off GOFLAGS=-mod=mod
prep() {
  rm -rf /tmp/s && cp -r /lab/shop /tmp/s && cd /tmp/s
  rm -f go.sum
  printf 'module example.com/shop\n\ngo 1.27.4\n' > go.mod
  sed -i '/github.com\/lib\/pq/d' cmd/shopdemo/main.go internal/inventory/store_integration_test.go tests/integration/flow_test.go
}
# t LABEL: go test ./..., packages with tests only; "ran" replaces the time.
t() { echo "-- $1"; go test ./... 2>&1 | grep -E '^(ok|FAIL|---)' | sed 's|example.com/shop/||; s|\t[0-9.]*s$|\tran|'; }
go version
echo "== execution 1 (fresh copy, empty build and test cache)"
# sleep: go test does not cache a result whose opened files changed in the last seconds
prep; t "first run"; sleep 3; t "second run"
cp /lab/scripts/variants/format.go internal/kernel/; t "after adding Cents.String"; t "again"
echo "== execution 2 (fresh copy, same build and test cache)"
prep; sleep 3; t "first run"; t "second run"
cp /lab/scripts/variants/format.go internal/kernel/; t "after adding Cents.String"
