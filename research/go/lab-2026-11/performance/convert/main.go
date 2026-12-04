package main

import (
	"bytes"
	"fmt"
	"io"
	"runtime"
	"strconv"
	"strings"
	"testing"
)

var (
	m      = map[string]int{"0123456789": 1}
	sinkS  string
	sinkB  []byte
	sinkI  int
	sinkOK bool
	w      io.Writer = &bytes.Buffer{}
)

//go:noinline
func use(s string) int { return len(s) }

func run(name string, f func()) {
	fmt.Printf("%-52s allocs/op %.0f\n", name, testing.AllocsPerRun(1000, f))
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	short := []byte("0123456789")       // 10 bytes
	long := bytes.Repeat(short, 10)       // 100 bytes
	s := strings.Repeat("0123456789", 10) // 100-byte string
	other := []byte("0123456789")

	fmt.Println("-- []byte to string, result not kept --")
	run("m[string(b)] lookup (10 B)", func() { sinkI = m[string(short)] })
	run("m[string(b)] lookup (100 B)", func() { sinkI = m[string(long)] })
	run("string(b) == \"0123456789\" (100 B)", func() { sinkOK = string(long) == "0123456789" })
	run("string(b1) == string(b2)", func() { sinkOK = string(short) == string(other) })
	run("bytes.Equal(b1, b2)", func() { sinkOK = bytes.Equal(short, other) })
	run("switch string(b) { case ... } (100 B)", func() {
		switch string(long) {
		case "a", "b":
			sinkI = 1
		}
	})
	run("string(b)+\"x\" == s, concatenation only compared (10 B)", func() { sinkOK = string(short)+"x" == s })
	run("string(b)+\"x\" == s (100 B)", func() { sinkOK = string(long)+"x" == s })
	run("for _, r := range string(b) (100 B)", func() {
		n := 0
		for _, r := range string(long) {
			n += int(r)
		}
		sinkI = n
	})
	run("use(string(b)), callee keeps nothing (10 B)", func() { sinkI = use(string(short)) })
	run("use(string(b)), callee keeps nothing (100 B)", func() { sinkI = use(string(long)) })
	run("strconv.Atoi(string(b)) (10 B)", func() { sinkI, _ = strconv.Atoi(string(short)) })
	run("strings.Contains(string(b), \"89\") (100 B)", func() { sinkOK = strings.Contains(string(long), "89") })
	run("bytes.Contains(b, []byte(\"89\")) (100 B)", func() { sinkOK = bytes.Contains(long, []byte("89")) })

	fmt.Println("-- string to []byte --")
	run("for i, c := range []byte(s) (100 B)", func() {
		n := 0
		for _, c := range []byte(s) {
			n += int(c)
		}
		sinkI = n
	})
	run("w.Write([]byte(s)), w an io.Writer (100 B)", func() { w.(*bytes.Buffer).Reset(); w.Write([]byte(s)) })
	run("io.WriteString(w, s) (100 B)", func() { w.(*bytes.Buffer).Reset(); io.WriteString(w, s) })
	run("bytes.IndexByte([]byte(s), '9') (100 B)", func() { sinkI = bytes.IndexByte([]byte(s), '9') })

	fmt.Println("-- conversions whose result is kept --")
	run("sink = string(b) (10 B)", func() { sinkS = string(short) })
	run("m[string(b)] = 1, key already present (10 B)", func() { m[string(short)] = 1 })
	run("sink = []byte(s) (100 B)", func() { sinkB = []byte(s) })
	run("strings.Clone(s) (100 B)", func() { sinkS = strings.Clone(s) })
	run("bytes.Clone(b) (100 B)", func() { sinkB = bytes.Clone(long) })
}
