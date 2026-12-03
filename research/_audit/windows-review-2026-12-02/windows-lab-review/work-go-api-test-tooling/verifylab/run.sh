#!/bin/sh
# Verifier probes for the go-api-test-tooling fix pass (PR #51), 2026-12-02.
# Independent of the fixer's script. Runs in golang:1.27.4 (linux/amd64).
set -u
W=/work/verifylab/w
rm -rf "$W" && mkdir -p "$W" && cd "$W"
go version
echo "TZ env: '${TZ:-unset}', /etc/localtime -> $(readlink /etc/localtime 2>/dev/null || echo none)"
export PATH="$PATH:$(go env GOPATH)/bin"
echo "== install"
go install honnef.co/go/tools/cmd/staticcheck@2026.2.2 2>&1 | tail -1
go install golang.org/x/tools/cmd/goimports@v0.53.0 2>&1 | tail -1
go install github.com/kisielk/errcheck@v1.30.0 2>&1 | tail -1
go install github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.15.0 2>&1 | tail -1
staticcheck -version; golangci-lint version 2>&1 | head -1
MC=$(go env GOMODCACHE)

# ---------- A. SA1019 and the module path
deprmod() { # $1 module path, $2 dir
  mkdir -p "$2/depr" "$2/user" "$2/user2"
  printf 'module %s\n\ngo 1.27.4\n' "$1" > "$2/go.mod"
  cat > "$2/depr/depr.go" <<'EOF'
package depr

// Old is the old API.
//
// Deprecated: use New.
func Old() int { return 1 }

// New is the new API.
func New() int { return 2 }
EOF
  cat > "$2/user/user.go" <<EOF
package user

import "$1/depr"

// Use calls the deprecated function.
func Use() int { return depr.Old() }
EOF
  # a deprecated function in another package that itself uses Old
  cat > "$2/user2/user2.go" <<EOF
package user2

import "$1/depr"

// Wrap wraps Old.
//
// Deprecated: use depr.New.
func Wrap() int { return depr.Old() }
EOF
}
for mp in lab.example/apilab apilab; do
  echo "== A SA1019, module $mp (user: plain use; user2: use inside a deprecated func)"
  rm -rf sa && deprmod "$mp" sa
  (cd sa && staticcheck -checks SA1019 ./...; echo "exit=$?")
done
echo "== A second module example.com/other importing apilab/depr through go.work"
rm -rf other && mkdir other
printf 'module example.com/other\n\ngo 1.27.4\n' > other/go.mod
printf 'package other\n\nimport "apilab/depr"\n\n// F uses Old.\nfunc F() int { return depr.Old() }\n' > other/other.go
printf 'go 1.27.4\n\nuse (\n\t./sa\n\t./other\n)\n' > go.work
(cd other && go vet ./... && echo "vet ok"; staticcheck -checks SA1019 ./...; echo "exit=$?")
rm -f go.work
echo "== A source sa1019.go v0.8.2: skip conditions"
grep -n "pass.Pkg\|_test\|\.test\|isStdlibPath\|strings.Contains(path\|deprecated objects\|functions that are deprecated\|tfn" "$MC/honnef.co/go/tools@v0.8.2/staticcheck/sa1019/sa1019.go"

# ---------- B. go doc and promoted methods
echo "== B go doc on struct embedding sync.Mutex"
rm -rf emb && mkdir -p emb/emb
printf 'module lab.example/apilab\n\ngo 1.27.4\n' > emb/go.mod
printf 'package emb\n\nimport "sync"\n\n// Cache caches.\ntype Cache struct {\n\tsync.Mutex\n\tm map[string]string\n}\n\n// Get gets.\nfunc (c *Cache) Get(k string) string { return c.m[k] }\n' > emb/emb/emb.go
(cd emb && go doc ./emb Cache; echo "exit=$?"; echo "-- -all lines with Lock: $(go doc -all ./emb | grep -c Lock)"; go doc ./emb Cache.Lock; echo "exit=$?"; go doc ./emb Cache.Get >/dev/null && echo "Cache.Get found")

# ---------- C. [0]func() position
echo "== C unsafe.Sizeof"
rm -rf sz && mkdir sz && printf 'module lab.example/sz\n\ngo 1.27.4\n' > sz/go.mod
cat > sz/main.go <<'EOF'
package main

