package main

import (
	"fmt"
	"runtime"
	"testing"
)

var sink []int

func bytesPerCall(runs int, f func()) uint64 {
	var a, b runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&a)
	for range runs {
		f()
	}
	runtime.ReadMemStats(&b)
	return (b.TotalAlloc - a.TotalAlloc) / uint64(runs)
}

func report(name string, runs int, f func()) {
	allocs := testing.AllocsPerRun(runs, f)
	fmt.Printf("%-34s allocs/call %4.0f  bytes/call %10d  final len %d cap %d\n",
		name, allocs, bytesPerCall(runs, f), len(sink), cap(sink))
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	for _, n := range []int{1_000, 1_000_000} {
		runs := 200
		if n > 1000 {
			runs = 20
		}
		fmt.Printf("n = %d ([]int, 8 bytes per element)\n", n)
		report("append to nil slice", runs, func() { sink = appendNil(n) })
		report("make([]int, 0, n) then append", runs, func() { sink = appendPresized(n) })
		report("make([]int, n) then s[i] = v", runs, func() { sink = indexPresized(n) })
		base := make([]int, n)
		report("append n more to len n, cap n", runs, func() { sink = appendMore(base[:n:n], n) })
		report("slices.Grow(s, n) then append", runs, func() { sink = appendMoreGrow(base[:n:n], n) })
	}
}
