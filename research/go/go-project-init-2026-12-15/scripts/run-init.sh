#!/bin/sh
# Part A: starting a new module. Offline: GOPROXY=off; the module cache
# (pgo-modcache) and the checksum-database state (pgo-sumdb) come from the
# network step, so GOSUMDB keeps its default and still verifies.
# Everything is written under /tmp/work inside the container.
. /lab/scripts/lib.sh
export GOPROXY=off
W=/tmp/work
mkdir -p "$W"

section "A1 toolchain and environment"
run go version
run 'go env GOTOOLCHAIN GOPROXY GOSUMDB GOFLAGS'

section "A2 go mod init without a module path, outside GOPATH"
mkdir -p "$W/nopath" && cd "$W/nopath"
run go mod init

section "A3 the go line that go mod init writes, per toolchain"
for tc in local go1.26.0 go1.26.12 go1.27.0; do
  mkdir -p "$W/init-$tc" && cd "$W/init-$tc"
  run "GOTOOLCHAIN=$tc go version"
  run "GOTOOLCHAIN=$tc go mod init example.com/app"
  show go.mod
done

section "A4 lowering and raising the go line"
mkdir -p "$W/lines" && cd "$W/lines"
go mod init example.com/lines >/dev/null 2>&1
cat > astype.go <<'GO'
package lines

import "errors"

type codeErr struct{ code int }

func (e *codeErr) Error() string { return "code" }

// Code uses errors.AsType, added in Go 1.26.
func Code(err error) int {
	if e, ok := errors.AsType[*codeErr](err); ok {
		return e.code
	}
	return 0
}
GO
cat > genmeth.go <<'GO'
package lines

// Box has a generic method, a language feature of Go 1.27.
type Box struct{}

func (Box) Same[T any](v T) T { return v }
GO
cat > lines_test.go <<'GO'
package lines

import "testing"

func TestCode(t *testing.T) {
	if Code(&codeErr{7}) != 7 {
		t.Fatal("want 7")
	}
}
GO
show go.mod
run go build ./...
run go get go@1.26.0
show go.mod
run go build ./...
mv genmeth.go genmeth.go.off
run go get go@1.25.0
show go.mod
run go build ./...
run go vet ./...
run go test ./...
run go get go@1.27.4
show go.mod
run go test ./...
run 'go mod edit -go=1.26.0 && grep -E "^(go|toolchain) " go.mod'

section "A5 the tool directive"
mkdir -p "$W/tools/color" && cd "$W/tools"
go mod init example.com/tools >/dev/null 2>&1
cat > color/color.go <<'GO'
package color

//go:generate go tool stringer -type=Color

// Color is a paint color.
type Color int

const (
	Red Color = iota
	Green
	Blue
)
GO
run go get -tool golang.org/x/tools/cmd/stringer@v0.53.0
show go.mod
run "go tool | grep -v '^[a-z0-9]*\$'"
run "go tool | grep -c '^[a-z0-9]*\$'"
run go generate ./...
run 'head -1 color/color_string.go'
run 'GOBIN=/tmp/work/gobin go install tool && ls /tmp/work/gobin'
run go get -tool golang.org/x/tools/cmd/stringer@none
show go.mod
run go mod tidy
show go.mod

section "A6 what a new repository accumulates, and .gitignore"
mkdir -p "$W/svc/cmd/api" "$W/svc/cmd/worker" "$W/svc/internal/greet" && cd "$W/svc"
go mod init example.com/svc >/dev/null 2>&1
for c in api worker; do
cat > "cmd/$c/main.go" <<GO
package main

import (
	"fmt"

	"example.com/svc/internal/greet"
)

func main() { fmt.Println(greet.Hello("$c")) }
GO
done
cat > internal/greet/greet.go <<'GO'
// Package greet builds greetings.
package greet

// Hello greets name.
func Hello(name string) string { return "hello, " + name }
GO
cat > internal/greet/greet_test.go <<'GO'
package greet

import "testing"

func TestHello(t *testing.T) {
	if got := Hello("api"); got != "hello, api" {
		t.Fatalf("Hello(api) = %q", got)
	}
}
GO
git init -q && commit . "start"
run go build ./...
run 'git status --porcelain --untracked-files=all'
run go build ./cmd/api
run go test -c ./internal/greet
run go test -coverprofile=cover.out ./...
run go work init .
printf 'DATABASE_URL=postgres://user:secret@db/app\n' > .env
run 'git status --porcelain --untracked-files=all'
cp /lab/scripts/fixtures/Go.gitignore .gitignore
run 'git status --porcelain --untracked-files=all'
run 'go build -o bin/ ./cmd/... && ls bin'
run 'git status --porcelain --untracked-files=all'
printf '\n# Binaries built with go build -o bin/ ./cmd/...\n/bin/\n' >> .gitignore
run 'git status --porcelain --untracked-files=all'
printf '/api\n' >> .gitignore
run 'git status --porcelain --untracked-files=all'

section "A7 one entry point for the CI gates (make check)"
mv go.work go.work.off
cat > Makefile <<'MK'
.PHONY: check fmt vet tidy test
check: fmt vet tidy test

fmt:
	@out=$$(gofmt -l . 2>&1); test -z "$$out" || { echo "gofmt: needs formatting or does not parse:"; echo "$$out"; exit 1; }

vet:
	go vet ./...

tidy:
	go mod tidy -diff

test:
	go test -race -shuffle=on ./...
MK
run make check
printf 'package greet\nfunc  Bad( ) {}\n' > internal/greet/bad.go
run make check
mv internal/greet/bad.go /tmp/work/bad.go.off
printf '\nrequire golang.org/x/tools v0.53.0\n' >> go.mod
run make check