import (
	"fmt"
	"unsafe"
)

type P struct{ X, Y int }
type F struct {
	_    [0]func()
	X, Y int
}
type L struct {
	X, Y int
	_    [0]func()
}

func main() { fmt.Println(unsafe.Sizeof(P{}), unsafe.Sizeof(F{}), unsafe.Sizeof(L{})) }
EOF
(cd sz && go run .)

# ---------- D. time round trip, two time zones
echo "== D JSON round trip of time.Now()"
rm -rf tm && mkdir tm && printf 'module lab.example/tm\n\ngo 1.27.4\n' > tm/go.mod
cat > tm/main.go <<'EOF'
package main

import (
	"encoding/json"
	"fmt"
	"reflect"
	"time"
	_ "time/tzdata"
)

type Order struct{ At time.Time }

func main() {
	a := Order{At: time.Now()}
	b, _ := json.Marshal(a)
	var c Order
	_ = json.Unmarshal(b, &c)
	fmt.Printf("json=%s loc before=%v after=%v\n", b, a.At.Location(), c.At.Location())
	fmt.Println("DeepEqual", reflect.DeepEqual(a, c), "time.Equal", a.At.Equal(c.At))
	fmt.Println("Round(0)", reflect.DeepEqual(Order{a.At.Round(0)}, c))
	fmt.Println("Round(0).UTC()", reflect.DeepEqual(Order{a.At.Round(0).UTC()}, c))
}
EOF
(cd tm && go build -o tmapp . && echo "-- TZ unset" && ./tmapp && echo "-- TZ=Europe/Berlin" && TZ=Europe/Berlin ./tmapp)

# ---------- E. GOCOVERDIR missing
echo "== E GOCOVERDIR with no directory"
rm -rf cov && mkdir -p cov && printf 'module lab.example/cov\n\ngo 1.27.4\n' > cov/go.mod
printf 'package main\n\nimport "fmt"\n\nfunc main() { fmt.Println("hi") }\n' > cov/main.go
(cd cov && go build -cover -o app . && GOCOVERDIR=covdata ./app; echo "exit=$?"; test -d covdata && echo "covdata exists" || echo "no covdata dir")

# ---------- F. goimports
for mp in fmtlab lab.example/fmtlab; do
  echo "== F goimports, module $mp"
  rm -rf gi && mkdir -p gi/internal/greet/words
  printf 'module %s\n\ngo 1.27.4\n' "$mp" > gi/go.mod
  printf 'package words\n\n// Hi greets.\nconst Hi = "hi"\n' > gi/internal/greet/words/words.go
  printf 'package greet\n\nimport (\n\t"fmt"\n\t"%s/internal/greet/words"\n\t"strings"\n)\n\n// G greets.\nfunc G() string { return fmt.Sprint(words.Hi, strings.ToUpper("x")) }\n' "$mp" > gi/internal/greet/greet.go
  (cd gi && echo "-- goimports -l ."; goimports -l .; echo "exit=$?"; echo "-- goimports -local $mp -l ."; goimports -local "$mp" -l .; echo "exit=$?";
   echo "-- gofmt -l ."; gofmt -l .; echo "exit=$?")
done
echo "== F one block: module import, errgroup, strings, fmt, os"
(cd gi && cat > internal/greet/g2.go <<'EOF'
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

// H greets.
func H() string { return fmt.Sprint(words.Hi, strings.ToUpper("x")) }
EOF
 echo "-- plain"; goimports internal/greet/g2.go | sed -n '3,11p'; echo "-- -local lab.example/fmtlab"; goimports -local lab.example/fmtlab internal/greet/g2.go | sed -n '3,12p')
echo "== F source importToGroup v0.53.0"
grep -n -A30 "^var importToGroup" "$MC/golang.org/x/tools@v0.53.0/internal/imports/fix.go" | head -40

# ---------- G. lint file
echo "== G lint file"
rm -rf li && mkdir li && printf 'module lab.example/li\n\ngo 1.27.4\n' > li/go.mod
cat > li/lint.go <<'EOF'
package li

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
)

// Rec is a record.
type Rec struct{ Name string }

