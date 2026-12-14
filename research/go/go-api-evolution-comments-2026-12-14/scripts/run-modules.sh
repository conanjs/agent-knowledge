#!/bin/sh
# Part A: retract, module deprecation, major versions and gorelease, offline.
# Every module lives in a file-based proxy at $W/proxy; nothing is published.
set -u
. /lab/scripts/lib.sh
W=/tmp/work
export GOPROXY=file://$W/proxy GONOSUMDB=example.com GOFLAGS=-mod=mod GOMODCACHE=$W/modcache
PATH=/gobin:$PATH
mkdir -p $W/src $W/proxy
go build -C /lab/scripts/mkproxy -o $W/bin/mkproxy . || exit 1

# add MODULE VERSION TIME: write the tree prepared in $W/src/MODULE@VERSION to the proxy.
add() { $W/bin/mkproxy $W/proxy "$1" "$2" "$W/src/$1@$2" "$3" || exit 1; }
# tree MODULE VERSION: create and enter $W/src/MODULE@VERSION.
tree() { mkdir -p "$W/src/$1@$2" && cd "$W/src/$1@$2" || exit 1; }

section "versions"
go version
go env GOPROXY GONOSUMDB GOFLAGS GOTOOLCHAIN
staticcheck -version

############ example.com/greet: retractions
for v in v1.0.0 v1.0.1 v1.0.2 v1.1.0 v1.1.1; do
	tree example.com/greet $v
	printf 'module example.com/greet\n\ngo 1.27\n' > go.mod
	case $v in
	v1.0.1) body='return ""' ;;            # the bug
	v1.1.0) body='return "HELLO " + name' ;; # tagged from a test branch
	*)      body='return "Hello, " + name' ;;
	esac
	printf 'package greet\n\n// Hello greets name.\nfunc Hello(name string) string { %s }\n' "$body" > greet.go
done
cat >> $W/src/example.com/greet@v1.0.2/go.mod <<'X'

retract v1.0.1 // Hello returns an empty string; use v1.0.2 or later.
X
cat >> $W/src/example.com/greet@v1.1.1/go.mod <<'X'

retract (
	v1.0.1 // Hello returns an empty string; use v1.0.2 or later.
	[v1.1.0, v1.1.1] // v1.1.0 was tagged from a test branch; v1.1.1 only carries this retraction.
)
X
add example.com/greet v1.0.0 2026-12-01T10:00:00Z
add example.com/greet v1.0.1 2026-12-02T10:00:00Z
add example.com/greet v1.0.2 2026-12-03T10:00:00Z
add example.com/greet v1.1.0 2026-12-04T10:00:00Z
add example.com/greet v1.1.1 2026-12-05T10:00:00Z

section "retract: the go.mod files that carry retractions"
show $W/src/example.com/greet@v1.0.2/go.mod $W/src/example.com/greet@v1.1.1/go.mod

mkdir -p $W/app-retract && cd $W/app-retract
printf 'module example.com/app\n\ngo 1.27\n' > go.mod
cat > main.go <<'X'
package main

import (
	"fmt"

	"example.com/greet"
)

func main() { fmt.Printf("%q\n", greet.Hello("lab")) }
X
section "retract: listing versions"
run go list -m -versions example.com/greet
run go list -m -retracted -versions example.com/greet
run go list -m example.com/greet@latest
run go list -m -retracted example.com/greet@latest
section "retract: depending on a retracted version"
run go get example.com/greet@v1.0.1
run go run .
run go mod tidy
run go build ./...
run go list -m -u example.com/greet
run go list -m -u all
run "go list -m -u -json example.com/greet | grep -A3 -E '\"(Version|Retracted)\"'"
run go get example.com/greet@latest
run go run .
section "retract: a retracted version above @latest"
run go get example.com/greet@v1.1.0
run go list -m -u example.com/greet
run go get example.com/greet@upgrade
run go get -u ./...
run go list -m example.com/greet
run go get example.com/greet@latest

############ example.com/oldlog: module deprecation
for v in v1.0.0 v1.1.0; do
	tree example.com/oldlog $v
	if [ $v = v1.1.0 ]; then
		printf '// Deprecated: use example.com/newlog instead; v1.1.0 is the last release.\nmodule example.com/oldlog\n\ngo 1.27\n' > go.mod
	else
		printf 'module example.com/oldlog\n\ngo 1.27\n' > go.mod
	fi
	printf 'package oldlog\n\n// Info formats an informational line.\nfunc Info(msg string) string { return "INFO " + msg }\n' > log.go
	mkdir -p legacy
	printf '// Package legacy formats old-style log lines.\n//\n// Deprecated: use package example.com/oldlog instead.\npackage legacy\n\n// Line formats one line.\nfunc Line(s string) string { return "> " + s }\n' > legacy/legacy.go
