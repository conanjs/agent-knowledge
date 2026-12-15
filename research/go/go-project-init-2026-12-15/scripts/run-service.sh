#!/bin/sh
# Part B: one service, many internal modules (module example.com/shop).
# Offline (--network none, GOPROXY=off); no database needed. Each experiment
# changes a fresh copy of /lab/shop under /tmp/work and is undone after.
. /lab/scripts/lib.sh
export GOPROXY=off
V=/lab/scripts/variants
mkdir -p /tmp/work
cp -r /lab/shop /tmp/work/shop && cd /tmp/work/shop

# internal imports only: "pkg -> dep dep", module prefix cut
imports() {
  go list -f '{{.ImportPath}}{{range .Imports}} {{.}}{{end}}' ./... |
    awk '{ out=$1; sep=" ->"; for (i=2;i<=NF;i++) if ($i ~ /^example.com\/shop\//) { out=out sep " " $i; sep="" } print out }' |
    sed 's|example.com/shop/||g'
}

section "B0 the base layout builds; who imports whom inside the module"
run 'find . -type f | grep -v "/testdata/" | sort'
run go build ./...
run go vet ./...
imports

section "B1 import cycle: orders imports inventory, inventory imports orders"
cp $V/cycle_orders.go internal/orders/
cp $V/cycle_inventory.go internal/inventory/
run go build ./...
run go vet ./internal/orders
run 'go list -e -f "{{.ImportPath}} {{if .Error}}{{.Error}}{{end}}" ./internal/orders'
mv internal/orders/cycle_orders.go /tmp/work/
mv internal/inventory/cycle_inventory.go /tmp/work/
run go build ./...

section "B2 a module's private package: internal/inventory/internal/stockrules"
cp $V/peek_stockrules.go internal/orders/
run go build ./...
mv internal/orders/peek_stockrules.go /tmp/work/

section "B3 a method that requires *sql.Tx, called with *sql.DB"
cp $V/pass_db.go cmd/shopdemo/
run go build ./...
mv cmd/shopdemo/pass_db.go /tmp/work/

section "B4 the shared kernel: what a change to it re-runs"
run "go list -f '{{.ImportPath}}{{range .Deps}}{{if eq . \"example.com/shop/internal/kernel\"}} DEPENDS-ON-KERNEL{{end}}{{end}}' ./... | sed 's|example.com/shop/||'"
run go test ./...
run go test ./...
cp $V/format.go internal/kernel/
run go test ./...
run go test ./...

section "B5 domain type vs transport DTO, before and after renaming a domain field"
cp $V/json_demo_test.go internal/orders/
run 'go test -run "PrintJSON|ResponseJSON" -v ./internal/orders | grep -E "domain type|DTO|^(--- |ok|FAIL)"'
sed -i 's/\bTotal\b/TotalCents/g' internal/orders/orders.go internal/orders/http.go internal/orders/json_demo_test.go internal/orders/orders_external_test.go
gofmt -w internal/orders/*.go
run 'grep -n "TotalCents" internal/orders/orders.go internal/orders/http.go'
run 'go test -run "PrintJSON|ResponseJSON" -v ./internal/orders | grep -E "domain type|DTO|^(--- |ok|FAIL)"'

section "B6 migrations: embed from the folder itself, not from above it"
run "go list -f '{{.ImportPath}} EmbedPatterns={{.EmbedPatterns}} EmbedFiles={{.EmbedFiles}}' ./migrations"
mkdir -p internal/platform/dbmigrate
cp $V/embed_up.go internal/platform/dbmigrate/
run go build ./internal/platform/dbmigrate
mv internal/platform/dbmigrate /tmp/work/dbmigrate.off

section "B7 where tests go: testdata, _test packages, build tags, tests/"
cd /tmp/work && rm -rf shop && cp -r /lab/shop shop && cd shop
run 'go list ./...'
run 'go list -f "{{.ImportPath}} GoFiles={{.GoFiles}} TestGoFiles={{.TestGoFiles}} XTestGoFiles={{.XTestGoFiles}} IgnoredGoFiles={{.IgnoredGoFiles}}" ./internal/orders ./internal/inventory ./tests/integration'
run 'go list -tags integration -f "{{.ImportPath}} XTestGoFiles={{.XTestGoFiles}} IgnoredGoFiles={{.IgnoredGoFiles}}" ./internal/inventory'
run 'ls internal/orders/testdata internal/orders/testdata/notgo'
run go vet ./...
run 'gofmt -l .'
run 'out=$(gofmt -l . 2>&1) && test -z "$out"'
run 'go test -count=1 ./...'
printf '\nvar _ int = "not an int"\n' >> internal/inventory/store_integration_test.go
run 'go test -count=1 ./...'
run go vet ./...
run 'go test -count=1 -tags integration ./internal/inventory'
run 'go vet -tags integration ./internal/inventory'
