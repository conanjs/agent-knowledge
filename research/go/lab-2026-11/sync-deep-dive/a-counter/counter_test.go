// Example (a): one shared counter, incremented by GOMAXPROCS goroutines (b.RunParallel).
// Run: go test -run '^$' -bench . -benchmem -count 10 -cpu 1,2,4,8 -benchtime 200ms
package counter

import (
	"sync"
	"sync/atomic"
	"testing"
)

// padded keeps each shard on its own 128-byte cache line (Apple M2 line size).
type padded struct {
	n atomic.Int64
	_ [120]byte
}

func check(b *testing.B, got int64) {
	if got != int64(b.N) {
		b.Fatalf("lost updates: got %d, want %d", got, b.N)
	}
}

func BenchmarkCounter(b *testing.B) {
	b.Run("impl=mutex", func(b *testing.B) {
		var mu sync.Mutex
		var n int64
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				mu.Lock()
				n++
				mu.Unlock()
			}
		})
		check(b, n)
	})
	b.Run("impl=atomic", func(b *testing.B) {
		var n atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				n.Add(1)
			}
		})
		check(b, n.Load())
	})
	b.Run("impl=cas-loop", func(b *testing.B) {
		var n, retries atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var r int64
			for pb.Next() {
				for {
					old := n.Load()
					if n.CompareAndSwap(old, old+1) {
						break
					}
					r++
				}
			}
			retries.Add(r)
		})
		check(b, n.Load())
		b.ReportMetric(float64(retries.Load())/float64(b.N), "retries/op")
	})
	b.Run("impl=channel", func(b *testing.B) {
		inc := make(chan struct{}) // unbuffered: one owner goroutine holds the count
		done := make(chan int64)
		go func() {
			var n int64
			for range inc {
				n++
			}
			done <- n
		}()
		b.RunParallel(func(pb *testing.PB) {
			for pb.Next() {
				inc <- struct{}{}
			}
		})
		close(inc)
		check(b, <-done)
	})
	b.Run("impl=shard-adjacent", func(b *testing.B) {
		var shards [64]atomic.Int64 // 8 bytes apart: several shards share one cache line
		var next atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			s := &shards[next.Add(1)-1]
			for pb.Next() {
				s.Add(1)
			}
		})
		var sum int64
		for i := range shards {
			sum += shards[i].Load()
		}
		check(b, sum)
	})
	b.Run("impl=shard-padded", func(b *testing.B) {
		var shards [64]padded // 128 bytes apart: one cache line per shard
		var next atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			s := &shards[next.Add(1)-1].n
			for pb.Next() {
				s.Add(1)
			}
		})
		var sum int64
		for i := range shards {
			sum += shards[i].n.Load()
		}
		check(b, sum)
	})
	b.Run("impl=local-merge", func(b *testing.B) {
		var total atomic.Int64
		b.RunParallel(func(pb *testing.PB) {
			var local int64 // goroutine-local, merged once at the end
			for pb.Next() {
				local++
			}
			total.Add(local)
		})
		check(b, total.Load())
	})
}
