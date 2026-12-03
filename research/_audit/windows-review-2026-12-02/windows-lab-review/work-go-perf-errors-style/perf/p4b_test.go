package lab

import (
	"bytes"
	"fmt"
	"io"
	"os"
	"strings"
	"testing"
)

type plainW struct{ n int }

func (c *plainW) Write(p []byte) (int, error) { c.n += int(p[0]); return len(p), nil }

type strW struct{ n int }

func (c *strW) Write(p []byte) (int, error)       { c.n += int(p[0]); return len(p), nil }
func (c *strW) WriteString(s string) (int, error) { c.n += int(s[0]); return len(s), nil }

//go:noinline
func opaque(w io.Writer) io.Writer { return w }

var gI256, gI1e6, gI7, gI255 = 256, 1000000, 7, 255
var gF0, gF15 = 0.0, 1.5
var gHello = "hello"
var gS24 = s24{1, 2, 3}

func TestP4b(t *testing.T) {
	b100 := bytes.Repeat([]byte("a"), 100)
	measure(t, "switch string(b) const cases 100", 100, func() {
		switch string(b100) {
		case "x":
			sinkInt = 1
		case "yy":
			sinkInt = 2
		}
	})
	s100 := strings.Repeat("a", 100)
	pw := opaque(&plainW{})
	sw := opaque(&strW{})
	var bb bytes.Buffer
	bw := opaque(&bb)
	measure(t, "io.WriteString plain Writer 100", 100, func() { io.WriteString(pw, s100) })
	measure(t, "pw.Write([]byte(s)) 100", 100, func() { pw.Write([]byte(s100)) })
	measure(t, "io.WriteString StringWriter 100", 100, func() { io.WriteString(sw, s100) })
	measure(t, "sw.Write([]byte(s)) 100", 100, func() { sw.Write([]byte(s100)) })
	measure(t, "io.WriteString bytes.Buffer 100", 100, func() { bb.Reset(); io.WriteString(bw, s100) })
	measure(t, "bw.Write([]byte(s)) bytes.Buffer 100", 100, func() { bb.Reset(); bw.Write([]byte(s100)) })
}

func TestP5b(t *testing.T) {
	measure(t, "any(int 7)", 100, func() { sinkAny = gI7 })
	measure(t, "any(int 255)", 100, func() { sinkAny = gI255 })
	measure(t, "any(int 256)", 100, func() { sinkAny = gI256 })
	measure(t, "any(int 1e6)", 100, func() { sinkAny = gI1e6 })
	measure(t, "any(float 0)", 100, func() { sinkAny = gF0 })
	measure(t, "any(float 1.5)", 100, func() { sinkAny = gF15 })
	measure(t, "any(nonconst hello)", 100, func() { sinkAny = gHello })
	measure(t, "any(24-byte struct)", 100, func() { sinkAny = gS24 })
	measure(t, "Sprintf 256,1000000", 100, func() { sinkStr = fmt.Sprintf("%d-%d", gI256, gI1e6) })
	measure(t, "Sprintf 7,255", 100, func() { sinkStr = fmt.Sprintf("%d-%d", gI7, gI255) })
	measure(t, "count(256,1e6)", 100, func() { sinkInt = count(gI256, gI1e6) })
}

func loopDeferFile(names []string) {
	for _, n := range names {
		f, err := os.Open(n)
		if err != nil {
			continue
		}
		defer f.Close()
	}
}

func loopDeferFunc(k int, n *int) {
	for i := 0; i < k; i++ {
		defer func() { *n++ }()
	}
}

func loopDeferIface(k int, c io.Closer) {
	for i := 0; i < k; i++ {
		defer c.Close()
	}
}

func TestP12b(t *testing.T) {
	one := []string{"/etc/hostname"}
	ten := []string{}
	for i := 0; i < 10; i++ {
		ten = append(ten, "/etc/hostname")
	}
	measure(t, "loop defer f.Close k=1 (incl Open)", 50, func() { loopDeferFile(one) })
	measure(t, "loop defer f.Close k=10 (incl Open)", 50, func() { loopDeferFile(ten) })
	n := 0
	measure(t, "loop defer func(){} k=1", 100, func() { loopDeferFunc(1, &n) })
	measure(t, "loop defer func(){} k=10", 100, func() { loopDeferFunc(10, &n) })
	var c io.Closer = closer{&n}
	measure(t, "loop defer iface.Close k=1", 100, func() { loopDeferIface(1, c) })
	measure(t, "loop defer iface.Close k=10", 100, func() { loopDeferIface(10, c) })
}
