#!/bin/sh
# Part S: how the structure was chosen. Offline (--network none, GOPROXY=off),
# no database. Each experiment changes a fresh copy under /tmp/work.
. /lab/scripts/lib.sh
export GOPROXY=off
V=/lab/scripts/variants
mkdir -p /tmp/work && cp -r /lab/shop /tmp/work/shop && cp -r /lab/alt /tmp/work/alt
cd /tmp/work/shop
go version

# internal imports only: "pkg -> dep dep", module prefix cut
imports() {
  go list -f '{{.ImportPath}}{{range .Imports}} {{.}}{{end}}' ./... |
    awk -v m="$(go list -m)/" '{ out=$1; sep=" ->"; for (i=2;i<=NF;i++) if (index($i, m) == 1) { out=out sep " " $i; sep="" } print out }' |
    sed "s|$(go list -m)/||g"
}
# cached FILTER: go test ./... reduced to "package<TAB>ran|(cached)" for packages with tests
tested() { go test ./... 2>&1 | grep -E '^(ok|FAIL)' | sed "s|$(go list -m)/||; s|\t[0-9.]*s$|\tran|" | awk '{print "  " $2 "\t" $3}'; }

section "S0 the final layout builds; who imports whom inside the module"
run go build ./...
run go vet ./...
imports
run sh /lab/scripts/check-imports.sh

section "S1 what each binary links, and what the orders package depends on"
for b in api worker shopdemo; do
  echo "# third-party modules linked into cmd/$b:"
  go list -deps -f '{{with .Module}}{{.Path}}{{end}}' ./cmd/$b | sort -u | grep -v '^example.com/shop$' | sed 's/^/  /' 
done
echo "# third-party packages that internal/orders depends on:"
go list -deps ./internal/orders | grep -E '^(github.com|go.uber.org|golang.org/x)/' || echo "  none"
run "go list -deps ./internal/orders | grep -c '^net/http$'"
run "go list -deps ./internal/payments | grep -E 'payments|net/http$'"
mkdir -p /tmp/bin && run 'go build -o /tmp/bin/ ./cmd/... && ls -l /tmp/bin | awk "NR>1 {printf \"%s %d bytes\n\", \$NF, \$5}"'

section "S2 rejected: business areas that import each other (import cycle)"
cp $V/cycle_orders.go internal/orders/
cp $V/cycle_inventory.go internal/inventory/
run go build ./...
rm internal/orders/cycle_orders.go internal/inventory/cycle_inventory.go

section "S3 a business area's private package: nested internal/"
cp $V/peek_stockrules.go internal/orders/
run go build ./...
rm internal/orders/peek_stockrules.go
cp $V/peek_provider.go internal/orders/
run go build ./...
rm internal/orders/peek_provider.go

section "S4 what the compiler does NOT reject, and a go list check that does"
cp $V/area_imports_area.go internal/orders/
run go build ./...
run sh /lab/scripts/check-imports.sh
rm internal/orders/area_imports_area.go
cp $V/platform_imports_area.go internal/platform/ws/
run go build ./...
run sh /lab/scripts/check-imports.sh
rm internal/platform/ws/platform_imports_area.go

section "S5 rejected: one flat package (module example.com/flatshop)"
cd /tmp/work/alt/flat
run 'find . -type f | sort'
run go list ./...
run go vet ./...
run 'go test -count=1 -v . 2>&1 | grep -E "stock|^(--- |ok|FAIL|PASS)"'

section "S6 rejected: folders by technical layer (module example.com/layershop)"
cd /tmp/work/alt/layers
run 'find . -type f | sort'
imports
run 'go test -count=1 -v ./handlers 2>&1 | grep -E "orders handler|^(--- |ok|FAIL)"'
run "grep -rlE '\\bOrder\\b' --include='*.go' . | grep -v _test.go | sort"

section "S7 what one change re-tests, with an empty build and test cache per tree"
export GOCACHE=/tmp/gocache-s7
echo "# flat: every test lives in the one package; the text of errDeclined changed"
cd /tmp/work/alt/flat
tested >/dev/null; echo "second run:"; tested
sed -i 's/errors.New("declined")/errors.New("payment declined")/' payments.go
echo "after a change to payments.go (the text of errDeclined):"; tested
echo "# layers: a field added to models.Product (an inventory type)"
cd /tmp/work/alt/layers
tested >/dev/null; echo "second run:"; tested
sed -i 's/InStock int/InStock int\n\tReserved int/' models/models.go && gofmt -w models/models.go
echo "after a change to models/models.go (field Reserved added):"; tested
echo "# shop: the text of payments.ErrDeclined changed"
cd /tmp/work/shop
tested >/dev/null; sleep 3; echo "second run:"; tested
sed -i 's/"payments: declined"/"payments: payment declined"/' internal/payments/payments.go
echo "after a change to internal/payments/payments.go:"; tested
unset GOCACHE

section "S8 rejected: pkg/ (a second module tries to import the shop's packages)"
mkdir -p /tmp/work/other && cd /tmp/work/other
printf 'module example.com/other\n\ngo 1.27.4\n' > go.mod
cat > main.go <<'GO'
package main

import (
	"fmt"

	"example.com/shop/internal/kernel"
)

func main() { fmt.Println(kernel.Cents(1)) }
GO
cd /tmp/work && go work init ./shop ./other
run 'cd /tmp/work/other && go build .'
mkdir -p /tmp/work/shop/pkg && cp -r /tmp/work/shop/internal/kernel /tmp/work/shop/pkg/kernel
sed -i 's|shop/internal/kernel|shop/pkg/kernel|' /tmp/work/other/main.go
run 'cd /tmp/work/other && go build . && ./other'
rm -rf /tmp/work/go.work /tmp/work/shop/pkg

section "S9 rejected: a root configuration package that the business areas import"
cd /tmp/work/shop
mkdir -p internal/config && cp $V/rootconfig.go internal/config/
cp $V/orders_reads_root.go internal/orders/
run go build ./...
rm -rf internal/config internal/orders/orders_reads_root.go
