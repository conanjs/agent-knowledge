#!/bin/sh
# Lab for knowledge/go/best-practices/tooling-and-ci.md (GB-L1..GB-L9), rebuilt from the doc's description.
set -u
cd "$(dirname "$0")"
rm -rf m && mkdir -p m && cd m

# ---- GB-L1 gofmt gate
mkdir -p fmtbad fmtugly
printf 'package p\n\nfunc Add(a int { return a }\n' > fmtbad/bad.go
printf 'package p\n\nfunc  Add(a int,b int)int{ return a+b }\n' > fmtugly/ugly.go
echo "== GB-L1 parse error"
gofmt -l fmtbad; echo "gofmt exit=$?"
sh -c 'test -z "$(gofmt -l fmtbad)"'; echo "usual gate exit=$?"
sh -c 'out=$(gofmt -l fmtbad 2>&1) && test -z "$out"'; echo "fixed gate exit=$?"
bash -c 'set -o pipefail; test -z "$(gofmt -l fmtbad)"'; echo "usual gate under bash pipefail exit=$?"
bash -e -c 'test -z "$(gofmt -l fmtbad)"'; echo "usual gate under bash -e exit=$?"
echo "== GB-L1 unformatted valid file"
sh -c 'test -z "$(gofmt -l fmtugly)"'; echo "usual gate exit=$?"
sh -c 'out=$(gofmt -l fmtugly 2>&1) && test -z "$out"'; echo "fixed gate exit=$?"
echo "== GB-L1 fixed gate on a clean dir"
mkdir -p fmtok && printf 'package p\n\nfunc Add(a, b int) int { return a + b }\n' > fmtok/ok.go
sh -c 'out=$(gofmt -l fmtok 2>&1) && test -z "$out"'; echo "fixed gate exit=$?"

# ---- GB-L2 goimports grouping
mkdir -p imp && cd imp
printf 'module lab.example/fmtlab\n\ngo 1.27.4\n' > go.mod
mkdir -p internal/greet/words
printf 'package words\n\nconst Hi = "hi"\n' > internal/greet/words/words.go
cat > internal/greet/greet.go <<'EOF'
package greet

import (
	"fmt"
	"lab.example/fmtlab/internal/greet/words"
	"strings"
)

func Greet(n string) string { return fmt.Sprint(words.Hi, " ", strings.ToUpper(n)) }
EOF
echo "== GB-L2"; echo "gofmt -l:"; gofmt -l internal; echo "goimports -l:"; goimports -l .; goimports -d internal/greet/greet.go
cd ..

# ---- GB-L3 linters on dropped errors
mkdir -p lint && cd lint
printf 'module lab.example/lint\n\ngo 1.27.4\n' > go.mod
cat > lint.go <<'EOF'
package lint

import (
	"bufio"
	"encoding/json"
	"os"
	"strings"
)

type Report struct{ N int }

func Write(path string, r Report) error {
	f, err := os.Create(path)
	if err != nil {
		return err
	}
	defer f.Close()
	w := bufio.NewWriter(f)
	json.NewEncoder(w).Encode(r)
	w.Flush()
	tmp := path + ".tmp"
	_ = os.Remove(tmp)
	err = os.Chmod(path, 0o600)
	strings.TrimSpace(path)
	return nil
}
EOF
cat > .golangci.yml <<'EOF'
version: "2"
linters:
  default: standard
EOF
echo "== GB-L3 go vet"; go vet ./...; echo "exit=$?"
echo "== GB-L3 errcheck"; errcheck ./...; echo "exit=$?"; echo "-- errcheck -blank"; errcheck -blank ./...; echo "exit=$?"
echo "== GB-L3 staticcheck"; staticcheck ./...; echo "exit=$?"
echo "== GB-L3 golangci-lint"; golangci-lint version; golangci-lint run ./...; echo "exit=$?"
echo "-- golangci-lint linters (enabled by this config)"; golangci-lint linters 2>&1 | sed -n '1,12p'
echo "-- golangci-lint with uniq-by-line off"
printf 'version: "2"\nlinters:\n  default: standard\noutput:\n  show-stats: true\nissues:\n  uniq-by-line: false\n' > /tmp/nouniq.yml
golangci-lint run -c /tmp/nouniq.yml ./...; echo "exit=$?"
cd ..

# ---- GB-L4 / L5 / L6 tool directive, tidy -diff, generate
mkdir -p tooldir && cd tooldir
git init -q . && git config user.email lab@example.invalid && git config user.name lab
printf 'module lab.example/tooldir\n\ngo 1.27.4\n' > go.mod
cat > color.go <<'EOF'
package tooldir

//go:generate stringer -type=Color

type Color int

