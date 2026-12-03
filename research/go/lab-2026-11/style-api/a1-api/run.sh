#!/bin/sh
run() { echo "\$ $*"; sh -c "$*" 2>&1; echo "[exit $?]"; }
cd /src; rm -f go.mod; go mod init lab >/dev/null 2>&1
run "go build ./... && go run ."
run "go vet ./..."
run "/go/bin/staticcheck ./... 2>&1 || true"
run "go test -count=1 -v ./opts 2>&1 | grep -E 'allocs|Retries'"
echo "===== v2 of lib: a method added to the interface, a slice field added to Point"
cp lib/lib.go /tmp/lib.go
sed -i 's/Get(key string) (string, bool)/Get(key string) (string, bool)\n\tDelete(key string)/' lib/lib.go
sed -i 's/X, Y int/X, Y int\n\tTags []string/' lib/lib.go
run "go build ./client"
cp /tmp/lib.go lib/lib.go
