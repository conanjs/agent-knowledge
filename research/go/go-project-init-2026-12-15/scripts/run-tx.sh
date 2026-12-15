#!/bin/sh
# Part C: transactions and the read model against PostgreSQL 17.
# The container joins the internal Docker network pgo-net (no route outside);
# DATABASE_URL points at the pgo-postgres container. GOPROXY=off.
. /lab/scripts/lib.sh
export GOPROXY=off
mkdir -p /tmp/work
cp -r /lab/shop /tmp/work/shop && cd /tmp/work/shop

section "C1 explicit *sql.Tx vs transaction in context; facades vs one join"
run 'go run ./cmd/shopdemo'

section "C2 tests that need the database"
run 'go test -count=1 ./...'
echo "# two packages whose tests both reset the same database, run once with -v:"
run 'go test -count=1 -tags integration -v ./internal/inventory ./tests/integration'
echo "# ten runs each: default package parallelism, then -p 1"
run 'for i in 1 2 3 4 5 6 7 8 9 10; do go test -count=1 -tags integration ./internal/inventory ./tests/integration >/dev/null 2>&1 && echo pass || echo fail; done | sort | uniq -c'
run 'for i in 1 2 3 4 5 6 7 8 9 10; do go test -p 1 -count=1 -tags integration ./internal/inventory ./tests/integration >/dev/null 2>&1 && echo pass || echo fail; done | sort | uniq -c'
run 'nproc; go help build | grep -A3 "^	-p n"'

section "C3 coverage of a test package that lives outside the modules"
run 'go test -count=1 -cover ./tests/integration'
run 'go test -count=1 -coverpkg=./internal/... ./tests/integration'
