#!/bin/sh
# Fix-pass probes for the go-api-test-tooling group (PR #51), 2026-12-02.
# Runs in golang:1.27.4 (linux/amd64). Each block prints the output a finding relies on.
set -u
cd /work/fixlab
rm -rf p && mkdir p && cd p
go version
echo "== install tools"
go install honnef.co/go/tools/cmd/staticcheck@2026.2.2 2>&1 | tail -1
go install golang.org/x/tools/cmd/goimports@v0.53.0 2>&1 | tail -1
export PATH="$PATH:$(go env GOPATH)/bin"
staticcheck -version
MC=$(go env GOMODCACHE)

# ---------------- F1: SA1019, dotted vs dotless module path
mk_depr() {
  rm -rf sa && mkdir -p sa/depr sa/user
  printf 'module %s\n\ngo 1.27.4\n' "$1" > sa/go.mod
  cat > sa/depr/depr.go <<'EOF'
package depr

// Old returns the legacy score.
//
// Deprecated: use New, which handles negative inputs.
func Old() int { return 1 }

// New returns the score.
func New() int { return 2 }
EOF
  cat > sa/user/user.go <<EOF
package user

import "$1/depr"

func Score() int { return depr.Old() }
EOF
}
echo "== F1 module lab.example/apilab, package user calls depr.Old"
mk_depr lab.example/apilab; (cd sa && staticcheck -checks SA1019 ./...; echo "exit=$?")
echo "== F1 module apilab (no dot), same code"
mk_depr apilab; (cd sa && staticcheck -checks SA1019 ./...; echo "exit=$?")
echo "== F1 module example.com/other importing apilab/depr (go.work)"
rm -rf other && mkdir other
printf 'module example.com/other\n\ngo 1.27.4\n' > other/go.mod
cat > other/main.go <<'EOF'
package main

import "apilab/depr"

func main() { println(depr.Old()) }
EOF
printf 'go 1.27.4\n\nuse (\n\t./sa\n\t./other\n)\n' > go.work
(cd other && go build ./... && echo "build ok"; staticcheck -checks SA1019 ./...; echo "exit=$?")
rm -f go.work
echo "== F1 source: staticcheck v0.8.2 sa1019.go"
grep -n "allowed to use its own\|isStdlibPath\|Don't flag it\|strings.Contains(path" "$MC/honnef.co/go/tools@v0.8.2/staticcheck/sa1019/sa1019.go"

# ---------------- F2: go doc and promoted methods
echo "== F2 go doc on an embedded sync.Mutex"
rm -rf emb && mkdir -p emb/emb
printf 'module lab.example/apilab\n\ngo 1.27.4\n' > emb/go.mod
cat > emb/emb/emb.go <<'EOF'
package emb

import "sync"

// Cache embeds a mutex.
type Cache struct {
	sync.Mutex
	m map[string]string
}
EOF
(cd emb && go doc ./emb Cache; echo "exit=$?"; echo "-- go doc -all, lines naming Lock:"; go doc -all ./emb | grep -c "Lock"; echo "-- go doc Cache.Lock"; go doc ./emb Cache.Lock; echo "exit=$?")

# ---------------- F3: reflect.DeepEqual rules (Go source)
echo "== F3 reflect/deepequal.go"
grep -n "Pointer values are deeply equal\|Other values - numbers\|Struct values are deeply equal" "$(go env GOROOT)/src/reflect/deepequal.go"

# ---------------- F4: GOCOVERDIR that does not exist
echo "== F4 GOCOVERDIR=covdata with no covdata directory"
rm -rf cov && mkdir -p cov/cmd/app
printf 'module lab.example/cov\n\ngo 1.27.4\n' > cov/go.mod
cat > cov/cmd/app/main.go <<'EOF'
package main

import (
	"fmt"
	"os"
)

func main() {
	if len(os.Args) > 1 && os.Args[1] == "5" {
		fmt.Println(os.Args[1], "positive")
		return
	}
	fmt.Println("other")
}
EOF
(cd cov && go build -cover -o app ./cmd/app && GOCOVERDIR=covdata ./app 5; echo "exit=$?"; ls covdata 2>&1;
 echo "-- after mkdir -p covdata"; mkdir -p covdata; GOCOVERDIR=covdata ./app 5; echo "exit=$?"; echo "files: $(ls covdata | wc -l)")

# ---------------- F7: duplicate require blocks, go 1.27.4 vs go 1.26.0
for gl in 1.27.4 1.26.0; do
  echo "== F7 duplicate require block, go line $gl"
  rm -rf dup && mkdir dup
  cat > dup/main.go <<'EOF'
package main

import (
	"golang.org/x/mod/semver"
	"golang.org/x/sync/errgroup"
)

var _ errgroup.Group

func main() { println(semver.IsValid("v1.0.0")) }
EOF
  printf 'module lab.example/dup\n\ngo %s\n\nrequire (\n\tgolang.org/x/mod v0.43.0\n\tgolang.org/x/sync v0.25.0\n)\n' "$gl" > dup/go.mod
  (cd dup && GOTOOLCHAIN=local go mod tidy && echo "-- tidy go.mod:" && cat go.mod)
  printf 'module lab.example/dup\n\ngo %s\n\nrequire golang.org/x/mod v0.43.0\n\nrequire golang.org/x/sync v0.25.0\n' "$gl" > dup/go.mod
  (cd dup && GOTOOLCHAIN=local go mod tidy -diff; echo "exit=$?")
done

