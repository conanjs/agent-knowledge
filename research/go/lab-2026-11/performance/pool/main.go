package main

import (
	"bytes"
	"fmt"
	"io"
	"runtime"
	"sync"
	"weak"
)

// run calls f from 8 goroutines, 20,000 times each, and reports GC cycles and bytes allocated.
func run(name string, f func(io.Writer, int)) {
	const workers, calls = 8, 20_000
	runtime.GC()
	var a, b runtime.MemStats
	runtime.ReadMemStats(&a)
	var wg sync.WaitGroup
	for w := range workers {
		wg.Go(func() {
			for i := range calls {
				f(io.Discard, w*calls+i)
			}
		})
	}
	wg.Wait()
	runtime.ReadMemStats(&b)
	fmt.Printf("%-16s GC cycles %4d  allocated %8.1f MiB  mallocs %7d\n", name,
		b.NumGC-a.NumGC, float64(b.TotalAlloc-a.TotalAlloc)/(1<<20), b.Mallocs-a.Mallocs)
}

func main() {
	fmt.Println(runtime.Version(), runtime.GOARCH, "GOMAXPROCS", runtime.GOMAXPROCS(0), "160,000 renders of about 16 KiB")
	run("new buffer", renderNew)
	run("pool *Buffer", renderPool)
	run("pool []byte", renderSlicePool)
	run("pool *[]byte", renderPtrPool)
	resetDemo()
	capDemo()
}

// resetDemo shows why Reset must come before reuse.
func resetDemo() {
	var p = sync.Pool{New: func() any { return new(bytes.Buffer) }}
	b := p.Get().(*bytes.Buffer)
	b.WriteString("token=alice-secret;")
	p.Put(b) // put back without Reset
	b2 := p.Get().(*bytes.Buffer)
	b2.WriteString("user=bob")
	fmt.Printf("second user's output without Reset: %q\n", b2.String())
}

var payload = make([]byte, 4<<20)

// capDemo: 1 request in 100 needs 4 MiB, the rest 4 KiB; 8 goroutines, 4,000 requests each.
// Every buffer the pool creates is tracked with a weak pointer; after one GC, the ones still
// alive are those the pool keeps (its victim cache survives one cycle).
func capDemo() {
	for _, limit := range []int{0, 64 << 10} {
		var mu sync.Mutex
		var made []weak.Pointer[bytes.Buffer]
		pool := sync.Pool{New: func() any {
			b := new(bytes.Buffer)
			mu.Lock()
			made = append(made, weak.Make(b))
			mu.Unlock()
			return b
		}}
		var wg sync.WaitGroup
		var before, after runtime.MemStats
		runtime.ReadMemStats(&before)
		for w := range 8 {
			wg.Go(func() {
				for i := range 4000 {
					b := pool.Get().(*bytes.Buffer)
					b.Reset()
					n := 4 << 10
					if (w*4000+i)%100 == 0 {
						n = 4 << 20
					}
					b.Write(payload[:n])
					if limit > 0 && b.Cap() > limit {
						continue // drop oversized buffers instead of pooling them
					}
					pool.Put(b)
				}
			})
		}
		wg.Wait()
		runtime.ReadMemStats(&after)
		runtime.GC()
		alive, capSum, big := 0, 0, 0
		for _, wp := range made {
			if b := wp.Value(); b != nil {
				alive++
				capSum += b.Cap()
				if b.Cap() > 64<<10 {
					big++
				}
			}
		}
		label := "no size cap"
		if limit > 0 {
			label = "cap 64 KiB"
		}
		fmt.Printf("pool %-12s allocated %6.0f MiB, buffers created %3d, kept after one GC %d (%d over 64 KiB) holding %6d KiB\n",
			label, float64(after.TotalAlloc-before.TotalAlloc)/(1<<20), len(made), alive, big, capSum>>10)
		runtime.KeepAlive(&pool)
	}
}
