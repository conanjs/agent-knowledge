package main

import (
	"fmt"
	"runtime"
)

var m map[int]int

func heap() (alloc uint64, mallocs uint64) {
	runtime.GC()
	var s runtime.MemStats
	runtime.ReadMemStats(&s)
	return s.HeapAlloc, s.Mallocs
}

func show(step string, base uint64) {
	h, _ := heap()
	fmt.Printf("%-52s len %8d  heap after GC %8d KiB\n", step, len(m), int64(h-base)/1024)
}

func fill(n int) uint64 {
	_, before := heap()
	for i := range n {
		m[i] = i
	}
	_, after := heap()
	return after - before
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH, "map[int]int, 1,000,000 entries")
	base, _ := heap()
	m = make(map[int]int)
	allocs := fill(1_000_000)
	show(fmt.Sprintf("filled (%d allocations)", allocs), base)
	for k := range m {
		delete(m, k)
	}
	show("after delete of every key", base)
	allocs = fill(1_000_000)
	show(fmt.Sprintf("refilled after the deletes (%d allocations)", allocs), base)
	clear(m)
	show("after clear(m)", base)
	allocs = fill(1_000_000)
	show(fmt.Sprintf("refilled after clear (%d allocations)", allocs), base)
	for k := range m {
		if k >= 1000 {
			delete(m, k)
		}
	}
	show("after deleting all but 1,000 keys", base)
	small := make(map[int]int, len(m))
	for k, v := range m {
		small[k] = v
	}
	m = small
	show("after copying the 1,000 keys into a new map", base)
	m = make(map[int]int)
	show("after m = make(map[int]int)", base)
	m = nil
	show("after m = nil", base)
}
