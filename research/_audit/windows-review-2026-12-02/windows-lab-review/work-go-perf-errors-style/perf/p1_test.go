package lab

import (
	"runtime"
	"slices"
	"testing"
)

var sinkInts []int

func measure(t *testing.T, name string, runs int, f func()) {
	var a, b runtime.MemStats
	allocs := testing.AllocsPerRun(runs, f)
	runtime.GC()
	runtime.ReadMemStats(&a)
	for i := 0; i < runs; i++ {
		f()
	}
	runtime.ReadMemStats(&b)
	t.Logf("%-40s allocs/op=%v bytes/op=%d", name, allocs, (b.TotalAlloc-a.TotalAlloc)/uint64(runs))
}

func appendNil(n int) []int {
	var out []int
	for i := 0; i < n; i++ {
		out = append(out, i)
	}
	return out
}

func appendCap(n int) []int {
	out := make([]int, 0, n)
	for i := 0; i < n; i++ {
		out = append(out, i)
	}
	return out
}

func TestP1(t *testing.T) {
	for _, n := range []int{1000, 1000000} {
		n := n
		measure(t, "appendNil n="+itoa(n), 5, func() { sinkInts = appendNil(n) })
		measure(t, "appendCap n="+itoa(n), 5, func() { sinkInts = appendCap(n) })
	}
	full := make([]int, 1000000)
	measure(t, "append 1e6 more to full", 5, func() {
		s := full[:len(full):len(full)]
		for i := 0; i < 1000000; i++ {
			s = append(s, i)
		}
		sinkInts = s
	})
	measure(t, "slices.Grow then append 1e6", 5, func() {
		s := full[:len(full):len(full)]
		s = slices.Grow(s, 1000000)
		for i := 0; i < 1000000; i++ {
			s = append(s, i)
		}
		sinkInts = s
	})
}

func itoa(n int) string {
	if n == 1000 {
		return "1000"
	}
	return "1000000"
}
