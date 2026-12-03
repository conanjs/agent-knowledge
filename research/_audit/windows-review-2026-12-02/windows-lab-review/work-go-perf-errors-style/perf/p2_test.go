package lab

import (
	"bytes"
	"fmt"
	"io"
	"regexp"
	"runtime"
	"strconv"
	"strings"
	"testing"
)

var sinkMap map[int]int

func liveAfter(f func()) uint64 {
	var a, b runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&a)
	f()
	runtime.GC()
	runtime.ReadMemStats(&b)
	return b.HeapAlloc - a.HeapAlloc
}

func TestP2(t *testing.T) {
	for _, n := range []int{1000, 100000} {
		n := n
		measure(t, fmt.Sprintf("map nohint n=%d", n), 5, func() {
			m := make(map[int]int)
			for i := 0; i < n; i++ {
				m[i] = i
			}
			sinkMap = m
		})
		measure(t, fmt.Sprintf("map hint n=%d", n), 5, func() {
			m := make(map[int]int, n)
			for i := 0; i < n; i++ {
				m[i] = i
			}
			sinkMap = m
		})
		sinkMap = nil
		l1 := liveAfter(func() {
			m := make(map[int]int)
			for i := 0; i < n; i++ {
				m[i] = i
			}
			sinkMap = m
		})
		sinkMap = nil
		runtime.GC()
		l2 := liveAfter(func() {
			m := make(map[int]int, n)
			for i := 0; i < n; i++ {
				m[i] = i
			}
			sinkMap = m
		})
		t.Logf("live n=%d nohint=%d hint=%d", n, l1, l2)
		sinkMap = nil
	}
}

var sinkStr string
var sinkBytes []byte

func TestP3(t *testing.T) {
	parts := make([]string, 1000)
	for i := range parts {
		parts[i] = fmt.Sprintf("p%07d", i) // 8 bytes
	}
	measure(t, "+=", 3, func() {
		s := ""
		for i, p := range parts {
			if i > 0 {
				s += "," + p
			} else {
				s = p
			}
		}
		sinkStr = s
	})
	measure(t, "Sprintf", 3, func() {
		s := ""
		for i, p := range parts {
			if i > 0 {
				s = fmt.Sprintf("%s,%s", s, p)
			} else {
				s = p
			}
		}
		sinkStr = s
	})
	measure(t, "Builder no Grow", 3, func() {
		var b strings.Builder
		for i, p := range parts {
			if i > 0 {
				b.WriteByte(',')
			}
			b.WriteString(p)
		}
		sinkStr = b.String()
	})
	measure(t, "Fprintf into Builder", 3, func() {
		var b strings.Builder
		for _, p := range parts {
			fmt.Fprintf(&b, "%s,", p)
		}
		sinkStr = b.String()
	})
	measure(t, "Builder Grow", 3, func() {
		var b strings.Builder
		b.Grow(len(parts) * 9)
		for i, p := range parts {
			if i > 0 {
				b.WriteByte(',')
			}
			b.WriteString(p)
		}
		sinkStr = b.String()
	})
	measure(t, "strings.Join", 3, func() { sinkStr = strings.Join(parts, ",") })
	nums := make([]int, 1000)
	for i := range nums {
		nums[i] = 100000 + i*37
	}
	measure(t, "Fprintf %d,", 3, func() {
		var b strings.Builder
		for _, n := range nums {
			fmt.Fprintf(&b, "%d,", n)
		}
		sinkStr = b.String()
	})
	measure(t, "strconv.Itoa into Builder", 3, func() {
		var b strings.Builder
		for _, n := range nums {
			b.WriteString(strconv.Itoa(n))
			b.WriteByte(',')
		}
		sinkStr = b.String()
	})
	buf := make([]byte, 0, 64)
	measure(t, "AppendInt reused", 3, func() {
		for _, n := range nums {
			buf = strconv.AppendInt(buf[:0], int64(n), 10)
		}
		sinkBytes = buf
	})
	x := 42
	measure(t, "fmt.Sprint(42)", 100, func() { sinkStr = fmt.Sprint(x) })
	measure(t, "strconv.Itoa(42)", 100, func() { sinkStr = strconv.Itoa(x) })
}

var sinkBool bool
var sinkInt int
var globalStr string
var keepMap = map[string]int{}

//go:noinline
func useStr(s string) int { return len(s) }

type countW struct{ n int }

func (c *countW) Write(p []byte) (int, error) { c.n += len(p); return len(p), nil }

