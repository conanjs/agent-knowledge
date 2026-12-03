package lab

import (
	"bytes"
	"io"
	"runtime"
	"sync"
	"testing"
)

var line = bytes.Repeat([]byte("0123456789abcdef"), 4) // 64 bytes

func renderInto(b *bytes.Buffer) {
	for i := 0; i < 256; i++ { // 16 KiB
		b.Write(line)
	}
}

var bufPool = sync.Pool{New: func() any { return new(bytes.Buffer) }}
var slicePool = sync.Pool{New: func() any { return make([]byte, 0, 16<<10) }}
var ptrPool = sync.Pool{New: func() any { b := make([]byte, 0, 16<<10); return &b }}

func run(t *testing.T, name string, f func()) {
	var a, b runtime.MemStats
	runtime.GC()
	runtime.ReadMemStats(&a)
	var wg sync.WaitGroup
	for g := 0; g < 8; g++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := 0; i < 20000; i++ {
				f()
			}
		}()
	}
	wg.Wait()
	runtime.ReadMemStats(&b)
	t.Logf("%-14s GCs=%d alloc=%.1f MiB mallocs=%d", name, b.NumGC-a.NumGC, float64(b.TotalAlloc-a.TotalAlloc)/(1<<20), b.Mallocs-a.Mallocs)
}

func TestP7(t *testing.T) {
	run(t, "new buffer", func() {
		b := new(bytes.Buffer)
		renderInto(b)
		io.Copy(io.Discard, b)
	})
	run(t, "pool *Buffer", func() {
		b := bufPool.Get().(*bytes.Buffer)
		b.Reset()
		renderInto(b)
		io.Copy(io.Discard, b)
		bufPool.Put(b)
	})
	run(t, "pool []byte", func() {
		b := slicePool.Get().([]byte)[:0]
		for i := 0; i < 256; i++ {
			b = append(b, line...)
		}
		io.Discard.Write(b)
		slicePool.Put(b)
	})
	run(t, "pool *[]byte", func() {
		bp := ptrPool.Get().(*[]byte)
		b := (*bp)[:0]
		for i := 0; i < 256; i++ {
			b = append(b, line...)
		}
		io.Discard.Write(b)
		*bp = b
		ptrPool.Put(bp)
	})
}
