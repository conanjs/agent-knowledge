package main

import (
	"fmt"
	"runtime"
	"slices"
)

type blob struct {
	id   int
	data [100 << 10]byte // 100 KiB
}

func heapMiB() float64 {
	runtime.GC()
	var s runtime.MemStats
	runtime.ReadMemStats(&s)
	return float64(s.HeapAlloc) / (1 << 20)
}

func makeBlobs() []*blob {
	s := make([]*blob, 1000)
	for i := range s {
		s[i] = &blob{id: i}
	}
	return s
}

func keep(b *blob) bool { return b.id%10 == 0 } // keep 100 of 1,000

var live []*blob

func report(name string) {
	fmt.Printf("%-52s len %4d cap %4d  heap after GC %6.1f MiB\n", name, len(live), cap(live), heapMiB())
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH, "1,000 pointers to 100 KiB objects, keep 100")
	live = makeBlobs()
	report("before filtering")

	out := live[:0]
	for _, b := range live {
		if keep(b) {
			out = append(out, b)
		}
	}
	live = out
	report("manual in-place filter (out = append(out, b))")

	live = nil
	heapMiB()
	live = makeBlobs()
	out = live[:0]
	for _, b := range live {
		if keep(b) {
			out = append(out, b)
		}
	}
	clear(live[len(out):]) // zero the tail
	live = out
	report("manual filter, then clear(s[len(out):])")

	live = nil
	heapMiB()
	live = makeBlobs()
	live = slices.DeleteFunc(live, func(b *blob) bool { return !keep(b) })
	report("slices.DeleteFunc")

	live = nil
	heapMiB()
	live = makeBlobs()
	live = live[:100]
	report("truncate: s = s[:100]")

	live = nil
	heapMiB()
	live = makeBlobs()
	live = slices.Delete(live, 100, len(live))
	report("slices.Delete(s, 100, len(s))")

	live = nil
	heapMiB()
	live = makeBlobs()
	live = live[900:]
	report("drop the head: s = s[900:]")

	live = nil
	heapMiB()
	live = makeBlobs()
	live = slices.Clone(live[900:])
	report("slices.Clone(s[900:])")

	live = nil
	heapMiB()
	live = makeBlobs()
	live = slices.Clip(slices.DeleteFunc(live, func(b *blob) bool { return !keep(b) }))
	report("slices.Clip(slices.DeleteFunc(...))")
}
