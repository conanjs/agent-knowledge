package lab

import (
	"bufio"
	"bytes"
	"io"
	"runtime"
	"slices"
	"strings"
	"testing"
)

type callW struct{ calls, bytes int }

func (c *callW) Write(p []byte) (int, error) { c.calls++; c.bytes += len(p); return len(p), nil }

type callR struct {
	calls, left int
}

func (c *callR) Read(p []byte) (int, error) {
	c.calls++
	if c.left == 0 {
		return 0, io.EOF
	}
	n := len(p)
	if n > c.left {
		n = c.left
	}
	c.left -= n
	return n, nil
}

func pieces() [][]byte {
	var out [][]byte
	total := 0
	for i := 0; i < 30000; i++ {
		// sizes 1..6 bytes, total near 98,890 like the doc; exact pieces unknown
		n := 1 + (i*7)%6
		out = append(out, bytes.Repeat([]byte("x"), n))
		total += n
	}
	return out
}

func TestP8(t *testing.T) {
	ps := pieces()
	total := 0
	for _, p := range ps {
		total += len(p)
	}
	w := &callW{}
	for _, p := range ps {
		w.Write(p)
	}
	t.Logf("pieces=%d bytes=%d unbuffered calls=%d", len(ps), total, w.calls)
	for _, size := range []int{4096, 64 << 10} {
		w := &callW{}
		bw := bufio.NewWriterSize(w, size)
		for _, p := range ps {
			bw.Write(p)
		}
		before, buffered := w.calls, bw.Buffered()
		bw.Flush()
		t.Logf("bufio %d: calls before Flush=%d buffered=%d after Flush=%d", size, before, buffered, w.calls)
	}
	r := &callR{left: 100000}
	b := make([]byte, 1)
	for {
		if _, err := r.Read(b); err != nil {
			break
		}
	}
	t.Logf("direct reads: %d", r.calls)
	r = &callR{left: 100000}
	br := bufio.NewReader(r)
	for {
		if _, err := br.ReadByte(); err != nil {
			break
		}
	}
	t.Logf("bufio ReadByte reads: %d", r.calls)
}

func heapKiB() uint64 {
	var m runtime.MemStats
	runtime.GC()
	runtime.GC()
	runtime.ReadMemStats(&m)
	return m.HeapAlloc / 1024
}

func TestP9(t *testing.T) {
	base := heapKiB()
	m := make(map[int]int)
	for i := 0; i < 1000000; i++ {
		m[i] = i
	}
	t.Logf("full: %d KiB", heapKiB()-base)
	for k := range m {
		delete(m, k)
	}
	t.Logf("after delete all: %d KiB len=%d", heapKiB()-base, len(m))
	for i := 0; i < 1000000; i++ {
		m[i] = i
	}
	clear(m)
	t.Logf("after clear: %d KiB", heapKiB()-base)
	refill := testing.AllocsPerRun(1, func() {
		for i := 0; i < 1000000; i++ {
			m[i] = i
		}
		clear(m)
	})
	t.Logf("refill after clear allocs=%v", refill)
	for i := 0; i < 1000000; i++ {
		m[i] = i
	}
	for k := range m {
		if k >= 1000 {
			delete(m, k)
		}
	}
	t.Logf("after deleting all but 1000: %d KiB", heapKiB()-base)
	next := make(map[int]int, len(m))
	for k, v := range m {
		next[k] = v
	}
	m = next
	t.Logf("after copying 1000: %d KiB", heapKiB()-base)
	m = make(map[int]int)
	t.Logf("after m = make: %d KiB", heapKiB()-base)
	runtime.KeepAlive(m)
}

var keepB [][]byte
var keepS []string

func TestP10(t *testing.T) {
	mk := func() []byte { return bytes.Repeat([]byte("abcdefghij"), 1<<20/10+1)[:1<<20] }
	type c struct {
		name string
		f    func(b []byte)
	}
	cases := []c{
		{"b[:10]", func(b []byte) { keepB = append(keepB, b[:10]) }},
		{"slices.Clip(b[:10])", func(b []byte) { keepB = append(keepB, slices.Clip(b[:10])) }},
		{"bytes.Clone(b[:10])", func(b []byte) { keepB = append(keepB, bytes.Clone(b[:10])) }},
		{"s[:10]", func(b []byte) { s := string(b); keepS = append(keepS, s[:10]) }},
		{"strings.Clone(s[:10])", func(b []byte) { s := string(b); keepS = append(keepS, strings.Clone(s[:10])) }},
		{"string(b[:10])", func(b []byte) { keepS = append(keepS, string(b[:10])) }},
	}
	for _, cs := range cases {
		keepB, keepS = nil, nil
		base := heapKiB()
		for i := 0; i < 100; i++ {
			cs.f(mk())
		}
		t.Logf("%-24s retained %d KiB", cs.name, heapKiB()-base)
	}
	keepB, keepS = nil, nil
}

type big struct{ data [100 << 10]byte }

var keepP []*big

func TestP11(t *testing.T) {
	mk := func() []*big {
		s := make([]*big, 1000)
		for i := range s {
			s[i] = new(big)
		}
		return s
	}
	drop := func(p *big) bool { return false }
	_ = drop
	type c struct {
		name string
		f    func(s []*big) []*big
	}
	cases := []c{
		{"before", func(s []*big) []*big { return s }},
		{"manual append filter", func(s []*big) []*big {
			out := s[:0]
			for i, p := range s {
				if i >= 900 {
					out = append(out, p)
				}
			}
			return out
		}},
		{"manual filter + clear", func(s []*big) []*big {
			out := s[:0]
			for i, p := range s {
				if i >= 900 {
					out = append(out, p)
				}
			}
			clear(s[len(out):])
			return out
		}},
		{"slices.DeleteFunc", func(s []*big) []*big {
			i := 0
			return slices.DeleteFunc(s, func(*big) bool { i++; return i <= 900 })
		}},
		{"s = s[:100]", func(s []*big) []*big { return s[:100] }},
		{"slices.Delete(s,100,len)", func(s []*big) []*big { return slices.Delete(s, 100, len(s)) }},
		{"s = s[900:]", func(s []*big) []*big { return s[900:] }},
		{"slices.Clone(s[900:])", func(s []*big) []*big { return slices.Clone(s[900:]) }},
	}
	for _, cs := range cases {
		keepP = nil
		base := heapKiB()
		keepP = cs.f(mk())
		t.Logf("%-26s len=%d retained %.1f MB", cs.name, len(keepP), float64((heapKiB()-base)*1024)/1e6)
	}
	keepP = nil
}
