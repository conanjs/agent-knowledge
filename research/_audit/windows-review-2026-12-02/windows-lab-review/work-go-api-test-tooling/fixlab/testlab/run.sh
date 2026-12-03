#!/bin/sh
# Lab for knowledge/go/best-practices/testing.md (GB-T1..GB-T7), rebuilt from the doc's description.
set -u
cd "$(dirname "$0")"
rm -rf m && mkdir -p m && cd m
cat > go.mod <<'EOF'
module lab.example/testlab

go 1.27.4
EOF
mkdir -p helper cmpx golden/testdata/notapkg shuffle cover iot short

# ---- GB-T1 t.Helper
cat > helper/helper_test.go <<'EOF'
package helper

import "testing"

func check(t *testing.T, got, want int) {
	if got != want {
		t.Errorf("got %d, want %d", got, want)
	}
}

func checkH(t *testing.T, got, want int) {
	t.Helper()
	if got != want {
		t.Errorf("got %d, want %d", got, want)
	}
}

func TestNoHelper(t *testing.T) { check(t, 2, 3) }
func TestHelper(t *testing.T)   { checkH(t, 2, 3) }
EOF
echo "== GB-T1"; go test ./helper 2>&1 | grep -E 'helper_test|FAIL' | head

# ---- GB-T2 go-cmp
cat > cmpx/cmpx_test.go <<'EOF'
package cmpx

import (
	"encoding/json"
	"math"
	"reflect"
	"testing"
	"time"

	"github.com/google/go-cmp/cmp"
	"github.com/google/go-cmp/cmp/cmpopts"
)

type Order struct {
	ID    int
	Items []string
	At    time.Time
}

type secret struct{ a, b int }

func TestCmp(t *testing.T) {
	var nilS []string
	empty := []string{}
	t.Logf("nil vs empty: DeepEqual=%v cmp.Equal=%v EquateEmpty=%v", reflect.DeepEqual(nilS, empty), cmp.Equal(nilS, empty), cmp.Equal(nilS, empty, cmpopts.EquateEmpty()))

	o := Order{ID: 1, Items: []string{"pen"}, At: time.Now()}
	b, _ := json.Marshal(o)
	var o2 Order
	_ = json.Unmarshal(b, &o2)
	t.Logf("json round trip: DeepEqual=%v cmp.Equal=%v time.Equal=%v", reflect.DeepEqual(o, o2), cmp.Equal(o, o2), o.At.Equal(o2.At))
	t.Logf("loc before=%v after=%v", o.At.Location(), o2.At.Location())
	// strip the monotonic reading only: is DeepEqual still false?
	o3 := o
	o3.At = o.At.Round(0)
	t.Logf("after Round(0) (no monotonic): DeepEqual(o3,o2)=%v", reflect.DeepEqual(o3, o2))
	o4 := o
	o4.At = o.At.Round(0).UTC()
	t.Logf("after Round(0).UTC(): DeepEqual(o4,o2)=%v", reflect.DeepEqual(o4, o2))

	got := Order{ID: 1, Items: []string{"pencil"}}
	want := Order{ID: 1, Items: []string{"pen"}}
	t.Logf("DeepEqual=%v\ncmp.Diff(want,got):\n%s", reflect.DeepEqual(want, got), cmp.Diff(want, got))

	func() {
		defer func() { t.Logf("cmp.Equal unexported: recovered=%v", recover() != nil) }()
		cmp.Equal(secret{1, 2}, secret{1, 2})
	}()
	t.Logf("AllowUnexported: %v", cmp.Equal(secret{1, 2}, secret{1, 3}, cmp.AllowUnexported(secret{})))

	// is DeepEqual "byte by byte"?
	type F struct{ V float64 }
	negZero := math.Copysign(0, -1)
	t.Logf("DeepEqual(+0,-0)=%v DeepEqual(NaN,NaN)=%v", reflect.DeepEqual(F{0}, F{negZero}), reflect.DeepEqual(F{math.NaN()}, F{math.NaN()}))
	x, y := 1, 1
	type P struct{ p *int }
	t.Logf("DeepEqual pointers to equal ints at different addresses=%v", reflect.DeepEqual(P{&x}, P{&y}))
}
EOF

# ---- GB-T3 golden files
mkdir -p golden
cat > golden/testdata/notapkg/x.go <<'EOF'
package notapkg
this is not Go
EOF
cat > golden/render.go <<'EOF'
package golden

import "fmt"

type Line struct {
	SKU string
	Qty int
}

func Render(ls []Line) string {
	s := ""
	for _, l := range ls {
		s += fmt.Sprintf("%-9s%3d\n", l.SKU, l.Qty)
	}
	return s
}
EOF
cat > golden/render_test.go <<'EOF'
package golden

import (
	"flag"
	"os"
	"path/filepath"
	"testing"
)

var update = flag.Bool("update", false, "rewrite testdata/*.golden")

func TestRender(t *testing.T) {
	got := Render([]Line{{"BOOK-1", 2}, {"PEN-22", 10}})
	path := filepath.Join("testdata", t.Name()+".golden")
	if *update {
		if err := os.WriteFile(path, []byte(got), 0o644); err != nil {
			t.Fatal(err)
		}
	}
	want, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	if got != string(want) {
		t.Errorf("-%q\n+%q", want, got)
	}
}
EOF