done
add example.com/oldlog v1.0.0 2026-12-01T11:00:00Z
add example.com/oldlog v1.1.0 2026-12-06T11:00:00Z

section "deprecated module: go.mod of the latest version, and the deprecated package"
show $W/src/example.com/oldlog@v1.0.0/go.mod $W/src/example.com/oldlog@v1.1.0/go.mod $W/src/example.com/oldlog@v1.1.0/legacy/legacy.go
mkdir -p $W/app-deprecated && cd $W/app-deprecated
printf 'module lab.example/app\n\ngo 1.27\n' > go.mod
cat > main.go <<'X'
package main

import (
	"fmt"

	"example.com/oldlog"
	"example.com/oldlog/legacy"
)

func main() { fmt.Println(oldlog.Info("start"), legacy.Line("x")) }
X
section "deprecated module: what the go command and the linters say"
run go get example.com/oldlog@v1.0.0
run go build ./...
run go list -m -u example.com/oldlog
run "go list -m -u -json example.com/oldlog | grep -E '\"(Version|Deprecated)\"'"
run go list -m -u all
run go get example.com/oldlog@latest
run go vet ./...
run staticcheck ./...

############ example.com/shape and example.com/shape/v2: two majors side by side
tree example.com/shape v1.0.0
printf 'module example.com/shape\n\ngo 1.27\n' > go.mod
cat > shape.go <<'X'
package shape

// Point is a point on a grid.
type Point struct{ X, Y int }

// Norm1 returns |X|+|Y|.
func Norm1(p Point) int { return abs(p.X) + abs(p.Y) }

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}
X
tree example.com/shape/v2 v2.0.0
printf 'module example.com/shape/v2\n\ngo 1.27\n' > go.mod
cat > shape.go <<'X'
// Package shape, major version 2: Norm1 reports overflow instead of wrapping.
package shape

import (
	"errors"
	"math"
)

// Point is a point on a grid.
type Point struct{ X, Y int }

// ErrOverflow is returned when |X|+|Y| does not fit in an int.
var ErrOverflow = errors.New("shape: norm overflows int")

// Norm1 returns |X|+|Y|, or ErrOverflow.
func Norm1(p Point) (int, error) {
	x, y := abs(p.X), abs(p.Y)
	if x < 0 || y < 0 || x > math.MaxInt-y {
		return 0, ErrOverflow
	}
	return x + y, nil
}

func abs(n int) int {
	if n < 0 {
		return -n
	}
	return n
}
X
tree example.com/shape v1.1.0
printf 'module example.com/shape\n\ngo 1.27\n\nrequire example.com/shape/v2 v2.0.0\n' > go.mod
cat > shape.go <<'X'
// Package shape, v1.1.0: implemented on top of example.com/shape/v2.
package shape

import shapev2 "example.com/shape/v2"

// Point is the v2 Point, so values move between the two majors.
type Point = shapev2.Point

// Norm1 returns |X|+|Y|; on overflow it returns 0, as v1 callers ignore errors.
func Norm1(p Point) int {
	n, _ := shapev2.Norm1(p)
	return n
}
X
add example.com/shape v1.0.0 2026-12-01T12:00:00Z
add example.com/shape/v2 v2.0.0 2026-12-07T12:00:00Z
add example.com/shape v1.1.0 2026-12-08T12:00:00Z

mkdir -p $W/app-major && cd $W/app-major
printf 'module lab.example/app\n\ngo 1.27\n' > go.mod
cat > main.go <<'X'
package main

import (
	"fmt"

	"example.com/shape"
	shapev2 "example.com/shape/v2"
)

func main() {
	fmt.Println("v1:", shape.Norm1(shape.Point{X: 3, Y: -4}))
	n, err := shapev2.Norm1(shapev2.Point{X: 3, Y: -4})
	fmt.Println("v2:", n, err)
}
X
cat > mix.go <<'X'
//go:build mix

package main

import (
	"fmt"

	"example.com/shape"
	shapev2 "example.com/shape/v2"
)