const (
	Red Color = iota
	Green
)
EOF
echo "== GB-L4 go generate with bare stringer (no binary on PATH)"
PATH=/usr/local/go/bin:/usr/bin:/bin go generate ./...; echo "exit=$?"
echo "== GB-L4 go get -tool"; go get -tool golang.org/x/tools/cmd/stringer@v0.53.0; echo "exit=$?"; cat go.mod
echo "== GB-L5 go mod tidy -diff right after go get -tool"; go mod tidy -diff; echo "exit=$?"
go mod tidy; echo "== after go mod tidy"; go mod tidy -diff; echo "exit=$?"
sed -i 's|//go:generate stringer|//go:generate go tool stringer|' color.go
echo "== GB-L4 go generate with go tool stringer"; PATH=/usr/local/go/bin:/usr/bin:/bin go generate ./...; echo "exit=$?"; head -1 color_string.go
git add -A && git commit -qm init
echo "== GB-L6 regenerate on clean commit"; go generate ./... && git diff --exit-code --stat; echo "exit=$?"
echo "== GB-L6 stale generated file (constant added, not regenerated)"
printf '\nconst Blue Color = 2\n' >> color.go; git commit -qam "add Blue without regenerating"
go generate ./... && git diff --exit-code --stat; echo "exit=$?"
git checkout -q -- . ; git reset -q --hard
echo "== GB-L6 new generate directive whose output was never committed"
mkdir -p shape && cat > shape/shape.go <<'EOF'
package shape

//go:generate go tool stringer -type=Kind

type Kind int

const (
	Circle Kind = iota
	Square
)
EOF
git add shape/shape.go && git commit -qm "add shape without generated file"
go generate ./... && git diff --exit-code --stat; echo "git diff exit=$?"; git status --porcelain
cd ..

# ---- GB-L7 IgnoredGoFiles
mkdir -p goos && cd goos
printf 'module lab.example/goos\n\ngo 1.27.4\n' > go.mod
printf 'package goos\n\nfunc A() {}\n' > a.go
printf '//go:build windows\n\npackage goos\n\nfunc W() {}\n' > only_windows.go
echo "== GB-L7"; go list -f '{{.IgnoredGoFiles}}' ./...; GOOS=windows go list -f '{{.IgnoredGoFiles}} {{.GoFiles}}' ./...
cd ..

# ---- GB-L8 release flags
mkdir -p app && cd app
git init -q . && git config user.email lab@example.invalid && git config user.name lab
printf 'module lab.example/app\n\ngo 1.27.4\n' > go.mod
cat > main.go <<'EOF'
package main

import "fmt"

var version = "dev"

func main() { fmt.Println("version:", version) }
EOF
git add -A && git commit -qm init && touch dirty.txt
echo "== GB-L8"
go build -o /tmp/plain . && go build -trimpath -o /tmp/trim . && go build -ldflags='-s -w' -o /tmp/sw . && go build -ldflags='-s' -o /tmp/s . && go build -trimpath -ldflags='-X main.version=v1.4.0' -o /tmp/rel .
echo "plain /src-path hits: $(strings /tmp/plain | grep -c "$(pwd)")  trimpath hits: $(strings /tmp/trim | grep -c "$(pwd)")"
ls -l /tmp/plain /tmp/sw /tmp/s | awk '{print $5, $9}'
go tool nm /tmp/sw 2>&1 | head -2; go tool nm /tmp/s 2>&1 | head -2
echo "DWARF sections: plain=$(readelf -S /tmp/plain 2>/dev/null | grep -c debug_) s=$(readelf -S /tmp/s 2>/dev/null | grep -c debug_) sw=$(readelf -S /tmp/sw 2>/dev/null | grep -c debug_)"
/tmp/rel; go version -m /tmp/rel | grep -E 'CGO_ENABLED|vcs|-trimpath|mod'
cd ..

# ---- GB-L9 static binaries
mkdir -p stat && cd stat
printf 'module lab.example/stat\n\ngo 1.27.4\n' > go.mod
mkdir -p plain withnet withuser
printf 'package main\n\nimport "fmt"\n\nfunc main() { fmt.Println("hi") }\n' > plain/main.go
printf 'package main\n\nimport (\n\t"fmt"\n\t_ "net"\n)\n\nfunc main() { fmt.Println("hi") }\n' > withnet/main.go
printf 'package main\n\nimport (\n\t"fmt"\n\t_ "os/user"\n)\n\nfunc main() { fmt.Println("hi") }\n' > withuser/main.go
echo "== GB-L9 (CGO_ENABLED=$(go env CGO_ENABLED))"
for p in plain withnet withuser; do go build -o /tmp/$p ./$p; printf "%s: " $p; ldd /tmp/$p 2>&1 | tr '\n' ' '; echo; done
CGO_ENABLED=0 go build -o /tmp/withnet0 ./withnet; printf "withnet CGO_ENABLED=0: "; ldd /tmp/withnet0 2>&1
go build -tags netgo,osusergo -o /tmp/withnettags ./withnet; printf "withnet -tags netgo,osusergo (cgo on): "; ldd /tmp/withnettags 2>&1
cd ..
