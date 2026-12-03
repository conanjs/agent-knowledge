package main

import (
	"bytes"
	"fmt"
	"strconv"
	"strings"
)

var parts = func() []string {
	p := make([]string, 1000)
	for i := range p {
		p[i] = "item-" + strconv.Itoa(100+i) // 8 bytes each
	}
	return p
}()

func concat(ps []string) string {
	s := ps[0]
	for _, p := range ps[1:] {
		s += "," + p
	}
	return s
}

func builder(ps []string) string {
	var b strings.Builder
	for i, p := range ps {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteString(p)
	}
	return b.String()
}

func builderGrow(ps []string) string {
	n := len(ps) - 1
	for _, p := range ps {
		n += len(p)
	}
	var b strings.Builder
	b.Grow(n)
	for i, p := range ps {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteString(p)
	}
	return b.String()
}

func bufferGrow(ps []string) string {
	n := len(ps) - 1
	for _, p := range ps {
		n += len(p)
	}
	var b bytes.Buffer
	b.Grow(n)
	for i, p := range ps {
		if i > 0 {
			b.WriteByte(',')
		}
		b.WriteString(p)
	}
	return b.String()
}

func join(ps []string) string { return strings.Join(ps, ",") }

func sprintfLoop(ps []string) string {
	s := ps[0]
	for _, p := range ps[1:] {
		s = fmt.Sprintf("%s,%s", s, p)
	}
	return s
}

func fprintfBuilder(ps []string) string {
	var b strings.Builder
	for i, p := range ps {
		if i > 0 {
			b.WriteByte(',')
		}
		fmt.Fprintf(&b, "%s", p)
	}
	return b.String()
}

// numbers: one line of 1,000 integers
var nums = func() []int {
	n := make([]int, 1000)
	for i := range n {
		n[i] = 100_000 + i*37
	}
	return n
}()

func numsFprintf(ns []int) string {
	var b strings.Builder
	for _, n := range ns {
		fmt.Fprintf(&b, "%d,", n)
	}
	return b.String()
}

func numsItoa(ns []int) string {
	var b strings.Builder
	for _, n := range ns {
		b.WriteString(strconv.Itoa(n))
		b.WriteByte(',')
	}
	return b.String()
}

func numsAppendInt(buf []byte, ns []int) []byte {
	buf = buf[:0]
	for _, n := range ns {
		buf = strconv.AppendInt(buf, int64(n), 10)
		buf = append(buf, ',')
	}
	return buf
}
