package main

import (
	"fmt"
	"runtime"
	"testing"
)

type point struct{ X, Y, Z int64 } // 24 bytes
type flag struct{ On bool }       // 1 byte
type empty struct{}

// Inputs live in package-level slices so the compiler cannot fold them into constants.
var (
	sink   any
	sinkS  string
	sinkN  int
	ints   = []int{7, 255, 256, 1_000_000}
	floats = []float64{0, 1.5}
	bools  = []bool{true}
	strs   = []string{"", "hello"}
	points = []point{{1, 2, 3}}
	flags  = []flag{{true}}
)

func run(name string, f func()) {
	fmt.Printf("%-48s allocs/op %.0f\n", name, testing.AllocsPerRun(1000, f))
}

//go:noinline
func count(xs ...any) int { return len(xs) }

func sum[T int | int64](xs []T) T {
	var t T
	for _, x := range xs {
		t += x
	}
	return t
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	run("any(int 7)", func() { sink = ints[0] })
	run("any(int 255)", func() { sink = ints[1] })
	run("any(int 256)", func() { sink = ints[2] })
	run("any(int 1000000)", func() { sink = ints[3] })
	run("any(float64 0)", func() { sink = floats[0] })
	run("any(float64 1.5)", func() { sink = floats[1] })
	run("any(bool)", func() { sink = bools[0] })
	run("any(string \"\")", func() { sink = strs[0] })
	run("any(string \"hello\")", func() { sink = strs[1] })
	run("any(\"hello\") from a string constant", func() { sink = "hello" })
	run("any(point), 24-byte struct", func() { sink = points[0] })
	run("any(&points[0]), a pointer", func() { sink = &points[0] })
	run("any(flag), 1-byte struct", func() { sink = flags[0] })
	run("any(empty{}), zero-size struct", func() { sink = empty{} })
	run("count(a, b) ...any, a = 256, b = 1000000", func() { sinkN = count(ints[2], ints[3]) })
	run("count(a, b) ...any, a = 7, b = 255", func() { sinkN = count(ints[0], ints[1]) })
	run("fmt.Sprintf(\"%d-%d\", 256, 1000000)", func() { sinkS = fmt.Sprintf("%d-%d", ints[2], ints[3]) })
	run("fmt.Sprintf(\"%d-%d\", 7, 255)", func() { sinkS = fmt.Sprintf("%d-%d", ints[0], ints[1]) })
	run("generic sum(ints), no interface", func() { sinkN = sum(ints) })
}