// A v2 value handed to a v1 function.
func init() { fmt.Println("mix:", shape.Norm1(shapev2.Point{X: 1, Y: 2})) }
X
cat > switch.go <<'X'
//go:build sw

package main

import (
	"example.com/shape"
	shapev2 "example.com/shape/v2"
)

// kind tells the two majors apart, which only works while their Point types differ.
func kind(v any) string {
	switch v.(type) {
	case shape.Point:
		return "v1"
	case shapev2.Point:
		return "v2"
	}
	return "other"
}
X
section "major versions: one build, both majors"
run go get example.com/shape@v1.0.0 example.com/shape/v2@v2.0.0
run go run .
run go list -m all
section "major versions: a v2 value passed to v1"
run go build -tags mix .
run go build -tags sw .
run go get example.com/shape@v1.1.0
run go run -tags mix .
run go build -tags sw .
run go list -m all

############ gorelease
section "gorelease: base versions in the proxy"
tree example.com/calc v1.0.0
printf 'module example.com/calc\n\ngo 1.27\n' > go.mod
printf 'package calc\n\n// Add returns a+b.\nfunc Add(a, b int) int { return a + b }\n\n// Sub returns a-b.\nfunc Sub(a, b int) int { return a - b }\n' > calc.go
add example.com/calc v1.0.0 2026-12-01T13:00:00Z
tree example.com/calc0 v0.3.0
printf 'module example.com/calc0\n\ngo 1.27\n' > go.mod
cp $W/src/example.com/calc@v1.0.0/calc.go .
add example.com/calc0 v0.3.0 2026-12-01T13:00:00Z
show $W/src/example.com/calc@v1.0.0/calc.go

# scenario NAME MODULE-PATH: a git repository holding the next state of the module.
scenario() { mkdir -p $W/rel/$1 && cd $W/rel/$1 && printf 'module %s\n\ngo 1.27\n' "$2" > go.mod; }
ADD='// Add returns a+b.
func Add(a, b int) int { return a + b }'
SUB='// Sub returns a-b.
func Sub(a, b int) int { return a - b }'
MUL='// Mul returns a*b.
func Mul(a, b int) int { return a * b }'

scenario patch example.com/calc
printf 'package calc\n\n// Add returns a+b. (Comment changed, API unchanged.)\nfunc Add(a, b int) int { return b + a }\n\n%s\n' "$SUB" > calc.go
commit .
scenario minor example.com/calc
printf 'package calc\n\n%s\n\n%s\n\n%s\n' "$ADD" "$SUB" "$MUL" > calc.go
commit .
scenario major example.com/calc
printf 'package calc\n\n%s\n' "$ADD" > calc.go
commit .
scenario v0 example.com/calc0
printf 'package calc\n\n%s\n' "$ADD" > calc.go
commit .
scenario v2 example.com/calc/v2
printf 'package calc\n\n%s\n' "$ADD" > calc.go
commit .

section "gorelease: no API change"
cd $W/rel/patch && run gorelease -base=v1.0.0
section "gorelease: a compatible addition"
cd $W/rel/minor && run gorelease -base=v1.0.0
run gorelease -base=v1.0.0 -version=v1.0.1
run gorelease
section "gorelease: an incompatible change at v1"
cd $W/rel/major && run gorelease -base=v1.0.0
run gorelease -base=v1.0.0 -version=v1.1.0
section "gorelease: an incompatible change at v0"
cd $W/rel/v0 && run gorelease -base=v0.3.0
section "gorelease: the same change as a new major version"
cd $W/rel/v2 && run gorelease -base=example.com/calc@v1.0.0 -version=v2.0.0
run gorelease -base=none -version=v2.0.0
section "gorelease: v1.1.0 of shape, which forwards to v2 through a type alias"
cp -r $W/src/example.com/shape@v1.1.0 $W/rel/shape11 && cd $W/rel/shape11 && go mod tidy && commit .
run gorelease -base=v1.0.0
section "gorelease: the next greet release, after the retractions"
scenario greet example.com/greet
printf 'package greet\n\n// Hello greets name.\nfunc Hello(name string) string { return "Hello, " + name }\n\n// Goodbye says goodbye to name.\nfunc Goodbye(name string) string { return "Goodbye, " + name }\n' > greet.go
cp $W/src/example.com/greet@v1.1.1/go.mod go.mod
commit .
run gorelease
run gorelease -base=v1.0.2 -version=v1.1.0
run gorelease -base=v1.0.2 -version=v1.2.0
