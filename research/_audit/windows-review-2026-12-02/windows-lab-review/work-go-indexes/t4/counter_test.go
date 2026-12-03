package counter

import (
	"sync"
	"sync/atomic"
	"testing"
)

func BenchmarkMutex(b *testing.B) {
	var mu sync.Mutex
	var n int64
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			mu.Lock()
			n++
			mu.Unlock()
		}
	})
	if n != int64(b.N) {
		b.Fatalf("lost updates: %d != %d", n, b.N)
	}
}

func BenchmarkAtomic(b *testing.B) {
	var n atomic.Int64
	b.RunParallel(func(pb *testing.PB) {
		for pb.Next() {
			n.Add(1)
		}
	})
	if n.Load() != int64(b.N) {
		b.Fatalf("lost updates")
	}
}

type paddedCounter struct {
	n atomic.Int64
	_ [120]byte
}

func BenchmarkPaddedShards(b *testing.B) {
	var shards [64]paddedCounter
	var next atomic.Int64
	b.RunParallel(func(pb *testing.PB) {
		id := int(next.Add(1)-1) % len(shards)
		for pb.Next() {
			shards[id].n.Add(1)
		}
	})
	var sum int64
	for i := range shards {
		sum += shards[i].n.Load()
	}
	if sum != int64(b.N) {
		b.Fatalf("lost updates")
	}
}