func TestP4(t *testing.T) {
	b10 := bytes.Repeat([]byte("a"), 10)
	b100 := bytes.Repeat([]byte("a"), 100)
	s100 := string(b100)
	m := map[string]int{string(b10): 1, s100: 2}
	measure(t, "m[string(b)] 10", 100, func() { sinkInt = m[string(b10)] })
	measure(t, "m[string(b)] 100", 100, func() { sinkInt = m[string(b100)] })
	measure(t, "string(b)==s 100", 100, func() { sinkBool = string(b100) == s100 })
	measure(t, "string(b1)==string(b2) 100", 100, func() { sinkBool = string(b100) == string(b100) })
	measure(t, "switch string(b) 100", 100, func() {
		switch string(b100) {
		case "x":
			sinkInt = 1
		case s100:
			sinkInt = 2
		}
	})
	measure(t, "range []byte(s) 100", 100, func() {
		n := 0
		for _, c := range []byte(s100) {
			n += int(c)
		}
		sinkInt = n
	})
	var w io.Writer = &countW{}
	measure(t, "io.WriteString 100", 100, func() { io.WriteString(w, s100) })
	measure(t, "w.Write([]byte(s)) 100", 100, func() { w.Write([]byte(s100)) })
	measure(t, "useStr(string(b)) 10", 100, func() { sinkInt = useStr(string(b10)) })
	measure(t, "useStr(string(b)) 100", 100, func() { sinkInt = useStr(string(b100)) })
	measure(t, "strings.Contains(string(b)) 100", 100, func() { sinkBool = strings.Contains(string(b100), "b") })
	measure(t, "bytes.Contains 100", 100, func() { sinkBool = bytes.Contains(b100, []byte("b")) })
	measure(t, "range string(b) 100", 100, func() {
		n := 0
		for _, r := range string(b100) {
			n += int(r)
		}
		sinkInt = n
	})
	measure(t, "global = string(b) 10", 100, func() { globalStr = string(b10) })
}

var sinkAny any

type s24 struct{ a, b, c int64 }
type s1 struct{ a byte }
type s0 struct{}

func count(args ...any) int { return len(args) }

func sum[T int | float64](xs []T) T {
	var t T
	for _, x := range xs {
		t += x
	}
	return t
}

func TestP5(t *testing.T) {
	vals := []int{7, 255, 256, 1000000}
	for _, v := range vals {
		v := v
		measure(t, fmt.Sprintf("any(int %d)", v), 100, func() { sinkAny = v })
	}
	f0, f15 := 0.0, 1.5
	measure(t, "any(float 0)", 100, func() { sinkAny = f0 })
	measure(t, "any(float 1.5)", 100, func() { sinkAny = f15 })
	bv := true
	measure(t, "any(bool)", 100, func() { sinkAny = bv })
	es := ""
	measure(t, "any(empty string)", 100, func() { sinkAny = es })
	hs := strings.Repeat("hello", 1)[:5]
	measure(t, "any(nonconst hello)", 100, func() { sinkAny = hs })
	measure(t, "any(const hello)", 100, func() { sinkAny = "hello" })
	st := s24{1, 2, 3}
	measure(t, "any(24-byte struct)", 100, func() { sinkAny = st })
	p := &st
	measure(t, "any(pointer)", 100, func() { sinkAny = p })
	one := s1{1}
	measure(t, "any(1-byte struct)", 100, func() { sinkAny = one })
	measure(t, "any(zero-size struct)", 100, func() { sinkAny = s0{} })
	a, b := 256, 1000000
	measure(t, "Sprintf 256,1000000", 100, func() { sinkStr = fmt.Sprintf("%d-%d", a, b) })
	c, d := 7, 255
	measure(t, "Sprintf 7,255", 100, func() { sinkStr = fmt.Sprintf("%d-%d", c, d) })
	measure(t, "count(a,b)", 100, func() { sinkInt = count(a, b) })
	xs := make([]int, 100)
	measure(t, "generic sum", 100, func() { sinkInt = sum(xs) })
}

type Point struct{ X, Y float64 }

func NewPoint(x, y float64) *Point { return &Point{x, y} }

//go:noinline
func NewPointNoInline(x, y float64) *Point { return &Point{x, y} }

func MakePoint(x, y float64) Point { return Point{x, y} }

var globalPoint *Point
var sinkF float64

func TestP6(t *testing.T) {
	x, y := 1.0, 2.0
	measure(t, "inlined NewPoint local", 100, func() { p := NewPoint(x, y); sinkF = p.X + p.Y })
	measure(t, "noinline NewPoint local", 100, func() { p := NewPointNoInline(x, y); sinkF = p.X + p.Y })
	measure(t, "MakePoint", 100, func() { p := MakePoint(x, y); sinkF = p.X + p.Y })
	measure(t, "inlined NewPoint global", 100, func() { globalPoint = NewPoint(x, y) })
}

type closer struct{ n *int }

func (c closer) Close() error { *c.n++; return nil }

func oneDefer(n *int) {
	c := closer{n}
	defer c.Close()
	*n++
}

func loopDefer(k int, n *int) {
	for i := 0; i < k; i++ {
		c := closer{n}
		defer c.Close()
	}
}

func TestP12(t *testing.T) {
	n := 0
	measure(t, "one defer", 100, func() { oneDefer(&n) })
	measure(t, "defer in loop k=1", 100, func() { loopDefer(1, &n) })
	measure(t, "defer in loop k=10", 100, func() { loopDefer(10, &n) })
}

var orderID = regexp.MustCompile(`^order-\d+$`)

func TestP13(t *testing.T) {
	in := []string{"order-12345", "bad id"}
	measure(t, "package-level regexp", 100, func() {
		for _, s := range in {
			sinkBool = orderID.MatchString(s)
		}
	})
	measure(t, "MustCompile per call", 100, func() {
		re := regexp.MustCompile(`^order-\d+$`)
		for _, s := range in {
			sinkBool = re.MatchString(s)
		}
	})
	measure(t, "regexp.MatchString per call", 100, func() {
		for _, s := range in {
			sinkBool, _ = regexp.MatchString(`^order-\d+$`, s)
		}
	})
}
