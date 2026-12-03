package main

import (
	"fmt"
	"runtime"
	"testing"
)

func measure(name string, runs int, f func()) {
	allocs := testing.AllocsPerRun(runs, f)
	var a, b runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&a)
	for range runs {
		f()
	}
	runtime.ReadMemStats(&b)
	// live size of the last map built: heap after GC with only sink alive
	runtime.GC()
	var c runtime.MemStats
	runtime.ReadMemStats(&c)
	sink = nil
	runtime.GC()
	var d runtime.MemStats
	runtime.ReadMemStats(&d)
	fmt.Printf("%-28s allocs/call %5.0f  bytes/call %10d  live map bytes %10d\n",
		name, allocs, (b.TotalAlloc-a.TotalAlloc)/uint64(runs), c.HeapAlloc-d.HeapAlloc)
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH)
	for _, n := range []int{1_000, 100_000} {
		fmt.Printf("n = %d inserts, map[int]int\n", n)
		measure("make(map[int]int)", 20, func() { sink = noHint(n) })
		measure("make(map[int]int, n)", 20, func() { sink = withHint(n) })
	}
}