// Save writes r to path.
func Save(path string, r Rec) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	json.NewEncoder(w).Encode(r)
	w.Flush()
	err = os.Chmod(path, 0o600)
	strings.TrimSpace(path)
	return nil
}
EOF
printf 'version: "2"\n' > li/.golangci.yml
printf 'version: "2"\nissues:\n  uniq-by-line: false\n' > li/nouniq.yml
(cd li && echo "-- go vet"; go vet ./...; echo "exit=$?"; echo "-- errcheck"; errcheck ./...; echo "exit=$?";
 echo "-- staticcheck"; staticcheck ./...; echo "exit=$?";
 echo "-- golangci-lint default"; golangci-lint run ./... 2>&1; echo "exit=$?";
 echo "-- golangci-lint uniq-by-line false"; golangci-lint run -c nouniq.yml ./... 2>&1; echo "exit=$?")
echo "== G uniq-by-line in the v2.15.0 reference config"
GD=$(cd /tmp && go mod download -json github.com/golangci/golangci-lint/v2@v2.15.0 | sed -n 's/.*"Dir": "\(.*\)",/\1/p')
grep -n -B4 "uniq-by-line" "$GD/.golangci.reference.yml" | head -12

# ---------- H. go mod tidy -diff and split require blocks
for gl in 1.27.4 1.26.0; do
  echo "== H split require blocks, go $gl"
  rm -rf dup && mkdir dup
  printf 'package main\n\nimport (\n\t"golang.org/x/mod/semver"\n\t"golang.org/x/sync/errgroup"\n)\n\nvar _ errgroup.Group\n\nfunc main() { println(semver.IsValid("v1.0.0")) }\n' > dup/main.go
  printf 'module lab.example/dup\n\ngo %s\n\nrequire golang.org/x/mod v0.43.0\n' "$gl" > dup/go.mod
  (cd dup && GOTOOLCHAIN=local go get golang.org/x/sync@v0.25.0 >/dev/null 2>&1; GOTOOLCHAIN=local go mod tidy >/dev/null 2>&1;
   printf 'module lab.example/dup\n\ngo %s\n\nrequire golang.org/x/mod v0.43.0\n\nrequire golang.org/x/sync v0.25.0\n' "$gl" > go.mod;
   GOTOOLCHAIN=local go mod tidy -diff; echo "exit=$?")
done

# ---------- I. regenerate gate and untracked output
echo "== I untracked generated file"
rm -rf gen && mkdir gen
(cd gen && git init -q && git config user.email v@example.invalid && git config user.name v &&
 printf 'module lab.example/gen\n\ngo 1.27.4\n' > go.mod && go get -tool golang.org/x/tools/cmd/stringer@v0.53.0 >/dev/null 2>&1 &&
 printf 'package gen\n\n//go:generate go tool stringer -type=Kind\n\n// Kind is a kind.\ntype Kind int\n\n// Kinds.\nconst (\n\tA Kind = iota\n\tB\n)\n' > kind.go &&
 git add -A && git commit -qm init && go generate ./... && git diff --exit-code --stat; echo "git diff exit=$?";
 git status --porcelain; test -z "$(git status --porcelain)"; echo "test -z porcelain exit=$?")

# ---------- J. cgo file in a cross-GOOS run
echo "== J cgo file"
rm -rf cg && mkdir cg && printf 'module lab.example/cg\n\ngo 1.27.4\n' > cg/go.mod
printf 'package cg\n\nfunc A() {}\n' > cg/a.go
printf 'package cg\n\n// #include <stdlib.h>\nimport "C"\n\nfunc B() {}\n' > cg/b_cgo.go
(cd cg && go env CGO_ENABLED && go list -f '{{.GoFiles}} {{.CgoFiles}} {{.IgnoredGoFiles}}' . &&
 GOOS=windows go env CGO_ENABLED && GOOS=windows go list -f '{{.GoFiles}} {{.CgoFiles}} {{.IgnoredGoFiles}}' .)

# ---------- K. facts wording
echo "== K x/tools v0.53.0 facts"
grep -n "serializable\|address spaces" "$MC/golang.org/x/tools@v0.53.0/go/analysis/doc.go"
grep -n "facts" "$MC/golang.org/x/tools@v0.53.0/go/analysis/unitchecker/unitchecker.go" | head -12
echo "== done"
