# Runs inside golang:1.27.4 with /src = this folder (network allowed once to fetch the pinned modules).
# goimports comes from golang.org/x/tools v0.53.0, run with `go run` so the version is in the command.
set -u
GOIMPORTS="go run golang.org/x/tools/cmd/goimports@v0.53.0"
rm -f go.mod go.sum main.go
cp main.go.orig main.go
echo '$ go version'; go version
echo '$ go mod init lab && go get golang.org/x/sync@v0.25.0'
go mod init lab 2>&1; go get golang.org/x/sync@v0.25.0 2>&1
echo '$ cat go.mod'; cat go.mod
echo; echo '$ go vet ./...   (the file is badly laid out but correct)'; go vet ./... && echo "vet: no findings"
echo; echo '$ gofmt -l .'; gofmt -l .
echo; echo '$ gofmt -d main.go'; gofmt -d main.go
echo; echo '$ goimports -d main.go   (default grouping)'; $GOIMPORTS -d main.go
echo; echo '$ goimports -local lab -d main.go'; $GOIMPORTS -local lab -d main.go
echo; echo '$ goimports -local lab -w main.go && gofmt -l . && go run .'
$GOIMPORTS -local lab -w main.go; gofmt -l .; go run .
echo; echo '$ cat main.go   (after goimports -local lab -w)'; cat main.go
echo; echo '--- gofmt keeps groups apart: it sorts inside each blank-line-separated group only'
cat > regroup.go.txt <<'EOF'
package main

import (
	"os"
	"golang.org/x/sync/errgroup"
	"fmt"

	"strings"
	"lab/greet"
)

var _ = []any{os.Exit, errgroup.Group{}, fmt.Println, strings.ToUpper, greet.Hello}
EOF
echo '$ gofmt < regroup.go.txt   (input: two groups, mixed std and other in each)'; gofmt < regroup.go.txt | sed -n '3,11p'
echo; echo '$ goimports -h (flags)'; $GOIMPORTS -h 2>&1 | head -20
rm -f main.go
