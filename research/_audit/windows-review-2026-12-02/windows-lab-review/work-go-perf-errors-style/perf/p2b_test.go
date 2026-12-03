package lab

import (
	"runtime"
	"testing"
)

var keepMaps []map[int]int

func TestP2b(t *testing.T) {
	for _, hint := range []bool{false, true} {
		keepMaps = nil
		var a, b runtime.MemStats
		runtime.GC()
		runtime.ReadMemStats(&a)
		for k := 0; k < 100; k++ {
			var m map[int]int
			if hint {
				m = make(map[int]int, 1000)
			} else {
				m = make(map[int]int)
			}
			for i := 0; i < 1000; i++ {
				m[i] = i
			}
			keepMaps = append(keepMaps, m)
		}
		runtime.GC()
		runtime.ReadMemStats(&b)
		t.Logf("hint=%v live per 1000-entry map: %d B", hint, (b.HeapAlloc-a.HeapAlloc)/100)
	}
	keepMaps = nil
}

func TestP1Var(t *testing.T) {
	measure(t, "appendNil n=1000", 5, func() { sinkInts = appendNil(1000) })
}