# ---------------- F8: regenerate-and-diff gate, untracked output
echo "== F8 go:generate directive committed without its output"
rm -rf gen && mkdir gen
(cd gen && git init -q && git config user.email lab@example.invalid && git config user.name lab &&
 printf 'module lab.example/gen\n\ngo 1.27.4\n' > go.mod &&
 go get -tool golang.org/x/tools/cmd/stringer@v0.53.0 >/dev/null 2>&1 &&
 cat > kind.go <<'EOF'
package gen

//go:generate go tool stringer -type=Kind

type Kind int

const (
	A Kind = iota
	B
)
EOF
 git add -A && git commit -qm init &&
 go generate ./... && git diff --exit-code --stat; echo "git diff --exit-code exit=$?";
 echo "-- git status --porcelain:"; git status --porcelain;
 test -z "$(git status --porcelain)"; echo "test -z porcelain exit=$?")

# ---------------- F9 and X1: goimports grouping
for mp in fmtlab lab.example/fmtlab; do
  echo "== F9 module $mp, import $mp/internal/greet/words between fmt and strings"
  rm -rf gi && mkdir -p gi/internal/greet/words
  printf 'module %s\n\ngo 1.27.4\n' "$mp" > gi/go.mod
  printf 'package words\n\nconst Hi = "hi"\n' > gi/internal/greet/words/words.go
  cat > gi/internal/greet/greet.go <<EOF
package greet

import (
	"fmt"
	"$mp/internal/greet/words"
	"strings"
)

func Greet(n string) string { return fmt.Sprint(words.Hi, " ", strings.ToUpper(n)) }
EOF
  (cd gi && echo "-- goimports -l ."; goimports -l .; echo "exit=$?";
   echo "-- goimports -local $mp -l ."; goimports -local "$mp" -l .; echo "exit=$?")
done
echo "== X1 module lab.example/fmtlab, one block with words, errgroup, strings, fmt, os"
rm -rf gx && mkdir -p gx/internal/greet/words
printf 'module lab.example/fmtlab\n\ngo 1.27.4\n' > gx/go.mod
printf 'package words\n\nconst Hi = "hi"\n' > gx/internal/greet/words/words.go
cat > gx/internal/greet/greet.go <<'EOF'
package greet

import (
	"lab.example/fmtlab/internal/greet/words"
	"golang.org/x/sync/errgroup"
	"strings"
	"fmt"
	"os"
)

var _ errgroup.Group
var _ = os.Args

func Greet(n string) string { return fmt.Sprint(words.Hi, " ", strings.ToUpper(n)) }
EOF
(cd gx && echo "-- goimports:"; goimports internal/greet/greet.go | sed -n '3,11p';
 echo "-- goimports -local lab.example/fmtlab:"; goimports -local lab.example/fmtlab internal/greet/greet.go | sed -n '3,12p')
echo "== X1 source: x/tools v0.53.0 internal/imports/fix.go"
grep -n "func importToGroup\|LocalPrefix\|appengine\|firstComponent" "$MC/golang.org/x/tools@v0.53.0/internal/imports/fix.go" | head -12

# ---------------- F10: golangci-lint uniq-by-line default (source)
echo "== F10 golangci-lint v2.15.0 source"
D=$(cd /tmp && go mod download -json github.com/golangci/golangci-lint/v2@v2.15.0 | sed -n 's/.*"Dir": "\(.*\)",/\1/p')
grep -rn "uniq-by-line" "$D/.golangci.reference.yml" | head -3
grep -rn -A3 "uniq-by-line" "$D/.golangci.reference.yml" | grep -i "default" | head -3
grep -rn "UniqByLine" "$D/pkg/config/" | head -5

# ---------------- F11: size of a zero-length [0]func() field
echo "== F11 unsafe.Sizeof"
rm -rf sz && mkdir sz
printf 'module lab.example/sz\n\ngo 1.27.4\n' > sz/go.mod
cat > sz/main.go <<'EOF'
package main

import (
	"fmt"
	"unsafe"
)

type Plain struct{ X, Y int }
type First struct {
	_    [0]func()
	X, Y int
}
type Last struct {
	X, Y int
	_    [0]func()
}

func main() {
	fmt.Println("Plain", unsafe.Sizeof(Plain{}), "First", unsafe.Sizeof(First{}), "Last", unsafe.Sizeof(Last{}))
}
EOF
(cd sz && go run .)

# ---------------- F13: cgo files in a cross-GOOS run
echo "== F13 cgo file under GOOS=windows"
rm -rf cg && mkdir cg
printf 'module lab.example/cg\n\ngo 1.27.4\n' > cg/go.mod
printf 'package cg\n\nfunc A() {}\n' > cg/a.go
printf 'package cg\n\n// #include <stdlib.h>\nimport "C"\n\nfunc B() {}\n' > cg/b_cgo.go
(cd cg && go list -f 'native: GoFiles={{.GoFiles}} CgoFiles={{.CgoFiles}} Ignored={{.IgnoredGoFiles}}' . &&
 GOOS=windows go list -f 'GOOS=windows: GoFiles={{.GoFiles}} CgoFiles={{.CgoFiles}} Ignored={{.IgnoredGoFiles}}' . &&
 echo "GOOS=windows CGO_ENABLED=$(GOOS=windows go env CGO_ENABLED)")

# ---------------- F18: where "Facts must be serializable" is written
echo "== F18 x/tools v0.53.0"
grep -rn "serializable" "$MC/golang.org/x/tools@v0.53.0/go/analysis/doc.go" "$MC/golang.org/x/tools@v0.53.0/go/analysis/unitchecker/" | head
grep -n "VetxOutput\|PackageVetx" "$MC/golang.org/x/tools@v0.53.0/go/analysis/unitchecker/unitchecker.go" | head -6

# ---------------- F14: cmd/link -s
echo "== F14 go doc cmd/link (-s)"
go doc cmd/link | grep -n -A2 "^	-s"
echo "== done"