# ---- GB-T4 shuffle
cat > shuffle/reg.go <<'EOF'
package shuffle

var reg []string

func Register(s string) { reg = append(reg, s) }
func Count() int        { return len(reg) }
EOF
cat > shuffle/reg_test.go <<'EOF'
package shuffle

import "testing"

func TestA(t *testing.T)                 {}
func TestRegister(t *testing.T)          { Register("x") }
func TestCountAfterRegister(t *testing.T) {
	if Count() != 1 {
		t.Fatalf("Count() = %d, want 1", Count())
	}
}
func TestB(t *testing.T) {}
EOF

# ---- GB-T5 cover
mkdir -p cover/cmd/app
cat > cover/cmd/app/main.go <<'EOF'
package main

import (
	"fmt"
	"os"
	"strconv"
)

func classify(n int) string {
	if n > 0 {
		return "positive"
	}
	if n < 0 {
		return "negative"
	}
	return "zero"
}

func main() {
	for _, a := range os.Args[1:] {
		n, _ := strconv.Atoi(a)
		fmt.Println(a, classify(n))
	}
}
EOF

# ---- GB-T6 iotest
cat > iot/hdr.go <<'EOF'
package iot

import (
	"errors"
	"io"
)

var ErrShort = errors.New("short header")

func ReadHeaderBuggy(r io.Reader) error {
	var h [8]byte
	n, err := r.Read(h[:8])
	if err != nil {
		return err
	}
	if n < 8 {
		return ErrShort
	}
	return nil
}

func ReadHeaderFixed(r io.Reader) error {
	var h [8]byte
	_, err := io.ReadFull(r, h[:])
	return err
}
EOF
cat > iot/hdr_test.go <<'EOF'
package iot

import (
	"errors"
	"io"
	"strings"
	"testing"
	"testing/iotest"
)

func TestHdr(t *testing.T) {
	const in = "HEADER01payload"
	for _, c := range []struct {
		name string
		mk   func() io.Reader
	}{
		{"strings", func() io.Reader { return strings.NewReader(in) }},
		{"OneByte", func() io.Reader { return iotest.OneByteReader(strings.NewReader(in)) }},
		{"Half", func() io.Reader { return iotest.HalfReader(strings.NewReader(in)) }},
	} {
		t.Logf("%s: buggy=%v fixed=%v", c.name, ReadHeaderBuggy(c.mk()), ReadHeaderFixed(c.mk()))
	}
	boom := errors.New("disk on fire")
	err := ReadHeaderFixed(iotest.ErrReader(boom))
	t.Logf("ErrReader: %v errors.Is=%v", err, errors.Is(err, boom))
	if err := iotest.TestReader(strings.NewReader(in), []byte(in)); err != nil {
		t.Fatal(err)
	}
	t.Log("TestReader on strings.Reader: ok")
}
EOF

# ---- GB-T7 short
cat > short/short_test.go <<'EOF'
package short

import (
	"testing"
	"time"
)

func TestFast(t *testing.T) {}
func TestSlowIntegration(t *testing.T) {
	if testing.Short() {
		t.Skip("slow")
	}
	time.Sleep(300 * time.Millisecond)
}
EOF

go get github.com/google/go-cmp@v0.7.0 >/dev/null 2>&1
echo "== GB-T2"; go test -v -run TestCmp ./cmpx 2>&1 | sed -n '1,40p'
echo "== GB-T3 go list ./..."; go list ./...
echo "== GB-T3 go vet ./..."; go vet ./... && echo "vet ok"
echo "== GB-T3 first run"; go test ./golden 2>&1 | head -5
echo "== GB-T3 -update"; go test ./golden -update; echo "exit=$?"
echo "== GB-T3 rerun"; go test -count=1 ./golden
sed -i 's/%3d/%4d/' golden/render.go
echo "== GB-T3 after format change"; go test -count=1 ./golden 2>&1 | head -6
echo "== GB-T4 file order"; go test -count=1 -v ./shuffle 2>&1 | grep -E '^(---|ok|FAIL)'
for s in 1 2 3 4 5 6; do printf "seed %s: " $s; go test -count=1 -shuffle=$s ./shuffle 2>&1 | tr '\n' ' ' | cut -c1-160; echo; done
echo "== GB-T5 cover"
cd cover && go build -cover -o /tmp/app ./cmd/app && rm -rf covdata && mkdir covdata
GOCOVERDIR=covdata /tmp/app 5 -3; ls covdata | wc -l; go tool covdata percent -i=covdata; go tool covdata func -i=covdata
GOCOVERDIR=covdata /tmp/app 0; go tool covdata percent -i=covdata
echo "-- without GOCOVERDIR:"; /tmp/app 1
cd ..
echo "== GB-T6"; go test -v ./iot 2>&1 | grep -E 'hdr_test|ok|FAIL'
echo "== GB-T7"; go test -count=1 -short -v ./short 2>&1 | grep -E 'SKIP|^ok'; go test -count=1 -v ./short 2>&1 | grep -E 'PASS: TestSlow|^ok'
echo "== go help testflag (shuffle)"; go help testflag | grep -A6 -- '-shuffle'
echo "== go help packages (testdata)"; go help packages | grep -B1 -A2 testdata
