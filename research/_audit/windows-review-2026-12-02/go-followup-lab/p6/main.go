// P6: when does the compiler open-code defers? Build with -gcflags=-d=defer
// to see the compiler's decision per defer statement; run to count allocations.
package main

import (
	"fmt"
	"testing"
)

type closer struct{ n int }

func (c *closer) Close() error { c.n++; return nil }

var c = &closer{}
var sink *int

// One defer, one return: open-coded.
//
//go:noinline
func one() { defer c.Close() }

// Eight defers: the limit (maxOpenDefers = 8).
//
//go:noinline
func eight() {
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
}

// Nine defers: over the limit.
//
//go:noinline
func nine() {
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
	defer c.Close()
}

// A defer at function level plus one in a loop.
//
//go:noinline
func loopAndOuter(n int) {
	defer c.Close()
	for i := 0; i < n; i++ {
		defer c.Close()
	}
}

// Two defers and seven returns: 14, not above 15.
//
//go:noinline
func returns7(x int) int {
	defer c.Close()
	defer c.Close()
	switch x {
	case 0:
		return 0
	case 1:
		return 1
	case 2:
		return 2
	case 3:
		return 3
	case 4:
		return 4
	case 5:
		return 5
	}
	return 6
}

// Two defers and eight returns: 16, above 15.
//
//go:noinline
func returns8(x int) int {
	defer c.Close()
	defer c.Close()
	switch x {
	case 0:
		return 0
	case 1:
		return 1
	case 2:
		return 2
	case 3:
		return 3
	case 4:
		return 4
	case 5:
		return 5
	case 6:
		return 6
	}
	return 7
}

// A named result whose address escapes, so it lives on the heap.
//
//go:noinline
func heapResult() (r int) {
	defer c.Close()
	sink = &r
	return 1
}

func main() {
	allocs := func(f func()) float64 { return testing.AllocsPerRun(1000, f) }
	fmt.Println("one", allocs(one))
	fmt.Println("eight", allocs(eight))
	fmt.Println("nine", allocs(nine))
	fmt.Println("loopAndOuter(1)", allocs(func() { loopAndOuter(1) }))
	fmt.Println("loopAndOuter(10)", allocs(func() { loopAndOuter(10) }))
	fmt.Println("returns7", allocs(func() { returns7(3) }))
	fmt.Println("returns8", allocs(func() { returns8(3) }))
	fmt.Println("heapResult", allocs(func() { heapResult() }))
}
